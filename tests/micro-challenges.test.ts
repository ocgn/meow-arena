import { describe, expect, it } from 'vitest';
import {
  BOSS_ECHO_THEME_MAP,
  BOSS_ECHO_TIME_LIMIT_SEC,
  computeMicroStars,
  createEmptyMicroRecords,
  DAILY_BOUNTY_TIME_LIMIT_SEC,
  formatMicroCountdown,
  getDailyBountyContract,
  getDailyEchoBoss,
  getMicroProgressSummary,
  getMicroRecordsSignature,
  normalizeMicroRecords,
  recordMicroChallengeResult,
} from '../src/game/micro-challenges';
import {
  buildHistoryComparisonStats,
  countHistoryByFilter,
  filterBattleHistory,
  formatComparisonChartFilename,
  matchesHistoryFilter,
} from '../src/game/modes';
import { getDailyChallengeConfig } from '../src/game/daily';
import {
  createEmptyInput,
  createGameState,
  startMicroChallenge,
  tickGame,
} from '../src/game/simulation';

function tickSeconds(state: ReturnType<typeof createGameState>, seconds: number, step = 0.05): void {
  const input = createEmptyInput();
  let remaining = seconds;
  while (remaining > 0.0001) {
    const dt = Math.min(step, remaining);
    tickGame(state, input, dt);
    remaining -= dt;
  }
}

describe('限时微挑战纯逻辑（Boss 残影速通 / 每日精英悬赏）', () => {
  it('速度评星门槛与倒计时格式化准确', () => {
    expect(computeMicroStars('boss_echo', 30, true)).toBe(3);
    expect(computeMicroStars('boss_echo', 50, true)).toBe(2);
    expect(computeMicroStars('boss_echo', 89, true)).toBe(1);
    expect(computeMicroStars('boss_echo', 30, false)).toBe(0);

    expect(computeMicroStars('daily_bounty', 24, true)).toBe(3);
    expect(computeMicroStars('daily_bounty', 40, true)).toBe(2);
    expect(computeMicroStars('daily_bounty', 60, true)).toBe(1);
    expect(computeMicroStars('daily_bounty', 65, true)).toBe(0);

    expect(formatMicroCountdown(85.2)).toBe('01:26');
    expect(formatMicroCountdown(14.34)).toBe('14.3s');
    expect(formatMicroCountdown(-3)).toBe('0.0s');
  });

  it('每日残影与每日悬赏按日期确定性生成并轮换', () => {
    const c1 = getDailyBountyContract('2027-01-02');
    const c2 = getDailyBountyContract('2027-01-02');
    const c3 = getDailyBountyContract('2027-01-03');

    expect(c1).toEqual(c2);
    expect(c1.code).toMatch(/^MB-270102-[0-9A-F]{4}$/);
    expect(c1.timeLimitSec).toBe(DAILY_BOUNTY_TIME_LIMIT_SEC);
    expect(c1.waves).toHaveLength(2);
    expect(c3.code).not.toBe(c1.code);

    const b1 = getDailyEchoBoss('2027-01-02');
    const b2 = getDailyEchoBoss('2027-01-03');
    expect(b1).toBe(getDailyEchoBoss('2027-01-02'));
    expect(b2).not.toBe(b1);
  });

  it('微挑战存档归一化可容错坏数据并跨天刷新今日悬赏', () => {
    const dirty = normalizeMicroRecords(
      {
        totalEchoClears: -5,
        bestEchoTimes: { boss_robovac: 29.44, boss_vacuum_golem: 999 },
        echoStars: { boss_robovac: 3, boss_mecha_hound: 9 as 3 },
        totalBountyClears: 4,
        todayDateKey: '2027-01-01',
        todayBountyCleared: true,
        todayBountyBestTime: 25.5,
        todayBountyBestScore: 1500,
        lastBountyClearedDate: '2027-01-01',
        bountyStreak: 2,
        bestBountyStreak: 1,
      },
      '2027-01-02',
    );
    expect(dirty.totalEchoClears).toBe(0);
    expect(dirty.bestEchoTimes.boss_robovac).toBe(29.44);
    expect(dirty.bestEchoTimes.boss_vacuum_golem).toBeUndefined();
    expect(dirty.echoStars.boss_robovac).toBe(3);
    expect(dirty.echoStars.boss_mecha_hound).toBeUndefined();
    // 跨天重置当日悬赏成绩，但保留昨日连签
    expect(dirty.todayBountyCleared).toBe(false);
    expect(dirty.todayBountyBestTime).toBe(0);
    expect(dirty.bountyStreak).toBe(2);
    expect(dirty.bestBountyStreak).toBe(2);

    // 超过 1 天未续签自动归零 currentStreak
    const expired = normalizeMicroRecords(dirty, '2027-01-05');
    expect(expired.bountyStreak).toBe(0);
    expect(expired.bestBountyStreak).toBe(2);
  });

  it('奖励发放防刷罐膨胀，悬赏同日重复通关连签幂等', () => {
    let rec = createEmptyMicroRecords('2027-01-02');
    const r1 = recordMicroChallengeResult(rec, {
      kind: 'boss_echo',
      cleared: true,
      elapsedSec: 50,
      score: 1200,
      dateKey: '2027-01-02',
      bossKind: 'boss_robovac',
    });
    expect(r1.newStars).toBe(2);
    expect(r1.cansEarned).toBe(22); // 10 + 2*6
    expect(r1.newRecord).toBe(true);

    // 升至 3 星只发放差额奖励
    const r2 = recordMicroChallengeResult(r1.updated, {
      kind: 'boss_echo',
      cleared: true,
      elapsedSec: 30,
      score: 1600,
      dateKey: '2027-01-02',
      bossKind: 'boss_robovac',
    });
    expect(r2.newStars).toBe(3);
    expect(r2.cansEarned).toBe(16); // 10 + (3-2)*6

    // 满星重复速通仅给基础 6 罐
    const r3 = recordMicroChallengeResult(r2.updated, {
      kind: 'boss_echo',
      cleared: true,
      elapsedSec: 32,
      score: 1500,
      dateKey: '2027-01-02',
      bossKind: 'boss_robovac',
    });
    expect(r3.cansEarned).toBe(6);
    expect(r3.newRecord).toBe(false);
    expect(getMicroRecordsSignature(r3.updated)).toContain('boss_robovac:30:3');

    // 悬赏同日两次通关连签保持 1，次日递增为 2
    const b1 = recordMicroChallengeResult(r3.updated, {
      kind: 'daily_bounty',
      cleared: true,
      elapsedSec: 25,
      score: 1400,
      dateKey: '2027-01-02',
    });
    expect(b1.cansEarned).toBe(28); // 首通 22 + 三星 6
    expect(b1.updated.bountyStreak).toBe(1);
    const b2 = recordMicroChallengeResult(b1.updated, {
      kind: 'daily_bounty',
      cleared: true,
      elapsedSec: 22,
      score: 1550,
      dateKey: '2027-01-02',
    });
    expect(b2.cansEarned).toBe(6);
    expect(b2.updated.bountyStreak).toBe(1);
    const b3 = recordMicroChallengeResult(b2.updated, {
      kind: 'daily_bounty',
      cleared: true,
      elapsedSec: 35,
      score: 1300,
      dateKey: '2027-01-03',
    });
    expect(b3.updated.bountyStreak).toBe(2);

    const summary = getMicroProgressSummary(b3.updated, '2027-01-03');
    expect(summary.bountyClearedToday).toBe(true);
    expect(summary.echoClearedCount).toBe(1);
    expect(summary.echoThreeStarCount).toBe(1);
    expect(summary.totalStars).toBe(3);
    expect(summary.maxStars).toBe(15);
  });
});

describe('限时微挑战模拟集成、隔离守卫与多模式战绩筛选', () => {
  it('Boss 残影速通初始化正确，通关零污染主线且记录微挑战战报', () => {
    const dailyCfg = getDailyChallengeConfig('2027-01-02');
    const state = createGameState(
      { bestScore: 100, bestWave: 2, bestCombo: 5 },
      12345,
      null,
      null,
      null,
      [],
      dailyCfg,
    );
    const prevCodex = JSON.stringify(state.bossCodex);
    const prevModeRecords = JSON.stringify(state.modeRecords);
    const prevDaily = JSON.stringify(state.dailyRecord);
    const prevCans = state.meta.cans;

    startMicroChallenge(state, 'boss_echo', { bossKind: 'boss_espresso_titan', catId: 'haru' });
    expect(state.micro.active).toBe(true);
    expect(state.micro.timeLimitSec).toBe(BOSS_ECHO_TIME_LIMIT_SEC);
    expect(state.arenaTheme).toBe(BOSS_ECHO_THEME_MAP.boss_espresso_titan);
    expect(state.upgrades.sharp_claws).toBe(2);
    expect(state.player.roster.haru.energy).toBe(100);
    expect(state.player.synergy).toBe(60);
    expect(state.pendingSpawns).toEqual(['boss_espresso_titan']);

    // 推进进场与刷出 Boss 后直接模拟清场
    tickSeconds(state, 1.0);
    expect(state.enemies.some((e) => e.kind === 'boss_espresso_titan')).toBe(true);
    state.enemies = [];
    state.pendingSpawns = [];
    tickSeconds(state, 1.2);

    expect(state.phase).toBe('gameover');
    expect(state.victory).toBe(true);
    expect(state.micro.earnedStars).toBe(3);
    expect(state.micro.records.bestEchoTimes.boss_espresso_titan).toBeGreaterThan(0);
    expect(state.meta.cans).toBe(prevCans + state.micro.microCansEarned);

    // 严格隔离主线榜单、图鉴与每日纪录
    expect(state.highScore.bestScore).toBe(100);
    expect(state.highScore.bestWave).toBe(2);
    expect(JSON.stringify(state.bossCodex)).toBe(prevCodex);
    expect(JSON.stringify(state.modeRecords)).toBe(prevModeRecords);
    expect(JSON.stringify(state.dailyRecord)).toBe(prevDaily);
    expect(state.meta.stats.totalBossKills).toBe(0);

    // 战报历史记录 microKind 并可被多模式筛选准确区分
    expect(state.battleHistory).toHaveLength(1);
    expect(state.battleHistory[0].microKind).toBe('boss_echo');
    expect(state.battleHistory[0].microBossKind).toBe('boss_espresso_titan');
    expect(state.battleHistory[0].microLabel).toBe('E-X 残影');
    expect(state.battleHistory[0].microStars).toBe(3);
  });

  it('每日精英悬赏无缝切入第 2 波且不弹强化卡，超时正确结算', () => {
    const dailyCfg = getDailyChallengeConfig('2027-01-02');
    const state = createGameState(undefined, 99, null, null, null, [], dailyCfg);

    startMicroChallenge(state, 'daily_bounty', { catId: 'chuyi' });
    expect(state.micro.kind).toBe('daily_bounty');
    expect(state.wave).toBe(1);
    expect(state.phase).toBe('playing');

    // 清空第 1 波后直接推进第 2 波，绝不进入 upgrade 界面
    tickSeconds(state, 0.8);
    state.enemies = [];
    state.pendingSpawns = [];
    tickSeconds(state, 1.3);
    expect(state.phase).toBe('playing');
    expect(state.wave).toBe(2);

    // 推进至倒计时归零触发超时
    state.micro.timeRemainingSec = 0.08;
    tickSeconds(state, 0.2);
    expect(state.phase).toBe('gameover');
    expect(state.victory).toBe(false);
    expect(state.micro.timedOut).toBe(true);
    expect(state.micro.earnedStars).toBe(0);
    expect(state.battleHistory[0].microKind).toBe('daily_bounty');
    expect(state.battleHistory[0].victory).toBe(false);
  });

  it('战绩多模式筛选准确隔离微挑战与常规模式，对比曲线文件名兼容旧版', () => {
    const dailyCfg = getDailyChallengeConfig('2027-01-02');
    const state = createGameState(undefined, 1, null, null, null, [], dailyCfg);

    // 构造 3 局混合战报：1 局常规连战 + 1 局残影速通 + 1 局每日悬赏
    startMicroChallenge(state, 'boss_echo', { bossKind: 'boss_robovac' });
    tickSeconds(state, 0.9);
    state.enemies = [];
    state.pendingSpawns = [];
    tickSeconds(state, 1.0);

    startMicroChallenge(state, 'daily_bounty');
    state.micro.timeRemainingSec = 0.05;
    tickSeconds(state, 0.2);

    const syntheticNormal = {
      ...state.battleHistory[0],
      id: 99,
      mode: 'boss_rush' as const,
      modeName: 'Boss 连战',
      microKind: undefined,
      microBossKind: undefined,
      microLabel: undefined,
      microStars: undefined,
    };
    const mixed = [syntheticNormal, ...state.battleHistory];

    const counts = countHistoryByFilter(mixed);
    expect(counts.all).toBe(3);
    expect(counts.boss_rush).toBe(1);
    expect(counts.micro).toBe(2);
    expect(counts.daily).toBe(0);

    expect(matchesHistoryFilter(syntheticNormal, 'boss_rush')).toBe(true);
    expect(matchesHistoryFilter(mixed[1], 'boss_rush')).toBe(false);
    expect(filterBattleHistory(mixed, 'micro')).toHaveLength(2);
    expect(filterBattleHistory(mixed, 'boss_rush')).toHaveLength(1);

    const microStats = buildHistoryComparisonStats(filterBattleHistory(mixed, 'micro'));
    expect(microStats.points.map((p) => p.shortMode)).toEqual(['残影', '悬赏']);

    expect(formatComparisonChartFilename(3, '2027-01-02')).toBe(
      'meow-arena-compare-3runs-20270102.png',
    );
    expect(formatComparisonChartFilename(3, '2027-01-02', 'all')).toBe(
      'meow-arena-compare-3runs-20270102.png',
    );
    expect(formatComparisonChartFilename(2, '2027-01-02', 'micro')).toBe(
      'meow-arena-compare-micro-2runs-20270102.png',
    );
  });
});

import { describe, expect, it } from 'vitest';
import {
  applyDailyClearStreak,
  buildDailyWaveQueue,
  computeDailySeed,
  DAILY_MAX_WAVES,
  getBeijingDateKey,
  getBossShortCode,
  getDailyChallengeConfig,
  getDailyRecordSignature,
  getEffectiveDailyStreak,
  isDailyStreakExpiring,
  normalizeDailyRecord,
} from '../src/game/daily';
import { ACHIEVEMENT_DEFS } from '../src/game/meta';
import {
  buildBattleReport,
  createBattleHistoryEntry,
  formatShareCardFilename,
  GAME_MODE_DEFS,
  getModeWaveLabel,
  normalizeBattleHistory,
} from '../src/game/modes';
import {
  createEmptyInput,
  createGameState,
  selectStartMode,
  setDailyChallenge,
  startNewGame,
  tickGame,
} from '../src/game/simulation';
import type { GameState } from '../src/game/types';
import { rollUpgradeChoices } from '../src/game/upgrades';

/** 按固定 60fps 推进指定秒数 */
function advance(state: GameState, seconds: number): void {
  const steps = Math.round(seconds * 60);
  for (let i = 0; i < steps; i++) {
    tickGame(state, createEmptyInput(), 1 / 60);
  }
}

describe('每日随机种子挑战与战报卡片导出元数据', () => {
  it('按北京时间 UTC+8 精准切日，相邻五天场景轮换互不重复', () => {
    const utcBeforeMidnight = Date.UTC(2027, 0, 1, 15, 59, 0); // 北京时间 2027-01-01 23:59
    const utcAfterMidnight = Date.UTC(2027, 0, 1, 16, 0, 0); // 北京时间 2027-01-02 00:00
    expect(getBeijingDateKey(utcBeforeMidnight)).toBe('2027-01-01');
    expect(getBeijingDateKey(utcAfterMidnight)).toBe('2027-01-02');

    const c1 = getDailyChallengeConfig('2027-01-01');
    const c2 = getDailyChallengeConfig('2027-01-02');
    const c3 = getDailyChallengeConfig('2027-01-03');
    const c4 = getDailyChallengeConfig('2027-01-04');
    const c5 = getDailyChallengeConfig('2027-01-05');
    expect(
      new Set([c1.startTheme, c2.startTheme, c3.startTheme, c4.startTheme, c5.startTheme]).size,
    ).toBe(5);

    // 同日种子严格确定，跨日种子互不相同且均为正整数
    expect(computeDailySeed('2027-01-01')).toBe(c1.seed);
    expect(c1.seed).toBeGreaterThan(0);
    expect(c1.seed).not.toBe(c2.seed);
    expect(c1.seedCode).toMatch(/^MA-270101-[0-9A-F]{4}$/);
    expect(c1.bossW5).not.toBe(c1.bossW10);
    expect(['MK-V', 'G-IX', 'K-9', 'O-IV']).toContain(getBossShortCode(c1.bossW5));
    expect(getBossShortCode('boss_nighthawk_drone')).toBe('O-IV');
    expect(getModeWaveLabel('daily', 7, '客厅')).toBe('每日 · 7/10');
  });

  it('每日挑战词条偏置权重生效且同一种子抽取结果 100% 可复现', () => {
    const cfg = getDailyChallengeConfig('2027-01-05');
    const runA = createGameState(undefined, 123, null, null, null, null, cfg);
    const runB = createGameState(undefined, 99999, null, null, null, null, cfg);
    selectStartMode(runA, 'daily');
    selectStartMode(runB, 'daily');
    startNewGame(runA, 'haru');
    startNewGame(runB, 'haru');

    // startNewGame 必须强制将 rngState 对齐每日种子
    expect(runA.rngState).toBe(cfg.seed);
    expect(runB.rngState).toBe(cfg.seed);
    expect(rollUpgradeChoices(runA, 3)).toEqual(rollUpgradeChoices(runB, 3));

    // 统计 300 次抽卡：3 个偏置词条的总出现率应显著高于 9 个非偏置词条的均值
    const counts = new Map<string, number>();
    for (let i = 0; i < 300; i++) {
      const picks = rollUpgradeChoices(runA, 3);
      for (const id of picks) {
        counts.set(id, (counts.get(id) ?? 0) + 1);
      }
    }
    const favoredAvg =
      cfg.favoredUpgrades.reduce((s, id) => s + (counts.get(id) ?? 0), 0) /
      cfg.favoredUpgrades.length;
    const totalAll = Array.from(counts.values()).reduce((s, n) => s + n, 0);
    const nonFavoredAvg = (totalAll - favoredAvg * cfg.favoredUpgrades.length) / 9;
    expect(favoredAvg).toBeGreaterThan(nonFavoredAvg * 1.8);
  });

  it('每日挑战支持场景预览、双 Boss 队列替换、W10 通关奖励及战报元数据记录', () => {
    const cfg = getDailyChallengeConfig('2027-02-14');
    const state = createGameState(undefined, 42, null, null, null, null, cfg);
    selectStartMode(state, 'daily');
    expect(state.arenaTheme).toBe(cfg.startTheme);

    const w5Queue = buildDailyWaveQueue(5, cfg);
    const w10Queue = buildDailyWaveQueue(10, cfg);
    expect(w5Queue).toContain(cfg.bossW5);
    expect(w10Queue).toContain(cfg.bossW10);

    startNewGame(state, 'chuyi');
    expect(state.mode).toBe('daily');
    expect(state.arenaTheme).toBe(cfg.startTheme);
    expect(state.bannerText).toContain(cfg.biasShortTag);

    // 模拟通关第 10 波
    state.wave = DAILY_MAX_WAVES;
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.enemies = [];
    const cansBefore = state.meta.cans;
    advance(state, 1.5);

    expect(state.phase).toBe('gameover');
    expect(state.victory).toBe(true);
    expect(state.meta.cans - cansBefore).toBeGreaterThanOrEqual(5 + GAME_MODE_DEFS.daily.clearCanBonus);
    expect(state.dailyRecord.todayCleared).toBe(true);
    expect(state.dailyRecord.totalDailyClears).toBe(1);
    expect(state.dailyRecord.currentStreak).toBe(1);
    expect(state.dailyRecord.bestStreak).toBe(1);
    expect(state.dailyRecord.lastClearedDate).toBe('2027-02-14');
    expect(state.dailyRecord.clearedBiases).toContain(cfg.biasId);
    expect(state.meta.achievements.daily_dawn).toBe(true);
    expect(state.newAchievements).toContain('daily_dawn');
    expect(state.dailyRecord.todayBestScore).toBe(state.score);
    expect(state.dailyRecord.todayBestTime).toBeGreaterThan(0);
    expect(state.newModeRecord).toBe(true);

    // 历史记录与简报均保留每日种子元数据
    const report = buildBattleReport(state);
    expect(report.dailyDateKey).toBe('2027-02-14');
    expect(report.dailySeedCode).toBe(cfg.seedCode);
    expect(report.dailyBiasName).toBe(cfg.biasName);
    expect(state.battleHistory[0].dailySeedCode).toBe(cfg.seedCode);
    expect(state.battleHistory[0].dailyBiasName).toBe(cfg.biasName);
  });

  it('跨天归一化自动清零当日榜并保留累计胜场，战报导出文件名安全合规', () => {
    const yesterday = {
      totalDailyClears: 4,
      lastPlayedDate: '2027-01-01',
      todayDateKey: '2027-01-01',
      todayCleared: true,
      todayBestScore: 5200,
      todayBestTime: 188.4,
      allTimeBestScore: 6800,
    };
    const sameDay = normalizeDailyRecord(yesterday, '2027-01-01');
    expect(sameDay.todayCleared).toBe(true);
    expect(sameDay.todayBestScore).toBe(5200);

    const nextDay = normalizeDailyRecord(yesterday, '2027-01-02');
    expect(nextDay.todayDateKey).toBe('2027-01-02');
    expect(nextDay.todayCleared).toBe(false);
    expect(nextDay.todayBestScore).toBe(0);
    expect(nextDay.todayBestTime).toBe(0);
    expect(nextDay.totalDailyClears).toBe(4);
    expect(nextDay.allTimeBestScore).toBe(6800);
    expect(nextDay.lastClearedDate).toBe('2027-01-01');
    expect(nextDay.currentStreak).toBe(1);
    expect(nextDay.bestStreak).toBe(1);
    expect(getDailyRecordSignature(nextDay)).toContain('4|2027-01-01|2027-01-01|1|1||2027-01-02|0|0|0|6800');

    // 验证 setDailyChallenge 实时刷新标题页场景预览
    const state = createGameState();
    selectStartMode(state, 'daily');
    const otherCfg = getDailyChallengeConfig('2027-01-02');
    setDailyChallenge(state, otherCfg, yesterday);
    expect(state.arenaTheme).toBe(otherCfg.startTheme);
    expect(state.dailyRecord.todayCleared).toBe(false);

    // 验证 PNG 文件名格式与历史反序列化保留每日字段
    const report = buildBattleReport(state);
    report.dailyDateKey = '2027-01-02';
    report.dailySeedCode = otherCfg.seedCode;
    report.dailyBiasName = otherCfg.biasName;
    report.rank = 'S+';
    report.victory = true;
    state.score = 6420;
    state.mode = 'daily';
    const entry = createBattleHistoryEntry(state, report, 7, 1798800000000);
    expect(formatShareCardFilename(entry)).toBe('meow-arena-daily-20270102-win-splus-6420.png');
    const restored = normalizeBattleHistory([entry]);
    expect(restored[0].dailySeedCode).toBe(otherCfg.seedCode);
    expect(restored[0].dailyBiasName).toBe(otherCfg.biasName);
  });

  it('每日连签统计：连续 3 天幂等累加、断签归零、旧档兼容与三枚专属成就解锁', () => {
    const legacy = normalizeDailyRecord(
      {
        totalDailyClears: 2,
        lastPlayedDate: '2027-03-01',
        todayDateKey: '2027-03-01',
        todayCleared: true,
        todayBestScore: 3100,
        todayBestTime: 165.2,
        allTimeBestScore: 4200,
      },
      '2027-03-01',
    );
    // v0.20 旧档今日已通自动补齐首日连签
    expect(legacy.lastClearedDate).toBe('2027-03-01');
    expect(legacy.currentStreak).toBe(1);
    expect(legacy.bestStreak).toBe(1);

    // 同日重复通关保持连签幂等不虚增
    applyDailyClearStreak(legacy, '2027-03-01', 'frost_ember_feast');
    expect(legacy.currentStreak).toBe(1);
    expect(legacy.bestStreak).toBe(1);
    expect(legacy.clearedBiases).toEqual(['frost_ember_feast']);

    // 次日待续签检测与续签 -> 连签 2
    const day2View = normalizeDailyRecord(legacy, '2027-03-02');
    expect(getEffectiveDailyStreak(day2View, '2027-03-02')).toBe(1);
    expect(isDailyStreakExpiring(day2View, '2027-03-02')).toBe(true);
    applyDailyClearStreak(day2View, '2027-03-02', 'static_zoomies');
    expect(day2View.currentStreak).toBe(2);
    expect(day2View.bestStreak).toBe(2);
    expect(isDailyStreakExpiring(day2View, '2027-03-02')).toBe(false);

    // 第 3 天通过模拟层通关结算，应同时解锁 daily_dawn、daily_streak_3 与 daily_seed_hunter
    const cfg3 = {
      ...getDailyChallengeConfig('2027-03-03'),
      biasId: 'lucky_jackpot' as const,
      biasName: '金罐狂欢',
      biasShortTag: '金罐',
    };
    const state = createGameState(undefined, 888, null, null, null, null, cfg3, day2View);
    selectStartMode(state, 'daily');
    startNewGame(state, 'haru');
    state.wave = DAILY_MAX_WAVES;
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.enemies = [];
    const cansBefore = state.meta.cans;
    advance(state, 1.5);

    expect(state.dailyRecord.currentStreak).toBe(3);
    expect(state.dailyRecord.bestStreak).toBe(3);
    expect(state.dailyRecord.clearedBiases).toHaveLength(3);
    expect(state.meta.achievements.daily_dawn).toBe(true);
    expect(state.meta.achievements.daily_streak_3).toBe(true);
    expect(state.meta.achievements.daily_seed_hunter).toBe(true);
    expect(state.meta.cans - cansBefore).toBeGreaterThanOrEqual(
      ACHIEVEMENT_DEFS.daily_dawn.rewardCans +
        ACHIEVEMENT_DEFS.daily_streak_3.rewardCans +
        ACHIEVEMENT_DEFS.daily_seed_hunter.rewardCans,
    );

    // 断签两天后归零 currentStreak 但保留 bestStreak 与 clearedBiases
    const broken = normalizeDailyRecord(state.dailyRecord, '2027-03-06');
    expect(broken.currentStreak).toBe(0);
    expect(broken.bestStreak).toBe(3);
    expect(broken.clearedBiases).toHaveLength(3);
  });
});

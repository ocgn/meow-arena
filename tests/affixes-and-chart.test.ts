import { describe, expect, it } from 'vitest';
import {
  applyDoubleEliteToQueue,
  BOSS_AFFIX_DEFS,
  BOSS_AFFIX_ORDER,
  computeBossAffixMods,
  formatBossAffixTags,
  getBossAffixSignature,
  normalizeBossAffixes,
  scaleBossWindup,
  toggleBossAffix,
} from '../src/game/affixes';
import { buildWaveQueue, computeEnemyWaveStats } from '../src/game/arena';
import {
  buildBattleReport,
  buildHistoryComparisonStats,
  createBattleHistoryEntry,
  formatComparisonChartFilename,
  normalizeBattleHistory,
} from '../src/game/modes';
import {
  createEmptyInput,
  createGameState,
  returnToTitle,
  selectStartMode,
  setSelectedAffixes,
  spawnEnemy,
  startNewGame,
  startTrainingDojo,
  tickGame,
  toggleSelectedAffix,
} from '../src/game/simulation';
import type { BattleHistoryEntry } from '../src/game/types';

const DT = 1 / 60;

describe('进阶 Boss 挑战词缀（v0.28）', () => {
  it('默认值、脏数据归一化清洗、切换、签名与倍率计算准确无误', () => {
    expect(BOSS_AFFIX_ORDER).toEqual(['frenzy', 'bullet_storm', 'double_elite']);
    expect(normalizeBossAffixes(null)).toEqual([]);
    expect(normalizeBossAffixes('["double_elite","bad_id","frenzy","frenzy"]')).toEqual([
      'frenzy',
      'double_elite',
    ]);
    expect(normalizeBossAffixes('bullet_storm,unknown')).toEqual(['bullet_storm']);

    let list = toggleBossAffix([], 'double_elite');
    list = toggleBossAffix(list, 'frenzy');
    expect(list).toEqual(['frenzy', 'double_elite']);
    expect(getBossAffixSignature(list)).toBe('frenzy,double_elite');
    expect(formatBossAffixTags(list)).toBe('狂暴·双精英');

    const baseMods = computeBossAffixMods([]);
    expect(baseMods.count).toBe(0);
    expect(baseMods.scoreMult).toBe(1);
    expect(baseMods.bossCanBonus).toBe(0);
    expect(baseMods.extraOrbs).toBe(0);

    const allMods = computeBossAffixMods(BOSS_AFFIX_ORDER);
    expect(allMods.count).toBe(3);
    expect(allMods.bossSpeedMult).toBeCloseTo(1.22, 4);
    expect(allMods.bossCooldownMult).toBeCloseTo(0.76, 4);
    expect(allMods.extraOrbs).toBe(2);
    expect(allMods.extraStrikes).toBe(1);
    expect(allMods.scoreMult).toBeCloseTo(1.7, 4);
    expect(allMods.bossCanBonus).toBe(28);
    expect(allMods.clearCanBonus).toBe(30);
    expect(scaleBossWindup(0.35, allMods)).toBe(0.34);
    expect(scaleBossWindup(0.8, allMods)).toBeCloseTo(0.68, 2);
  });

  it('双倍精英词缀正确注入常规波 W3+ 与 Boss 波护卫，且不影响 W1/W2', () => {
    expect(applyDoubleEliteToQueue(buildWaveQueue(1), 1, 'endless', true)).toEqual(buildWaveQueue(1));
    expect(applyDoubleEliteToQueue(buildWaveQueue(2), 2, 'endless', true)).toEqual(buildWaveQueue(2));

    const w3Base = buildWaveQueue(3);
    const w3Affix = applyDoubleEliteToQueue(w3Base, 3, 'endless', true);
    const baseW3Elites = w3Base.filter((k) => k === 'elite_mouse' || k === 'elite_yarn').length;
    const affixW3Elites = w3Affix.filter((k) => k === 'elite_mouse' || k === 'elite_yarn').length;
    expect(affixW3Elites).toBe(baseW3Elites * 2);

    const w5Affix = applyDoubleEliteToQueue(buildWaveQueue(5), 5, 'endless', true);
    expect(w5Affix.filter((k) => k === 'elite_mouse' || k === 'elite_yarn').length).toBeGreaterThanOrEqual(2);

    const rushAffix = applyDoubleEliteToQueue(['mouse', 'boss_robovac', 'yarn'], 1, 'boss_rush', true);
    expect(rushAffix.filter((k) => k === 'elite_mouse' || k === 'elite_yarn').length).toBe(2);
  });

  it('局内词缀快照隔离：狂暴提速、弹幕加量、Boss 击破额外观测及道场隔离', () => {
    const state = createGameState();
    selectStartMode(state, 'boss_rush');
    setSelectedAffixes(state, ['frenzy', 'bullet_storm', 'double_elite']);
    startNewGame(state, 'haru');

    expect(state.activeAffixes).toEqual(['frenzy', 'bullet_storm', 'double_elite']);
    // Boss 连战 W1 开启双倍精英后应额外追加 2 名护卫精英
    expect(
      state.pendingSpawns.filter((k) => k === 'elite_mouse' || k === 'elite_yarn').length,
    ).toBe(2);

    // 局中修改选角预设不应污染正在进行中的本局词缀快照
    toggleSelectedAffix(state, 'frenzy');
    expect(state.selectedAffixes).toEqual(['bullet_storm', 'double_elite']);
    expect(state.activeAffixes).toEqual(['frenzy', 'bullet_storm', 'double_elite']);

    // 狂暴词缀提升 Boss 移速并附加横幅短标
    const baseSpeed = computeEnemyWaveStats('boss_robovac', 5).speed;
    const boss = spawnEnemy(state, 'boss_robovac', { x: 260, y: 150 });
    expect(boss.speed).toBeCloseTo(baseSpeed * 1.22, 3);
    expect(state.bannerText).toContain('狂暴·弹幕·双精英');

    // 验证弹幕风暴在 Boss 进入二阶段时额外发射 +2 颗弹幕（MK-V 原 6 → 8）
    boss.hp = Math.floor(boss.maxHp * 0.45);
    boss.burnTimer = 0.6;
    boss.burnTickTimer = 0.01;
    boss.burnDamage = 5;
    state.enemyOrbs = [];
    tickGame(state, createEmptyInput(), DT);
    expect(boss.bossPhase).toBe(2);
    expect(state.enemyOrbs.length).toBe(8);

    // 击破 Boss 时享受词缀额外罐头奖励与积分倍率（先跳过转阶段顿帧）
    state.hitstopTimer = 0;
    const cansBefore = state.meta.cans;
    const scoreBefore = state.score;
    boss.hp = 1;
    boss.burnTimer = 0.6;
    boss.burnTickTimer = 0.01;
    boss.burnDamage = 5;
    tickGame(state, createEmptyInput(), DT);
    expect(state.meta.cans - cansBefore).toBeGreaterThanOrEqual(25 + BOSS_AFFIX_DEFS.frenzy.bossCanBonus + BOSS_AFFIX_DEFS.bullet_storm.bossCanBonus + BOSS_AFFIX_DEFS.double_elite.bossCanBonus);
    expect(state.score).toBeGreaterThan(scoreBefore + boss.scoreValue);

    // 战报与历史快照正确保留词缀，兼容旧档无 affixes 字段
    const report = buildBattleReport(state);
    expect(report.affixes).toEqual(['frenzy', 'bullet_storm', 'double_elite']);
    const entry = createBattleHistoryEntry(state, report, 1, 1700000000000);
    const restored = normalizeBattleHistory([entry, { ...entry, id: 2, affixes: undefined }]);
    expect(restored[0].affixes).toEqual(['frenzy', 'bullet_storm', 'double_elite']);
    expect(restored[1].affixes).toBeUndefined();

    // 进入道场必须清空 activeAffixes 但保留玩家偏好 selectedAffixes
    returnToTitle(state);
    setSelectedAffixes(state, ['frenzy']);
    startTrainingDojo(state, 'chuyi');
    expect(state.activeAffixes).toEqual([]);
    expect(state.selectedAffixes).toEqual(['frenzy']);
  });
});

describe('战绩对比曲线图数据聚合与导出文件名（v0.28）', () => {
  it('空列表与单局基线安全处理', () => {
    const empty = buildHistoryComparisonStats([]);
    expect(empty.runCount).toBe(0);
    expect(empty.points).toEqual([]);
    expect(empty.scoreDeltaPct).toBeNull();

    const one: BattleHistoryEntry = {
      id: 1,
      endedAt: 1000,
      mode: 'sprint10',
      modeName: '极速十波',
      arenaTheme: 'living',
      victory: true,
      wave: 10,
      maxWaves: 10,
      score: 3200,
      maxCombo: 22,
      kills: 54,
      durationSec: 185,
      formattedDuration: '03:05',
      rank: 'S',
      rankColor: '#FFD166',
      haruDamage: 1200,
      chuyiDamage: 800,
      totalDamage: 2000,
      haruSharePct: 60,
      chuyiSharePct: 40,
      mvpCat: 'haru',
      haruSkin: 'classic',
      chuyiSkin: 'classic',
      perfectDodges: 3,
      dodgeAttempts: 10,
      perfectDodgeRatePct: 30,
      damageTaken: 45,
      shieldBlocks: 2,
      crits: 9,
      maxSingleHit: 120,
      chargeAttacks: 6,
      duoUlts: 2,
      cansEarned: 88,
      topUpgrades: [],
      activeSynergies: [],
      affixes: ['frenzy'],
    };
    const stats = buildHistoryComparisonStats([one]);
    expect(stats.runCount).toBe(1);
    expect(stats.bestScore).toBe(3200);
    expect(stats.avgScore).toBe(3200);
    expect(stats.scoreDeltaPct).toBeNull();
    expect(stats.winCount).toBe(1);
    expect(stats.affixRunCount).toBe(1);
    expect(stats.overallHaruPct).toBe(60);
    expect(stats.overallChuyiPct).toBe(40);
  });

  it('多局历史按时间正序反转并精准计算进步百分比、双猫累计占比与安全文件名', () => {
    const mk = (id: number, score: number, haru: number, chuyi: number, dodgePct: number, victory: boolean, affixes?: BattleHistoryEntry['affixes']): BattleHistoryEntry => ({
      id,
      endedAt: id * 1000,
      mode: 'boss_rush',
      modeName: 'Boss 连战',
      arenaTheme: 'study',
      victory,
      wave: victory ? 3 : 2,
      maxWaves: 3,
      score,
      maxCombo: 18,
      kills: 15,
      durationSec: 120,
      formattedDuration: '02:00',
      rank: victory ? 'S+' : 'B',
      rankColor: victory ? '#FFF07C' : '#9BE888',
      haruDamage: haru,
      chuyiDamage: chuyi,
      totalDamage: haru + chuyi,
      haruSharePct: Math.round((haru / (haru + chuyi)) * 100),
      chuyiSharePct: 100 - Math.round((haru / (haru + chuyi)) * 100),
      mvpCat: haru >= chuyi ? 'haru' : 'chuyi',
      haruSkin: 'classic',
      chuyiSkin: 'classic',
      perfectDodges: 4,
      dodgeAttempts: 10,
      perfectDodgeRatePct: dodgePct,
      damageTaken: 30,
      shieldBlocks: 1,
      crits: 7,
      maxSingleHit: 160,
      chargeAttacks: 4,
      duoUlts: 1,
      cansEarned: 60,
      topUpgrades: [],
      activeSynergies: [],
      ...(affixes ? { affixes } : {}),
    });

    // 历史列表倒序存储（index 0 最新）
    const descHistory = [
      mk(3, 4500, 900, 1100, 60, true, ['frenzy', 'bullet_storm']),
      mk(2, 3600, 1000, 600, 40, true),
      mk(1, 3000, 700, 700, 20, false, ['double_elite']),
    ];
    const stats = buildHistoryComparisonStats(descHistory);
    expect(stats.runCount).toBe(3);
    expect(stats.points.map((p) => p.score)).toEqual([3000, 3600, 4500]);
    expect(stats.bestScore).toBe(4500);
    expect(stats.avgScore).toBe(3700);
    expect(stats.latestScore).toBe(4500);
    expect(stats.scoreDeltaPct).toBe(50);
    expect(stats.avgDodgeRatePct).toBe(40);
    expect(stats.winCount).toBe(2);
    expect(stats.affixRunCount).toBe(2);
    expect(stats.totalHaruDamage).toBe(2600);
    expect(stats.totalChuyiDamage).toBe(2400);
    expect(stats.overallHaruPct).toBe(52);
    expect(stats.overallChuyiPct).toBe(48);

    expect(formatComparisonChartFilename(3, '2027-01-01')).toBe('meow-arena-compare-3runs-20270101.png');
    expect(formatComparisonChartFilename(5)).toBe('meow-arena-compare-5runs.png');
  });
});

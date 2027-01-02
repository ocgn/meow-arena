import { describe, expect, it } from 'vitest';
import {
  ACHIEVEMENT_DEFS,
  ACHIEVEMENT_ORDER,
  evaluateAchievements,
  normalizeMetaProgress,
} from '../src/game/meta';
import {
  appendBattleHistory,
  buildBattleReport,
  createBattleHistoryEntry,
  formatHistoryTime,
  GAME_MODE_DEFS,
  getBattleHistorySignature,
  MAX_BATTLE_HISTORY,
  normalizeBattleHistory,
} from '../src/game/modes';
import {
  createEmptyInput,
  createGameState,
  selectStartMode,
  spawnEnemy,
  startNewGame,
  tickGame,
} from '../src/game/simulation';
import type { GameState } from '../src/game/types';

/** 按固定 60fps 推进指定秒数 */
function advance(state: GameState, seconds: number): void {
  const steps = Math.round(seconds * 60);
  for (let i = 0; i < steps; i++) {
    tickGame(state, createEmptyInput(), 1 / 60);
  }
}

describe('模式专属成就徽章与最近 5 局战绩回顾', () => {
  it('新增 4 枚阶段六成就在元数据和存档归一化中保持完整与兼容', () => {
    expect(ACHIEVEMENT_ORDER).toHaveLength(26);
    expect(ACHIEVEMENT_ORDER.slice(12)).toEqual([
      'sprint10_clear',
      'boss_rush_clear',
      'balanced_duo_mvp',
      'flawless_clear',
      'daily_dawn',
      'daily_streak_3',
      'daily_seed_hunter',
      'combo_rank_s',
      'combo_rank_ss',
      'combo_legend',
      'dash_cancel_master',
      'onsen_pilgrim',
      'tour_six_realms',
      'double_event_lucky',
    ]);
    expect(ACHIEVEMENT_DEFS.sprint10_clear.iconIndex).toBe(12);
    expect(ACHIEVEMENT_DEFS.boss_rush_clear.iconIndex).toBe(13);
    expect(ACHIEVEMENT_DEFS.balanced_duo_mvp.iconIndex).toBe(14);
    expect(ACHIEVEMENT_DEFS.flawless_clear.iconIndex).toBe(15);
    expect(ACHIEVEMENT_DEFS.daily_dawn.iconIndex).toBe(16);
    expect(ACHIEVEMENT_DEFS.daily_streak_3.iconIndex).toBe(17);
    expect(ACHIEVEMENT_DEFS.daily_seed_hunter.iconIndex).toBe(18);
    expect(ACHIEVEMENT_DEFS.combo_rank_s.iconIndex).toBe(19);
    expect(ACHIEVEMENT_DEFS.combo_rank_ss.iconIndex).toBe(20);
    expect(ACHIEVEMENT_DEFS.combo_legend.iconIndex).toBe(21);
    expect(ACHIEVEMENT_DEFS.dash_cancel_master.iconIndex).toBe(22);
    expect(ACHIEVEMENT_DEFS.onsen_pilgrim.iconIndex).toBe(23);
    expect(ACHIEVEMENT_DEFS.tour_six_realms.iconIndex).toBe(24);
    expect(ACHIEVEMENT_DEFS.double_event_lucky.iconIndex).toBe(25);

    const legacy = normalizeMetaProgress({ stats: { totalKills: 9 } as never });
    expect(legacy.stats.totalBalancedDuoRuns).toBe(0);
    expect(legacy.stats.totalFlawlessClears).toBe(0);
    expect(legacy.achievements.sprint10_clear).toBe(false);
    expect(legacy.achievements.flawless_clear).toBe(false);

    // 已有历史通关记录的老玩家在评估时应可解锁模式通关成就且仅发一次奖励
    const unlocked = evaluateAchievements(legacy, {
      wave: 1,
      maxCombo: 0,
      bestWave: 1,
      bestCombo: 0,
      sprint10Clears: 1,
      bossRushClears: 1,
    });
    expect(unlocked).toContain('sprint10_clear');
    expect(unlocked).toContain('boss_rush_clear');
    expect(legacy.cans).toBe(
      ACHIEVEMENT_DEFS.first_paw.rewardCans +
        ACHIEVEMENT_DEFS.sprint10_clear.rewardCans +
        ACHIEVEMENT_DEFS.boss_rush_clear.rewardCans,
    );
  });

  it('「双猫平分秋色」严格校验总伤 ≥ 300 且双猫输出占比均处于 40%–60%', () => {
    const endByEnemyHit = (haruDmg: number, chuyiDmg: number): GameState => {
      const state = createGameState(undefined, 7101);
      startNewGame(state, 'haru');
      state.waveState = 'fighting';
      state.pendingSpawns = [];
      state.runStats.damageByCat.haru = haruDmg;
      state.runStats.damageByCat.chuyi = chuyiDmg;
      // 让双猫处于濒危并接触一只敌人触发真实战败结算
      state.player.roster.haru.hp = 1;
      state.player.roster.chuyi.fainted = true;
      state.player.roster.chuyi.hp = 0;
      state.player.invulnTimer = 0;
      state.player.shieldCharges = 0;
      const foe = spawnEnemy(state, 'mouse', { x: state.player.x, y: state.player.y });
      foe.damage = 20;
      advance(state, 0.1);
      return state;
    };

    // 总输出不足 300 不解锁
    const lowTotal = endByEnemyHit(120, 120);
    expect(lowTotal.phase).toBe('gameover');
    expect(lowTotal.meta.achievements.balanced_duo_mvp).toBe(false);
    expect(lowTotal.battleHistory).toHaveLength(1);

    // 占比失衡（39% / 61%）不解锁
    const unbalanced = endByEnemyHit(195, 305);
    expect(unbalanced.meta.achievements.balanced_duo_mvp).toBe(false);

    // 边界 40% / 60% 且总伤 500 正常解锁并发奖
    const edge = endByEnemyHit(200, 300);
    expect(edge.meta.achievements.balanced_duo_mvp).toBe(true);
    expect(edge.meta.stats.totalBalancedDuoRuns).toBe(1);
    expect(edge.newAchievements).toContain('balanced_duo_mvp');
    expect(edge.meta.cans).toBe(ACHIEVEMENT_DEFS.balanced_duo_mvp.rewardCans);
    expect(edge.battleHistory[0].cansEarned).toBe(ACHIEVEMENT_DEFS.balanced_duo_mvp.rewardCans);
  });

  it('「无伤通关大师」仅在零 HP 承伤通关时解锁（允许护盾挡伤，承伤 > 0 不解锁）', () => {
    // 场景 A：极速十波承伤 > 0 通关 → 解锁 sprint10_clear 但不解锁 flawless_clear
    const damagedClear = createGameState(undefined, 7201);
    selectStartMode(damagedClear, 'sprint10');
    startNewGame(damagedClear, 'chuyi');
    damagedClear.runStats.damageTaken = 12;
    damagedClear.wave = 10;
    damagedClear.waveState = 'fighting';
    damagedClear.pendingSpawns = [];
    damagedClear.enemies = [];
    advance(damagedClear, 1.5);

    expect(damagedClear.victory).toBe(true);
    expect(damagedClear.meta.achievements.sprint10_clear).toBe(true);
    expect(damagedClear.meta.achievements.flawless_clear).toBe(false);
    expect(damagedClear.meta.stats.totalFlawlessClears).toBe(0);
    expect(damagedClear.meta.cans).toBe(
      5 +
        GAME_MODE_DEFS.sprint10.clearCanBonus +
        ACHIEVEMENT_DEFS.wave_3_guard.rewardCans +
        ACHIEVEMENT_DEFS.sprint10_clear.rewardCans,
    );

    // 场景 B：护盾挡伤但 damageTaken === 0 通关 → 解锁 flawless_clear
    const shieldClear = createGameState(undefined, 7202);
    selectStartMode(shieldClear, 'sprint10');
    startNewGame(shieldClear, 'haru');
    shieldClear.runStats.shieldBlocks = 2;
    shieldClear.runStats.damageTaken = 0;
    shieldClear.wave = 10;
    shieldClear.waveState = 'fighting';
    shieldClear.pendingSpawns = [];
    shieldClear.enemies = [];
    advance(shieldClear, 1.5);

    expect(shieldClear.victory).toBe(true);
    expect(shieldClear.meta.achievements.flawless_clear).toBe(true);
    expect(shieldClear.meta.stats.totalFlawlessClears).toBe(1);
    expect(shieldClear.battleHistory[0].shieldBlocks).toBe(2);
    expect(shieldClear.battleHistory[0].damageTaken).toBe(0);
  });

  it('战绩历史严格保留最近 5 局倒序排列，并能安全过滤坏数据', () => {
    const state = createGameState(undefined, 7301);
    startNewGame(state, 'haru');
    let history = state.battleHistory;
    for (let i = 1; i <= 7; i++) {
      state.score = i * 1000;
      state.wave = i;
      state.upgrades.frost_paw = 1;
      state.upgrades.ember_spark = 1;
      const report = buildBattleReport(state);
      const entry = createBattleHistoryEntry(state, report, i, 1700000000000 + i * 60000);
      history = appendBattleHistory(history, entry);
    }

    expect(history).toHaveLength(MAX_BATTLE_HISTORY);
    expect(history.map((e) => e.id)).toEqual([7, 6, 5, 4, 3]);
    expect(history[0].score).toBe(7000);
    expect(history[0].activeSynergies.some((s) => s.id === 'frost_ember')).toBe(true);
    expect(formatHistoryTime(0)).toBe('');
    expect(formatHistoryTime(history[0].endedAt)).toMatch(/^\d{2}\/\d{2} \d{2}:\d{2}$/);
    expect(getBattleHistorySignature(history)).toContain('7:endless:0:7000:7');

    // 破坏性脏数据归一化测试
    const cleaned = normalizeBattleHistory([
      null,
      {
        id: -3,
        mode: 'invalid_mode',
        arenaTheme: 'moon_base',
        rank: 'SSS',
        haruDamage: 120,
        chuyiDamage: 80,
        haruSkin: 'fake_skin',
        chuyiSkin: 'moon_lynx',
        topUpgrades: [{ id: 'unknown_upg', stacks: 5 }, { id: 'sharp_claws', stacks: 2 }],
        activeSynergies: [{ id: 'bad_syn' }, { id: 'static_chain' }],
      },
      'corrupt_string',
    ]);
    expect(cleaned).toHaveLength(1);
    expect(cleaned[0].mode).toBe('endless');
    expect(cleaned[0].arenaTheme).toBe('living');
    expect(cleaned[0].rank).toBe('C');
    expect(cleaned[0].haruSkin).toBe('classic');
    expect(cleaned[0].chuyiSkin).toBe('moon_lynx');
    expect(cleaned[0].haruSharePct).toBe(60);
    expect(cleaned[0].chuyiSharePct).toBe(40);
    expect(cleaned[0].topUpgrades.map((u) => u.id)).toEqual(['sharp_claws']);
    expect(cleaned[0].activeSynergies.map((s) => s.id)).toEqual(['static_chain']);
  });
});

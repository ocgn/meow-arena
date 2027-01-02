import { describe, expect, it } from 'vitest';
import { resolveBgmTrack } from '../src/audio/bgm-patterns';
import { ACHIEVEMENT_DEFS } from '../src/game/meta';
import {
  buildBattleReport,
  buildBossRushQueue,
  formatDuration,
  GAME_MODE_DEFS,
  GAME_MODE_ORDER,
  getBossRushEffectiveWave,
  getModeRecordsSignature,
  getModeWaveLabel,
  normalizeModeRecords,
} from '../src/game/modes';
import {
  castDuoUlt,
  chooseUpgrade,
  createEmptyInput,
  createGameState,
  selectStartMode,
  spawnEnemy,
  startNewGame,
  tickGame,
  triggerCatSwap,
} from '../src/game/simulation';
import type { GameState, InputState } from '../src/game/types';

/** 按固定 60fps 推进指定秒数 */
function advance(state: GameState, seconds: number, inputBuilder?: (i: number) => InputState): void {
  const steps = Math.round(seconds * 60);
  for (let i = 0; i < steps; i++) {
    tickGame(state, inputBuilder ? inputBuilder(i) : createEmptyInput(), 1 / 60);
  }
}

describe('三大游戏模式、通关流程与战斗简报', () => {
  it('模式元数据、秒表格式化、波次标签与纪录归一化健壮无误', () => {
    expect(GAME_MODE_ORDER).toEqual(['endless', 'sprint10', 'boss_rush', 'daily']);
    expect(GAME_MODE_DEFS.endless.maxWaves).toBe(0);
    expect(GAME_MODE_DEFS.sprint10.maxWaves).toBe(10);
    expect(GAME_MODE_DEFS.boss_rush.maxWaves).toBe(6);

    expect(formatDuration(0)).toBe('00:00');
    expect(formatDuration(65.9)).toBe('01:05');
    expect(formatDuration(-5)).toBe('00:00');
    expect(formatDuration(Number.NaN)).toBe('00:00');

    expect(getModeWaveLabel('endless', 4, '客厅')).toBe('客厅 · W4');
    expect(getModeWaveLabel('sprint10', 10, '阳台')).toBe('十波 · 10/10');
    expect(getModeWaveLabel('boss_rush', 2, '阳台')).toBe('连战 · 2/6');

    const normalized = normalizeModeRecords({
      sprint10Clears: 2.8,
      bestSprintTime: 142.345,
      bestSprintScore: -10,
      bossRushClears: Number.NaN as unknown as number,
    });
    expect(normalized).toEqual({
      sprint10Clears: 2,
      bestSprintTime: 142.35,
      bestSprintScore: 0,
      bossRushClears: 0,
      bestBossRushTime: 0,
      bestBossRushScore: 0,
    });
    expect(getModeRecordsSignature(normalized)).toContain('2|142.35|0');
  });

  it('极速十波在第 10 波清场后触发胜利凯旋、发放额外猫罐头并刷新最佳通关时间', () => {
    const state = createGameState(undefined, 9001);
    selectStartMode(state, 'sprint10');
    startNewGame(state, 'haru');
    expect(state.mode).toBe('sprint10');
    expect(state.victory).toBe(false);

    // 推进纯战斗计时（暂停与升级不应计入 runDuration）
    advance(state, 1.2);
    const activeTime = state.runDuration;
    expect(activeTime).toBeGreaterThan(1.0);
    state.phase = 'paused';
    advance(state, 1.0);
    expect(state.runDuration).toBeCloseTo(activeTime, 4);
    state.phase = 'playing';

    // 模拟清完第 10 波
    state.wave = 10;
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.enemies = [];
    const cansBefore = state.meta.cans;
    advance(state, 1.5);

    expect(state.phase).toBe('gameover');
    expect(state.victory).toBe(true);
    expect(state.player.anim).toBe('victory');
    // 波次通关 5 罐 + 极速十波额外 30 罐 + 客厅小卫士 15 罐 + 极速十波通关者 35 罐 + 无伤通关大师 60 罐
    expect(state.newAchievements).toContain('wave_3_guard');
    expect(state.newAchievements).toContain('sprint10_clear');
    expect(state.newAchievements).toContain('flawless_clear');
    expect(state.meta.cans - cansBefore).toBe(
      5 +
        GAME_MODE_DEFS.sprint10.clearCanBonus +
        ACHIEVEMENT_DEFS.wave_3_guard.rewardCans +
        ACHIEVEMENT_DEFS.sprint10_clear.rewardCans +
        ACHIEVEMENT_DEFS.flawless_clear.rewardCans,
    );
    expect(state.modeRecords.sprint10Clears).toBe(1);
    expect(state.modeRecords.bestSprintTime).toBeGreaterThan(0);
    expect(state.newModeRecord).toBe(true);
    expect(state.battleHistory).toHaveLength(1);
    expect(state.battleHistory[0].victory).toBe(true);
    expect(state.battleHistory[0].mode).toBe('sprint10');
    expect(state.audioEvents.some((ev) => ev.type === 'run_victory')).toBe(true);

    // 胜利 BGM 应切至明亮上扬版序曲，而非战败慢放
    const bgm = resolveBgmTrack(state);
    expect(bgm.track).toBe('title');
    expect(bgm.playbackRate).toBeGreaterThan(1);
    expect(bgm.filterCutoff).toBeGreaterThan(4500);
  });

  it('Boss 连战依次轮换 MK-V→G-IX→K-9→O-IV→E-X→T-VI，支持双连强化选卡、伙伴唤醒与六冠通关', () => {
    expect(buildBossRushQueue(1)).toContain('boss_robovac');
    expect(buildBossRushQueue(2)).toContain('boss_vacuum_golem');
    expect(buildBossRushQueue(3)).toContain('boss_mecha_hound');
    expect(buildBossRushQueue(4)).toContain('boss_nighthawk_drone');
    expect(buildBossRushQueue(5)).toContain('boss_espresso_titan');
    expect(buildBossRushQueue(6)).toContain('boss_onsen_tanuki');
    expect(getBossRushEffectiveWave(1)).toBe(5);
    expect(getBossRushEffectiveWave(2)).toBe(10);
    expect(getBossRushEffectiveWave(3)).toBe(15);
    expect(getBossRushEffectiveWave(4)).toBe(20);
    expect(getBossRushEffectiveWave(5)).toBe(25);
    expect(getBossRushEffectiveWave(6)).toBe(30);

    const state = createGameState(undefined, 9002);
    selectStartMode(state, 'boss_rush');
    startNewGame(state, 'haru');
    expect(state.arenaTheme).toBe('living');
    expect(state.pendingSpawns).toContain('boss_robovac');
    expect(state.player.synergy).toBe(60);

    // 模拟伙伴阵亡且击败第 1 场 Boss → 伙伴自动唤醒、进入双连选卡
    state.player.roster.chuyi.fainted = true;
    state.player.roster.chuyi.hp = 0;
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.enemies = [];
    advance(state, 1.3);

    expect(state.phase).toBe('upgrade');
    expect(state.pendingUpgradePicks).toBe(2);
    expect(state.player.roster.chuyi.fainted).toBe(false);
    expect(state.player.roster.chuyi.hp).toBeGreaterThan(0);

    // 选第 1 张词条后仍留在强化界面（余 1 项），选第 2 张后进入阳台 G-IX
    const pick1 = state.upgradeChoices[0];
    expect(chooseUpgrade(state, pick1)).toBe(true);
    expect(state.phase).toBe('upgrade');
    expect(state.pendingUpgradePicks).toBe(1);
    const pick2 = state.upgradeChoices[0];
    expect(chooseUpgrade(state, pick2)).toBe(true);
    expect(state.phase).toBe('playing');
    expect(state.wave).toBe(2);
    expect(state.arenaTheme).toBe('balcony');
    expect(state.pendingSpawns).toContain('boss_vacuum_golem');

    // 验证 W2 G-IX 确实按 W10 阶梯缩放（880 HP）
    const golem = spawnEnemy(state, 'boss_vacuum_golem', { x: 240, y: 120 });
    expect(golem.maxHp).toBe(880);

    // 清理第 2 场并选完双连卡进入深夜书房 K-9（W15 阶梯 1196 HP）
    state.enemies = [];
    state.pendingSpawns = [];
    state.waveState = 'fighting';
    advance(state, 1.3);
    expect(state.phase).toBe('upgrade');
    chooseUpgrade(state, state.upgradeChoices[0]);
    chooseUpgrade(state, state.upgradeChoices[0]);
    expect(state.wave).toBe(3);
    expect(state.arenaTheme).toBe('study');
    expect(state.pendingSpawns).toContain('boss_mecha_hound');
    const hound = spawnEnemy(state, 'boss_mecha_hound', { x: 240, y: 120 });
    expect(hound.maxHp).toBe(1196);

    // 清理第 3 场并选完双连卡进入暖阳温室 O-IV（W20 阶梯 1446 HP）
    state.enemies = [];
    state.pendingSpawns = [];
    state.waveState = 'fighting';
    advance(state, 1.3);
    expect(state.phase).toBe('upgrade');
    chooseUpgrade(state, state.upgradeChoices[0]);
    chooseUpgrade(state, state.upgradeChoices[0]);
    expect(state.wave).toBe(4);
    expect(state.arenaTheme).toBe('greenhouse');
    expect(state.pendingSpawns).toContain('boss_nighthawk_drone');
    const hawk = spawnEnemy(state, 'boss_nighthawk_drone', { x: 240, y: 120 });
    expect(hawk.maxHp).toBe(1446);

    // 清理第 4 场并选完双连卡进入雨夜咖啡 E-X（W25 阶梯 1849 HP）
    state.enemies = [];
    state.pendingSpawns = [];
    state.waveState = 'fighting';
    advance(state, 1.3);
    expect(state.phase).toBe('upgrade');
    chooseUpgrade(state, state.upgradeChoices[0]);
    chooseUpgrade(state, state.upgradeChoices[0]);
    expect(state.wave).toBe(5);
    expect(state.arenaTheme).toBe('cafe');
    expect(state.pendingSpawns).toContain('boss_espresso_titan');
    const titan = spawnEnemy(state, 'boss_espresso_titan', { x: 240, y: 120 });
    expect(titan.maxHp).toBe(1849);

    // 清理第 5 场并选完双连卡进入晴雪温泉 T-VI（W30 阶梯 2232 HP）
    state.enemies = [];
    state.pendingSpawns = [];
    state.waveState = 'fighting';
    advance(state, 1.3);
    expect(state.phase).toBe('upgrade');
    chooseUpgrade(state, state.upgradeChoices[0]);
    chooseUpgrade(state, state.upgradeChoices[0]);
    expect(state.wave).toBe(6);
    expect(state.arenaTheme).toBe('onsen');
    expect(state.pendingSpawns).toContain('boss_onsen_tanuki');
    const tanuki = spawnEnemy(state, 'boss_onsen_tanuki', { x: 240, y: 120 });
    expect(tanuki.maxHp).toBe(2232);

    // 通关第 6 场 Boss 达成 Boss 连战六冠胜利
    state.enemies = [];
    state.pendingSpawns = [];
    state.waveState = 'fighting';
    const cansBefore = state.meta.cans;
    advance(state, 1.4);
    expect(state.phase).toBe('gameover');
    expect(state.victory).toBe(true);
    expect(state.newAchievements).toContain('boss_rush_clear');
    expect(state.newAchievements).toContain('flawless_clear');
    expect(state.meta.cans - cansBefore).toBe(
      5 +
        GAME_MODE_DEFS.boss_rush.clearCanBonus +
        ACHIEVEMENT_DEFS.boss_rush_clear.rewardCans +
        ACHIEVEMENT_DEFS.flawless_clear.rewardCans,
    );
    expect(state.modeRecords.bossRushClears).toBe(1);
    expect(state.modeRecords.bestBossRushScore).toBe(state.score);
    expect(state.battleHistory).toHaveLength(1);
    expect(state.battleHistory[0].mode).toBe('boss_rush');
    expect(state.battleHistory[0].victory).toBe(true);
  });

  it('精确追踪双猫输出占比、合体共鸣均分、灼烧来源、完美闪避率与综合评级', () => {
    const state = createGameState(undefined, 9003);
    startNewGame(state, 'haru');
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.enemies = [];

    // Haru 挥爪攻击测试靶（放在接触半径 34 外、挥爪射程内避免开局撞伤取消挥击）
    const target = spawnEnemy(state, 'boss_robovac', { x: state.player.x + 44, y: state.player.y });
    advance(state, 0.05, (i) => ({
      ...createEmptyInput(),
      attackPressed: i === 0,
      hasAim: true,
      aimX: target.x,
      aimY: target.y,
    }));
    advance(state, 0.25);
    expect(state.runStats.damageByCat.haru).toBeGreaterThan(0);

    // 切换 Chuyi 释放援护技造成输出
    state.player.swapCooldown = 0;
    expect(triggerCatSwap(state)).toBe(true);
    advance(state, 0.35);
    expect(state.runStats.damageByCat.chuyi).toBeGreaterThan(0);

    // 触发一次闪避计数并检验双猫合体共鸣均分逻辑
    state.player.dodgeCooldown = 0;
    state.player.invulnTimer = 1.0;
    advance(state, 0.05, (i) => ({
      ...createEmptyInput(),
      dodgePressed: i === 0,
    }));
    expect(state.runStats.dodgeAttempts).toBe(1);

    state.player.synergy = 100;
    expect(castDuoUlt(state)).toBe(true);
    expect(state.runStats.duoUlts).toBe(1);
    const haruBeforeDuo = state.runStats.damageByCat.haru;
    const chuyiBeforeDuo = state.runStats.damageByCat.chuyi;
    advance(state, 1.35);
    expect(state.runStats.damageByCat.haru).toBeGreaterThan(haruBeforeDuo);
    expect(state.runStats.damageByCat.chuyi).toBeGreaterThan(chuyiBeforeDuo);

    // 添加强化词条与协同羁绊并验证简报完整性
    state.upgrades.frost_paw = 2;
    state.upgrades.ember_spark = 1;
    state.upgrades.sharp_claws = 3;
    state.perfectDodges = 1;
    state.victory = true;

    const report = buildBattleReport(state);
    expect(report.totalDamage).toBe(report.haruDamage + report.chuyiDamage);
    expect(report.haruSharePct + report.chuyiSharePct).toBe(100);
    expect(report.perfectDodgeRatePct).toBe(100);
    expect(report.topUpgrades.length).toBe(3);
    expect(report.topUpgrades[0].id).toBe('sharp_claws');
    expect(report.activeSynergies.some((s) => s.id === 'frost_ember')).toBe(true);
    expect(['S+', 'S', 'A', 'B', 'C']).toContain(report.rank);
    expect(report.mvpCat).toBe(report.haruDamage >= report.chuyiDamage ? 'haru' : 'chuyi');
  });
});

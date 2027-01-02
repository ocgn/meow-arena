/**
 * 《喵星竞技场（Meow Arena）》无尽守护「巡礼周目词缀 / 高波次双 Boss 同屏试炼」单元测试
 */

import { describe, expect, it } from 'vitest';
import { buildWaveQueue, computeEnemyWaveStats } from '../src/game/arena';
import {
  applyDualBossToQueue,
  computeEndlessTrialMods,
  computeTourLoopLevel,
  createInitialEndlessTrialState,
  DUAL_BOSS_TRIAL_MODS,
  formatEndlessTrialLabel,
  formatEndlessTrialSummary,
  formatTourLoopRoman,
  getDualBossSpawnPos,
  isDualBossWave,
  NEUTRAL_ENDLESS_TRIAL_MODS,
  normalizeEndlessTrialConfig,
  pickDualBossPartner,
  resolveTourLoopAffixForWave,
  syncEndlessTrialForWave,
} from '../src/game/endless-trial';
import {
  chooseUpgrade,
  createEmptyInput,
  createGameState,
  setEndlessTrialConfig,
  spawnEnemy,
  startCustomRoom,
  startNewGame,
  startTrainingDojo,
  tickGame,
  toggleEndlessDualBoss,
  toggleEndlessTourLoop,
} from '../src/game/simulation';
import { createDefaultCustomRoomConfig } from '../src/game/custom-room';
import { isBossKind } from '../src/game/codex';
import { ARENA_BOUNDS } from '../src/game/types';

function makeHighScore() {
  return { bestScore: 0, bestWave: 0, bestCombo: 0 };
}

/** 模拟快速清完当前波次直至进入升级或下一波（清除击破 Boss 残留的命中顿帧） */
function clearCurrentWave(state: ReturnType<typeof createGameState>): void {
  state.hitstopTimer = 0;
  state.pendingSpawns = [];
  state.enemies = [];
  state.waveState = 'fighting';
  tickGame(state, createEmptyInput(), 0.05);
  state.waveTimer = 0.01;
  tickGame(state, createEmptyInput(), 0.05);
  if (state.phase === 'upgrade' && state.upgradeChoices.length > 0) {
    chooseUpgrade(state, state.upgradeChoices[0]);
  }
}

describe('无尽守护「巡礼周目词缀 / 高波次双 Boss 同屏试炼」', () => {
  it('纯逻辑层：未激活严格保持中性，周目阶数与词缀按 30/5 波正确轮转并封顶 V 周目', () => {
    const trial = createInitialEndlessTrialState();
    expect(computeEndlessTrialMods(trial)).toEqual(NEUTRAL_ENDLESS_TRIAL_MODS);
    expect(computeTourLoopLevel(1, false)).toBe(0);
    expect(resolveTourLoopAffixForWave(1, false)).toBeNull();

    // 开启后 W1..W30 为 I 周目，W31 为 II 周目，W200 封顶 V 周目
    expect(computeTourLoopLevel(1, true)).toBe(1);
    expect(computeTourLoopLevel(30, true)).toBe(1);
    expect(computeTourLoopLevel(31, true)).toBe(2);
    expect(computeTourLoopLevel(61, true)).toBe(3);
    expect(computeTourLoopLevel(200, true)).toBe(5);
    expect(formatTourLoopRoman(1)).toBe('I');
    expect(formatTourLoopRoman(5)).toBe('V');

    // 每 5 波换景轮换 4 大特色词缀
    expect(resolveTourLoopAffixForWave(1, true)).toBe('swift_tide');
    expect(resolveTourLoopAffixForWave(6, true)).toBe('iron_carapace');
    expect(resolveTourLoopAffixForWave(11, true)).toBe('combo_surge');
    expect(resolveTourLoopAffixForWave(16, true)).toBe('gilded_echo');
    expect(resolveTourLoopAffixForWave(21, true)).toBe('swift_tide');

    // 坏数据防御规范化
    expect(normalizeEndlessTrialConfig(null)).toEqual({ tourLoopAffix: false, dualBossTrial: false });
    expect(normalizeEndlessTrialConfig({ tourLoopAffix: 1, dualBossTrial: '' })).toEqual({
      tourLoopAffix: true,
      dualBossTrial: false,
    });

    // 验证周目晋升与词缀切换提示信号
    trial.activeTourLoop = true;
    expect(syncEndlessTrialForWave(trial, 1)).toEqual({ loopLevelUp: false, affixChanged: false });
    expect(syncEndlessTrialForWave(trial, 6)).toEqual({ loopLevelUp: false, affixChanged: true });
    expect(syncEndlessTrialForWave(trial, 31)).toEqual({ loopLevelUp: true, affixChanged: true });
    expect(trial.peakLoopLevel).toBe(2);
    expect(formatEndlessTrialLabel(trial)).toContain('周目II');
    expect(formatEndlessTrialSummary(trial)).toBe('巡礼周目 II');
  });

  it('纯逻辑层：双 Boss 仅在 W10+ 每 5 波生效，搭档 Boss 严格异种且左右对称错位', () => {
    expect(isDualBossWave(5, true)).toBe(false);
    expect(isDualBossWave(9, true)).toBe(false);
    expect(isDualBossWave(10, true)).toBe(true);
    expect(isDualBossWave(15, true)).toBe(true);
    expect(isDualBossWave(10, false)).toBe(false);

    const w10Base = buildWaveQueue(10);
    const applied = applyDualBossToQueue(w10Base, 10, true);
    expect(applied.activated).toBe(true);
    const bosses = applied.queue.filter((k) => isBossKind(k));
    expect(bosses.length).toBe(2);
    expect(bosses[0]).not.toBe(bosses[1]);
    expect(pickDualBossPartner(10, 'boss_vacuum_golem')).toBe('boss_espresso_titan');
    expect(pickDualBossPartner(5, 'boss_robovac')).toBe('boss_nighthawk_drone');

    const pLeft = getDualBossSpawnPos(0, 140, ARENA_BOUNDS.top, ARENA_BOUNDS.bottom);
    const pRight = getDualBossSpawnPos(1, 140, ARENA_BOUNDS.top, ARENA_BOUNDS.bottom);
    expect(pLeft.x).toBe(DUAL_BOSS_TRIAL_MODS.leftSpawnX);
    expect(pRight.x).toBe(DUAL_BOSS_TRIAL_MODS.rightSpawnX);
    expect(pLeft.x).not.toBe(pRight.x);
  });

  it('模拟层：巡礼周目词缀开局即生效并按换波轮转，局内修改偏好不影响当局限快照', () => {
    const state = createGameState(makeHighScore(), 101);
    expect(toggleEndlessTourLoop(state)).toBe(true);
    startNewGame(state, 'haru');

    expect(state.endlessTrial.activeTourLoop).toBe(true);
    expect(state.endlessTrial.loopLevel).toBe(1);
    expect(state.endlessTrial.currentAffix).toBe('swift_tide');
    expect(state.bannerText).toContain('周目I');

    // W1 疾潮：移速与基础值比有正向缩放
    const mouse = spawnEnemy(state, 'mouse', { x: 300, y: 150 });
    const baseStats = computeEnemyWaveStats('mouse', 1);
    expect(mouse.speed).toBeGreaterThan(baseStats.speed);

    // 局内关闭偏好开关，不会污染进行中对局快照
    setEndlessTrialConfig(state, { tourLoopAffix: false, dualBossTrial: false });
    expect(state.endlessTrial.activeTourLoop).toBe(true);

    // 推进至 W6（切换至铁甲词缀），敌方血量显著升高
    state.wave = 5;
    clearCurrentWave(state);
    expect(state.wave).toBe(6);
    expect(state.endlessTrial.currentAffix).toBe('iron_carapace');
    const w6Mouse = spawnEnemy(state, 'mouse', { x: 300, y: 150 });
    expect(w6Mouse.maxHp).toBeGreaterThan(computeEnemyWaveStats('mouse', 6).maxHp);
  });

  it('模拟层：高波次双 Boss 同屏按 72% 血/88% 伤对称入场，击破其一触发孤王怒吼并清弹', () => {
    const state = createGameState(makeHighScore(), 202);
    expect(toggleEndlessDualBoss(state)).toBe(true);
    startNewGame(state, 'chuyi');

    // 推进至 W10 开启双 Boss 波
    state.wave = 9;
    clearCurrentWave(state);
    expect(state.wave).toBe(10);
    expect(state.endlessTrial.dualBossWaveActive).toBe(true);
    expect(state.bannerText).toContain('双 Boss 试炼');
    expect(state.pendingSpawns.filter((k) => isBossKind(k)).length).toBe(2);

    // 模拟 spawn 双 Boss，检验对称错位与 72% 血 / 88% 伤
    const b1 = spawnEnemy(state, 'boss_vacuum_golem');
    const b2 = spawnEnemy(state, 'boss_espresso_titan');
    expect(b1.x).toBe(DUAL_BOSS_TRIAL_MODS.leftSpawnX);
    expect(b2.x).toBe(DUAL_BOSS_TRIAL_MODS.rightSpawnX);
    const baseGolem = computeEnemyWaveStats('boss_vacuum_golem', 10);
    expect(b1.maxHp).toBe(Math.round(baseGolem.maxHp * DUAL_BOSS_TRIAL_MODS.hpRatio));
    expect(b1.damage).toBe(Math.round(baseGolem.damage * DUAL_BOSS_TRIAL_MODS.damageRatio));

    // 人为放置一颗敌弹，用 Chuyi 贴脸大招/蓄力直接击破 b1，验证清弹与「孤王怒吼!」
    state.enemyOrbs.push({
      id: 9999,
      kind: 'plasma_orb',
      x: 200,
      y: 160,
      vx: 0,
      vy: 0,
      radius: 5,
      damage: 10,
      life: 2,
      maxLife: 2,
    });
    const baseSpeedB2 = b2.speed;
    b1.hp = 1;
    state.player.x = b1.x - 16;
    state.player.y = b1.y;
    state.player.aimAngle = 0;
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    const input = createEmptyInput();
    input.attackPressed = true;
    input.attackHeld = true;
    for (let i = 0; i < 20 && b1.hp > 0; i++) {
      tickGame(state, input, 1 / 60);
      input.attackPressed = false;
    }
    expect(state.enemies.filter((e) => e.isBoss && e.hp > 0).length).toBe(1);
    expect(state.enemyOrbs.length).toBe(0);
    expect(state.endlessTrial.survivorEnraged).toBe(true);
    expect(b2.speed).toBeGreaterThan(baseSpeedB2);

    // 清空剩余 b2 后完成波次结算，dualBossWavesCleared 自增
    clearCurrentWave(state);
    expect(state.endlessTrial.dualBossWavesCleared).toBe(1);
    expect(formatEndlessTrialSummary(state.endlessTrial)).toContain('双Boss波 ×1');
  });

  it('隔离守卫：道场、自定义房与非无尽模式严禁激活周目词缀与双 Boss 试炼', () => {
    const state = createGameState(makeHighScore(), 303);
    setEndlessTrialConfig(state, { tourLoopAffix: true, dualBossTrial: true });

    // 极速十波不激活
    state.selectedStartMode = 'sprint10';
    startNewGame(state, 'haru');
    expect(state.endlessTrial.activeTourLoop).toBe(false);
    expect(state.endlessTrial.activeDualBoss).toBe(false);
    expect(state.endlessTrial.tourLoopEnabled).toBe(true);

    // 招式道场不激活
    startTrainingDojo(state, 'haru');
    expect(state.endlessTrial.activeTourLoop).toBe(false);
    expect(state.endlessTrial.activeDualBoss).toBe(false);

    // 自定义挑战房不激活
    startCustomRoom(state, createDefaultCustomRoomConfig(), 'chuyi');
    expect(state.endlessTrial.activeTourLoop).toBe(false);
    expect(state.endlessTrial.activeDualBoss).toBe(false);
    expect(state.endlessTrial.dualBossEnabled).toBe(true);
  });
});

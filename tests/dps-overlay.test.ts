import { describe, expect, it } from 'vitest';
import {
  createEmptyLiveDpsState,
  LIVE_DPS_WINDOW,
  recomputeLiveDps,
  recordLiveDpsDamage,
} from '../src/game/dps';
import {
  createDefaultAccessibilitySettings,
  getAccessibilitySignature,
  normalizeAccessibilitySettings,
} from '../src/game/settings';
import {
  createEmptyInput,
  createGameState,
  resetTrainingDojo,
  returnToTitle,
  spawnEnemy,
  startNewGame,
  startTrainingDojo,
  tickGame,
} from '../src/game/simulation';

describe('可选实时 DPS 小浮窗逻辑与配置开关', () => {
  it('默认关闭 showDpsOverlay，兼容旧档归一化并纳入配置变更签名', () => {
    const def = createDefaultAccessibilitySettings();
    expect(def.showDpsOverlay).toBe(false);

    // 旧存档缺少 showDpsOverlay 字段时安全回退为 false
    const migrated = normalizeAccessibilitySettings({
      shakeIntensity: 0.8,
      reduceFlash: true,
    });
    expect(migrated.showDpsOverlay).toBe(false);

    const enabled = normalizeAccessibilitySettings({
      ...def,
      showDpsOverlay: true,
    });
    expect(enabled.showDpsOverlay).toBe(true);
    expect(getAccessibilitySignature(enabled)).not.toBe(getAccessibilitySignature(def));
  });

  it('3 秒滚动窗口正确统计双猫分项、合体技均分、峰值留存与停手自然归零', () => {
    const dps = createEmptyLiveDpsState();
    // 最小跨度钳制为 0.85s，首击 85 伤害 -> DPS = 100
    recordLiveDpsDamage(dps, 85, 'haru', 1.0, false);
    expect(dps.totalDps).toBe(100);
    expect(dps.haruDps).toBe(100);
    expect(dps.chuyiDps).toBe(0);
    expect(dps.peakHit).toBe(85);
    expect(dps.peakDps).toBe(100);

    // t=2.0 触发 50 伤害合体技均分 -> Haru +25 / Chuyi +25（total=135, span=1.35 -> DPS=100）
    recordLiveDpsDamage(dps, 50, 'chuyi', 2.0, true);
    expect(dps.haruDps).toBe(81);
    expect(dps.chuyiDps).toBe(19);
    expect(dps.totalDps).toBe(100);
    expect(dps.peakHit).toBe(85);

    // t=2.2 Chuyi 暴击 120 -> 更新峰值单击与峰值秒伤
    recordLiveDpsDamage(dps, 120, 'chuyi', 2.2, false);
    expect(dps.peakHit).toBe(120);
    expect(dps.totalDps).toBeGreaterThan(100);
    expect(dps.peakDps).toBe(dps.totalDps);

    // 停手超过 3s 窗口后当前 DPS 自动归零，峰值保留供复盘
    const peakSaved = dps.peakDps;
    recomputeLiveDps(dps, 2.2 + LIVE_DPS_WINDOW + 0.1);
    expect(dps.totalDps).toBe(0);
    expect(dps.haruDps).toBe(0);
    expect(dps.chuyiDps).toBe(0);
    expect(dps.peakDps).toBe(peakSaved);
    expect(dps.peakHit).toBe(120);
  });

  it('模拟层实战击中、道场打桩与开局/重置/回标题全链路正确维护 liveDps', () => {
    const state = createGameState(undefined, 31001);
    startNewGame(state, 'haru');
    state.waveState = 'fighting';
    state.pendingSpawns = [];

    const e = spawnEnemy(state, 'mouse', { x: state.player.x + 22, y: state.player.y });
    e.hp = 200;
    state.player.roster.haru.energy = state.player.roster.haru.maxEnergy;
    tickGame(state, { ...createEmptyInput(), ultPressed: true }, 1 / 60);
    for (let i = 0; i < 15; i++) {
      tickGame(state, createEmptyInput(), 1 / 60);
    }
    expect(state.liveDps.totalDps).toBeGreaterThan(0);
    expect(state.liveDps.haruDps).toBeGreaterThan(0);
    expect(state.liveDps.peakHit).toBeGreaterThan(0);

    // 返回标题自动清零
    returnToTitle(state);
    expect(state.liveDps.totalDps).toBe(0);
    expect(state.liveDps.peakDps).toBe(0);
    expect(state.liveDps.samples).toHaveLength(0);

    // 道场模式挥击木桩也可更新实时 DPS，重置道场立即清零
    startTrainingDojo(state, 'chuyi');
    state.player.x = state.trainingDummies[0].x + 24;
    state.player.y = state.trainingDummies[0].y;
    state.player.facing = -1;
    state.player.aimAngle = Math.PI;
    tickGame(state, { ...createEmptyInput(), attackPressed: true, attackHeld: true }, 1 / 60);
    for (let i = 0; i < 20; i++) {
      tickGame(state, createEmptyInput(), 1 / 60);
    }
    expect(state.liveDps.peakHit).toBeGreaterThan(0);
    expect(state.liveDps.chuyiDps).toBeGreaterThan(0);

    resetTrainingDojo(state);
    expect(state.liveDps.totalDps).toBe(0);
    expect(state.liveDps.peakHit).toBe(0);
  });
});

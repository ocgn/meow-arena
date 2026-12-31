import { describe, expect, it } from 'vitest';
import {
  createEmptyInput,
  createGameState,
  spawnEnemy,
  startNewGame,
  tickGame,
} from '../src/game/simulation';
import {
  computeVirtualStickVector,
  cycleTouchMode,
  detectTouchDeviceHint,
  findAutoAimTarget,
  getAutoAimRange,
  normalizeTouchMode,
  shouldShowTouchControls,
} from '../src/game/touch';

describe('移动端触控虚拟摇杆与自动瞄准逻辑', () => {
  it('规范化与循环切换触控模式', () => {
    expect(normalizeTouchMode('on')).toBe('on');
    expect(normalizeTouchMode('off')).toBe('off');
    expect(normalizeTouchMode('auto')).toBe('auto');
    expect(normalizeTouchMode('unknown')).toBe('auto');
    expect(normalizeTouchMode(null)).toBe('auto');

    expect(cycleTouchMode('auto')).toBe('on');
    expect(cycleTouchMode('on')).toBe('off');
    expect(cycleTouchMode('off')).toBe('auto');
  });

  it('正确识别移动触控设备并在非战斗阶段隐藏触控层', () => {
    expect(detectTouchDeviceHint({ hasCoarsePointer: true, maxTouchPoints: 0, viewportWidth: 1280 })).toBe(true);
    expect(detectTouchDeviceHint({ hasCoarsePointer: false, maxTouchPoints: 5, viewportWidth: 844 })).toBe(true);
    expect(detectTouchDeviceHint({ hasCoarsePointer: false, maxTouchPoints: 5, viewportWidth: 1440 })).toBe(false);
    expect(detectTouchDeviceHint({ hasCoarsePointer: false, maxTouchPoints: 0, viewportWidth: 1280 })).toBe(false);

    expect(shouldShowTouchControls('on', false, 'title')).toBe(false);
    expect(shouldShowTouchControls('on', false, 'paused')).toBe(false);
    expect(shouldShowTouchControls('on', false, 'upgrade')).toBe(false);
    expect(shouldShowTouchControls('on', false, 'gameover')).toBe(false);
    expect(shouldShowTouchControls('on', false, 'playing')).toBe(true);
    expect(shouldShowTouchControls('off', true, 'playing')).toBe(false);
    expect(shouldShowTouchControls('auto', true, 'playing')).toBe(true);
    expect(shouldShowTouchControls('auto', false, 'playing')).toBe(false);
  });

  it('虚拟摇杆死区过滤、线性重映射与最大半径限幅', () => {
    // 原点归零
    const zero = computeVirtualStickVector(100, 100, 100, 100, 40, 0.2);
    expect(zero.active).toBe(false);
    expect(zero.moveX).toBe(0);
    expect(zero.moveY).toBe(0);
    expect(zero.magnitude).toBe(0);

    // 死区内（位移 6 / 40 = 0.15 <= 0.20）不触发移动但圆钮跟手
    const dead = computeVirtualStickVector(100, 100, 106, 100, 40, 0.2);
    expect(dead.active).toBe(false);
    expect(dead.moveX).toBe(0);
    expect(dead.knobX).toBeCloseTo(6, 5);

    // 中途重映射（位移 24 / 40 = 0.6 -> (0.6 - 0.2) / 0.8 = 0.5）
    const mid = computeVirtualStickVector(100, 100, 124, 100, 40, 0.2);
    expect(mid.active).toBe(true);
    expect(mid.magnitude).toBeCloseTo(0.5, 5);
    expect(mid.moveX).toBeCloseTo(0.5, 5);
    expect(mid.moveY).toBeCloseTo(0, 5);

    // 超出最大半径时限幅且对角线保持单位长度 1.0
    const clamped = computeVirtualStickVector(100, 100, 200, 200, 40, 0.2);
    expect(clamped.active).toBe(true);
    expect(clamped.magnitude).toBeCloseTo(1, 5);
    expect(Math.hypot(clamped.moveX, clamped.moveY)).toBeCloseTo(1, 5);
    expect(Math.hypot(clamped.knobX, clamped.knobY)).toBeCloseTo(40, 5);
  });

  it('自动瞄准忽略阵亡目标并区分双猫射程', () => {
    expect(getAutoAimRange('chuyi')).toBeGreaterThan(getAutoAimRange('haru'));

    const state = createGameState(undefined, 12345);
    startNewGame(state, 'chuyi');
    const deadNear = spawnEnemy(state, 'mouse', { x: state.player.x + 30, y: state.player.y });
    deadNear.hp = 0;
    const aliveMid = spawnEnemy(state, 'mouse', { x: state.player.x + 120, y: state.player.y });
    spawnEnemy(state, 'mouse', { x: state.player.x + 220, y: state.player.y });

    const target = findAutoAimTarget(state.player.x, state.player.y, state.enemies, getAutoAimRange('chuyi'));
    expect(target?.id).toBe(aliveMid.id);

    const outOfRange = findAutoAimTarget(state.player.x, state.player.y, state.enemies, 80);
    expect(outOfRange).toBeNull();
  });

  it('模拟层集成：触控后退风筝自动瞄准最近敌人，未启用时保持原移动朝向', () => {
    const state = createGameState(undefined, 999);
    startNewGame(state, 'chuyi');
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.enemies = [];

    const enemy = spawnEnemy(state, 'mouse', { x: state.player.x + 140, y: state.player.y });
    enemy.hp = 200;

    // 启用 autoAim：向左撤退同时出招，朝向仍牢牢锁定右侧敌人
    const touchInput = {
      ...createEmptyInput(),
      moveX: -1,
      moveY: 0,
      hasAim: false,
      autoAim: true,
      attackPressed: true,
      attackHeld: true,
    };
    tickGame(state, touchInput, 1 / 60);
    expect(state.player.facing).toBe(1);
    expect(Math.cos(state.player.aimAngle)).toBeGreaterThan(0.95);

    // 关闭 autoAim：向左移动时恢复传统跟随移动方向（朝左）
    const kbInput = {
      ...createEmptyInput(),
      moveX: -1,
      moveY: 0,
      hasAim: false,
      autoAim: false,
    };
    state.player.attackTimer = 0;
    tickGame(state, kbInput, 1 / 60);
    expect(state.player.facing).toBe(-1);
    expect(Math.cos(state.player.aimAngle)).toBeLessThan(-0.95);
  });
});

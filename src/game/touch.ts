/**
 * 移动端触控虚拟摇杆、设备识别与自动瞄准辅助纯逻辑模块
 * 严格零 DOM / Canvas 依赖，保证全部交互数学可由 Vitest 单元测试覆盖。
 */

import type { CatId, GamePhase } from './types';

/** 触控控件显示模式：自动识别 / 强制开启 / 强制关闭 */
export type TouchControlMode = 'auto' | 'on' | 'off';

/** 持久化存储键名 */
export const TOUCH_STORAGE_KEY = 'meow-arena-touch-v1';

/** 虚拟摇杆矢量输出 */
export interface VirtualStickResult {
  /** 归一化移动 X（-1..1，经死区平滑映射） */
  moveX: number;
  /** 归一化移动 Y（-1..1，经死区平滑映射） */
  moveY: number;
  /** 摇杆圆钮相对中心点的像素偏移 X */
  knobX: number;
  /** 摇杆圆钮相对中心点的像素偏移 Y */
  knobY: number;
  /** 死区归一化后的幅度（0..1） */
  magnitude: number;
  /** 是否超出死区进入有效移动 */
  active: boolean;
}

/** 触控设备探测输入快照 */
export interface TouchDeviceProbe {
  hasCoarsePointer: boolean;
  maxTouchPoints: number;
  viewportWidth: number;
}

/** 触控技能按键的 HUD 状态快照 */
export interface TouchHudSnapshot {
  activeCat: CatId;
  partnerCat: CatId;
  ultReady: boolean;
  ultPct: number;
  duoReady: boolean;
  duoPct: number;
  duoRevive: boolean;
  dodgeReady: boolean;
  dodgeCdSec: number;
  swapReady: boolean;
  swapCdSec: number;
  partnerFainted: boolean;
  chargeActive: boolean;
  chargeTier: 0 | 1 | 2;
  counterReady: boolean;
}

/** 规范化读取的触控显示模式（兼容异常值回退至 auto） */
export function normalizeTouchMode(raw: unknown): TouchControlMode {
  if (raw === 'on' || raw === 'off' || raw === 'auto') {
    return raw;
  }
  return 'auto';
}

/** 循环切换触控显示模式：auto -> on -> off -> auto */
export function cycleTouchMode(current: TouchControlMode): TouchControlMode {
  if (current === 'auto') return 'on';
  if (current === 'on') return 'off';
  return 'auto';
}

/** 依据设备指针特征与视口宽度判断是否默认视为触控移动设备 */
export function detectTouchDeviceHint(probe: TouchDeviceProbe): boolean {
  if (probe.hasCoarsePointer) return true;
  if (probe.maxTouchPoints > 0 && probe.viewportWidth <= 1024) return true;
  return false;
}

/** 判断当前阶段与模式下是否应当展示并启用虚拟触控层 */
export function shouldShowTouchControls(
  mode: TouchControlMode,
  deviceHint: boolean,
  phase: GamePhase,
): boolean {
  if (phase !== 'playing') return false;
  if (mode === 'on') return true;
  if (mode === 'off') return false;
  return deviceHint;
}

/**
 * 计算虚拟摇杆的限幅偏移与归一化方向向量
 * - 在死区内归零，防止指尖轻颤导致猫咪原地抖动
 * - 超出死区后线性重映射至 [0, 1]，确保慢走微调与满速奔跑均顺滑跟手
 */
export function computeVirtualStickVector(
  originX: number,
  originY: number,
  curX: number,
  curY: number,
  maxRadius: number,
  deadZoneRatio = 0.16,
): VirtualStickResult {
  const safeRadius = Math.max(1, maxRadius);
  const safeDeadZone = Math.min(0.85, Math.max(0, deadZoneRatio));
  const dx = curX - originX;
  const dy = curY - originY;
  const dist = Math.hypot(dx, dy);

  if (dist < 0.0001) {
    return {
      moveX: 0,
      moveY: 0,
      knobX: 0,
      knobY: 0,
      magnitude: 0,
      active: false,
    };
  }

  const nx = dx / dist;
  const ny = dy / dist;
  const clampedDist = Math.min(safeRadius, dist);
  const knobX = nx * clampedDist;
  const knobY = ny * clampedDist;
  const rawMag = clampedDist / safeRadius;

  if (rawMag <= safeDeadZone) {
    return {
      moveX: 0,
      moveY: 0,
      knobX,
      knobY,
      magnitude: 0,
      active: false,
    };
  }

  const mappedMag = Math.min(1, (rawMag - safeDeadZone) / (1 - safeDeadZone));
  return {
    moveX: nx * mappedMag,
    moveY: ny * mappedMag,
    knobX,
    knobY,
    magnitude: mappedMag,
    active: true,
  };
}

/**
 * 在指定射程内寻找最近的存活敌人（用于触控单摇杆时的智能自瞄）
 * 优先保证 Chuyi 边退边射金色毛球弹、Haru 原地迎击挥爪都不空刀。
 */
export function findAutoAimTarget<T extends { x: number; y: number; hp: number }>(
  playerX: number,
  playerY: number,
  enemies: readonly T[],
  maxRange: number,
): T | null {
  let best: T | null = null;
  let bestDistSq = maxRange * maxRange;
  for (const enemy of enemies) {
    if (enemy.hp <= 0) continue;
    const dx = enemy.x - playerX;
    const dy = enemy.y - playerY;
    const dSq = dx * dx + dy * dy;
    if (dSq <= bestDistSq) {
      bestDistSq = dSq;
      best = enemy;
    }
  }
  return best;
}

/**
 * 根据双猫角色定位返回触控自动瞄准最大探测半径
 * - Chuyi 偏向中远程拉扯与毛球弹，半径更大
 * - Haru 偏向银霜近战与破甲踢，半径覆盖冲刺追击圈
 */
export function getAutoAimRange(catId: CatId): number {
  return catId === 'chuyi' ? 280 : 175;
}

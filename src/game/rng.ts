/**
 * 轻量确定性伪随机数生成器（Mulberry32 变体）
 * 通过存储在 GameState 中的 rngState 推进，保证单元测试可 100% 复现刷怪与掉落。
 */

import type { GameState } from './types';

/** 返回 [0, 1) 之间的浮点数并推进 state.rngState */
export function nextRand(state: GameState): number {
  let t = (state.rngState + 0x6d2b79f5) | 0;
  state.rngState = t;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** 返回 [min, max) 区间浮点数 */
export function randRange(state: GameState, min: number, max: number): number {
  return min + (max - min) * nextRand(state);
}

/** 返回 [min, max] 区间整数（闭区间） */
export function randInt(state: GameState, min: number, max: number): number {
  return Math.floor(randRange(state, min, max + 0.999999));
}

/**
 * 《喵星竞技场（Meow Arena）》可选实时 DPS 统计模块
 *
 * 严格保持纯数据与纯函数实现（零 DOM / Canvas 依赖）：
 * - 使用 3 秒滚动窗口平滑统计总 DPS 与 Haru / Chuyi 分项 DPS；
 * - 最小有效跨度钳制为 0.85 秒，避免起手第一击瞬时虚飙；
 * - 仅用于局内浮窗显示，不污染 localStorage 榜单、战报或随机流。
 */

import type { CatId, LiveDpsState } from './types';

/** 实时 DPS 滚动统计窗口（秒） */
export const LIVE_DPS_WINDOW = 3.0;

/** 最小统计时间跨度（秒），防止开局单发普攻出现夸张瞬时峰值 */
export const LIVE_DPS_MIN_SPAN = 0.85;

/** 创建空实时 DPS 状态 */
export function createEmptyLiveDpsState(): LiveDpsState {
  return {
    samples: [],
    totalDps: 0,
    haruDps: 0,
    chuyiDps: 0,
    peakDps: 0,
    peakHit: 0,
  };
}

/** 记录一次有效伤害样本并立即重算滚动 DPS 与峰值 */
export function recordLiveDpsDamage(
  dps: LiveDpsState,
  amount: number,
  sourceCat: CatId,
  timeSec: number,
  sharedDuo = false,
): void {
  const safe = Math.max(0, Math.round(amount));
  if (safe <= 0) return;

  // 双猫合体终结共鸣波按 50% / 50% 均分归属，与战斗简报口径保持一致
  let haru = 0;
  let chuyi = 0;
  if (sharedDuo) {
    haru = Math.round(safe * 0.5);
    chuyi = safe - haru;
  } else if (sourceCat === 'haru') {
    haru = safe;
  } else {
    chuyi = safe;
  }

  dps.samples.push({ time: timeSec, haru, chuyi });
  if (safe > dps.peakHit) {
    dps.peakHit = safe;
  }
  recomputeLiveDps(dps, timeSec);
}

/** 清理超窗伤害样本并重算总 DPS 与双猫分项 DPS */
export function recomputeLiveDps(dps: LiveDpsState, timeSec: number): number {
  const cutoff = timeSec - LIVE_DPS_WINDOW;
  if (dps.samples.length > 0) {
    let keepIdx = 0;
    while (keepIdx < dps.samples.length && dps.samples[keepIdx].time < cutoff) {
      keepIdx++;
    }
    if (keepIdx > 0) {
      dps.samples.splice(0, keepIdx);
    }
  }

  if (dps.samples.length === 0) {
    dps.totalDps = 0;
    dps.haruDps = 0;
    dps.chuyiDps = 0;
    return 0;
  }

  let haruSum = 0;
  let chuyiSum = 0;
  for (const sample of dps.samples) {
    haruSum += sample.haru;
    chuyiSum += sample.chuyi;
  }
  const span = Math.max(
    LIVE_DPS_MIN_SPAN,
    Math.min(LIVE_DPS_WINDOW, timeSec - dps.samples[0].time + 0.35),
  );
  dps.haruDps = Math.round(haruSum / span);
  dps.chuyiDps = Math.round(chuyiSum / span);
  dps.totalDps = Math.round((haruSum + chuyiSum) / span);
  if (dps.totalDps > dps.peakDps) {
    dps.peakDps = dps.totalDps;
  }
  return dps.totalDps;
}

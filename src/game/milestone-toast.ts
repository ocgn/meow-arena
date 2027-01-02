/**
 * 《喵星竞技场（Meow Arena）》游戏内成就里程碑弹窗队列纯逻辑模块
 *
 * 职责：
 * - 在成就实时解锁时按稀有度生成弹窗条目并去重入队
 * - 在 5 / 10 / 15 / 20 / 24 项累计解锁关键节点附带「成就里程碑」黄金祝贺层级
 * - 统一管理滑入 → 停留 → 滑出时间轴、积压加速与手动点击提前关闭
 * - 提供「试播弹窗」入口数据，方便玩家在「喵星档案 → 成就」预览动画而不污染存档
 *
 * 注意：严禁依赖 DOM / Canvas，保证状态机完全可测。
 */

import { ACHIEVEMENT_DEFS, ACHIEVEMENT_ORDER, countUnlockedAchievements } from './meta';
import type { AchievementId, MetaProgressData } from './types';

/** 成就里程碑关键节点（对应 24 枚成就总数） */
export const ACHIEVEMENT_MILESTONES = [5, 10, 15, 20, 24] as const;

export type MilestoneTierId =
  | 'bronze_paw'
  | 'silver_frost'
  | 'gold_mane'
  | 'star_radiance'
  | 'grand_slam';

export interface MilestoneTierDef {
  id: MilestoneTierId;
  count: number;
  label: string;
  accentColor: string;
}

export const MILESTONE_TIER_DEFS: readonly MilestoneTierDef[] = [
  { id: 'bronze_paw', count: 5, label: '铜爪里程碑', accentColor: '#E8A87C' },
  { id: 'silver_frost', count: 10, label: '银霜里程碑', accentColor: '#8FD4FF' },
  { id: 'gold_mane', count: 15, label: '金鬃里程碑', accentColor: '#FFE066' },
  { id: 'star_radiance', count: 20, label: '星辉里程碑', accentColor: '#8CF2FF' },
  { id: 'grand_slam', count: 24, label: '喵星大满贯', accentColor: '#FF9CE3' },
] as const;

/** 弹窗动画时长配置（秒） */
export const MILESTONE_TIMING = {
  enterDuration: 0.28,
  holdCommon: 2.75,
  holdGold: 3.35,
  holdMilestone: 3.7,
  /** 待播积压 ≥ 3 条时压缩停留时间，避免长队滞留 */
  holdQueueFast: 1.85,
  exitDuration: 0.32,
} as const;

/** 单条待展示的成就/里程碑弹窗 */
export interface MilestoneToastItem {
  /** 唯一队列键（预览可重复生成） */
  uid: string;
  achievementId: AchievementId;
  name: string;
  desc: string;
  rewardCans: number;
  iconIndex: number;
  accentColor: string;
  rarity: 'common' | 'rare' | 'gold';
  /** 解锁后的累计成就数（X/24） */
  unlockedCount: number;
  totalCount: number;
  /** 若恰好跨越 5/10/15/20/24 节点，携带对应里程碑信息 */
  milestone: MilestoneTierDef | null;
  /** 是否为成就页「试播弹窗」预览（不影响真实统计与去重） */
  isPreview: boolean;
}

/** 运行时成就里程碑弹窗状态 */
export interface MilestoneToastState {
  active: MilestoneToastItem | null;
  queue: MilestoneToastItem[];
  /** 当前弹窗已展示秒数 */
  elapsed: number;
  /** 已弹出过的真实成就 ID 集合（单会话防重复刷屏） */
  seenIds: AchievementId[];
  /** 本会话累计弹出真实条目数 */
  totalShown: number;
  /** 单调自增预览序号 */
  previewSeq: number;
}

/** 弹窗当前视觉阶段快照 */
export interface MilestoneToastVisual {
  phase: 'idle' | 'entering' | 'holding' | 'exiting';
  duration: number;
  holdDuration: number;
  /** 0..1 的停留倒计时剩余比例（用于底部像素进度条） */
  remainingRatio: number;
  /** 0..1 的进出场透明度建议值 */
  opacity: number;
}

/** 按成就解锁数量匹配命中的里程碑节点（未命中返回 null） */
export function getMilestoneForCount(count: number): MilestoneTierDef | null {
  return MILESTONE_TIER_DEFS.find((tier) => tier.count === count) ?? null;
}

/** 返回下一档待达成的里程碑节点（已全满返回 null） */
export function getNextMilestone(count: number): MilestoneTierDef | null {
  return MILESTONE_TIER_DEFS.find((tier) => tier.count > count) ?? null;
}

/** 计算当前弹窗的停留时长 */
function resolveHoldDuration(item: MilestoneToastItem, queueLength: number): number {
  if (item.milestone) return MILESTONE_TIMING.holdMilestone;
  if (queueLength >= 2) return MILESTONE_TIMING.holdQueueFast;
  if (item.rarity === 'gold') return MILESTONE_TIMING.holdGold;
  return MILESTONE_TIMING.holdCommon;
}

/** 创建空的成就里程碑弹窗队列状态 */
export function createMilestoneToastState(): MilestoneToastState {
  return {
    active: null,
    queue: [],
    elapsed: 0,
    seenIds: [],
    totalShown: 0,
    previewSeq: 0,
  };
}

/**
 * 将新解锁的一批成就推入弹窗队列。
 * 严格按 seenIds 去重，并按解锁先后递增计算 unlockedCount 以准确命中 5/10/15/20/24 里程碑。
 */
export function enqueueAchievementMilestones(
  state: MilestoneToastState,
  newlyUnlocked: readonly AchievementId[],
  totalUnlockedAfter: number,
): number {
  if (newlyUnlocked.length === 0) return 0;
  const freshIds = newlyUnlocked.filter((id) => !state.seenIds.includes(id));
  if (freshIds.length === 0) return 0;

  const totalCount = ACHIEVEMENT_ORDER.length;
  // 反推本批解锁前的基数，确保同帧解锁多项也能精确落在跨越的里程碑节点上
  const startBase = Math.max(0, totalUnlockedAfter - freshIds.length);
  let added = 0;
  freshIds.forEach((id, idx) => {
    const def = ACHIEVEMENT_DEFS[id];
    const unlockedCount = Math.min(totalCount, startBase + idx + 1);
    const milestone = getMilestoneForCount(unlockedCount);
    state.seenIds.push(id);
    state.queue.push({
      uid: `ach-${id}`,
      achievementId: id,
      name: def.name,
      desc: def.desc,
      rewardCans: def.rewardCans,
      iconIndex: def.iconIndex,
      accentColor: milestone ? milestone.accentColor : def.accentColor,
      rarity: milestone ? 'gold' : def.rarity,
      unlockedCount,
      totalCount,
      milestone,
      isPreview: false,
    });
    added += 1;
  });

  if (!state.active && state.queue.length > 0) {
    state.active = state.queue.shift() ?? null;
    state.elapsed = 0;
    if (state.active) state.totalShown += 1;
  }
  return added;
}

/**
 * 入队一条「试播弹窗」预览数据（零存档污染，不写入 seenIds 与 totalShown）。
 * 若玩家尚未解锁成就，默认示例展示「铜爪里程碑 · 初展猫爪」效果。
 */
export function enqueueMilestonePreview(
  state: MilestoneToastState,
  meta: MetaProgressData,
): MilestoneToastItem {
  const realCount = countUnlockedAchievements(meta);
  const sampleId: AchievementId =
    ACHIEVEMENT_ORDER.find((id) => meta.achievements[id]) ?? 'boss_slayer';
  const def = ACHIEVEMENT_DEFS[sampleId];
  const milestone = getMilestoneForCount(realCount) ?? MILESTONE_TIER_DEFS[1];
  state.previewSeq += 1;
  const item: MilestoneToastItem = {
    uid: `preview-${state.previewSeq}`,
    achievementId: sampleId,
    name: def.name,
    desc: '示例预览 · 战斗中达成成就将自动弹出',
    rewardCans: def.rewardCans,
    iconIndex: def.iconIndex,
    accentColor: milestone.accentColor,
    rarity: 'gold',
    unlockedCount: Math.max(realCount, milestone.count),
    totalCount: ACHIEVEMENT_ORDER.length,
    milestone,
    isPreview: true,
  };
  // 预览只替换当前预览或立即插队展示，避免多次连点堆积
  state.queue = state.queue.filter((q) => !q.isPreview);
  if (state.active?.isPreview) {
    state.active = item;
    state.elapsed = 0;
  } else if (!state.active) {
    state.active = item;
    state.elapsed = 0;
  } else {
    state.queue.unshift(item);
  }
  return item;
}

/** 手动点击提前关闭当前弹窗并切至下一条 */
export function dismissActiveMilestoneToast(state: MilestoneToastState): boolean {
  if (!state.active) return false;
  state.active = state.queue.shift() ?? null;
  state.elapsed = 0;
  if (state.active && !state.active.isPreview) {
    state.totalShown += 1;
  }
  return true;
}

/** 获取当前弹窗的动画阶段与倒计时比例 */
export function getMilestoneToastVisual(state: MilestoneToastState): MilestoneToastVisual {
  const item = state.active;
  if (!item) {
    return {
      phase: 'idle',
      duration: 0,
      holdDuration: 0,
      remainingRatio: 0,
      opacity: 0,
    };
  }
  const holdDuration = resolveHoldDuration(item, state.queue.length);
  const totalDuration = MILESTONE_TIMING.enterDuration + holdDuration + MILESTONE_TIMING.exitDuration;
  const t = Math.max(0, state.elapsed);
  if (t < MILESTONE_TIMING.enterDuration) {
    return {
      phase: 'entering',
      duration: totalDuration,
      holdDuration,
      remainingRatio: 1,
      opacity: Math.min(1, t / MILESTONE_TIMING.enterDuration),
    };
  }
  const holdEnd = MILESTONE_TIMING.enterDuration + holdDuration;
  if (t < holdEnd) {
    const remain = Math.max(0, 1 - (t - MILESTONE_TIMING.enterDuration) / holdDuration);
    return {
      phase: 'holding',
      duration: totalDuration,
      holdDuration,
      remainingRatio: remain,
      opacity: 1,
    };
  }
  const exitProgress = Math.min(1, (t - holdEnd) / MILESTONE_TIMING.exitDuration);
  return {
    phase: 'exiting',
    duration: totalDuration,
    holdDuration,
    remainingRatio: 0,
    opacity: Math.max(0, 1 - exitProgress),
  };
}

/** 按真实秒数推进成就里程碑弹窗状态机（不受暂停/结算影响） */
export function tickMilestoneToasts(state: MilestoneToastState, dt: number): boolean {
  if (!state.active) {
    if (state.queue.length === 0) return false;
    state.active = state.queue.shift() ?? null;
    state.elapsed = 0;
    if (state.active && !state.active.isPreview) state.totalShown += 1;
    return true;
  }
  const safeDt = Math.max(0, Math.min(0.25, Number.isFinite(dt) ? dt : 0));
  state.elapsed += safeDt;
  const visual = getMilestoneToastVisual(state);
  if (state.elapsed >= visual.duration) {
    state.active = state.queue.shift() ?? null;
    state.elapsed = 0;
    if (state.active && !state.active.isPreview) state.totalShown += 1;
    return true;
  }
  return false;
}

/** 计算弹窗渲染状态签名（仅在切换条目或阶段变化时刷新 DOM，避免每帧重绘） */
export function getMilestoneToastSignature(state: MilestoneToastState): string {
  if (!state.active) return 'none';
  const visual = getMilestoneToastVisual(state);
  return `${state.active.uid}|${visual.phase}|${state.queue.length}`;
}

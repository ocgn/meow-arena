/**
 * 《喵星竞技场（Meow Arena）》进阶连招「冲刺取消拍」与局内连击评级纯逻辑模块
 *
 * 严格保持零 DOM / Canvas 依赖，保证所有阈值、增幅、时间窗与升阶状态机均可由 Vitest 直接验证：
 * - 连击评级阶梯：C(3) → B(8) → A(15) → S(25) → SS(40) → 喵星传说(60)
 * - 冲刺取消拍：在普攻或蓄力重击命中后摇期间按闪避，可无缝取消后摇、保留连招段位、返还部分闪避冷却并开启「节拍追击」窗口
 * - 凌空取消拍：在 Haru 三段「双黑后爪蹬踢」或蓄力重踢/彗星炮命中后摇取消，获得更高冷却返还与专属表现反馈
 */

import type { CatId } from './types';

/** 连击评级标识（none 表示尚未达到 C 级起步连击） */
export type ComboRankId = 'none' | 'C' | 'B' | 'A' | 'S' | 'SS' | 'legend';

/** 有效连击评级升序排列（不含 none） */
export const COMBO_RANK_ORDER: readonly Exclude<ComboRankId, 'none'>[] = [
  'C',
  'B',
  'A',
  'S',
  'SS',
  'legend',
] as const;

/** 单次连击保活超时时长（秒），作为模拟层与 HUD 衰减条的单源真理 */
export const COMBO_EXPIRE_TIME = 3.2;

/** 冲刺取消后开启的「节拍追击」增益窗口（秒） */
export const DASH_CANCEL_WINDOW = 0.62;

/** 冲刺取消后保留并延长的连招段位接续窗口（秒），保证 1→闪→2→闪→3 无缝衔接 */
export const DASH_CANCEL_FOLLOW_WINDOW = 0.78;

/** 常规普攻冲刺取消时的闪避冷却返还比例（25%） */
export const DASH_CANCEL_COOLDOWN_REFUND = 0.25;

/** 凌空/蓄力终结技冲刺取消时的闪避冷却返还比例（32%） */
export const DASH_CANCEL_AIR_COOLDOWN_REFUND = 0.32;

/** 节拍追击伤害倍率（+22%） */
export const DASH_CANCEL_DAMAGE_MULT = 1.22;

/** 节拍追击起手突进倍率（+35%） */
export const DASH_CANCEL_LUNGE_MULT = 1.35;

/** 节拍追击攻速加速倍率（略微缩短前摇，动作更干脆利落） */
export const DASH_CANCEL_DURATION_MULT = 0.9;

/** 节拍追击命中敌人/木桩时的额外连击加成 */
export const DASH_CANCEL_BONUS_COMBO = 1;

/** 升阶弹跳视觉动画时长（秒） */
export const COMBO_RANK_POP_DURATION = 0.42;

/** 高评级（S / SS / 喵星传说）徽记流光侧标时长（秒） */
export const COMBO_RANK_BANNER_DURATION = 1.15;

/** 单个连击评级的完整配置与像素色板 */
export interface ComboRankDef {
  id: Exclude<ComboRankId, 'none'>;
  /** 达成该评级所需的最低连击数 */
  threshold: number;
  /** 徽记左侧大号短标（保持极短以契合 480×270 像素画布） */
  shortBadge: string;
  /** 评级中文短称号 */
  title: string;
  /** 额外击杀分数倍率（与既有连击加成温和叠加） */
  scoreMult: number;
  /** 双猫协同槽额外获取倍率 */
  synergyGainMult: number;
  /** 像素徽记主文字色 */
  textColor: string;
  /** 像素徽记边框色 */
  borderColor: string;
  /** 像素徽记交替高光边框色（用于 S+/SS/喵星传说流光） */
  altBorderColor: string;
  /** 像素徽记深色底色 */
  bgColor: string;
  /** 衰减/升阶进度条主色 */
  barColor: string;
}

/** 六档连击评级单源真理字典 */
export const COMBO_RANK_DEFS: Record<Exclude<ComboRankId, 'none'>, ComboRankDef> = {
  C: {
    id: 'C',
    threshold: 3,
    shortBadge: 'C',
    title: '轻快热爪',
    scoreMult: 1.0,
    synergyGainMult: 1.0,
    textColor: '#E6ECF5',
    borderColor: '#7C8798',
    altBorderColor: '#B8C4D4',
    bgColor: 'rgba(20, 24, 34, 0.92)',
    barColor: '#9FB6D1',
  },
  B: {
    id: 'B',
    threshold: 8,
    shortBadge: 'B',
    title: '银金节奏',
    scoreMult: 1.06,
    synergyGainMult: 1.05,
    textColor: '#A8F09C',
    borderColor: '#56A864',
    altBorderColor: '#C5FFBA',
    bgColor: 'rgba(16, 28, 22, 0.93)',
    barColor: '#7EE081',
  },
  A: {
    id: 'A',
    threshold: 15,
    shortBadge: 'A',
    title: '疾爪连韵',
    scoreMult: 1.12,
    synergyGainMult: 1.1,
    textColor: '#8CF2FF',
    borderColor: '#3BA8CC',
    altBorderColor: '#D6FAFF',
    bgColor: 'rgba(14, 26, 38, 0.94)',
    barColor: '#6CE5FF',
  },
  S: {
    id: 'S',
    threshold: 25,
    shortBadge: 'S',
    title: '锋芒毕露',
    scoreMult: 1.2,
    synergyGainMult: 1.15,
    textColor: '#FFE56B',
    borderColor: '#E0A12B',
    altBorderColor: '#FFF8B8',
    bgColor: 'rgba(34, 24, 14, 0.94)',
    barColor: '#FFE066',
  },
  SS: {
    id: 'SS',
    threshold: 40,
    shortBadge: 'SS',
    title: '双猫无双',
    scoreMult: 1.3,
    synergyGainMult: 1.22,
    textColor: '#FFAD6E',
    borderColor: '#E65A35',
    altBorderColor: '#FFE88A',
    bgColor: 'rgba(38, 18, 16, 0.95)',
    barColor: '#FF8A4C',
  },
  legend: {
    id: 'legend',
    threshold: 60,
    shortBadge: '传说',
    title: '喵星传说',
    scoreMult: 1.45,
    synergyGainMult: 1.3,
    textColor: '#FFF6C2',
    borderColor: '#FF6BA8',
    altBorderColor: '#7CEEFF',
    bgColor: 'rgba(34, 16, 36, 0.96)',
    barColor: '#FF94C6',
  },
};

/** 局内连击评级联动挑战里程碑顺序（每局各可领取 1 次突破奖励） */
export type ComboChallengeMilestoneId = 'S' | 'SS' | 'legend';

export const COMBO_CHALLENGE_MILESTONE_ORDER: readonly ComboChallengeMilestoneId[] = [
  'S',
  'SS',
  'legend',
] as const;

/** 单个连击评级突破挑战奖励配置（纯数据单源真理） */
export interface ComboChallengeRewardDef {
  rank: ComboChallengeMilestoneId;
  shortLabel: string;
  title: string;
  bonusScore: number;
  bonusEnergy: number;
  bonusSynergy: number;
  bonusHeal: number;
  bonusCans: number;
  accentColor: string;
}

/** S / SS / 喵星传说 三档局内连击联动挑战即时奖励 */
export const COMBO_CHALLENGE_REWARDS: Record<ComboChallengeMilestoneId, ComboChallengeRewardDef> = {
  S: {
    rank: 'S',
    shortLabel: 'S',
    title: 'S阶锋芒挑战',
    bonusScore: 250,
    bonusEnergy: 12,
    bonusSynergy: 10,
    bonusHeal: 0,
    bonusCans: 4,
    accentColor: '#FFE066',
  },
  SS: {
    rank: 'SS',
    shortLabel: 'SS',
    title: 'SS无双挑战',
    bonusScore: 500,
    bonusEnergy: 18,
    bonusSynergy: 16,
    bonusHeal: 8,
    bonusCans: 8,
    accentColor: '#FF9A5C',
  },
  legend: {
    rank: 'legend',
    shortLabel: '传',
    title: '喵星传说挑战',
    bonusScore: 1000,
    bonusEnergy: 30,
    bonusSynergy: 24,
    bonusHeal: 14,
    bonusCans: 15,
    accentColor: '#FF94C6',
  },
};

/** 局内连击评级与冲刺取消拍运行时统计状态 */
export interface ComboStyleState {
  /** 当前实时连击评级 */
  rank: ComboRankId;
  /** 本局曾达到的最高连击评级（断连不清除，重置/开新局时清零） */
  peakRank: ComboRankId;
  /** 升阶瞬间弹性放大动画剩余秒数 */
  rankPopTimer: number;
  /** 升至 S/SS/喵星传说 时的星芒高亮计时器 */
  rankHighlightTimer: number;
  /** 本局累计触发「冲刺取消拍」次数 */
  dashCancelCount: number;
  /** 本局累计成功打中「节拍追击」的命中次数 */
  dashCancelBoostHits: number;
  /** 本局已领取突破奖励的连击挑战里程碑（防止断连重爬刷奖） */
  claimedMilestones: ComboChallengeMilestoneId[];
}

/** 评级更新结果（供模拟层精准触发升阶音效与粒子） */
export interface ComboRankUpdateResult {
  rankedUp: boolean;
  prevRank: ComboRankId;
  nextRank: ComboRankId;
}

/** 创建初始连击评级状态 */
export function createInitialComboStyleState(): ComboStyleState {
  return {
    rank: 'none',
    peakRank: 'none',
    rankPopTimer: 0,
    rankHighlightTimer: 0,
    dashCancelCount: 0,
    dashCancelBoostHits: 0,
    claimedMilestones: [],
  };
}

/**
 * 结算本局内跨过的 S / SS / 喵星传说连击挑战里程碑（幂等，每局每档仅发一次奖励）。
 * 若连击一次性跳多档（例如追击额外连击跨阶），自动按顺序补发所有未领里程碑。
 */
export function claimComboMilestonesForRank(
  style: ComboStyleState,
  rank: ComboRankId,
): ComboChallengeRewardDef[] {
  const curIdx = getComboRankIndex(rank);
  if (curIdx < getComboRankIndex('S')) return [];
  const claimed: ComboChallengeRewardDef[] = [];
  for (const mId of COMBO_CHALLENGE_MILESTONE_ORDER) {
    if (curIdx < getComboRankIndex(mId)) continue;
    if (style.claimedMilestones.includes(mId)) continue;
    style.claimedMilestones.push(mId);
    claimed.push(COMBO_CHALLENGE_REWARDS[mId]);
  }
  return claimed;
}

/** 获取评级序号（none = -1，C = 0，…，legend = 5） */
export function getComboRankIndex(rank: ComboRankId): number {
  if (rank === 'none') return -1;
  return COMBO_RANK_ORDER.indexOf(rank);
}

/** 根据当前连击数解析对应评级 */
export function resolveComboRank(combo: number): ComboRankId {
  const safe = Math.max(0, Math.floor(combo));
  for (let i = COMBO_RANK_ORDER.length - 1; i >= 0; i--) {
    const id = COMBO_RANK_ORDER[i];
    if (safe >= COMBO_RANK_DEFS[id].threshold) {
      return id;
    }
  }
  return 'none';
}

/** 获取评级配置（none 返回 null） */
export function getComboRankDef(rank: ComboRankId): ComboRankDef | null {
  if (rank === 'none') return null;
  return COMBO_RANK_DEFS[rank];
}

/** 获取当前连击距离下一评级的进度与目标门槛（满阶 legend 恒为 1） */
export function getComboRankProgress(combo: number): {
  currentRank: ComboRankId;
  nextRank: Exclude<ComboRankId, 'none'> | null;
  nextThreshold: number | null;
  progress: number;
} {
  const safe = Math.max(0, Math.floor(combo));
  const currentRank = resolveComboRank(safe);
  const idx = getComboRankIndex(currentRank);
  if (idx >= COMBO_RANK_ORDER.length - 1) {
    return { currentRank, nextRank: null, nextThreshold: null, progress: 1 };
  }
  const nextRank = COMBO_RANK_ORDER[idx + 1];
  const nextThreshold = COMBO_RANK_DEFS[nextRank].threshold;
  const startThreshold = idx >= 0 ? COMBO_RANK_DEFS[COMBO_RANK_ORDER[idx]].threshold : 0;
  const span = Math.max(1, nextThreshold - startThreshold);
  const progress = Math.max(0, Math.min(1, (safe - startThreshold) / span));
  return { currentRank, nextRank, nextThreshold, progress };
}

/** 按最新连击数同步评级、历史最高评级与升阶弹跳计时 */
export function updateComboStyleRank(
  style: ComboStyleState,
  combo: number,
): ComboRankUpdateResult {
  const prevRank = style.rank;
  const nextRank = resolveComboRank(combo);
  const prevIdx = getComboRankIndex(prevRank);
  const nextIdx = getComboRankIndex(nextRank);
  style.rank = nextRank;

  if (nextIdx > getComboRankIndex(style.peakRank)) {
    style.peakRank = nextRank;
  }

  const rankedUp = nextIdx > prevIdx;
  if (rankedUp) {
    style.rankPopTimer = COMBO_RANK_POP_DURATION;
    if (nextIdx >= getComboRankIndex('A')) {
      style.rankHighlightTimer = COMBO_RANK_BANNER_DURATION;
    }
  }
  return { rankedUp, prevRank, nextRank };
}

/** 断连或受击时清空当前评级（默认保留本局最高评级 peakRank 与取消拍累计计数） */
export function clearActiveComboRank(style: ComboStyleState): void {
  style.rank = 'none';
  style.rankPopTimer = 0;
  style.rankHighlightTimer = 0;
}

/** 每帧推进评级动画计时器 */
export function tickComboStyleTimers(style: ComboStyleState, dt: number): void {
  if (style.rankPopTimer > 0) {
    style.rankPopTimer = Math.max(0, style.rankPopTimer - dt);
  }
  if (style.rankHighlightTimer > 0) {
    style.rankHighlightTimer = Math.max(0, style.rankHighlightTimer - dt);
  }
}

/** 生成冲刺取消瞬间的跳字短标签（区分 Haru 凌空取消与 Chuyi 疾影取消） */
export function getDashCancelLabel(catId: CatId, isLeapCancel: boolean): string {
  if (isLeapCancel) {
    return catId === 'haru' ? '凌空取消!' : '星跃取消!';
  }
  return catId === 'haru' ? '取消拍!' : '疾影取消!';
}

/** 生成评级的紧凑文案（用于战报/道场或升阶跳字提示） */
export function formatComboRankBanner(rank: ComboRankId): string {
  const def = getComboRankDef(rank);
  if (!def) return '';
  if (rank === 'legend') {
    return `★ ${def.title}!`;
  }
  return `${def.shortBadge} ${def.title}!`;
}

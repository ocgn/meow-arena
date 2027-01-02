/**
 * 《喵星竞技场（Meow Arena）》双猫羁绊剧情图鉴模块
 *
 * 严格保持零 DOM / Canvas 依赖，单源真理映射 SKIT_SCRIPTS 全部 21 部小剧场
 * （开场 10 / Boss 击败 6 / 凯旋 5），支持独立 localStorage 持久化、老存档静默补发、
 * 分类筛选、连播列表构建与情绪角标解析。
 */

import { SKIT_SCRIPTS } from './skit';
import type {
  ArenaThemeId,
  BossCodexData,
  SkitCodexData,
  SkitMood,
  SkitTrigger,
} from './types';

/** 双猫羁绊剧情图鉴独立持久化键名（不污染 meow-arena-meta-v1） */
export const SKIT_CODEX_STORAGE_KEY = 'meow-arena-skit-codex-v1';

/** 剧情图鉴筛选类型 */
export type SkitCodexFilter = 'all' | SkitTrigger;

/** 剧情图鉴分类筛选顺序 */
export const SKIT_CODEX_FILTER_ORDER: readonly SkitCodexFilter[] = [
  'all',
  'intro',
  'boss_ko',
  'victory',
] as const;

/** 分类筛选中文标签 */
export const SKIT_CODEX_FILTER_LABELS: Record<SkitCodexFilter, string> = {
  all: '全部',
  intro: '开场',
  boss_ko: 'Boss',
  victory: '凯旋',
};

/** 触发时机短标签 */
export const SKIT_TRIGGER_LABELS: Record<SkitTrigger, string> = {
  intro: '开场对白',
  boss_ko: 'Boss 吐槽',
  victory: '凯旋尾声',
};

/** 单部剧目的图鉴元数据 */
export interface SkitCodexDef {
  id: string;
  title: string;
  trigger: SkitTrigger;
  tagLabel: string;
  accentColor: string;
  unlockHint: string;
}

/** 固定排序的 21 部双猫小剧场清单（开场 10 + Boss 击败 6 + 凯旋 5） */
export const SKIT_CODEX_ORDER: readonly string[] = [
  // 开场小剧场（10）
  'intro_living_1',
  'intro_living_2',
  'intro_balcony',
  'intro_study',
  'intro_greenhouse',
  'intro_cafe',
  'intro_onsen',
  'intro_boss_rush',
  'intro_daily',
  'intro_coop',
  // Boss 击败小剧场（6）
  'boss_ko_robovac',
  'boss_ko_golem',
  'boss_ko_hound',
  'boss_ko_nighthawk',
  'boss_ko_espresso',
  'boss_ko_onsen',
  // 凯旋小剧场（5）
  'victory_flawless',
  'victory_boss_rush',
  'victory_daily',
  'victory_balanced',
  'victory_sprint10',
] as const;

/** 全部 21 部双猫小剧场图鉴元数据（严格与 SKIT_SCRIPTS 键集合 1:1 对应） */
export const SKIT_CODEX_DEFS: Record<string, SkitCodexDef> = {
  intro_living_1: {
    id: 'intro_living_1',
    title: '地毯礼仪与狮王宣言',
    trigger: 'intro',
    tagLabel: '客厅 · Haru',
    accentColor: '#9FD3F7',
    unlockHint: '以 Haru 在午后客厅开局',
  },
  intro_living_2: {
    id: 'intro_living_2',
    title: '黑肉垫擦亮了吗',
    trigger: 'intro',
    tagLabel: '客厅 · Chuyi',
    accentColor: '#F5C469',
    unlockHint: '以 Chuyi 在午后客厅开局',
  },
  intro_balcony: {
    id: 'intro_balcony',
    title: '晚风吹蓬大扫把尾',
    trigger: 'intro',
    tagLabel: '暮光阳台',
    accentColor: '#FF9E6E',
    unlockHint: '在暮光阳台主题开局',
  },
  intro_study: {
    id: 'intro_study',
    title: '深夜书房巡逻加班',
    trigger: 'intro',
    tagLabel: '深夜书房',
    accentColor: '#A996FF',
    unlockHint: '在深夜书房主题开局',
  },
  intro_greenhouse: {
    id: 'intro_greenhouse',
    title: '耳尖毛簇接山茶',
    trigger: 'intro',
    tagLabel: '暖阳温室',
    accentColor: '#8CE2A8',
    unlockHint: '在暖阳温室主题开局',
  },
  intro_cafe: {
    id: 'intro_cafe',
    title: '雨夜可可别撞翻',
    trigger: 'intro',
    tagLabel: '雨夜咖啡',
    accentColor: '#E5B278',
    unlockHint: '在雨夜咖啡角主题开局',
  },
  intro_onsen: {
    id: 'intro_onsen',
    title: '柚子暖汤与湿肉垫',
    trigger: 'intro',
    tagLabel: '晴雪温泉',
    accentColor: '#9CE3F2',
    unlockHint: '在晴雪温泉主题开局',
  },
  intro_boss_rush: {
    id: 'intro_boss_rush',
    title: '六强排好队省跑路',
    trigger: 'intro',
    tagLabel: 'Boss 连战',
    accentColor: '#FF7C6B',
    unlockHint: '开启「Boss 连战」模式',
  },
  intro_daily: {
    id: 'intro_daily',
    title: '今日风味限定开罐',
    trigger: 'intro',
    tagLabel: '每日挑战',
    accentColor: '#FFD670',
    unlockHint: '开启「每日挑战」模式',
  },
  intro_coop: {
    id: 'intro_coop',
    title: '左右分路双猫齐鸣',
    trigger: 'intro',
    tagLabel: '双人合作',
    accentColor: '#F5B5D2',
    unlockHint: '开启双人同屏合作模式开局',
  },
  boss_ko_robovac: {
    id: 'boss_ko_robovac',
    title: '精准按下关机键',
    trigger: 'boss_ko',
    tagLabel: 'MK-V',
    accentColor: '#FF8B2E',
    unlockHint: '击破巨型暴走扫地机 MK-V',
  },
  boss_ko_golem: {
    id: 'boss_ko_golem',
    title: '护住蓬松大围脖',
    trigger: 'boss_ko',
    tagLabel: 'G-IX',
    accentColor: '#9B8BFF',
    unlockHint: '击破雷霆吸尘器魔像 G-IX',
  },
  boss_ko_hound: {
    id: 'boss_ko_hound',
    title: '谁才是正宗狮吼',
    trigger: 'boss_ko',
    tagLabel: 'K-9',
    accentColor: '#FF6B4A',
    unlockHint: '击破机械狗王 K-9',
  },
  boss_ko_nighthawk: {
    id: 'boss_ko_nighthawk',
    title: '星辉羽毛一人一半',
    trigger: 'boss_ko',
    tagLabel: 'O-IV',
    accentColor: '#8CF2FF',
    unlockHint: '击破星辉夜鹰无人机 O-IV',
  },
  boss_ko_espresso: {
    id: 'boss_ko_espresso',
    title: '胡须差点熏成卷',
    trigger: 'boss_ko',
    tagLabel: 'E-X',
    accentColor: '#E8A85C',
    unlockHint: '击破蒸汽浓缩咖啡泰坦 E-X',
  },
  boss_ko_onsen: {
    id: 'boss_ko_onsen',
    title: '湿哒哒的柚子皮',
    trigger: 'boss_ko',
    tagLabel: 'T-VI',
    accentColor: '#62D4E6',
    unlockHint: '击破晴雪温泉机械狸猫 T-VI',
  },
  victory_flawless: {
    id: 'victory_flawless',
    title: '一撮银毛都没乱',
    trigger: 'victory',
    tagLabel: '无伤凯旋',
    accentColor: '#98F2DB',
    unlockHint: '无伤通关任意挑战模式',
  },
  victory_boss_rush: {
    id: 'victory_boss_rush',
    title: '统治客厅后晒肚皮',
    trigger: 'victory',
    tagLabel: '六冠凯旋',
    accentColor: '#FF9A76',
    unlockHint: '通关「Boss 连战」模式',
  },
  victory_daily: {
    id: 'victory_daily',
    title: '巡逻打卡字迹工整',
    trigger: 'victory',
    tagLabel: '每日凯旋',
    accentColor: '#FFD27A',
    unlockHint: '通关「每日挑战」模式',
  },
  victory_balanced: {
    id: 'victory_balanced',
    title: '输出差不多功劳平分',
    trigger: 'victory',
    tagLabel: '均衡凯旋',
    accentColor: '#F7C4D0',
    unlockHint: '以双猫均衡输出通关挑战',
  },
  victory_sprint10: {
    id: 'victory_sprint10',
    title: '午睡位置已替你捂热',
    trigger: 'victory',
    tagLabel: '十波凯旋',
    accentColor: '#6CEEFF',
    unlockHint: '通关「极速十波」模式',
  },
};

/** 情绪标签与显示符号（单源真理，供局内气泡条与剧情图鉴共用） */
export function getSkitMoodBadge(mood: SkitMood): { symbol: string; label: string } {
  switch (mood) {
    case 'roar':
      return { symbol: '吼!', label: '狮吼' };
    case 'happy':
      return { symbol: '♥', label: '开心' };
    case 'shock':
      return { symbol: '!', label: '惊讶' };
    case 'smug':
      return { symbol: '✦', label: '得意' };
    case 'sleepy':
      return { symbol: 'Z', label: '犯困' };
    case 'calm':
    default:
      return { symbol: '··', label: '沉稳' };
  }
}

/** 创建空的剧情图鉴存档 */
export function createEmptySkitCodex(): SkitCodexData {
  return { seenIds: [] };
}

/** 规范化剧情图鉴存档（过滤非法 ID、去重并按清单固定排序） */
export function normalizeSkitCodex(raw?: Partial<SkitCodexData> | null): SkitCodexData {
  if (!raw || !Array.isArray(raw.seenIds)) {
    return createEmptySkitCodex();
  }
  const validSet = new Set<string>();
  for (const item of raw.seenIds) {
    if (typeof item === 'string' && Object.prototype.hasOwnProperty.call(SKIT_SCRIPTS, item)) {
      validSet.add(item);
    }
  }
  return {
    seenIds: SKIT_CODEX_ORDER.filter((id) => validSet.has(id)),
  };
}

/** 幂等收录一部已触发的小剧场，返回是否为首次新收录 */
export function recordSkitSeen(codex: SkitCodexData, scriptId: string): boolean {
  if (!Object.prototype.hasOwnProperty.call(SKIT_SCRIPTS, scriptId)) return false;
  if (codex.seenIds.includes(scriptId)) return false;
  const set = new Set<string>(codex.seenIds);
  set.add(scriptId);
  codex.seenIds = SKIT_CODEX_ORDER.filter((id) => set.has(id));
  return true;
}

/** 判断指定剧目是否已收录 */
export function isSkitSeen(codex: SkitCodexData, scriptId: string): boolean {
  return codex.seenIds.includes(scriptId);
}

/** 按分类筛选剧目 ID 列表 */
export function filterSkitCodexIds(filter: SkitCodexFilter): string[] {
  if (filter === 'all') return [...SKIT_CODEX_ORDER];
  return SKIT_CODEX_ORDER.filter((id) => SKIT_CODEX_DEFS[id].trigger === filter);
}

/** 统计指定分类下已收录剧目数 */
export function countSeenSkits(codex: SkitCodexData, filter: SkitCodexFilter = 'all'): number {
  const seenSet = new Set<string>(codex.seenIds);
  return filterSkitCodexIds(filter).reduce((sum, id) => sum + (seenSet.has(id) ? 1 : 0), 0);
}

/** 构建当前分类下已收录的连播剧目列表 */
export function buildSkitPlaylist(codex: SkitCodexData, filter: SkitCodexFilter = 'all'): string[] {
  const seenSet = new Set<string>(codex.seenIds);
  return filterSkitCodexIds(filter).filter((id) => seenSet.has(id));
}

/** 汇总剧情图鉴总体与分项进度 */
export interface SkitCodexSummary {
  seen: number;
  total: number;
  pct: number;
  isComplete: boolean;
  introSeen: number;
  introTotal: number;
  bossSeen: number;
  bossTotal: number;
  victorySeen: number;
  victoryTotal: number;
}

export function formatSkitCodexSummary(codex: SkitCodexData): SkitCodexSummary {
  const total = SKIT_CODEX_ORDER.length;
  const seen = countSeenSkits(codex, 'all');
  const introTotal = filterSkitCodexIds('intro').length;
  const bossTotal = filterSkitCodexIds('boss_ko').length;
  const victoryTotal = filterSkitCodexIds('victory').length;
  return {
    seen,
    total,
    pct: total > 0 ? Math.min(100, Math.round((seen / total) * 100)) : 0,
    isComplete: seen >= total,
    introSeen: countSeenSkits(codex, 'intro'),
    introTotal,
    bossSeen: countSeenSkits(codex, 'boss_ko'),
    bossTotal,
    victorySeen: countSeenSkits(codex, 'victory'),
    victoryTotal,
  };
}

/** 统计全部 21 部剧本中双猫各自的台词句数（用于剧情图鉴顶栏统计摘要） */
export function getSkitDialogueStats(): { haruLines: number; chuyiLines: number; totalLines: number } {
  let haruLines = 0;
  let chuyiLines = 0;
  for (const id of SKIT_CODEX_ORDER) {
    const script = SKIT_SCRIPTS[id];
    for (const line of script.lines) {
      if (line.speaker === 'haru') haruLines += 1;
      else chuyiLines += 1;
    }
  }
  return { haruLines, chuyiLines, totalLines: haruLines + chuyiLines };
}

/** 计算剧情图鉴轻量变更签名（供 main.ts 按需写入 localStorage 与 overlay 脏检查） */
export function getSkitCodexSignature(codex: SkitCodexData): string {
  return codex.seenIds.join(',');
}

/** 老存档静默补发所需的既有进度快照 */
export interface SkitCodexProgressSnapshot {
  visitedThemes: readonly ArenaThemeId[];
  bossCodex: BossCodexData;
  sprint10Clears: number;
  bossRushClears: number;
  dailyClears: number;
  totalFlawlessClears: number;
  totalBalancedDuoRuns: number;
}

/**
 * 老存档静默同步：根据已达成的主线主题/Boss/模式胜利纪录自动补录对应剧情，
 * 不发放任何虚构猫罐头，也绝不提前解锁尚未体验过的剧目。
 */
export function syncSkitCodexFromProgress(
  codex: SkitCodexData,
  snap: SkitCodexProgressSnapshot,
): string[] {
  const newly: string[] = [];
  const add = (id: string) => {
    if (recordSkitSeen(codex, id)) newly.push(id);
  };

  if (snap.visitedThemes.includes('balcony')) add('intro_balcony');
  if (snap.visitedThemes.includes('study')) add('intro_study');
  if (snap.visitedThemes.includes('greenhouse')) add('intro_greenhouse');
  if (snap.visitedThemes.includes('cafe')) add('intro_cafe');
  if (snap.visitedThemes.includes('onsen')) add('intro_onsen');

  if (snap.bossCodex.boss_robovac?.defeated) add('boss_ko_robovac');
  if (snap.bossCodex.boss_vacuum_golem?.defeated) add('boss_ko_golem');
  if (snap.bossCodex.boss_mecha_hound?.defeated) add('boss_ko_hound');
  if (snap.bossCodex.boss_nighthawk_drone?.defeated) add('boss_ko_nighthawk');
  if (snap.bossCodex.boss_espresso_titan?.defeated) add('boss_ko_espresso');
  if (snap.bossCodex.boss_onsen_tanuki?.defeated) add('boss_ko_onsen');

  if (snap.bossRushClears > 0) {
    add('intro_boss_rush');
    add('victory_boss_rush');
  }
  if (snap.dailyClears > 0) {
    add('intro_daily');
    add('victory_daily');
  }
  if (snap.sprint10Clears > 0) add('victory_sprint10');
  if (snap.totalFlawlessClears > 0) add('victory_flawless');
  if (snap.totalBalancedDuoRuns > 0) add('victory_balanced');

  return newly;
}

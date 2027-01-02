/**
 * 《喵星竞技场（Meow Arena）》「喵星玩具箱」像素纪念品收集与陈列系统
 *
 * 严格保持纯数据与纯函数（无 DOM / Canvas 依赖），覆盖：
 * - 14 件高精细像素纪念品（随机事件 / 六位 Boss 击破 / 六冠荣耀 / 每日挑战 / 连击挑战 / 六主题全巡礼 / 双倍事件彩蛋解锁）；
 * - 最多 3 件同时「桌面陈列」（同步渲染于猫窝旁胡桃木陈列垫与拍立得合照悬浮架）；
 * - 与旧版 localStorage 存档完全向后兼容，老玩家既有 Boss 击破、高连击与每日通关记录自动补发。
 */

import { BOSS_CODEX_ORDER } from './codex';
import type { EnemyKind, MetaProgressData } from './types';

/** 14 件可收集「喵星玩具箱」像素纪念品标识 */
export type ToyboxItemId =
  | 'yarn_wand'
  | 'windup_fish'
  | 'turbo_wheel'
  | 'tesla_bell'
  | 'bone_whistle'
  | 'star_feather'
  | 'catnip_jar'
  | 'dawn_music_box'
  | 'steam_pitcher'
  | 'five_crown_cup'
  | 'yuzu_onsen_bucket'
  | 'legend_paw_bell'
  | 'tour_compass'
  | 'double_egg_capsule';

/** 纪念品来源分类 */
export type ToyboxCategory = 'event' | 'boss' | 'daily' | 'combo' | 'tour';

/** 单件玩具箱纪念品静态定义（iconIndex 对应 toybox_sheet.png / toybox_mini_sheet.png 帧序） */
export interface ToyboxDef {
  id: ToyboxItemId;
  name: string;
  category: ToyboxCategory;
  categoryLabel: string;
  unlockText: string;
  story: string;
  iconIndex: number;
  accentColor: string;
  rarity: 'common' | 'rare' | 'gold';
}

/** 桌面/拍立得同时陈列上限 */
export const MAX_DISPLAYED_TOYBOX = 3;

/** 纪念品展示顺序（7×2 胡桃木展示柜） */
export const TOYBOX_ORDER: readonly ToyboxItemId[] = [
  'yarn_wand',
  'windup_fish',
  'turbo_wheel',
  'tesla_bell',
  'bone_whistle',
  'star_feather',
  'catnip_jar',
  'dawn_music_box',
  'steam_pitcher',
  'yuzu_onsen_bucket',
  'legend_paw_bell',
  'tour_compass',
  'double_egg_capsule',
  'five_crown_cup',
] as const;

export const TOYBOX_DEFS: Record<ToyboxItemId, ToyboxDef> = {
  yarn_wand: {
    id: 'yarn_wand',
    name: '毛线逗猫棒',
    category: 'event',
    categoryLabel: '随机事件',
    unlockText: '完成任意 1 次竞技场随机事件',
    story: 'Chuyi 追着羽球满客厅起飞，Haru 严肃地只抬前爪点一下。',
    iconIndex: 0,
    accentColor: '#FF9BB0',
    rarity: 'common',
  },
  windup_fish: {
    id: 'windup_fish',
    name: '发条小鱼',
    category: 'event',
    categoryLabel: '随机事件',
    unlockText: '限时全歼 1 次「突袭发条巡逻队」',
    story: '从发条巡逻队长身上缴获的铁皮小鱼，拧紧后会在地毯上打转。',
    iconIndex: 1,
    accentColor: '#7BD0EA',
    rarity: 'rare',
  },
  turbo_wheel: {
    id: 'turbo_wheel',
    name: '暴走防撞轮',
    category: 'boss',
    categoryLabel: 'Boss 纪念',
    unlockText: '击败 巨型暴走扫地机 MK-V',
    story: 'MK-V 瘫痪后拆下来的警示条纹前轮，如今成了 Haru 的专属磨爪墩。',
    iconIndex: 2,
    accentColor: '#FFE05A',
    rarity: 'rare',
  },
  tesla_bell: {
    id: 'tesla_bell',
    name: '雷霆电弧铃',
    category: 'boss',
    categoryLabel: 'Boss 纪念',
    unlockText: '击败 雷霆吸尘器魔像 G-IX',
    story: '封装在玻璃猫耳罩里的微缩电弧，轻摇会发出酥麻的 8-bit 嗡鸣。',
    iconIndex: 3,
    accentColor: '#9CF5FF',
    rarity: 'gold',
  },
  bone_whistle: {
    id: 'bone_whistle',
    name: '犬王指挥哨',
    category: 'boss',
    categoryLabel: 'Boss 纪念',
    unlockText: '击败 机械狗王 K-9',
    story: '挂着赤金尖刺犬牌的精钢哨子，吹响时 Chuyi 会立刻跟着狮吼应和。',
    iconIndex: 4,
    accentColor: '#FF9B70',
    rarity: 'gold',
  },
  star_feather: {
    id: 'star_feather',
    name: '星辉羽毛',
    category: 'boss',
    categoryLabel: 'Boss 纪念',
    unlockText: '击败 星辉夜鹰无人机 O-IV',
    story: '从夜鹰翼尖拾得的冷蓝合金羽刃，暗处会透出细碎青辉与星芒。',
    iconIndex: 5,
    accentColor: '#8CF2FF',
    rarity: 'gold',
  },
  catnip_jar: {
    id: 'catnip_jar',
    name: '黄金猫薄荷罐',
    category: 'daily',
    categoryLabel: '事件 / 每日',
    unlockText: '完成「黄金猫薄荷狂欢」或通关每日挑战',
    story: '密封着午后阳光烘焙的薄荷嫩叶，双猫每次路过都要严肃嗅三秒。',
    iconIndex: 6,
    accentColor: '#8BF076',
    rarity: 'rare',
  },
  dawn_music_box: {
    id: 'dawn_music_box',
    name: '破晓八音盒',
    category: 'daily',
    categoryLabel: '每日挑战',
    unlockText: '每日挑战累计通关 ≥ 2 次或连签 ≥ 2 天',
    story: '掀盖便会响起《晨露圆舞曲》芯片旋律，伴双猫在窗台安心打呼噜。',
    iconIndex: 7,
    accentColor: '#FFE57F',
    rarity: 'gold',
  },
  steam_pitcher: {
    id: 'steam_pitcher',
    name: '蒸汽拉花小铜壶',
    category: 'boss',
    categoryLabel: 'Boss 纪念',
    unlockText: '击败 蒸汽浓缩咖啡泰坦 E-X',
    story: '黄铜壶嘴还带着温热拿铁香，Chuyi 总想把奶泡舔成一朵小狮鬃。',
    iconIndex: 8,
    accentColor: '#F2B86B',
    rarity: 'gold',
  },
  five_crown_cup: {
    id: 'five_crown_cup',
    name: '六冠喵星杯',
    category: 'boss',
    categoryLabel: '全冠荣耀',
    unlockText: '击败全部六位 Boss（集齐六冠）',
    story: '嵌满六冠光辉的鎏金冠军杯，底座刻着「Haru & Chuyi 至尊」。',
    iconIndex: 9,
    accentColor: '#FFE97D',
    rarity: 'gold',
  },
  yuzu_onsen_bucket: {
    id: 'yuzu_onsen_bucket',
    name: '金柚温泉木桶',
    category: 'boss',
    categoryLabel: 'Boss 纪念',
    unlockText: '击败 晴雪温泉机械狸猫 T-VI',
    story: '散着清甜柚香的迷你桧木小桶，Haru 只肯把干爽前爪搭在沿边。',
    iconIndex: 10,
    accentColor: '#75D9E6',
    rarity: 'gold',
  },
  legend_paw_bell: {
    id: 'legend_paw_bell',
    name: '传说节拍金铃',
    category: 'combo',
    categoryLabel: '连击挑战',
    unlockText: '达成「SS/传说」评级或累计 10 次取消拍',
    story: '随连击节拍叮当共振的星粉金铃，每次取消拍都仿佛在打响节拍。',
    iconIndex: 11,
    accentColor: '#FF94C6',
    rarity: 'gold',
  },
  tour_compass: {
    id: 'tour_compass',
    name: '六界巡礼罗盘',
    category: 'tour',
    categoryLabel: '巡礼彩蛋',
    unlockText: '单局无尽守护集齐全部 6 套场景主题',
    story: '嵌满客厅到晴雪温泉六色琉璃珠的古铜怀表，一晃就会指向有罐头的地方。',
    iconIndex: 12,
    accentColor: '#7CEEFF',
    rarity: 'gold',
  },
  double_egg_capsule: {
    id: 'double_egg_capsule',
    name: '双倍幸运扭蛋',
    category: 'event',
    categoryLabel: '双倍彩蛋',
    unlockText: '无尽守护圆满完成 1 次双倍事件彩蛋',
    story: '紫金透亮壳里漂浮着迷你金鱼与薄荷嫩叶，拧开据说会响起双倍呼噜声。',
    iconIndex: 13,
    accentColor: '#D99EFF',
    rarity: 'gold',
  },
};

/** 玩具箱解锁判定快照（汇总元成长统计、每日挑战与连击纪录） */
export interface ToyboxProgressSnapshot {
  dailyClears: number;
  dailyBestStreak: number;
  bestCombo?: number;
}

/** 判断指定纪念品 ID 是否合法 */
export function isValidToyboxItemId(value: unknown): value is ToyboxItemId {
  return typeof value === 'string' && TOYBOX_ORDER.includes(value as ToyboxItemId);
}

/** 规范化已解锁纪念品列表（去重、过滤脏数据，并保持预设顺序） */
export function normalizeToyboxList(raw: unknown): ToyboxItemId[] {
  if (!Array.isArray(raw)) return [];
  const valid = new Set<ToyboxItemId>();
  for (const item of raw) {
    if (isValidToyboxItemId(item)) valid.add(item);
  }
  return TOYBOX_ORDER.filter((id) => valid.has(id));
}

/** 规范化陈列架列表（仅保留已解锁项、去重、不超过 MAX_DISPLAYED_TOYBOX） */
export function normalizeDisplayedToybox(
  raw: unknown,
  unlocked: readonly ToyboxItemId[],
): ToyboxItemId[] {
  if (!Array.isArray(raw)) return [];
  const allow = new Set<ToyboxItemId>(unlocked);
  const out: ToyboxItemId[] = [];
  for (const item of raw) {
    if (!isValidToyboxItemId(item)) continue;
    if (!allow.has(item)) continue;
    if (out.includes(item)) continue;
    out.push(item);
    if (out.length >= MAX_DISPLAYED_TOYBOX) break;
  }
  return out;
}

/** 检查单件玩具箱纪念品是否满足解锁条件 */
export function meetsToyboxCondition(
  meta: Pick<MetaProgressData, 'enemyCodex' | 'stats'>,
  itemId: ToyboxItemId,
  snapshot: ToyboxProgressSnapshot,
): boolean {
  const s = meta.stats;
  const defeated = (kind: EnemyKind) => Boolean(meta.enemyCodex[kind]?.defeated);
  switch (itemId) {
    case 'yarn_wand':
      return (s.totalEventsCompleted ?? 0) >= 1;
    case 'windup_fish':
      return (s.totalPatrolClears ?? 0) >= 1;
    case 'turbo_wheel':
      return defeated('boss_robovac');
    case 'tesla_bell':
      return defeated('boss_vacuum_golem');
    case 'bone_whistle':
      return defeated('boss_mecha_hound');
    case 'star_feather':
      return defeated('boss_nighthawk_drone');
    case 'catnip_jar':
      return (s.totalCatnipEvents ?? 0) >= 1 || snapshot.dailyClears >= 1;
    case 'dawn_music_box':
      return snapshot.dailyClears >= 2 || snapshot.dailyBestStreak >= 2;
    case 'steam_pitcher':
      return defeated('boss_espresso_titan');
    case 'yuzu_onsen_bucket':
      return defeated('boss_onsen_tanuki');
    case 'legend_paw_bell':
      return (
        (snapshot.bestCombo ?? 0) >= 40 ||
        (s.totalComboSSRanks ?? 0) >= 1 ||
        (s.totalComboLegendRanks ?? 0) >= 1 ||
        (s.totalDashCancels ?? 0) >= 10
      );
    case 'five_crown_cup':
      return BOSS_CODEX_ORDER.every((kind) => defeated(kind));
    case 'tour_compass':
      return (s.totalTourCompletes ?? 0) >= 1;
    case 'double_egg_capsule':
      return (s.totalDoubleEventsCompleted ?? 0) >= 1;
  }
}

/**
 * 评估并写入新解锁的玩具箱纪念品列表（幂等不重复发奖）。
 * 首次解锁前 3 件若陈列架尚有空位，贴心地自动摆上展示垫让玩家立刻看见成果！
 */
export function evaluateToyboxUnlocks(
  meta: MetaProgressData,
  snapshot: ToyboxProgressSnapshot,
  autoDisplayIfRoom = true,
): ToyboxItemId[] {
  const unlockedSet = new Set<ToyboxItemId>(meta.unlockedToybox);
  const newly: ToyboxItemId[] = [];
  for (const id of TOYBOX_ORDER) {
    if (unlockedSet.has(id)) continue;
    if (meetsToyboxCondition(meta, id, snapshot)) {
      unlockedSet.add(id);
      meta.unlockedToybox.push(id);
      newly.push(id);
      if (autoDisplayIfRoom && meta.displayedToybox.length < MAX_DISPLAYED_TOYBOX) {
        if (!meta.displayedToybox.includes(id)) {
          meta.displayedToybox.push(id);
        }
      }
    }
  }
  return newly;
}

/** 统计已解锁纪念品数量 */
export function countUnlockedToybox(meta: Pick<MetaProgressData, 'unlockedToybox'>): number {
  return normalizeToyboxList(meta.unlockedToybox).length;
}

/** 切换某件已解锁纪念品的陈列状态（已满 3 件时平滑顶替最早放置的那件） */
export function toggleToyboxDisplayList(
  currentDisplayed: readonly ToyboxItemId[],
  unlocked: readonly ToyboxItemId[],
  itemId: ToyboxItemId,
): { next: ToyboxItemId[]; action: 'added' | 'removed' | 'ignored' } {
  if (!unlocked.includes(itemId)) {
    return { next: [...currentDisplayed], action: 'ignored' };
  }
  const clean = normalizeDisplayedToybox(currentDisplayed, unlocked);
  if (clean.includes(itemId)) {
    return { next: clean.filter((id) => id !== itemId), action: 'removed' };
  }
  const next = clean.length >= MAX_DISPLAYED_TOYBOX ? [...clean.slice(1), itemId] : [...clean, itemId];
  return { next, action: 'added' };
}

/** 自动挑选最多 3 件稀有度最高的已解锁纪念品陈列上桌（五冠至尊杯优先置顶） */
export function pickAutoDisplayToybox(unlocked: readonly ToyboxItemId[]): ToyboxItemId[] {
  const rank = (id: ToyboxItemId) => {
    if (id === 'five_crown_cup') return 4;
    const r = TOYBOX_DEFS[id].rarity;
    return r === 'gold' ? 3 : r === 'rare' ? 2 : 1;
  };
  return normalizeToyboxList(unlocked)
    .sort((a, b) => rank(b) - rank(a) || TOYBOX_ORDER.indexOf(a) - TOYBOX_ORDER.indexOf(b))
    .slice(0, MAX_DISPLAYED_TOYBOX);
}

/** 生成陈列纪念品名称摘要（供战报或提示条复用） */
export function formatToyboxSummary(items?: readonly ToyboxItemId[] | null): string {
  if (!items || items.length === 0) return '尚未陈列';
  return items
    .filter((id) => TOYBOX_DEFS[id])
    .slice(0, MAX_DISPLAYED_TOYBOX)
    .map((id) => TOYBOX_DEFS[id].name)
    .join(' / ');
}

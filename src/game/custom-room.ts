/**
 * 《喵星竞技场（Meow Arena）》「自定义挑战房」沙盒纯逻辑模块
 *
 * 严格保持零 DOM / Canvas 依赖，供模拟层、渲染层、UI 覆盖层与 Vitest 测试共用：
 * - 自由勾选起始波次（W1–W30）、场景主题、Boss 组合顺序、挑战词缀与 12 张开局强化词条；
 * - 支持将完整房间配置编码为可校验的紧凑短码 `MC1-XXXXX-XXXXX-XXXXX` 便于复制分享；
 * - 沙盒模式严格隔离所有局外存档（最高分、模式纪录、每日连签、图鉴、成就、玩具箱、猫罐头与战报历史）。
 */

import { ARENA_THEME_ORDER, ARENA_THEMES } from './arena';
import { normalizeBossAffixes, toggleBossAffix } from './affixes';
import type {
  ArenaThemeId,
  BossAffixId,
  BossKind,
  EnemyKind,
  UpgradeId,
} from './types';
import { UPGRADE_DEFS, UPGRADE_LIST } from './upgrades';

/** 自定义挑战房配置本地持久化键名 */
export const CUSTOM_ROOM_STORAGE_KEY = 'meow-arena-custom-room-v1';
/** 好友短码收藏夹独立持久化键名（最多 6 条，不污染常规局外档案） */
export const CUSTOM_ROOM_BOOKMARKS_STORAGE_KEY = 'meow-arena-custom-room-bookmarks-v1';
/** 自定义挑战房外观纪念角标独立持久化键名（纯外观展示，0 罐头不计入常规成就） */
export const CUSTOM_ROOM_BADGES_STORAGE_KEY = 'meow-arena-custom-room-badges-v1';

/** 好友短码收藏夹容量与备注名长度上限 */
export const MAX_CUSTOM_ROOM_BOOKMARKS = 6;
export const MAX_BOOKMARK_NAME_LENGTH = 16;

/** 自定义挑战房专属外观纪念角标标识（纯外观展示，严禁计入常规成就/罐头/榜单） */
export type CustomRoomBadgeId =
  | 'sandbox_visitor'
  | 'sandbox_clear'
  | 'sandbox_four_kings'
  | 'sandbox_affix_master';

/** 自定义挑战房外观纪念角标静态定义 */
export interface CustomRoomBadgeDef {
  id: CustomRoomBadgeId;
  name: string;
  shortTag: string;
  desc: string;
  accentColor: string;
  /** 对应 custom_badges_sheet.png 帧序（0..3，各 16×16） */
  iconIndex: number;
  /** 展示优先级（越高越优先作为标题按钮右上角角标） */
  priority: number;
}

/** 自定义挑战房外观纪念角标持久化映射 */
export type CustomRoomBadgesData = Record<CustomRoomBadgeId, boolean>;

/** 好友短码收藏夹条目 */
export interface CustomRoomBookmark {
  /** 唯一标识 */
  id: string;
  /** 自定义备注名（最多 16 字） */
  name: string;
  /** 已规范化的房间短码 `MC1-...` */
  code: string;
  /** 规范化配置快照 */
  config: CustomRoomConfig;
  /** 收藏/最近更新时间戳（ms） */
  savedAt: number;
}

/** 收藏夹保存操作返回结果 */
export type SaveBookmarkResult =
  | {
      ok: true;
      status: 'added' | 'updated';
      bookmark: CustomRoomBookmark;
      list: CustomRoomBookmark[];
    }
  | {
      ok: false;
      list: CustomRoomBookmark[];
      error: string;
    };

/** 4 枚专属紫晶外观纪念角标顺序（从入门到极难） */
export const CUSTOM_ROOM_BADGE_ORDER: readonly CustomRoomBadgeId[] = [
  'sandbox_visitor',
  'sandbox_clear',
  'sandbox_four_kings',
  'sandbox_affix_master',
] as const;

export const CUSTOM_ROOM_BADGE_DEFS: Record<CustomRoomBadgeId, CustomRoomBadgeDef> = {
  sandbox_visitor: {
    id: 'sandbox_visitor',
    name: '沙盒初探',
    shortTag: '初探',
    desc: '完成任意 1 场自定义挑战房演练（胜负皆可）',
    accentColor: '#C996FF',
    iconIndex: 0,
    priority: 1,
  },
  sandbox_clear: {
    id: 'sandbox_clear',
    name: '自定破局',
    shortTag: '破局',
    desc: '在自定义挑战房中击败至少 1 位 Boss 并凯旋',
    accentColor: '#8CF2E0',
    iconIndex: 1,
    priority: 2,
  },
  sandbox_four_kings: {
    id: 'sandbox_four_kings',
    name: '六王制霸',
    shortTag: '六王',
    desc: '在单场自定义挑战房中连续击破全部 6 位 Boss 并凯旋',
    accentColor: '#FFE066',
    iconIndex: 2,
    priority: 4,
  },
  sandbox_affix_master: {
    id: 'sandbox_affix_master',
    name: '三咒沙盒',
    shortTag: '三咒',
    desc: '三项挑战词缀全开并击败至少 1 位 Boss 凯旋',
    accentColor: '#FF9E8A',
    iconIndex: 3,
    priority: 3,
  },
};

/** 起始波次合法范围 */
export const CUSTOM_ROOM_MIN_WAVE = 1;
export const CUSTOM_ROOM_MAX_WAVE = 30;

/** 快捷起始波次按钮预设 */
export const CUSTOM_ROOM_WAVE_PRESETS: readonly number[] = [1, 5, 10, 15, 20, 25, 30] as const;

/** 固定 6 位 Boss 顺序（严格决定短码索引与 UI 顺序） */
export const CUSTOM_ROOM_BOSS_ORDER: readonly BossKind[] = [
  'boss_robovac',
  'boss_vacuum_golem',
  'boss_mecha_hound',
  'boss_nighthawk_drone',
  'boss_espresso_titan',
  'boss_onsen_tanuki',
] as const;

/** 自定义挑战房静态预设方案（一键切换体验典型沙盒） */
export interface CustomRoomPreset {
  id: string;
  name: string;
  desc: string;
  config: CustomRoomConfig;
}

/** 可序列化 / 可分享的自定义挑战房配置 */
export interface CustomRoomConfig {
  /** 起始波次（1..30），决定敌方数值缩放阶数 */
  startWave: number;
  /** 竞技场固定场景主题（不随波次自动跳变） */
  theme: ArenaThemeId;
  /** 有序 Boss 组合列表（0 个表示纯波次无尽混战；1..4 个按顺序逐场连战直至凯旋） */
  bosses: BossKind[];
  /** 进阶 Boss 挑战词缀组合 */
  affixes: BossAffixId[];
  /** 开局自带强化词条叠层（仅记录 > 0 的词条，范围 1..maxStacks） */
  upgrades: Partial<Record<UpgradeId, number>>;
  /** 开局是否直接满大招能量与满双猫协同槽 */
  fullEnergy: boolean;
}

/** 运行时自定义挑战房状态（挂载于 GameState） */
export interface CustomRoomState {
  /** 当前对局是否处于自定义挑战房沙盒（为 true 时严禁写入任何局外持久化统计） */
  active: boolean;
  /** 开局锁定的配置快照 */
  config: CustomRoomConfig;
  /** 本局开局短码（供暂停/结算页直接展示与复制） */
  shareCode: string;
  /** Boss 连战当前推进下标（0..totalBossStages-1） */
  bossStageIndex: number;
  /** Boss 总场次（0 表示无 Boss 纯波次沙盒） */
  totalBossStages: number;
  /** 纯外观纪念角标记录（独立于常规成就与猫罐头存档） */
  badges: CustomRoomBadgesData;
  /** 本局新获得的纯外观纪念角标（结算页一次性展示） */
  newBadges: CustomRoomBadgeId[];
}

/** 短码编码字母表（去除易混淆字符 I / L / O / U，共 32 个安全字符） */
const CODE_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
/** 新版 MC3 支持最多 6 位有序 Boss（3-bit 槽位，可平滑扩展至 8 种 Boss），并保留 MC2/MC1 旧码只读解码兼容 */
const CODE_PREFIX_V1 = 'MC1';
const CODE_PREFIX_V2 = 'MC2';
const CODE_PREFIX = 'MC3';
const CODE_VERSION_V1 = 1;
const CODE_VERSION_V2 = 2;
const CODE_VERSION = 3;
/** MC1：4+5+3+1+3+3+8+36+8 = 71 bits（15 字符） */
const CODE_V1_TOTAL_CHARS = 15;
/** MC2：4(ver)+5(wave)+3(theme)+1(fullEnergy)+3(affix)+3(bossCount)+15(5×3)+36(12×3)+8(checksum) = 78 bits（16 字符） */
const CODE_V2_TOTAL_CHARS = 16;
/** MC3：4(ver)+5(wave)+3(theme)+1(fullEnergy)+3(affix)+3(bossCount)+18(6×3)+36(12×3)+8(checksum) = 81 bits */
const CODE_TOTAL_CHARS = 18; // 18 × 5 = 90 bits（前 81 位有效，末 9 位补 0）

/** 短码解码结果 */
export type DecodeCustomRoomResult =
  | { ok: true; config: CustomRoomConfig }
  | { ok: false; error: string };

/** 创建默认自定义挑战房配置（W5 午后客厅 · MK-V 单挑 · 满能） */
export function createDefaultCustomRoomConfig(): CustomRoomConfig {
  return {
    startWave: 5,
    theme: 'living',
    bosses: ['boss_robovac'],
    affixes: [],
    upgrades: {},
    fullEnergy: true,
  };
}

/** 克隆配置对象，防止引用串联污染草稿或已锁定快照 */
export function cloneCustomRoomConfig(cfg: CustomRoomConfig): CustomRoomConfig {
  return {
    startWave: cfg.startWave,
    theme: cfg.theme,
    bosses: [...cfg.bosses],
    affixes: [...cfg.affixes],
    upgrades: { ...cfg.upgrades },
    fullEnergy: Boolean(cfg.fullEnergy),
  };
}

/** 创建空的外观纪念角标记录 */
export function createEmptyCustomRoomBadges(): CustomRoomBadgesData {
  return {
    sandbox_visitor: false,
    sandbox_clear: false,
    sandbox_four_kings: false,
    sandbox_affix_master: false,
  };
}

/** 规范化外部读取的外观纪念角标映射 */
export function normalizeCustomRoomBadges(raw: unknown): CustomRoomBadgesData {
  const out = createEmptyCustomRoomBadges();
  if (!raw || typeof raw !== 'object') return out;
  const obj = raw as Record<string, unknown>;
  for (const id of CUSTOM_ROOM_BADGE_ORDER) {
    out[id] = Boolean(obj[id]);
  }
  return out;
}

/** 统计已解锁的外观纪念角标数量 */
export function countUnlockedCustomRoomBadges(badges: CustomRoomBadgesData): number {
  return CUSTOM_ROOM_BADGE_ORDER.reduce((sum, id) => sum + (badges[id] ? 1 : 0), 0);
}

/** 获取当前已解锁最高优先级的纪念角标（供标题按钮贴附角标） */
export function getHighestCustomRoomBadge(badges: CustomRoomBadgesData): CustomRoomBadgeId | null {
  let best: CustomRoomBadgeId | null = null;
  let bestPriority = -1;
  for (const id of CUSTOM_ROOM_BADGE_ORDER) {
    if (!badges[id]) continue;
    const prio = CUSTOM_ROOM_BADGE_DEFS[id].priority;
    if (prio > bestPriority) {
      bestPriority = prio;
      best = id;
    }
  }
  return best;
}

/** 生成外观纪念角标签名（供主循环按需持久化至独立键） */
export function getCustomRoomBadgesSignature(badges: CustomRoomBadgesData): string {
  return CUSTOM_ROOM_BADGE_ORDER.map((id) => (badges[id] ? '1' : '0')).join('');
}

/** 评估并幂等解锁本场自定义挑战房对应的纯外观纪念角标（0 罐头、不影响常规成就） */
export function evaluateCustomRoomBadges(
  current: CustomRoomBadgesData,
  run: {
    victory: boolean;
    bossCount: number;
    affixCount: number;
  },
): { updated: CustomRoomBadgesData; newlyUnlocked: CustomRoomBadgeId[] } {
  const updated: CustomRoomBadgesData = {
    sandbox_visitor: Boolean(current.sandbox_visitor),
    sandbox_clear: Boolean(current.sandbox_clear),
    sandbox_four_kings: Boolean(current.sandbox_four_kings),
    sandbox_affix_master: Boolean(current.sandbox_affix_master),
  };
  const checks: Record<CustomRoomBadgeId, boolean> = {
    sandbox_visitor: true,
    sandbox_clear: run.victory && run.bossCount >= 1,
    sandbox_four_kings: run.victory && run.bossCount >= CUSTOM_ROOM_BOSS_ORDER.length,
    sandbox_affix_master: run.victory && run.bossCount >= 1 && run.affixCount >= 3,
  };
  const newlyUnlocked: CustomRoomBadgeId[] = [];
  for (const id of CUSTOM_ROOM_BADGE_ORDER) {
    if (!updated[id] && checks[id]) {
      updated[id] = true;
      newlyUnlocked.push(id);
    }
  }
  return { updated, newlyUnlocked };
}

/** 清洗好友短码备注名（去除控制字符与首尾空白，截断至上限） */
export function sanitizeBookmarkName(raw: string, fallback = '好友挑战房'): string {
  const cleaned = (typeof raw === 'string' ? raw : '')
    .replace(/[\r\n\t\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const base = cleaned || fallback;
  return Array.from(base).slice(0, MAX_BOOKMARK_NAME_LENGTH).join('');
}

/** 为指定房间配置生成默认备注名 */
export function buildDefaultBookmarkName(cfg: CustomRoomConfig): string {
  const themeName = ARENA_THEMES[cfg.theme]?.shortName ?? '客厅';
  const bossTag = cfg.bosses.length > 0 ? `${cfg.bosses.length}王` : '混战';
  return sanitizeBookmarkName(`${themeName}W${cfg.startWave}·${bossTag}`, '自定义房');
}

/** 规范化并校验本地好友短码收藏夹列表（去重同短码、过滤损坏条目、限最多 6 条） */
export function normalizeCustomRoomBookmarks(raw: unknown): CustomRoomBookmark[] {
  if (!Array.isArray(raw)) return [];
  const out: CustomRoomBookmark[] = [];
  const seenCodes = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<CustomRoomBookmark>;
    let cfg: CustomRoomConfig | null = null;
    if (typeof obj.code === 'string') {
      const decoded = decodeCustomRoomCode(obj.code);
      if (decoded.ok) {
        cfg = decoded.config;
      }
    }
    if (!cfg && obj.config && typeof obj.config === 'object') {
      cfg = normalizeCustomRoomConfig(obj.config);
    }
    if (!cfg) continue;
    const code = encodeCustomRoomCode(cfg);
    if (seenCodes.has(code)) continue;
    seenCodes.add(code);
    const savedAt =
      typeof obj.savedAt === 'number' && Number.isFinite(obj.savedAt) && obj.savedAt > 0
        ? Math.floor(obj.savedAt)
        : 0;
    const id =
      typeof obj.id === 'string' && obj.id.trim().length > 0
        ? obj.id.trim().slice(0, 48)
        : `bm_${code.replace(/[^0-9A-Z]/g, '')}`;
    const name = sanitizeBookmarkName(obj.name ?? '', buildDefaultBookmarkName(cfg));
    out.push({ id, name, code, config: cfg, savedAt });
    if (out.length >= MAX_CUSTOM_ROOM_BOOKMARKS) break;
  }
  return out;
}

/** 收藏当前房间配置至好友短码收藏夹（相同短码原位改名并置顶，满 6 条时拒绝并提示） */
export function saveCustomRoomBookmark(
  list: readonly CustomRoomBookmark[],
  rawName: string,
  rawConfig: CustomRoomConfig,
  now = Date.now(),
  customId?: string,
): SaveBookmarkResult {
  const cfg = normalizeCustomRoomConfig(rawConfig);
  const code = encodeCustomRoomCode(cfg);
  const name = sanitizeBookmarkName(rawName, buildDefaultBookmarkName(cfg));
  const current = normalizeCustomRoomBookmarks(list);
  const existingIdx = current.findIndex((b) => b.code === code);
  if (existingIdx >= 0) {
    const updatedItem: CustomRoomBookmark = {
      ...current[existingIdx],
      name,
      config: cfg,
      savedAt: Math.max(0, Math.floor(now)),
    };
    const nextList = [
      updatedItem,
      ...current.filter((_, idx) => idx !== existingIdx),
    ];
    return { ok: true, status: 'updated', bookmark: updatedItem, list: nextList };
  }
  if (current.length >= MAX_CUSTOM_ROOM_BOOKMARKS) {
    return {
      ok: false,
      list: current,
      error: `收藏夹已满（最多 ${MAX_CUSTOM_ROOM_BOOKMARKS} 条），请先移除旧短码`,
    };
  }
  const id =
    customId && customId.trim().length > 0
      ? customId.trim().slice(0, 48)
      : `bm_${Math.max(0, Math.floor(now)).toString(36)}_${current.length + 1}`;
  const created: CustomRoomBookmark = {
    id,
    name,
    code,
    config: cfg,
    savedAt: Math.max(0, Math.floor(now)),
  };
  return {
    ok: true,
    status: 'added',
    bookmark: created,
    list: [created, ...current],
  };
}

/** 原位重命名指定收藏夹条目 */
export function renameCustomRoomBookmark(
  list: readonly CustomRoomBookmark[],
  bookmarkId: string,
  rawName: string,
): CustomRoomBookmark[] {
  return normalizeCustomRoomBookmarks(list).map((item) =>
    item.id === bookmarkId
      ? {
          ...item,
          name: sanitizeBookmarkName(rawName, item.name),
        }
      : item,
  );
}

/** 从好友短码收藏夹中移除指定条目 */
export function removeCustomRoomBookmark(
  list: readonly CustomRoomBookmark[],
  bookmarkId: string,
): CustomRoomBookmark[] {
  return normalizeCustomRoomBookmarks(list).filter((item) => item.id !== bookmarkId);
}

/** 生成收藏卡片上的紧凑单行元信息 */
export function formatBookmarkMeta(bm: CustomRoomBookmark): string {
  const themeShort = ARENA_THEMES[bm.config.theme]?.shortName ?? '客厅';
  const bossText = bm.config.bosses.length > 0 ? `${bm.config.bosses.length}王` : '纯波次';
  const affixText = bm.config.affixes.length > 0 ? ` · ${bm.config.affixes.length}咒` : '';
  return `${themeShort} · W${bm.config.startWave} · ${bossText}${affixText}`;
}

/** 创建未激活的自定义挑战房运行态（可保留已解锁的纯外观纪念角标） */
export function createEmptyCustomRoomState(
  preserveBadges?: CustomRoomBadgesData,
): CustomRoomState {
  const cfg = createDefaultCustomRoomConfig();
  return {
    active: false,
    config: cfg,
    shareCode: encodeCustomRoomCode(cfg),
    bossStageIndex: 0,
    totalBossStages: 0,
    badges: preserveBadges ? normalizeCustomRoomBadges(preserveBadges) : createEmptyCustomRoomBadges(),
    newBadges: [],
  };
}

/** 规范化并清洗外部或草稿配置（边界夹紧、去重保序、清理非法项） */
export function normalizeCustomRoomConfig(raw?: Partial<CustomRoomConfig> | null): CustomRoomConfig {
  const base = createDefaultCustomRoomConfig();
  if (!raw || typeof raw !== 'object') return base;

  const startWave =
    typeof raw.startWave === 'number' && Number.isFinite(raw.startWave)
      ? Math.max(CUSTOM_ROOM_MIN_WAVE, Math.min(CUSTOM_ROOM_MAX_WAVE, Math.floor(raw.startWave)))
      : base.startWave;

  const theme: ArenaThemeId = ARENA_THEME_ORDER.includes(raw.theme as ArenaThemeId)
    ? (raw.theme as ArenaThemeId)
    : base.theme;

  // Boss 组合按传入顺序保留且去重（最多 4 位）
  const bosses: BossKind[] = [];
  if (Array.isArray(raw.bosses)) {
    const seen = new Set<BossKind>();
    for (const item of raw.bosses) {
      if (
        typeof item === 'string' &&
        CUSTOM_ROOM_BOSS_ORDER.includes(item as BossKind) &&
        !seen.has(item as BossKind)
      ) {
        seen.add(item as BossKind);
        bosses.push(item as BossKind);
        if (bosses.length >= CUSTOM_ROOM_BOSS_ORDER.length) break;
      }
    }
  } else {
    bosses.push(...base.bosses);
  }

  const affixes = normalizeBossAffixes(raw.affixes);

  const upgrades: Partial<Record<UpgradeId, number>> = {};
  if (raw.upgrades && typeof raw.upgrades === 'object') {
    for (const def of UPGRADE_LIST) {
      const val = (raw.upgrades as Record<string, unknown>)[def.id];
      if (typeof val === 'number' && Number.isFinite(val)) {
        const clamped = Math.max(0, Math.min(def.maxStacks, Math.floor(val)));
        if (clamped > 0) {
          upgrades[def.id] = clamped;
        }
      }
    }
  }

  const fullEnergy = typeof raw.fullEnergy === 'boolean' ? raw.fullEnergy : true;

  return {
    startWave,
    theme,
    bosses,
    affixes,
    upgrades,
    fullEnergy,
  };
}

/** 切换 Boss 组合中的指定 Boss（勾选追加到末尾保持顺序，取消则移除） */
export function toggleCustomRoomBoss(
  cfg: CustomRoomConfig,
  bossKind: BossKind,
): CustomRoomConfig {
  const next = cloneCustomRoomConfig(cfg);
  const idx = next.bosses.indexOf(bossKind);
  if (idx >= 0) {
    next.bosses.splice(idx, 1);
  } else if (CUSTOM_ROOM_BOSS_ORDER.includes(bossKind)) {
    next.bosses.push(bossKind);
  }
  return normalizeCustomRoomConfig(next);
}

/** 切换自定义挑战房词缀（不修改普通模式 selectedAffixes） */
export function toggleCustomRoomAffix(
  cfg: CustomRoomConfig,
  affixId: BossAffixId,
): CustomRoomConfig {
  const next = cloneCustomRoomConfig(cfg);
  next.affixes = toggleBossAffix(next.affixes, affixId);
  return normalizeCustomRoomConfig(next);
}

/** 调整指定开局强化词条叠层（默认 +1，满级后再加自动归零循环） */
export function cycleCustomRoomUpgrade(
  cfg: CustomRoomConfig,
  upgradeId: UpgradeId,
  delta: 1 | -1 = 1,
): CustomRoomConfig {
  const def = UPGRADE_DEFS[upgradeId];
  const next = cloneCustomRoomConfig(cfg);
  const cur = next.upgrades[upgradeId] ?? 0;
  let updated = cur + delta;
  if (updated > def.maxStacks) updated = 0;
  if (updated < 0) updated = def.maxStacks;
  if (updated === 0) {
    delete next.upgrades[upgradeId];
  } else {
    next.upgrades[upgradeId] = updated;
  }
  return normalizeCustomRoomConfig(next);
}

/** 统计已选强化词条总层数 */
export function countCustomRoomUpgradeStacks(cfg: CustomRoomConfig): number {
  let total = 0;
  for (const def of UPGRADE_LIST) {
    total += cfg.upgrades[def.id] ?? 0;
  }
  return total;
}

/** 生成简洁可读的房间配置摘要 */
export function formatCustomRoomSummary(cfg: CustomRoomConfig): string {
  const bossText = cfg.bosses.length > 0 ? `${cfg.bosses.length}场Boss` : '纯波次混战';
  const affixText = cfg.affixes.length > 0 ? `${cfg.affixes.length}词缀` : '无词缀';
  const upgStacks = countCustomRoomUpgradeStacks(cfg);
  return `W${cfg.startWave} · ${bossText} · ${affixText} · ${upgStacks}层词条`;
}

/** 生成指定 Boss 场次的自定义沙盒敌人队列（随波次适度配置护卫随从） */
export function buildCustomBossQueue(wave: number, bossKind: BossKind): EnemyKind[] {
  if (wave >= 20) {
    return ['yarn', bossKind, 'elite_mouse', 'elite_yarn'];
  }
  if (wave >= 12) {
    return ['mouse', bossKind, 'yarn', 'elite_mouse'];
  }
  if (wave >= 6) {
    return ['mouse', bossKind, 'yarn', 'mouse'];
  }
  return ['mouse', bossKind, 'yarn'];
}

/** 3 套精选开局沙盒预设 */
export const CUSTOM_ROOM_PRESETS: readonly CustomRoomPreset[] = [
  {
    id: 'balanced',
    name: '均衡试炼',
    desc: 'W5 午后客厅单挑 MK-V，适合测招与练手感',
    config: createDefaultCustomRoomConfig(),
  },
  {
    id: 'four_kings',
    name: '六王极难',
    desc: 'W30 晴雪温泉连续迎战六大 Boss，三词缀全开并附冰火+静电羁绊',
    config: normalizeCustomRoomConfig({
      startWave: 30,
      theme: 'onsen',
      bosses: [
        'boss_robovac',
        'boss_vacuum_golem',
        'boss_mecha_hound',
        'boss_nighthawk_drone',
        'boss_espresso_titan',
        'boss_onsen_tanuki',
      ],
      affixes: ['frenzy', 'bullet_storm', 'double_elite'],
      upgrades: {
        sharp_claws: 2,
        crit_pounce: 2,
        static_fluff: 1,
        zoomies_dash: 1,
        frost_paw: 1,
        ember_spark: 1,
      },
      fullEnergy: true,
    }),
  },
  {
    id: 'swarm_party',
    name: '清波割草',
    desc: 'W10 暖阳温室无 Boss 纯精英混战，高火力爽快清场',
    config: normalizeCustomRoomConfig({
      startWave: 10,
      theme: 'greenhouse',
      bosses: [],
      affixes: ['double_elite'],
      upgrades: {
        sharp_claws: 4,
        crit_pounce: 3,
        catnip_frenzy: 3,
        ember_spark: 3,
        frost_paw: 2,
        chubby_heart: 2,
      },
      fullEnergy: true,
    }),
  },
] as const;

/** 计算 63 位有效载荷的 8 位校验码（确定性多项式混合） */
function computePayloadChecksum(bits: readonly number[]): number {
  let hash = 0x5a;
  for (let i = 0; i < bits.length; i++) {
    hash = ((hash * 31) + bits[i] + (i & 7)) & 0xff;
  }
  return hash;
}

/** 将无符号整数按高位到低位写入比特流 */
function pushBits(bits: number[], value: number, width: number): void {
  for (let i = width - 1; i >= 0; i--) {
    bits.push((value >>> i) & 1);
  }
}

/** 从比特流指定偏移按高位到低位读取无符号整数 */
function readBits(bits: readonly number[], offset: number, width: number): number {
  let out = 0;
  for (let i = 0; i < width; i++) {
    out = (out << 1) | (bits[offset + i] & 1);
  }
  return out;
}

/**
 * 将自定义挑战房配置编码为可校验的紧凑短码
 * 格式：`MC3-XXXXXX-XXXXXX-XXXXXX`（纯大写安全 Base32，支持 0–6 位有序 Boss 序列）
 */
export function encodeCustomRoomCode(rawConfig: CustomRoomConfig): string {
  const cfg = normalizeCustomRoomConfig(rawConfig);
  const bits: number[] = [];

  // 4 位协议版本号
  pushBits(bits, CODE_VERSION, 4);
  // 5 位起始波次（1..30 -> 0..29）
  pushBits(bits, cfg.startWave - 1, 5);
  // 3 位场景主题下标（0..5）
  const themeIdx = Math.max(0, ARENA_THEME_ORDER.indexOf(cfg.theme));
  pushBits(bits, themeIdx, 3);
  // 1 位满能量开关
  pushBits(bits, cfg.fullEnergy ? 1 : 0, 1);
  // 3 位进阶词缀掩码
  const affixMask =
    (cfg.affixes.includes('frenzy') ? 1 : 0) |
    (cfg.affixes.includes('bullet_storm') ? 2 : 0) |
    (cfg.affixes.includes('double_elite') ? 4 : 0);
  pushBits(bits, affixMask, 3);
  // 3 位 Boss 数量 + 6 个 3 位有序 Boss 槽位
  pushBits(bits, cfg.bosses.length, 3);
  for (let i = 0; i < 6; i++) {
    const boss = cfg.bosses[i];
    const bIdx = boss ? Math.max(0, CUSTOM_ROOM_BOSS_ORDER.indexOf(boss)) : 0;
    pushBits(bits, bIdx, 3);
  }
  // 12 张强化词条 × 3 位叠层（0..4）
  for (const def of UPGRADE_LIST) {
    const stacks = Math.max(0, Math.min(def.maxStacks, cfg.upgrades[def.id] ?? 0));
    pushBits(bits, stacks, 3);
  }
  // 8 位校验码（覆盖前 73 位）
  const checksum = computePayloadChecksum(bits);
  pushBits(bits, checksum, 8);
  // 末尾补零凑满 90 位（18 个 Base32 字符）
  while (bits.length < CODE_TOTAL_CHARS * 5) {
    bits.push(0);
  }

  let body = '';
  for (let i = 0; i < CODE_TOTAL_CHARS; i++) {
    body += CODE_ALPHABET[readBits(bits, i * 5, 5)];
  }
  return `${CODE_PREFIX}-${body.slice(0, 6)}-${body.slice(6, 12)}-${body.slice(12, 18)}`;
}

/**
 * 解析并校验自定义挑战房短码（同时兼容新版 `MC3-...` 与历史 `MC2-...` / `MC1-...` 短码）
 * - 自动忽略首尾空白、大小写与横杠位置；
 * - 校验前缀、长度、字符集、版本号与 8 位校验码，防止误输入导致异常配置。
 */
export function decodeCustomRoomCode(raw: string): DecodeCustomRoomResult {
  if (typeof raw !== 'string') {
    return { ok: false, error: '请输入有效的房间短码' };
  }
  const cleaned = raw.trim().toUpperCase().replace(/[\s-]+/g, '');
  const isV3 = cleaned.startsWith(CODE_PREFIX);
  const isV2 = cleaned.startsWith(CODE_PREFIX_V2);
  const isV1 = cleaned.startsWith(CODE_PREFIX_V1);
  if (!isV3 && !isV2 && !isV1) {
    return { ok: false, error: `短码须以 ${CODE_PREFIX}-、${CODE_PREFIX_V2}- 或 ${CODE_PREFIX_V1}- 开头` };
  }
  const expectedPrefix = isV3 ? CODE_PREFIX : isV2 ? CODE_PREFIX_V2 : CODE_PREFIX_V1;
  const expectedChars = isV3 ? CODE_TOTAL_CHARS : isV2 ? CODE_V2_TOTAL_CHARS : CODE_V1_TOTAL_CHARS;
  const body = cleaned.slice(expectedPrefix.length);
  if (body.length !== expectedChars) {
    return { ok: false, error: `短码长度应为 ${expectedChars} 位字符（不含前缀与横杠）` };
  }

  const bits: number[] = [];
  for (let i = 0; i < body.length; i++) {
    const idx = CODE_ALPHABET.indexOf(body[i]);
    if (idx < 0) {
      return { ok: false, error: `包含非法字符「${body[i]}」` };
    }
    pushBits(bits, idx, 5);
  }

  const version = readBits(bits, 0, 4);
  const targetVer = isV3 ? CODE_VERSION : isV2 ? CODE_VERSION_V2 : CODE_VERSION_V1;
  if (version !== targetVer) {
    return { ok: false, error: `不支持的短码版本（v${version}）` };
  }

  const payloadLen = isV3 ? 73 : isV2 ? 70 : 63;
  const payload = bits.slice(0, payloadLen);
  const expectedChecksum = computePayloadChecksum(payload);
  const actualChecksum = readBits(bits, payloadLen, 8);
  if (expectedChecksum !== actualChecksum) {
    return { ok: false, error: '短码校验失败，请检查是否漏复制或输错字符' };
  }
  // 校验末尾补零位未被篡改，确保短码任意字符变更均会被拦截
  const trailingBits = bits.slice(payloadLen + 8);
  if (trailingBits.some((bit) => bit !== 0)) {
    return { ok: false, error: '短码尾位校验失败，请检查是否输错字符' };
  }

  let cursor = 4;
  const startWaveRaw = readBits(bits, cursor, 5) + 1;
  cursor += 5;
  const themeIdx = readBits(bits, cursor, 3);
  cursor += 3;
  const fullEnergy = readBits(bits, cursor, 1) === 1;
  cursor += 1;
  const affixMask = readBits(bits, cursor, 3);
  cursor += 3;
  const bossCount = readBits(bits, cursor, 3);
  cursor += 3;

  const bossSlotCount = isV3 ? 6 : isV2 ? 5 : 4;
  const bossSlotWidth = isV3 || isV2 ? 3 : 2;
  const bosses: BossKind[] = [];
  const maxBossSlots = Math.min(bossSlotCount, bossCount);
  for (let i = 0; i < bossSlotCount; i++) {
    const bIdx = readBits(bits, cursor, bossSlotWidth);
    cursor += bossSlotWidth;
    if (i < maxBossSlots && bIdx < CUSTOM_ROOM_BOSS_ORDER.length) {
      const kind = CUSTOM_ROOM_BOSS_ORDER[bIdx];
      if (!bosses.includes(kind)) {
        bosses.push(kind);
      }
    }
  }

  const upgrades: Partial<Record<UpgradeId, number>> = {};
  for (const def of UPGRADE_LIST) {
    const stacks = readBits(bits, cursor, 3);
    cursor += 3;
    if (stacks > 0) {
      upgrades[def.id] = Math.min(def.maxStacks, stacks);
    }
  }

  const affixes: BossAffixId[] = [];
  if (affixMask & 1) affixes.push('frenzy');
  if (affixMask & 2) affixes.push('bullet_storm');
  if (affixMask & 4) affixes.push('double_elite');

  const theme: ArenaThemeId =
    themeIdx >= 0 && themeIdx < ARENA_THEME_ORDER.length
      ? ARENA_THEME_ORDER[themeIdx]
      : 'living';

  return {
    ok: true,
    config: normalizeCustomRoomConfig({
      startWave: startWaveRaw,
      theme,
      bosses,
      affixes,
      upgrades,
      fullEnergy,
    }),
  };
}

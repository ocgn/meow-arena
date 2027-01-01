/**
 * 《喵星竞技场（Meow Arena）》双猫凯旋像素拍立得合照快照与纯函数模块
 *
 * 严格零 DOM / Canvas 依赖，供拍立得 PNG 渲染器、UI 覆盖层与 Vitest 测试共用。
 * 同时支持两种拍摄模式：
 * - battle：基于单局结算/历史战报快照生成凯旋或歇业拍立得；
 * - portrait：基于当前衣橱穿搭、小窝装扮与胜场称号随时拍摄日常合照。
 */

import {
  ACCESSORY_DEFS,
  ACCESSORY_SLOT_ORDER,
  CHUYI_SKIN_ORDER,
  computeTotalWins,
  HARU_SKIN_ORDER,
  NEST_DECOR_ORDER,
  normalizeEquippedAccessories,
  TITLE_ORDER,
} from './meta';
import { ARENA_THEME_ORDER } from './arena';
import { GAME_MODE_DEFS } from './modes';
import { normalizeDisplayedToybox, type ToyboxItemId } from './toybox';
import type {
  ArenaThemeId,
  BattleHistoryEntry,
  ChuyiSkinId,
  EquippedAccessories,
  GameMode,
  GameState,
  HaruSkinId,
  NestDecorId,
  TitleId,
} from './types';

/** 拍立得合照固定像素画布尺寸（内部照片窗 640×480 为 320×240 的精确 2× 整数放大） */
export const POLAROID_WIDTH = 800;
export const POLAROID_HEIGHT = 960;

/** 拍立得拍摄来源 */
export type PolaroidSourceKind = 'battle' | 'portrait';

/** 拍立得双猫姿态（凯旋与日常合照均默认展示超萌踩奶撒娇pose，歇业可选待机） */
export type PolaroidPose = 'victory' | 'idle';

/** 完整可序列化的拍立得快照（同步皮肤、三槽配饰、小窝装扮与胜场称号） */
export interface PolaroidSnapshot {
  kind: PolaroidSourceKind;
  pose: PolaroidPose;
  victory: boolean;
  arenaTheme: ArenaThemeId;
  nestDecor: NestDecorId;
  equippedTitle: TitleId;
  haruSkin: HaruSkinId;
  chuyiSkin: ChuyiSkinId;
  haruAccessories: EquippedAccessories;
  chuyiAccessories: EquippedAccessories;
  displayedToybox: ToyboxItemId[];
  /** 拍摄时间戳（毫秒，<=0 时回退显示无日期纯文案） */
  capturedAt: number;
  /** 累计胜场（portrait 模式下显示于铭牌角标） */
  totalWins: number;
  /** 可选战报摘要字段（battle 模式下填充） */
  mode?: GameMode;
  modeName?: string;
  wave?: number;
  maxWaves?: number;
  score?: number;
  rank?: 'S+' | 'S' | 'A' | 'B' | 'C';
  rankColor?: string;
  formattedDuration?: string;
  dailySeedCode?: string;
  cansEarned?: number;
}

/** 格式化胶片机右上/左下橙红日期戳（如 `'27 01 02`） */
export function formatFilmDateStamp(timestampMs: number): string {
  if (!Number.isFinite(timestampMs) || timestampMs <= 0) return 'MEOW CAM';
  const d = new Date(timestampMs);
  const yy = String(d.getFullYear()).slice(-2);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `'${yy} ${mm} ${dd}`;
}

/** 格式化拍立得底部相纸完整日期（YYYY/MM/DD） */
export function formatPolaroidDate(timestampMs: number): string {
  if (!Number.isFinite(timestampMs) || timestampMs <= 0) return '';
  const d = new Date(timestampMs);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}/${mm}/${dd}`;
}

/** 汇总单只猫咪当前佩戴的三槽配饰名称（空则返回「素颜萌猫」） */
export function formatAccessorySummary(accessories?: EquippedAccessories | null): string {
  if (!accessories) return '素颜萌猫';
  const names: string[] = [];
  for (const slot of ACCESSORY_SLOT_ORDER) {
    const id = accessories[slot];
    if (id && ACCESSORY_DEFS[id]) {
      names.push(ACCESSORY_DEFS[id].name);
    }
  }
  return names.length > 0 ? names.join('/') : '素颜萌猫';
}

/** 生成拍立得相片右上角双线印章文案与颜色 */
export function getPolaroidStamp(snapshot: PolaroidSnapshot): {
  top: string;
  bottom: string;
  color: string;
} {
  if (snapshot.kind === 'portrait') {
    return {
      top: 'STUDIO',
      bottom: 'PHOTO',
      color: '#FFE082',
    };
  }
  if (snapshot.victory) {
    return {
      top: 'VICTORY',
      bottom: snapshot.rank ?? 'WIN',
      color: snapshot.rankColor ?? '#FFE066',
    };
  }
  return {
    top: 'MEMO',
    bottom: snapshot.rank ?? 'RUN',
    color: snapshot.rankColor ?? '#9DC4EB',
  };
}

/** 从单局战报历史条目构建拍立得快照（兼容旧档缺失 nestDecor/配饰/称号字段） */
export function buildPolaroidFromHistory(
  entry: BattleHistoryEntry,
  fallback: {
    nestDecor: NestDecorId;
    equippedTitle: TitleId;
    totalWins?: number;
    displayedToybox?: readonly ToyboxItemId[];
  },
  nowMs = 0,
): PolaroidSnapshot {
  const arenaTheme: ArenaThemeId = ARENA_THEME_ORDER.includes(entry.arenaTheme)
    ? entry.arenaTheme
    : 'living';
  const nestDecor: NestDecorId =
    entry.nestDecor && NEST_DECOR_ORDER.includes(entry.nestDecor)
      ? entry.nestDecor
      : NEST_DECOR_ORDER.includes(fallback.nestDecor)
        ? fallback.nestDecor
        : 'default';
  const equippedTitle: TitleId =
    entry.equippedTitle && TITLE_ORDER.includes(entry.equippedTitle)
      ? entry.equippedTitle
      : TITLE_ORDER.includes(fallback.equippedTitle)
        ? fallback.equippedTitle
        : 'newcomer';
  const haruSkin: HaruSkinId = HARU_SKIN_ORDER.includes(entry.haruSkin) ? entry.haruSkin : 'classic';
  const chuyiSkin: ChuyiSkinId = CHUYI_SKIN_ORDER.includes(entry.chuyiSkin)
    ? entry.chuyiSkin
    : 'classic';

  return {
    kind: 'battle',
    pose: entry.victory ? 'victory' : 'idle',
    victory: Boolean(entry.victory),
    arenaTheme,
    nestDecor,
    equippedTitle,
    haruSkin,
    chuyiSkin,
    haruAccessories: normalizeEquippedAccessories(entry.haruAccessories),
    chuyiAccessories: normalizeEquippedAccessories(entry.chuyiAccessories),
    displayedToybox: Array.isArray(entry.displayedToybox)
      ? entry.displayedToybox.slice(0, 3)
      : normalizeDisplayedToybox(fallback.displayedToybox, fallback.displayedToybox ?? []),
    capturedAt: entry.endedAt > 0 ? entry.endedAt : nowMs,
    totalWins: Math.max(0, Math.floor(fallback.totalWins ?? 0)),
    mode: entry.mode,
    modeName: entry.modeName || GAME_MODE_DEFS[entry.mode].name,
    wave: entry.wave,
    maxWaves: entry.maxWaves,
    score: Math.max(0, Math.round(entry.score)),
    rank: entry.rank,
    rankColor: entry.rankColor,
    formattedDuration: entry.formattedDuration,
    ...(entry.dailySeedCode ? { dailySeedCode: entry.dailySeedCode } : {}),
    cansEarned: Math.max(0, Math.floor(entry.cansEarned)),
  };
}

/** 从当前游戏全局状态构建衣橱实时拍立得合照快照 */
export function buildPolaroidFromState(state: GameState, nowMs = 0): PolaroidSnapshot {
  const totalWins = computeTotalWins({
    sprint10Clears: state.modeRecords.sprint10Clears,
    bossRushClears: state.modeRecords.bossRushClears,
    dailyClears: state.dailyRecord.totalDailyClears,
  });
  const theme: ArenaThemeId =
    state.phase === 'title' ? state.selectedStartTheme : state.arenaTheme;

  return {
    kind: 'portrait',
    pose: 'victory',
    victory: false,
    arenaTheme: ARENA_THEME_ORDER.includes(theme) ? theme : 'living',
    nestDecor: NEST_DECOR_ORDER.includes(state.meta.equippedNest)
      ? state.meta.equippedNest
      : 'default',
    equippedTitle: TITLE_ORDER.includes(state.meta.equippedTitle)
      ? state.meta.equippedTitle
      : 'newcomer',
    haruSkin: HARU_SKIN_ORDER.includes(state.meta.equippedHaruSkin)
      ? state.meta.equippedHaruSkin
      : 'classic',
    chuyiSkin: CHUYI_SKIN_ORDER.includes(state.meta.equippedChuyiSkin)
      ? state.meta.equippedChuyiSkin
      : 'classic',
    haruAccessories: normalizeEquippedAccessories(state.meta.equippedHaruAccessories),
    chuyiAccessories: normalizeEquippedAccessories(state.meta.equippedChuyiAccessories),
    displayedToybox: normalizeDisplayedToybox(state.meta.displayedToybox, state.meta.unlockedToybox),
    capturedAt: nowMs,
    totalWins,
  };
}

/** 生成拍立得合照 PNG 的安全下载文件名 */
export function formatPolaroidFilename(snapshot: PolaroidSnapshot): string {
  const datePart =
    Number.isFinite(snapshot.capturedAt) && snapshot.capturedAt > 0
      ? formatPolaroidDate(snapshot.capturedAt).replace(/\//g, '')
      : '';
  const suffix = datePart ? `-${datePart}` : '';
  if (snapshot.kind === 'portrait') {
    return `meow-arena-polaroid-${snapshot.arenaTheme}-${snapshot.equippedTitle}${suffix}.png`;
  }
  const outcome = snapshot.victory ? 'victory' : 'memo';
  const score = Math.max(0, Math.round(snapshot.score ?? 0));
  return `meow-arena-polaroid-${snapshot.mode ?? 'run'}-${outcome}-${score}${suffix}.png`;
}

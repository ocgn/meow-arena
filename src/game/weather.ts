/**
 * 《喵星竞技场（Meow Arena）》无尽守护「六主题全巡礼」动态天气纯逻辑模块
 *
 * 严格保持零 DOM / Canvas 依赖，供模拟层、渲染层与 Vitest 单元测试共用。
 * 仅在常规「无尽守护（endless）」模式激活（每日/速通/连战/道场/自定义房/微挑战保持静默）：
 * - 5 种高辨识度像素天气：晴朗 / 暖风 / 细雨 / 轻雪 / 金辉（均为温和正向街机微增益，绝不惩罚玩家）；
 * - 记录单局无尽守护已造访主题，集齐全部 6 套场景触发一次性「六主题全巡礼」盛大彩蛋大奖！
 */

import { ARENA_THEME_ORDER } from './arena';
import type { ArenaThemeId } from './types';

/** 动态天气标识（5 种） */
export type WeatherId = 'clear' | 'breeze' | 'drizzle' | 'snow_flurry' | 'golden_hour';

/** 全部动态天气固定顺序 */
export const WEATHER_ORDER: readonly WeatherId[] = [
  'clear',
  'breeze',
  'drizzle',
  'snow_flurry',
  'golden_hour',
] as const;

/** 单个天气的静态定义与温和正向微增益参数 */
export interface WeatherDef {
  id: WeatherId;
  name: string;
  shortName: string;
  buffTag: string;
  accentColor: string;
  borderColor: string;
  /** 极低透明度氛围叠色（绝不削弱角色与高对比预警可读性） */
  overlayTint: string;
  speedMult: number;
  energyGainMult: number;
  dodgeCdMult: number;
  scoreMult: number;
  synergyGainMult: number;
}

export const WEATHER_DEFS: Record<WeatherId, WeatherDef> = {
  clear: {
    id: 'clear',
    name: '晴朗微光',
    shortName: '晴朗',
    buffTag: '均衡手感',
    accentColor: '#FFE58F',
    borderColor: '#FFF3C4',
    overlayTint: '',
    speedMult: 1,
    energyGainMult: 1,
    dodgeCdMult: 1,
    scoreMult: 1,
    synergyGainMult: 1,
  },
  breeze: {
    id: 'breeze',
    name: '暖风拂叶',
    shortName: '暖风',
    buffTag: '移速+5%',
    accentColor: '#98F0B4',
    borderColor: '#D8FFE4',
    overlayTint: 'rgba(130, 224, 170, 0.03)',
    speedMult: 1.05,
    energyGainMult: 1,
    dodgeCdMult: 1,
    scoreMult: 1,
    synergyGainMult: 1,
  },
  drizzle: {
    id: 'drizzle',
    name: '斜织细雨',
    shortName: '细雨',
    buffTag: '回能+12%',
    accentColor: '#8ED8FF',
    borderColor: '#D2F2FF',
    overlayTint: 'rgba(72, 130, 190, 0.06)',
    speedMult: 1,
    energyGainMult: 1.12,
    dodgeCdMult: 1,
    scoreMult: 1,
    synergyGainMult: 1,
  },
  snow_flurry: {
    id: 'snow_flurry',
    name: '轻雪纷飞',
    shortName: '轻雪',
    buffTag: '闪避-6%',
    accentColor: '#D8F2FF',
    borderColor: '#F4FBFF',
    overlayTint: 'rgba(182, 220, 248, 0.05)',
    speedMult: 1,
    energyGainMult: 1,
    dodgeCdMult: 0.94,
    scoreMult: 1,
    synergyGainMult: 1,
  },
  golden_hour: {
    id: 'golden_hour',
    name: '金辉暮霞',
    shortName: '金辉',
    buffTag: '分+12%·协+10%',
    accentColor: '#FFB85C',
    borderColor: '#FFE4B5',
    overlayTint: 'rgba(242, 168, 72, 0.05)',
    speedMult: 1,
    energyGainMult: 1,
    dodgeCdMult: 1,
    scoreMult: 1.12,
    synergyGainMult: 1.1,
  },
};

/** 每个场景主题契合意境的动态天气池 */
export const THEME_WEATHER_POOLS: Record<ArenaThemeId, readonly WeatherId[]> = {
  living: ['clear', 'breeze', 'golden_hour'],
  balcony: ['golden_hour', 'breeze', 'drizzle', 'clear'],
  study: ['clear', 'drizzle', 'snow_flurry'],
  greenhouse: ['breeze', 'drizzle', 'clear', 'golden_hour'],
  cafe: ['drizzle', 'snow_flurry', 'clear'],
  onsen: ['snow_flurry', 'golden_hour', 'clear'],
};

/** 各场景首次切换入场时的代表天气（强化六主题全巡礼辨识度） */
export const THEME_SIGNATURE_WEATHER: Record<ArenaThemeId, WeatherId> = {
  living: 'clear',
  balcony: 'golden_hour',
  study: 'drizzle',
  greenhouse: 'breeze',
  cafe: 'drizzle',
  onsen: 'snow_flurry',
};

/** 「六主题全巡礼」一次性彩蛋大奖常量 */
export const TOUR_COMPLETE_REWARDS = {
  score: 1500,
  cans: 30,
  heal: 25,
  energy: 40,
  synergy: 50,
} as const;

/** 天气切换提示动画时长（秒） */
export const WEATHER_SHIFT_DURATION = 1.1;

/** 默认中性倍率（天气未启用或晴朗时使用） */
export const NEUTRAL_WEATHER_MODS = {
  speedMult: 1,
  energyGainMult: 1,
  dodgeCdMult: 1,
  scoreMult: 1,
  synergyGainMult: 1,
} as const;

/** 无尽守护天气与巡礼运行时状态 */
export interface WeatherState {
  current: WeatherId;
  /** 是否启用动态天气切换（仅常规 endless 模式为 true） */
  enabled: boolean;
  /** 距离下次自动换天还剩几波 */
  wavesUntilShift: number;
  /** 当前天气已持续波次 */
  waveElapsed: number;
  /** 切换天气时的柔光提示计时（秒） */
  shiftTimer: number;
  /** 当前无尽守护单局内已巡礼造访的不同主题 */
  tourVisitedThemes: ArenaThemeId[];
  /** 是否已于本局集齐全部 6 套主题并领取大奖 */
  tourCompleted: boolean;
  /** 本局累计天气切换次数 */
  shiftCount: number;
}

/** 创建静默初始天气状态（标题页/非无尽模式使用） */
export function createInitialWeatherState(): WeatherState {
  return {
    current: 'clear',
    enabled: false,
    wavesUntilShift: 2,
    waveElapsed: 0,
    shiftTimer: 0,
    tourVisitedThemes: [],
    tourCompleted: false,
    shiftCount: 0,
  };
}

/** 为无尽守护新对局初始化天气与巡礼状态（首波先保持代表天气/晴朗以免干扰新手视听） */
export function resetWeatherForEndless(state: WeatherState, startTheme: ArenaThemeId): void {
  state.enabled = true;
  state.current = 'clear';
  state.wavesUntilShift = 2;
  state.waveElapsed = 0;
  state.shiftTimer = 0;
  state.tourVisitedThemes = [startTheme];
  state.tourCompleted = false;
  state.shiftCount = 0;
}

/** 记录无尽守护单局已造访主题；仅在首次凑齐全部 6 套主题时返回 true */
export function recordTourTheme(weather: WeatherState, theme: ArenaThemeId): boolean {
  if (!weather.enabled) return false;
  if (!weather.tourVisitedThemes.includes(theme)) {
    weather.tourVisitedThemes.push(theme);
  }
  if (!weather.tourCompleted && weather.tourVisitedThemes.length >= ARENA_THEME_ORDER.length) {
    weather.tourCompleted = true;
    return true;
  }
  return false;
}

/** 获取当前天气生效的温和正向倍率快照（未启用时严格返回全 1） */
export function getWeatherMods(weather: WeatherState): {
  speedMult: number;
  energyGainMult: number;
  dodgeCdMult: number;
  scoreMult: number;
  synergyGainMult: number;
} {
  if (!weather.enabled || weather.current === 'clear') {
    return NEUTRAL_WEATHER_MODS;
  }
  const def = WEATHER_DEFS[weather.current];
  return {
    speedMult: def.speedMult,
    energyGainMult: def.energyGainMult,
    dodgeCdMult: def.dodgeCdMult,
    scoreMult: def.scoreMult,
    synergyGainMult: def.synergyGainMult,
  };
}

/** 按主题与波次滚动下一种天气（换景优先切代表天气，平时每 2 波轮换一次且避免重复） */
export function rollNextWeather(
  theme: ArenaThemeId,
  current: WeatherId,
  themeChanged: boolean,
  rand: () => number,
): WeatherId {
  const pool = THEME_WEATHER_POOLS[theme];
  if (themeChanged) {
    const signature = THEME_SIGNATURE_WEATHER[theme];
    if (signature !== current) {
      return signature;
    }
    const others = pool.filter((id) => id !== current);
    if (others.length > 0) {
      return others[Math.floor(rand() * others.length) % others.length];
    }
    return signature;
  }
  const candidates = pool.filter((id) => id !== current);
  if (candidates.length === 0) return current;
  return candidates[Math.floor(rand() * candidates.length) % candidates.length];
}

/** 格式化无尽守护「六主题全巡礼」进度文本（如 3/6 或 6/6★） */
export function formatTourProgress(weather: WeatherState): string {
  const total = ARENA_THEME_ORDER.length;
  const done = Math.min(total, weather.tourVisitedThemes.length);
  return weather.tourCompleted ? `${total}/${total}★` : `${done}/${total}`;
}

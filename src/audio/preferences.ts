/**
 * 音频偏好数据结构与纯校验工具
 * 无 DOM 依赖，便于在 Vitest 单元测试中直接验证边界与兼容逻辑。
 */

/** 持久化音频设置 */
export interface AudioSettings {
  /** 总静音开关（兼容旧版 M 键静音） */
  muted: boolean;
  /** 离散音效独立音量（0..1） */
  sfxVolume: number;
  /** 背景音乐独立音量（0..1） */
  bgmVolume: number;
  /** 音效单独开关 */
  sfxEnabled: boolean;
  /** BGM 单独开关 */
  bgmEnabled: boolean;
}

/** 音频设置 localStorage 键名 */
export const AUDIO_STORAGE_KEY = 'meow-arena-audio-v1';
/** 兼容旧版仅存静音状态的键名 */
export const LEGACY_MUTE_KEY = 'meow-arena-muted';

/** 默认音频设置（音效清脆突出，BGM 轻快不抢戏） */
export const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  muted: false,
  sfxVolume: 0.85,
  bgmVolume: 0.55,
  sfxEnabled: true,
  bgmEnabled: true,
};

/** 将音量钳制到 [0, 1] 并保留两位小数，防止浮点噪点与 NaN */
export function clampVolume(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  const clamped = Math.max(0, Math.min(1, value));
  return Math.round(clamped * 100) / 100;
}

/** 归一化读取到的音频设置，兼容缺字段与旧版静音标记 */
export function normalizeAudioSettings(
  raw: Partial<AudioSettings> | null | undefined,
  legacyMuted = false,
): AudioSettings {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_AUDIO_SETTINGS,
      muted: legacyMuted,
    };
  }
  return {
    muted: typeof raw.muted === 'boolean' ? raw.muted : legacyMuted,
    sfxVolume: clampVolume(raw.sfxVolume, DEFAULT_AUDIO_SETTINGS.sfxVolume),
    bgmVolume: clampVolume(raw.bgmVolume, DEFAULT_AUDIO_SETTINGS.bgmVolume),
    sfxEnabled: typeof raw.sfxEnabled === 'boolean' ? raw.sfxEnabled : DEFAULT_AUDIO_SETTINGS.sfxEnabled,
    bgmEnabled: typeof raw.bgmEnabled === 'boolean' ? raw.bgmEnabled : DEFAULT_AUDIO_SETTINGS.bgmEnabled,
  };
}

/** 计算当前 SFX 的有效输出增益（0..1） */
export function getEffectiveSfxGain(settings: AudioSettings): number {
  if (settings.muted || !settings.sfxEnabled) return 0;
  return clampVolume(settings.sfxVolume, 0);
}

/** 计算当前 BGM 的有效输出增益（含场景压低系数 duckFactor） */
export function getEffectiveBgmGain(settings: AudioSettings, duckFactor = 1): number {
  if (settings.muted || !settings.bgmEnabled) return 0;
  const safeDuck = Number.isFinite(duckFactor) ? Math.max(0, Math.min(1.2, duckFactor)) : 1;
  return clampVolume(settings.bgmVolume, 0) * safeDuck;
}

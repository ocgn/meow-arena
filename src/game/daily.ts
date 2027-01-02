/**
 * 《喵星竞技场（Meow Arena）》每日随机种子挑战纯逻辑模块
 *
 * 严格零 DOM / Canvas 依赖：
 * - 按北京时间（UTC+8）日期键 `YYYY-MM-DD` 确定性生成当日种子、场景轮换、Boss 组合与词条偏置；
 * - 同一天的所有玩家面对完全相同的波次配置、场景主题与随机流；
 * - 提供每日独立持久化纪录结构（不影响既有 ModeRecords 兼容结构）。
 */

import { ARENA_THEME_ORDER, buildWaveQueue } from './arena';
import type {
  ArenaThemeId,
  BossKind,
  DailyBiasId,
  DailyChallengeConfig,
  DailyRecord,
  EnemyKind,
} from './types';

/** 每日挑战纪录本地持久化键名 */
export const DAILY_STORAGE_KEY = 'meow-arena-daily-v1';

/** 每日挑战固定波次（10 波紧凑竞速，含 W5 与 W10 两位当日轮换 Boss） */
export const DAILY_MAX_WAVES = 10;

/** 每日词条偏置权重倍率（受偏置词条抽中概率权重 ×3） */
export const DAILY_BIAS_WEIGHT_MULT = 3;

/** 每日词条偏置预设定义 */
export interface DailyBiasPreset {
  id: DailyBiasId;
  name: string;
  shortTag: string;
  desc: string;
  accentColor: string;
  favoredUpgrades: readonly [
    import('./types').UpgradeId,
    import('./types').UpgradeId,
    import('./types').UpgradeId,
  ];
}

/** 六大每日词条偏置主题轮换池 */
export const DAILY_BIAS_PRESETS: readonly DailyBiasPreset[] = [
  {
    id: 'frost_ember_feast',
    name: '冰火盛宴',
    shortTag: '冰火',
    desc: '寒爪与火尾高概率登场，速成「冰火双爪」融爆',
    accentColor: '#FF9A5C',
    favoredUpgrades: ['frost_paw', 'ember_spark', 'sharp_claws'],
  },
  {
    id: 'static_zoomies',
    name: '疾电跑酷',
    shortTag: '疾电',
    desc: '护盾与跑酷闪避加权，高频触发「静电连环」电弧',
    accentColor: '#76EEFF',
    favoredUpgrades: ['static_fluff', 'zoomies_dash', 'catnip_frenzy'],
  },
  {
    id: 'lucky_jackpot',
    name: '金罐狂欢',
    shortTag: '金罐',
    desc: '双倍鱼干与幸运星加权，滚出满屏「罐头幸运星」',
    accentColor: '#FFE066',
    favoredUpgrades: ['double_fish', 'lucky_can', 'chubby_heart'],
  },
  {
    id: 'heavy_brawler',
    name: '重爪狂潮',
    shortTag: '重爪',
    desc: '击退重击与暴击利刃偏置，主打硬核破甲爆发',
    accentColor: '#DCE2EA',
    favoredUpgrades: ['black_paw_force', 'sharp_claws', 'crit_pounce'],
  },
  {
    id: 'duo_symphony',
    name: '双猫共鸣',
    shortTag: '共鸣',
    desc: '双猫羁绊与攻速体质偏置，频繁轮换与合体连携',
    accentColor: '#F4A261',
    favoredUpgrades: ['duo_bond', 'catnip_frenzy', 'chubby_heart'],
  },
  {
    id: 'glass_cannon',
    name: '烈焰暴击',
    shortTag: '烈焰',
    desc: '暴击灼烧与冲击波加权，极限竞速割草冲击纪录',
    accentColor: '#FF7D6E',
    favoredUpgrades: ['crit_pounce', 'ember_spark', 'black_paw_force'],
  },
] as const;

const DAILY_BOSS_POOL: readonly BossKind[] = [
  'boss_robovac',
  'boss_vacuum_golem',
  'boss_mecha_hound',
  'boss_nighthawk_drone',
  'boss_espresso_titan',
  'boss_onsen_tanuki',
] as const;

/** 六大每日词条偏置主题 ID 集合（用于存档归一化校验） */
const VALID_DAILY_BIAS_IDS: ReadonlySet<DailyBiasId> = new Set(
  DAILY_BIAS_PRESETS.map((preset) => preset.id),
);

/** 根据 UTC 毫秒时间戳返回北京时间（UTC+8）日期键 `YYYY-MM-DD` */
export function getBeijingDateKey(timestampMs: number): string {
  const safeMs = Number.isFinite(timestampMs) ? timestampMs : 0;
  // 强制偏移 UTC+8，确保全球玩家每日零点（北京时间）同步轮换
  const bj = new Date(safeMs + 8 * 3600 * 1000);
  const y = bj.getUTCFullYear();
  const m = String(bj.getUTCMonth() + 1).padStart(2, '0');
  const d = String(bj.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** 计算日期键自 1970-01-01 起的整数天序号（用于保证相邻日期场景不重复） */
export function getDateOrdinal(dateKey: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) return 0;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const utcMs = Date.UTC(y, m - 1, d);
  return Math.floor(utcMs / 86400000);
}

/** 基于 FNV-1a 32 位哈希计算每日确定性正整数种子（范围 1..0x7fffffff） */
export function computeDailySeed(dateKey: string): number {
  let hash = 0x811c9dc5;
  const input = `meow-arena-daily:${dateKey}`;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  // 额外雪崩混合，防止相邻日期高位相似
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x85ebca6b);
  hash ^= hash >>> 13;
  hash = Math.imul(hash, 0xc2b2ae35);
  hash ^= hash >>> 16;
  const positive = hash & 0x7fffffff;
  return positive === 0 ? 20270101 : positive;
}

/** 生成可读的每日种子短码，例如 `MA-270101-A8F3` */
export function formatDailySeedCode(dateKey: string, seed: number): string {
  const compactDate = dateKey.replace(/-/g, '').slice(2, 8);
  const hexTag = (seed >>> 0).toString(16).toUpperCase().padStart(8, '0').slice(0, 4);
  return `MA-${compactDate}-${hexTag}`;
}

/** 根据日期键生成完整的每日随机种子挑战配置 */
export function getDailyChallengeConfig(dateKey: string): DailyChallengeConfig {
  const safeKey = /^\d{4}-\d{2}-\d{2}$/.test(dateKey) ? dateKey : '2027-01-01';
  const seed = computeDailySeed(safeKey);
  const ordinal = Math.abs(getDateOrdinal(safeKey));

  // 预设场景严格按天轮换，保证相邻五天分别覆盖客厅、阳台、书房、温室、咖啡角
  const startTheme: ArenaThemeId = ARENA_THEME_ORDER[ordinal % ARENA_THEME_ORDER.length];

  // 词条偏置结合 ordinal 与 seed 混合，既均匀轮换又保留惊喜
  const biasIdx = (ordinal + (seed % 7)) % DAILY_BIAS_PRESETS.length;
  const preset = DAILY_BIAS_PRESETS[biasIdx];

  // W5 与 W10 挑选两位互不相同的当日 Boss，强化每天的战斗新鲜感
  const w5Idx = seed % DAILY_BOSS_POOL.length;
  const w10Offset = 1 + ((seed >>> 4) % (DAILY_BOSS_POOL.length - 1));
  const bossW5 = DAILY_BOSS_POOL[w5Idx];
  const bossW10 = DAILY_BOSS_POOL[(w5Idx + w10Offset) % DAILY_BOSS_POOL.length];

  return {
    dateKey: safeKey,
    seed,
    seedCode: formatDailySeedCode(safeKey, seed),
    startTheme,
    biasId: preset.id,
    biasName: preset.name,
    biasShortTag: preset.shortTag,
    biasDesc: preset.desc,
    biasAccentColor: preset.accentColor,
    favoredUpgrades: [...preset.favoredUpgrades],
    bossW5,
    bossW10,
  };
}

/** 根据每日挑战配置生成指定波次敌方队列（仅在 W5/W10 替换当日双 Boss） */
export function buildDailyWaveQueue(wave: number, config: DailyChallengeConfig): EnemyKind[] {
  const safeWave = Math.max(1, Math.floor(wave));
  const base = buildWaveQueue(safeWave);
  if (safeWave !== 5 && safeWave !== 10) return base;
  const targetBoss = safeWave === 5 ? config.bossW5 : config.bossW10;
  return base.map((kind) =>
    kind === 'boss_robovac' ||
    kind === 'boss_vacuum_golem' ||
    kind === 'boss_mecha_hound' ||
    kind === 'boss_nighthawk_drone' ||
    kind === 'boss_espresso_titan' ||
    kind === 'boss_onsen_tanuki'
      ? targetBoss
      : kind,
  );
}

/** 获取指定 Boss 的紧凑短代号（用于每日情报栏展示） */
export function getBossShortCode(boss: BossKind): string {
  if (boss === 'boss_robovac') return 'MK-V';
  if (boss === 'boss_vacuum_golem') return 'G-IX';
  if (boss === 'boss_mecha_hound') return 'K-9';
  if (boss === 'boss_nighthawk_drone') return 'O-IV';
  if (boss === 'boss_espresso_titan') return 'E-X';
  return 'T-VI';
}

/** 创建空每日挑战持久化纪录 */
export function createEmptyDailyRecord(): DailyRecord {
  return {
    totalDailyClears: 0,
    lastPlayedDate: '',
    lastClearedDate: '',
    currentStreak: 0,
    bestStreak: 0,
    clearedBiases: [],
    todayDateKey: '',
    todayCleared: false,
    todayBestScore: 0,
    todayBestTime: 0,
    allTimeBestScore: 0,
  };
}

/** 计算指定日期键下的有效当前连签天数（今日或昨日已通则保留，超过 1 天未续签视为 0） */
export function getEffectiveDailyStreak(record: DailyRecord, currentDateKey: string): number {
  if (!record.lastClearedDate || record.currentStreak <= 0) return 0;
  const diff = getDateOrdinal(currentDateKey) - getDateOrdinal(record.lastClearedDate);
  if (diff === 0 || diff === 1) return Math.max(0, Math.floor(record.currentStreak));
  return 0;
}

/** 判断连签是否处于「昨日已通、今日待续签」提醒状态 */
export function isDailyStreakExpiring(record: DailyRecord, currentDateKey: string): boolean {
  if (!record.lastClearedDate || record.currentStreak <= 0 || record.todayCleared) return false;
  return getDateOrdinal(currentDateKey) - getDateOrdinal(record.lastClearedDate) === 1;
}

/**
 * 在每日挑战通关时更新连续守护天数与已通关偏置集合（同日重复通关保持连签幂等不重复累加）
 */
export function applyDailyClearStreak(
  record: DailyRecord,
  dateKey: string,
  biasId?: DailyBiasId,
): void {
  const prevDate = record.lastClearedDate;
  if (prevDate === dateKey) {
    // 同日重复通关不重复增加连签，仅保底修正历史异常值
    record.currentStreak = Math.max(1, record.currentStreak);
  } else if (prevDate && getDateOrdinal(dateKey) - getDateOrdinal(prevDate) === 1) {
    record.currentStreak = Math.max(1, record.currentStreak) + 1;
  } else {
    // 首次通关或已断签超过 1 天，重新从第 1 天起计
    record.currentStreak = 1;
  }
  record.lastClearedDate = dateKey;
  record.bestStreak = Math.max(record.bestStreak, record.currentStreak);

  if (biasId && VALID_DAILY_BIAS_IDS.has(biasId) && !record.clearedBiases.includes(biasId)) {
    record.clearedBiases.push(biasId);
  }
}

/** 规范化外部读取的每日挑战纪录（自动处理跨天重置当日最佳、校验连签有效性并向下兼容 v0.20 旧档） */
export function normalizeDailyRecord(
  raw: Partial<DailyRecord> | null | undefined,
  currentDateKey: string,
): DailyRecord {
  const out = createEmptyDailyRecord();
  out.todayDateKey = currentDateKey;
  if (!raw || typeof raw !== 'object') return out;
  const nonNegInt = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
  const nonNegFloat = (v: unknown) =>
    typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(v * 100) / 100 : 0;

  out.totalDailyClears = nonNegInt(raw.totalDailyClears);
  out.lastPlayedDate = typeof raw.lastPlayedDate === 'string' ? raw.lastPlayedDate : '';
  out.lastClearedDate =
    typeof raw.lastClearedDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.lastClearedDate)
      ? raw.lastClearedDate
      : '';
  out.currentStreak = nonNegInt(raw.currentStreak);
  out.bestStreak = nonNegInt(raw.bestStreak);
  out.allTimeBestScore = nonNegInt(raw.allTimeBestScore);

  if (Array.isArray(raw.clearedBiases)) {
    const validBiases = new Set<DailyBiasId>();
    for (const bias of raw.clearedBiases) {
      if (VALID_DAILY_BIAS_IDS.has(bias as DailyBiasId)) {
        validBiases.add(bias as DailyBiasId);
      }
    }
    out.clearedBiases = [...validBiases];
  }

  // 仅当存档记录日期等于今日北京时间日期时保留当日成绩，否则视为新一天自动清零当日榜
  if (raw.todayDateKey === currentDateKey) {
    out.todayCleared = Boolean(raw.todayCleared);
    out.todayBestScore = nonNegInt(raw.todayBestScore);
    out.todayBestTime = nonNegFloat(raw.todayBestTime);
  }

  // 向下兼容 v0.20 旧档：若旧档记录了 todayCleared 但缺失 lastClearedDate，
  // 即使玩家跨天打开新版本也能温和补齐最近通关日与首日连签
  if (
    out.lastClearedDate === '' &&
    Boolean(raw.todayCleared) &&
    typeof raw.todayDateKey === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(raw.todayDateKey) &&
    out.totalDailyClears > 0
  ) {
    out.lastClearedDate = raw.todayDateKey;
    out.currentStreak = Math.max(1, out.currentStreak);
  }

  // 保证历史最高连签不低于当前有效连签，并自动清理已断签的过期 currentStreak
  out.bestStreak = Math.max(out.bestStreak, out.currentStreak);
  out.currentStreak = getEffectiveDailyStreak(out, currentDateKey);
  return out;
}

/** 计算每日挑战纪录签名（供主循环按需持久化至 localStorage） */
export function getDailyRecordSignature(rec: DailyRecord): string {
  const biasTag = [...rec.clearedBiases].sort().join('.');
  return [
    rec.totalDailyClears,
    rec.lastPlayedDate,
    rec.lastClearedDate,
    rec.currentStreak,
    rec.bestStreak,
    biasTag,
    rec.todayDateKey,
    rec.todayCleared ? 1 : 0,
    rec.todayBestScore,
    rec.todayBestTime,
    rec.allTimeBestScore,
  ].join('|');
}

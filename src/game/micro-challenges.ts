/**
 * 《喵星竞技场（Meow Arena）》限时微挑战纯逻辑模块
 *
 * 包含两套 60–90 秒紧凑刺激的微挑战模式，严格零 DOM / Canvas 依赖：
 * 1. `boss_echo`（Boss 残影速通）：90s 限时直面 1 位满能量开局的五大 Boss 残影，按用时评定 1–3 星；
 * 2. `daily_bounty`（每日精英悬赏）：北京时间每日确定性生成 60s 双波高悬赏精英组合，支持独立连签。
 *
 * 隔离约束：
 * - 使用独立持久化键 `meow-arena-micro-v1`，绝不污染常规 `modeRecords`、`dailyRecord`、`bossCodex`、`achievements` 与 `highScore.bestWave`；
 * - 战报历史 `battleHistory` 会携带可选 `microKind` 标签，供「战绩回顾」与「对比曲线图」按模式筛选对比。
 */

import { computeDailySeed, getDateOrdinal } from './daily';
import { BOSS_CODEX_ORDER } from './codex';
import type { ArenaThemeId, BossKind, EnemyKind, UpgradeId } from './types';

/** 限时微挑战独立持久化键名 */
export const MICRO_CHALLENGE_STORAGE_KEY = 'meow-arena-micro-v1';

/** 限时微挑战标识 */
export type MicroChallengeId = 'boss_echo' | 'daily_bounty';

/** 限时微挑战速度评星（0 未通关，1 铜，2 银，3 金） */
export type MicroChallengeStar = 0 | 1 | 2 | 3;

/** Boss 残影速通时限（秒）与三星门槛 */
export const BOSS_ECHO_TIME_LIMIT_SEC = 90;
export const BOSS_ECHO_STAR_THRESHOLDS = {
  star3: 35,
  star2: 55,
  star1: BOSS_ECHO_TIME_LIMIT_SEC,
} as const;

/** 每日精英悬赏时限（秒）与三星门槛 */
export const DAILY_BOUNTY_TIME_LIMIT_SEC = 60;
export const BOUNTY_STAR_THRESHOLDS = {
  star3: 28,
  star2: 42,
  star1: DAILY_BOUNTY_TIME_LIMIT_SEC,
} as const;

/** 六大 Boss 残影默认对应竞技场主题（与轮换主题一一对齐） */
export const BOSS_ECHO_THEME_MAP: Record<BossKind, ArenaThemeId> = {
  boss_robovac: 'living',
  boss_vacuum_golem: 'balcony',
  boss_mecha_hound: 'study',
  boss_nighthawk_drone: 'greenhouse',
  boss_espresso_titan: 'cafe',
  boss_onsen_tanuki: 'onsen',
};

/** 残影速通对应的标准波次缩放阶数（适度紧凑，确保 90s 内双猫能爽快破甲斩首） */
export const BOSS_ECHO_EFFECTIVE_WAVE: Record<BossKind, number> = {
  boss_robovac: 5,
  boss_vacuum_golem: 10,
  boss_mecha_hound: 15,
  boss_nighthawk_drone: 20,
  boss_espresso_titan: 25,
  boss_onsen_tanuki: 30,
};

/** 限时微挑战静态元数据（iconIndex 对应 micro_icons_sheet.png 32×16） */
export interface MicroChallengeDef {
  id: MicroChallengeId;
  name: string;
  shortName: string;
  desc: string;
  timeLimitSec: number;
  iconIndex: number;
  accentColor: string;
}

export const MICRO_CHALLENGE_ORDER: readonly MicroChallengeId[] = [
  'boss_echo',
  'daily_bounty',
] as const;

export const MICRO_CHALLENGE_DEFS: Record<MicroChallengeId, MicroChallengeDef> = {
  boss_echo: {
    id: 'boss_echo',
    name: 'Boss 残影速通',
    shortName: '残影速通',
    desc: '90 秒极限单挑任意 Boss 残影，满能量 + 60% 协同 + 2 层磨爪利刃开局，冲击三星金印',
    timeLimitSec: BOSS_ECHO_TIME_LIMIT_SEC,
    iconIndex: 0,
    accentColor: '#7CEEFF',
  },
  daily_bounty: {
    id: 'daily_bounty',
    name: '每日精英悬赏',
    shortName: '精英悬赏',
    desc: '60 秒全歼当日双波精英悬赏令，每日北京时间零点轮换阵容与场景，享独立连签',
    timeLimitSec: DAILY_BOUNTY_TIME_LIMIT_SEC,
    iconIndex: 1,
    accentColor: '#FF9A66',
  },
};

/** 每日精英悬赏单日悬赏令定义 */
export interface DailyBountyContract {
  dateKey: string;
  seed: number;
  code: string;
  title: string;
  desc: string;
  theme: ArenaThemeId;
  timeLimitSec: number;
  /** 紧凑双波悬赏队列 */
  waves: readonly [readonly EnemyKind[], readonly EnemyKind[]];
  /** 开局赠送的 1 张契合词条 */
  bonusUpgrade: UpgradeId;
  accentColor: string;
}

/** 六大每日精英悬赏轮换模板 */
interface BountyTemplate {
  title: string;
  desc: string;
  theme: ArenaThemeId;
  waves: readonly [readonly EnemyKind[], readonly EnemyKind[]];
  bonusUpgrade: UpgradeId;
  accentColor: string;
}

const DAILY_BOUNTY_TEMPLATES: readonly BountyTemplate[] = [
  {
    title: '发条鼠潮清剿令',
    desc: '双波高速强化发条鼠突袭，善用闪避子弹时间打断连冲',
    theme: 'living',
    waves: [
      ['elite_mouse', 'mouse', 'mouse', 'yarn'],
      ['elite_mouse', 'elite_mouse', 'robovac'],
    ],
    bonusUpgrade: 'sharp_claws',
    accentColor: '#FFE066',
  },
  {
    title: '静电雷球缉拿令',
    desc: '暮光阳台电弧四射，击破静电毛线球并清空弹幕',
    theme: 'balcony',
    waves: [
      ['elite_yarn', 'yarn', 'mouse', 'mouse'],
      ['elite_yarn', 'elite_mouse', 'robovac'],
    ],
    bonusUpgrade: 'static_fluff',
    accentColor: '#7CEEFF',
  },
  {
    title: '深夜书堆围猎令',
    desc: '书房狭道夹击双精英，巧借可推书堆制造硬直',
    theme: 'study',
    waves: [
      ['elite_mouse', 'robovac', 'yarn'],
      ['elite_yarn', 'elite_yarn', 'mouse'],
    ],
    bonusUpgrade: 'crit_pounce',
    accentColor: '#9DBEFF',
  },
  {
    title: '温室先锋总清扫',
    desc: '高机动扫地机先锋伴随强化鼠群，速战速决',
    theme: 'greenhouse',
    waves: [
      ['robovac', 'elite_mouse', 'yarn', 'mouse'],
      ['elite_mouse', 'elite_yarn', 'robovac'],
    ],
    bonusUpgrade: 'catnip_frenzy',
    accentColor: '#7CE0A3',
  },
  {
    title: '雨夜咖啡追捕令',
    desc: '借热可可马克杯回能提神，连续爆发击溃双重精英',
    theme: 'cafe',
    waves: [
      ['elite_yarn', 'elite_mouse', 'mouse'],
      ['elite_mouse', 'elite_yarn', 'yarn', 'robovac'],
    ],
    bonusUpgrade: 'ember_spark',
    accentColor: '#E5A970',
  },
  {
    title: '冰火双爪猎魔令',
    desc: '高危混合悬赏令，两波双精英同屏考验连携爆发',
    theme: 'balcony',
    waves: [
      ['elite_mouse', 'elite_yarn', 'robovac'],
      ['elite_mouse', 'elite_yarn', 'elite_mouse'],
    ],
    bonusUpgrade: 'frost_paw',
    accentColor: '#FF886E',
  },
] as const;

/** 限时微挑战持久化纪录结构 */
export interface MicroChallengeRecords {
  totalEchoClears: number;
  bestEchoTimes: Partial<Record<BossKind, number>>;
  echoStars: Partial<Record<BossKind, 1 | 2 | 3>>;
  totalBountyClears: number;
  todayDateKey: string;
  todayBountyCleared: boolean;
  todayBountyBestTime: number;
  todayBountyBestScore: number;
  lastBountyClearedDate: string;
  bountyStreak: number;
  bestBountyStreak: number;
}

/** 限时微挑战运行时状态 */
export interface MicroChallengeState {
  active: boolean;
  kind: MicroChallengeId | null;
  bossKind: BossKind | null;
  bountyContract: DailyBountyContract | null;
  timeLimitSec: number;
  timeRemainingSec: number;
  timedOut: boolean;
  earnedStars: MicroChallengeStar;
  newMicroRecord: boolean;
  microCansEarned: number;
  records: MicroChallengeRecords;
}

/** 创建空限时微挑战持久化纪录 */
export function createEmptyMicroRecords(todayDateKey = ''): MicroChallengeRecords {
  return {
    totalEchoClears: 0,
    bestEchoTimes: {},
    echoStars: {},
    totalBountyClears: 0,
    todayDateKey,
    todayBountyCleared: false,
    todayBountyBestTime: 0,
    todayBountyBestScore: 0,
    lastBountyClearedDate: '',
    bountyStreak: 0,
    bestBountyStreak: 0,
  };
}

/** 计算指定日期键下的有效悬赏连签天数 */
export function getEffectiveBountyStreak(rec: MicroChallengeRecords, currentDateKey: string): number {
  if (!rec.lastBountyClearedDate || rec.bountyStreak <= 0) return 0;
  const diff = getDateOrdinal(currentDateKey) - getDateOrdinal(rec.lastBountyClearedDate);
  if (diff === 0 || diff === 1) return Math.max(0, Math.floor(rec.bountyStreak));
  return 0;
}

/** 规范化外部读取的微挑战纪录（容错旧档与脏数据） */
export function normalizeMicroRecords(
  raw: Partial<MicroChallengeRecords> | null | undefined,
  currentDateKey: string,
): MicroChallengeRecords {
  const out = createEmptyMicroRecords(currentDateKey);
  if (!raw || typeof raw !== 'object') return out;
  const nonNegInt = (v: unknown) =>
    typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0;
  const posFloat = (v: unknown) =>
    typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v * 100) / 100 : 0;

  out.totalEchoClears = nonNegInt(raw.totalEchoClears);
  if (raw.bestEchoTimes && typeof raw.bestEchoTimes === 'object') {
    for (const bk of BOSS_CODEX_ORDER) {
      const t = posFloat((raw.bestEchoTimes as Record<string, unknown>)[bk]);
      if (t > 0 && t <= BOSS_ECHO_TIME_LIMIT_SEC + 1) {
        out.bestEchoTimes[bk] = t;
      }
    }
  }
  if (raw.echoStars && typeof raw.echoStars === 'object') {
    for (const bk of BOSS_CODEX_ORDER) {
      const s = nonNegInt((raw.echoStars as Record<string, unknown>)[bk]);
      if (s === 1 || s === 2 || s === 3) {
        out.echoStars[bk] = s;
      }
    }
  }

  out.totalBountyClears = nonNegInt(raw.totalBountyClears);
  out.lastBountyClearedDate =
    typeof raw.lastBountyClearedDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.lastBountyClearedDate)
      ? raw.lastBountyClearedDate
      : '';
  out.bountyStreak = nonNegInt(raw.bountyStreak);
  out.bestBountyStreak = nonNegInt(raw.bestBountyStreak);

  if (raw.todayDateKey === currentDateKey) {
    out.todayBountyCleared = Boolean(raw.todayBountyCleared);
    out.todayBountyBestTime = posFloat(raw.todayBountyBestTime);
    out.todayBountyBestScore = nonNegInt(raw.todayBountyBestScore);
  }

  out.bestBountyStreak = Math.max(out.bestBountyStreak, out.bountyStreak);
  out.bountyStreak = getEffectiveBountyStreak(out, currentDateKey);
  return out;
}

/** 计算微挑战纪录签名（供主循环按需持久化） */
export function getMicroRecordsSignature(rec: MicroChallengeRecords): string {
  const echoPart = BOSS_CODEX_ORDER.map(
    (bk) => `${bk}:${rec.bestEchoTimes[bk] ?? 0}:${rec.echoStars[bk] ?? 0}`,
  ).join(',');
  return [
    rec.totalEchoClears,
    echoPart,
    rec.totalBountyClears,
    rec.todayDateKey,
    rec.todayBountyCleared ? 1 : 0,
    rec.todayBountyBestTime,
    rec.todayBountyBestScore,
    rec.lastBountyClearedDate,
    rec.bountyStreak,
    rec.bestBountyStreak,
  ].join('|');
}

/** 创建空微挑战运行态（保留持久化纪录） */
export function createEmptyMicroState(
  records?: Partial<MicroChallengeRecords> | null,
  currentDateKey = '2027-01-01',
): MicroChallengeState {
  return {
    active: false,
    kind: null,
    bossKind: null,
    bountyContract: null,
    timeLimitSec: 0,
    timeRemainingSec: 0,
    timedOut: false,
    earnedStars: 0,
    newMicroRecord: false,
    microCansEarned: 0,
    records: normalizeMicroRecords(records, currentDateKey),
  };
}

/** 按北京时间日期键挑选今日推荐残影 Boss（与每日十波错位） */
export function getDailyEchoBoss(dateKey: string): BossKind {
  const safeKey = /^\d{4}-\d{2}-\d{2}$/.test(dateKey) ? dateKey : '2027-01-01';
  const ordinal = Math.abs(getDateOrdinal(safeKey));
  return BOSS_CODEX_ORDER[(ordinal + 2) % BOSS_CODEX_ORDER.length];
}

/** 按北京时间日期键确定性生成当日精英悬赏令 */
export function getDailyBountyContract(dateKey: string): DailyBountyContract {
  const safeKey = /^\d{4}-\d{2}-\d{2}$/.test(dateKey) ? dateKey : '2027-01-01';
  const seed = computeDailySeed(`bounty:${safeKey}`);
  const ordinal = Math.abs(getDateOrdinal(safeKey));
  const tplIdx = (ordinal + (seed % DAILY_BOUNTY_TEMPLATES.length)) % DAILY_BOUNTY_TEMPLATES.length;
  const tpl = DAILY_BOUNTY_TEMPLATES[tplIdx];
  const compactDate = safeKey.replace(/-/g, '').slice(2, 8);
  const hexTag = (seed >>> 0).toString(16).toUpperCase().padStart(8, '0').slice(0, 4);
  return {
    dateKey: safeKey,
    seed,
    code: `MB-${compactDate}-${hexTag}`,
    title: tpl.title,
    desc: tpl.desc,
    theme: tpl.theme,
    timeLimitSec: DAILY_BOUNTY_TIME_LIMIT_SEC,
    waves: [[...tpl.waves[0]], [...tpl.waves[1]]],
    bonusUpgrade: tpl.bonusUpgrade,
    accentColor: tpl.accentColor,
  };
}

/** 按通关用时评定微挑战速度星级 */
export function computeMicroStars(
  kind: MicroChallengeId,
  elapsedSec: number,
  cleared: boolean,
): MicroChallengeStar {
  if (!cleared) return 0;
  const thresholds = kind === 'boss_echo' ? BOSS_ECHO_STAR_THRESHOLDS : BOUNTY_STAR_THRESHOLDS;
  const t = Math.max(0, Number.isFinite(elapsedSec) ? elapsedSec : thresholds.star1 + 1);
  if (t <= thresholds.star3) return 3;
  if (t <= thresholds.star2) return 2;
  if (t <= thresholds.star1) return 1;
  return 0;
}

/** 结算限时微挑战结果并计算合理猫罐头奖励（防重复刷罐膨胀） */
export function recordMicroChallengeResult(
  records: MicroChallengeRecords,
  params: {
    kind: MicroChallengeId;
    cleared: boolean;
    elapsedSec: number;
    score: number;
    dateKey: string;
    bossKind?: BossKind | null;
  },
): {
  updated: MicroChallengeRecords;
  newRecord: boolean;
  cansEarned: number;
  newStars: MicroChallengeStar;
} {
  const out = normalizeMicroRecords(records, params.dateKey);
  const newStars = computeMicroStars(params.kind, params.elapsedSec, params.cleared);
  if (!params.cleared) {
    return { updated: out, newRecord: false, cansEarned: 0, newStars: 0 };
  }

  const runSec = Math.max(0.1, Math.round(params.elapsedSec * 100) / 100);
  let newRecord = false;
  let cansEarned = 0;

  if (params.kind === 'boss_echo') {
    const bk = params.bossKind ?? getDailyEchoBoss(params.dateKey);
    out.totalEchoClears += 1;
    const prevTime = out.bestEchoTimes[bk] ?? 0;
    const prevStars = out.echoStars[bk] ?? 0;
    if (prevTime <= 0 || runSec < prevTime) {
      out.bestEchoTimes[bk] = runSec;
      newRecord = true;
    }
    if (newStars > prevStars) {
      out.echoStars[bk] = newStars as 1 | 2 | 3;
      // 首次达星或升星额外发放阶梯奖励，激励打满五星三印
      cansEarned += 10 + (newStars - prevStars) * 6;
      newRecord = true;
    } else {
      cansEarned += 6;
    }
  } else {
    const prevTodayCleared = out.todayBountyCleared;
    const prevBestTime = out.todayBountyBestTime;
    out.totalBountyClears += 1;
    out.todayBountyCleared = true;

    if (out.lastBountyClearedDate === params.dateKey) {
      out.bountyStreak = Math.max(1, out.bountyStreak);
    } else if (
      out.lastBountyClearedDate &&
      getDateOrdinal(params.dateKey) - getDateOrdinal(out.lastBountyClearedDate) === 1
    ) {
      out.bountyStreak = Math.max(1, out.bountyStreak) + 1;
    } else {
      out.bountyStreak = 1;
    }
    out.lastBountyClearedDate = params.dateKey;
    out.bestBountyStreak = Math.max(out.bestBountyStreak, out.bountyStreak);

    if (prevBestTime <= 0 || runSec < prevBestTime) {
      out.todayBountyBestTime = runSec;
      newRecord = true;
    }
    if (params.score > out.todayBountyBestScore) {
      out.todayBountyBestScore = Math.max(0, Math.round(params.score));
      newRecord = true;
    }

    if (!prevTodayCleared) {
      cansEarned += 22 + (newStars >= 3 ? 6 : 0);
    } else if (prevBestTime <= 0 || runSec < prevBestTime) {
      cansEarned += 6;
    }
  }

  return { updated: out, newRecord, cansEarned, newStars };
}

/** 汇总标题角标用的微挑战进度（含今日悬赏完成态与残影满星数） */
export function getMicroProgressSummary(rec: MicroChallengeRecords, currentDateKey: string): {
  bountyClearedToday: boolean;
  echoClearedCount: number;
  echoThreeStarCount: number;
  totalBosses: number;
  totalStars: number;
  maxStars: number;
} {
  const norm = normalizeMicroRecords(rec, currentDateKey);
  let echoClearedCount = 0;
  let echoThreeStarCount = 0;
  let totalStars = 0;
  for (const bk of BOSS_CODEX_ORDER) {
    const s = norm.echoStars[bk] ?? 0;
    if (s > 0) echoClearedCount += 1;
    if (s === 3) echoThreeStarCount += 1;
    totalStars += s;
  }
  return {
    bountyClearedToday: norm.todayBountyCleared,
    echoClearedCount,
    echoThreeStarCount,
    totalBosses: BOSS_CODEX_ORDER.length,
    totalStars,
    maxStars: BOSS_CODEX_ORDER.length * 3,
  };
}

/** 格式化限时微挑战倒计时文本（剩余 ≤ 15s 显示 1 位小数增强紧迫感） */
export function formatMicroCountdown(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  if (safe < 15) {
    return `${safe.toFixed(1)}s`;
  }
  const total = Math.ceil(safe);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

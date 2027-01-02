/**
 * 《喵星竞技场（Meow Arena）》游戏模式配置、挑战纪录与局内战斗简报纯函数模块
 * 严格零 DOM / Canvas 依赖，供模拟层、渲染层、UI 覆盖层与 Vitest 测试共用。
 */

import { ARENA_THEME_ORDER } from './arena';
import { normalizeBossAffixes } from './affixes';
import { DAILY_MAX_WAVES } from './daily';
import {
  CHUYI_SKIN_ORDER,
  HARU_SKIN_ORDER,
  NEST_DECOR_ORDER,
  normalizeEquippedAccessories,
  TITLE_ORDER,
} from './meta';
import { normalizePolaroidFrame } from './polaroid';
import { normalizeDisplayedToybox, type ToyboxItemId } from './toybox';
import { MICRO_CHALLENGE_DEFS, type MicroChallengeId } from './micro-challenges';
import { BOSS_CODEX_DEFS, BOSS_CODEX_ORDER } from './codex';
import type {
  ArenaThemeId,
  BattleHistoryEntry,
  BossAffixId,
  BossKind,
  CatId,
  ChuyiSkinId,
  EnemyKind,
  GameMode,
  GameState,
  HaruSkinId,
  ModeRecords,
  NestDecorId,
  RunStats,
  SynergyId,
  TitleId,
  UpgradeId,
} from './types';
import { getActiveSynergies, SYNERGY_LIST, type SynergyDef, UPGRADE_DEFS, UPGRADE_LIST } from './upgrades';

/** 挑战模式纪录本地持久化键名 */
export const MODE_STORAGE_KEY = 'meow-arena-modes-v1';

/** 最近 5 局历史战斗简报持久化键名 */
export const HISTORY_STORAGE_KEY = 'meow-arena-history-v1';

/** 历史战斗简报最大保留局数 */
export const MAX_BATTLE_HISTORY = 5;

/** 四大模式展示顺序 */
export const GAME_MODE_ORDER: readonly GameMode[] = ['endless', 'sprint10', 'boss_rush', 'daily'] as const;

/** 单个模式静态元数据 */
export interface GameModeDef {
  id: GameMode;
  name: string;
  shortName: string;
  desc: string;
  /** 模式最大波次（0 表示无尽模式） */
  maxWaves: number;
  /** 通关额外局外猫罐头奖励 */
  clearCanBonus: number;
  /** 图标索引（对应 mode_icons_sheet.png 64×16 四枚 16×16 像素图标） */
  iconIndex: number;
  accentColor: string;
  /** 每次清波后的选卡次数（Boss 连战每场击败后双连选卡） */
  upgradePicksPerClear: number;
}

export const GAME_MODE_DEFS: Record<GameMode, GameModeDef> = {
  endless: {
    id: 'endless',
    name: '无尽守护',
    shortName: '无尽',
    desc: '经典无限波次生存，每 5 波交替迎战六大 Boss 与切换场景',
    maxWaves: 0,
    clearCanBonus: 0,
    iconIndex: 0,
    accentColor: '#9DC4EB',
    upgradePicksPerClear: 1,
  },
  sprint10: {
    id: 'sprint10',
    name: '极速十波',
    shortName: '十波',
    desc: '节奏更紧凑的 10 波通关竞速，含 MK-V 与 G-IX 两位 Boss 压轴 (+30罐)',
    maxWaves: 10,
    clearCanBonus: 30,
    iconIndex: 1,
    accentColor: '#6CEEFF',
    upgradePicksPerClear: 1,
  },
  boss_rush: {
    id: 'boss_rush',
    name: 'Boss 连战',
    shortName: '连战',
    desc: '连续决战 MK-V → G-IX → K-9 → O-IV → E-X → T-VI，每胜双连选强化并满状态接力 (+75罐)',
    maxWaves: 6,
    clearCanBonus: 75,
    iconIndex: 2,
    accentColor: '#FF7A6E',
    upgradePicksPerClear: 2,
  },
  daily: {
    id: 'daily',
    name: '每日挑战',
    shortName: '每日',
    desc: '北京时间零点轮换固定种子、预设场景、双 Boss 组合与 3× 词条偏置 (+35罐)',
    maxWaves: DAILY_MAX_WAVES,
    clearCanBonus: 35,
    iconIndex: 3,
    accentColor: '#FFE066',
    upgradePicksPerClear: 1,
  },
};

/** 创建空挑战模式纪录 */
export function createEmptyModeRecords(): ModeRecords {
  return {
    sprint10Clears: 0,
    bestSprintTime: 0,
    bestSprintScore: 0,
    bossRushClears: 0,
    bestBossRushTime: 0,
    bestBossRushScore: 0,
  };
}

/** 规范化外部读取的挑战模式纪录（防坏数据） */
export function normalizeModeRecords(raw?: Partial<ModeRecords> | null): ModeRecords {
  const out = createEmptyModeRecords();
  if (!raw || typeof raw !== 'object') return out;
  const nonNegInt = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
  const nonNegFloat = (v: unknown) =>
    typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(v * 100) / 100 : 0;

  out.sprint10Clears = nonNegInt(raw.sprint10Clears);
  out.bestSprintTime = nonNegFloat(raw.bestSprintTime);
  out.bestSprintScore = nonNegInt(raw.bestSprintScore);
  out.bossRushClears = nonNegInt(raw.bossRushClears);
  out.bestBossRushTime = nonNegFloat(raw.bestBossRushTime);
  out.bestBossRushScore = nonNegInt(raw.bestBossRushScore);
  return out;
}

/** 计算挑战模式纪录签名（供主循环按需持久化） */
export function getModeRecordsSignature(rec: ModeRecords): string {
  return [
    rec.sprint10Clears,
    rec.bestSprintTime,
    rec.bestSprintScore,
    rec.bossRushClears,
    rec.bestBossRushTime,
    rec.bestBossRushScore,
  ].join('|');
}

/** 创建空单局战斗简报统计 */
export function createEmptyRunStats(startCat: CatId = 'haru'): RunStats {
  return {
    damageByCat: { haru: 0, chuyi: 0 },
    damageTaken: 0,
    shieldBlocks: 0,
    dodgeAttempts: 0,
    chargeAttacks: 0,
    duoUlts: 0,
    crits: 0,
    maxSingleHit: 0,
    maxSingleHitCat: startCat,
  };
}

/** 格式化秒数为 MM:SS 竞速秒表文本 */
export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/** 生成顶部 HUD 波次框显示短标签 */
export function getModeWaveLabel(mode: GameMode, wave: number, themeShort: string): string {
  if (mode === 'sprint10') {
    return `十波 · ${Math.min(wave, 10)}/10`;
  }
  if (mode === 'boss_rush') {
    const total = BOSS_RUSH_ORDER.length;
    return `连战 · ${Math.min(wave, total)}/${total}`;
  }
  if (mode === 'daily') {
    return `每日 · ${Math.min(wave, DAILY_MAX_WAVES)}/${DAILY_MAX_WAVES}`;
  }
  return `${themeShort} · W${wave}`;
}

/** Boss 连战六场压轴顺序（对应六套竞技场主题） */
export const BOSS_RUSH_ORDER: readonly BossKind[] = [
  'boss_robovac',
  'boss_vacuum_golem',
  'boss_mecha_hound',
  'boss_nighthawk_drone',
  'boss_espresso_titan',
  'boss_onsen_tanuki',
] as const;

/** Boss 连战单波对应标准波次缩放阶数（复用 computeEnemyWaveStats 单源真理） */
export function getBossRushEffectiveWave(wave: number): number {
  const clamped = Math.max(1, Math.min(BOSS_RUSH_ORDER.length, Math.floor(wave)));
  return clamped * 5;
}

/** 生成 Boss 连战指定场次的敌人队列（紧凑直击六场 Boss 决战） */
export function buildBossRushQueue(wave: number): EnemyKind[] {
  const clamped = Math.max(1, Math.min(BOSS_RUSH_ORDER.length, Math.floor(wave)));
  const bossKind = BOSS_RUSH_ORDER[clamped - 1];
  if (clamped === 1) {
    return ['mouse', bossKind, 'yarn'];
  }
  if (clamped === 2) {
    return ['yarn', bossKind, 'mouse', 'mouse'];
  }
  if (clamped === 3) {
    return ['mouse', bossKind, 'yarn', 'elite_mouse'];
  }
  if (clamped === 4) {
    return ['yarn', bossKind, 'elite_mouse', 'elite_yarn'];
  }
  if (clamped === 5) {
    return ['yarn', bossKind, 'elite_mouse', 'elite_yarn', 'robovac'];
  }
  return ['yarn', bossKind, 'elite_mouse', 'elite_yarn', 'robovac', 'mouse'];
}

/** 最优强化词条摘要项 */
export interface TopUpgradeSummary {
  id: UpgradeId;
  name: string;
  stacks: number;
  iconIndex: number;
  accentColor: string;
  rarity: 'common' | 'rare';
}

/** 综合战斗评级 */
export type BattleRank = 'S+' | 'S' | 'A' | 'B' | 'C';

/** 完整局内战斗简报快照 */
export interface BattleReport {
  mode: GameMode;
  modeName: string;
  victory: boolean;
  durationSec: number;
  formattedDuration: string;
  haruDamage: number;
  chuyiDamage: number;
  totalDamage: number;
  haruSharePct: number;
  chuyiSharePct: number;
  mvpCat: CatId;
  dodgeAttempts: number;
  perfectDodges: number;
  perfectDodgeRatePct: number;
  damageTaken: number;
  shieldBlocks: number;
  crits: number;
  chargeAttacks: number;
  duoUlts: number;
  maxSingleHit: number;
  maxSingleHitCat: CatId;
  topUpgrades: TopUpgradeSummary[];
  activeSynergies: SynergyDef[];
  rank: BattleRank;
  rankColor: string;
  /** 可选：每日随机种子挑战元数据 */
  dailyDateKey?: string;
  dailySeedCode?: string;
  dailyBiasName?: string;
  /** 可选：本局锁定的进阶 Boss 挑战词缀快照 */
  affixes?: BossAffixId[];
}

/** 计算单局综合评级（S+ / S / A / B / C） */
export function computeBattleRank(params: {
  mode: GameMode;
  victory: boolean;
  wave: number;
  maxCombo: number;
  perfectDodgeRatePct: number;
  synergyCount: number;
  damageTaken: number;
}): { rank: BattleRank; color: string } {
  let pts = 0;
  if (params.victory) pts += 45;
  else if (params.mode === 'endless') {
    pts += Math.min(40, params.wave * 3.5);
  } else if (params.mode === 'sprint10' || params.mode === 'daily') {
    pts += Math.min(34, params.wave * 3.4);
  } else {
    pts += Math.min(30, (params.wave - 1) * 9.5);
  }
  pts += Math.min(20, params.maxCombo * 0.65);
  pts += Math.min(18, params.perfectDodgeRatePct * 0.45);
  pts += Math.min(14, params.synergyCount * 7);
  if (params.damageTaken === 0 && params.wave >= 2) pts += 12;
  else if (params.damageTaken <= 40 && params.victory) pts += 8;

  if (pts >= 88) return { rank: 'S+', color: '#FFF07C' };
  if (pts >= 72) return { rank: 'S', color: '#FFD166' };
  if (pts >= 52) return { rank: 'A', color: '#7CEEFF' };
  if (pts >= 32) return { rank: 'B', color: '#9BE888' };
  return { rank: 'C', color: '#C8D0DA' };
}

/** 构建局内战斗简报（保证双猫伤害占比之和严格等于 100% 当总伤 > 0） */
export function buildBattleReport(state: GameState): BattleReport {
  const rs = state.runStats;
  const haruDamage = Math.max(0, Math.round(rs.damageByCat.haru));
  const chuyiDamage = Math.max(0, Math.round(rs.damageByCat.chuyi));
  const totalDamage = haruDamage + chuyiDamage;

  let haruSharePct = 0;
  let chuyiSharePct = 0;
  if (totalDamage > 0) {
    haruSharePct = Math.round((haruDamage / totalDamage) * 100);
    chuyiSharePct = 100 - haruSharePct;
  }

  const mvpCat: CatId =
    totalDamage === 0
      ? state.selectedStartCat
      : haruDamage >= chuyiDamage
        ? 'haru'
        : 'chuyi';

  const dodgeAttempts = Math.max(0, rs.dodgeAttempts);
  const perfectDodges = Math.max(0, state.perfectDodges);
  const perfectDodgeRatePct =
    dodgeAttempts > 0 ? Math.min(100, Math.round((perfectDodges / dodgeAttempts) * 100)) : 0;

  // 按叠加层数降序 + 稀有词条优先，截取前 4 项作为最优词条摘要
  const topUpgrades: TopUpgradeSummary[] = UPGRADE_LIST
    .map((def) => ({ def, stacks: state.upgrades[def.id] ?? 0 }))
    .filter((entry) => entry.stacks > 0)
    .sort((a, b) => {
      if (b.stacks !== a.stacks) return b.stacks - a.stacks;
      if (a.def.rarity !== b.def.rarity) return a.def.rarity === 'rare' ? -1 : 1;
      return a.def.iconIndex - b.def.iconIndex;
    })
    .slice(0, 4)
    .map(({ def, stacks }) => ({
      id: def.id,
      name: def.name,
      stacks,
      iconIndex: def.iconIndex,
      accentColor: def.accentColor,
      rarity: def.rarity,
    }));

  const activeSynergies = getActiveSynergies(state.upgrades);
  const { rank, color } = computeBattleRank({
    mode: state.mode,
    victory: state.victory,
    wave: state.wave,
    maxCombo: state.maxCombo,
    perfectDodgeRatePct,
    synergyCount: activeSynergies.length,
    damageTaken: rs.damageTaken,
  });

  return {
    mode: state.mode,
    modeName: GAME_MODE_DEFS[state.mode].name,
    victory: state.victory,
    durationSec: state.runDuration,
    formattedDuration: formatDuration(state.runDuration),
    haruDamage,
    chuyiDamage,
    totalDamage,
    haruSharePct,
    chuyiSharePct,
    mvpCat,
    dodgeAttempts,
    perfectDodges,
    perfectDodgeRatePct,
    damageTaken: Math.max(0, Math.round(rs.damageTaken)),
    shieldBlocks: Math.max(0, rs.shieldBlocks),
    crits: Math.max(0, rs.crits),
    chargeAttacks: Math.max(0, rs.chargeAttacks),
    duoUlts: Math.max(0, rs.duoUlts),
    maxSingleHit: Math.max(0, Math.round(rs.maxSingleHit)),
    maxSingleHitCat: rs.maxSingleHitCat,
    topUpgrades,
    activeSynergies,
    rank,
    rankColor: color,
    ...(state.mode === 'daily' && state.dailyConfig
      ? {
          dailyDateKey: state.dailyConfig.dateKey,
          dailySeedCode: state.dailyConfig.seedCode,
          dailyBiasName: state.dailyConfig.biasName,
        }
      : {}),
    ...(state.activeAffixes.length > 0 ? { affixes: normalizeBossAffixes(state.activeAffixes) } : {}),
  };
}

const VALID_RANKS: readonly BattleRank[] = ['S+', 'S', 'A', 'B', 'C'] as const;

/** 格式化历史战报时间戳（MM/DD HH:MM；纯模拟未填时间戳时返回空串） */
export function formatHistoryTime(timestampMs: number): string {
  if (!Number.isFinite(timestampMs) || timestampMs <= 0) return '';
  const d = new Date(timestampMs);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${mm}/${dd} ${hh}:${mi}`;
}

/** 从当前结算态生成单条可序列化的历史战报快照 */
export function createBattleHistoryEntry(
  state: GameState,
  report: BattleReport,
  id: number,
  endedAt = 0,
): BattleHistoryEntry {
  const modeDef = GAME_MODE_DEFS[state.mode];
  const microKind = state.micro.active ? state.micro.kind : null;
  const microDef = microKind ? MICRO_CHALLENGE_DEFS[microKind] : null;
  const microBossKind = microKind === 'boss_echo' ? state.micro.bossKind ?? undefined : undefined;
  const microLabel =
    microKind === 'boss_echo' && microBossKind
      ? `${BOSS_CODEX_DEFS[microBossKind].codeName} 残影`
      : microKind === 'daily_bounty' && state.micro.bountyContract
        ? state.micro.bountyContract.title
        : undefined;
  const microStars = microKind ? state.micro.earnedStars : undefined;
  return {
    id,
    endedAt,
    mode: state.mode,
    modeName: microDef ? microDef.shortName : modeDef.name,
    arenaTheme: state.arenaTheme,
    victory: report.victory,
    wave: state.wave,
    maxWaves: microKind === 'boss_echo' ? 1 : microKind === 'daily_bounty' ? 2 : modeDef.maxWaves,
    score: Math.max(0, Math.round(state.score)),
    maxCombo: Math.max(0, Math.floor(state.maxCombo)),
    kills: Math.max(0, Math.floor(state.kills)),
    durationSec: Math.max(0, Math.round(report.durationSec * 100) / 100),
    formattedDuration: report.formattedDuration,
    rank: report.rank,
    rankColor: report.rankColor,
    haruDamage: report.haruDamage,
    chuyiDamage: report.chuyiDamage,
    totalDamage: report.totalDamage,
    haruSharePct: report.haruSharePct,
    chuyiSharePct: report.chuyiSharePct,
    mvpCat: report.mvpCat,
    haruSkin: state.meta.equippedHaruSkin,
    chuyiSkin: state.meta.equippedChuyiSkin,
    perfectDodges: report.perfectDodges,
    dodgeAttempts: report.dodgeAttempts,
    perfectDodgeRatePct: report.perfectDodgeRatePct,
    damageTaken: report.damageTaken,
    shieldBlocks: report.shieldBlocks,
    crits: report.crits,
    maxSingleHit: report.maxSingleHit,
    chargeAttacks: report.chargeAttacks,
    duoUlts: report.duoUlts,
    cansEarned: Math.max(0, Math.floor(state.runCansEarned)),
    topUpgrades: report.topUpgrades.map((u) => ({ ...u })),
    activeSynergies: report.activeSynergies.map((s) => ({
      id: s.id,
      name: s.name,
      accentColor: s.accentColor,
    })),
    ...(report.dailyDateKey ? { dailyDateKey: report.dailyDateKey } : {}),
    ...(report.dailySeedCode ? { dailySeedCode: report.dailySeedCode } : {}),
    ...(report.dailyBiasName ? { dailyBiasName: report.dailyBiasName } : {}),
    ...(microKind ? { microKind } : {}),
    ...(microBossKind ? { microBossKind } : {}),
    ...(microLabel ? { microLabel } : {}),
    ...(microStars !== undefined ? { microStars } : {}),
    ...(report.affixes && report.affixes.length > 0 ? { affixes: normalizeBossAffixes(report.affixes) } : {}),
    equippedTitle: state.meta.equippedTitle,
    haruAccessories: { ...state.meta.equippedHaruAccessories },
    chuyiAccessories: { ...state.meta.equippedChuyiAccessories },
    nestDecor: state.meta.equippedNest,
    ...(state.meta.displayedToybox.length > 0
      ? { displayedToybox: [...state.meta.displayedToybox] }
      : {}),
    polaroidFrame: state.meta.polaroidFrame,
    polaroidStickers: state.meta.polaroidStickers,
  };
}

/** 生成分享战报卡片 PNG 的安全下载文件名（不含特殊字符） */
export function formatShareCardFilename(entry: Pick<BattleHistoryEntry, 'mode' | 'rank' | 'score' | 'dailyDateKey' | 'victory'>): string {
  const outcome = entry.victory ? 'win' : 'run';
  const rankTag = entry.rank.replace('+', 'plus').toLowerCase();
  const datePart = entry.dailyDateKey ? `-${entry.dailyDateKey.replace(/-/g, '')}` : '';
  return `meow-arena-${entry.mode}${datePart}-${outcome}-${rankTag}-${Math.max(0, Math.round(entry.score))}.png`;
}

/** 将最新战报置顶并裁剪为最多 maxEntries 条（默认最近 5 局） */
export function appendBattleHistory(
  history: readonly BattleHistoryEntry[],
  entry: BattleHistoryEntry,
  maxEntries = MAX_BATTLE_HISTORY,
): BattleHistoryEntry[] {
  const limit = Math.max(1, Math.floor(maxEntries));
  return [entry, ...history].slice(0, limit);
}

/** 规范化外部读取的历史战斗简报列表（防止 localStorage 脏数据崩溃） */
export function normalizeBattleHistory(raw: unknown, maxEntries = MAX_BATTLE_HISTORY): BattleHistoryEntry[] {
  if (!Array.isArray(raw)) return [];
  const limit = Math.max(1, Math.floor(maxEntries));
  const validSynIds = new Set<SynergyId>(SYNERGY_LIST.map((s) => s.id));
  const nonNegInt = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
  const nonNegFloat = (v: unknown) =>
    typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(v * 100) / 100 : 0;

  const out: BattleHistoryEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Partial<BattleHistoryEntry>;
    const mode: GameMode = GAME_MODE_ORDER.includes(rec.mode as GameMode) ? (rec.mode as GameMode) : 'endless';
    const modeDef = GAME_MODE_DEFS[mode];
    const arenaTheme: ArenaThemeId = ARENA_THEME_ORDER.includes(rec.arenaTheme as ArenaThemeId)
      ? (rec.arenaTheme as ArenaThemeId)
      : 'living';
    const rank: BattleRank = VALID_RANKS.includes(rec.rank as BattleRank) ? (rec.rank as BattleRank) : 'C';
    const haruDamage = nonNegInt(rec.haruDamage);
    const chuyiDamage = nonNegInt(rec.chuyiDamage);
    const totalDamage = haruDamage + chuyiDamage;
    const haruSharePct = totalDamage > 0 ? Math.round((haruDamage / totalDamage) * 100) : 0;
    const chuyiSharePct = totalDamage > 0 ? 100 - haruSharePct : 0;
    const durationSec = nonNegFloat(rec.durationSec);
    const haruSkin: HaruSkinId = HARU_SKIN_ORDER.includes(rec.haruSkin as HaruSkinId)
      ? (rec.haruSkin as HaruSkinId)
      : 'classic';
    const chuyiSkin: ChuyiSkinId = CHUYI_SKIN_ORDER.includes(rec.chuyiSkin as ChuyiSkinId)
      ? (rec.chuyiSkin as ChuyiSkinId)
      : 'classic';
    const mvpCat: CatId = rec.mvpCat === 'chuyi' ? 'chuyi' : 'haru';
    const dodgeAttempts = nonNegInt(rec.dodgeAttempts);
    const perfectDodges = nonNegInt(rec.perfectDodges);
    const perfectDodgeRatePct =
      dodgeAttempts > 0 ? Math.min(100, Math.round((perfectDodges / dodgeAttempts) * 100)) : 0;

    const topUpgrades: TopUpgradeSummary[] = [];
    if (Array.isArray(rec.topUpgrades)) {
      for (const u of rec.topUpgrades) {
        if (!u || typeof u !== 'object') continue;
        const id = (u as Partial<TopUpgradeSummary>).id;
        if (!id || !(id in UPGRADE_DEFS)) continue;
        const def = UPGRADE_DEFS[id];
        topUpgrades.push({
          id,
          name: def.name,
          stacks: Math.max(1, nonNegInt((u as Partial<TopUpgradeSummary>).stacks)),
          iconIndex: def.iconIndex,
          accentColor: def.accentColor,
          rarity: def.rarity,
        });
        if (topUpgrades.length >= 4) break;
      }
    }

    const activeSynergies: BattleHistoryEntry['activeSynergies'] = [];
    if (Array.isArray(rec.activeSynergies)) {
      for (const syn of rec.activeSynergies) {
        if (!syn || typeof syn !== 'object') continue;
        const sid = (syn as { id?: SynergyId }).id;
        if (!sid || !validSynIds.has(sid)) continue;
        const def = SYNERGY_LIST.find((s) => s.id === sid);
        if (!def) continue;
        activeSynergies.push({ id: def.id, name: def.name, accentColor: def.accentColor });
      }
    }

    const rankColorMap: Record<BattleRank, string> = {
      'S+': '#FFF07C',
      S: '#FFD166',
      A: '#7CEEFF',
      B: '#9BE888',
      C: '#C8D0DA',
    };

    const validMicroKind: MicroChallengeId | undefined =
      rec.microKind === 'boss_echo' || rec.microKind === 'daily_bounty' ? rec.microKind : undefined;
    const validMicroBoss: BossKind | undefined =
      validMicroKind === 'boss_echo' && BOSS_CODEX_ORDER.includes(rec.microBossKind as BossKind)
        ? (rec.microBossKind as BossKind)
        : undefined;
    const validMicroStars: 0 | 1 | 2 | 3 | undefined =
      validMicroKind && (rec.microStars === 0 || rec.microStars === 1 || rec.microStars === 2 || rec.microStars === 3)
        ? rec.microStars
        : undefined;
    out.push({
      id: nonNegInt(rec.id) || out.length + 1,
      endedAt: nonNegInt(rec.endedAt),
      mode,
      modeName: validMicroKind ? MICRO_CHALLENGE_DEFS[validMicroKind].shortName : modeDef.name,
      arenaTheme,
      victory: Boolean(rec.victory),
      wave: Math.max(1, nonNegInt(rec.wave)),
      maxWaves:
        validMicroKind === 'boss_echo'
          ? 1
          : validMicroKind === 'daily_bounty'
            ? 2
            : modeDef.maxWaves,
      score: nonNegInt(rec.score),
      maxCombo: nonNegInt(rec.maxCombo),
      kills: nonNegInt(rec.kills),
      durationSec,
      formattedDuration: formatDuration(durationSec),
      rank,
      rankColor: rankColorMap[rank],
      haruDamage,
      chuyiDamage,
      totalDamage,
      haruSharePct,
      chuyiSharePct,
      mvpCat,
      haruSkin,
      chuyiSkin,
      perfectDodges,
      dodgeAttempts,
      perfectDodgeRatePct,
      damageTaken: nonNegInt(rec.damageTaken),
      shieldBlocks: nonNegInt(rec.shieldBlocks),
      crits: nonNegInt(rec.crits),
      maxSingleHit: nonNegInt(rec.maxSingleHit),
      chargeAttacks: nonNegInt(rec.chargeAttacks),
      duoUlts: nonNegInt(rec.duoUlts),
      cansEarned: nonNegInt(rec.cansEarned),
      topUpgrades,
      activeSynergies,
      ...(typeof rec.dailyDateKey === 'string' && rec.dailyDateKey ? { dailyDateKey: rec.dailyDateKey } : {}),
      ...(typeof rec.dailySeedCode === 'string' && rec.dailySeedCode ? { dailySeedCode: rec.dailySeedCode } : {}),
      ...(typeof rec.dailyBiasName === 'string' && rec.dailyBiasName ? { dailyBiasName: rec.dailyBiasName } : {}),
      ...(validMicroKind ? { microKind: validMicroKind } : {}),
      ...(validMicroBoss ? { microBossKind: validMicroBoss } : {}),
      ...(validMicroKind && typeof rec.microLabel === 'string' && rec.microLabel
        ? { microLabel: rec.microLabel.slice(0, 24) }
        : {}),
      ...(validMicroStars !== undefined ? { microStars: validMicroStars } : {}),
      ...(rec.affixes && normalizeBossAffixes(rec.affixes).length > 0
        ? { affixes: normalizeBossAffixes(rec.affixes) }
        : {}),
      ...(rec.equippedTitle && TITLE_ORDER.includes(rec.equippedTitle as TitleId)
        ? { equippedTitle: rec.equippedTitle as TitleId }
        : {}),
      ...(rec.haruAccessories
        ? { haruAccessories: normalizeEquippedAccessories(rec.haruAccessories) }
        : {}),
      ...(rec.chuyiAccessories
        ? { chuyiAccessories: normalizeEquippedAccessories(rec.chuyiAccessories) }
        : {}),
      ...(rec.nestDecor && NEST_DECOR_ORDER.includes(rec.nestDecor as NestDecorId)
        ? { nestDecor: rec.nestDecor as NestDecorId }
        : {}),
      ...(Array.isArray(rec.displayedToybox) && rec.displayedToybox.length > 0
        ? {
            displayedToybox: normalizeDisplayedToybox(
              rec.displayedToybox,
              rec.displayedToybox as ToyboxItemId[],
            ),
          }
        : {}),
      ...(rec.polaroidFrame ? { polaroidFrame: normalizePolaroidFrame(rec.polaroidFrame) } : {}),
      ...(typeof rec.polaroidStickers === 'boolean'
        ? { polaroidStickers: rec.polaroidStickers }
        : {}),
    });
    if (out.length >= limit) break;
  }
  return out;
}

/** 计算历史战报签名（供主循环按需持久化至 localStorage） */
export function getBattleHistorySignature(history: readonly BattleHistoryEntry[]): string {
  return history
    .map(
      (e) =>
        `${e.id}:${e.mode}:${e.victory ? 1 : 0}:${e.score}:${e.wave}:${e.cansEarned}:${(e.affixes ?? []).join('.')}${e.microKind ? `:${e.microKind}` : ''}`,
    )
    .join('|');
}

/** 战绩列表与对比曲线图多模式筛选条件 */
export type HistoryFilterMode = 'all' | GameMode | 'micro';

/** 多模式筛选按钮固定展示顺序 */
export const HISTORY_FILTER_ORDER: readonly HistoryFilterMode[] = [
  'all',
  'endless',
  'sprint10',
  'boss_rush',
  'daily',
  'micro',
] as const;

/** 多模式筛选短标签 */
export const HISTORY_FILTER_LABELS: Record<HistoryFilterMode, string> = {
  all: '全部',
  endless: '无尽',
  sprint10: '十波',
  boss_rush: '连战',
  daily: '每日',
  micro: '微挑战',
};

/** 判断单条战报是否命中当前模式筛选器（微挑战单独归类，不混入常规十波/连战） */
export function matchesHistoryFilter(
  entry: BattleHistoryEntry,
  filter: HistoryFilterMode,
): boolean {
  if (filter === 'all') return true;
  if (filter === 'micro') return Boolean(entry.microKind);
  return !entry.microKind && entry.mode === filter;
}

/** 按模式筛选历史战报列表（保持原新→旧顺序） */
export function filterBattleHistory(
  history: readonly BattleHistoryEntry[],
  filter: HistoryFilterMode,
): BattleHistoryEntry[] {
  if (filter === 'all') return [...history];
  return history.filter((entry) => matchesHistoryFilter(entry, filter));
}

/** 统计各个筛选模式下的战报数量 */
export function countHistoryByFilter(
  history: readonly BattleHistoryEntry[],
): Record<HistoryFilterMode, number> {
  const counts: Record<HistoryFilterMode, number> = {
    all: history.length,
    endless: 0,
    sprint10: 0,
    boss_rush: 0,
    daily: 0,
    micro: 0,
  };
  for (const e of history) {
    if (e.microKind) {
      counts.micro += 1;
    } else if (e.mode in counts) {
      counts[e.mode] += 1;
    }
  }
  return counts;
}

/** 战绩对比曲线图单点快照（按时间旧 → 新正序排列） */
export interface ComparisonDataPoint {
  index: number;
  label: string;
  modeName: string;
  shortMode: string;
  score: number;
  totalDamage: number;
  haruDamage: number;
  chuyiDamage: number;
  dodgeRatePct: number;
  victory: boolean;
  rank: BattleRank;
  rankColor: string;
  affixCount: number;
  affixes: BossAffixId[];
  waveLabel: string;
}

/** 战绩对比曲线图统计摘要 */
export interface HistoryComparisonStats {
  /** 时间正序（旧 → 新）数据点 */
  points: ComparisonDataPoint[];
  runCount: number;
  bestScore: number;
  avgScore: number;
  latestScore: number;
  /** 最新一局相对最早一局的得分变化百分比（仅 ≥ 2 局且首局分 > 0 时有效） */
  scoreDeltaPct: number | null;
  peakDamage: number;
  avgDodgeRatePct: number;
  winCount: number;
  affixRunCount: number;
  totalHaruDamage: number;
  totalChuyiDamage: number;
  overallHaruPct: number;
  overallChuyiPct: number;
}

/** 将倒序历史战报聚合为时间正序的战绩对比曲线数据（零 DOM 依赖） */
export function buildHistoryComparisonStats(
  history: readonly BattleHistoryEntry[],
): HistoryComparisonStats {
  // 历史记录默认按新 → 旧存放，曲线图需反转为旧 → 新展示进步轨迹
  const chronological = [...history].reverse();
  const points: ComparisonDataPoint[] = chronological.map((e, i) => {
    const waveLabel = e.maxWaves > 0 ? `${Math.min(e.wave, e.maxWaves)}/${e.maxWaves}` : `W${e.wave}`;
    const affixes = normalizeBossAffixes(e.affixes);
    return {
      index: i + 1,
      label: `#${i + 1}`,
      modeName: e.modeName,
      shortMode: e.microKind
        ? e.microKind === 'boss_echo'
          ? '残影'
          : '悬赏'
        : GAME_MODE_DEFS[e.mode].shortName,
      score: Math.max(0, Math.round(e.score)),
      totalDamage: Math.max(0, Math.round(e.totalDamage)),
      haruDamage: Math.max(0, Math.round(e.haruDamage)),
      chuyiDamage: Math.max(0, Math.round(e.chuyiDamage)),
      dodgeRatePct: Math.max(0, Math.min(100, Math.round(e.perfectDodgeRatePct))),
      victory: Boolean(e.victory),
      rank: e.rank,
      rankColor: e.rankColor,
      affixCount: affixes.length,
      affixes,
      waveLabel,
    };
  });

  if (points.length === 0) {
    return {
      points: [],
      runCount: 0,
      bestScore: 0,
      avgScore: 0,
      latestScore: 0,
      scoreDeltaPct: null,
      peakDamage: 0,
      avgDodgeRatePct: 0,
      winCount: 0,
      affixRunCount: 0,
      totalHaruDamage: 0,
      totalChuyiDamage: 0,
      overallHaruPct: 50,
      overallChuyiPct: 50,
    };
  }

  let bestScore = 0;
  let sumScore = 0;
  let peakDamage = 0;
  let sumDodge = 0;
  let winCount = 0;
  let affixRunCount = 0;
  let totalHaruDamage = 0;
  let totalChuyiDamage = 0;

  for (const pt of points) {
    if (pt.score > bestScore) bestScore = pt.score;
    sumScore += pt.score;
    if (pt.totalDamage > peakDamage) peakDamage = pt.totalDamage;
    sumDodge += pt.dodgeRatePct;
    if (pt.victory) winCount += 1;
    if (pt.affixCount > 0) affixRunCount += 1;
    totalHaruDamage += pt.haruDamage;
    totalChuyiDamage += pt.chuyiDamage;
  }

  const firstScore = points[0].score;
  const latestScore = points[points.length - 1].score;
  const scoreDeltaPct =
    points.length >= 2 && firstScore > 0
      ? Math.round(((latestScore - firstScore) / firstScore) * 100)
      : null;

  const combinedDmg = totalHaruDamage + totalChuyiDamage;
  const overallHaruPct = combinedDmg > 0 ? Math.round((totalHaruDamage / combinedDmg) * 100) : 50;
  const overallChuyiPct = combinedDmg > 0 ? 100 - overallHaruPct : 50;

  return {
    points,
    runCount: points.length,
    bestScore,
    avgScore: Math.round(sumScore / points.length),
    latestScore,
    scoreDeltaPct,
    peakDamage,
    avgDodgeRatePct: Math.round(sumDodge / points.length),
    winCount,
    affixRunCount,
    totalHaruDamage,
    totalChuyiDamage,
    overallHaruPct,
    overallChuyiPct,
  };
}

/** 生成战绩对比曲线图 PNG 的安全下载文件名（向后兼容未传 filterMode 的默认命名） */
export function formatComparisonChartFilename(
  runCount: number,
  dateTag?: string,
  filterMode?: HistoryFilterMode,
): string {
  const safeCount = Math.max(1, Math.min(99, Math.floor(runCount)));
  const cleanDate = dateTag ? dateTag.replace(/[^0-9]/g, '').slice(0, 8) : '';
  const filterSlug = filterMode && filterMode !== 'all' ? `-${filterMode}` : '';
  return cleanDate
    ? `meow-arena-compare${filterSlug}-${safeCount}runs-${cleanDate}.png`
    : `meow-arena-compare${filterSlug}-${safeCount}runs.png`;
}

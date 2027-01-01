/**
 * 《喵星竞技场（Meow Arena）》游戏模式配置、挑战纪录与局内战斗简报纯函数模块
 * 严格零 DOM / Canvas 依赖，供模拟层、渲染层、UI 覆盖层与 Vitest 测试共用。
 */

import type {
  BossKind,
  CatId,
  EnemyKind,
  GameMode,
  GameState,
  ModeRecords,
  RunStats,
  UpgradeId,
} from './types';
import { getActiveSynergies, type SynergyDef, UPGRADE_LIST } from './upgrades';

/** 挑战模式纪录本地持久化键名 */
export const MODE_STORAGE_KEY = 'meow-arena-modes-v1';

/** 三大模式展示顺序 */
export const GAME_MODE_ORDER: readonly GameMode[] = ['endless', 'sprint10', 'boss_rush'] as const;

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
  /** 图标索引（对应 mode_icons_sheet.png 48×16 三枚 16×16 像素图标） */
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
    desc: '经典无限波次生存，每 5 波交替迎战三大 Boss 与切换场景',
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
    desc: '连续决战 MK-V → G-IX → 机械狗王 K-9，每胜双连选强化并满状态接力 (+40罐)',
    maxWaves: 3,
    clearCanBonus: 40,
    iconIndex: 2,
    accentColor: '#FF7A6E',
    upgradePicksPerClear: 2,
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
    return `连战 · ${Math.min(wave, 3)}/3`;
  }
  return `${themeShort} · W${wave}`;
}

/** Boss 连战三场压轴顺序 */
export const BOSS_RUSH_ORDER: readonly BossKind[] = [
  'boss_robovac',
  'boss_vacuum_golem',
  'boss_mecha_hound',
] as const;

/** Boss 连战单波对应标准波次缩放阶数（复用 computeEnemyWaveStats 单源真理） */
export function getBossRushEffectiveWave(wave: number): number {
  const clamped = Math.max(1, Math.min(3, Math.floor(wave)));
  return clamped * 5;
}

/** 生成 Boss 连战指定场次的敌人队列（紧凑直击 Boss 决战） */
export function buildBossRushQueue(wave: number): EnemyKind[] {
  const clamped = Math.max(1, Math.min(3, Math.floor(wave)));
  const bossKind = BOSS_RUSH_ORDER[clamped - 1];
  if (clamped === 1) {
    return ['mouse', bossKind, 'yarn'];
  }
  if (clamped === 2) {
    return ['yarn', bossKind, 'mouse', 'mouse'];
  }
  return ['mouse', bossKind, 'yarn', 'elite_mouse'];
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
  } else if (params.mode === 'sprint10') {
    pts += Math.min(34, params.wave * 3.4);
  } else {
    pts += Math.min(30, (params.wave - 1) * 12);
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
  };
}

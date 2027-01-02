/**
 * 《喵星竞技场（Meow Arena）》无尽守护「巡礼周目词缀 / 高波次双 Boss 同屏试炼」纯逻辑模块
 *
 * 严格保持零 DOM / Canvas 依赖，供模拟层、渲染层、UI 覆盖层与 Vitest 单元测试共用。
 * 仅在常规「无尽守护（endless）」模式激活（极速十波/Boss连战/每日/道场/自定义房/微挑战保持静默）：
 * - `tourLoopAffix`（巡礼周目词缀）：开启后 W1 起激活周目 I，每完成一轮 6 主题（30 波）自动升一阶（最高 V）；
 *   随换景/Boss 周期在四大特色周目词缀间轮换（疾潮 / 铁甲 / 连击沸腾 / 鎏金回响），并附带丰厚高风险高回报。
 * - `dualBossTrial`（高波次双 Boss 同屏试炼）：开启后自 W10 起每 5 波 Boss 战自动同屏登场两位不同主题 Boss
 *   （各自 72% 血量、88% 伤害，先击破一只触发「孤王怒吼!」清弹反打窗与小幅提速，整波享 ×1.35 积分与双份罐头/图鉴回报）。
 * - 独立 localStorage 键持久化，绝不污染最高分、模式纪录与既有基线数值曲线。
 */

import { ARENA_THEME_ORDER } from './arena';
import type { BossKind, EnemyKind } from './types';

/** 无尽守护试炼开关独立持久化键名 */
export const ENDLESS_TRIAL_STORAGE_KEY = 'meow-arena-endless-trial-v1';

/** 巡礼周目词缀标识（4 种特色轮换词缀） */
export type TourLoopAffixId = 'swift_tide' | 'iron_carapace' | 'combo_surge' | 'gilded_echo';

/** 四大周目词缀固定轮换顺序 */
export const TOUR_LOOP_AFFIX_ORDER: readonly TourLoopAffixId[] = [
  'swift_tide',
  'iron_carapace',
  'combo_surge',
  'gilded_echo',
] as const;

/** 单个周目词缀静态定义（均为鲜明风格化高回报，严控高周目伤害封顶） */
export interface TourLoopAffixDef {
  id: TourLoopAffixId;
  name: string;
  shortName: string;
  desc: string;
  accentColor: string;
  borderColor: string;
  /** 击杀与清波得分额外加成比例 */
  scoreBonusPct: number;
  /** 双猫协同槽获取额外加成比例 */
  synergyBonusPct: number;
  /** 连击衰减时间额外延长（秒） */
  comboExpireBonusSec: number;
  /** 精英/Boss 击杀额外猫罐头 */
  extraCanBonus: number;
  /** 清波额外能量回复 */
  waveClearEnergyBonus: number;
  /** 掉落率额外加成（小数） */
  dropChanceBonus: number;
  /** 双倍事件彩蛋额外触发率（小数） */
  doubleEventChanceBonus: number;
}

export const TOUR_LOOP_AFFIX_DEFS: Record<TourLoopAffixId, TourLoopAffixDef> = {
  swift_tide: {
    id: 'swift_tide',
    name: '疾潮',
    shortName: '疾潮',
    desc: '敌移速上升、刷怪微加快；积分 +15% · 协同 +12%',
    accentColor: '#7CEEFF',
    borderColor: '#D6F8FF',
    scoreBonusPct: 0.15,
    synergyBonusPct: 0.12,
    comboExpireBonusSec: 0,
    extraCanBonus: 0,
    waveClearEnergyBonus: 0,
    dropChanceBonus: 0,
    doubleEventChanceBonus: 0,
  },
  iron_carapace: {
    id: 'iron_carapace',
    name: '铁甲',
    shortName: '铁甲',
    desc: '敌血量提升，适合破甲/蓄力连招；精英/Boss +4罐 · 清波 +12能',
    accentColor: '#C2CDD9',
    borderColor: '#F0F5FA',
    scoreBonusPct: 0.12,
    synergyBonusPct: 0,
    comboExpireBonusSec: 0,
    extraCanBonus: 4,
    waveClearEnergyBonus: 12,
    dropChanceBonus: 0,
    doubleEventChanceBonus: 0,
  },
  combo_surge: {
    id: 'combo_surge',
    name: '沸腾',
    shortName: '沸腾',
    desc: '敌伤略升，但连击维持 +0.6s · 积分 +20% · 协同 +15%',
    accentColor: '#FF9E66',
    borderColor: '#FFE0C2',
    scoreBonusPct: 0.2,
    synergyBonusPct: 0.15,
    comboExpireBonusSec: 0.6,
    extraCanBonus: 0,
    waveClearEnergyBonus: 0,
    dropChanceBonus: 0,
    doubleEventChanceBonus: 0,
  },
  gilded_echo: {
    id: 'gilded_echo',
    name: '鎏金',
    shortName: '鎏金',
    desc: '敌弹速微升，掉落率 +10% · 双倍事件概率 +18% · 积分 +15%',
    accentColor: '#FFE066',
    borderColor: '#FFF3BD',
    scoreBonusPct: 0.15,
    synergyBonusPct: 0.08,
    comboExpireBonusSec: 0,
    extraCanBonus: 2,
    waveClearEnergyBonus: 0,
    dropChanceBonus: 0.1,
    doubleEventChanceBonus: 0.18,
  },
};

/** 罗马数字周目标签（最高封顶 V 周目） */
const ROMAN_LOOPS = ['I', 'II', 'III', 'IV', 'V'] as const;

/** 无尽守护 Boss 六位固定轮换顺序（与 buildWaveQueue W5..W30 严格 1:1 对齐） */
const ENDLESS_BOSS_ORDER: readonly BossKind[] = [
  'boss_robovac',
  'boss_vacuum_golem',
  'boss_mecha_hound',
  'boss_nighthawk_drone',
  'boss_espresso_titan',
  'boss_onsen_tanuki',
] as const;

/** 高波次双 Boss 试炼核心单源常量 */
export const DUAL_BOSS_TRIAL_MODS = {
  /** 双 Boss 试炼开始生效的最低波次（W5 保留单 Boss 热身叠卡，W10 起双王同屏） */
  minWave: 10,
  /** 每只 Boss 血量缩放（合计 144% 血池，爽快可打） */
  hpRatio: 0.72,
  /** 每只 Boss 伤害缩放（降低双线失误猝死率） */
  damageRatio: 0.88,
  /** 先击破其中一只后，剩余孤王提速比例 */
  survivorEnrageSpeedMult: 1.08,
  /** 双 Boss 波击杀与清波额外积分倍率 */
  scoreMult: 1.35,
  /** 双 Boss 波同屏敌方上限宽容加成 */
  maxActiveBonus: 2,
  /** 左右双 Boss 对称入场坐标 X */
  leftSpawnX: 152,
  rightSpawnX: 328,
} as const;

/** 巡礼周目每轮波次数（6 主题 × 5 波 = 30 波） */
export const WAVES_PER_TOUR_LOOP = ARENA_THEME_ORDER.length * 5;

/** 巡礼周目最高阶数封顶 */
export const MAX_TOUR_LOOP_LEVEL = 5;

/** 玩家可持久化的试炼开关偏好 */
export interface EndlessTrialConfig {
  /** 巡礼周目词缀开关（默认关闭，不改变基线平衡） */
  tourLoopAffix: boolean;
  /** 高波次双 Boss 同屏试炼开关（默认关闭） */
  dualBossTrial: boolean;
}

/** 局内运行时无尽守护试炼状态（开局快照锁定，避免局内切换污染战报） */
export interface EndlessTrialState {
  /** 标题页/偏好层勾选：是否启用巡礼周目词缀 */
  tourLoopEnabled: boolean;
  /** 标题页/偏好层勾选：是否启用高波次双 Boss 试炼 */
  dualBossEnabled: boolean;
  /** 当前对局锁定快照：本局是否启用巡礼周目词缀 */
  activeTourLoop: boolean;
  /** 当前对局锁定快照：本局是否启用高波次双 Boss 试炼 */
  activeDualBoss: boolean;
  /** 当前波次周目阶数（0 表示未激活，1..5 对应 I..V 周目） */
  loopLevel: number;
  /** 本局经历的最高周目阶数（用于结算战报） */
  peakLoopLevel: number;
  /** 当前激活的周目词缀（null 表示未激活） */
  currentAffix: TourLoopAffixId | null;
  /** 本波是否已生成双 Boss 阵容 */
  dualBossWaveActive: boolean;
  /** 本局已成功击败的双 Boss 试炼波次数 */
  dualBossWavesCleared: number;
  /** 当前双 Boss 波是否已经触发过「孤王怒吼!」 */
  survivorEnraged: boolean;
}

/** 当前波次合并计算后的周目词缀实时数值修正包 */
export interface EndlessTrialMods {
  active: boolean;
  loopLevel: number;
  affixId: TourLoopAffixId | null;
  enemyHpMult: number;
  enemySpeedMult: number;
  enemyDamageMult: number;
  orbSpeedMult: number;
  spawnIntervalMult: number;
  scoreMult: number;
  synergyGainMult: number;
  comboExpireBonusSec: number;
  extraCanBonus: number;
  waveClearEnergyBonus: number;
  dropChanceBonus: number;
  doubleEventChanceBonus: number;
}

/** 中性无加成修正快照（未启用时严格返回全 1 / 全 0） */
export const NEUTRAL_ENDLESS_TRIAL_MODS: EndlessTrialMods = {
  active: false,
  loopLevel: 0,
  affixId: null,
  enemyHpMult: 1,
  enemySpeedMult: 1,
  enemyDamageMult: 1,
  orbSpeedMult: 1,
  spawnIntervalMult: 1,
  scoreMult: 1,
  synergyGainMult: 1,
  comboExpireBonusSec: 0,
  extraCanBonus: 0,
  waveClearEnergyBonus: 0,
  dropChanceBonus: 0,
  doubleEventChanceBonus: 0,
};

/** 创建默认静默试炼状态（所有开关默认关闭） */
export function createInitialEndlessTrialState(): EndlessTrialState {
  return {
    tourLoopEnabled: false,
    dualBossEnabled: false,
    activeTourLoop: false,
    activeDualBoss: false,
    loopLevel: 0,
    peakLoopLevel: 0,
    currentAffix: null,
    dualBossWaveActive: false,
    dualBossWavesCleared: 0,
    survivorEnraged: false,
  };
}

/** 规范化外部读取的试炼开关偏好（防御坏数据） */
export function normalizeEndlessTrialConfig(raw: unknown): EndlessTrialConfig {
  if (!raw || typeof raw !== 'object') {
    return { tourLoopAffix: false, dualBossTrial: false };
  }
  const obj = raw as Partial<EndlessTrialConfig>;
  return {
    tourLoopAffix: Boolean(obj.tourLoopAffix),
    dualBossTrial: Boolean(obj.dualBossTrial),
  };
}

/** 获取试炼开关偏好稳定签名（供渲染脏检查与落盘使用） */
export function getEndlessTrialSignature(trial: EndlessTrialState): string {
  return [
    trial.tourLoopEnabled ? 1 : 0,
    trial.dualBossEnabled ? 1 : 0,
    trial.activeTourLoop ? 1 : 0,
    trial.activeDualBoss ? 1 : 0,
    trial.loopLevel,
    trial.currentAffix ?? '',
    trial.dualBossWaveActive ? 1 : 0,
    trial.dualBossWavesCleared,
  ].join(':');
}

/** 格式化周目罗马数字（1..5 -> I..V） */
export function formatTourLoopRoman(level: number): string {
  if (level <= 0) return '';
  const idx = Math.min(ROMAN_LOOPS.length - 1, Math.max(0, Math.floor(level) - 1));
  return ROMAN_LOOPS[idx];
}

/** 根据当前波次计算周目阶数（开启开关时 W1..W30 为 I 周目，W31..W60 为 II 周目，封顶 V） */
export function computeTourLoopLevel(wave: number, active: boolean): number {
  if (!active) return 0;
  const safeWave = Math.max(1, Math.floor(wave));
  const raw = 1 + Math.floor((safeWave - 1) / WAVES_PER_TOUR_LOOP);
  return Math.min(MAX_TOUR_LOOP_LEVEL, raw);
}

/** 根据当前波次按每 5 波换景轮转一项周目词缀 */
export function resolveTourLoopAffixForWave(wave: number, active: boolean): TourLoopAffixId | null {
  if (!active) return null;
  const safeWave = Math.max(1, Math.floor(wave));
  const actIndex = Math.floor((safeWave - 1) / 5);
  return TOUR_LOOP_AFFIX_ORDER[actIndex % TOUR_LOOP_AFFIX_ORDER.length];
}

/** 同步试炼状态至指定波次（仅在常规无尽守护开局或换波时调用） */
export function syncEndlessTrialForWave(trial: EndlessTrialState, wave: number): {
  loopLevelUp: boolean;
  affixChanged: boolean;
} {
  const prevLevel = trial.loopLevel;
  const prevAffix = trial.currentAffix;
  if (trial.activeTourLoop) {
    const nextLevel = computeTourLoopLevel(wave, true);
    const nextAffix = resolveTourLoopAffixForWave(wave, true);
    trial.loopLevel = nextLevel;
    trial.peakLoopLevel = Math.max(trial.peakLoopLevel, nextLevel);
    trial.currentAffix = nextAffix;
    return {
      loopLevelUp: prevLevel > 0 && nextLevel > prevLevel,
      affixChanged: prevAffix !== null && nextAffix !== prevAffix,
    };
  }
  trial.loopLevel = 0;
  trial.currentAffix = null;
  return { loopLevelUp: false, affixChanged: false };
}

/** 判断指定波次是否激活「双 Boss 同屏试炼」 */
export function isDualBossWave(wave: number, activeDualBoss: boolean): boolean {
  if (!activeDualBoss) return false;
  const safeWave = Math.floor(wave);
  return safeWave >= DUAL_BOSS_TRIAL_MODS.minWave && safeWave % 5 === 0;
}

/** 获取指定波次的双 Boss 搭档 Boss（与主 Boss 严格异种，取上一主题对应 Boss 形成色彩互补） */
export function pickDualBossPartner(wave: number, primaryBoss: BossKind): BossKind {
  const bossTier = Math.max(1, Math.floor(Math.max(1, wave) / 5));
  const primarySlot = (bossTier - 1) % ENDLESS_BOSS_ORDER.length;
  const primaryIdx = ENDLESS_BOSS_ORDER.indexOf(primaryBoss);
  const baseIdx = primaryIdx >= 0 ? primaryIdx : primarySlot;
  // 取相差 3 阶的对角主题搭档（如 MK-V↔O-IV、G-IX↔E-X、K-9↔T-VI），辨识度最高
  const partnerIdx = (baseIdx + 3) % ENDLESS_BOSS_ORDER.length;
  return ENDLESS_BOSS_ORDER[partnerIdx];
}

/** 将双 Boss 试炼应用到波次刷怪队列（主 Boss 紧随一名对角搭档 Boss 入场） */
export function applyDualBossToQueue(
  queue: readonly EnemyKind[],
  wave: number,
  activeDualBoss: boolean,
): { queue: EnemyKind[]; activated: boolean; partnerBoss: BossKind | null } {
  const out = [...queue];
  if (!isDualBossWave(wave, activeDualBoss)) {
    return { queue: out, activated: false, partnerBoss: null };
  }
  const bossIdx = out.findIndex((k) => ENDLESS_BOSS_ORDER.includes(k as BossKind));
  if (bossIdx < 0) {
    return { queue: out, activated: false, partnerBoss: null };
  }
  const primaryBoss = out[bossIdx] as BossKind;
  const partnerBoss = pickDualBossPartner(wave, primaryBoss);
  out.splice(bossIdx + 1, 0, partnerBoss);
  return { queue: out, activated: true, partnerBoss };
}

/** 根据当前激活的周目阶数与词缀计算实时战斗修正（未激活严格返回全中性） */
export function computeEndlessTrialMods(trial: EndlessTrialState): EndlessTrialMods {
  if (!trial.activeTourLoop || trial.loopLevel <= 0 || !trial.currentAffix) {
    return NEUTRAL_ENDLESS_TRIAL_MODS;
  }
  const lvl = Math.min(MAX_TOUR_LOOP_LEVEL, Math.max(1, trial.loopLevel));
  const def = TOUR_LOOP_AFFIX_DEFS[trial.currentAffix];
  // 随周目温和递增并严格封顶，保护低血量 Chuyi 容错体验
  const tierScale = lvl - 1;
  const enemyHpMult =
    trial.currentAffix === 'iron_carapace'
      ? Math.min(1.55, Math.round((1.18 + tierScale * 0.1) * 100) / 100)
      : Math.round((1 + tierScale * 0.08) * 100) / 100;
  const enemySpeedMult =
    trial.currentAffix === 'swift_tide'
      ? Math.min(1.24, Math.round((1.1 + tierScale * 0.04) * 100) / 100)
      : 1;
  const enemyDamageMult =
    trial.currentAffix === 'combo_surge'
      ? Math.min(1.18, Math.round((1.08 + tierScale * 0.03) * 100) / 100)
      : 1;
  const orbSpeedMult = trial.currentAffix === 'gilded_echo' ? 1.08 : 1;
  const spawnIntervalMult = trial.currentAffix === 'swift_tide' ? 0.92 : 1;
  // 每升一阶周目额外赠送 +10% 积分与 +2 罐（封顶保障平衡）
  const scoreMult = Math.round((1 + def.scoreBonusPct + tierScale * 0.1) * 100) / 100;
  const synergyGainMult = Math.round((1 + def.synergyBonusPct) * 100) / 100;
  const extraCanBonus = def.extraCanBonus + (tierScale > 0 ? Math.min(6, tierScale * 2) : 0);

  return {
    active: true,
    loopLevel: lvl,
    affixId: trial.currentAffix,
    enemyHpMult,
    enemySpeedMult,
    enemyDamageMult,
    orbSpeedMult,
    spawnIntervalMult,
    scoreMult,
    synergyGainMult,
    comboExpireBonusSec: def.comboExpireBonusSec,
    extraCanBonus,
    waveClearEnergyBonus: def.waveClearEnergyBonus,
    dropChanceBonus: def.dropChanceBonus,
    doubleEventChanceBonus: def.doubleEventChanceBonus,
  };
}

/** 计算双 Boss 对称入场位置（左 Boss 靠左，右 Boss 靠右，Y 取玩家远端防贴脸） */
export function getDualBossSpawnPos(
  existingBossCount: number,
  playerY: number,
  arenaTop: number,
  arenaBottom: number,
): { x: number; y: number } {
  const y = playerY < 158 ? arenaBottom - 38 : arenaTop + 42;
  const x = existingBossCount === 0 ? DUAL_BOSS_TRIAL_MODS.leftSpawnX : DUAL_BOSS_TRIAL_MODS.rightSpawnX;
  return { x, y };
}

/** 格式化紧凑的试炼 HUD / 标题 / 结算标签文本 */
export function formatEndlessTrialLabel(trial: EndlessTrialState): string {
  const parts: string[] = [];
  if (trial.activeTourLoop && trial.loopLevel > 0 && trial.currentAffix) {
    parts.push(`周目${formatTourLoopRoman(trial.loopLevel)}·${TOUR_LOOP_AFFIX_DEFS[trial.currentAffix].shortName}`);
  }
  if (trial.activeDualBoss) {
    parts.push('双Boss');
  }
  return parts.join(' · ');
}

/** 格式化结算摘要标签（显示最高周目与双 Boss 击破波次） */
export function formatEndlessTrialSummary(trial: EndlessTrialState): string {
  const parts: string[] = [];
  if (trial.activeTourLoop && trial.peakLoopLevel > 0) {
    parts.push(`巡礼周目 ${formatTourLoopRoman(trial.peakLoopLevel)}`);
  }
  if (trial.activeDualBoss) {
    parts.push(
      trial.dualBossWavesCleared > 0
        ? `双Boss波 ×${trial.dualBossWavesCleared}`
        : '双Boss试炼',
    );
  }
  return parts.join(' · ');
}

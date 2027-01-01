/**
 * 《喵星竞技场（Meow Arena）》每波结算肉鸽三选一强化词条系统
 *
 * 严格保持纯数据与纯函数实现（无 DOM/Canvas 依赖），方便测试与平衡调整。
 */

import { DAILY_BIAS_WEIGHT_MULT } from './daily';
import { nextRand } from './rng';
import type { GameState, SynergyId, UpgradeId } from './types';

/** 强化词条稀有度 */
export type UpgradeRarity = 'common' | 'rare';

/** 强化词条静态定义 */
export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  category: string;
  rarity: UpgradeRarity;
  maxStacks: number;
  /** 对应 upgrades_sheet.png 内的图标下标（0..11） */
  iconIndex: number;
  /** 卡片主强调色 */
  accentColor: string;
  /** 简洁效果描述 */
  desc: string;
}

/** 词条协同羁绊静态定义 */
export interface SynergyDef {
  id: SynergyId;
  name: string;
  /** 激活所需的词条 ID 组合（全部 >= 1 层即可激活） */
  requires: readonly [UpgradeId, UpgradeId];
  /** 羁绊主强调色 */
  accentColor: string;
  /** 羁绊辅助副色 */
  secondaryColor: string;
  /** 紧凑短标签（HUD 像素徽章用） */
  shortLabel: string;
  /** 协同效果说明 */
  desc: string;
}

/** 全部 12 张强化词条定义（顺序与 upgrades_sheet.png 图标严格对应） */
export const UPGRADE_LIST: readonly UpgradeDef[] = [
  {
    id: 'sharp_claws',
    name: '磨爪利刃',
    category: '攻击',
    rarity: 'common',
    maxStacks: 4,
    iconIndex: 0,
    accentColor: '#9FB6D1',
    desc: '爪击、星弹与大招伤害 +20%',
  },
  {
    id: 'crit_pounce',
    name: '磨爪暴击',
    category: '攻击',
    rarity: 'rare',
    maxStacks: 3,
    iconIndex: 1,
    accentColor: '#FFB347',
    desc: '暴击率 +18%，触发 1.75× 金黄暴击',
  },
  {
    id: 'static_fluff',
    name: '静电蓬毛护盾',
    category: '生存',
    rarity: 'rare',
    maxStacks: 3,
    iconIndex: 2,
    accentColor: '#6CE5FF',
    desc: '每波刷新 +1 层护盾挡伤，破盾电退敌人',
  },
  {
    id: 'catnip_frenzy',
    name: '猫薄荷狂暴',
    category: '灵动',
    rarity: 'common',
    maxStacks: 3,
    iconIndex: 3,
    accentColor: '#7FF58F',
    desc: '攻速与移速 +14%，猫薄荷持续 +2s',
  },
  {
    id: 'chubby_heart',
    name: '圆滚滚体质',
    category: '生存',
    rarity: 'common',
    maxStacks: 4,
    iconIndex: 4,
    accentColor: '#FF8599',
    desc: '双猫生命上限 +20，并各回复 25 生命',
  },
  {
    id: 'double_fish',
    name: '双倍小鱼干',
    category: '掉落',
    rarity: 'common',
    maxStacks: 3,
    iconIndex: 5,
    accentColor: '#FFD166',
    desc: '掉落率 +18%，鱼干/罐头回血 +30%',
  },
  {
    id: 'black_paw_force',
    name: '重爪冲击波',
    category: '攻击',
    rarity: 'common',
    maxStacks: 3,
    iconIndex: 6,
    accentColor: '#B8C1CC',
    desc: '击退 +28%、硬直 +20%、获能 +18%',
  },
  {
    id: 'zoomies_dash',
    name: '深夜跑酷闪避',
    category: '灵动',
    rarity: 'rare',
    maxStacks: 3,
    iconIndex: 7,
    accentColor: '#9CEBFF',
    desc: '闪避冷却 -20%、无敌延长，擦身电击敌人',
  },
  {
    id: 'duo_bond',
    name: '双猫默契羁绊',
    category: '双猫',
    rarity: 'rare',
    maxStacks: 3,
    iconIndex: 8,
    accentColor: '#F4A261',
    desc: '切换冷却 -25%、后台回血×2、援护与合体 +40%、协同 +30%',
  },
  {
    id: 'frost_paw',
    name: '银霜寒爪',
    category: '控场',
    rarity: 'rare',
    maxStacks: 2,
    iconIndex: 9,
    accentColor: '#7BE4FF',
    desc: '命中霜冻减速 38%/55%（Boss 减半），持续 2.2s/3.2s',
  },
  {
    id: 'ember_spark',
    name: '琥珀火尾',
    category: '攻击',
    rarity: 'common',
    maxStacks: 3,
    iconIndex: 10,
    accentColor: '#FF8A4C',
    desc: '命中点燃灼烧 3s，每 0.5s 跳出 6/10/14 火焰伤害',
  },
  {
    id: 'lucky_can',
    name: '罐头幸运星',
    category: '掉落',
    rarity: 'rare',
    maxStacks: 2,
    iconIndex: 11,
    accentColor: '#FFE066',
    desc: '鱼干升罐率 +14%/+28%，拾取加分与能量并多掉局外罐头',
  },
] as const;

/** 三大词条协同羁绊定义（成对集齐即可激活专属像素反馈与战斗特效） */
export const SYNERGY_LIST: readonly SynergyDef[] = [
  {
    id: 'frost_ember',
    name: '冰火双爪',
    requires: ['frost_paw', 'ember_spark'],
    accentColor: '#FF9A5C',
    secondaryColor: '#7BE4FF',
    shortLabel: '冰火双爪',
    desc: '命中冰火双状态敌人触发「融爆」额外 34 伤害与双色爆雾（单目标冷却 1.8s）',
  },
  {
    id: 'static_chain',
    name: '静电连环',
    requires: ['static_fluff', 'zoomies_dash'],
    accentColor: '#76EEFF',
    secondaryColor: '#FFF275',
    shortLabel: '静电连环',
    desc: '破盾、跑酷闪避电击或暴击（1.2s冷却）释放锯齿链式闪电弹射 2 名敌人各 16 伤',
  },
  {
    id: 'can_jackpot',
    name: '罐头幸运星',
    requires: ['double_fish', 'lucky_can'],
    accentColor: '#FFE866',
    secondaryColor: '#FF9E64',
    shortLabel: '罐头幸运',
    desc: '拾取补给触发幸运星雨：伙伴回血 +12、+100 分、+8 协同并 35% 概率蹦出额外鱼干',
  },
] as const;

/** 羁绊快速查找表 */
export const SYNERGY_DEFS: Record<SynergyId, SynergyDef> = SYNERGY_LIST.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<SynergyId, SynergyDef>,
);

/** 词条快速查找表 */
export const UPGRADE_DEFS: Record<UpgradeId, UpgradeDef> = UPGRADE_LIST.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<UpgradeId, UpgradeDef>,
);

/** 创建初始全零叠层记录 */
export function createEmptyUpgrades(): Record<UpgradeId, number> {
  return {
    sharp_claws: 0,
    crit_pounce: 0,
    static_fluff: 0,
    catnip_frenzy: 0,
    chubby_heart: 0,
    double_fish: 0,
    black_paw_force: 0,
    zoomies_dash: 0,
    duo_bond: 0,
    frost_paw: 0,
    ember_spark: 0,
    lucky_can: 0,
  };
}

/** 根据当前词条叠层计算聚合战斗修正系数 */
export function computeUpgradeMods(upgrades: Record<UpgradeId, number>) {
  const catnipStacks = upgrades.catnip_frenzy;
  const zoomiesStacks = upgrades.zoomies_dash;
  const duoStacks = upgrades.duo_bond;
  const fishStacks = upgrades.double_fish;
  const forceStacks = upgrades.black_paw_force;
  const frostStacks = upgrades.frost_paw ?? 0;
  const emberStacks = upgrades.ember_spark ?? 0;
  const luckyStacks = upgrades.lucky_can ?? 0;

  return {
    damageMult: 1 + upgrades.sharp_claws * 0.2,
    critChance: Math.min(0.8, upgrades.crit_pounce * 0.18),
    critMult: 1.75,
    maxShields: upgrades.static_fluff,
    moveSpeedMult: 1 + catnipStacks * 0.14,
    // 攻速提升换算为连招耗时缩放（下限保护防止动画瞬移）
    attackDurationMult: Math.max(0.55, Math.pow(0.88, catnipStacks)),
    catnipBonusSec: catnipStacks * 2.0,
    dropChanceBonus: fishStacks * 0.18,
    healMult: 1 + fishStacks * 0.3,
    knockbackMult: 1 + forceStacks * 0.28,
    stunMult: 1 + forceStacks * 0.2,
    energyGainMult: 1 + forceStacks * 0.18,
    dodgeCooldownMult: Math.max(0.45, Math.pow(0.8, zoomiesStacks)),
    dodgeIFrameBonus: zoomiesStacks * 0.06,
    zoomiesDamage: zoomiesStacks > 0 ? 12 + (zoomiesStacks - 1) * 9 : 0,
    swapCooldownMult: Math.max(0.4, Math.pow(0.75, duoStacks)),
    benchRegenMult: 1 + duoStacks * 1.0,
    assistDamageMult: 1 + duoStacks * 0.4,
    synergyGainMult: 1 + duoStacks * 0.3,
    // 新增：银霜寒爪（减速封顶 60%，持续 2.2s/3.2s）
    frostSlowRatio: frostStacks > 0 ? Math.min(0.6, 0.38 + (frostStacks - 1) * 0.17) : 0,
    frostDuration: frostStacks > 0 ? 2.2 + (frostStacks - 1) * 1.0 : 0,
    // 新增：琥珀火尾（灼烧跳伤 6/10/14，持续 3.0s，封顶 22）
    burnDamage: emberStacks > 0 ? Math.min(22, 6 + (emberStacks - 1) * 4) : 0,
    burnDuration: emberStacks > 0 ? 3.0 : 0,
    // 新增：罐头幸运星（小鱼干升罐率封顶 40%）
    canUpgradeChance: Math.min(0.4, luckyStacks * 0.14),
    pickupBonusScore: luckyStacks * 80,
    pickupBonusSynergy: luckyStacks * 6,
    pickupBonusEnergy: luckyStacks * 8,
    extraMetaCanBonus: luckyStacks,
    // 词条协同羁绊激活状态
    hasFrostEmber: frostStacks >= 1 && emberStacks >= 1,
    hasStaticChain: upgrades.static_fluff >= 1 && zoomiesStacks >= 1,
    hasCanJackpot: fishStacks >= 1 && luckyStacks >= 1,
  };
}

/** 计算当前已激活的全部协同羁绊（按目录顺序） */
export function getActiveSynergies(upgrades: Record<UpgradeId, number>): SynergyDef[] {
  return SYNERGY_LIST.filter((syn) =>
    syn.requires.every((reqId) => (upgrades[reqId] ?? 0) >= 1),
  );
}

/** 判断某张候选词条在当前构筑下是否会立刻补齐并激活新的羁绊 */
export function getCandidateSynergyTriggers(
  upgrades: Record<UpgradeId, number>,
  candidateId: UpgradeId,
): SynergyDef[] {
  if ((upgrades[candidateId] ?? 0) >= 1) return [];
  return SYNERGY_LIST.filter((syn) => {
    if (!syn.requires.includes(candidateId)) return false;
    const other = syn.requires[0] === candidateId ? syn.requires[1] : syn.requires[0];
    return (upgrades[other] ?? 0) >= 1;
  });
}

/**
 * 从尚未满级的词条中无放回抽取最多 count 张候选（使用 state.rngState 保证可复现）
 * 每日挑战模式下，当日偏置词条自动享受权重倍率（默认 3×），保持确定性且强化每日构筑特色。
 */
export function rollUpgradeChoices(state: GameState, count = 3): UpgradeId[] {
  const pool = UPGRADE_LIST.filter(
    (def) => (state.upgrades[def.id] ?? 0) < def.maxStacks,
  ).map((def) => def.id);

  const favoredSet =
    state.mode === 'daily' && state.dailyConfig?.favoredUpgrades?.length
      ? new Set<UpgradeId>(state.dailyConfig.favoredUpgrades)
      : null;

  const picked: UpgradeId[] = [];
  while (picked.length < count && pool.length > 0) {
    if (!favoredSet) {
      const idx = Math.floor(nextRand(state) * pool.length);
      const [chosen] = pool.splice(idx, 1);
      picked.push(chosen);
      continue;
    }
    // 每日挑战加权无放回抽样
    const weights = pool.map((id) => (favoredSet.has(id) ? DAILY_BIAS_WEIGHT_MULT : 1));
    const totalWeight = weights.reduce((sum, w) => sum + w, 0);
    let roll = nextRand(state) * totalWeight;
    let chosenIdx = pool.length - 1;
    for (let i = 0; i < pool.length; i++) {
      roll -= weights[i];
      if (roll <= 0) {
        chosenIdx = i;
        break;
      }
    }
    const [chosen] = pool.splice(chosenIdx, 1);
    picked.push(chosen);
  }
  return picked;
}

/** 获取当前已激活的词条列表（按固定目录顺序，供 HUD 徽章展示） */
export function getActiveUpgrades(
  upgrades: Record<UpgradeId, number>,
): Array<{ def: UpgradeDef; stacks: number }> {
  const result: Array<{ def: UpgradeDef; stacks: number }> = [];
  for (const def of UPGRADE_LIST) {
    const stacks = upgrades[def.id] ?? 0;
    if (stacks > 0) {
      result.push({ def, stacks });
    }
  }
  return result;
}

/**
 * 《喵星竞技场（Meow Arena）》进阶 Boss 挑战词缀纯逻辑模块
 *
 * 严格保持零 DOM / Canvas 依赖，供模拟层、渲染层、UI 覆盖层与 Vitest 单元测试共用。
 * 三大可自由勾选叠加词缀：
 * - `frenzy`（狂暴加速）：Boss 移速/攻频提升、预警与收招压缩
 * - `bullet_storm`（弹幕风暴）：Boss 弹幕密度与弹速提升、落雷增多
 * - `double_elite`（双倍精英）：Boss 波额外护卫精英、常规波精英数翻倍
 */

import type { BossAffixId, GameMode, EnemyKind } from './types';

/** 词缀偏好持久化键名 */
export const AFFIX_STORAGE_KEY = 'meow-arena-affixes-v1';

/** 三大 Boss 挑战词缀固定顺序 */
export const BOSS_AFFIX_ORDER: readonly BossAffixId[] = [
  'frenzy',
  'bullet_storm',
  'double_elite',
] as const;

/** 单个词缀静态定义（iconIndex 对应 affixes_sheet.png 48×16） */
export interface BossAffixDef {
  id: BossAffixId;
  name: string;
  shortName: string;
  desc: string;
  iconIndex: number;
  accentColor: string;
  /** Boss 击杀与清波积分加成（小数，叠加） */
  scoreBonusPct: number;
  /** 每击破一只 Boss 额外奖励局外猫罐头 */
  bossCanBonus: number;
  /** 通关挑战模式额外奖励局外猫罐头 */
  clearCanBonus: number;
}

export const BOSS_AFFIX_DEFS: Record<BossAffixId, BossAffixDef> = {
  frenzy: {
    id: 'frenzy',
    name: '狂暴加速',
    shortName: '狂暴',
    desc: 'Boss 移速 +22%、收招与冷却缩短 24%，预警微缩（积分 +20%，每 Boss +8罐）',
    iconIndex: 0,
    accentColor: '#FF6E52',
    scoreBonusPct: 0.2,
    bossCanBonus: 8,
    clearCanBonus: 10,
  },
  bullet_storm: {
    id: 'bullet_storm',
    name: '弹幕风暴',
    shortName: '弹幕',
    desc: 'Boss 环/扇/螺旋弹幕 +2 颗且弹速 +12%，落雷阵 +1 道（积分 +25%，每 Boss +10罐）',
    iconIndex: 1,
    accentColor: '#78E8FF',
    scoreBonusPct: 0.25,
    bossCanBonus: 10,
    clearCanBonus: 10,
  },
  double_elite: {
    id: 'double_elite',
    name: '双倍精英',
    shortName: '双精英',
    desc: 'Boss 波追加至少 2 只精英护卫，常规 W3+ 精英翻倍（积分 +25%，每 Boss +10罐）',
    iconIndex: 2,
    accentColor: '#FFE066',
    scoreBonusPct: 0.25,
    bossCanBonus: 10,
    clearCanBonus: 10,
  },
};

/** 词缀组合计算后的实时数值修正包 */
export interface BossAffixMods {
  hasFrenzy: boolean;
  hasBulletStorm: boolean;
  hasDoubleElite: boolean;
  /** Boss 移速倍率 */
  bossSpeedMult: number;
  /** Boss 前摇压缩倍率（配合下限 0.34s 保障可读公平） */
  bossWindupMult: number;
  /** Boss 收招/攻击冷却缩放倍率 */
  bossCooldownMult: number;
  /** Boss 旋转激光角速度倍率 */
  bossLaserSpeedMult: number;
  /** Boss 单波弹幕额外颗数 */
  extraOrbs: number;
  /** Boss 弹幕飞行速度倍率 */
  orbSpeedMult: number;
  /** 雷霆魔像额外落雷数量 */
  extraStrikes: number;
  /** 积分倍率（1.0 .. 1.7） */
  scoreMult: number;
  /** 击破单只 Boss 额外猫罐头 */
  bossCanBonus: number;
  /** 通关挑战模式额外猫罐头 */
  clearCanBonus: number;
  /** 已启用词缀数量（0..3） */
  count: number;
}

/** 规范化并按固定顺序去重词缀列表（防御坏数据） */
export function normalizeBossAffixes(raw: unknown): BossAffixId[] {
  let list: unknown[] = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        list = parsed;
      } else {
        list = raw.split(',');
      }
    } catch {
      list = raw.split(',');
    }
  }
  const set = new Set<BossAffixId>();
  for (const item of list) {
    if (typeof item === 'string' && BOSS_AFFIX_ORDER.includes(item as BossAffixId)) {
      set.add(item as BossAffixId);
    }
  }
  return BOSS_AFFIX_ORDER.filter((id) => set.has(id));
}

/** 切换单项词缀勾选状态并返回新的规范化列表 */
export function toggleBossAffix(
  current: readonly BossAffixId[],
  affixId: BossAffixId,
): BossAffixId[] {
  const set = new Set<BossAffixId>(normalizeBossAffixes(current));
  if (set.has(affixId)) {
    set.delete(affixId);
  } else {
    set.add(affixId);
  }
  return BOSS_AFFIX_ORDER.filter((id) => set.has(id));
}

/** 计算词缀组合稳定签名（供渲染缓存与 localStorage 按需持久化） */
export function getBossAffixSignature(affixes: readonly BossAffixId[]): string {
  return normalizeBossAffixes(affixes).join(',');
}

/** 根据当前启用的词缀列表计算完整战斗数值修正 */
export function computeBossAffixMods(affixes?: readonly BossAffixId[] | null): BossAffixMods {
  const norm = normalizeBossAffixes(affixes);
  const hasFrenzy = norm.includes('frenzy');
  const hasBulletStorm = norm.includes('bullet_storm');
  const hasDoubleElite = norm.includes('double_elite');

  let scoreBonus = 0;
  let bossCanBonus = 0;
  let clearCanBonus = 0;
  for (const id of norm) {
    const def = BOSS_AFFIX_DEFS[id];
    scoreBonus += def.scoreBonusPct;
    bossCanBonus += def.bossCanBonus;
    clearCanBonus += def.clearCanBonus;
  }

  return {
    hasFrenzy,
    hasBulletStorm,
    hasDoubleElite,
    bossSpeedMult: hasFrenzy ? 1.22 : 1,
    bossWindupMult: hasFrenzy ? 0.85 : 1,
    bossCooldownMult: hasFrenzy ? 0.76 : 1,
    bossLaserSpeedMult: hasFrenzy ? 1.18 : 1,
    extraOrbs: hasBulletStorm ? 2 : 0,
    orbSpeedMult: hasBulletStorm ? 1.12 : 1,
    extraStrikes: hasBulletStorm ? 1 : 0,
    scoreMult: Math.round((1 + scoreBonus) * 100) / 100,
    bossCanBonus,
    clearCanBonus,
    count: norm.length,
  };
}

/** 对 Boss 预警前摇应用狂暴压缩，并严格维持最小可读下限 */
export function scaleBossWindup(baseSec: number, mods: BossAffixMods): number {
  if (!mods.hasFrenzy) return baseSec;
  return Math.max(0.34, Math.round(baseSec * mods.bossWindupMult * 100) / 100);
}

/** 将「双倍精英」词缀应用到波次生成队列 */
export function applyDoubleEliteToQueue(
  queue: readonly EnemyKind[],
  wave: number,
  mode: GameMode,
  enabled: boolean,
): EnemyKind[] {
  const out = [...queue];
  if (!enabled) return out;
  const isBossWave = mode === 'boss_rush' || wave % 5 === 0;
  if (isBossWave) {
    // 若原有精英数量 < 1（如 W5 或 Boss 连战前两场），至少补足 2 只交替精英护卫；
    // 若已有精英，则直接再翻倍（总计额外追加 2 只上限，避免 Boss 战同屏卡死）
    const existingElites = out.filter((k) => k === 'elite_mouse' || k === 'elite_yarn');
    const toAdd = Math.max(2, Math.min(2, existingElites.length));
    for (let i = 0; i < toAdd; i++) {
      out.push(i % 2 === 0 ? 'elite_mouse' : 'elite_yarn');
    }
    return out;
  }

  // 常规波次自第 3 波起精英数量翻倍，每类最多再追加 2 只确保清波节奏舒适
  if (wave >= 3) {
    const extraElites: EnemyKind[] = [];
    let addedMouse = 0;
    let addedYarn = 0;
    for (const k of out) {
      if (k === 'elite_mouse' && addedMouse < 2) {
        extraElites.push('elite_mouse');
        addedMouse += 1;
      } else if (k === 'elite_yarn' && addedYarn < 2) {
        extraElites.push('elite_yarn');
        addedYarn += 1;
      }
    }
    out.push(...extraElites);
  }
  return out;
}

/** 格式化词缀短标（用于 Boss 横幅、战报胶囊与分享图） */
export function formatBossAffixTags(affixes?: readonly BossAffixId[] | null): string {
  const norm = normalizeBossAffixes(affixes);
  if (norm.length === 0) return '';
  return norm.map((id) => BOSS_AFFIX_DEFS[id].shortName).join('·');
}

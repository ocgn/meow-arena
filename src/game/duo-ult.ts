/**
 * 双猫合体连携技变体配置与纯逻辑辅助模块
 * - Haru 主导：`haru_comet`「银霜彗星破甲阵」（冰霜减速 + 破甲易伤 + 3 道坠落彗星）
 * - Chuyi 主导：`chuyi_roar`「金鬃万象狮吼潮」（超大清弹 + 声波海啸 + 灼烧击退 + 疾风提神）
 */

import type { CatId, DuoUltVariant } from './types';

/** 单个合体技变体的元数据定义 */
export interface DuoUltVariantDef {
  id: DuoUltVariant;
  leadCat: CatId;
  name: string;
  shortLabel: string;
  bannerText: string;
  coopBannerText: string;
  hudTag: string;
  primaryColor: string;
  secondaryColor: string;
  ringSize: number;
  clearOrbRadius: number;
  finaleFloatText: string;
  dojoFloatText: string;
}

/** 合体技统一时长与平衡常量（单源真理） */
export const DUO_ULT_TIMING = {
  reviveDuration: 0.92,
  normalDuration: 1.22,
  beat1Time: 0.38,
  beat2Time: 0.56,
  beat3Time: 0.84,
} as const;

/** Haru「银霜彗星破甲阵」破甲易伤与寒霜参数 */
export const HARU_COMET_MODS = {
  frostDuration: 4.0,
  frostRatio: 0.38,
  armorBreakDuration: 4.5,
  armorBreakRatio: 0.25,
  beat1FrostDuration: 3.5,
  beat1FrostRatio: 0.35,
  beat1Damage: 54,
  beat1Radius: 108,
  cometDamage: 18,
  matrixRadius: 132,
  cometCount: 3,
} as const;

/** Chuyi「金鬃万象狮吼潮」声波海啸、灼烧与提神参数 */
export const CHUYI_ROAR_MODS = {
  beat1Damage: 46,
  beat1Radius: 104,
  tideDamage: 16,
  tideRadius: 156,
  tideKnockback: 215,
  burnDuration: 3.0,
  burnDamage: 6,
  surgeWaveDamage: 26,
  surgeWaveSpeed: 285,
  catnipRefreshDuration: 3.0,
} as const;

/** 变体配置字典 */
export const DUO_ULT_VARIANTS: Record<DuoUltVariant, DuoUltVariantDef> = {
  haru_comet: {
    id: 'haru_comet',
    leadCat: 'haru',
    name: '银霜彗星破甲阵',
    shortLabel: '破甲阵',
    bannerText: '银霜彗星破甲阵!',
    coopBannerText: '双人共鸣 · 银霜彗星破甲阵!',
    hudTag: '破甲阵!',
    primaryColor: '#AEEBFF',
    secondaryColor: '#DCE8F7',
    ringSize: 136,
    clearOrbRadius: 132,
    finaleFloatText: '破甲阵 +120!',
    dojoFloatText: '破甲阵!',
  },
  chuyi_roar: {
    id: 'chuyi_roar',
    leadCat: 'chuyi',
    name: '金鬃万象狮吼潮',
    shortLabel: '狮吼潮',
    bannerText: '金鬃万象狮吼潮!',
    coopBannerText: '双人共鸣 · 金鬃万象狮吼潮!',
    hudTag: '狮吼潮!',
    primaryColor: '#FFE066',
    secondaryColor: '#FF9E44',
    ringSize: 146,
    clearOrbRadius: 156,
    finaleFloatText: '狮吼潮 +120!',
    dojoFloatText: '狮吼潮!',
  },
};

/** 根据主导猫解析非复活态的合体技变体 */
export function resolveDuoUltVariant(leadCat: CatId): DuoUltVariant {
  return leadCat === 'haru' ? 'haru_comet' : 'chuyi_roar';
}

/** 获取变体完整定义 */
export function getDuoUltVariantDef(variant: DuoUltVariant | undefined): DuoUltVariantDef {
  return DUO_ULT_VARIANTS[variant ?? 'haru_comet'];
}

/** 格式化双猫合体连携横幅文案 */
export function formatDuoUltBanner(variant: DuoUltVariant, coopResonance: boolean): string {
  const def = DUO_ULT_VARIANTS[variant];
  return coopResonance ? def.coopBannerText : def.bannerText;
}

/**
 * 计算「银霜彗星破甲阵」3 枚高空彗星落点：
 * 优先锁定阵内最近的存活敌人，不足 3 名时以中心三角阵位补齐，保证视觉饱满。
 */
export function computeCometDropTargets(
  centerX: number,
  centerY: number,
  aimAngle: number,
  enemies: ReadonlyArray<{ x: number; y: number; hp: number }>,
  maxRadius: number,
  count = HARU_COMET_MODS.cometCount,
): Array<{ x: number; y: number }> {
  const candidates = enemies
    .filter((e) => e.hp > 0)
    .map((e) => ({ x: e.x, y: e.y, dist: Math.hypot(e.x - centerX, e.y - centerY) }))
    .filter((e) => e.dist <= maxRadius)
    .sort((a, b) => a.dist - b.dist);

  const targets: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < candidates.length && targets.length < count; i++) {
    targets.push({ x: candidates[i].x, y: candidates[i].y });
  }
  while (targets.length < count) {
    const idx = targets.length;
    const ang = aimAngle + (idx * Math.PI * 2) / count;
    targets.push({
      x: centerX + Math.cos(ang) * 52,
      y: centerY + Math.sin(ang) * 32,
    });
  }
  return targets;
}

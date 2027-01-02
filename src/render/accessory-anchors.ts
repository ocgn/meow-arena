/**
 * 双猫 48×48 像素精灵配饰锚点计算器
 * 严格镜像 scripts/generate_sprites.py 中 draw_haru_frame / draw_chuyi_frame
 * 的每帧 (head_ox, head_oy) 位移，保证三槽叠戴配饰在待机/奔跑/三连/闪避/大招/受击/踩奶/蓄力下
 * 全部按整数像素精准贴合且零漂移。
 */

import { ACCESSORY_DEFS } from '../game/meta';
import type { AccessoryId, CatId, EquippedAccessories } from '../game/types';

export interface HeadOffset {
  ox: number;
  oy: number;
  /** Chuyi 大哈欠狮吼帧（Row 4 col 1..3）时颈饰下移避开张大的口腔与白尖牙 */
  roar: boolean;
}

/** 依据角色与精灵表 (row, col) 获取头部中心偏移 (默认基准 hx=26, hy=20) */
export function getCatHeadOffset(catId: CatId, row: number, col: number): HeadOffset {
  const c = Math.max(0, col);
  switch (row) {
    case 0: {
      // idle（4 帧）
      const bob = [0, 1, 1, 0][c % 4];
      return { ox: 0, oy: bob, roar: false };
    }
    case 1: {
      // run（6 帧）
      const lift = [0, -2, -1, 0, -2, -1][c % 6];
      return {
        ox: 2,
        oy: catId === 'haru' ? lift + 1 : lift,
        roar: false,
      };
    }
    case 2: {
      // attack（6 帧：0-1 一段，2-3 二段，4-5 三段重击）
      if (catId === 'haru') {
        if (c === 0) return { ox: 2, oy: 0, roar: false };
        if (c <= 3) return { ox: 3, oy: 0, roar: false };
        return { ox: -5, oy: -3, roar: false };
      }
      if (c === 2 || c === 3) return { ox: 3, oy: 0, roar: false };
      return { ox: 2, oy: 0, roar: false };
    }
    case 3: {
      // dodge（4 帧）
      return catId === 'haru'
        ? { ox: 3, oy: 3, roar: false }
        : { ox: 4, oy: 2, roar: false };
    }
    case 4: {
      // ult（4 帧）
      if (catId === 'haru') {
        if (c === 0) return { ox: 0, oy: 3, roar: false };
        if (c === 1) return { ox: 0, oy: -8, roar: false };
        return { ox: 0, oy: 2, roar: false };
      }
      if (c === 0) return { ox: 0, oy: 2, roar: false };
      return { ox: 3, oy: -2, roar: true };
    }
    case 5: {
      // hurt（0-2）+ victory 踩奶撒娇（3-5）
      if (c < 3) {
        const table = [
          { ox: -2, oy: 2 },
          { ox: -2, oy: -3 },
          { ox: -1, oy: 2 },
        ];
        return { ...table[c], roar: false };
      }
      const vTable = [
        { ox: -1, oy: -3 },
        { ox: 0, oy: -2 },
        { ox: 1, oy: -2 },
      ];
      return { ...vTable[Math.min(2, c - 3)], roar: false };
    }
    case 6: {
      // charge（0-1 聚气，2-3 爆发）
      if (catId === 'haru') {
        if (c === 0) return { ox: -1, oy: 3, roar: false };
        if (c === 1) return { ox: -1, oy: 4, roar: false };
        if (c === 2) return { ox: -4, oy: -4, roar: false };
        return { ox: -4, oy: -2, roar: false };
      }
      if (c === 0) return { ox: -1, oy: 2, roar: false };
      if (c === 1) return { ox: -1, oy: 3, roar: false };
      return { ox: 2, oy: -2, roar: false };
    }
    default:
      return { ox: 0, oy: 0, roar: false };
  }
}

/** 叠戴渲染层级顺序（颈饰 → 眼颊 → 头饰，确保蝴蝶结/皇冠始终压在最前层） */
const DRAW_SLOT_ORDER = ['neck', 'face', 'head'] as const;

export interface AccessoryDrawPlacement {
  id: AccessoryId;
  iconIndex: number;
  dx: number;
  dy: number;
}

/** 计算单帧 48×48 猫咪精灵内所有已装备配饰的 16×16 整数像素落点 */
export function getSpriteAccessoryPlacements(
  catId: CatId,
  row: number,
  col: number,
  equipped?: EquippedAccessories | null,
): AccessoryDrawPlacement[] {
  if (!equipped) return [];
  const head = getCatHeadOffset(catId, row, col);
  const hx = 26 + head.ox;
  const hy = 20 + head.oy;
  const roarDy = head.roar ? 4 : 0;

  const out: AccessoryDrawPlacement[] = [];
  for (const slot of DRAW_SLOT_ORDER) {
    const id = equipped[slot];
    if (!id) continue;
    const def = ACCESSORY_DEFS[id];
    let dx = 0;
    let dy = 0;
    switch (id) {
      case 'red_bow':
        dx = hx - 7;
        dy = hy - 16;
        break;
      case 'mini_crown':
        dx = hx - 7;
        dy = hy - 17;
        break;
      case 'bell_collar':
      case 'star_scarf':
      case 'winter_scarf':
      case 'onsen_yukata':
        dx = hx - 7;
        dy = hy + 3 + roarDy;
        break;
      case 'round_glasses':
        dx = hx - 5;
        dy = Math.round(hy - 7.5);
        break;
      case 'blush_flower':
        dx = hx - 15;
        dy = hy - 11;
        break;
      case 'reindeer_antlers':
      case 'yuzu_hat':
        dx = hx - 7;
        dy = hy - 18;
        break;
      case 'zongzi_bell':
        dx = hx - 7;
        dy = hy + 3 + roarDy;
        break;
      case 'lantern_charm':
        dx = hx - 16;
        dy = hy - 8;
        break;
    }
    out.push({
      id,
      iconIndex: def.iconIndex,
      dx: Math.round(dx),
      dy: Math.round(dy),
    });
  }
  return out;
}

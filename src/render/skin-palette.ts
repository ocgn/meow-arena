/**
 * 双猫配色皮肤离屏精准像素重映射器
 *
 * 严格匹配 scripts/generate_sprites.py 中的 HARU / CHUYI 基础色板，
 * 仅替换猫毛与瞳孔色值，100% 保留 4 层明暗、Bayer 抖动、粉鼻头、
 * Haru 的标志性深炭黑后爪垫及 Chuyi 的黑色猞猁耳尖毛簇！
 */

import { ACCESSORY_DEFS } from '../game/meta';
import type { CatId, ChuyiSkinId, EquippedAccessories, HaruSkinId } from '../game/types';

type RGB = readonly [number, number, number];
type PaletteMap = Record<string, string>;

/** Haru 皮肤精准色板映射表（不碰 paw_dk #282E38 / paw_deep #1B2028 / 鼻头 / 眼线） */
const HARU_SKIN_MAPS: Record<HaruSkinId, PaletteMap> = {
  classic: {},
  blue_frost: {
    '#232934': '#1A2438', // outline
    '#384152': '#2B3A54', // outline_hi
    '#F2F4F7': '#EDF6FF', // white_hi
    '#DCE2EA': '#D1E5FA', // white
    '#B8C1CC': '#9EC0E2', // silver_lt
    '#9AA3AE': '#739AC4', // silver
    '#6E7782': '#4A6E9A', // charcoal
    '#4A525D': '#2E496E', // charcoal_dk
    '#B4C886': '#9CEEE0', // eye_hi
    '#8FA96B': '#59CEC0', // eye
    '#5C7044': '#2E807B', // eye_dk
    '#E4D8DB': '#D9E2F0', // cheek
  },
  sakura_snow: {
    '#232934': '#302029', // outline
    '#384152': '#4A3140', // outline_hi
    '#F2F4F7': '#FFF3F6', // white_hi
    '#DCE2EA': '#F8E1E8', // white
    '#B8C1CC': '#DEB9C6', // silver_lt
    '#9AA3AE': '#C294A4', // silver
    '#6E7782': '#9E6E80', // charcoal
    '#4A525D': '#704958', // charcoal_dk
    '#B4C886': '#F0CF8E', // eye_hi
    '#8FA96B': '#CBA65F', // eye
    '#5C7044': '#886934', // eye_dk
    '#E4D8DB': '#F6CCD6', // cheek
  },
  latte_cream: {
    '#232934': '#2A1D16', // outline（深烘焙浓缩棕）
    '#384152': '#463226', // outline_hi
    '#F2F4F7': '#FCF6EC', // white_hi（燕麦奶沫高光）
    '#DCE2EA': '#EDE0CE', // white（燕麦奶霜胸腹）
    '#B8C1CC': '#CCB394', // silver_lt（浅焦糖过渡）
    '#9AA3AE': '#AA8966', // silver（拿铁主阴影）
    '#6E7782': '#77583E', // charcoal（烘烤摩卡毛尖）
    '#4A525D': '#513926', // charcoal_dk（浓缩深棕尾尖）
    '#B4C886': '#BCEAFF', // eye_hi（晴空冰蓝眼高光）
    '#8FA96B': '#6CC0EE', // eye（晴空冰蓝主瞳）
    '#5C7044': '#3273A0', // eye_dk（冰蓝深虹膜）
    '#E4D8DB': '#F2D5C9', // cheek（暖杏腮晕）
  },
};

/** Chuyi 皮肤精准色板映射表（不碰 tuft #24160D / 鼻头 / 口腔 / 眼线） */
const CHUYI_SKIN_MAPS: Record<ChuyiSkinId, PaletteMap> = {
  classic: {},
  crimson_lion: {
    '#2B1A10': '#2E1412', // outline
    '#4D311E': '#54261E', // outline_hi
    '#FAF5EC': '#FFF4EA', // cream_hi
    '#F4ECE0': '#FFE5CE', // cream
    '#DFCBB0': '#EDBE9D', // cream_sh
    '#C4AC8E': '#C99679', // cream_dk
    '#E6B873': '#F08854', // gold_hi
    '#C6833E': '#D15B38', // gold
    '#A36129': '#9E3822', // amber_dk
    '#5B371C': '#641F1A', // tabby
    '#332114': '#3D1311', // tabby_dk
    '#C4E38E': '#F2F59A', // eye_hi
    '#9AC66C': '#D2D652', // eye
    '#5E8540': '#7D8A24', // eye_dk
  },
  moon_lynx: {
    '#2B1A10': '#232029', // outline
    '#4D311E': '#3C3646', // outline_hi
    '#FAF5EC': '#F6F8FC', // cream_hi
    '#F4ECE0': '#E6ECF5', // cream
    '#DFCBB0': '#C6CFE0', // cream_sh
    '#C4AC8E': '#A4AFC4', // cream_dk
    '#E6B873': '#DBD0B2', // gold_hi
    '#C6833E': '#B8A67D', // gold
    '#A36129': '#8D7C59', // amber_dk
    '#5B371C': '#5B5146', // tabby
    '#332114': '#362F2A', // tabby_dk
    '#C4E38E': '#AEF0FF', // eye_hi
    '#9AC66C': '#63CBE3', // eye
    '#5E8540': '#2F7D99', // eye_dk
  },
  winter_cocoa: {
    '#2B1A10': '#241714', // outline（黑巧浓缩轮廓，不碰耳尖毛簇 #24160D）
    '#4D311E': '#422B24', // outline_hi
    '#FAF5EC': '#FFFFFF', // cream_hi（雪白棉花糖狮鬃高光）
    '#F4ECE0': '#F0F4FA', // cream（冬雪冰白狮鬃）
    '#DFCBB0': '#D2DAE8', // cream_sh（雪影灰蓝过渡）
    '#C4AC8E': '#AEBACF', // cream_dk（雪鬃暗层）
    '#E6B873': '#C99E84', // gold_hi（暖奶可可高光）
    '#C6833E': '#9A6D55', // gold（醇厚热可可被毛）
    '#A36129': '#704938', // amber_dk（肉桂棕阴影）
    '#5B371C': '#3F251C', // tabby（深可可虎斑纹）
    '#332114': '#261510', // tabby_dk（黑巧虎斑深纹）
    '#C4E38E': '#FFF0A8', // eye_hi（暖灯金蜜高光）
    '#9AC66C': '#F0BC4D', // eye（琥珀金蜜瞳）
    '#5E8540': '#A36E16', // eye_dk（金棕虹膜阴影）
  },
};

function parseHexRgb(hex: string): RGB {
  const clean = hex.replace('#', '');
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function buildLookup(map: PaletteMap): Map<number, RGB> {
  const lut = new Map<number, RGB>();
  for (const [src, dst] of Object.entries(map)) {
    const [sr, sg, sb] = parseHexRgb(src);
    lut.set((sr << 16) | (sg << 8) | sb, parseHexRgb(dst));
  }
  return lut;
}

const HARU_LUTS: Record<HaruSkinId, Map<number, RGB>> = {
  classic: buildLookup(HARU_SKIN_MAPS.classic),
  blue_frost: buildLookup(HARU_SKIN_MAPS.blue_frost),
  sakura_snow: buildLookup(HARU_SKIN_MAPS.sakura_snow),
  latte_cream: buildLookup(HARU_SKIN_MAPS.latte_cream),
};

const CHUYI_LUTS: Record<ChuyiSkinId, Map<number, RGB>> = {
  classic: buildLookup(CHUYI_SKIN_MAPS.classic),
  crimson_lion: buildLookup(CHUYI_SKIN_MAPS.crimson_lion),
  moon_lynx: buildLookup(CHUYI_SKIN_MAPS.moon_lynx),
  winter_cocoa: buildLookup(CHUYI_SKIN_MAPS.winter_cocoa),
};

/** 离屏重着色单张精灵图或头像，返回锐利 Canvas */
function recolorImage(img: HTMLImageElement, lut: Map<number, RGB>): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, 0, 0);

  if (lut.size === 0) return canvas;

  const imageData = ctx.getImageData(0, 0, img.width, img.height);
  const data = imageData.data;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const key = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
    const mapped = lut.get(key);
    if (mapped) {
      data[i] = mapped[0];
      data[i + 1] = mapped[1];
      data[i + 2] = mapped[2];
    }
  }
  ctx.putImageData(imageData, 0, 0);
  return canvas;
}

/** 皮肤精灵与头像缓存管理器 */
export class SkinPaletteCache {
  private readonly sheetCache = new Map<string, HTMLCanvasElement>();
  private readonly portraitCanvasCache = new Map<string, HTMLCanvasElement>();
  private readonly portraitUrlCache = new Map<string, string>();
  private readonly composedCanvasCache = new Map<string, HTMLCanvasElement>();
  private readonly composedUrlCache = new Map<string, string>();

  private getLut(catId: CatId, skinId: string): Map<number, RGB> {
    if (catId === 'haru') {
      return HARU_LUTS[(skinId as HaruSkinId) in HARU_LUTS ? (skinId as HaruSkinId) : 'classic'];
    }
    return CHUYI_LUTS[(skinId as ChuyiSkinId) in CHUYI_LUTS ? (skinId as ChuyiSkinId) : 'classic'];
  }

  /** 获取指定猫与皮肤的精灵表画布（经典皮肤直接返回原图降低开销） */
  public getSheet(catId: CatId, skinId: string, baseImg: HTMLImageElement): HTMLImageElement | HTMLCanvasElement {
    if (skinId === 'classic') return baseImg;
    const key = `${catId}:${skinId}`;
    let cached = this.sheetCache.get(key);
    if (!cached) {
      cached = recolorImage(baseImg, this.getLut(catId, skinId));
      this.sheetCache.set(key, cached);
    }
    return cached;
  }

  /** 获取指定猫与皮肤的 64×64 头像画布 */
  public getPortraitCanvas(catId: CatId, skinId: string, baseImg: HTMLImageElement): HTMLImageElement | HTMLCanvasElement {
    if (skinId === 'classic') return baseImg;
    const key = `${catId}:${skinId}`;
    let cached = this.portraitCanvasCache.get(key);
    if (!cached) {
      cached = recolorImage(baseImg, this.getLut(catId, skinId));
      this.portraitCanvasCache.set(key, cached);
    }
    return cached;
  }

  /** 获取指定猫与皮肤的 64×64 头像 Data URL（供 DOM 选角卡片与小窝界面实时预览） */
  public getPortraitUrl(catId: CatId, skinId: string, baseImg: HTMLImageElement): string {
    if (skinId === 'classic') return baseImg.src;
    const key = `${catId}:${skinId}`;
    let url = this.portraitUrlCache.get(key);
    if (!url) {
      const canvas = this.getPortraitCanvas(catId, skinId, baseImg) as HTMLCanvasElement;
      url = canvas.toDataURL('image/png');
      this.portraitUrlCache.set(key, url);
    }
    return url;
  }

  /** 将皮肤头像与三槽叠戴配饰（neck → face → head）合成为锐利 64×64 Canvas */
  public getComposedPortraitCanvas(
    catId: CatId,
    skinId: string,
    baseImg: HTMLImageElement,
    accOverlaySheet: HTMLImageElement,
    accessories?: EquippedAccessories | null,
  ): HTMLImageElement | HTMLCanvasElement {
    const head = accessories?.head ?? null;
    const neck = accessories?.neck ?? null;
    const face = accessories?.face ?? null;
    if (!head && !neck && !face) {
      return this.getPortraitCanvas(catId, skinId, baseImg);
    }
    const key = `${catId}:${skinId}:${head ?? '-'}:${neck ?? '-'}:${face ?? '-'}`;
    let cached = this.composedCanvasCache.get(key);
    if (!cached) {
      cached = document.createElement('canvas');
      cached.width = 64;
      cached.height = 64;
      const ctx = cached.getContext('2d')!;
      ctx.imageSmoothingEnabled = false;
      const skinCanvas = this.getPortraitCanvas(catId, skinId, baseImg);
      ctx.drawImage(skinCanvas, 0, 0);
      for (const id of [neck, face, head]) {
        if (!id) continue;
        const idx = ACCESSORY_DEFS[id].iconIndex;
        ctx.drawImage(accOverlaySheet, idx * 64, 0, 64, 64, 0, 0, 64, 64);
      }
      this.composedCanvasCache.set(key, cached);
    }
    return cached;
  }

  /** 获取合成了皮肤与三槽叠戴配饰的 64×64 头像 Data URL */
  public getComposedPortraitUrl(
    catId: CatId,
    skinId: string,
    baseImg: HTMLImageElement,
    accOverlaySheet: HTMLImageElement,
    accessories?: EquippedAccessories | null,
  ): string {
    const head = accessories?.head ?? null;
    const neck = accessories?.neck ?? null;
    const face = accessories?.face ?? null;
    if (!head && !neck && !face) {
      return this.getPortraitUrl(catId, skinId, baseImg);
    }
    const key = `${catId}:${skinId}:${head ?? '-'}:${neck ?? '-'}:${face ?? '-'}`;
    let url = this.composedUrlCache.get(key);
    if (!url) {
      const canvas = this.getComposedPortraitCanvas(
        catId,
        skinId,
        baseImg,
        accOverlaySheet,
        accessories,
      ) as HTMLCanvasElement;
      url = canvas.toDataURL('image/png');
      this.composedUrlCache.set(key, url);
    }
    return url;
  }
}

/**
 * 精灵表与像素头像加载器
 * - 使用单源真理清单 SPRITE_ASSET_MANIFEST 管理全部 40 项静态 PNG
 * - 使用 import.meta.env.BASE_URL 兼容本地 dev 与 GitHub Pages `/meow-arena/` 子路径
 * - 支持实时进度回调（按数量与字节权重平滑递增）、单次自动重试与异步图片解码兜底
 */

import {
  computePreloadProgress,
  type SpriteAssetManifestEntry,
  type SpriteLoadProgress,
} from '../game/preload';

export interface SpriteAssets {
  haruSheet: HTMLImageElement;
  chuyiSheet: HTMLImageElement;
  haruPortrait: HTMLImageElement;
  chuyiPortrait: HTMLImageElement;
  mouseSheet: HTMLImageElement;
  yarnSheet: HTMLImageElement;
  robovacSheet: HTMLImageElement;
  bossRobovacSheet: HTMLImageElement;
  bossIcon: HTMLImageElement;
  bossGolemSheet: HTMLImageElement;
  bossGolemIcon: HTMLImageElement;
  bossHoundSheet: HTMLImageElement;
  bossHoundIcon: HTMLImageElement;
  bossNighthawkSheet: HTMLImageElement;
  bossNighthawkIcon: HTMLImageElement;
  bossEspressoSheet: HTMLImageElement;
  bossEspressoIcon: HTMLImageElement;
  bossOnsenSheet: HTMLImageElement;
  bossOnsenIcon: HTMLImageElement;
  eliteMouseSheet: HTMLImageElement;
  eliteYarnSheet: HTMLImageElement;
  eliteCrown: HTMLImageElement;
  propsSheet: HTMLImageElement;
  itemsSheet: HTMLImageElement;
  upgradesSheet: HTMLImageElement;
  duoEmblem: HTMLImageElement;
  achievementsSheet: HTMLImageElement;
  nestDecorSheet: HTMLImageElement;
  touchIconsSheet: HTMLImageElement;
  modeIconsSheet: HTMLImageElement;
  trainingDummySheet: HTMLImageElement;
  companionTacticsSheet: HTMLImageElement;
  accessoriesSheet: HTMLImageElement;
  accessoriesPortraitSheet: HTMLImageElement;
  affixesSheet: HTMLImageElement;
  eventsSheet: HTMLImageElement;
  toyboxSheet: HTMLImageElement;
  toyboxMiniSheet: HTMLImageElement;
  customBadgesSheet: HTMLImageElement;
  microIconsSheet: HTMLImageElement;
}

/** 精灵资产单源真理清单（包含精确参考体积字节，供加载进度权重计算） */
export const SPRITE_ASSET_MANIFEST: readonly SpriteAssetManifestEntry<keyof SpriteAssets>[] = [
  { key: 'haruSheet', file: 'haru_sheet.png', label: 'Haru 银渐层精灵表', estimatedBytes: 20008 },
  { key: 'chuyiSheet', file: 'chuyi_sheet.png', label: 'Chuyi 长毛狮鬃精灵表', estimatedBytes: 24223 },
  { key: 'haruPortrait', file: 'haru_portrait.png', label: 'Haru 64×64 像素头像', estimatedBytes: 1900 },
  { key: 'chuyiPortrait', file: 'chuyi_portrait.png', label: 'Chuyi 64×64 像素头像', estimatedBytes: 2076 },
  { key: 'mouseSheet', file: 'mouse_sheet.png', label: '发条机械鼠', estimatedBytes: 622 },
  { key: 'yarnSheet', file: 'yarn_sheet.png', label: '失控毛线怪', estimatedBytes: 1042 },
  { key: 'robovacSheet', file: 'robovac_sheet.png', label: '扫地机器人先锋', estimatedBytes: 943 },
  { key: 'bossRobovacSheet', file: 'boss_robovac_sheet.png', label: 'Boss · 暴走扫地机 MK-V', estimatedBytes: 4698 },
  { key: 'bossIcon', file: 'boss_icon.png', label: 'MK-V 徽章', estimatedBytes: 446 },
  { key: 'bossGolemSheet', file: 'boss_vacuum_golem_sheet.png', label: 'Boss · 雷霆魔像 G-IX', estimatedBytes: 5203 },
  { key: 'bossGolemIcon', file: 'boss_golem_icon.png', label: 'G-IX 徽章', estimatedBytes: 428 },
  { key: 'bossHoundSheet', file: 'boss_mecha_hound_sheet.png', label: 'Boss · 机械狗王 K-9', estimatedBytes: 4859 },
  { key: 'bossHoundIcon', file: 'boss_hound_icon.png', label: 'K-9 徽章', estimatedBytes: 438 },
  { key: 'bossNighthawkSheet', file: 'boss_nighthawk_sheet.png', label: 'Boss · 星辉夜鹰 O-IV', estimatedBytes: 5580 },
  { key: 'bossNighthawkIcon', file: 'boss_nighthawk_icon.png', label: 'O-IV 徽章', estimatedBytes: 472 },
  { key: 'bossEspressoSheet', file: 'boss_espresso_titan_sheet.png', label: 'Boss · 浓缩咖啡泰坦 E-X', estimatedBytes: 4395 },
  { key: 'bossEspressoIcon', file: 'boss_espresso_icon.png', label: 'E-X 徽章', estimatedBytes: 470 },
  { key: 'bossOnsenSheet', file: 'boss_onsen_tanuki_sheet.png', label: 'Boss · 温泉机械狸猫 T-VI', estimatedBytes: 5005 },
  { key: 'bossOnsenIcon', file: 'boss_onsen_icon.png', label: 'T-VI 徽章', estimatedBytes: 508 },
  { key: 'eliteMouseSheet', file: 'elite_mouse_sheet.png', label: '精英强化发条鼠', estimatedBytes: 877 },
  { key: 'eliteYarnSheet', file: 'elite_yarn_sheet.png', label: '精英静电毛线球', estimatedBytes: 1543 },
  { key: 'eliteCrown', file: 'elite_crown.png', label: '精英皇冠徽章', estimatedBytes: 249 },
  { key: 'propsSheet', file: 'props_sheet.png', label: '六主题场景互动道具', estimatedBytes: 5735 },
  { key: 'itemsSheet', file: 'items_sheet.png', label: '小鱼干与罐头补给', estimatedBytes: 514 },
  { key: 'upgradesSheet', file: 'upgrades_sheet.png', label: '强化词条图标集', estimatedBytes: 2266 },
  { key: 'duoEmblem', file: 'duo_emblem.png', label: '双猫合体连携徽章', estimatedBytes: 564 },
  { key: 'achievementsSheet', file: 'achievements_sheet.png', label: '19 枚成就徽章图集', estimatedBytes: 3753 },
  { key: 'nestDecorSheet', file: 'nest_decor_sheet.png', label: '6 套双猫小窝装扮', estimatedBytes: 4029 },
  { key: 'touchIconsSheet', file: 'touch_icons_sheet.png', label: '移动端触控图标', estimatedBytes: 893 },
  { key: 'modeIconsSheet', file: 'mode_icons_sheet.png', label: '挑战模式徽章', estimatedBytes: 961 },
  { key: 'trainingDummySheet', file: 'training_dummy_sheet.png', label: '招式道场演武木桩', estimatedBytes: 2557 },
  { key: 'companionTacticsSheet', file: 'companion_tactics_sheet.png', label: 'AI 战术指令徽章', estimatedBytes: 729 },
  { key: 'accessoriesSheet', file: 'accessories_sheet.png', label: '12 款实景像素配饰', estimatedBytes: 2207 },
  { key: 'accessoriesPortraitSheet', file: 'accessories_portrait_sheet.png', label: '12 款正脸头像配饰', estimatedBytes: 5474 },
  { key: 'affixesSheet', file: 'affixes_sheet.png', label: 'Boss 挑战词缀徽章', estimatedBytes: 761 },
  { key: 'eventsSheet', file: 'events_sheet.png', label: '随机事件与空投伞', estimatedBytes: 1045 },
  { key: 'toyboxSheet', file: 'toybox_sheet.png', label: '玩具箱 32×32 陈列图', estimatedBytes: 5190 },
  { key: 'toyboxMiniSheet', file: 'toybox_mini_sheet.png', label: '玩具箱 16×16 实景图', estimatedBytes: 1856 },
  { key: 'customBadgesSheet', file: 'custom_badges_sheet.png', label: '沙盒紫晶纪念角标', estimatedBytes: 1010 },
  { key: 'microIconsSheet', file: 'micro_icons_sheet.png', label: '限时微挑战图标', estimatedBytes: 637 },
] as const;

export const SPRITE_ASSET_COUNT = SPRITE_ASSET_MANIFEST.length;
export const SPRITE_ESTIMATED_TOTAL_BYTES = SPRITE_ASSET_MANIFEST.reduce(
  (sum, item) => sum + item.estimatedBytes,
  0,
);

/** 加载回调配置（可选，保持无参调用完全向后兼容） */
export interface LoadSpriteAssetsOptions {
  onProgress?: (progress: SpriteLoadProgress) => void;
  /** 单资源失败后的最大自动重试次数，默认 1 */
  maxRetries?: number;
}

/** 精灵图精确切片矩形（与 scripts/generate_sprites.py 一致） */
export const PROP_RECTS = {
  boxIntact: { x: 0, y: 16, w: 32, h: 32 },
  boxDamaged: { x: 32, y: 16, w: 32, h: 32 },
  catTower: { x: 64, y: 0, w: 40, h: 48 },
  yarnProp: { x: 104, y: 28, w: 20, h: 20 },
  catBed: { x: 124, y: 20, w: 36, h: 28 },
  bookStackIntact: { x: 160, y: 16, w: 32, h: 32 },
  bookStackDamaged: { x: 192, y: 16, w: 32, h: 32 },
  planterIntact: { x: 224, y: 16, w: 32, h: 32 },
  planterDamaged: { x: 256, y: 16, w: 32, h: 32 },
  greenhousePotIntact: { x: 288, y: 16, w: 32, h: 32 },
  greenhousePotDamaged: { x: 320, y: 16, w: 32, h: 32 },
  cafeMugIntact: { x: 352, y: 16, w: 32, h: 32 },
  cafeMugDamaged: { x: 384, y: 16, w: 32, h: 32 },
  onsenTubIntact: { x: 416, y: 16, w: 32, h: 32 },
  onsenTubDamaged: { x: 448, y: 16, w: 32, h: 32 },
} as const;

export const ITEM_RECTS = {
  fish: { x: 0, y: 0, w: 16, h: 16 },
  catnip: { x: 16, y: 0, w: 16, h: 16 },
  can: { x: 32, y: 0, w: 16, h: 16 },
} as const;

/** 加载单张像素图片并尝试提前完成异步解码（失败可按次短延迟重试） */
async function loadImageWithRetry(
  url: string,
  label: string,
  maxRetries: number,
): Promise<HTMLImageElement> {
  let attempt = 0;
  while (true) {
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.decoding = 'async';
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error(`无法加载像素精灵资源: ${label} (${url})`));
        el.src = attempt > 0 ? `${url}?retry=${attempt}` : url;
      });
      if (typeof img.decode === 'function') {
        try {
          await img.decode();
        } catch {
          // 部分无头环境或重复解码可能拒绝 decode，已触发 onload 即视为可用
        }
      }
      return img;
    } catch (err) {
      if (attempt >= maxRetries) throw err;
      attempt += 1;
      await new Promise((r) => setTimeout(r, 120 * attempt));
    }
  }
}

/** 并发加载全部像素资产，并实时向调用方上报平滑预加载进度 */
export async function loadSpriteAssets(
  options: LoadSpriteAssetsOptions = {},
): Promise<SpriteAssets> {
  const base = `${import.meta.env.BASE_URL}assets/sprites/`;
  const maxRetries = Math.max(0, Math.min(3, Math.floor(options.maxRetries ?? 1)));
  const startTs = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const nowFn = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

  let loadedCount = 0;
  let loadedBytes = 0;
  let prevRatio = 0;
  const failedFiles: string[] = [];
  const result = {} as Record<keyof SpriteAssets, HTMLImageElement>;

  const report = (label: string): void => {
    const progress = computePreloadProgress({
      loadedCount,
      totalCount: SPRITE_ASSET_COUNT,
      loadedBytes,
      totalBytes: SPRITE_ESTIMATED_TOTAL_BYTES,
      previousRatio: prevRatio,
      currentAssetLabel: label,
      failedFiles,
      elapsedMs: nowFn() - startTs,
    });
    prevRatio = progress.ratio;
    options.onProgress?.(progress);
  };

  report('准备精灵清单');

  const settled = await Promise.allSettled(
    SPRITE_ASSET_MANIFEST.map(async (entry) => {
      const img = await loadImageWithRetry(`${base}${entry.file}`, entry.label, maxRetries);
      result[entry.key] = img;
      loadedCount += 1;
      loadedBytes += entry.estimatedBytes;
      report(entry.label);
    }),
  );

  for (let i = 0; i < settled.length; i++) {
    if (settled[i].status === 'rejected') {
      failedFiles.push(SPRITE_ASSET_MANIFEST[i].file);
    }
  }

  if (failedFiles.length > 0) {
    report('资源加载异常');
    throw new Error(`共有 ${failedFiles.length} 项像素素材加载失败：${failedFiles.slice(0, 4).join('、')}`);
  }

  return result as SpriteAssets;
}

/** 获取指定角色头像的静态 URL（供标题/选角 DOM 展示） */
export function getPortraitUrl(catId: 'haru' | 'chuyi'): string {
  return `${import.meta.env.BASE_URL}assets/sprites/${catId}_portrait.png`;
}

/** 获取肉鸽强化词条图标精灵表 URL（供三选一卡片切片展示） */
export function getUpgradesSheetUrl(): string {
  return `${import.meta.env.BASE_URL}assets/sprites/upgrades_sheet.png`;
}

/** 获取指定 Boss 徽章头像静态 URL（供 Boss 图鉴弹窗展示） */
export function getBossIconUrl(iconFile: string): string {
  return `${import.meta.env.BASE_URL}assets/sprites/${iconFile}`;
}

/** 获取指定敌人精灵表静态 URL（供全敌人图鉴预览） */
export function getSpriteUrl(file: string): string {
  return `${import.meta.env.BASE_URL}assets/sprites/${file}`;
}

/** 获取成就徽章精灵表 URL */
export function getAchievementsSheetUrl(): string {
  return `${import.meta.env.BASE_URL}assets/sprites/achievements_sheet.png`;
}

/** 获取双猫小窝装扮精灵表 URL */
export function getNestDecorSheetUrl(): string {
  return `${import.meta.env.BASE_URL}assets/sprites/nest_decor_sheet.png`;
}

/** 获取移动端触控按钮像素图标表 URL（80×16，5 枚 16×16） */
export function getTouchIconsSheetUrl(): string {
  return `${import.meta.env.BASE_URL}assets/sprites/touch_icons_sheet.png`;
}

/** 获取三大游戏模式徽章像素图标表 URL（64×16，4 枚 16×16） */
export function getModeIconsSheetUrl(): string {
  return `${import.meta.env.BASE_URL}assets/sprites/mode_icons_sheet.png`;
}

/** 获取双猫像素外观配饰图标/精灵表 URL（160×16，10 枚 16×16） */
export function getAccessoriesSheetUrl(): string {
  return `${import.meta.env.BASE_URL}assets/sprites/accessories_sheet.png`;
}

/** 获取进阶 Boss 挑战词缀像素图标表 URL（48×16，3 枚 16×16） */
export function getAffixesSheetUrl(): string {
  return `${import.meta.env.BASE_URL}assets/sprites/affixes_sheet.png`;
}

/** 获取限时微挑战像素图标表 URL（32×16，2 枚 16×16：残影沙漏 / 悬赏星靶） */
export function getMicroIconsSheetUrl(): string {
  return `${import.meta.env.BASE_URL}assets/sprites/micro_icons_sheet.png`;
}

/** 获取「喵星玩具箱」像素纪念品陈列图 URL（320×32，10 枚 32×32） */
export function getToyboxSheetUrl(): string {
  return `${import.meta.env.BASE_URL}assets/sprites/toybox_sheet.png`;
}

/** 获取「自定义挑战房」专属紫晶外观纪念角标图 URL（64×16，4 枚 16×16） */
export function getCustomBadgesSheetUrl(): string {
  return `${import.meta.env.BASE_URL}assets/sprites/custom_badges_sheet.png`;
}

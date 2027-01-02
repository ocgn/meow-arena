/**
 * 精灵表与像素头像加载器
 * 使用 import.meta.env.BASE_URL 兼容本地 dev 与 GitHub Pages `/meow-arena/` 子路径。
 */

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
} as const;

export const ITEM_RECTS = {
  fish: { x: 0, y: 0, w: 16, h: 16 },
  catnip: { x: 16, y: 0, w: 16, h: 16 },
  can: { x: 32, y: 0, w: 16, h: 16 },
} as const;

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`无法加载像素精灵资源: ${url}`));
    img.src = url;
  });
}

/** 并发加载全部像素资产 */
export async function loadSpriteAssets(): Promise<SpriteAssets> {
  const base = `${import.meta.env.BASE_URL}assets/sprites/`;
  const [
    haruSheet,
    chuyiSheet,
    haruPortrait,
    chuyiPortrait,
    mouseSheet,
    yarnSheet,
    robovacSheet,
    bossRobovacSheet,
    bossIcon,
    bossGolemSheet,
    bossGolemIcon,
    bossHoundSheet,
    bossHoundIcon,
    bossNighthawkSheet,
    bossNighthawkIcon,
    bossEspressoSheet,
    bossEspressoIcon,
    eliteMouseSheet,
    eliteYarnSheet,
    eliteCrown,
    propsSheet,
    itemsSheet,
    upgradesSheet,
    duoEmblem,
    achievementsSheet,
    nestDecorSheet,
    touchIconsSheet,
    modeIconsSheet,
    trainingDummySheet,
    companionTacticsSheet,
    accessoriesSheet,
    accessoriesPortraitSheet,
    affixesSheet,
    eventsSheet,
    toyboxSheet,
    toyboxMiniSheet,
    customBadgesSheet,
    microIconsSheet,
  ] = await Promise.all([
    loadImage(`${base}haru_sheet.png`),
    loadImage(`${base}chuyi_sheet.png`),
    loadImage(`${base}haru_portrait.png`),
    loadImage(`${base}chuyi_portrait.png`),
    loadImage(`${base}mouse_sheet.png`),
    loadImage(`${base}yarn_sheet.png`),
    loadImage(`${base}robovac_sheet.png`),
    loadImage(`${base}boss_robovac_sheet.png`),
    loadImage(`${base}boss_icon.png`),
    loadImage(`${base}boss_vacuum_golem_sheet.png`),
    loadImage(`${base}boss_golem_icon.png`),
    loadImage(`${base}boss_mecha_hound_sheet.png`),
    loadImage(`${base}boss_hound_icon.png`),
    loadImage(`${base}boss_nighthawk_sheet.png`),
    loadImage(`${base}boss_nighthawk_icon.png`),
    loadImage(`${base}boss_espresso_titan_sheet.png`),
    loadImage(`${base}boss_espresso_icon.png`),
    loadImage(`${base}elite_mouse_sheet.png`),
    loadImage(`${base}elite_yarn_sheet.png`),
    loadImage(`${base}elite_crown.png`),
    loadImage(`${base}props_sheet.png`),
    loadImage(`${base}items_sheet.png`),
    loadImage(`${base}upgrades_sheet.png`),
    loadImage(`${base}duo_emblem.png`),
    loadImage(`${base}achievements_sheet.png`),
    loadImage(`${base}nest_decor_sheet.png`),
    loadImage(`${base}touch_icons_sheet.png`),
    loadImage(`${base}mode_icons_sheet.png`),
    loadImage(`${base}training_dummy_sheet.png`),
    loadImage(`${base}companion_tactics_sheet.png`),
    loadImage(`${base}accessories_sheet.png`),
    loadImage(`${base}accessories_portrait_sheet.png`),
    loadImage(`${base}affixes_sheet.png`),
    loadImage(`${base}events_sheet.png`),
    loadImage(`${base}toybox_sheet.png`),
    loadImage(`${base}toybox_mini_sheet.png`),
    loadImage(`${base}custom_badges_sheet.png`),
    loadImage(`${base}micro_icons_sheet.png`),
  ]);

  return {
    haruSheet,
    chuyiSheet,
    haruPortrait,
    chuyiPortrait,
    mouseSheet,
    yarnSheet,
    robovacSheet,
    bossRobovacSheet,
    bossIcon,
    bossGolemSheet,
    bossGolemIcon,
    bossHoundSheet,
    bossHoundIcon,
    bossNighthawkSheet,
    bossNighthawkIcon,
    bossEspressoSheet,
    bossEspressoIcon,
    eliteMouseSheet,
    eliteYarnSheet,
    eliteCrown,
    propsSheet,
    itemsSheet,
    upgradesSheet,
    duoEmblem,
    achievementsSheet,
    nestDecorSheet,
    touchIconsSheet,
    modeIconsSheet,
    trainingDummySheet,
    companionTacticsSheet,
    accessoriesSheet,
    accessoriesPortraitSheet,
    affixesSheet,
    eventsSheet,
    toyboxSheet,
    toyboxMiniSheet,
    customBadgesSheet,
    microIconsSheet,
  };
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

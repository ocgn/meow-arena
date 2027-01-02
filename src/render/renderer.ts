/**
 * 《喵星竞技场（Meow Arena）》高精细像素主渲染器
 * - 严格保持 imageSmoothingEnabled = false
 * - 2.5D 轻俯视 Y-sort 排序（角色、敌人、障碍物、掉落道具）
 * - 复古像素街机 HUD（64×64 像素立绘头像缩放至 32×32 + 血条/能量/切换徽章/波次/连击）
 */

import { ARENA_DECOR, ARENA_THEME_ORDER, ARENA_THEMES, THEME_TRANSITION_DURATION } from '../game/arena';
import { BOSS_AFFIX_DEFS } from '../game/affixes';
import {
  COMBO_CHALLENGE_MILESTONE_ORDER,
  COMBO_CHALLENGE_REWARDS,
  COMBO_EXPIRE_TIME,
  COMBO_RANK_POP_DURATION,
  DASH_CANCEL_WINDOW,
  getComboRankDef,
  getComboRankProgress,
} from '../game/combo-style';
import { COOP_HUD_CONTROLS_LINE } from '../game/coop';
import { ARENA_EVENT_DEFS, getActiveArenaEventSlots, isGoldenCatnipActive } from '../game/events';
import { getActiveWeatherResonance, WEATHER_DEFS, WEATHER_RESONANCE_DEFS, type WeatherId } from '../game/weather';
import { formatDuration, GAME_MODE_DEFS, getModeWaveLabel, type HistoryFilterMode } from '../game/modes';
import { formatMicroCountdown } from '../game/micro-challenges';
import {
  getSkitCurrentLine,
  getSkitVisibleText,
  SKIT_BOX_RECT,
  SKIT_SKIP_RECT,
} from '../game/skit';
import {
  BULLET_TIME_DURATION,
  CAT_CONFIGS,
  CATNIP_DURATION,
  CHARGE_MAX_TIME,
  CHARGE_TIER1_TIME,
  getPartnerCat,
  SWAP_COOLDOWN,
} from '../game/characters';
import {
  COMPANION_COMMAND_DEFS,
  COMPANION_GUARD_AURA_RANGE,
  computeCompanionSyncMods,
} from '../game/companion-ai';
import {
  BOSS_LASER_LENGTH,
  ESPRESSO_BEAM_LENGTH,
  ESPRESSO_STEAM_LENGTH,
  GOLEM_SUCTION_RADIUS,
  HOUND_CHAIN_LENGTH,
  NIGHTHAWK_DIVE_LENGTH,
  ONSEN_CANNON_LENGTH,
} from '../game/simulation';
import { TRAINING_DRILL_DEFS, TRAINING_DRILL_ORDER } from '../game/training';
import { NEST_DECORS } from '../game/meta';
import { TOYBOX_DEFS } from '../game/toybox';
import {
  type ArenaThemeId,
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  type CatAnimState,
  type CatId,
  type Enemy,
  type EquippedAccessories,
  type EventAirdrop,
  type GameState,
  type Obstacle,
  type Pickup,
  type TrainingDummy,
} from '../game/types';
import {
  type AccessibilitySettings,
  computeShakeOffset,
  createDefaultAccessibilitySettings,
  formatHudControlsLine,
  formatKeyCode,
} from '../game/settings';
import { getActiveSynergies, getActiveUpgrades } from '../game/upgrades';
import { getDuoUltVariantDef, resolveDuoUltVariant } from '../game/duo-ult';
import {
  formatEndlessTrialLabel,
  TOUR_LOOP_AFFIX_DEFS,
} from '../game/endless-trial';
import { BOSS_CODEX_DEFS } from '../game/codex';
import type { MoveFrameSpec } from '../game/move-encyclopedia';
import { buildArenaBackground } from './arena-cache';
import { getSpriteAccessoryPlacements } from './accessory-anchors';
import { ITEM_RECTS, PROP_RECTS, type SpriteAssets } from './assets';
import { drawEnemyOrb, drawParticle, drawProjectile } from './particles';
import { renderShareCardCanvas } from './share-card';
import { renderComparisonChartCanvas } from './compare-chart';
import { renderPolaroidCanvas } from './polaroid-card';
import { SkinPaletteCache } from './skin-palette';

/** 确定性飘浮阳光微尘粒子种子（避开每帧随机抖动） */
const SUN_DUST_SEEDS = Array.from({ length: 16 }, (_, i) => ({
  baseX: 88 + ((i * 29) % 112),
  baseY: 66 + ((i * 37) % 108),
  speedX: 3 + (i % 4) * 1.1,
  phase: i * 1.37,
  big: i % 5 === 0,
}));

/** 暮光阳台飘浮萤火/落瓣种子 */
const BALCONY_FIREFLY_SEEDS = Array.from({ length: 14 }, (_, i) => ({
  baseX: 48 + ((i * 37) % 384),
  baseY: 74 + ((i * 29) % 156),
  driftX: 6 + (i % 3) * 3.5,
  phase: i * 1.73,
  warm: i % 3 !== 0,
}));

/** 深夜书房窗外眨眼繁星种子 */
const STUDY_STAR_SEEDS = Array.from({ length: 18 }, (_, i) => ({
  x: 82 + ((i * 19 + (i % 3) * 7) % 58),
  y: 12 + ((i * 11 + (i % 2) * 5) % 24),
  phase: i * 0.91,
  cross: i % 6 === 0,
}));

/** 深夜书房月光微尘种子 */
const STUDY_DUST_SEEDS = Array.from({ length: 12 }, (_, i) => ({
  baseX: i < 7 ? 78 + ((i * 23) % 120) : 340 + ((i * 19) % 106),
  baseY: 70 + ((i * 31) % 126),
  phase: i * 1.41,
  isWarm: i >= 7,
}));

/** 暖阳温室飘落花瓣与晨露光粒种子 */
const GREENHOUSE_PETAL_SEEDS = Array.from({ length: 16 }, (_, i) => ({
  baseX: 36 + ((i * 31) % 410),
  speedY: 11 + (i % 4) * 3.4,
  driftX: 8 + (i % 3) * 3.2,
  phase: i * 1.63,
  tint: i % 4,
}));

/** 雨夜窗台咖啡角：玻璃斜雨丝、慢速滑落水珠与室内暖灯微尘种子 */
const CAFE_RAIN_SEEDS = Array.from({ length: 24 }, (_, i) => ({
  u: (i * 29 + (i % 5) * 11) % 120,
  v: (i * 17) % 33,
  speed: 34 + (i % 4) * 14,
  len: 4 + (i % 3) * 2,
  bright: i % 3 === 0,
}));

const CAFE_DROPLET_SEEDS = Array.from({ length: 8 }, (_, i) => ({
  winIdx: i % 3,
  xOff: 12 + ((i * 27 + 9) % 94),
  speed: 2.8 + (i % 3) * 1.1,
  phase: i * 3.7,
}));

const CAFE_DUST_SEEDS = Array.from({ length: 12 }, (_, i) => ({
  baseX: 44 + ((i * 37) % 392),
  baseY: 74 + ((i * 29) % 136),
  phase: i * 1.27,
  warm: i % 3 !== 0,
}));

/** 晴雪露台温泉角：晴空飘雪、浮云与钻石星尘微光种子 */
const ONSEN_SNOW_SEEDS = Array.from({ length: 18 }, (_, i) => ({
  baseX: 28 + ((i * 29 + (i % 5) * 9) % 424),
  speedY: 13 + (i % 4) * 3.8,
  driftX: -7 - (i % 3) * 2.5,
  phase: i * 1.51,
  size: i % 4 === 0 ? 2 : 1,
  sparkle: i % 6 === 0,
}));

const ONSEN_CLOUD_SEEDS = [
  { x0: 54, y: 12, w: 28, speed: 3.1 },
  { x0: 176, y: 10, w: 34, speed: 2.3 },
  { x0: 320, y: 14, w: 26, speed: 3.6 },
] as const;

/** 无尽守护动态天气确定性种子（暖风叶/细雨丝/雨点涟漪/轻雪粒/金辉尘） */
const WEATHER_BREEZE_SEEDS = Array.from({ length: 18 }, (_, i) => ({
  baseX: (i * 31 + 17) % 440,
  baseY: 64 + ((i * 23) % 176),
  speedX: 28 + (i % 4) * 9,
  speedY: 7 + (i % 3) * 3,
  phase: i * 1.43,
  tint: i % 3,
}));

const WEATHER_DRIZZLE_SEEDS = Array.from({ length: 34 }, (_, i) => ({
  baseX: (i * 37 + (i % 5) * 13) % 460,
  baseY: (i * 29) % 210,
  speed: 126 + (i % 4) * 26,
  len: 5 + (i % 3) * 2,
  bright: i % 4 === 0,
}));

const WEATHER_RIPPLE_SEEDS = Array.from({ length: 7 }, (_, i) => ({
  x: 44 + ((i * 61 + 29) % 392),
  y: 86 + ((i * 47 + 19) % 146),
  phase: i * 0.71,
}));

const WEATHER_SNOW_SEEDS = Array.from({ length: 24 }, (_, i) => ({
  baseX: (i * 27 + (i % 4) * 11) % 452,
  speedY: 18 + (i % 4) * 5,
  driftX: -12 - (i % 3) * 4,
  phase: i * 1.31,
  big: i % 5 === 0,
}));

const WEATHER_GOLDEN_SEEDS = Array.from({ length: 16 }, (_, i) => ({
  baseX: 30 + ((i * 31) % 420),
  baseY: 66 + ((i * 29) % 172),
  phase: i * 1.67,
  big: i % 4 === 0,
}));

/** Y-sort 可渲染条目 */
interface DrawableEntry {
  sortY: number;
  draw: () => void;
}

/** 根据角色动画状态与时间计算精灵表 (row, col) */
function getCatFrame(anim: CatAnimState, animTime: number, comboStep: number): { row: number; col: number } {
  switch (anim) {
    case 'idle':
      return { row: 0, col: Math.floor(animTime * 4.2) % 4 };
    case 'run':
      return { row: 1, col: Math.floor(animTime * 10.5) % 6 };
    case 'attack': {
      const base = Math.max(0, Math.min(2, comboStep - 1)) * 2;
      const offset = animTime > 0.09 ? 1 : 0;
      return { row: 2, col: base + offset };
    }
    case 'dodge':
      return { row: 3, col: Math.floor(animTime * 18) % 4 };
    case 'ult':
      return { row: 4, col: Math.min(3, Math.floor(animTime * 8.5)) };
    case 'hurt':
      return { row: 5, col: Math.min(2, Math.floor(animTime * 10)) };
    case 'victory':
      // 胜利踩奶撒娇 3 帧流畅循环（col 3 左爪踩奶 / col 4 右爪踩奶 / col 5 呼噜微笑）
      return { row: 5, col: 3 + (Math.floor(animTime * 4.5) % 3) };
    case 'charge':
      // 蓄力帧约定：外部按蓄力聚气(0/1)或重击爆发(2/3)映射 animTime
      return { row: 6, col: Math.max(0, Math.min(3, Math.floor(animTime))) };
  }
}

/** 绘制绝对锐利的 1px 像素点阵「AI」小徽标（7×5 字模，杜绝小字号 Canvas 字体发糊） */
function drawPixelAiBadge(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  topY: number,
  fgColor: string,
  bgColor = '#121018',
  borderColor?: string,
): void {
  const bx = Math.round(centerX - 6);
  const by = Math.round(topY);
  const bw = 13;
  const bh = 9;
  ctx.fillStyle = bgColor;
  ctx.fillRect(bx, by, bw, bh);
  if (borderColor) {
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1;
    ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
  }
  ctx.fillStyle = fgColor;
  // 字母 A (3×5, 偏移 x+3, y+2)
  const ax = bx + 3;
  const ay = by + 2;
  ctx.fillRect(ax + 1, ay, 1, 1);
  ctx.fillRect(ax, ay + 1, 1, 4);
  ctx.fillRect(ax + 2, ay + 1, 1, 4);
  ctx.fillRect(ax + 1, ay + 3, 1, 1);
  // 字母 I (3×5, 偏移 x+7, y+2)
  const ix = bx + 7;
  ctx.fillRect(ix, ay, 3, 1);
  ctx.fillRect(ix + 1, ay + 1, 1, 3);
  ctx.fillRect(ix, ay + 4, 3, 1);
}

/** 绘制绝对锐利的 1px 像素点阵「P1 / P2」小徽标（双人同屏合作标识） */
function drawPixelPlayerBadge(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  topY: number,
  playerNum: 1 | 2,
  fgColor: string,
  bgColor = '#121018',
  borderColor?: string,
): void {
  const bx = Math.round(centerX - 6);
  const by = Math.round(topY);
  const bw = 13;
  const bh = 9;
  ctx.fillStyle = bgColor;
  ctx.fillRect(bx, by, bw, bh);
  if (borderColor) {
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1;
    ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
  }
  ctx.fillStyle = fgColor;
  const ay = by + 2;
  // 字母 P (3×5, 偏移 x+2)
  const px = bx + 2;
  ctx.fillRect(px, ay, 1, 5);
  ctx.fillRect(px, ay, 3, 1);
  ctx.fillRect(px + 2, ay + 1, 1, 1);
  ctx.fillRect(px, ay + 2, 3, 1);
  // 数字 1 / 2 (3×5, 偏移 x+7)
  const nx = bx + 7;
  if (playerNum === 1) {
    ctx.fillRect(nx + 1, ay, 1, 4);
    ctx.fillRect(nx, ay + 1, 1, 1);
    ctx.fillRect(nx, ay + 4, 3, 1);
  } else {
    ctx.fillRect(nx, ay, 3, 1);
    ctx.fillRect(nx + 2, ay + 1, 1, 1);
    ctx.fillRect(nx, ay + 2, 3, 1);
    ctx.fillRect(nx, ay + 3, 1, 1);
    ctx.fillRect(nx, ay + 4, 3, 1);
  }
}

/** 带清晰深色描边的像素文本绘制 */
function drawOutlinedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  size = 8,
  align: CanvasTextAlign = 'left',
  outlineColor = '#1B1614',
): void {
  ctx.font = `bold ${size}px "Courier New", "Microsoft YaHei", monospace`;
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
  ctx.fillStyle = outlineColor;
  const rx = Math.round(x);
  const ry = Math.round(y);
  ctx.fillText(text, rx - 1, ry);
  ctx.fillText(text, rx + 1, ry);
  ctx.fillText(text, rx, ry - 1);
  ctx.fillText(text, rx, ry + 1);
  ctx.fillStyle = color;
  ctx.fillText(text, rx, ry);
}

export class GameRenderer {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly bgs: Record<ArenaThemeId, HTMLCanvasElement>;
  private readonly tintCanvas: HTMLCanvasElement;
  private readonly tintCtx: CanvasRenderingContext2D;
  private readonly assets: SpriteAssets;
  private readonly skinCache = new SkinPaletteCache();
  private mousePos: { x: number; y: number } | null = null;
  private touchMode = false;
  private accessibility: AccessibilitySettings = createDefaultAccessibilitySettings();
  private activeHaruSkin = 'classic';
  private activeChuyiSkin = 'classic';
  private activeHaruAccessories: EquippedAccessories | null = null;
  private activeChuyiAccessories: EquippedAccessories | null = null;

  constructor(canvas: HTMLCanvasElement, assets: SpriteAssets) {
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.ctx.imageSmoothingEnabled = false;
    this.assets = assets;
    // 预烘焙全部六套主题离屏背景，切换零卡顿
    this.bgs = {
      living: buildArenaBackground('living'),
      balcony: buildArenaBackground('balcony'),
      study: buildArenaBackground('study'),
      greenhouse: buildArenaBackground('greenhouse'),
      cafe: buildArenaBackground('cafe'),
      onsen: buildArenaBackground('onsen'),
    };

    // 复用离屏闪白着色画布（适配最大 64×64 Boss 精灵）
    this.tintCanvas = document.createElement('canvas');
    this.tintCanvas.width = 64;
    this.tintCanvas.height = 64;
    this.tintCtx = this.tintCanvas.getContext('2d')!;
    this.tintCtx.imageSmoothingEnabled = false;
  }

  /** 更新鼠标在逻辑画布内的准星位置 */
  public setMousePos(pos: { x: number; y: number } | null): void {
    this.mousePos = pos;
  }

  /** 设置是否处于触控虚拟按键模式（自动隐藏底部桌面键位条与鼠标准星） */
  public setTouchMode(enabled: boolean): void {
    this.touchMode = enabled;
  }

  /** 应用无障碍与自定义键位设置（屏震强度、减少闪烁、高对比度预警描边与键位提示） */
  public setAccessibilitySettings(settings: AccessibilitySettings): void {
    this.accessibility = {
      ...settings,
      keyBindings: { ...settings.keyBindings },
    };
  }

  /** 绘制统一的高对比度/常规线段预警（高对比模式叠加加粗深黑底描边） */
  private strokeTelegraphLine(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    color: string,
    width: number,
    dash: number[],
  ): void {
    const ctx = this.ctx;
    if (this.accessibility.highContrastTelegraph) {
      ctx.setLineDash([]);
      ctx.strokeStyle = '#09060C';
      ctx.lineWidth = width + 4;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
    ctx.setLineDash(dash);
    ctx.strokeStyle = this.accessibility.highContrastTelegraph ? '#FFF176' : color;
    ctx.lineWidth = this.accessibility.highContrastTelegraph ? width + 1 : width;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  /** 绘制统一的高对比度/常规椭圆预警圈（高对比模式叠加深黑外圈 + 亮黄主描边） */
  private strokeTelegraphEllipse(
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    color: string,
    width: number,
    dash: number[],
  ): void {
    const ctx = this.ctx;
    if (this.accessibility.highContrastTelegraph) {
      ctx.setLineDash([]);
      ctx.strokeStyle = '#09060C';
      ctx.lineWidth = width + 4;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.setLineDash(dash);
    ctx.strokeStyle = this.accessibility.highContrastTelegraph ? '#FFF176' : color;
    ctx.lineWidth = this.accessibility.highContrastTelegraph ? width + 1 : width;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  /** 绘制高对比度预警标签文字（高对比度模式下加黄底黑字徽标提升可读性） */
  private drawTelegraphLabel(text: string, x: number, y: number, color: string, size = 8): void {
    const ctx = this.ctx;
    if (!this.accessibility.highContrastTelegraph) {
      drawOutlinedText(ctx, text, x, y, color, size, 'center');
      return;
    }
    ctx.save();
    ctx.font = `bold ${size}px "Courier New", "Microsoft YaHei", monospace`;
    const w = Math.ceil(ctx.measureText(text).width) + 6;
    const h = size + 4;
    const rx = Math.round(x - w / 2);
    const ry = Math.round(y - 1);
    ctx.fillStyle = '#09060C';
    ctx.fillRect(rx - 1, ry - 1, w + 2, h + 2);
    ctx.fillStyle = '#FFF176';
    ctx.fillRect(rx, ry, w, h);
    ctx.fillStyle = '#09060C';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(text, Math.round(x), Math.round(y + 1));
    ctx.restore();
  }

  /** 获取指定猫咪当前皮肤与可选三槽配饰的 64×64 像素头像 URL（供选角与小窝预览） */
  public getPortraitUrlForSkin(
    catId: CatId,
    skinId: string,
    accessories?: EquippedAccessories | null,
  ): string {
    const baseImg = catId === 'haru' ? this.assets.haruPortrait : this.assets.chuyiPortrait;
    return this.skinCache.getComposedPortraitUrl(
      catId,
      skinId,
      baseImg,
      this.assets.accessoriesPortraitSheet,
      accessories,
    );
  }

  /** 生成 960×540 精细像素风分享战报卡片 Canvas（复用背景与换肤缓存） */
  public createShareCardCanvas(entry: import('../game/types').BattleHistoryEntry): HTMLCanvasElement {
    return renderShareCardCanvas(entry, {
      assets: this.assets,
      skinCache: this.skinCache,
      getBackground: (theme) => this.bgs[theme] ?? this.bgs.living,
      versionLabel: 'v0.55',
    });
  }

  /** 生成 960×540 精细像素风最近战绩对比曲线图 Canvas */
  public createComparisonChartCanvas(
    history: readonly import('../game/types').BattleHistoryEntry[],
    filterMode: HistoryFilterMode = 'all',
  ): HTMLCanvasElement {
    return renderComparisonChartCanvas(history, {
      assets: this.assets,
      getBackground: (theme) => this.bgs[theme] ?? this.bgs.living,
      versionLabel: 'v0.55',
      filterMode,
    });
  }

  /** 生成 800×960 双猫凯旋/日常像素拍立得合照 Canvas（同步皮肤、三槽配饰、小窝装扮与胜场称号） */
  public createPolaroidCanvas(snapshot: import('../game/polaroid').PolaroidSnapshot): HTMLCanvasElement {
    return renderPolaroidCanvas(snapshot, {
      assets: this.assets,
      skinCache: this.skinCache,
      getBackground: (theme) => this.bgs[theme] ?? this.bgs.living,
      versionLabel: 'v0.55',
    });
  }

  /**
   * 渲染「喵星档案 → 招式百科」单帧像素动作剧场（112×64 原生像素，CSS 2× 整数放大）
   * - 同步当前装备的双猫皮肤与三槽叠戴配饰；
   * - 支持单猫招式特效（闪避残影 / 聚气光环 / 冲击星芒 / 声浪）与双猫合体阵法同屏预览。
   */
  public renderMovePreview(
    canvas: HTMLCanvasElement,
    opts: {
      catId: CatId;
      frame: MoveFrameSpec;
      isDuo?: boolean;
      haruSkin: string;
      chuyiSkin: string;
      haruAcc?: EquippedAccessories | null;
      chuyiAcc?: EquippedAccessories | null;
    },
  ): void {
    const w = 112;
    const h = 64;
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;

    const haruAcc = opts.haruAcc ?? { head: null, neck: null, face: null };
    const chuyiAcc = opts.chuyiAcc ?? { head: null, neck: null, face: null };

    // 1. 复古暖木道场底墙与拼花地板（深暖低饱和对比，突出银猫与金猫）
    ctx.fillStyle = '#241B19';
    ctx.fillRect(0, 0, w, 20);
    ctx.fillStyle = '#332520';
    ctx.fillRect(0, 18, w, 3);
    ctx.fillStyle = '#4B3629';
    ctx.fillRect(0, 21, w, 1);

    const tileA = opts.frame.fx === 'duo_comet' ? '#2A3342' : opts.frame.fx === 'duo_roar' ? '#3D2E20' : '#3C2D23';
    const tileB = opts.frame.fx === 'duo_comet' ? '#242C3A' : opts.frame.fx === 'duo_roar' ? '#35271B' : '#34261D';
    for (let ty = 22; ty < h; ty += 12) {
      for (let tx = 0; tx < w; tx += 16) {
        const checker = (Math.floor(tx / 16) + Math.floor(ty / 12)) % 2 === 0;
        ctx.fillStyle = checker ? tileA : tileB;
        ctx.fillRect(tx, ty, 16, 12);
      }
    }
    // 柔和聚光舞台圆垫
    ctx.fillStyle =
      opts.frame.fx === 'duo_comet'
        ? 'rgba(130, 214, 255, 0.14)'
        : opts.frame.fx === 'duo_roar'
          ? 'rgba(255, 212, 92, 0.16)'
          : 'rgba(240, 201, 117, 0.10)';
    ctx.beginPath();
    ctx.ellipse(56, 48, opts.isDuo ? 44 : 28, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    // 局部绘制椭圆像素阴影
    const drawLocalShadow = (cx: number, cy: number, rx: number, ry: number): void => {
      ctx.save();
      ctx.fillStyle = 'rgba(20, 12, 10, 0.42)';
      ctx.beginPath();
      ctx.ellipse(Math.round(cx), Math.round(cy), rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    // 局部绘制单色剪影残影
    const drawLocalTinted = (
      img: CanvasImageSource,
      sx: number,
      sy: number,
      dx: number,
      dy: number,
      flipX: boolean,
      color: string,
    ): void => {
      const tctx = this.tintCtx;
      tctx.globalCompositeOperation = 'source-over';
      tctx.clearRect(0, 0, 48, 48);
      tctx.drawImage(img, sx, sy, 48, 48, 0, 0, 48, 48);
      tctx.globalCompositeOperation = 'source-in';
      tctx.fillStyle = color;
      tctx.fillRect(0, 0, 48, 48);
      if (flipX) {
        ctx.save();
        ctx.translate(dx + 48, dy);
        ctx.scale(-1, 1);
        ctx.drawImage(this.tintCanvas, 0, 0, 48, 48, 0, 0, 48, 48);
        ctx.restore();
      } else {
        ctx.drawImage(this.tintCanvas, 0, 0, 48, 48, dx, dy, 48, 48);
      }
    };

    // 辅助内部绘制：直接按指定 (row, col) 绘制单帧猫咪与三槽配饰
    const drawExactCat = (
      cid: CatId,
      cx: number,
      cy: number,
      facing: 1 | -1,
      row: number,
      col: number,
      alpha = 1,
      tintColor?: string,
    ): void => {
      const baseSheet = cid === 'haru' ? this.assets.haruSheet : this.assets.chuyiSheet;
      const skinId = cid === 'haru' ? opts.haruSkin : opts.chuyiSkin;
      const equippedAcc = cid === 'haru' ? haruAcc : chuyiAcc;
      const sheet = this.skinCache.getSheet(cid, skinId, baseSheet);
      const sx = col * 48;
      const sy = row * 48;
      const dx = Math.round(cx - 24);
      const dy = Math.round(cy - 40);
      const placements = !tintColor ? getSpriteAccessoryPlacements(cid, row, col, equippedAcc) : [];

      ctx.save();
      ctx.globalAlpha = alpha;
      if (tintColor) {
        drawLocalTinted(sheet, sx, sy, dx, dy, facing === -1, tintColor);
      } else if (facing === -1) {
        ctx.translate(dx + 48, dy);
        ctx.scale(-1, 1);
        ctx.drawImage(sheet, sx, sy, 48, 48, 0, 0, 48, 48);
        for (const acc of placements) {
          ctx.drawImage(this.assets.accessoriesSheet, acc.iconIndex * 16, 0, 16, 16, acc.dx, acc.dy, 16, 16);
        }
      } else {
        ctx.drawImage(sheet, sx, sy, 48, 48, dx, dy, 48, 48);
        for (const acc of placements) {
          ctx.drawImage(
            this.assets.accessoriesSheet,
            acc.iconIndex * 16,
            0,
            16,
            16,
            dx + acc.dx,
            dy + acc.dy,
            16,
            16,
          );
        }
      }
      ctx.restore();
    };

    const fx = opts.frame.fx ?? 'none';

    // 2. 地面特效层（合体阵法 / 聚气环）
    if (fx === 'duo_comet') {
      // 冰蓝双层八角破甲符文阵
      ctx.strokeStyle = '#18324E';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(56, 48, 42, 11, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#AEEBFF';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(56, 48, 42, 11, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#DCE8F7';
      ctx.beginPath();
      ctx.ellipse(56, 48, 26, 7, 0, 0, Math.PI * 2);
      ctx.stroke();
      // 斜落银霜彗星拖尾
      ctx.strokeStyle = '#B8F2FF';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(22, 6);
      ctx.lineTo(38, 22);
      ctx.moveTo(76, 4);
      ctx.lineTo(90, 18);
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(37, 21, 3, 3);
      ctx.fillRect(89, 17, 3, 3);
    } else if (fx === 'duo_roar') {
      // 三层琥珀金海啸声浪扩散环
      const radii: Array<[number, number, string]> = [
        [46, 12, '#FF9E44'],
        [34, 9, '#FFE066'],
        [22, 6, '#FFF5C2'],
      ];
      for (const [rx, ry, col] of radii) {
        ctx.strokeStyle = '#3B1E0E';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(56, 48, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(56, 48, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (fx === 'charge_glow') {
      const ringCol = opts.catId === 'haru' ? '#9CEBFF' : '#FFE082';
      ctx.strokeStyle = ringCol;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(56, 48, 22, 7, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 3. 角色精灵渲染
    if (opts.isDuo) {
      const partnerId: CatId = opts.catId === 'haru' ? 'chuyi' : 'haru';
      const pRow = opts.frame.partnerRow ?? opts.frame.row;
      const pCol = opts.frame.partnerCol ?? opts.frame.col;
      const leadIsLeft = opts.catId === 'haru';
      const leftId: CatId = leadIsLeft ? opts.catId : partnerId;
      const rightId: CatId = leadIsLeft ? partnerId : opts.catId;
      const leftRow = leadIsLeft ? opts.frame.row : pRow;
      const leftCol = leadIsLeft ? opts.frame.col : pCol;
      const rightRow = leadIsLeft ? pRow : opts.frame.row;
      const rightCol = leadIsLeft ? pCol : opts.frame.col;
      const leftX = 31;
      const rightX = 81;

      // 先绘双猫后方共鸣光带，避免遮挡猫咪面容、黑爪垫与配饰
      ctx.strokeStyle = fx === 'duo_comet' ? 'rgba(174, 235, 255, 0.72)' : 'rgba(255, 224, 102, 0.78)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(leftX, 34);
      ctx.lineTo(rightX, 34);
      ctx.stroke();

      drawLocalShadow(leftX, 51, 12, 4);
      drawLocalShadow(rightX, 51, 12, 4);
      drawExactCat(leftId, leftX, 48, 1, leftRow, leftCol, 1);
      drawExactCat(rightId, rightX, 48, -1, rightRow, rightCol, 1);
    } else {
      drawLocalShadow(56, 51, 13, 5);
      // 闪避残影拖尾
      if (fx === 'dodge_trail') {
        const tint = opts.catId === 'haru' ? '#AEEBFF' : '#FFE082';
        drawExactCat(opts.catId, 34, 48, 1, opts.frame.row, opts.frame.col, 0.28, tint);
        drawExactCat(opts.catId, 44, 48, 1, opts.frame.row, opts.frame.col, 0.5, tint);
      }
      drawExactCat(opts.catId, 56, 48, 1, opts.frame.row, opts.frame.col, 1);
    }

    // 4. 前景冲击/声浪像素星芒
    if (fx === 'impact') {
      const starCol = opts.catId === 'haru' ? '#E4F7FF' : '#FFF1B8';
      ctx.fillStyle = starCol;
      ctx.fillRect(79, 26, 2, 10);
      ctx.fillRect(75, 30, 10, 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(79, 30, 2, 2);
      ctx.fillRect(85, 22, 2, 2);
      ctx.fillRect(73, 38, 2, 2);
    } else if (fx === 'roar') {
      ctx.strokeStyle = '#FF9E44';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(72, 32, 10, -0.75, 0.75);
      ctx.stroke();
      ctx.strokeStyle = '#FFF0A8';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(72, 32, 17, -0.8, 0.8);
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(86, 24, 2, 2);
      ctx.fillRect(92, 31, 2, 2);
    } else if (fx === 'charge_glow') {
      const sparkCol = opts.catId === 'haru' ? '#C2F4FF' : '#FFF3A8';
      ctx.fillStyle = sparkCol;
      ctx.fillRect(36, 22, 2, 2);
      ctx.fillRect(74, 18, 2, 2);
      ctx.fillRect(76, 36, 2, 2);
      ctx.fillRect(38, 39, 2, 2);
    }

    // 细边框装饰
    ctx.strokeStyle = opts.frame.keyFrame ? '#FFE066' : '#634A38';
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, w - 1, h - 1);
  }

  /** 绘制单帧完整画面 */
  public render(state: GameState): void {
    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = false;
    this.activeHaruSkin = state.meta.equippedHaruSkin;
    this.activeChuyiSkin = state.meta.equippedChuyiSkin;
    this.activeHaruAccessories = state.meta.equippedHaruAccessories;
    this.activeChuyiAccessories = state.meta.equippedChuyiAccessories;

    // 屏幕震动偏移（严格遵循无障碍屏震强度倍率）
    const shake = computeShakeOffset(
      state.time,
      state.shakeTimer,
      state.shakeMagnitude,
      this.accessibility.shakeIntensity,
    );
    const sx = shake.x;
    const sy = shake.y;

    const themeDef = ARENA_THEMES[state.arenaTheme];
    ctx.save();
    ctx.fillStyle = themeDef.frameBg;
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    ctx.translate(sx, sy);

    // 1. 预烘焙多主题竞技场背景
    ctx.drawImage(this.bgs[state.arenaTheme], 0, 0);

    // 1.5 分主题动态环境细节（客厅/阳台/温室/咖啡/温泉/书房）
    if (state.arenaTheme === 'living') {
      this.drawWindowClouds(state.time);
      this.drawWallClock(state.time);
    } else if (state.arenaTheme === 'balcony') {
      this.drawBalconySkyAndLights(state.time);
    } else if (state.arenaTheme === 'greenhouse') {
      this.drawGreenhouseSkylight(state.time);
    } else if (state.arenaTheme === 'cafe') {
      this.drawCafeWindowsAndLights(state.time);
    } else if (state.arenaTheme === 'onsen') {
      this.drawOnsenTerraceAndLights(state.time);
    } else {
      this.drawStudyWindowAndLamp(state.time);
    }

    // 1.6 极轻度氛围色统一地板与道具色调（绝不削弱角色及红色预警可读性）
    if (themeDef.ambientOverlay) {
      ctx.fillStyle = themeDef.ambientOverlay;
      ctx.fillRect(14, 60, CANVAS_WIDTH - 28, CANVAS_HEIGHT - 74);
    }

    // 2. 地面软装饰（支持切换 6 款双猫小窝装扮，星月小夜灯 / 黄金鱼干宝座 / 雨夜咖啡窝 / 桧木暖汤窝自带氛围光晕）
    const bed = ARENA_DECOR.catBed;
    const nestDef = NEST_DECORS[state.meta.equippedNest] ?? NEST_DECORS.default;
    if (nestDef.id === 'star_rug') {
      const glow = 0.2 + (Math.sin(state.time * 2.6) * 0.5 + 0.5) * 0.14;
      ctx.fillStyle = `rgba(255, 224, 130, ${glow.toFixed(2)})`;
      ctx.beginPath();
      ctx.ellipse(bed.x + 16, bed.y - 11, 13, 10, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (nestDef.id === 'fish_crown') {
      const glint = 0.24 + (Math.sin(state.time * 3.4) * 0.5 + 0.5) * 0.22;
      ctx.fillStyle = `rgba(255, 232, 130, ${glint.toFixed(2)})`;
      ctx.beginPath();
      ctx.ellipse(bed.x, bed.y + 1, 23, 12, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (nestDef.id === 'cafe_nook') {
      // 雨夜咖啡窝黄铜小台灯暖琥珀光池（减少闪烁模式保持柔和常亮）
      const pulse = this.accessibility.reduceFlash
        ? 0.24
        : 0.19 + (Math.sin(state.time * 2.1) * 0.5 + 0.5) * 0.11;
      ctx.fillStyle = `rgba(255, 206, 122, ${pulse.toFixed(2)})`;
      ctx.beginPath();
      ctx.ellipse(bed.x + 16, bed.y - 9, 15, 11, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (nestDef.id === 'onsen_nook') {
      // 桧木暖汤窝：右侧雪见石灯笼暖琥珀光晕 + 左侧金柚汤碟清透碧青微光
      const warmPulse = this.accessibility.reduceFlash
        ? 0.23
        : 0.18 + (Math.sin(state.time * 2.0) * 0.5 + 0.5) * 0.1;
      ctx.fillStyle = `rgba(255, 208, 128, ${warmPulse.toFixed(2)})`;
      ctx.beginPath();
      ctx.ellipse(bed.x + 16, bed.y - 11, 14, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(110, 224, 240, 0.14)';
      ctx.beginPath();
      ctx.ellipse(bed.x - 14, bed.y - 6, 10, 6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.drawImage(
      this.assets.nestDecorSheet,
      nestDef.frameIndex * 48,
      0,
      48,
      40,
      Math.round(bed.x - 24),
      Math.round(bed.y - 26),
      48,
      40,
    );
    // 雨夜咖啡窝 / 桧木暖汤窝缓慢飘起的整数像素暖雾蒸汽（兼容减少闪烁模式）
    if (nestDef.id === 'cafe_nook' && !this.accessibility.reduceFlash) {
      const cupBaseX = Math.round(bed.x - 14);
      const cupBaseY = Math.round(bed.y - 19);
      for (let s = 0; s < 2; s++) {
        const phase = (state.time * 0.85 + s * 0.5) % 1;
        const sx = cupBaseX + s * 3 + Math.round(Math.sin(state.time * 2.5 + s * 2.1) * 1);
        const sy = Math.round(cupBaseY - phase * 6);
        const alpha = (1 - phase) * 0.6;
        ctx.fillStyle = `rgba(255, 250, 240, ${alpha.toFixed(2)})`;
        ctx.fillRect(sx, sy, 1, 1);
      }
    } else if (nestDef.id === 'onsen_nook' && !this.accessibility.reduceFlash) {
      const steamSources = [
        { bx: Math.round(bed.x - 15), by: Math.round(bed.y - 15), spd: 0.72 },
        { bx: Math.round(bed.x - 1), by: Math.round(bed.y - 11), spd: 0.58 },
      ];
      for (let i = 0; i < steamSources.length; i++) {
        const src = steamSources[i];
        const phase = (state.time * src.spd + i * 0.43) % 1;
        const sx = src.bx + Math.round(Math.sin(state.time * 2.1 + i * 1.9) * 1.2);
        const sy = Math.round(src.by - phase * 7);
        const alpha = (1 - phase) * 0.62;
        ctx.fillStyle = `rgba(232, 248, 255, ${alpha.toFixed(2)})`;
        ctx.fillRect(sx, sy, 1, 1);
      }
    }

    // 2.1 猫窝旁「喵星玩具箱」胡桃木陈列垫（最多 3 件原生 16×16 零缩放糊边纪念品，避开全部障碍与 HUD）
    const displayedToys = (state.meta.displayedToybox ?? [])
      .filter((id) => Boolean(TOYBOX_DEFS[id]))
      .slice(0, 3);
    if (displayedToys.length > 0) {
      const slotW = 18;
      const matW = displayedToys.length * slotW + 6;
      const matX = Math.max(24, Math.round(bed.x - matW / 2 - 6));
      const matY = Math.round(bed.y + 15);
      // 贴地投影 + 胡桃木浅托边 + 暗酒红绒布面
      ctx.fillStyle = 'rgba(20, 14, 18, 0.28)';
      ctx.fillRect(matX + 1, matY + 2, matW, 10);
      ctx.fillStyle = '#332018';
      ctx.fillRect(matX - 1, matY - 1, matW + 2, 11);
      ctx.fillStyle = '#8A5A36';
      ctx.fillRect(matX, matY, matW, 9);
      ctx.fillStyle = '#B88456';
      ctx.fillRect(matX, matY, matW, 1);
      ctx.fillStyle = '#6E2832';
      ctx.fillRect(matX + 2, matY + 2, matW - 4, 5);
      ctx.fillStyle = '#9C3B48';
      ctx.fillRect(matX + 3, matY + 3, matW - 6, 3);
      for (let i = 0; i < displayedToys.length; i++) {
        const def = TOYBOX_DEFS[displayedToys[i]];
        const tx = matX + 4 + i * slotW;
        const ty = matY - 10;
        ctx.drawImage(
          this.assets.toyboxMiniSheet,
          def.iconIndex * 16,
          0,
          16,
          16,
          tx,
          ty,
          16,
          16,
        );
        // 稀有金色纪念品偶发 1px 星芒（减少闪烁模式停用脉冲）
        if (
          def.rarity === 'gold' &&
          !this.accessibility.reduceFlash &&
          Math.floor(state.time * 2.5 + i * 1.3) % 4 === 0
        ) {
          ctx.fillStyle = '#FFF7C2';
          ctx.fillRect(tx + 12, ty + 1, 1, 1);
        }
      }
    }

    // 2.8 轻雪纷飞天气共鸣：地板肉垫脚印层（置于预警线与角色阴影之下，绝不遮挡战斗信息）
    for (const pt of state.particles) {
      if (pt.kind === 'paw_print') {
        drawParticle(ctx, pt);
      }
    }

    // 3. 扫地机器人、精英怪与 Boss 攻击预警/旋风吸尘场（贴地绘制）
    for (const enemy of state.enemies) {
      if (enemy.isBoss) {
        if (enemy.behavior === 'windup') {
          this.drawBossTelegraph(enemy, state.time);
        } else if (
          enemy.kind === 'boss_vacuum_golem' &&
          enemy.behavior === 'dash' &&
          enemy.bossPattern === 'suction'
        ) {
          this.drawGolemSuctionField(enemy, state.time);
        } else if (
          enemy.kind === 'boss_mecha_hound' &&
          enemy.behavior === 'dash' &&
          enemy.bossPattern === 'chain_lunge'
        ) {
          this.drawMechaHoundChain(enemy, state.time);
        }
        continue;
      }
      if (enemy.behavior !== 'windup') continue;
      if (enemy.kind === 'robovac') {
        this.drawRobovacTelegraph(enemy, state.time);
      } else if (enemy.kind === 'elite_mouse') {
        this.drawEliteMouseTelegraph(enemy, state.time);
      } else if (enemy.kind === 'elite_yarn') {
        this.drawEliteYarnTelegraph(enemy, state.time);
      }
    }

    // 3.5 训练道场演武木桩慢速预警弹球发射线（贴地高可见提示）
    if (state.training.active) {
      for (const dummy of state.trainingDummies) {
        if (dummy.kind === 'sparring' && dummy.windupTimer > 0) {
          this.drawSparringDummyTelegraph(dummy, state.time);
        }
      }
    }

    // 3.6 随机事件「罐头空投雨」地面靶心落点预警圈
    if (state.arenaEvent.airdrops.length > 0) {
      for (const drop of state.arenaEvent.airdrops) {
        this.drawAirdropTargetRing(drop, state.time);
      }
    }

    // 4. 地面震波粒子先画
    for (const pt of state.particles) {
      if (
        pt.kind === 'slam_ring' ||
        pt.kind === 'kick_ring' ||
        pt.kind === 'duo_ring' ||
        pt.kind === 'frost_matrix' ||
        pt.kind === 'roar_tide' ||
        pt.kind === 'sun_prism' ||
        pt.kind === 'charge_ring' ||
        pt.kind === 'time_ring' ||
        pt.kind === 'boss_ring' ||
        pt.kind === 'dust'
      ) {
        drawParticle(ctx, pt);
      }
    }

    // 5. 残影粒子（支持专属冰蓝/金辉/青金流光着色剪影）
    for (const pt of state.particles) {
      if (pt.kind === 'afterimage' && pt.catId && pt.anim) {
        this.drawCatSprite(
          pt.catId,
          pt.x,
          pt.y,
          pt.facing ?? 1,
          pt.anim,
          pt.animTime ?? 0,
          0,
          Boolean(pt.tintColor),
          Math.max(0, (pt.life / pt.maxLife) * (pt.tintColor ? 0.62 : 0.48)),
          0,
          false,
          pt.tintColor,
        );
      }
    }

    // 6. 大招暗角聚光与完美闪避子弹时间冷青靛氛围滤镜
    if (state.ultSpotlightTimer > 0) {
      ctx.fillStyle = state.duoUlt.active ? 'rgba(16, 12, 26, 0.46)' : 'rgba(18, 14, 24, 0.32)';
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    } else if (state.bulletTimeTimer > 0) {
      ctx.fillStyle = 'rgba(18, 38, 62, 0.24)';
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
      this.drawBulletTimeFrame(state.time);
    }
    if (state.duoUlt.active) {
      this.drawDuoTether(state);
    }

    // 7. Y-sort 排序主体对象（障碍、掉落物、敌人、主角）
    const drawList: DrawableEntry[] = [];

    for (const obs of state.obstacles) {
      drawList.push({ sortY: obs.y, draw: () => this.drawObstacle(obs, state.time) });
    }
    drawList.push({
      sortY: state.decorBall.y,
      draw: () => this.drawDecorBall(state),
    });
    for (const item of state.pickups) {
      drawList.push({ sortY: item.y, draw: () => this.drawPickup(item) });
    }
    for (const drop of state.arenaEvent.airdrops) {
      drawList.push({ sortY: drop.y + 1, draw: () => this.drawAirdrop(drop) });
    }
    const patrolIds = state.arenaEvent.patrolEnemyIds;
    for (const enemy of state.enemies) {
      const isPatrol = patrolIds.length > 0 && patrolIds.includes(enemy.id);
      drawList.push({
        sortY: enemy.y,
        draw: () => {
          this.drawEnemy(enemy, state.time);
          if (isPatrol) {
            this.drawPatrolMarker(enemy, state.time);
          }
        },
      });
    }
    if (state.training.active) {
      for (const dummy of state.trainingDummies) {
        drawList.push({ sortY: dummy.y, draw: () => this.drawTrainingDummy(dummy, state.time) });
      }
    }
    if (state.duoUlt.active) {
      // 双猫合体连携演出：Haru 与 Chuyi 同屏 Y-sort 齐登场！
      const duo = state.duoUlt;
      drawList.push({
        sortY: duo.haruY,
        draw: () =>
          this.drawCatSprite(
            'haru',
            duo.haruX,
            duo.haruY,
            duo.haruFacing,
            duo.haruAnim,
            duo.haruAnimTime,
            0,
            false,
            1,
            duo.haruJump,
            true,
          ),
      });
      drawList.push({
        sortY: duo.chuyiY,
        draw: () =>
          this.drawCatSprite(
            'chuyi',
            duo.chuyiX,
            duo.chuyiY,
            duo.chuyiFacing,
            duo.chuyiAnim,
            duo.chuyiAnimTime,
            0,
            false,
            1,
            0,
            true,
          ),
      });
    } else {
      const fighters: { actor: GameState['player']; num: 1 | 2 }[] =
        state.coop.active && state.p2
          ? [
              { actor: state.player, num: 1 },
              { actor: state.p2, num: 2 },
            ]
          : [{ actor: state.player, num: 1 }];

      // 双人模式下的「心意相通」连线与双按共鸣待命连线
      if (state.coop.active && state.p2) {
        const p1 = state.player;
        const p2 = state.p2;
        const bothAlive = !p1.roster.haru.fainted && !p1.roster.chuyi.fainted;
        const waitingDuo = state.coop.p1PressTimer > 0 || state.coop.p2PressTimer > 0;
        const syncInSync = bothAlive && computeCompanionSyncMods(state.companion.syncStacks).inSync;
        if (bothAlive && (syncInSync || waitingDuo)) {
          drawList.push({
            sortY: 0,
            draw: () => {
              ctx.save();
              const pulse = this.accessibility.reduceFlash ? 0.72 : 0.52 + Math.sin(state.time * 10) * 0.25;
              ctx.strokeStyle = waitingDuo
                ? `rgba(156, 235, 255, ${pulse})`
                : `rgba(255, 228, 130, ${pulse})`;
              ctx.lineWidth = waitingDuo ? 2 : 1;
              ctx.setLineDash([3, 3]);
              ctx.beginPath();
              ctx.moveTo(Math.round(p1.x), Math.round(p1.y + 3));
              ctx.lineTo(Math.round(p2.x), Math.round(p2.y + 3));
              ctx.stroke();
              ctx.setLineDash([]);
              ctx.restore();
            },
          });
        }
      }

      for (const { actor: p, num } of fighters) {
        const isCoopDowned = state.coop.active && p.roster[p.activeCat].fainted;
        drawList.push({
          sortY: p.y,
          draw: () => {
            // 双人模式下为双方脚底绘制冰蓝/琥珀金光环区分站位
            if (state.coop.active) {
              ctx.save();
              ctx.strokeStyle = isCoopDowned
                ? 'rgba(180, 160, 195, 0.42)'
                : num === 1
                  ? 'rgba(143, 212, 255, 0.62)'
                  : 'rgba(255, 224, 130, 0.62)';
              ctx.lineWidth = 1;
              ctx.setLineDash(isCoopDowned ? [2, 2] : []);
              ctx.beginPath();
              ctx.ellipse(Math.round(p.x), Math.round(p.y + 3), 11, 5, 0, 0, Math.PI * 2);
              ctx.stroke();
              ctx.restore();
            }

            // Haru 震地大招前半段跃起动画偏移
            let jumpOffset = 0;
            if (!isCoopDowned && p.ultTimer > 0 && p.activeCat === 'haru') {
              const elapsed = CAT_CONFIGS.haru.ultDuration - p.ultTimer;
              if (elapsed < 0.22) {
                jumpOffset = Math.round(Math.sin((elapsed / 0.22) * Math.PI) * 18);
              }
            }
            // 无敌闪烁（减少闪烁模式下改为稳定半透明，杜绝高频隐身闪动）
            const reduceFlash = this.accessibility.reduceFlash;
            const invulnActive = !isCoopDowned && p.invulnTimer > 0 && p.ultTimer <= 0 && p.dodgeTimer <= 0;
            const blinkSkip = !reduceFlash && invulnActive && Math.floor(state.time * 22) % 2 === 0;
            if (blinkSkip) return;
            const playerAlpha = isCoopDowned ? 0.56 : reduceFlash && invulnActive ? 0.62 : 1;

            // 猫薄荷狂暴脚下光环（黄金猫薄荷狂欢期间额外叠绘耀金外环）
            if (!isCoopDowned && p.catnipTimer > 0) {
              ctx.save();
              ctx.strokeStyle = 'rgba(130, 245, 130, 0.72)';
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.ellipse(Math.round(p.x), Math.round(p.y + 3), 13, 6, 0, 0, Math.PI * 2);
              ctx.stroke();
              if (isGoldenCatnipActive(state.arenaEvent)) {
                ctx.strokeStyle =
                  this.accessibility.reduceFlash || Math.floor(state.time * 10) % 2 === 0
                    ? 'rgba(255, 228, 102, 0.9)'
                    : 'rgba(127, 245, 143, 0.85)';
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.ellipse(Math.round(p.x), Math.round(p.y + 3), 16, 8, 0, 0, Math.PI * 2);
                ctx.stroke();
              }
              ctx.restore();
            }

            // 完美闪避瞬发满蓄力反击提示圈
            if (!isCoopDowned && p.counterChargeTimer > 0 && !p.chargeActive && p.chargeAttackTimer <= 0) {
              const flash = reduceFlash ? true : Math.floor(state.time * 16) % 2 === 0;
              ctx.save();
              ctx.strokeStyle = flash ? 'rgba(140, 242, 255, 0.92)' : 'rgba(255, 232, 138, 0.92)';
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.ellipse(Math.round(p.x), Math.round(p.y + 3), 15, 7, 0, 0, Math.PI * 2);
              ctx.stroke();
              ctx.restore();
            }

            // 蓄力聚气脚下脉冲光环
            if (!isCoopDowned && p.chargeActive) {
              const isFull = p.chargeTimer >= CHARGE_MAX_TIME;
              const isT1 = p.chargeTimer >= CHARGE_TIER1_TIME;
              const ringCol = isFull
                ? !reduceFlash && Math.floor(state.time * 18) % 2 === 0
                  ? '#FFFFFF'
                  : p.activeCat === 'haru'
                    ? '#AEEBFF'
                    : '#FFE97D'
                : isT1
                  ? p.activeCat === 'haru'
                    ? '#DCE8F7'
                    : '#FFD56B'
                  : 'rgba(255, 244, 204, 0.65)';
              const shrink = Math.max(0, 1 - Math.min(1, p.chargeTimer / CHARGE_MAX_TIME));
              ctx.save();
              ctx.strokeStyle = ringCol;
              ctx.lineWidth = isFull ? 2 : 1;
              ctx.beginPath();
              ctx.ellipse(
                Math.round(p.x),
                Math.round(p.y + 3),
                Math.round(12 + shrink * 9),
                Math.round(6 + shrink * 4),
                0,
                0,
                Math.PI * 2,
              );
              ctx.stroke();
              ctx.restore();
            }

            // 计算独立蓄力帧映射（0/1 蹲伏聚气，2/3 重击爆发）
            let catFrameTime = p.animTime;
            if (p.anim === 'charge') {
              if (p.chargeAttackTimer > 0) {
                const progress = 1 - p.chargeAttackTimer / Math.max(0.05, p.chargeAttackDuration);
                catFrameTime = progress < 0.5 ? 2 : 3;
              } else {
                catFrameTime = p.chargeTimer >= CHARGE_TIER1_TIME ? 1 : 0;
              }
            }

            // 蓄力满阶本体后叠一层极轻呼吸偏移光影，增强爆发蓄势张力
            if (!isCoopDowned && p.chargeActive && p.chargeTimer >= CHARGE_MAX_TIME) {
              const sway = Math.sin(state.time * 24) > 0 ? 2 : -2;
              const auraCol = p.activeCat === 'haru' ? '#B8F2FF' : '#FFE97D';
              this.drawCatSprite(
                p.activeCat,
                p.x + sway,
                p.y,
                p.facing,
                p.anim,
                catFrameTime,
                p.comboStep,
                true,
                0.34,
                jumpOffset,
                false,
                auraCol,
              );
            }

            this.drawCatSprite(
              p.activeCat,
              p.x,
              p.y,
              p.facing,
              isCoopDowned ? 'hurt' : p.anim,
              isCoopDowned ? 0.25 : catFrameTime,
              p.comboStep,
              p.flashTimer > 0,
              playerAlpha,
              jumpOffset,
              true,
            );

            // 双人模式下绘制锐利像素 P1 / P2 徽标、倒地 ZZZ 与靠近拉起进度条
            if (state.coop.active) {
              const tagY = Math.round(p.y - 44 - jumpOffset);
              if (isCoopDowned) {
                const bob = Math.round(Math.sin(state.time * 4) * 1.5);
                drawOutlinedText(ctx, 'ZZZ', p.x, tagY + bob - 3, '#E8C8FF', 6, 'center');
                if (state.coop.reviveTarget === p.activeCat && state.coop.reviveProgress > 0) {
                  const bw = 26;
                  const bx = Math.round(p.x - bw / 2);
                  const by = tagY + 4;
                  ctx.fillStyle = '#121018';
                  ctx.fillRect(bx, by, bw, 4);
                  ctx.fillStyle = '#7CE8A6';
                  ctx.fillRect(bx + 1, by + 1, Math.round((bw - 2) * state.coop.reviveProgress), 2);
                }
              } else {
                const borderCol = num === 1 ? '#8FD4FF' : '#FFE082';
                const fgCol = num === 1 ? '#E6F5FF' : '#FFF6CC';
                drawPixelPlayerBadge(ctx, p.x, tagY - 2, num, fgCol, '#111520', borderCol);
              }
            }

            // 蓄力中头顶紧凑两段像素蓄力条
            if (!isCoopDowned && p.chargeActive) {
              this.drawChargeBar(p.x, p.y - 38 - jumpOffset, p.chargeTimer, p.activeCat, state.time);
            } else if (!isCoopDowned && p.counterChargeTimer > 0 && p.chargeAttackTimer <= 0) {
              drawOutlinedText(ctx, '反击!', p.x, p.y - 42 - jumpOffset, '#8CF2FF', 7, 'center');
            }

            // 静电蓬毛护盾环绕光点（直观显示当前护盾层数）
            if (!isCoopDowned && p.shieldCharges > 0) {
              this.drawShieldOrbit(p.x, p.y - 12 - jumpOffset, p.shieldCharges, state.time);
            }

            // 「冲刺取消拍」脚下像素节拍环（无需移开视线即可把握黄金追击拍点）
            if (!isCoopDowned && p.dashCancelTimer > 0) {
              const beatRatio = Math.max(0, Math.min(1, p.dashCancelTimer / DASH_CANCEL_WINDOW));
              const beatRx = Math.round(11 + beatRatio * 6);
              const beatRy = Math.round(beatRx * 0.5);
              ctx.save();
              ctx.strokeStyle = p.activeCat === 'haru' ? '#8CF2FF' : '#FFE875';
              ctx.lineWidth = 1.5;
              ctx.beginPath();
              ctx.ellipse(Math.round(p.x), Math.round(p.y + 2), beatRx, beatRy, 0, 0, Math.PI * 2);
              ctx.stroke();
              ctx.restore();
            }
          },
        });
      }

      // 智能猫咪 AI 援护跟随伙伴（同屏 Y-sort 实景作战，含战术色光环、心意相通连线、迷你血条与 16×16 切令徽章）
      if (state.companion.active) {
        const c = state.companion;
        const cVital = state.player.roster[c.catId];
        const cmdDef = COMPANION_COMMAND_DEFS[c.command];
        const syncMods = computeCompanionSyncMods(c.syncStacks);
        const isResting = cVital.fainted;

        // 满层「心意相通」或「护主」近身光环：绘制于脚下层（极低 sortY，不遮挡角色本体）
        if (!isResting) {
          const pl = state.player;
          const distToPlayer = Math.hypot(c.x - pl.x, c.y - pl.y);
          const showGuardAura = c.command === 'guard' && distToPlayer <= COMPANION_GUARD_AURA_RANGE;
          if (syncMods.inSync || showGuardAura) {
            drawList.push({
              sortY: 0,
              draw: () => {
                ctx.save();
                if (syncMods.inSync) {
                  const linkPulse = this.accessibility.reduceFlash ? 0.65 : 0.48 + Math.sin(state.time * 8) * 0.2;
                  ctx.strokeStyle = `rgba(255, 228, 130, ${linkPulse})`;
                  ctx.lineWidth = 1;
                  ctx.setLineDash([3, 3]);
                  ctx.beginPath();
                  ctx.moveTo(Math.round(pl.x), Math.round(pl.y + 3));
                  ctx.lineTo(Math.round(c.x), Math.round(c.y + 3));
                  ctx.stroke();
                  ctx.setLineDash([]);
                }
                if (showGuardAura) {
                  ctx.strokeStyle = 'rgba(143, 212, 255, 0.34)';
                  ctx.lineWidth = 1;
                  ctx.beginPath();
                  ctx.ellipse(Math.round(pl.x), Math.round(pl.y + 3), 13, 6, 0, 0, Math.PI * 2);
                  ctx.stroke();
                }
                ctx.restore();
              },
            });
          }
        }

        drawList.push({
          sortY: c.y,
          draw: () => {
            const ringColor = isResting
              ? 'rgba(180, 160, 195, 0.38)'
              : c.command === 'assault'
                ? 'rgba(255, 148, 82, 0.62)'
                : c.command === 'kite'
                  ? 'rgba(126, 232, 168, 0.62)'
                  : 'rgba(143, 212, 255, 0.62)';
            ctx.save();
            ctx.strokeStyle = ringColor;
            ctx.lineWidth = 1;
            ctx.setLineDash(isResting ? [2, 2] : c.command === 'kite' ? [3, 2] : []);
            ctx.beginPath();
            ctx.ellipse(Math.round(c.x), Math.round(c.y + 3), 11, 5, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();

            const reduceFlash = this.accessibility.reduceFlash;
            const invulnActive = c.invulnTimer > 0 && c.dodgeTimer <= 0 && !isResting;
            const alpha = isResting
              ? 0.58
              : invulnActive
                ? reduceFlash || Math.floor(state.time * 16) % 2 === 0
                  ? 0.65
                  : 0.92
                : 1;
            this.drawCatSprite(
              c.catId,
              c.x,
              c.y,
              c.facing,
              isResting ? 'hurt' : c.anim,
              isResting ? 0.25 : c.animTime,
              c.comboStep,
              c.flashTimer > 0,
              alpha,
              0,
              true,
            );

            // 头顶精致紧凑像素 AI 徽标（边框反映当前战术色）与迷你血条（抬高避开 Chuyi 黑色耳尖毛簇）
            const tagY = Math.round(c.y - 42);
            if (isResting) {
              const bob = Math.round(Math.sin(state.time * 4) * 1.5);
              drawOutlinedText(ctx, 'ZZZ', c.x, tagY + bob - 4, '#E8C8FF', 6, 'center');
            } else {
              const bx = Math.round(c.x - 11);
              ctx.fillStyle = 'rgba(18, 16, 24, 0.9)';
              ctx.fillRect(bx, tagY, 22, 3);
              const hpPct = cVital.maxHp > 0 ? Math.max(0, cVital.hp / cVital.maxHp) : 0;
              ctx.fillStyle = hpPct > 0.35 ? '#7EE081' : '#FF7676';
              ctx.fillRect(bx + 1, tagY + 1, Math.round(20 * hpPct), 1);
              drawPixelAiBadge(ctx, c.x, tagY - 10, cmdDef.borderColor, '#111520', cmdDef.color);
              // 切换战术指令时在 AI 徽标上方短暂弹显 16×16 锐利像素战术徽章
              if (c.commandBannerTimer > 0) {
                const popY = tagY - 28 - (c.commandBannerTimer > 1.15 ? 2 : 0);
                ctx.drawImage(
                  this.assets.companionTacticsSheet,
                  cmdDef.iconIndex * 16,
                  0,
                  16,
                  16,
                  Math.round(c.x - 8),
                  popY,
                  16,
                  16,
                );
              }
            }
          },
        });
      }
    }

    drawList.sort((a, b) => a.sortY - b.sortY);
    for (const item of drawList) item.draw();

    // 7.5 双猫合体徽章悬空闪烁
    if (state.duoUlt.active) {
      const duo = state.duoUlt;
      const pulseY = Math.round(Math.sin(state.time * 14) * 2);
      ctx.drawImage(
        this.assets.duoEmblem,
        0,
        0,
        24,
        24,
        Math.round(duo.centerX - 12),
        Math.round(duo.centerY - 46 + pulseY),
        24,
        24,
      );
    }

    // 8. 投射物、Boss 旋转激光/意式蒸汽旋压、敌方电球与上层战斗特效
    for (const enemy of state.enemies) {
      if (
        enemy.isBoss &&
        enemy.behavior === 'dash' &&
        (enemy.bossPattern === 'spin_laser' || enemy.bossPattern === 'espresso_whirl')
      ) {
        this.drawBossLaserBeams(enemy, state.time);
      }
    }
    for (const proj of state.projectiles) {
      drawProjectile(ctx, proj, state.time);
    }
    for (const orb of state.enemyOrbs) {
      drawEnemyOrb(ctx, orb, state.time, {
        reduceFlash: this.accessibility.reduceFlash,
        highContrastTelegraph: this.accessibility.highContrastTelegraph,
      });
    }
    for (const pt of state.particles) {
      if (
        pt.kind !== 'slam_ring' &&
        pt.kind !== 'kick_ring' &&
        pt.kind !== 'duo_ring' &&
        pt.kind !== 'frost_matrix' &&
        pt.kind !== 'roar_tide' &&
        pt.kind !== 'sun_prism' &&
        pt.kind !== 'paw_print' &&
        pt.kind !== 'charge_ring' &&
        pt.kind !== 'time_ring' &&
        pt.kind !== 'boss_ring' &&
        pt.kind !== 'dust' &&
        pt.kind !== 'afterimage'
      ) {
        drawParticle(ctx, pt);
      }
    }

    // 9. 像素伤害跳字
    for (const ft of state.floatingTexts) {
      const alpha = Math.max(0, ft.life / ft.maxLife);
      ctx.save();
      ctx.globalAlpha = Math.min(1, alpha * 1.4);
      drawOutlinedText(ctx, ft.text, ft.x, ft.y, ft.color, Math.round(8 * (ft.scale ?? 1)), 'center');
      ctx.restore();
    }

    // 9.5 分主题飘浮微尘/萤火虫/星屑/落瓣/咖啡暖灯浮尘/晴雪飘雪与热气氛围粒子
    if (state.arenaTheme === 'living') {
      this.drawSunDust(state.time);
    } else if (state.arenaTheme === 'balcony') {
      this.drawBalconyFireflies(state.time);
    } else if (state.arenaTheme === 'greenhouse') {
      this.drawGreenhousePetals(state.time);
    } else if (state.arenaTheme === 'cafe') {
      this.drawCafeAmbience(state.time);
    } else if (state.arenaTheme === 'onsen') {
      this.drawOnsenSnowAndSteam(state.time);
    } else {
      this.drawStudyStarDust(state.time);
    }

    // 9.6 无尽守护「六主题全巡礼」动态天气氛围叠层（严格避让 HUD 与高对比预警）
    if (state.weather.enabled && state.weather.current !== 'clear') {
      this.drawDynamicWeatherOverlay(state.weather.current, state.time, state.weather.shiftTimer);
    }

    // 10. 瞄准准星（仅非触控战斗中显示，避免触屏残影）
    if (state.phase === 'playing' && this.mousePos && !this.touchMode) {
      this.drawReticle(this.mousePos.x, this.mousePos.y, state.player.activeCat);
    }

    ctx.restore();

    // 10.5 场景主题切换柔和幕布过渡（减少闪烁模式下大幅降低峰值反差）
    if (state.themeTransitionTimer > 0) {
      const progress = Math.max(0, Math.min(1, 1 - state.themeTransitionTimer / THEME_TRANSITION_DURATION));
      const peakAlpha = this.accessibility.reduceFlash ? 0.22 : 0.56;
      const alpha = Math.sin(progress * Math.PI) * peakAlpha;
      ctx.fillStyle = `rgba(${themeDef.transitionRgb}, ${alpha.toFixed(3)})`;
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    }

    // 11. 街机 HUD（非标题界面显示，不受屏幕震动影响）
    if (state.phase !== 'title') {
      this.drawHud(state);
    }

    // 12. 双猫剧情对话气泡小剧场（仅战斗阶段原生绘制于像素画布，升级/凯旋由对应面板呈现）
    if (state.phase === 'playing' && state.skit.active) {
      this.drawSkitOverlay(state);
    }
  }

  /** 绘制精灵地面椭圆阴影 */
  private drawShadow(x: number, y: number, rx: number, ry: number): void {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(30, 18, 12, 0.34)';
    ctx.beginPath();
    ctx.ellipse(Math.round(x), Math.round(y), rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  /** 绘制窗外缓动像素白云并覆盖十字窗框 */
  private drawWindowClouds(time: number): void {
    const ctx = this.ctx;
    const wx = 86;
    const wy = 10;
    const ww = 60;
    const wh = 30;

    ctx.save();
    ctx.beginPath();
    ctx.rect(wx, wy, ww, wh);
    ctx.clip();

    // 大云朵慢飘
    const c1x = wx - 18 + Math.floor((time * 4.5) % (ww + 36));
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(c1x, wy + 7, 16, 4);
    ctx.fillRect(c1x + 4, wy + 4, 8, 3);
    ctx.fillStyle = '#E8F7FD';
    ctx.fillRect(c1x + 1, wy + 10, 14, 1);

    // 小云朵稍快错速飘动
    const c2x = wx - 16 + Math.floor(((time * 6.8 + 40) % (ww + 32)));
    ctx.fillStyle = '#F5FBFF';
    ctx.fillRect(c2x, wy + 18, 14, 4);
    ctx.fillRect(c2x + 3, wy + 15, 7, 3);

    // 远景偶尔滑过的小飞鸟像素剪影
    const bx = wx - 6 + Math.floor(((time * 14 + 12) % 180));
    if (bx < wx + ww + 4) {
      const wing = Math.floor(time * 8) % 2 === 0 ? -1 : 0;
      ctx.fillStyle = '#4B6B7A';
      ctx.fillRect(bx, wy + 6, 1, 1);
      ctx.fillRect(bx - 1, wy + 6 + wing, 1, 1);
      ctx.fillRect(bx + 1, wy + 6 + wing, 1, 1);
    }

    ctx.restore();

    // 十字窗框盖在白云上方
    ctx.fillStyle = '#F5EFE2';
    ctx.fillRect(wx + 29, wy, 2, wh);
    ctx.fillRect(wx, wy + 15, ww, 2);

    // 双侧豆沙绿纱帘随午后微风轻摆（顶部锚定在窗帘杆，中下部逐段正弦起伏）
    this.drawLivingCurtains(wx, wy, time);
  }

  /** 绘制午后客厅双侧微风轻摆窗帘（整数像素逐段起伏 + 柔和暖阳反光褶皱） */
  private drawLivingCurtains(wx: number, wy: number, time: number): void {
    const ctx = this.ctx;
    const gust = this.accessibility.reduceFlash ? 0.5 : 0.65 + (Math.sin(time * 0.55) * 0.5 + 0.5) * 0.75;
    const segments = 9;
    const segH = 4;

    for (let i = 0; i < segments; i++) {
      const t = i / (segments - 1);
      // 顶部固定，下部随微风轻微飘向室内右侧
      const sway = Math.round((Math.sin(time * 1.9 - t * 2.3) * 0.8 + 0.65) * t * 2.4 * gust);
      const y = wy - 2 + i * segH;
      const h = i === segments - 1 ? 3 : segH;

      // 左窗帘
      const lx = wx - 8 + sway;
      ctx.fillStyle = '#4B6952';
      ctx.fillRect(lx, y, 1, h);
      ctx.fillStyle = '#6A8F73';
      ctx.fillRect(lx + 1, y, 7, h);
      ctx.fillStyle = '#84AB8B';
      ctx.fillRect(lx + 3, y, 2, h);
      ctx.fillStyle = '#A8CBAF';
      ctx.fillRect(lx + 6, y, 1, h);
      // 绑带束腰微收提示
      if (i === 5) {
        ctx.fillStyle = '#E5D2B2';
        ctx.fillRect(lx, y + 1, 8, 2);
      }

      // 右窗帘（错相轻摆更自然）
      const rSway = Math.round((Math.sin(time * 1.9 - t * 2.3 + 0.6) * 0.8 + 0.5) * t * 2.2 * gust);
      const rx = wx + 59 + rSway;
      ctx.fillStyle = '#A8CBAF';
      ctx.fillRect(rx, y, 1, h);
      ctx.fillStyle = '#6A8F73';
      ctx.fillRect(rx + 1, y, 7, h);
      ctx.fillStyle = '#84AB8B';
      ctx.fillRect(rx + 3, y, 2, h);
      ctx.fillStyle = '#4B6952';
      ctx.fillRect(rx + 7, y, 1, h);
      if (i === 5) {
        ctx.fillStyle = '#E5D2B2';
        ctx.fillRect(rx, y + 1, 8, 2);
      }
    }
  }

  /** 绘制客厅挂钟动态指针（秒针按秒咔哒跳格） */
  private drawWallClock(time: number): void {
    const ctx = this.ctx;
    const cx = 362;
    const cy = 24;
    const secAngle = Math.floor(time) * (Math.PI / 30) - Math.PI / 2;
    const minAngle = (time / 60) * (Math.PI / 30) + 0.45 - Math.PI / 2;
    const hourAngle = 0.8 - Math.PI / 2 + time / 3600;

    // 时针
    ctx.fillStyle = '#2B1A10';
    for (let r = 0; r <= 3; r++) {
      ctx.fillRect(Math.round(cx + Math.cos(hourAngle) * r), Math.round(cy + Math.sin(hourAngle) * r), 1, 1);
    }
    // 分针
    for (let r = 0; r <= 5; r++) {
      ctx.fillRect(Math.round(cx + Math.cos(minAngle) * r), Math.round(cy + Math.sin(minAngle) * r), 1, 1);
    }
    // 砖红秒针
    ctx.fillStyle = '#C66248';
    for (let r = 0; r <= 5; r++) {
      ctx.fillRect(Math.round(cx + Math.cos(secAngle) * r), Math.round(cy + Math.sin(secAngle) * r), 1, 1);
    }
    ctx.fillStyle = '#2B1A10';
    ctx.fillRect(cx, cy, 1, 1);
  }

  /** 绘制斜射阳光光柱内飘浮的像素微尘 */
  private drawSunDust(time: number): void {
    const ctx = this.ctx;
    for (const seed of SUN_DUST_SEEDS) {
      const x = Math.round(seed.baseX + Math.sin(time * 0.55 + seed.phase) * 9 + ((time * seed.speedX) % 42));
      const y = Math.round(seed.baseY + Math.cos(time * 0.45 + seed.phase * 1.2) * 6);
      const alpha = 0.28 + (Math.sin(time * 2.2 + seed.phase) * 0.5 + 0.5) * 0.42;
      ctx.fillStyle = `rgba(255, 246, 204, ${alpha.toFixed(2)})`;
      const s = seed.big ? 2 : 1;
      ctx.fillRect(x, y, s, s);
    }
  }

  /** 绘制暮光阳台动态晚霞云带、归巢飞鸟与脉冲串灯 */
  private drawBalconySkyAndLights(time: number): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.rect(32, 6, CANVAS_WIDTH - 64, 36);
    ctx.clip();

    // 晚霞紫粉与橘金云带错速飘动
    const c1x = 20 + Math.floor(((time * 3.8 + 40) % 470));
    ctx.fillStyle = '#F7B88A';
    ctx.fillRect(c1x, 22, 34, 3);
    ctx.fillRect(c1x + 6, 19, 18, 3);
    ctx.fillStyle = '#D97E7B';
    ctx.fillRect(c1x + 2, 24, 30, 1);

    const c2x = 12 + Math.floor(((time * 2.5 + 260) % 470));
    ctx.fillStyle = '#B8728C';
    ctx.fillRect(c2x, 12, 26, 3);
    ctx.fillRect(c2x + 5, 10, 14, 2);

    // 落日海鸥掠影（3 拍多帧展翅剪影 + 暖橙逆光翼尖，近大远小错速滑翔）
    const gulls = [
      { speed: 15, offset: 40, baseY: 16, big: true, flapOffset: 0 },
      { speed: 12.5, offset: 165, baseY: 23, big: false, flapOffset: 1 },
      { speed: 17, offset: 295, baseY: 12, big: true, flapOffset: 2 },
      { speed: 10.5, offset: 410, baseY: 28, big: false, flapOffset: 0 },
    ];
    for (let i = 0; i < gulls.length; i++) {
      const g = gulls[i];
      const bx = 24 + Math.floor(((time * g.speed + g.offset) % 456));
      const by = g.baseY + Math.round(Math.sin(time * 2.1 + i * 1.4) * 1.6);
      const flap = Math.floor(time * 6.5 + g.flapOffset) % 3;
      const wingDy = flap === 0 ? -2 : flap === 1 ? -1 : 1;
      const span = g.big ? 3 : 2;
      ctx.fillStyle = '#2A1D33';
      ctx.fillRect(bx, by, g.big ? 2 : 1, 1);
      for (let s = 1; s <= span; s++) {
        const yOff = s === span ? wingDy : Math.round(wingDy * 0.5);
        ctx.fillRect(bx - s, by + yOff, 1, 1);
        ctx.fillRect(bx + (g.big ? 1 : 0) + s, by + yOff, 1, 1);
      }
      // 落日暖金逆光翼尖
      ctx.fillStyle = '#F7B88A';
      ctx.fillRect(bx - span, by + wingDy - 1, 1, 1);
      ctx.fillRect(bx + (g.big ? 1 : 0) + span, by + wingDy - 1, 1, 1);
    }
    ctx.restore();

    // 阳台两侧盆栽随晚风轻晃的嫩叶尖
    for (const potX of [36, 426]) {
      const sway = Math.round(Math.sin(time * 2.2 + potX * 0.1) * 1.2);
      ctx.fillStyle = '#5D9B66';
      ctx.fillRect(potX + 5 + sway, 32, 6, 3);
      ctx.fillStyle = '#8CC47E';
      ctx.fillRect(potX + 6 + sway, 32, 3, 1);
      ctx.fillStyle = '#A6E08D';
      ctx.fillRect(potX + 12 + sway, 38, 2, 2);
    }

    // 阳台顶部暖黄串灯灯泡（柔和错相呼吸；减少闪烁模式保持恒暖亮度）
    for (let x = 44; x <= CANVAS_WIDTH - 44; x += 26) {
      const t = ((x - 28) % 106) / 106;
      const by = Math.round(9 + Math.sin(t * Math.PI) * 10) + 1;
      const glow = this.accessibility.reduceFlash
        ? 0.78
        : 0.55 + (Math.sin(time * 2.8 + x * 0.13) * 0.5 + 0.5) * 0.4;
      ctx.fillStyle = `rgba(255, 198, 104, ${(glow * 0.28).toFixed(2)})`;
      ctx.fillRect(x - 3, by - 2, 7, 7);
      ctx.fillStyle = '#4A3628';
      ctx.fillRect(x, by - 1, 1, 1);
      ctx.fillStyle = glow > 0.78 ? '#FFF5C2' : '#FFD37A';
      ctx.fillRect(x - 1, by, 3, 3);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(x, by, 1, 1);
    }
  }

  /** 绘制暮光阳台飘浮萤火与晚风落瓣 */
  private drawBalconyFireflies(time: number): void {
    const ctx = this.ctx;
    for (const seed of BALCONY_FIREFLY_SEEDS) {
      const x = Math.round(seed.baseX + Math.sin(time * 0.65 + seed.phase) * 11 + ((time * seed.driftX) % 36));
      const y = Math.round(seed.baseY + Math.cos(time * 0.55 + seed.phase * 1.1) * 7);
      const alpha = 0.25 + (Math.sin(time * 3.1 + seed.phase) * 0.5 + 0.5) * 0.58;
      if (seed.warm) {
        ctx.fillStyle = `rgba(255, 224, 130, ${alpha.toFixed(2)})`;
        ctx.fillRect(x, y, 2, 2);
      } else {
        ctx.fillStyle = `rgba(255, 168, 152, ${(alpha * 0.85).toFixed(2)})`;
        ctx.fillRect(x, y, 2, 1);
      }
    }
  }

  /** 绘制深夜书房月夜窗（闪烁星辰/弯月/流星）与暖黄壁灯光晕 */
  private drawStudyWindowAndLamp(time: number): void {
    const ctx = this.ctx;
    const wx = 78;
    const wy = 10;
    const ww = 66;
    const wh = 30;

    ctx.save();
    ctx.beginPath();
    ctx.rect(wx, wy, ww, wh);
    ctx.clip();

    // 眨眼繁星
    for (const st of STUDY_STAR_SEEDS) {
      const tw = Math.sin(time * 2.4 + st.phase) * 0.5 + 0.5;
      if (tw < 0.25) continue;
      ctx.fillStyle = tw > 0.78 ? '#FFFFFF' : '#A9C8FF';
      ctx.fillRect(st.x, st.y, 1, 1);
      if (st.cross && tw > 0.72) {
        ctx.fillStyle = 'rgba(200, 224, 255, 0.65)';
        ctx.fillRect(st.x - 1, st.y, 3, 1);
        ctx.fillRect(st.x, st.y - 1, 1, 3);
      }
    }

    // 柔和月光圆盘 + 浅金弯月
    const mx = wx + 46;
    const my = wy + 10;
    ctx.fillStyle = 'rgba(210, 228, 255, 0.2)';
    ctx.beginPath();
    ctx.arc(mx, my, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFF3C4';
    ctx.fillRect(mx - 3, my - 4, 6, 8);
    ctx.fillRect(mx - 4, my - 3, 8, 6);
    ctx.fillStyle = '#18244A';
    ctx.fillRect(mx - 1, my - 4, 4, 6);
    ctx.fillRect(mx, my - 3, 4, 5);

    // 偶发流星斜划夜空（每 9 秒闪过一次）
    const cycle = time % 9;
    if (cycle < 0.55) {
      const p = cycle / 0.55;
      const sx = Math.round(wx + 8 + p * 44);
      const sy = Math.round(wy + 4 + p * 20);
      ctx.fillStyle = 'rgba(190, 222, 255, 0.55)';
      ctx.fillRect(sx - 6, sy - 3, 3, 1);
      ctx.fillRect(sx - 3, sy - 1, 3, 1);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(sx, sy, 2, 1);
    }

    ctx.restore();

    // 书房胡桃木十字窗框盖在星空上方
    ctx.fillStyle = '#3D281E';
    ctx.fillRect(wx + 21, wy, 2, wh);
    ctx.fillRect(wx + 43, wy, 2, wh);
    ctx.fillRect(wx, wy + 15, ww, 2);

    // 窗台黄铜蜡烛跳动烛火（减少闪烁模式下保持稳暖微光）
    const candleX = wx + 25;
    const candleY = wy + 20;
    const candlePulse = this.accessibility.reduceFlash ? 0.85 : 0.78 + Math.sin(time * 9.5) * 0.18;
    const flameShift = this.accessibility.reduceFlash ? 0 : Math.round(Math.sin(time * 11) * 0.7);
    ctx.fillStyle = `rgba(255, 194, 96, ${(0.24 * candlePulse).toFixed(2)})`;
    ctx.fillRect(candleX - 9, candleY - 6, 19, 15);
    ctx.fillStyle = `rgba(255, 224, 138, ${(0.34 * candlePulse).toFixed(2)})`;
    ctx.fillRect(candleX - 4, candleY - 2, 9, 7);
    ctx.fillStyle = '#FF9B3D';
    ctx.fillRect(candleX - 1, candleY - 1, 3, 3);
    ctx.fillStyle = '#FFE87A';
    ctx.fillRect(candleX + flameShift, candleY - 2, 2, 3);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(candleX, candleY, 1, 1);

    // 右侧复古黄铜壁灯温暖呼吸光晕
    const pulse = this.accessibility.reduceFlash ? 0.88 : 0.8 + Math.sin(time * 2.1) * 0.16;
    ctx.fillStyle = `rgba(255, 214, 128, ${(0.22 * pulse).toFixed(2)})`;
    ctx.fillRect(438, 16, 18, 16);
    ctx.fillStyle = `rgba(255, 232, 166, ${(0.42 * pulse).toFixed(2)})`;
    ctx.fillRect(442, 20, 10, 8);
    ctx.fillStyle = '#FFF6CF';
    ctx.fillRect(445, 23, 4, 2);

    // 暖光飞蛾（绕壁灯与窗台烛火轻盈盘旋扑翼，仅限上部墙面不遮挡战斗区）
    const moths = [
      { cx: 445, cy: 26, rx: 10, ry: 7, speed: 2.3, phase: 0 },
      { cx: 442, cy: 22, rx: 7, ry: 5, speed: -2.8, phase: 2.1 },
      { cx: candleX, cy: candleY - 1, rx: 8, ry: 5, speed: 2.0, phase: 1.2 },
    ];
    for (const m of moths) {
      const mx = Math.round(m.cx + Math.cos(time * m.speed + m.phase) * m.rx);
      const my = Math.round(m.cy + Math.sin(time * m.speed * 1.45 + m.phase) * m.ry);
      const flapUp = this.accessibility.reduceFlash ? false : Math.floor(time * 16 + m.phase * 3) % 2 === 0;
      ctx.fillStyle = '#EDE2C6';
      ctx.fillRect(mx - 2, my + (flapUp ? -1 : 0), 2, 1);
      ctx.fillRect(mx + 1, my + (flapUp ? -1 : 0), 2, 1);
      ctx.fillStyle = '#8F7A5E';
      ctx.fillRect(mx, my, 1, 2);
      ctx.fillStyle = '#FFFDF0';
      ctx.fillRect(mx - 1, my + (flapUp ? -1 : 0), 1, 1);
      ctx.fillRect(mx + 1, my + (flapUp ? -1 : 0), 1, 1);
    }
  }

  /** 绘制深夜书房月光银尘与壁灯暖微粒 */
  private drawStudyStarDust(time: number): void {
    const ctx = this.ctx;
    for (const seed of STUDY_DUST_SEEDS) {
      const x = Math.round(seed.baseX + Math.sin(time * 0.45 + seed.phase) * 8);
      const y = Math.round(seed.baseY + Math.cos(time * 0.38 + seed.phase) * 6);
      const alpha = 0.24 + (Math.sin(time * 2.0 + seed.phase) * 0.5 + 0.5) * 0.44;
      ctx.fillStyle = seed.isWarm
        ? `rgba(255, 224, 146, ${alpha.toFixed(2)})`
        : `rgba(186, 218, 255, ${alpha.toFixed(2)})`;
      ctx.fillRect(x, y, 1, 1);
    }
  }

  /** 绘制暖阳温室玻璃天窗缓动晨云、铁艺窗棂、摇摆垂吊蕨类花篮与花间小粉蝶 */
  private drawGreenhouseSkylight(time: number): void {
    const ctx = this.ctx;
    const windows = [
      { x: 30, w: 122 },
      { x: 174, w: 132 },
      { x: 328, w: 122 },
    ];
    for (let wi = 0; wi < windows.length; wi++) {
      const win = windows[wi];
      const wy = 9;
      const wh = 33;

      ctx.save();
      ctx.beginPath();
      ctx.rect(win.x, wy, win.w, wh);
      ctx.clip();

      // 天窗外飘过的柔软晨云
      const c1x = win.x - 22 + Math.floor(((time * (3.6 + wi * 0.7) + wi * 48) % (win.w + 46)));
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(c1x, wy + 7 + (wi % 2) * 3, 20, 4);
      ctx.fillRect(c1x + 4, wy + 4 + (wi % 2) * 3, 10, 3);
      ctx.fillStyle = '#E5F8F6';
      ctx.fillRect(c1x + 2, wy + 10 + (wi % 2) * 3, 16, 1);

      const c2x = win.x - 16 + Math.floor(((time * 5.2 + wi * 33 + 60) % (win.w + 36)));
      ctx.fillStyle = '#F2FFFC';
      ctx.fillRect(c2x, wy + 19, 14, 3);
      ctx.fillRect(c2x + 3, wy + 17, 7, 2);

      // 中央天窗偶有小粉蝶轻盈掠过
      if (wi === 1) {
        const bx = win.x + 12 + Math.round(((time * 13) % (win.w - 24)));
        const by = wy + 16 + Math.round(Math.sin(time * 5.1) * 4);
        const flap = this.accessibility.reduceFlash ? 0 : Math.floor(time * 14) % 2;
        ctx.fillStyle = '#FF9EB8';
        ctx.fillRect(bx - 2, by - flap, 2, 1);
        ctx.fillRect(bx + 1, by - flap, 2, 1);
        ctx.fillStyle = '#2B4035';
        ctx.fillRect(bx, by, 1, 2);
      }

      ctx.restore();

      // 覆盖细密维多利亚墨绿铁艺窗棂
      ctx.fillStyle = '#3B5C4C';
      const paneStep = Math.floor(win.w / 4);
      for (let m = 1; m < 4; m++) {
        ctx.fillRect(win.x + m * paneStep, wy, 2, wh);
      }
      ctx.fillRect(win.x, wy + 16, win.w, 2);

      // 拱顶吊链与随微风轻摆的蕨类赤陶花篮（两侧天窗各悬一篮，中央留白更舒朗）
      if (wi !== 1) {
        const cx = win.x + Math.floor(win.w / 2);
        const sway = this.accessibility.reduceFlash
          ? 0
          : Math.round(Math.sin(time * 1.45 + wi * 1.9) * 1.5);
        ctx.fillStyle = '#2B4035';
        ctx.fillRect(cx, wy, 1, 7);
        ctx.fillRect(cx + Math.round(sway * 0.5), wy + 7, 1, 4);
        // 吊篮赤陶盆
        const bx = cx + sway;
        const by = wy + 11;
        ctx.fillStyle = '#B86E52';
        ctx.fillRect(bx - 6, by, 13, 5);
        ctx.fillStyle = '#D99374';
        ctx.fillRect(bx - 5, by, 4, 4);
        ctx.fillStyle = '#7D4231';
        ctx.fillRect(bx + 4, by, 3, 5);
        // 茂密下垂嫩蕨蔓
        ctx.fillStyle = '#2D6644';
        ctx.fillRect(bx - 7, by - 3, 15, 4);
        ctx.fillStyle = '#5BA86A';
        ctx.fillRect(bx - 6, by - 4, 13, 3);
        ctx.fillStyle = '#99DA8A';
        ctx.fillRect(bx - 4, by - 3, 5, 2);
        // 垂落枝蔓尖端（低频柔和）
        ctx.fillStyle = '#4B965E';
        ctx.fillRect(bx - 8, by + 1, 2, 4);
        ctx.fillRect(bx - 9, by + 5, 2, 3);
        ctx.fillRect(bx + 7, by + 2, 2, 5);
        ctx.fillRect(bx + 8, by + 7, 1, 2);
        // 小白粉点花朵
        ctx.fillStyle = '#FFCBD8';
        ctx.fillRect(bx - 4, by - 2, 2, 2);
        ctx.fillRect(bx + 3, by - 1, 2, 2);
      }
    }
  }

  /** 绘制暖阳温室缓缓斜飘的樱粉/奶油/嫩叶花瓣与晶莹晨露微光 */
  private drawGreenhousePetals(time: number): void {
    const ctx = this.ctx;
    for (const seed of GREENHOUSE_PETAL_SEEDS) {
      const spanY = CANVAS_HEIGHT - 86;
      const y = 66 + Math.round(((time * seed.speedY + seed.phase * 41) % spanY));
      const x =
        26 +
        Math.round(
          ((seed.baseX + Math.sin(time * 1.15 + seed.phase) * 14 + time * seed.driftX) % (CANVAS_WIDTH - 52)),
        );
      if (seed.tint === 3) {
        // 晶莹晨露微光粒子
        const alpha = 0.25 + (Math.sin(time * 2.6 + seed.phase) * 0.5 + 0.5) * 0.45;
        ctx.fillStyle = `rgba(224, 255, 240, ${alpha.toFixed(2)})`;
        ctx.fillRect(x, y, 2, 2);
      } else {
        const flip = Math.floor(time * 4.5 + seed.phase) % 2 === 0;
        ctx.fillStyle =
          seed.tint === 0
            ? 'rgba(255, 198, 214, 0.78)'
            : seed.tint === 1
              ? 'rgba(255, 244, 222, 0.76)'
              : 'rgba(155, 232, 168, 0.72)';
        ctx.fillRect(x, y, flip ? 3 : 2, flip ? 2 : 1);
      }
    }
  }

  /** 绘制雨夜咖啡角三扇玻璃橱窗斜掠雨滴、滑落水珠、暖黄吊灯呼吸光晕与窗台热杯白雾 */
  private drawCafeWindowsAndLights(time: number): void {
    const ctx = this.ctx;
    const windows = [
      { x: 32, w: 118 },
      { x: 180, w: 120 },
      { x: 330, w: 118 },
    ];
    const rainRate = this.accessibility.reduceFlash ? 0.55 : 1;

    for (let wi = 0; wi < windows.length; wi++) {
      const win = windows[wi];
      const wy = 9;
      const wh = 33;

      ctx.save();
      ctx.beginPath();
      ctx.rect(win.x, wy, win.w, wh);
      ctx.clip();

      // 斜掠玻璃的两层像素雨丝（每扇窗错位种子避免重复机械感）
      for (let ri = 0; ri < CAFE_RAIN_SEEDS.length; ri++) {
        const seed = CAFE_RAIN_SEEDS[ri];
        const t = time * seed.speed * rainRate + wi * 13.7 + seed.v * 1.3;
        const ry = wy - 6 + (t % (wh + 12));
        const rx = win.x + (((seed.u - t * 0.42) % (win.w + 16)) + (win.w + 16)) % (win.w + 16) - 8;
        ctx.fillStyle = seed.bright ? 'rgba(200, 228, 255, 0.58)' : 'rgba(130, 172, 218, 0.36)';
        const steps = seed.len;
        for (let s = 0; s < steps; s++) {
          ctx.fillRect(Math.round(rx - s * 0.45), Math.round(ry + s), 1, 1);
        }
      }

      // 慢速沿玻璃滑落的凝结水珠与拖尾水痕
      for (const drop of CAFE_DROPLET_SEEDS) {
        if (drop.winIdx !== wi) continue;
        const dy = wy + 1 + ((time * drop.speed * rainRate + drop.phase * 5) % (wh - 4));
        const dx = win.x + Math.min(win.w - 6, drop.xOff) + Math.round(Math.sin(time * 0.8 + drop.phase) * 0.6);
        ctx.fillStyle = 'rgba(164, 206, 242, 0.32)';
        ctx.fillRect(dx, Math.max(wy, Math.round(dy - 5)), 1, 5);
        ctx.fillStyle = 'rgba(226, 244, 255, 0.72)';
        ctx.fillRect(dx, Math.round(dy), 2, 2);
      }

      // 远处微弱霓虹/暖黄街灯散景轻微呼吸
      if (!this.accessibility.reduceFlash) {
        const bokehPulse = 0.25 + (Math.sin(time * 2.1 + wi * 2.3) * 0.5 + 0.5) * 0.25;
        ctx.fillStyle = `rgba(255, 206, 128, ${bokehPulse.toFixed(2)})`;
        ctx.fillRect(win.x + 22 + wi * 14, wy + 22, 3, 2);
        ctx.fillStyle = `rgba(242, 152, 128, ${(bokehPulse * 0.85).toFixed(2)})`;
        ctx.fillRect(win.x + win.w - 28, wy + 20, 2, 2);
      }

      ctx.restore();

      // 覆盖深黑铁艺细窗棂（雨滴在玻璃后方、窗棂在前方，景深立现）
      ctx.fillStyle = '#2B1D16';
      ctx.fillRect(win.x + Math.floor(win.w / 2) - 1, wy, 2, wh);
      ctx.fillRect(win.x, wy + 16, win.w, 1);
    }

    // 窗台两只小热咖啡杯袅袅升腾的柔和白雾（左窗 x=123，中窗 x=277）
    for (const cx of [123, 277]) {
      for (let i = 0; i < 3; i++) {
        const cycle = (time * 0.65 + i * 0.33 + cx * 0.01) % 1;
        const sx = cx + Math.round(Math.sin(cycle * Math.PI * 2 + cx) * 1.3);
        const sy = 36 - Math.round(cycle * 9);
        const alpha = Math.sin(cycle * Math.PI) * 0.56;
        ctx.fillStyle = `rgba(255, 245, 228, ${alpha.toFixed(2)})`;
        ctx.fillRect(sx, sy, 2, 2);
      }
    }

    // 三盏复古黄铜吊灯的暖黄咖啡灯晕呼吸光效（减少闪烁模式保持稳暖常亮）
    const lampFlicker = this.accessibility.reduceFlash
      ? 1
      : 0.92 + Math.sin(time * 2.4) * 0.05 + Math.sin(time * 5.7) * 0.03;
    ctx.save();
    for (let i = 0; i < 3; i++) {
      const lx = [91, 240, 389][i];
      const pulse = this.accessibility.reduceFlash
        ? 1
        : lampFlicker + Math.sin(time * 1.8 + i * 1.7) * 0.04;
      const r = 46;
      const g = ctx.createRadialGradient(lx, 19, 2, lx, 22, r);
      g.addColorStop(0, `rgba(255, 226, 152, ${(0.38 * pulse).toFixed(2)})`);
      g.addColorStop(0.5, `rgba(255, 190, 102, ${(0.16 * pulse).toFixed(2)})`);
      g.addColorStop(1, 'rgba(255, 175, 85, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(lx - r, 4, r * 2, 62);

      // 投落到北侧木地板的柔和暖琥珀咖啡光池（战斗中可见，绝不遮挡角色与预警）
      const floorPool = ctx.createRadialGradient(lx, 64, 4, lx, 86, 62);
      floorPool.addColorStop(0, `rgba(255, 212, 134, ${(0.17 * pulse).toFixed(2)})`);
      floorPool.addColorStop(0.55, `rgba(255, 184, 98, ${(0.08 * pulse).toFixed(2)})`);
      floorPool.addColorStop(1, 'rgba(255, 168, 80, 0)');
      ctx.fillStyle = floorPool;
      ctx.fillRect(Math.max(20, lx - 64), 64, 128, 76);

      ctx.fillStyle = '#FFF5D6';
      ctx.fillRect(lx - 2, 17, 4, 2);
    }

    // 窗外雨滴滑落折射到北缘木地板上的极淡动态水纹光斑
    if (!this.accessibility.reduceFlash) {
      ctx.fillStyle = 'rgba(176, 218, 255, 0.09)';
      for (let wi = 0; wi < windows.length; wi++) {
        const win = windows[wi];
        for (let k = 0; k < 2; k++) {
          const shift = Math.round(((time * 9 + wi * 37 + k * 53) % (win.w - 18)));
          const fy = 72 + ((wi + k) % 3) * 10;
          ctx.fillRect(win.x + 8 + shift, fy, 10, 2);
        }
      }
    }
    ctx.restore();
  }

  /** 绘制雨夜咖啡角室内暖灯浮尘与窗边极微冷青雨光 */
  private drawCafeAmbience(time: number): void {
    const ctx = this.ctx;
    for (const seed of CAFE_DUST_SEEDS) {
      const x = Math.round(seed.baseX + Math.sin(time * 0.7 + seed.phase) * 7);
      const y = Math.round(seed.baseY + Math.cos(time * 0.55 + seed.phase * 1.4) * 5);
      const alpha = 0.22 + (Math.sin(time * 1.6 + seed.phase) * 0.5 + 0.5) * 0.34;
      ctx.fillStyle = seed.warm
        ? `rgba(255, 224, 162, ${alpha.toFixed(2)})`
        : `rgba(182, 214, 246, ${(alpha * 0.85).toFixed(2)})`;
      ctx.fillRect(x, y, 2, 2);
    }
  }

  /** 绘制晴雪露台温泉角动态晴云、汤池波光与浮柚、竹筒滴水、升腾白雾及雪见灯笼暖光 */
  private drawOnsenTerraceAndLights(time: number): void {
    const ctx = this.ctx;

    // 1. 晴空缓移冬日白云（裁切于廊柱之间，避免越界）
    ctx.save();
    ctx.beginPath();
    ctx.rect(30, 6, CANVAS_WIDTH - 60, 22);
    ctx.clip();
    for (const cloud of ONSEN_CLOUD_SEEDS) {
      const cx = 30 + (((cloud.x0 + time * cloud.speed) % (CANVAS_WIDTH - 30)) - 28);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.76)';
      ctx.fillRect(Math.round(cx), cloud.y + 2, cloud.w, 4);
      ctx.fillRect(Math.round(cx + 5), cloud.y, cloud.w - 10, 3);
      ctx.fillStyle = 'rgba(210, 234, 250, 0.65)';
      ctx.fillRect(Math.round(cx + 2), cloud.y + 5, cloud.w - 4, 1);
    }
    ctx.restore();

    // 2. 中央露天汤池碧青水面涟漪与两颗轻晃金黄柚子
    for (let i = 0; i < 6; i++) {
      const rx = 152 + ((i * 33 + Math.round(Math.sin(time * 1.4 + i) * 6)) % 176);
      const ry = 44 + (i % 3) * 3;
      const w = 6 + ((i * 3) % 5);
      const alpha = 0.25 + (Math.sin(time * 2.1 + i * 1.3) * 0.5 + 0.5) * 0.3;
      ctx.fillStyle = `rgba(216, 250, 255, ${alpha.toFixed(2)})`;
      ctx.fillRect(rx, ry, w, 1);
    }
    for (const [yx0, phase] of [
      [196, 0.4],
      [284, 2.2],
    ] as const) {
      const bobY = 47 + Math.round(Math.sin(time * 2.2 + phase) * 0.8);
      const driftX = yx0 + Math.round(Math.cos(time * 0.9 + phase) * 2.2);
      ctx.fillStyle = '#D8FAFF';
      ctx.fillRect(driftX - 1, bobY + 3, 6, 1);
      ctx.fillStyle = '#BF851C';
      ctx.fillRect(driftX, bobY, 4, 3);
      ctx.fillStyle = '#F2C238';
      ctx.fillRect(driftX, bobY, 4, 2);
      ctx.fillStyle = '#FFF49E';
      ctx.fillRect(driftX, bobY, 2, 1);
      ctx.fillStyle = '#4B9A52';
      ctx.fillRect(driftX + 2, bobY - 1, 2, 1);
    }

    // 3. 左侧竹制引泉筒（ししおどし）晶莹滴水
    const dripPhase = (time * 1.5) % 1;
    const dripY = 38 + Math.round(dripPhase * 10);
    ctx.fillStyle = 'rgba(184, 246, 255, 0.85)';
    ctx.fillRect(139, dripY, 2, 2);
    if (dripPhase > 0.85) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.fillRect(137, 47, 6, 1);
    }

    // 4. 露天汤池升腾的柔和奶白热雾
    const steamRate = this.accessibility.reduceFlash ? 0.5 : 1;
    for (let i = 0; i < 6; i++) {
      const baseX = 162 + i * 32;
      for (let k = 0; k < 3; k++) {
        const cyc = (time * 0.42 * steamRate + i * 0.19 + k * 0.33) % 1;
        const sx = baseX + Math.round(Math.sin(cyc * Math.PI * 2 + i) * 3.5);
        const sy = 42 - Math.round(cyc * 18);
        const a = Math.sin(cyc * Math.PI) * 0.42;
        ctx.fillStyle = `rgba(246, 252, 255, ${a.toFixed(2)})`;
        ctx.fillRect(sx, sy, 4, 3);
      }
    }

    // 5. 左侧雪见灯笼温暖呼吸光晕（兼容减少闪烁模式）
    const pulse = this.accessibility.reduceFlash ? 1 : 0.92 + Math.sin(time * 2.5) * 0.06;
    ctx.save();
    const g = ctx.createRadialGradient(66, 37, 2, 66, 38, 30);
    g.addColorStop(0, `rgba(255, 234, 166, ${(0.38 * pulse).toFixed(2)})`);
    g.addColorStop(0.55, `rgba(255, 196, 108, ${(0.14 * pulse).toFixed(2)})`);
    g.addColorStop(1, 'rgba(255, 180, 96, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(34, 8, 64, 60);
    ctx.restore();

    // 6. 右侧靛蓝「ゆ」小暖帘下缘轻风微晃高光
    const sway = Math.round(Math.sin(time * 1.9) * 1);
    ctx.fillStyle = 'rgba(244, 239, 228, 0.24)';
    ctx.fillRect(386 + sway, 25, 16, 1);
    ctx.fillRect(406 + sway, 25, 16, 1);
  }

  /** 绘制晴雪露台斜飘雪花、钻石星尘微光与北缘散逸暖雾 */
  private drawOnsenSnowAndSteam(time: number): void {
    const ctx = this.ctx;
    const rate = this.accessibility.reduceFlash ? 0.58 : 1;
    const spanY = CANVAS_HEIGHT - 84;
    for (const seed of ONSEN_SNOW_SEEDS) {
      const y = 62 + Math.round((time * seed.speedY * rate + seed.phase * 47) % spanY);
      const rawX = seed.baseX + Math.sin(time * 1.1 + seed.phase) * 9 + time * seed.driftX * rate;
      const x = 22 + (((Math.round(rawX) - 22) % (CANVAS_WIDTH - 44)) + (CANVAS_WIDTH - 44)) % (CANVAS_WIDTH - 44);
      if (seed.sparkle) {
        const a = this.accessibility.reduceFlash
          ? 0.35
          : 0.2 + (Math.sin(time * 3.1 + seed.phase) * 0.5 + 0.5) * 0.55;
        ctx.fillStyle = `rgba(218, 248, 255, ${a.toFixed(2)})`;
        ctx.fillRect(x, y, 2, 2);
      } else {
        ctx.fillStyle = seed.size === 2 ? 'rgba(248, 252, 255, 0.82)' : 'rgba(220, 242, 255, 0.68)';
        ctx.fillRect(x, y, seed.size, seed.size);
      }
    }
  }

  /** 绘制无尽守护动态天气像素覆盖层（暖风拂叶 / 斜织细雨 / 轻雪纷飞 / 金辉暮霞） */
  private drawDynamicWeatherOverlay(weatherId: WeatherId, time: number, shiftTimer: number): void {
    const ctx = this.ctx;
    const def = WEATHER_DEFS[weatherId];
    const reduce = this.accessibility.reduceFlash;
    const rate = reduce ? 0.52 : 1;

    ctx.save();
    // 极轻低饱和氛围叠色
    if (def.overlayTint) {
      ctx.fillStyle = def.overlayTint;
      ctx.fillRect(14, 58, CANVAS_WIDTH - 28, CANVAS_HEIGHT - 72);
    }

    // 换天瞬间柔光过渡微闪
    if (shiftTimer > 0) {
      const p = Math.min(1, shiftTimer / 1.1);
      ctx.fillStyle = `rgba(255, 250, 232, ${(p * (reduce ? 0.08 : 0.16)).toFixed(3)})`;
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    }

    const spanW = CANVAS_WIDTH - 36;
    const spanH = CANVAS_HEIGHT - 86;

    if (weatherId === 'breeze') {
      // 极细斜风丝 + 翻面飘落暖杏/嫩绿/奶油小叶
      ctx.fillStyle = 'rgba(255, 250, 224, 0.15)';
      for (let i = 0; i < 4; i++) {
        const wy = 78 + i * 44;
        const wx = 18 + Math.round(((time * 92 * rate + i * 119) % (spanW + 60)) - 30);
        ctx.fillRect(wx, wy, 22, 1);
      }
      for (const seed of WEATHER_BREEZE_SEEDS) {
        const rawX = seed.baseX + time * seed.speedX * rate;
        const rawY = seed.baseY + time * seed.speedY * rate + Math.sin(time * 2.2 + seed.phase) * 7;
        const x = 18 + (((Math.round(rawX) - 18) % spanW) + spanW) % spanW;
        const y = 62 + (((Math.round(rawY) - 62) % spanH) + spanH) % spanH;
        const flip = Math.floor(time * 5 + seed.phase) % 2 === 0;
        ctx.fillStyle =
          seed.tint === 0
            ? 'rgba(154, 238, 178, 0.72)'
            : seed.tint === 1
              ? 'rgba(255, 214, 152, 0.72)'
              : 'rgba(255, 248, 220, 0.68)';
        ctx.fillRect(x, y, flip ? 3 : 2, flip ? 1 : 2);
      }
    } else if (weatherId === 'drizzle') {
      // 冷青透亮斜雨丝 + 地面随机瞬现 3×1 白色雨点涟漪
      for (const seed of WEATHER_DRIZZLE_SEEDS) {
        const t = time * seed.speed * rate + seed.baseY * 1.9;
        const ry = 56 + (t % (spanH + 14));
        const rx = 18 + ((((seed.baseX - t * 0.28) % spanW) + spanW) % spanW);
        ctx.fillStyle = seed.bright ? 'rgba(202, 238, 255, 0.56)' : 'rgba(128, 190, 238, 0.34)';
        for (let s = 0; s < seed.len; s++) {
          ctx.fillRect(Math.round(rx - s * 0.32), Math.round(ry + s), 1, 1);
        }
      }
      if (!reduce) {
        for (const rip of WEATHER_RIPPLE_SEEDS) {
          const cyc = (time * 1.9 + rip.phase) % 1;
          if (cyc > 0.36) continue;
          const a = (1 - cyc / 0.36) * 0.45;
          ctx.fillStyle = `rgba(218, 246, 255, ${a.toFixed(2)})`;
          const w = cyc > 0.18 ? 5 : 3;
          ctx.fillRect(rip.x - Math.floor(w / 2), rip.y, w, 1);
        }
      }
    } else if (weatherId === 'snow_flurry') {
      // 轻雪斜飘粒与霜青柔光
      for (const seed of WEATHER_SNOW_SEEDS) {
        const y = 60 + Math.round((time * seed.speedY * rate + seed.phase * 53) % spanH);
        const rawX = seed.baseX + Math.sin(time * 1.35 + seed.phase) * 11 + time * seed.driftX * rate;
        const x = 18 + (((Math.round(rawX) - 18) % spanW) + spanW) % spanW;
        ctx.fillStyle = seed.big ? 'rgba(250, 253, 255, 0.85)' : 'rgba(214, 240, 255, 0.62)';
        ctx.fillRect(x, y, seed.big ? 2 : 1, seed.big ? 2 : 1);
      }
    } else if (weatherId === 'golden_hour') {
      // 左上角斜射暖琥珀金光柱 + 缓缓起伏的璀璨金尘
      ctx.fillStyle = 'rgba(255, 206, 114, 0.06)';
      ctx.beginPath();
      ctx.moveTo(18, 56);
      ctx.lineTo(138, 56);
      ctx.lineTo(292, 248);
      ctx.lineTo(148, 248);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 224, 150, 0.04)';
      ctx.beginPath();
      ctx.moveTo(210, 56);
      ctx.lineTo(296, 56);
      ctx.lineTo(426, 248);
      ctx.lineTo(318, 248);
      ctx.closePath();
      ctx.fill();
      for (const seed of WEATHER_GOLDEN_SEEDS) {
        const x = Math.round(seed.baseX + Math.sin(time * 0.6 + seed.phase) * 10);
        const y = Math.round(seed.baseY + Math.cos(time * 0.5 + seed.phase * 1.2) * 7);
        const a = reduce ? 0.42 : 0.25 + (Math.sin(time * 2.4 + seed.phase) * 0.5 + 0.5) * 0.46;
        ctx.fillStyle = `rgba(255, 228, 134, ${a.toFixed(2)})`;
        const s = seed.big ? 2 : 1;
        ctx.fillRect(x, y, s, s);
      }
    }

    ctx.restore();
  }

  /** 绘制锐利 7×7 像素点阵天气小图标（晴朗 / 暖风 / 细雨 / 轻雪 / 金辉） */
  private drawWeatherGlyph(weatherId: WeatherId, x: number, y: number): void {
    const ctx = this.ctx;
    const ox = Math.round(x);
    const oy = Math.round(y);
    if (weatherId === 'clear') {
      ctx.fillStyle = '#FFE57F';
      ctx.fillRect(ox + 2, oy + 2, 3, 3);
      ctx.fillRect(ox + 3, oy, 1, 1);
      ctx.fillRect(ox + 3, oy + 6, 1, 1);
      ctx.fillRect(ox, oy + 3, 1, 1);
      ctx.fillRect(ox + 6, oy + 3, 1, 1);
    } else if (weatherId === 'breeze') {
      ctx.fillStyle = '#98F0B4';
      ctx.fillRect(ox, oy + 2, 5, 1);
      ctx.fillRect(ox + 5, oy + 1, 1, 1);
      ctx.fillRect(ox + 1, oy + 4, 5, 1);
      ctx.fillRect(ox, oy + 5, 1, 1);
    } else if (weatherId === 'drizzle') {
      ctx.fillStyle = '#DCEEFF';
      ctx.fillRect(ox + 1, oy + 1, 5, 2);
      ctx.fillRect(ox + 2, oy, 3, 1);
      ctx.fillStyle = '#7CE0FF';
      ctx.fillRect(ox + 1, oy + 4, 1, 2);
      ctx.fillRect(ox + 4, oy + 4, 1, 2);
    } else if (weatherId === 'snow_flurry') {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(ox + 3, oy, 1, 7);
      ctx.fillRect(ox, oy + 3, 7, 1);
      ctx.fillStyle = '#B8ECFF';
      ctx.fillRect(ox + 1, oy + 1, 1, 1);
      ctx.fillRect(ox + 5, oy + 1, 1, 1);
      ctx.fillRect(ox + 1, oy + 5, 1, 1);
      ctx.fillRect(ox + 5, oy + 5, 1, 1);
    } else {
      ctx.fillStyle = '#FF9C4D';
      ctx.fillRect(ox + 1, oy + 3, 5, 2);
      ctx.fillStyle = '#FFE57F';
      ctx.fillRect(ox + 2, oy + 2, 3, 1);
      ctx.fillStyle = '#FFD08A';
      ctx.fillRect(ox, oy + 5, 7, 1);
    }
  }

  /** 在无尽守护 HUD 波次框下方绘制紧凑的「天气 + 六主题全巡礼 6 点进度条」 */
  private drawEndlessWeatherStrip(state: GameState, x: number, y: number, w: number, h: number): void {
    if (!state.weather.enabled || state.training.active || state.customRoom.active || state.micro.active) {
      return;
    }
    const ctx = this.ctx;
    const wDef = WEATHER_DEFS[state.weather.current];
    const done = state.weather.tourCompleted;
    const activeResId = getActiveWeatherResonance(state.weather);
    const resDef = activeResId ? WEATHER_RESONANCE_DEFS[activeResId] : null;
    const resPulse = !this.accessibility.reduceFlash && state.weather.resonancePulseTimer > 0;
    const shiftPulse = !this.accessibility.reduceFlash && state.weather.shiftTimer > 0;
    ctx.save();
    ctx.fillStyle = 'rgba(18, 16, 22, 0.92)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = resPulse && resDef
      ? resDef.accentColor
      : done
        ? '#FFE57F'
        : shiftPulse
          ? '#FFFFFF'
          : wDef.accentColor;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

    this.drawWeatherGlyph(state.weather.current, x + 3, y + Math.floor((h - 7) / 2));
    // 激活天气共鸣时在图标右上角点亮 1px 共鸣微星（触发脉冲时升级为 2×2 亮星）
    if (resDef) {
      ctx.fillStyle = resPulse ? '#FFFFFF' : resDef.accentColor;
      const sx = x + 9;
      const sy = y + 1;
      ctx.fillRect(sx, sy, resPulse ? 2 : 1, resPulse ? 2 : 1);
    }
    // 深底小框内免用四向厚描边，直接绘制锐利亮色汉字避免 480×270 下糊字
    ctx.font = 'bold 7px "Microsoft YaHei", "Courier New", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = wDef.borderColor;
    ctx.fillText(wDef.shortName, x + 13, y + h / 2 + 0.5);

    // 右侧 6 颗 3×3 巡礼主题点（点亮为各主题代表色，满 6 颗鎏金闪耀）
    const pipStep = 6;
    const totalPipsW = ARENA_THEME_ORDER.length * pipStep - 3;
    const startX = x + w - totalPipsW - 4;
    const pipY = y + Math.floor((h - 3) / 2);
    for (let i = 0; i < ARENA_THEME_ORDER.length; i++) {
      const tid = ARENA_THEME_ORDER[i];
      const visited = state.weather.tourVisitedThemes.includes(tid);
      const px = startX + i * pipStep;
      ctx.fillStyle = '#0E0B10';
      ctx.fillRect(px - 1, pipY - 1, 5, 5);
      ctx.fillStyle = visited ? (done ? '#FFE57F' : ARENA_THEMES[tid].accentColor) : '#38303B';
      ctx.fillRect(px, pipY, 3, 3);
    }
    ctx.restore();
  }

  /** 绘制可互动滚动小绿毛线球 */
  private drawDecorBall(state: GameState): void {
    const ctx = this.ctx;
    const b = state.decorBall;
    const yr = PROP_RECTS.yarnProp;
    this.drawShadow(b.x, b.y + 4, 7, 3);
    ctx.save();
    ctx.translate(Math.round(b.x), Math.round(b.y - 2));
    // 按 90°/45° 量化微旋转保持像素锐利
    const snappedRot = Math.round(b.spin / (Math.PI / 4)) * (Math.PI / 4);
    ctx.rotate(snappedRot);
    ctx.drawImage(
      this.assets.propsSheet,
      yr.x,
      yr.y,
      yr.w,
      yr.h,
      -Math.floor(yr.w / 2),
      -Math.floor(yr.h / 2),
      yr.w,
      yr.h,
    );
    ctx.restore();
  }

  /** 绘制子弹时间激活时的像素四角刻度边框 */
  private drawBulletTimeFrame(time: number): void {
    const ctx = this.ctx;
    const col = this.accessibility.reduceFlash
      ? 'rgba(140, 242, 255, 0.72)'
      : Math.floor(time * 12) % 2 === 0
        ? 'rgba(140, 242, 255, 0.72)'
        : 'rgba(255, 232, 138, 0.65)';
    ctx.save();
    ctx.fillStyle = col;
    // 左上
    ctx.fillRect(6, 48, 12, 2);
    ctx.fillRect(6, 48, 2, 12);
    // 右上
    ctx.fillRect(CANVAS_WIDTH - 18, 48, 12, 2);
    ctx.fillRect(CANVAS_WIDTH - 8, 48, 2, 12);
    // 左下
    ctx.fillRect(6, 246, 12, 2);
    ctx.fillRect(6, 236, 2, 12);
    // 右下
    ctx.fillRect(CANVAS_WIDTH - 18, 246, 12, 2);
    ctx.fillRect(CANVAS_WIDTH - 8, 236, 2, 12);
    ctx.restore();
  }

  /** 绘制主角头顶紧凑两段像素蓄力条 */
  private drawChargeBar(cx: number, topY: number, timer: number, catId: CatId, time: number): void {
    const ctx = this.ctx;
    const w = 24;
    const x = Math.round(cx - w / 2);
    const y = Math.round(topY);
    const pct = Math.max(0, Math.min(1, timer / CHARGE_MAX_TIME));
    const isFull = timer >= CHARGE_MAX_TIME;
    const isT1 = timer >= CHARGE_TIER1_TIME;

    ctx.fillStyle = '#1B1410';
    ctx.fillRect(x - 1, y - 1, w + 2, 5);
    const fillCol = isFull
      ? !this.accessibility.reduceFlash && Math.floor(time * 18) % 2 === 0
        ? '#FFFFFF'
        : '#FFE45E'
      : isT1
        ? catId === 'haru'
          ? '#AEEBFF'
          : '#FFC857'
        : catId === 'haru'
          ? '#8EA6C2'
          : '#C6833E';
    ctx.fillStyle = fillCol;
    ctx.fillRect(x, y, Math.round(w * pct), 3);
    // 一阶刻度竖线
    const t1X = x + Math.round(w * (CHARGE_TIER1_TIME / CHARGE_MAX_TIME));
    ctx.fillStyle = '#1B1410';
    ctx.fillRect(t1X, y - 1, 1, 5);
  }

  /** 绘制双猫合体连携时连接的变体像素能量光带（破甲阵冰蓝银光 / 狮吼潮炽金琥珀 / 唤醒银金） */
  private drawDuoTether(state: GameState): void {
    const ctx = this.ctx;
    const duo = state.duoUlt;
    const x1 = duo.haruX;
    const y1 = duo.haruY - 14 - duo.haruJump * 0.5;
    const x2 = duo.chuyiX;
    const y2 = duo.chuyiY - 14;
    const steps = 8;
    const colA = duo.reviveMode ? '#DCE8F7' : duo.variant === 'chuyi_roar' ? '#FF9E44' : '#7CE4FF';
    const colB = duo.reviveMode ? '#FFE88A' : duo.variant === 'chuyi_roar' ? '#FFE066' : '#DCE8F7';

    ctx.save();
    for (let i = 0; i < steps; i++) {
      const t = i / (steps - 1);
      const jitter = i === 0 || i === steps - 1 ? 0 : Math.round(Math.sin(state.time * 42 + i * 2.1) * 4);
      const px = Math.round(x1 + (x2 - x1) * t);
      const py = Math.round(y1 + (y2 - y1) * t + jitter);
      ctx.fillStyle = i % 2 === 0 ? colA : colB;
      ctx.fillRect(px - 2, py - 2, 4, 4);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(px - 1, py - 1, 2, 2);
    }
    ctx.restore();
  }

  /** 绘制主角周身环绕的「静电蓬毛护盾」像素光点 */
  private drawShieldOrbit(cx: number, cy: number, charges: number, time: number): void {
    const ctx = this.ctx;
    const count = Math.max(1, charges);
    for (let i = 0; i < count; i++) {
      const a = time * 3.2 + (i * Math.PI * 2) / count;
      const sx = Math.round(cx + Math.cos(a) * 16);
      const sy = Math.round(cy + Math.sin(a) * 8);
      ctx.fillStyle = '#182C3D';
      ctx.fillRect(sx - 2, sy - 2, 5, 5);
      ctx.fillStyle = '#6CE5FF';
      ctx.fillRect(sx - 1, sy - 1, 3, 3);
      ctx.fillStyle = '#FFF7B2';
      ctx.fillRect(sx, sy, 1, 1);
    }
  }

  /** 将一帧精灵图以纯白或指定单色剪影形式画到屏幕 */
  private drawFlashedFrame(
    img: CanvasImageSource,
    sx: number,
    sy: number,
    sw: number,
    sh: number,
    dx: number,
    dy: number,
    flipX: boolean,
    color = '#FFFFFF',
  ): void {
    const tctx = this.tintCtx;
    // 减少闪烁模式下受击反馈改用柔淡米灰，避免刺眼纯白爆闪
    const finalColor =
      this.accessibility.reduceFlash && color.toUpperCase() === '#FFFFFF' ? '#D6C8B8' : color;
    tctx.globalCompositeOperation = 'source-over';
    tctx.clearRect(0, 0, sw, sh);
    tctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
    tctx.globalCompositeOperation = 'source-in';
    tctx.fillStyle = finalColor;
    tctx.fillRect(0, 0, sw, sh);

    const ctx = this.ctx;
    if (flipX) {
      ctx.save();
      ctx.translate(dx + sw, dy);
      ctx.scale(-1, 1);
      ctx.drawImage(this.tintCanvas, 0, 0, sw, sh, 0, 0, sw, sh);
      ctx.restore();
    } else {
      ctx.drawImage(this.tintCanvas, 0, 0, sw, sh, dx, dy, sw, sh);
    }
  }

  /** 绘制双主角猫咪精灵（支持可选 tintColor 渲染单色残影剪影） */
  private drawCatSprite(
    catId: CatId,
    x: number,
    y: number,
    facing: 1 | -1,
    anim: CatAnimState,
    animTime: number,
    comboStep: number,
    flash: boolean,
    alpha: number,
    jumpOffset: number,
    withShadow: boolean,
    tintColor?: string,
  ): void {
    const ctx = this.ctx;
    if (withShadow) {
      const shScale = Math.max(0.55, 1 - jumpOffset * 0.02);
      this.drawShadow(x, y + 3, Math.round(12 * shScale), Math.round(5 * shScale));
    }

    const baseSheet = catId === 'haru' ? this.assets.haruSheet : this.assets.chuyiSheet;
    const skinId = catId === 'haru' ? this.activeHaruSkin : this.activeChuyiSkin;
    const equippedAcc = catId === 'haru' ? this.activeHaruAccessories : this.activeChuyiAccessories;
    const sheet = this.skinCache.getSheet(catId, skinId, baseSheet);
    const { row, col } = getCatFrame(anim, animTime, comboStep);
    const sx = col * 48;
    const sy = row * 48;
    const dx = Math.round(x - 24);
    const dy = Math.round(y - 40 - jumpOffset);
    const placements =
      !flash && !tintColor ? getSpriteAccessoryPlacements(catId, row, col, equippedAcc) : [];

    ctx.save();
    ctx.globalAlpha = alpha;
    if (flash) {
      this.drawFlashedFrame(sheet, sx, sy, 48, 48, dx, dy, facing === -1, tintColor ?? '#FFFFFF');
    } else if (facing === -1) {
      ctx.translate(dx + 48, dy);
      ctx.scale(-1, 1);
      ctx.drawImage(sheet, sx, sy, 48, 48, 0, 0, 48, 48);
      for (const acc of placements) {
        ctx.drawImage(this.assets.accessoriesSheet, acc.iconIndex * 16, 0, 16, 16, acc.dx, acc.dy, 16, 16);
      }
    } else {
      ctx.drawImage(sheet, sx, sy, 48, 48, dx, dy, 48, 48);
      for (const acc of placements) {
        ctx.drawImage(
          this.assets.accessoriesSheet,
          acc.iconIndex * 16,
          0,
          16,
          16,
          dx + acc.dx,
          dy + acc.dy,
          16,
          16,
        );
      }
    }
    ctx.restore();
  }

  /** 绘制障碍物（可破坏纸箱、书房可推倒小书堆、阳台可碎陶花盆、温室青釉山茶花盆栽与猫爬架） */
  private drawObstacle(obs: Obstacle, time: number): void {
    const ctx = this.ctx;
    if (
      obs.kind === 'box' ||
      obs.kind === 'bookStack' ||
      obs.kind === 'planter' ||
      obs.kind === 'greenhousePot' ||
      obs.kind === 'cafeMug' ||
      obs.kind === 'onsenTub'
    ) {
      const damaged = obs.hp <= obs.maxHp * 0.55;
      const r =
        obs.kind === 'bookStack'
          ? damaged
            ? PROP_RECTS.bookStackDamaged
            : PROP_RECTS.bookStackIntact
          : obs.kind === 'planter'
            ? damaged
              ? PROP_RECTS.planterDamaged
              : PROP_RECTS.planterIntact
            : obs.kind === 'greenhousePot'
              ? damaged
                ? PROP_RECTS.greenhousePotDamaged
                : PROP_RECTS.greenhousePotIntact
              : obs.kind === 'cafeMug'
                ? damaged
                  ? PROP_RECTS.cafeMugDamaged
                  : PROP_RECTS.cafeMugIntact
                : obs.kind === 'onsenTub'
                  ? damaged
                    ? PROP_RECTS.onsenTubDamaged
                    : PROP_RECTS.onsenTubIntact
                  : damaged
                    ? PROP_RECTS.boxDamaged
                    : PROP_RECTS.boxIntact;
      // 推撞摇晃偏移（整数像素对齐保持清晰）
      let wobbleX = 0;
      if (obs.wobbleTimer && obs.wobbleTimer > 0) {
        const amp = Math.min(2, Math.ceil((obs.wobbleTimer / 0.3) * 2.2));
        wobbleX = Math.round(Math.sin(time * 42) * amp) * (obs.toppleDirX ?? 1);
      }
      this.drawShadow(obs.x, obs.y + 6, 15, 5);
      const dx = Math.round(obs.x - r.w / 2) + wobbleX;
      const dy = Math.round(obs.y - r.h + 9);
      if (obs.flashTimer > 0) {
        this.drawFlashedFrame(this.assets.propsSheet, r.x, r.y, r.w, r.h, dx, dy, false);
      } else {
        ctx.drawImage(this.assets.propsSheet, r.x, r.y, r.w, r.h, dx, dy, r.w, r.h);
      }
    } else {
      const r = PROP_RECTS.catTower;
      this.drawShadow(obs.x, obs.y + 6, 18, 6);
      ctx.drawImage(
        this.assets.propsSheet,
        r.x,
        r.y,
        r.w,
        r.h,
        Math.round(obs.x - r.w / 2),
        Math.round(obs.y - r.h + 10),
        r.w,
        r.h,
      );
    }
  }

  /** 绘制地面掉落道具 */
  private drawPickup(item: Pickup): void {
    const ctx = this.ctx;
    const expiring = item.life < 3.5;
    if (expiring && !this.accessibility.reduceFlash && Math.floor(item.life * 8) % 2 === 0) return;
    const bob = Math.round(Math.sin(item.bobPhase) * 2);
    const r = ITEM_RECTS[item.kind];
    this.drawShadow(item.x, item.y + 4, 6, 3);
    ctx.save();
    if (expiring && this.accessibility.reduceFlash) ctx.globalAlpha = 0.62;
    ctx.drawImage(
      this.assets.itemsSheet,
      r.x,
      r.y,
      r.w,
      r.h,
      Math.round(item.x - 8),
      Math.round(item.y - 12 + bob),
      r.w,
      r.h,
    );
    ctx.restore();
  }

  /** 绘制「罐头空投雨」地面落点预警靶心椭圆（随高度逼近收紧变清晰） */
  private drawAirdropTargetRing(drop: EventAirdrop, time: number): void {
    const ctx = this.ctx;
    const progress = 1 - Math.max(0, Math.min(1, drop.altitude / Math.max(1, drop.maxAltitude)));
    const x = Math.round(drop.x);
    const y = Math.round(drop.y + 3);
    const rx = Math.round(14 - progress * 5);
    const ry = Math.round(rx * 0.48);
    const flash = this.accessibility.reduceFlash ? true : Math.floor(time * 12) % 2 === 0;
    const isCan = drop.kind === 'can';
    ctx.save();
    ctx.fillStyle = isCan
      ? `rgba(255, 213, 107, ${(0.14 + progress * 0.2).toFixed(2)})`
      : `rgba(127, 245, 143, ${(0.12 + progress * 0.16).toFixed(2)})`;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    if (this.accessibility.highContrastTelegraph) {
      ctx.strokeStyle = '#09060C';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
    ctx.strokeStyle = isCan
      ? flash
        ? '#FFE57F'
        : '#FF9E44'
      : flash
        ? '#B8FFBE'
        : '#5CE08A';
    ctx.lineWidth = 1;
    ctx.stroke();
    // 中心落点小十字
    ctx.fillStyle = isCan ? '#FFF5C2' : '#FFFFFF';
    ctx.fillRect(x - 1, y, 3, 1);
    ctx.fillRect(x, y - 1, 1, 3);
    ctx.restore();
  }

  /** 绘制空中飘落的降落伞空投补给（红白条纹伞罩 + 悬吊真实像素道具） */
  private drawAirdrop(drop: EventAirdrop): void {
    const ctx = this.ctx;
    const sway = Math.round(Math.sin(drop.swayPhase) * (drop.altitude > 14 ? 2 : 0));
    const drawX = Math.round(drop.x + sway);
    const itemY = Math.round(drop.y - drop.altitude - 12);
    const r = ITEM_RECTS[drop.kind];
    ctx.save();
    // 下挂真实补给道具（紧扣黄铜挂扣下方）
    ctx.drawImage(
      this.assets.itemsSheet,
      r.x,
      r.y,
      r.w,
      r.h,
      drawX - 8,
      itemY,
      r.w,
      r.h,
    );
    // 上方红白条纹降落伞顶罩（events_sheet.png 第 3 帧 x=48）
    ctx.drawImage(
      this.assets.eventsSheet,
      48,
      0,
      16,
      16,
      drawX - 8,
      itemY - 12,
      16,
      16,
    );
    ctx.restore();
  }

  /** 绘制「突袭发条巡逻队」成员头顶紧凑闪烁黄铜警报菱标 */
  private drawPatrolMarker(enemy: Enemy, time: number): void {
    const ctx = this.ctx;
    const x = Math.round(enemy.x);
    const y = Math.round(enemy.y - (enemy.isElite ? 46 : 29) + Math.sin(time * 9 + enemy.id) * 1.5);
    const blink = this.accessibility.reduceFlash || Math.floor(time * 10 + enemy.id) % 2 === 0;
    ctx.save();
    ctx.fillStyle = '#240E12';
    ctx.fillRect(x - 3, y - 3, 7, 7);
    ctx.fillStyle = blink ? '#FF7043' : '#FFE066';
    ctx.fillRect(x - 2, y - 2, 5, 5);
    ctx.fillStyle = '#FFFDE0';
    ctx.fillRect(x, y - 2, 1, 3);
    ctx.fillRect(x, y + 2, 1, 1);
    ctx.restore();
  }

  /** 在右下角绘制零重叠竞技场随机小事件倒计时胶囊（支持双倍事件彩蛋双胶囊叠排） */
  private drawArenaEventPill(state: GameState): void {
    if (state.skit.active && state.phase === 'playing') return;
    const ev = state.arenaEvent;
    const slots = getActiveArenaEventSlots(ev);
    if (slots.length === 0) return;
    const ctx = this.ctx;
    const w = 134;
    const h = 20;
    const x = CANVAS_WIDTH - w - 10;

    for (let i = 0; i < slots.length; i++) {
      const slot = slots[i];
      const def = ARENA_EVENT_DEFS[slot.id];
      // 主槽贴底部 y=230，双倍事件副槽向上紧贴排在 y=207
      const y = 230 - i * 23;
      const progress =
        slot.id === 'clockwork_patrol' && ev.patrolTotal > 0
          ? Math.max(0, Math.min(1, (ev.patrolTotal - ev.patrolEnemyIds.length) / ev.patrolTotal))
          : Math.max(0, Math.min(1, slot.timer / slot.duration));
      const rightText =
        slot.id === 'clockwork_patrol' && ev.patrolTotal > 0
          ? `${ev.patrolTotal - ev.patrolEnemyIds.length}/${ev.patrolTotal} · ${Math.ceil(slot.timer)}s`
          : `${Math.ceil(slot.timer)}s`;

      ctx.save();
      ctx.fillStyle = def.bgColor;
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle =
        this.accessibility.reduceFlash || Math.floor(state.time * 6) % 2 === 0
          ? ev.isDoubleEvent
            ? '#E5B2FF'
            : def.borderColor
          : def.accentColor;
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

      // 原生 16×16 锐利像素事件徽章（上下严格居中留白 2px）
      ctx.drawImage(this.assets.eventsSheet, def.iconIndex * 16, 0, 16, 16, x + 2, y + 2, 16, 16);

      // 文案 + 右侧倒计时/截击进度
      drawOutlinedText(ctx, def.shortName, x + 21, y + 3, def.borderColor, 7, 'left');
      drawOutlinedText(ctx, rightText, x + w - 5, y + 4, '#FFFFFF', 6, 'right');

      // 底部 3px 像素进度条
      const barX = x + 21;
      const barY = y + 14;
      const barW = w - 26;
      ctx.fillStyle = 'rgba(10, 8, 14, 0.85)';
      ctx.fillRect(barX, barY, barW, 3);
      ctx.fillStyle = def.accentColor;
      ctx.fillRect(barX, barY, Math.round(barW * progress), 3);

      // 双倍彩蛋副胶囊左上角贴附「×2」鎏金微标
      if (ev.isDoubleEvent && i === slots.length - 1) {
        ctx.fillStyle = '#331A45';
        ctx.fillRect(x - 16, y + 3, 15, 11);
        ctx.strokeStyle = '#FFE57F';
        ctx.strokeRect(x - 15.5, y + 3.5, 14, 10);
        drawOutlinedText(ctx, '×2', x - 8.5, y + 4, '#FFE57F', 6, 'center');
      }
      ctx.restore();
    }
  }

  /**
   * 在画布右下角绘制可选实时 DPS 小浮窗（默认关闭，仅在设置开启时显示）。
   * 尺寸 108×38，若当前有 1/2 枚随机小事件倒计时胶囊则自动按层数抬升避让零重叠。
   */
  private drawLiveDpsWidget(state: GameState): void {
    if (!this.accessibility.showDpsOverlay) return;
    if (state.skit.active && state.phase === 'playing') return;
    const dps = state.liveDps;
    const ctx = this.ctx;
    const w = 108;
    const h = 38;
    const x = CANVAS_WIDTH - w - 8;
    const eventPillCount = getActiveArenaEventSlots(state.arenaEvent).length;
    // 避让底部桌面键位条（y=253）与右下角事件胶囊（1枚 y=230..250 / 2枚 y=207..250）
    const y = eventPillCount >= 2 ? 164 : eventPillCount === 1 ? 188 : 212;

    ctx.save();
    ctx.fillStyle = 'rgba(20, 15, 18, 0.94)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = dps.totalDps > 0 ? '#E8B85C' : '#6B5542';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

    // 顶行：实时总 DPS
    drawOutlinedText(ctx, 'DPS', x + 5, y + 3, '#CFC0AD', 6, 'left');
    drawOutlinedText(ctx, `${dps.totalDps}`, x + w - 5, y + 2, dps.totalDps > 0 ? '#FFE478' : '#A99C8E', 8, 'right');

    // 中行：双猫分项占比微条 + 数值
    const haruDps = dps.haruDps;
    const chuyiDps = dps.chuyiDps;
    const sum = haruDps + chuyiDps;
    const barX = x + 5;
    const barY = y + 14;
    const barW = w - 10;
    ctx.fillStyle = '#120E14';
    ctx.fillRect(barX, barY, barW, 4);
    if (sum > 0) {
      const hW = Math.round((barW * haruDps) / sum);
      if (hW > 0) {
        ctx.fillStyle = '#82C8FF';
        ctx.fillRect(barX, barY, hW, 4);
      }
      if (barW - hW > 0) {
        ctx.fillStyle = '#F2B45C';
        ctx.fillRect(barX + hW, barY, barW - hW, 4);
      }
    }
    drawOutlinedText(ctx, `H:${haruDps}`, x + 5, y + 20, '#9FD4FF', 6, 'left');
    drawOutlinedText(ctx, `C:${chuyiDps}`, x + w - 5, y + 20, '#FFD282', 6, 'right');

    // 底行：本局峰值单击与峰值秒伤
    drawOutlinedText(
      ctx,
      `峰伤 ${dps.peakHit} · 峰秒 ${dps.peakDps}`,
      x + w / 2,
      y + 29,
      '#DFD3C2',
      6,
      'center',
    );
    ctx.restore();
  }

  /** 绘制扫地机器人冲刺激光预警线 */
  private drawRobovacTelegraph(enemy: Enemy, time: number): void {
    const ctx = this.ctx;
    const flash = this.accessibility.reduceFlash ? true : Math.floor(time * 24) % 2 === 0;
    const x1 = Math.round(enemy.x);
    const y1 = Math.round(enemy.y - 4);
    const x2 = Math.round(enemy.x + Math.cos(enemy.telegraphAngle) * 145);
    const y2 = Math.round(enemy.y - 4 + Math.sin(enemy.telegraphAngle) * 145);
    ctx.save();
    this.strokeTelegraphLine(
      x1,
      y1,
      x2,
      y2,
      flash ? 'rgba(255, 76, 76, 0.85)' : 'rgba(255, 196, 110, 0.65)',
      2,
      [5, 4],
    );
    ctx.restore();
    this.drawTelegraphLabel('!', enemy.x, enemy.y - 34, '#FF5A5A', 10);
  }

  /** 绘制强化发条鼠二连冲刺预警线 */
  private drawEliteMouseTelegraph(enemy: Enemy, time: number): void {
    const ctx = this.ctx;
    const flash = this.accessibility.reduceFlash ? true : Math.floor(time * 28) % 2 === 0;
    const x1 = Math.round(enemy.x);
    const y1 = Math.round(enemy.y - 4);
    const x2 = Math.round(enemy.x + Math.cos(enemy.telegraphAngle) * 112);
    const y2 = Math.round(enemy.y - 4 + Math.sin(enemy.telegraphAngle) * 112);
    ctx.save();
    this.strokeTelegraphLine(
      x1,
      y1,
      x2,
      y2,
      flash ? 'rgba(255, 214, 102, 0.9)' : 'rgba(255, 92, 72, 0.78)',
      2,
      [4, 3],
    );
    ctx.restore();
    this.drawTelegraphLabel('!!', enemy.x, enemy.y - 40, '#FFE066', 9);
  }

  /** 绘制静电毛线球贴地脉冲放电预警圈 */
  private drawEliteYarnTelegraph(enemy: Enemy, time: number): void {
    const ctx = this.ctx;
    const flash = this.accessibility.reduceFlash ? true : Math.floor(time * 22) % 2 === 0;
    const progress = Math.max(0, Math.min(1, 1 - enemy.behaviorTimer / 0.62));
    const cx = Math.round(enemy.x);
    const cy = Math.round(enemy.y + 1);
    ctx.save();
    ctx.fillStyle = this.accessibility.highContrastTelegraph
      ? 'rgba(255, 241, 118, 0.24)'
      : flash
        ? 'rgba(92, 225, 255, 0.16)'
        : 'rgba(110, 79, 214, 0.16)';
    ctx.beginPath();
    ctx.ellipse(cx, cy, 46, 30, 0, 0, Math.PI * 2);
    ctx.fill();
    this.strokeTelegraphEllipse(
      cx,
      cy,
      46,
      30,
      flash ? 'rgba(140, 242, 255, 0.9)' : 'rgba(255, 242, 117, 0.78)',
      2,
      [4, 3],
    );
    // 内部收拢/扩张节奏圈
    ctx.setLineDash([]);
    ctx.strokeStyle = this.accessibility.highContrastTelegraph ? '#FFFFFF' : 'rgba(255, 255, 255, 0.65)';
    ctx.lineWidth = this.accessibility.highContrastTelegraph ? 2 : 1;
    ctx.beginPath();
    ctx.ellipse(
      cx,
      cy,
      Math.round(12 + progress * 34),
      Math.round(8 + progress * 22),
      0,
      0,
      Math.PI * 2,
    );
    ctx.stroke();
    ctx.restore();
    // 纯像素锯齿闪电预警标记（替代系统 emoji 保持全平台像素一致）
    const bx = Math.round(enemy.x);
    const by = Math.round(enemy.y - 44);
    ctx.fillStyle = this.accessibility.highContrastTelegraph ? '#09060C' : '#1A1030';
    ctx.fillRect(bx - 3, by - 2, 7, 11);
    ctx.fillStyle = this.accessibility.highContrastTelegraph
      ? '#FFF176'
      : flash
        ? '#FFF275'
        : '#8CF2FF';
    ctx.fillRect(bx, by, 2, 3);
    ctx.fillRect(bx - 1, by + 3, 4, 2);
    ctx.fillRect(bx - 1, by + 5, 2, 2);
  }

  /** 绘制巨型暴走扫地机与雷霆吸尘器魔像 Boss 的地面预警 */
  private drawBossTelegraph(enemy: Enemy, time: number): void {
    const ctx = this.ctx;
    const flash = this.accessibility.reduceFlash ? true : Math.floor(time * 24) % 2 === 0;
    const hc = this.accessibility.highContrastTelegraph;
    const p2 = enemy.bossPhase === 2;
    ctx.save();
    if (enemy.bossPattern === 'suction') {
      const r = GOLEM_SUCTION_RADIUS;
      const pull = this.accessibility.reduceFlash ? 8 : (time * 90) % 26;
      ctx.fillStyle = hc
        ? 'rgba(255, 241, 118, 0.2)'
        : flash
          ? 'rgba(82, 209, 236, 0.14)'
          : 'rgba(155, 92, 246, 0.14)';
      ctx.beginPath();
      ctx.ellipse(Math.round(enemy.x), Math.round(enemy.y + 2), r, Math.round(r * 0.56), 0, 0, Math.PI * 2);
      ctx.fill();
      this.strokeTelegraphEllipse(
        Math.round(enemy.x),
        Math.round(enemy.y + 2),
        Math.round(r - pull * 0.5),
        Math.round((r - pull * 0.5) * 0.56),
        flash ? '#6CE5FF' : '#C4A0FF',
        2,
        [6, 5],
      );
      ctx.restore();
      this.drawTelegraphLabel('旋风吸尘!', enemy.x, enemy.y - 62, '#8CF2FF', 8);
      return;
    }

    if (enemy.bossPattern === 'lightning_strikes') {
      const maxWindup = p2 ? 0.7 : 0.85;
      const progress = Math.max(0, Math.min(1, 1 - enemy.behaviorTimer / maxWindup));
      for (const t of enemy.bossStrikeTargets) {
        const tx = Math.round(t.x);
        const ty = Math.round(t.y);
        const r = t.radius;
        ctx.fillStyle = hc
          ? 'rgba(255, 241, 118, 0.28)'
          : flash
            ? 'rgba(108, 229, 255, 0.24)'
            : 'rgba(155, 92, 246, 0.18)';
        ctx.beginPath();
        ctx.ellipse(tx, ty, r, Math.round(r * 0.62), 0, 0, Math.PI * 2);
        ctx.fill();

        this.strokeTelegraphEllipse(
          tx,
          ty,
          r,
          Math.round(r * 0.62),
          flash ? '#FFF5B8' : '#6CE5FF',
          2,
          [4, 3],
        );

        // 内部收缩/扩展锁定环 + 雷击十字靶点
        ctx.setLineDash([]);
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = hc ? 2 : 1;
        ctx.beginPath();
        ctx.ellipse(
          tx,
          ty,
          Math.round(5 + progress * (r - 5)),
          Math.round((5 + progress * (r - 5)) * 0.62),
          0,
          0,
          Math.PI * 2,
        );
        ctx.stroke();
        ctx.fillStyle = hc ? '#FFF176' : flash ? '#FFF5B8' : '#8CF2FF';
        ctx.fillRect(tx - 4, ty - 1, 8, 2);
        ctx.fillRect(tx - 1, ty - 3, 2, 6);
      }
      ctx.restore();
      this.drawTelegraphLabel(p2 ? '雷霆五连!' : '落雷预警!', enemy.x, enemy.y - 62, '#FFF5B8', 8);
      return;
    }

    if (enemy.bossPattern === 'arc_burst') {
      const count = p2 ? 6 : 4;
      for (let i = 0; i < count; i++) {
        const ang = enemy.telegraphAngle + (i * Math.PI * 2) / count;
        this.strokeTelegraphLine(
          Math.round(enemy.x),
          Math.round(enemy.y - 10),
          Math.round(enemy.x + Math.cos(ang) * 76),
          Math.round(enemy.y - 10 + Math.sin(ang) * 52),
          flash ? 'rgba(140, 242, 255, 0.9)' : 'rgba(255, 245, 184, 0.78)',
          2,
          [4, 4],
        );
      }
      ctx.restore();
      this.drawTelegraphLabel(p2 ? '超频螺旋!' : '电弧弹!', enemy.x, enemy.y - 62, '#C4A0FF', 8);
      return;
    }

    if (enemy.bossPattern === 'feather_fan') {
      const ang = enemy.telegraphAngle;
      const spread = p2 ? 0.62 : 0.51;
      const coneLen = 124;
      const ox = Math.round(enemy.x);
      const oy = Math.round(enemy.y - 14);
      ctx.fillStyle = hc
        ? 'rgba(255, 241, 118, 0.24)'
        : flash
          ? 'rgba(108, 238, 255, 0.22)'
          : 'rgba(255, 92, 168, 0.14)';
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.arc(ox, oy, coneLen, ang - spread, ang + spread);
      ctx.closePath();
      ctx.fill();
      const rays = p2 ? 5 : 3;
      for (let i = 0; i < rays; i++) {
        const t = i / (rays - 1) - 0.5;
        const rAng = ang + t * spread * 2;
        this.strokeTelegraphLine(
          ox,
          oy,
          Math.round(ox + Math.cos(rAng) * coneLen),
          Math.round(oy + Math.sin(rAng) * coneLen),
          flash ? '#6CEEFF' : '#FFE680',
          2,
          [5, 4],
        );
      }
      ctx.restore();
      this.drawTelegraphLabel(p2 ? '星羽连射!' : '星羽扇射!', enemy.x, enemy.y - 64, '#8CF2FF', 8);
      return;
    }

    if (enemy.bossPattern === 'star_dive') {
      const ang = enemy.telegraphAngle;
      const ax = Math.round(enemy.x);
      const ay = Math.round(enemy.y - 8);
      const ex = Math.round(enemy.x + Math.cos(ang) * NIGHTHAWK_DIVE_LENGTH);
      const ey = Math.round(enemy.y - 8 + Math.sin(ang) * NIGHTHAWK_DIVE_LENGTH);
      ctx.strokeStyle = hc
        ? 'rgba(255, 241, 118, 0.34)'
        : flash
          ? p2
            ? 'rgba(255, 92, 168, 0.34)'
            : 'rgba(108, 238, 255, 0.32)'
          : 'rgba(255, 230, 128, 0.24)';
      ctx.lineWidth = 24;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      this.strokeTelegraphLine(
        ax,
        ay,
        ex,
        ey,
        flash ? (p2 ? '#FF5CA8' : '#6CEEFF') : '#FFE680',
        3,
        [6, 4],
      );
      ctx.setLineDash([]);
      // 末端星辉十字准星
      ctx.fillStyle = hc ? '#FFF176' : '#FFE680';
      ctx.fillRect(ex - 5, ey - 1, 10, 2);
      ctx.fillRect(ex - 1, ey - 5, 2, 10);
      ctx.restore();
      this.drawTelegraphLabel(p2 ? '双连俯冲!' : '星陨俯冲!', enemy.x, enemy.y - 64, '#FFE680', 8);
      return;
    }

    if (enemy.bossPattern === 'meteor_sweep') {
      const maxWindup = p2 ? 0.66 : 0.8;
      const progress = Math.max(0, Math.min(1, 1 - enemy.behaviorTimer / maxWindup));
      for (const t of enemy.bossStrikeTargets) {
        const tx = Math.round(t.x);
        const ty = Math.round(t.y);
        const r = t.radius;
        ctx.fillStyle = hc
          ? 'rgba(255, 241, 118, 0.28)'
          : flash
            ? p2
              ? 'rgba(255, 92, 168, 0.24)'
              : 'rgba(108, 238, 255, 0.24)'
            : 'rgba(255, 230, 128, 0.16)';
        ctx.beginPath();
        ctx.ellipse(tx, ty, r, Math.round(r * 0.62), 0, 0, Math.PI * 2);
        ctx.fill();
        this.strokeTelegraphEllipse(
          tx,
          ty,
          r,
          Math.round(r * 0.62),
          flash ? '#FFF5B8' : p2 ? '#FF5CA8' : '#6CEEFF',
          2,
          [4, 3],
        );
        ctx.setLineDash([]);
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = hc ? 2 : 1;
        ctx.beginPath();
        ctx.ellipse(
          tx,
          ty,
          Math.round(6 + progress * (r - 6)),
          Math.round((6 + progress * (r - 6)) * 0.62),
          0,
          0,
          Math.PI * 2,
        );
        ctx.stroke();
        ctx.fillStyle = '#FFE680';
        ctx.fillRect(tx - 4, ty - 1, 8, 2);
        ctx.fillRect(tx - 1, ty - 3, 2, 6);
      }
      ctx.restore();
      this.drawTelegraphLabel(p2 ? '星陨五连!' : '星陨轰炸!', enemy.x, enemy.y - 64, '#FF9AD0', 8);
      return;
    }

    if (enemy.bossPattern === 'chain_lunge') {
      const ex = Math.round(enemy.bossChainEndX);
      const ey = Math.round(enemy.bossChainEndY - 4);
      const ax = Math.round(enemy.x);
      const ay = Math.round(enemy.y - 4);
      ctx.strokeStyle = hc
        ? 'rgba(255, 241, 118, 0.34)'
        : flash
          ? 'rgba(255, 122, 46, 0.36)'
          : 'rgba(228, 235, 242, 0.28)';
      ctx.lineWidth = 22;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      this.strokeTelegraphLine(ax, ay, ex, ey, flash ? '#E4EBF2' : '#E6A43E', 3, [6, 4]);
      ctx.setLineDash([]);
      // 末端金属抓钩提示
      ctx.fillStyle = hc ? '#09060C' : '#1A0D10';
      ctx.fillRect(ex - 5, ey - 5, 10, 10);
      ctx.fillStyle = hc ? '#FFF176' : flash ? '#FFF0A6' : '#E4EBF2';
      ctx.fillRect(ex - 3, ey - 3, 6, 6);
      ctx.fillStyle = '#FF5A4E';
      ctx.fillRect(ex - 1, ey - 1, 2, 2);
      ctx.restore();
      this.drawTelegraphLabel(p2 ? '二连锁链!' : '扑咬锁链!', enemy.x, enemy.y - 62, '#FFE58F', 8);
      return;
    }

    if (enemy.bossPattern === 'bark_wave') {
      const ang = enemy.telegraphAngle;
      const spread = p2 ? 0.6 : 0.49;
      const coneLen = Math.min(HOUND_CHAIN_LENGTH, 118);
      const ox = Math.round(enemy.x);
      const oy = Math.round(enemy.y - 8);
      ctx.fillStyle = hc
        ? 'rgba(255, 241, 118, 0.24)'
        : flash
          ? 'rgba(255, 122, 46, 0.22)'
          : 'rgba(214, 40, 50, 0.16)';
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.arc(ox, oy, coneLen, ang - spread, ang + spread);
      ctx.closePath();
      ctx.fill();
      if (hc) {
        ctx.setLineDash([]);
        ctx.strokeStyle = '#09060C';
        ctx.lineWidth = 6;
        ctx.stroke();
      }
      ctx.strokeStyle = hc ? '#FFF176' : flash ? '#FFF0A6' : '#FF7A2E';
      ctx.lineWidth = hc ? 3 : 2;
      ctx.setLineDash([5, 4]);
      ctx.stroke();
      ctx.restore();
      this.drawTelegraphLabel(p2 ? '狂吠三连!' : '声波咆哮!', enemy.x, enemy.y - 62, '#FFB38A', 8);
      return;
    }

    if (enemy.bossPattern === 'hound_leap') {
      const tx = Math.round(enemy.bossSlamTargetX);
      const ty = Math.round(enemy.bossSlamTargetY);
      const r = enemy.bossSlamRadius;
      const maxWindup = p2 ? 0.64 : 0.78;
      const progress = Math.max(0, Math.min(1, 1 - enemy.behaviorTimer / maxWindup));
      ctx.fillStyle = hc
        ? 'rgba(255, 241, 118, 0.26)'
        : flash
          ? 'rgba(214, 40, 50, 0.24)'
          : 'rgba(230, 164, 62, 0.18)';
      ctx.beginPath();
      ctx.ellipse(tx, ty, r, Math.round(r * 0.62), 0, 0, Math.PI * 2);
      ctx.fill();
      this.strokeTelegraphEllipse(
        tx,
        ty,
        r,
        Math.round(r * 0.62),
        flash ? '#FFF0A6' : '#FF5A4E',
        2,
        [6, 4],
      );
      ctx.setLineDash([]);
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(
        tx,
        ty,
        Math.round(8 + progress * (r - 8)),
        Math.round((8 + progress * (r - 8)) * 0.62),
        0,
        0,
        Math.PI * 2,
      );
      ctx.stroke();
      ctx.fillStyle = '#FFE58F';
      ctx.fillRect(tx - 5, ty - 1, 10, 2);
      ctx.fillRect(tx - 1, ty - 4, 2, 8);
      ctx.restore();
      this.drawTelegraphLabel('飞跃重扑!', tx, ty - Math.round(r * 0.62) - 10, '#FF7A2E', 8);
      return;
    }

    if (enemy.bossPattern === 'charge') {
      const ang = enemy.telegraphAngle;
      const ax = Math.round(enemy.x);
      const ay = Math.round(enemy.y - 4);
      const ex = Math.round(enemy.x + Math.cos(ang) * 240);
      const ey = Math.round(enemy.y - 4 + Math.sin(ang) * 240);
      ctx.strokeStyle = hc
        ? 'rgba(255, 241, 118, 0.34)'
        : flash
          ? 'rgba(255, 66, 66, 0.42)'
          : 'rgba(255, 196, 82, 0.34)';
      ctx.lineWidth = 28;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      this.strokeTelegraphLine(
        ax,
        ay,
        ex,
        ey,
        flash ? 'rgba(255, 229, 143, 0.92)' : 'rgba(255, 66, 66, 0.92)',
        2,
        [7, 5],
      );
      ctx.restore();
      this.drawTelegraphLabel('冲刺!', enemy.x, enemy.y - 60, '#FFE58F', 8);
      return;
    }

    if (enemy.bossPattern === 'slam') {
      const tx = Math.round(enemy.bossSlamTargetX);
      const ty = Math.round(enemy.bossSlamTargetY);
      const r = enemy.bossSlamRadius;
      const maxWindup = p2 ? 0.78 : 0.95;
      const progress = Math.max(0, Math.min(1, 1 - enemy.behaviorTimer / maxWindup));
      ctx.fillStyle = hc
        ? 'rgba(255, 241, 118, 0.28)'
        : flash
          ? 'rgba(255, 66, 66, 0.24)'
          : 'rgba(255, 139, 46, 0.16)';
      ctx.beginPath();
      ctx.ellipse(tx, ty, r, Math.round(r * 0.62), 0, 0, Math.PI * 2);
      ctx.fill();

      this.strokeTelegraphEllipse(
        tx,
        ty,
        r,
        Math.round(r * 0.62),
        flash ? '#FF4242' : '#FFE58F',
        2,
        [6, 4],
      );

      // 内部收缩/扩展锁定环 + 十字靶心
      ctx.setLineDash([]);
      ctx.strokeStyle = hc ? '#FFFFFF' : 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(
        tx,
        ty,
        Math.round(10 + progress * (r - 10)),
        Math.round((10 + progress * (r - 10)) * 0.62),
        0,
        0,
        Math.PI * 2,
      );
      ctx.stroke();
      ctx.fillStyle = '#FFE58F';
      ctx.fillRect(tx - 6, ty - 1, 12, 2);
      ctx.fillRect(tx - 1, ty - 5, 2, 10);
      ctx.restore();
      this.drawTelegraphLabel('重砸!', tx, ty - Math.round(r * 0.62) - 10, '#FF6B4A', 8);
      return;
    }

    if (enemy.bossPattern === 'spin_laser') {
      const beams = p2 ? 2 : 1;
      for (let b = 0; b < beams; b++) {
        const ang = enemy.bossLaserAngle + b * Math.PI;
        this.strokeTelegraphLine(
          Math.round(enemy.x),
          Math.round(enemy.y - 8),
          Math.round(enemy.x + Math.cos(ang) * BOSS_LASER_LENGTH),
          Math.round(enemy.y - 8 + Math.sin(ang) * BOSS_LASER_LENGTH),
          flash ? 'rgba(255, 66, 66, 0.88)' : 'rgba(255, 229, 143, 0.72)',
          3,
          [5, 4],
        );
      }
      ctx.restore();
      this.drawTelegraphLabel(p2 ? '双激光!' : '激光!', enemy.x, enemy.y - 60, '#FF8B2E', 8);
      return;
    }

    if (enemy.bossPattern === 'steam_surge') {
      const ang = enemy.telegraphAngle;
      const spread = p2 ? 0.56 : 0.44;
      const ox = Math.round(enemy.x);
      const oy = Math.round(enemy.y - 10);
      ctx.fillStyle = hc
        ? 'rgba(255, 241, 118, 0.25)'
        : flash
          ? p2
            ? 'rgba(255, 87, 59, 0.22)'
            : 'rgba(247, 212, 136, 0.22)'
          : 'rgba(255, 245, 224, 0.14)';
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.arc(ox, oy, ESPRESSO_STEAM_LENGTH, ang - spread, ang + spread);
      ctx.closePath();
      ctx.fill();
      const rays = p2 ? 5 : 3;
      for (let i = 0; i < rays; i++) {
        const t = i / (rays - 1) - 0.5;
        const rAng = ang + t * spread * 2;
        this.strokeTelegraphLine(
          ox,
          oy,
          Math.round(ox + Math.cos(rAng) * ESPRESSO_STEAM_LENGTH),
          Math.round(oy + Math.sin(rAng) * ESPRESSO_STEAM_LENGTH),
          flash ? (p2 ? '#FF573B' : '#FFF5D6') : '#E8A85C',
          2,
          [5, 4],
        );
      }
      ctx.restore();
      this.drawTelegraphLabel(p2 ? '双连蒸汽!' : '高压蒸汽!', enemy.x, enemy.y - 64, '#F7D488', 8);
      return;
    }

    if (enemy.bossPattern === 'crema_geyser') {
      const maxWindup = p2 ? 0.66 : 0.82;
      const progress = Math.max(0, Math.min(1, 1 - enemy.behaviorTimer / maxWindup));
      for (const t of enemy.bossStrikeTargets) {
        const tx = Math.round(t.x);
        const ty = Math.round(t.y);
        const r = t.radius;
        ctx.fillStyle = hc
          ? 'rgba(255, 241, 118, 0.28)'
          : flash
            ? p2
              ? 'rgba(255, 87, 59, 0.24)'
              : 'rgba(232, 168, 92, 0.24)'
            : 'rgba(122, 68, 36, 0.2)';
        ctx.beginPath();
        ctx.ellipse(tx, ty, r, Math.round(r * 0.62), 0, 0, Math.PI * 2);
        ctx.fill();
        this.strokeTelegraphEllipse(
          tx,
          ty,
          r,
          Math.round(r * 0.62),
          flash ? '#FFF5B8' : p2 ? '#FF573B' : '#E8A85C',
          2,
          [4, 3],
        );
        ctx.setLineDash([]);
        ctx.strokeStyle = '#FFF8EC';
        ctx.lineWidth = hc ? 2 : 1;
        ctx.beginPath();
        ctx.ellipse(
          tx,
          ty,
          Math.round(6 + progress * (r - 6)),
          Math.round((6 + progress * (r - 6)) * 0.62),
          0,
          0,
          Math.PI * 2,
        );
        ctx.stroke();
        ctx.fillStyle = '#F7D488';
        ctx.fillRect(tx - 4, ty - 1, 8, 2);
        ctx.fillRect(tx - 1, ty - 3, 2, 6);
      }
      ctx.restore();
      this.drawTelegraphLabel(p2 ? '沸泉五连!' : '浓缩沸泉!', enemy.x, enemy.y - 64, '#E8A85C', 8);
      return;
    }

    if (enemy.bossPattern === 'espresso_whirl') {
      const beams = p2 ? 3 : 2;
      const stepAng = (Math.PI * 2) / beams;
      for (let b = 0; b < beams; b++) {
        const ang = enemy.bossLaserAngle + b * stepAng;
        this.strokeTelegraphLine(
          Math.round(enemy.x),
          Math.round(enemy.y - 8),
          Math.round(enemy.x + Math.cos(ang) * ESPRESSO_BEAM_LENGTH),
          Math.round(enemy.y - 8 + Math.sin(ang) * ESPRESSO_BEAM_LENGTH),
          flash ? (p2 ? 'rgba(255, 87, 59, 0.9)' : 'rgba(247, 212, 136, 0.9)') : 'rgba(255, 248, 236, 0.72)',
          3,
          [5, 4],
        );
      }
      ctx.restore();
      this.drawTelegraphLabel(p2 ? '三臂旋压!' : '双臂旋压!', enemy.x, enemy.y - 64, '#F7D488', 8);
      return;
    }

    if (enemy.bossPattern === 'yuzu_bomb') {
      const maxWindup = p2 ? 0.64 : 0.8;
      const progress = Math.max(0, Math.min(1, 1 - enemy.behaviorTimer / maxWindup));
      for (const t of enemy.bossStrikeTargets) {
        const tx = Math.round(t.x);
        const ty = Math.round(t.y);
        const r = t.radius;
        ctx.fillStyle = hc
          ? 'rgba(255, 241, 118, 0.28)'
          : flash
            ? p2
              ? 'rgba(255, 98, 79, 0.24)'
              : 'rgba(245, 182, 54, 0.24)'
            : 'rgba(43, 142, 163, 0.18)';
        ctx.beginPath();
        ctx.ellipse(tx, ty, r, Math.round(r * 0.62), 0, 0, Math.PI * 2);
        ctx.fill();
        this.strokeTelegraphEllipse(
          tx,
          ty,
          r,
          Math.round(r * 0.62),
          flash ? '#FFF4A8' : p2 ? '#FF624F' : '#F5B636',
          2,
          [4, 3],
        );
        ctx.setLineDash([]);
        ctx.strokeStyle = '#E0FCFF';
        ctx.lineWidth = hc ? 2 : 1;
        ctx.beginPath();
        ctx.ellipse(
          tx,
          ty,
          Math.round(6 + progress * (r - 6)),
          Math.round((6 + progress * (r - 6)) * 0.62),
          0,
          0,
          Math.PI * 2,
        );
        ctx.stroke();
        // 中心迷你金柚十字靶点
        ctx.fillStyle = '#F5B636';
        ctx.fillRect(tx - 3, ty - 2, 6, 4);
        ctx.fillStyle = '#FFF4A8';
        ctx.fillRect(tx - 2, ty - 1, 2, 2);
        ctx.fillStyle = '#66B055';
        ctx.fillRect(tx, ty - 4, 2, 2);
      }
      ctx.restore();
      this.drawTelegraphLabel(p2 ? '柚弹五连!' : '柚子爆弹!', enemy.x, enemy.y - 64, '#FFF4A8', 8);
      return;
    }

    if (enemy.bossPattern === 'bamboo_cannon') {
      const ang = enemy.telegraphAngle;
      const spread = p2 ? 0.56 : 0.42;
      const ox = Math.round(enemy.x);
      const oy = Math.round(enemy.y - 10);
      ctx.fillStyle = hc
        ? 'rgba(130, 240, 255, 0.28)'
        : flash
          ? p2
            ? 'rgba(255, 98, 79, 0.2)'
            : 'rgba(98, 212, 230, 0.24)'
          : 'rgba(224, 252, 255, 0.14)';
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.arc(ox, oy, ONSEN_CANNON_LENGTH, ang - spread, ang + spread);
      ctx.closePath();
      ctx.fill();
      const rays = p2 ? 5 : 3;
      for (let i = 0; i < rays; i++) {
        const t = i / (rays - 1) - 0.5;
        const rAng = ang + t * spread * 2;
        this.strokeTelegraphLine(
          ox,
          oy,
          Math.round(ox + Math.cos(rAng) * ONSEN_CANNON_LENGTH),
          Math.round(oy + Math.sin(rAng) * ONSEN_CANNON_LENGTH),
          flash ? '#E0FCFF' : '#62D4E6',
          2,
          [5, 4],
        );
      }
      ctx.restore();
      this.drawTelegraphLabel(p2 ? '双连水炮!' : '竹筒水炮!', enemy.x, enemy.y - 64, '#9CEBFF', 8);
      return;
    }

    if (enemy.bossPattern === 'onsen_mist') {
      const ox = Math.round(enemy.x);
      const oy = Math.round(enemy.y - 6);
      const len = p2 ? 128 : 96;
      const tx = Math.round(ox + Math.cos(enemy.telegraphAngle) * len);
      const ty = Math.round(oy + Math.sin(enemy.telegraphAngle) * len);
      this.strokeTelegraphLine(ox, oy, tx, ty, flash ? '#E0FCFF' : '#62D4E6', 3, [4, 4]);
      this.strokeTelegraphEllipse(ox, oy, 28, 12, flash ? '#FFFFFF' : '#62D4E6', 2, [4, 3]);
      ctx.restore();
      this.drawTelegraphLabel(p2 ? '雾隐突袭!' : '温泉雾隐!', enemy.x, enemy.y - 64, '#8CF2FF', 8);
      return;
    }
    ctx.restore();
  }

  /** 绘制机械狗王 K-9 扑咬冲刺中绷紧的精钢锁链与抓钩锚点 */
  private drawMechaHoundChain(enemy: Enemy, time: number): void {
    const ctx = this.ctx;
    const x1 = enemy.bossChainEndX;
    const y1 = enemy.bossChainEndY - 4;
    const x2 = enemy.x;
    const y2 = enemy.y - 6;
    const dist = Math.hypot(x2 - x1, y2 - y1);
    const links = Math.max(4, Math.floor(dist / 9));
    const pulse = Math.floor(time * 24) % 2 === 0;

    ctx.save();
    for (let i = 0; i <= links; i++) {
      const t = i / links;
      const lx = Math.round(x1 + (x2 - x1) * t);
      const ly = Math.round(y1 + (y2 - y1) * t);
      ctx.fillStyle = '#1A0D10';
      ctx.fillRect(lx - 3, ly - 3, 6, 6);
      ctx.fillStyle = i % 2 === 0 ? (pulse ? '#E4EBF2' : '#9EA8B5') : '#E6A43E';
      ctx.fillRect(lx - 2, ly - 2, 4, 4);
      if (i % 2 === 0) {
        ctx.fillStyle = '#1A0D10';
        ctx.fillRect(lx - 1, ly - 1, 2, 2);
      }
    }
    // 锚点金属抓钩
    const ax = Math.round(x1);
    const ay = Math.round(y1);
    ctx.fillStyle = '#FFF0A6';
    ctx.fillRect(ax - 3, ay - 3, 6, 6);
    ctx.fillStyle = '#D62832';
    ctx.fillRect(ax - 1, ay - 1, 2, 2);
    ctx.restore();
  }

  /** 绘制雷霆吸尘器魔像持续旋风吸尘场（向内收拢涡流环与像素吸力粒子） */
  private drawGolemSuctionField(enemy: Enemy, time: number): void {
    const ctx = this.ctx;
    const p2 = enemy.bossPhase === 2;
    const cx = Math.round(enemy.x);
    const cy = Math.round(enemy.y + 2);
    ctx.save();
    ctx.fillStyle = p2 ? 'rgba(155, 92, 246, 0.14)' : 'rgba(82, 209, 236, 0.11)';
    ctx.beginPath();
    ctx.ellipse(cx, cy, GOLEM_SUCTION_RADIUS, Math.round(GOLEM_SUCTION_RADIUS * 0.56), 0, 0, Math.PI * 2);
    ctx.fill();
    for (let ring = 0; ring < 3; ring++) {
      const phase = ((time * 1.4 + ring / 3) % 1);
      const radius = Math.max(16, Math.round(GOLEM_SUCTION_RADIUS * (1 - phase)));
      ctx.strokeStyle = ring % 2 === 0 ? 'rgba(140, 242, 255, 0.65)' : 'rgba(196, 160, 255, 0.58)';
      ctx.lineWidth = ring === 0 ? 2 : 1;
      ctx.beginPath();
      ctx.ellipse(cx, cy, radius, Math.round(radius * 0.56), 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    // 8 颗向中心螺旋吸入的像素尘粒
    for (let i = 0; i < 8; i++) {
      const t = (time * 1.8 + i * 0.125) % 1;
      const rr = (1 - t) * (GOLEM_SUCTION_RADIUS - 8) + 12;
      const ang = i * (Math.PI / 4) + time * 3.4 + t * 2.2;
      const px = Math.round(cx + Math.cos(ang) * rr);
      const py = Math.round(cy + Math.sin(ang) * rr * 0.56);
      ctx.fillStyle = i % 2 === 0 ? '#FFFFFF' : '#8CF2FF';
      ctx.fillRect(px - 1, py - 1, 3, 2);
    }
    ctx.restore();
  }

  /** 绘制巨型暴走扫地机 Boss 激光束或蒸汽泰坦 E-X 意式旋压蒸汽光束 */
  private drawBossLaserBeams(enemy: Enemy, time: number): void {
    const ctx = this.ctx;
    const isEspresso = enemy.kind === 'boss_espresso_titan';
    const beams = isEspresso ? (enemy.bossPhase === 2 ? 3 : 2) : enemy.bossPhase === 2 ? 2 : 1;
    const beamLen = isEspresso ? ESPRESSO_BEAM_LENGTH : BOSS_LASER_LENGTH;
    const stepAng = (Math.PI * 2) / beams;
    const pulse = Math.floor(time * 28) % 2 === 0;
    const ax = Math.round(enemy.x);
    const ay = Math.round(enemy.y - 8);

    ctx.save();
    for (let b = 0; b < beams; b++) {
      const ang = enemy.bossLaserAngle + (beams === 1 ? 0 : b * stepAng);
      const bx = Math.round(ax + Math.cos(ang) * beamLen);
      const by = Math.round(ay + Math.sin(ang) * beamLen);

      // 外层猩红/琥珀蒸汽晕光
      ctx.strokeStyle = isEspresso
        ? pulse
          ? 'rgba(232, 168, 92, 0.72)'
          : enemy.bossPhase === 2
            ? 'rgba(255, 87, 59, 0.76)'
            : 'rgba(255, 240, 210, 0.68)'
        : pulse
          ? 'rgba(255, 50, 50, 0.72)'
          : 'rgba(255, 110, 42, 0.72)';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();

      // 中层能量柱
      ctx.strokeStyle = isEspresso
        ? enemy.bossPhase === 2
          ? pulse
            ? '#FF7648'
            : '#F7D488'
          : pulse
            ? '#F7D488'
            : '#E8A85C'
        : pulse
          ? '#FF8B2E'
          : '#FF4242';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();

      // 内核炽白高光
      ctx.strokeStyle = isEspresso ? '#FFFDF7' : '#FFFDF5';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();

      // 光束末端火花/蒸汽核
      ctx.fillStyle = isEspresso ? '#F7D488' : '#FFE58F';
      ctx.fillRect(bx - 4, by - 4, 8, 8);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(bx - 2, by - 2, 4, 4);
    }
    // 中心炮塔发射核闪光
    ctx.fillStyle = isEspresso ? (enemy.bossPhase === 2 ? '#FF573B' : '#E8A85C') : '#FF4242';
    ctx.fillRect(ax - 5, ay - 5, 10, 10);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(ax - 2, ay - 2, 4, 4);
    ctx.restore();
  }

  /** 绘制敌人精灵、精英冠徽光环、Boss 光环与血条 */
  private drawEnemy(enemy: Enemy, time: number): void {
    const ctx = this.ctx;
    if (enemy.isBoss) {
      const p2 = enemy.bossPhase === 2;
      const isGolem = enemy.kind === 'boss_vacuum_golem';
      const isHound = enemy.kind === 'boss_mecha_hound';
      const isHawk = enemy.kind === 'boss_nighthawk_drone';
      const isEspresso = enemy.kind === 'boss_espresso_titan';
      const isOnsen = enemy.kind === 'boss_onsen_tanuki';
      const isMistStealth = isOnsen && enemy.bossPattern === 'onsen_mist' && enemy.behavior === 'dash';
      const flashAura = this.accessibility.reduceFlash
        ? true
        : Math.floor(time * (p2 ? 12 : 6)) % 2 === 0;
      // Boss 脚下大尺寸双层警示呼吸光环
      ctx.save();
      ctx.strokeStyle = isGolem
        ? p2
          ? flashAura
            ? 'rgba(255, 245, 184, 0.88)'
            : 'rgba(155, 92, 246, 0.86)'
          : flashAura
            ? 'rgba(108, 229, 255, 0.72)'
            : 'rgba(155, 92, 246, 0.65)'
        : isHound
          ? p2
            ? flashAura
              ? 'rgba(255, 240, 166, 0.9)'
              : 'rgba(214, 40, 50, 0.88)'
            : flashAura
              ? 'rgba(255, 122, 46, 0.78)'
              : 'rgba(200, 90, 86, 0.68)'
          : isHawk
            ? p2
              ? flashAura
                ? 'rgba(255, 92, 168, 0.9)'
                : 'rgba(108, 238, 255, 0.88)'
              : flashAura
                ? 'rgba(108, 238, 255, 0.78)'
                : 'rgba(232, 178, 62, 0.68)'
            : isEspresso
              ? p2
                ? flashAura
                  ? 'rgba(255, 87, 59, 0.9)'
                  : 'rgba(247, 212, 136, 0.88)'
                : flashAura
                  ? 'rgba(232, 168, 92, 0.78)'
                  : 'rgba(255, 245, 224, 0.66)'
              : isOnsen
                ? p2
                  ? flashAura
                    ? 'rgba(255, 98, 79, 0.9)'
                    : 'rgba(138, 232, 247, 0.9)'
                  : flashAura
                    ? 'rgba(98, 212, 230, 0.82)'
                    : 'rgba(245, 182, 54, 0.7)'
                : p2
                ? flashAura
                  ? 'rgba(255, 66, 66, 0.85)'
                  : 'rgba(255, 229, 143, 0.8)'
                : flashAura
                  ? 'rgba(255, 139, 46, 0.65)'
                  : 'rgba(40, 203, 224, 0.62)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(Math.round(enemy.x), Math.round(enemy.y + 4), 28, 12, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      this.drawShadow(enemy.x, enemy.y + 4, isHawk ? 20 : 24, isHawk ? 7 : 9);
      const isActiveSkill =
        enemy.behavior === 'windup' ||
        enemy.bossPattern === 'spin_laser' ||
        enemy.bossPattern === 'suction' ||
        enemy.bossPattern === 'arc_burst' ||
        enemy.bossPattern === 'bark_wave' ||
        enemy.bossPattern === 'chain_lunge' ||
        enemy.bossPattern === 'feather_fan' ||
        enemy.bossPattern === 'star_dive' ||
        enemy.bossPattern === 'steam_surge' ||
        enemy.bossPattern === 'crema_geyser' ||
        enemy.bossPattern === 'espresso_whirl' ||
        enemy.bossPattern === 'yuzu_bomb' ||
        enemy.bossPattern === 'bamboo_cannon' ||
        enemy.bossPattern === 'onsen_mist';
      const frameBase = p2 ? 4 : isActiveSkill ? 2 : 0;
      const animRate = p2 ? 11 : enemy.behavior === 'dash' ? 14 : 5.5;
      const frame = frameBase + (Math.floor(enemy.animTime * animRate) % 2);
      const sx = frame * 64;
      const dx = Math.round(enemy.x - 32);
      // 星辉夜鹰为悬停飞行单位，视觉高度轻柔上浮
      const hoverLift = isHawk ? Math.round(Math.sin(time * 5.2) * 2.5) - 6 : 0;
      const dy = Math.round(enemy.y - 52 + hoverLift);
      const bossSheet = isGolem
        ? this.assets.bossGolemSheet
        : isHound
          ? this.assets.bossHoundSheet
          : isHawk
            ? this.assets.bossNighthawkSheet
            : isEspresso
              ? this.assets.bossEspressoSheet
              : isOnsen
                ? this.assets.bossOnsenSheet
                : this.assets.bossRobovacSheet;

      if (isMistStealth) {
        ctx.save();
        ctx.globalAlpha = 0.56;
      }
      if (enemy.flashTimer > 0) {
        this.drawFlashedFrame(bossSheet, sx, 0, 64, 64, dx, dy, false);
      } else {
        ctx.drawImage(bossSheet, sx, 0, 64, 64, dx, dy, 64, 64);
      }
      if (isMistStealth) {
        ctx.restore();
      }
      this.drawEnemyElementalOverlay(enemy, time);
      return;
    }

    let sheet = this.assets.mouseSheet;
    let size = 24;
    let frame = Math.floor(enemy.animTime * 10) % 4;
    let flipX = enemy.facing === -1;

    if (enemy.kind === 'yarn') {
      sheet = this.assets.yarnSheet;
      size = 28;
      frame = Math.floor(enemy.animTime * 8) % 4;
      // 毛线怪默认朝左，向右时翻转
      flipX = enemy.facing === 1;
    } else if (enemy.kind === 'robovac') {
      sheet = this.assets.robovacSheet;
      size = 36;
      frame = Math.floor(enemy.animTime * (enemy.behavior === 'dash' ? 16 : 6)) % 4;
      flipX = false;
    } else if (enemy.kind === 'elite_mouse') {
      sheet = this.assets.eliteMouseSheet;
      size = 28;
      frame = Math.floor(enemy.animTime * (enemy.behavior === 'dash' ? 18 : 11)) % 4;
      flipX = enemy.facing === -1;
    } else if (enemy.kind === 'elite_yarn') {
      sheet = this.assets.eliteYarnSheet;
      size = 32;
      frame = Math.floor(enemy.animTime * (enemy.behavior === 'windup' ? 14 : 9)) % 4;
      flipX = enemy.facing === 1;
    }

    // 精英专属脚下脉冲光环
    if (enemy.isElite) {
      const elitePulse = this.accessibility.reduceFlash ? true : Math.floor(time * 8) % 2 === 0;
      const auraColor =
        enemy.kind === 'elite_yarn'
          ? elitePulse
            ? 'rgba(108, 229, 255, 0.72)'
            : 'rgba(155, 118, 255, 0.65)'
          : elitePulse
            ? 'rgba(255, 224, 102, 0.75)'
            : 'rgba(255, 122, 82, 0.65)';
      ctx.save();
      ctx.strokeStyle = auraColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(
        Math.round(enemy.x),
        Math.round(enemy.y + 3),
        Math.round(enemy.radius * 1.35),
        Math.round(enemy.radius * 0.6),
        0,
        0,
        Math.PI * 2,
      );
      ctx.stroke();
      ctx.restore();
    }

    this.drawShadow(enemy.x, enemy.y + 3, Math.round(enemy.radius * 1.1), Math.round(enemy.radius * 0.45));
    const sx = frame * size;
    const dx = Math.round(enemy.x - size / 2);
    const dy = Math.round(enemy.y - size + 7);

    if (enemy.flashTimer > 0) {
      this.drawFlashedFrame(sheet, sx, 0, size, size, dx, dy, flipX);
    } else if (flipX) {
      ctx.save();
      ctx.translate(dx + size, dy);
      ctx.scale(-1, 1);
      ctx.drawImage(sheet, sx, 0, size, size, 0, 0, size, size);
      ctx.restore();
    } else {
      ctx.drawImage(sheet, sx, 0, size, size, dx, dy, size, size);
    }

    this.drawEnemyElementalOverlay(enemy, time);

    // 精英常显鎏金血条 + 头顶浮动像素皇冠徽章
    if (enemy.isElite) {
      const bw = 26;
      const bx = Math.round(enemy.x - bw / 2);
      const by = dy - 4;
      ctx.fillStyle = '#2B1A10';
      ctx.fillRect(bx - 1, by - 1, bw + 2, 5);
      ctx.strokeStyle = '#F2B830';
      ctx.strokeRect(bx - 0.5, by - 0.5, bw + 1, 4);
      const pct = Math.max(0, enemy.hp / enemy.maxHp);
      ctx.fillStyle = enemy.kind === 'elite_yarn' ? '#6CE5FF' : '#FF6B4A';
      ctx.fillRect(bx, by, Math.round(bw * pct), 3);

      const bob = Math.round(Math.sin(time * (enemy.behavior === 'windup' ? 16 : 5.5) + enemy.id) * 1.5);
      ctx.drawImage(
        this.assets.eliteCrown,
        0,
        0,
        16,
        16,
        Math.round(enemy.x - 8),
        Math.round(by - 16 + bob),
        16,
        16,
      );
    } else if (enemy.hp < enemy.maxHp) {
      // 普通敌人受伤后显示简约像素微血条
      const bw = enemy.kind === 'robovac' ? 24 : 16;
      const bx = Math.round(enemy.x - bw / 2);
      const by = dy - 3;
      ctx.fillStyle = '#1E1818';
      ctx.fillRect(bx - 1, by - 1, bw + 2, 4);
      const pct = Math.max(0, enemy.hp / enemy.maxHp);
      ctx.fillStyle = enemy.kind === 'robovac' ? '#58D6F0' : '#E86258';
      ctx.fillRect(bx, by, Math.round(bw * pct), 2);
    }
  }

  /** 绘制敌人身上的「银霜寒爪」冰霜微粒与「琥珀火尾」跳跃焰星 */
  private drawEnemyElementalOverlay(enemy: Enemy, time: number): void {
    const ctx = this.ctx;
    const cx = Math.round(enemy.x);
    const cy = Math.round(enemy.y);
    const span = Math.max(8, Math.round(enemy.radius * 0.95));

    if (enemy.frostTimer > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(123, 228, 255, 0.85)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 3, span + 2, Math.max(4, Math.round(span * 0.45)), 0, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 3; i++) {
        const a = time * 3.4 + (i * Math.PI * 2) / 3 + enemy.id * 0.5;
        const fx = Math.round(cx + Math.cos(a) * span);
        const fy = Math.round(cy - (enemy.isBoss ? 18 : 9) + Math.sin(a * 1.3) * 5);
        ctx.fillStyle = '#162C42';
        ctx.fillRect(fx - 2, fy - 1, 5, 3);
        ctx.fillStyle = i === 0 ? '#FFFFFF' : '#9EEFFF';
        ctx.fillRect(fx - 1, fy, 3, 1);
        ctx.fillRect(fx, fy - 1, 1, 3);
      }
      ctx.restore();
    }

    if (enemy.burnTimer > 0) {
      ctx.save();
      for (let i = 0; i < 3; i++) {
        const phase = (time * 3.2 + i * 0.37 + enemy.id * 0.21) % 1;
        const ex = Math.round(cx + Math.sin(time * 8 + i * 2.1 + enemy.id) * (span * 0.72));
        const ey = Math.round(cy - 4 - phase * (enemy.isBoss ? 34 : 18));
        ctx.fillStyle = phase < 0.45 ? '#FFE875' : '#FF7A2E';
        ctx.fillRect(ex - 1, ey - 1, 2, 2);
        if (phase < 0.25) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(ex, ey, 1, 1);
        }
      }
      ctx.restore();
    }

    // 银霜彗星破甲阵「破甲易伤」冰蓝裂盾像素徽标
    if ((enemy.armorBreakTimer ?? 0) > 0) {
      const bx = cx + span + 3;
      const by = cy - (enemy.isBoss ? 24 : 11);
      ctx.save();
      ctx.fillStyle = '#152A42';
      ctx.fillRect(bx - 3, by - 3, 7, 6);
      ctx.fillRect(bx - 2, by + 3, 5, 1);
      ctx.fillRect(bx - 1, by + 4, 3, 1);
      ctx.fillStyle = '#7CE4FF';
      ctx.fillRect(bx - 2, by - 2, 5, 4);
      ctx.fillRect(bx - 1, by + 2, 3, 1);
      // 盾面裂纹像素点
      ctx.fillStyle = '#152A42';
      ctx.fillRect(bx, by - 2, 1, 2);
      ctx.fillRect(bx - 1, by, 1, 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(bx - 2, by - 2, 1, 1);
      ctx.restore();
    }
  }

  /** 绘制训练道场木桩精灵（稻草猫耳桩/发条演武桩 + 受击摇晃与累计伤害小标签） */
  private drawTrainingDummy(dummy: TrainingDummy, time: number): void {
    const ctx = this.ctx;
    const isSparring = dummy.kind === 'sparring';
    const isCharging = isSparring && dummy.windupTimer > 0;
    const isHit = dummy.wobbleTimer > 0.14;
    const frame = isSparring ? (isCharging ? 3 : 2) : isHit ? 1 : 0;
    const sx = frame * 48;

    let wobbleX = 0;
    if (dummy.wobbleTimer > 0) {
      const amp = Math.min(3, Math.ceil((dummy.wobbleTimer / 0.36) * 3));
      wobbleX = Math.round(Math.sin(time * 46) * amp) * dummy.wobbleDir;
    }

    this.drawShadow(dummy.x, dummy.y + 4, 15, 6);
    const dx = Math.round(dummy.x - 24) + wobbleX;
    const dy = Math.round(dummy.y - 34);

    if (dummy.flashTimer > 0) {
      this.drawFlashedFrame(this.assets.trainingDummySheet, sx, 0, 48, 40, dx, dy, false);
    } else {
      ctx.drawImage(this.assets.trainingDummySheet, sx, 0, 48, 40, dx, dy, 48, 40);
    }

    // 底部简洁名牌（区分静止稻草桩与演武发射桩，提高暖红地毯上对比度）
    drawOutlinedText(
      ctx,
      isSparring ? (isCharging ? '闪避演武!' : '演武桩') : '稻草桩',
      dummy.x,
      dummy.y + 9,
      isCharging ? '#FFF176' : isSparring ? '#9CEBFF' : '#FFF6D6',
      6,
      'center',
    );
  }

  /** 绘制演武木桩发射慢速预警软球的轨迹提示线 */
  private drawSparringDummyTelegraph(dummy: TrainingDummy, time: number): void {
    const ctx = this.ctx;
    const flash = this.accessibility.reduceFlash ? true : Math.floor(time * 20) % 2 === 0;
    const x1 = Math.round(dummy.x);
    const y1 = Math.round(dummy.y - 10);
    const x2 = Math.round(dummy.x + Math.cos(dummy.orbAngle) * 124);
    const y2 = Math.round(dummy.y - 10 + Math.sin(dummy.orbAngle) * 124);
    ctx.save();
    this.strokeTelegraphLine(
      x1,
      y1,
      x2,
      y2,
      flash ? 'rgba(108, 229, 255, 0.88)' : 'rgba(255, 232, 117, 0.72)',
      2,
      [4, 4],
    );
    ctx.restore();
    this.drawTelegraphLabel('DODGE!', dummy.x, dummy.y - 46, '#8CF2FF', 7);
  }

  /** 绘制招式训练道场顶部 5 项招式检核徽章条（位于战斗地板上方，零遮挡） */
  private drawTrainingDrillStrip(state: GameState): void {
    const ctx = this.ctx;
    const kb = this.accessibility.keyBindings;
    const keyHint: Record<string, string> = {
      combo3: formatKeyCode(kb.attack),
      charge2: formatKeyCode(kb.charge),
      perfect_dodge: formatKeyCode(kb.dodge),
      swap_assist: formatKeyCode(kb.swap),
      duo_ult: formatKeyCode(kb.duoUlt),
    };
    const pillW = 68;
    const gap = 3;
    let x = 8;
    const y = 47;

    for (const drillId of TRAINING_DRILL_ORDER) {
      const def = TRAINING_DRILL_DEFS[drillId];
      const done = state.training.completedDrills.includes(drillId);
      ctx.fillStyle = done ? 'rgba(22, 50, 34, 0.92)' : 'rgba(22, 16, 15, 0.84)';
      ctx.fillRect(x, y, pillW, 13);
      ctx.strokeStyle = done ? '#7CE8A6' : '#6A533E';
      ctx.strokeRect(x + 0.5, y + 0.5, pillW - 1, 12);
      const label = done ? `✓ ${def.shortLabel}` : `[${keyHint[drillId] ?? ''}] ${def.shortLabel}`;
      drawOutlinedText(ctx, label, x + pillW / 2, y + 3, done ? '#B6FFCE' : '#E2D6C5', 6, 'center');
      x += pillW + gap;
    }
  }

  /** 绘制像素伤害/提示跳字 */
  private drawReticle(mx: number, my: number, catId: CatId): void {
    const ctx = this.ctx;
    const x = Math.round(mx);
    const y = Math.round(my);
    const col = catId === 'haru' ? '#DCE2EA' : '#FFE082';
    ctx.fillStyle = '#1B1614';
    ctx.fillRect(x - 5, y - 1, 3, 3);
    ctx.fillRect(x + 3, y - 1, 3, 3);
    ctx.fillRect(x - 1, y - 5, 3, 3);
    ctx.fillRect(x - 1, y + 3, 3, 3);
    ctx.fillStyle = col;
    ctx.fillRect(x - 4, y, 2, 1);
    ctx.fillRect(x + 3, y, 2, 1);
    ctx.fillRect(x, y - 4, 1, 2);
    ctx.fillRect(x, y + 3, 1, 2);
    ctx.fillRect(x, y, 1, 1);
  }

  /** 绘制双人同屏合作模式专属对称双血条 HUD */
  private drawCoopHud(state: GameState): void {
    const ctx = this.ctx;
    const p1 = state.player;
    const p2 = state.p2!;
    const haruVital = p1.roster.haru;
    const chuyiVital = p1.roster.chuyi;
    const reduceFlash = this.accessibility.reduceFlash;
    const isTraining = state.training.active;
    const activeBosses = state.enemies.filter((e) => e.isBoss && e.hp > 0);
    const activeBoss = activeBosses[0] ?? null;

    // 绘制单个对称角色卡片（左侧 P1 Haru / 右侧 P2 Chuyi）
    const drawCatCard = (
      x: number,
      catId: CatId,
      vital: GameState['player']['roster']['haru'],
      shields: number,
      ultKeyLabel: string,
      alignRight: boolean,
    ) => {
      const cfg = CAT_CONFIGS[catId];
      const borderCol = vital.fainted ? '#5A4A5F' : catId === 'haru' ? '#8FD4FF' : '#FFE082';
      ctx.fillStyle = 'rgba(22, 16, 15, 0.94)';
      ctx.fillRect(x, 6, 132, 38);
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, 6.5, 131, 37);

      const portX = alignRight ? x + 101 : x + 3;
      const basePort = catId === 'haru' ? this.assets.haruPortrait : this.assets.chuyiPortrait;
      const port = this.skinCache.getComposedPortraitCanvas(
        catId,
        catId === 'haru' ? this.activeHaruSkin : this.activeChuyiSkin,
        basePort,
        this.assets.accessoriesPortraitSheet,
        catId === 'haru' ? this.activeHaruAccessories : this.activeChuyiAccessories,
      );
      ctx.save();
      if (vital.fainted) ctx.globalAlpha = 0.42;
      ctx.drawImage(port, 0, 0, 64, 64, portX, 11, 28, 28);
      ctx.restore();
      drawPixelPlayerBadge(ctx, portX + 14, 3, catId === 'haru' ? 1 : 2, '#FFFFFF', '#111520', borderCol);

      const barX = alignRight ? x + 6 : x + 34;
      const barW = 92;
      const titleText = catId === 'haru' ? 'P1 Haru' : 'P2 Chuyi';
      drawOutlinedText(
        ctx,
        vital.fainted ? `${titleText} KO` : titleText,
        alignRight ? barX + barW : barX,
        8,
        vital.fainted ? '#E0B8FF' : cfg.accentLight,
        7,
        alignRight ? 'right' : 'left',
      );
      if (shields > 0 && !vital.fainted) {
        drawOutlinedText(
          ctx,
          `盾×${shields}`,
          alignRight ? barX : barX + barW,
          8,
          '#8CF2FF',
          6,
          alignRight ? 'left' : 'right',
        );
      }

      // HP 条
      const hpPct = vital.fainted ? 0 : Math.max(0, vital.hp / vital.maxHp);
      ctx.fillStyle = '#141010';
      ctx.fillRect(barX, 20, barW, 8);
      ctx.fillStyle = hpPct > 0.35 ? (catId === 'haru' ? '#E05A5A' : '#E68A3E') : '#FF3838';
      ctx.fillRect(barX + 1, 21, Math.round((barW - 2) * hpPct), 6);
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.fillRect(barX + 1, 21, Math.round((barW - 2) * hpPct), 2);
      drawOutlinedText(
        ctx,
        vital.fainted ? '靠近拉起/唤醒' : `${Math.ceil(vital.hp)}/${vital.maxHp}`,
        barX + barW / 2,
        19,
        '#FFFFFF',
        6,
        'center',
      );

      // SP 条
      const enPct = Math.max(0, vital.energy / vital.maxEnergy);
      const ultReady = !vital.fainted && enPct >= 1;
      ctx.fillStyle = '#141010';
      ctx.fillRect(barX, 31, barW, 7);
      ctx.fillStyle = ultReady
        ? reduceFlash || Math.floor(state.time * 10) % 2 === 0
          ? '#FFF176'
          : '#F5B041'
        : catId === 'haru'
          ? '#8EA6C2'
          : '#E6A84C';
      ctx.fillRect(barX + 1, 32, Math.round((barW - 2) * enPct), 5);
      drawOutlinedText(
        ctx,
        ultReady ? `[${ultKeyLabel}] 大招就绪!` : 'SP',
        barX + barW / 2,
        30,
        ultReady ? '#1B1614' : '#F4ECE0',
        6,
        'center',
        ultReady ? '#FFE97D' : '#141010',
      );
    };

    drawCatCard(6, 'haru', haruVital, p1.shieldCharges, 'Q', false);
    drawCatCard(342, 'chuyi', chuyiVital, p2.shieldCharges, ';', true);

    // 顶部中央偏左：波次/模式 + 分数（或道场 DPS）
    const remain = state.enemies.length + state.pendingSpawns.length;
    const themeShort = ARENA_THEMES[state.arenaTheme].shortName;
    const isCustom = state.customRoom.active;
    const isMicro = state.micro.active;
    const microUrgent = isMicro && state.micro.timeRemainingSec <= 15;
    const waveLabel = isTraining
      ? `2P道场 · ${themeShort}`
      : isMicro
        ? state.micro.kind === 'boss_echo'
          ? '2P · 残影速通'
          : `2P · 悬赏${state.wave}/2`
        : isCustom
          ? state.customRoom.totalBossStages > 0
            ? `2P自定 ${state.customRoom.bossStageIndex + 1}/${state.customRoom.totalBossStages}`
            : `2P自定 · W${state.wave}`
          : getModeWaveLabel(state.mode, state.wave, themeShort);
    ctx.fillStyle = 'rgba(22, 16, 15, 0.94)';
    ctx.fillRect(142, 6, 96, 32);
    ctx.strokeStyle = isTraining
      ? '#7CE8A6'
      : isMicro
        ? microUrgent && (reduceFlash || Math.floor(state.time * 8) % 2 === 0)
          ? '#FF6B5C'
          : state.micro.kind === 'boss_echo'
            ? '#7CEEFF'
            : '#FF9A66'
        : isCustom
          ? '#D99EFF'
          : ARENA_THEMES[state.arenaTheme].accentColor;
    ctx.strokeRect(142.5, 6.5, 95, 31);
    drawOutlinedText(
      ctx,
      waveLabel,
      190,
      9,
      isTraining ? '#B6FFCE' : isMicro ? (microUrgent ? '#FFD0C8' : '#FFE8A8') : isCustom ? '#F0D4FF' : '#FFE59B',
      7,
      'center',
    );
    const infoLine = isTraining
      ? `DPS ${state.training.currentDps} · 峰${state.training.peakHit}`
      : isMicro
        ? `余${formatMicroCountdown(state.micro.timeRemainingSec)} · 剩${remain}`
        : `${state.score.toString().padStart(6, '0')} · 剩${remain}`;
    drawOutlinedText(ctx, infoLine, 190, 22, microUrgent ? '#FF9A8A' : '#DCE2EA', 6, 'center');
    // 双人无尽守护：无 Boss 时于波次框正下方展示天气与六主题全巡礼 6 点条
    if (!state.enemies.some((e) => e.isBoss && e.hp > 0)) {
      this.drawEndlessWeatherStrip(state, 142, 39, 96, 11);
    }

    // 顶部中央偏右：双人合体共鸣槽（双按判定 + 3 颗默契点）
    const synPct = Math.max(0, Math.min(1, p1.synergy / p1.maxSynergy));
    const synReady = synPct >= 1;
    const anyDown = haruVital.fainted || chuyiVital.fainted;
    const waitP2 = state.coop.p1PressTimer > 0;
    const waitP1 = state.coop.p2PressTimer > 0;
    const synBlink = reduceFlash ? true : Math.floor(state.time * 10) % 2 === 0;
    ctx.fillStyle = 'rgba(22, 16, 15, 0.94)';
    ctx.fillRect(242, 6, 96, 38);
    ctx.strokeStyle = waitP1 || waitP2 ? '#8CF2FF' : synReady ? (synBlink ? '#FFE97D' : '#9CEBFF') : '#8A7058';
    ctx.strokeRect(242.5, 6.5, 95, 37);
    ctx.drawImage(this.assets.duoEmblem, 0, 0, 24, 24, 245, 9, 16, 16);
    const synText = waitP2
      ? '等P2按[/]!'
      : waitP1
        ? '等P1按[F]!'
        : synReady
          ? anyDown
            ? '单按唤醒!'
            : 'F+/ 双按!'
          : `合体 ${Math.floor(p1.synergy)}%`;
    drawOutlinedText(
      ctx,
      synText,
      299,
      8,
      waitP1 || waitP2 ? '#9CEBFF' : synReady ? '#FFE97D' : '#F4ECE0',
      6,
      'center',
    );
    ctx.fillStyle = '#141010';
    ctx.fillRect(264, 20, 68, 6);
    const fw = Math.round(66 * synPct);
    if (fw > 0) {
      ctx.fillStyle = waitP1 || waitP2 ? '#8CF2FF' : synReady && synBlink ? '#FFF5B8' : '#F5D376';
      ctx.fillRect(265, 21, fw, 4);
    }
    // 下方默契连携进度 3 点与连击缩写
    drawOutlinedText(ctx, '默契', 252, 30, '#D4C9B8', 6, 'left');
    for (let i = 0; i < 3; i++) {
      const px = 278 + i * 10;
      const py = 33;
      ctx.fillStyle = '#120E14';
      ctx.fillRect(px - 1, py - 1, 7, 5);
      ctx.fillStyle =
        i < state.companion.syncStacks
          ? i === 0
            ? '#9CE2FF'
            : i === 1
              ? '#FFE07A'
              : '#FFF8B8'
          : '#3B343E';
      ctx.fillRect(px, py, 5, 3);
    }
    if (state.combo >= 2) {
      const pulse = reduceFlash || Math.sin(state.time * 16) > 0 ? '#FFE066' : '#FAF5EC';
      drawOutlinedText(ctx, `${state.combo}H`, 333, 30, pulse, 6, 'right');
    }

    // 强化词条徽章栏与羁绊条
    const activeUpgrades = getActiveUpgrades(state.upgrades);
    if (activeUpgrades.length > 0) {
      const step = activeUpgrades.length > 9 ? 19 : 20;
      let bx = activeBoss ? 14 : 8;
      const by = activeBoss ? 231 : 47;
      for (const { def, stacks } of activeUpgrades.slice(0, 12)) {
        ctx.fillStyle = 'rgba(24, 18, 16, 0.86)';
        ctx.fillRect(bx, by, 18, 18);
        ctx.strokeStyle = def.rarity === 'rare' ? '#6CE5FF' : '#9C7B52';
        ctx.strokeRect(bx + 0.5, by + 0.5, 17, 17);
        ctx.drawImage(this.assets.upgradesSheet, def.iconIndex * 16, 0, 16, 16, bx + 1, by + 1, 16, 16);
        if (stacks > 1) {
          drawOutlinedText(ctx, `${stacks}`, bx + 17, by + 11, '#FFE478', 6, 'right');
        }
        bx += step;
      }
    }
    const activeSynergies = getActiveSynergies(state.upgrades);
    if (activeSynergies.length > 0) {
      let sxPos = activeBoss ? 14 : 8;
      const syPos = activeBoss ? 216 : activeUpgrades.length > 0 ? 67 : 47;
      for (const syn of activeSynergies) {
        const w = 44;
        ctx.fillStyle = 'rgba(20, 14, 18, 0.9)';
        ctx.fillRect(sxPos, syPos, w, 12);
        ctx.strokeStyle = syn.accentColor;
        ctx.strokeRect(sxPos + 0.5, syPos + 0.5, w - 1, 11);
        drawOutlinedText(ctx, syn.shortLabel, sxPos + w / 2, syPos + 2, syn.accentColor, 6, 'center');
        sxPos += w + 4;
      }
    }

    if (isTraining) {
      this.drawTrainingDrillStrip(state);
    }

    if (activeBosses.length >= 2) {
      this.drawDualBossHud(state, activeBosses, 48);
    } else if (activeBoss) {
      const p2Phase = activeBoss.bossPhase === 2;
      const isGolem = activeBoss.kind === 'boss_vacuum_golem';
      const isHound = activeBoss.kind === 'boss_mecha_hound';
      const isHawk = activeBoss.kind === 'boss_nighthawk_drone';
      const isEspresso = activeBoss.kind === 'boss_espresso_titan';
      const isOnsen = activeBoss.kind === 'boss_onsen_tanuki';
      const bw = 256;
      const bx = 112;
      const by = 48;
      const hpPct = Math.max(0, Math.min(1, activeBoss.hp / activeBoss.maxHp));
      ctx.fillStyle = isHawk
        ? 'rgba(14, 18, 38, 0.93)'
        : isEspresso
          ? 'rgba(30, 18, 14, 0.94)'
          : isOnsen
            ? 'rgba(16, 30, 40, 0.94)'
            : 'rgba(20, 12, 16, 0.92)';
      ctx.fillRect(bx, by, bw, 22);
      ctx.strokeStyle = p2Phase
        ? isHawk
          ? '#FF5CA8'
          : isEspresso
            ? '#FF573B'
            : isOnsen
              ? '#FF624F'
              : '#FFE58F'
        : isGolem
          ? '#6CE5FF'
          : isHound
            ? '#E6A43E'
            : isHawk
              ? '#E8B23E'
              : isEspresso
                ? '#D99F4F'
                : isOnsen
                  ? '#62D4E6'
                  : '#E0A638';
      ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, 21);
      const badge = isGolem
        ? this.assets.bossGolemIcon
        : isHound
          ? this.assets.bossHoundIcon
          : isHawk
            ? this.assets.bossNighthawkIcon
            : isEspresso
              ? this.assets.bossEspressoIcon
              : isOnsen
                ? this.assets.bossOnsenIcon
                : this.assets.bossIcon;
      ctx.drawImage(badge, 0, 0, 20, 20, bx + 2, by + 1, 20, 20);
      drawOutlinedText(ctx, activeBoss.bossName, bx + 25, by + 2, p2Phase ? '#FFE58F' : isHawk ? '#D8FAFF' : isEspresso ? '#F7DFB2' : isOnsen ? '#D8F8FF' : '#F4ECE0', 7, 'left');
      drawOutlinedText(ctx, `${Math.ceil(activeBoss.hp)}/${activeBoss.maxHp}`, bx + bw - 5, by + 2, '#DCE2EA', 6, 'right');
      ctx.fillStyle = '#120A0E';
      ctx.fillRect(bx + 25, by + 12, bw - 30, 7);
      ctx.fillStyle = isGolem
        ? p2Phase
          ? '#9B5CF6'
          : '#3ABFE0'
        : isHound
          ? '#D62832'
          : isHawk
            ? p2Phase
              ? '#FF5CA8'
              : '#28B4E0'
            : isEspresso
              ? p2Phase
                ? '#FF573B'
                : '#C98245'
              : isOnsen
                ? p2Phase
                  ? '#FF624F'
                  : '#42BDD1'
                : '#E05A4A';
      ctx.fillRect(bx + 26, by + 13, Math.round((bw - 32) * hpPct), 5);
      ctx.fillStyle = '#FFE58F';
      ctx.fillRect(bx + 25 + Math.round((bw - 30) * 0.5), by + 11, 1, 9);
      this.drawBossAffixBadges(state, bx + bw + 4, by + 5);
    }

    // 右侧浮动连击评级徽记（C→B→A→S→SS→喵星传说）与取消拍提示
    this.drawComboStyleBadge(
      state,
      474,
      activeBosses.length >= 2 ? 70 : activeBoss && state.activeAffixes.length > 0 ? 70 : 48,
      true,
    );
    // 无尽守护试炼迷你状态条（无 Boss 时居于中右空地避开 12 张强化栏与连击徽记，有 Boss 时紧贴血条下沿）
    this.drawEndlessTrialStrip(
      state,
      activeBosses.length >= 2 ? 70 : activeBoss ? 72 : 48,
      activeBoss ? Math.round(CANVAS_WIDTH / 2) : 306,
    );

    // 中央瞬时横幅
    if (state.bannerTimer > 0 && state.bannerText) {
      const alpha = Math.min(1, state.bannerTimer * 2.5);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = 'bold 10px "Courier New", "Microsoft YaHei", monospace';
      const boxW = Math.max(220, Math.min(390, Math.ceil(ctx.measureText(state.bannerText).width) + 28));
      const boxX = Math.round((CANVAS_WIDTH - boxW) / 2);
      ctx.fillStyle = 'rgba(24, 18, 16, 0.84)';
      ctx.fillRect(boxX, 88, boxW, 22);
      ctx.strokeStyle = state.bannerText.includes('双倍事件')
        ? '#D99EFF'
        : state.bannerText.includes('六主题全巡礼')
          ? '#FFE57F'
          : '#FFE082';
      ctx.strokeRect(boxX + 0.5, 88.5, boxW - 1, 21);
      drawOutlinedText(ctx, state.bannerText, 240, 93, '#FFE99E', 10, 'center');
      ctx.restore();
    }

    // 底部双人紧凑键位提示
    if (!this.touchMode && !isTraining) {
      ctx.fillStyle = 'rgba(24, 18, 16, 0.78)';
      ctx.fillRect(6, 253, 468, 13);
      drawOutlinedText(ctx, COOP_HUD_CONTROLS_LINE, 240, 256, '#E8DCCB', 5.5, 'center');
    }
    this.drawArenaEventPill(state);
    this.drawLiveDpsWidget(state);
  }

  /** 在 Boss 血条右侧绘制当前激活的进阶挑战词缀像素小徽章 */
  private drawBossAffixBadges(state: GameState, startX: number, startY: number): void {
    if (state.activeAffixes.length === 0) return;
    const ctx = this.ctx;
    let x = startX;
    for (const id of state.activeAffixes) {
      const def = BOSS_AFFIX_DEFS[id];
      ctx.fillStyle = 'rgba(18, 12, 16, 0.9)';
      ctx.fillRect(x - 1, startY - 1, 14, 14);
      ctx.drawImage(this.assets.affixesSheet, def.iconIndex * 16, 0, 16, 16, x, startY, 12, 12);
      x += 15;
    }
  }

  /** 解析指定 Boss 血条与徽章的视觉色板（供双 Boss 并排紧凑血条共用） */
  private getBossHudStyle(boss: Enemy, blink: boolean): {
    bg: string;
    border: string;
    fill: string;
    text: string;
    badge: HTMLImageElement;
    code: string;
  } {
    const p2 = boss.bossPhase === 2;
    const isGolem = boss.kind === 'boss_vacuum_golem';
    const isHound = boss.kind === 'boss_mecha_hound';
    const isHawk = boss.kind === 'boss_nighthawk_drone';
    const isEspresso = boss.kind === 'boss_espresso_titan';
    const isOnsen = boss.kind === 'boss_onsen_tanuki';
    const code = boss.kind in BOSS_CODEX_DEFS
      ? BOSS_CODEX_DEFS[boss.kind as keyof typeof BOSS_CODEX_DEFS].codeName
      : 'BOSS';
    if (isGolem) {
      return {
        bg: 'rgba(16, 12, 28, 0.92)',
        border: p2 ? (blink ? '#FFF5B8' : '#9B5CF6') : '#6CE5FF',
        fill: p2 ? '#9B5CF6' : '#3ABFE0',
        text: p2 ? '#FFE58F' : '#C8F4FF',
        badge: this.assets.bossGolemIcon,
        code,
      };
    }
    if (isHound) {
      return {
        bg: 'rgba(26, 10, 14, 0.93)',
        border: p2 ? (blink ? '#FFF0A6' : '#D62832') : '#E6A43E',
        fill: p2 ? '#D62832' : '#C84B31',
        text: p2 ? '#FFE58F' : '#FFC6A6',
        badge: this.assets.bossHoundIcon,
        code,
      };
    }
    if (isHawk) {
      return {
        bg: 'rgba(14, 18, 38, 0.93)',
        border: p2 ? (blink ? '#FF5CA8' : '#FFE680') : '#6CEEFF',
        fill: p2 ? '#FF5CA8' : '#28B4E0',
        text: p2 ? '#FFE58F' : '#D8FAFF',
        badge: this.assets.bossNighthawkIcon,
        code,
      };
    }
    if (isEspresso) {
      return {
        bg: 'rgba(30, 18, 14, 0.94)',
        border: p2 ? (blink ? '#FF573B' : '#F7D488') : '#D99F4F',
        fill: p2 ? '#FF573B' : '#C98245',
        text: p2 ? '#FFE58F' : '#F7DFB2',
        badge: this.assets.bossEspressoIcon,
        code,
      };
    }
    if (isOnsen) {
      return {
        bg: 'rgba(16, 30, 40, 0.94)',
        border: p2 ? (blink ? '#FF624F' : '#8CF2FF') : '#62D4E6',
        fill: p2 ? '#FF624F' : '#42BDD1',
        text: p2 ? '#FFE58F' : '#D8F8FF',
        badge: this.assets.bossOnsenIcon,
        code,
      };
    }
    return {
      bg: 'rgba(20, 12, 16, 0.92)',
      border: p2 ? (blink ? '#FF4242' : '#FFE58F') : '#E0A638',
      fill: p2 ? '#FF3838' : '#E05A4A',
      text: p2 ? '#FFE58F' : '#F4ECE0',
      badge: this.assets.bossIcon,
      code,
    };
  }

  /** 绘制高波次「双 Boss 同屏试炼」并排双紧凑血条（左 x=92，右 x=242，各宽 146px） */
  private drawDualBossHud(state: GameState, bosses: readonly Enemy[], by: number): void {
    const ctx = this.ctx;
    const reduceFlash = this.accessibility.reduceFlash;
    const blink = reduceFlash ? true : Math.floor(state.time * 12) % 2 === 0;
    const bw = 146;
    const bh = 20;
    const pair: readonly Enemy[] = bosses.slice(0, 2);
    pair.forEach((boss, idx) => {
      const bx = idx === 0 ? 92 : 242;
      const st = this.getBossHudStyle(boss, blink);
      const hpPct = Math.max(0, Math.min(1, boss.hp / boss.maxHp));
      ctx.fillStyle = st.bg;
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = st.border;
      ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
      ctx.drawImage(st.badge, 0, 0, 20, 20, bx + 2, by + 2, 16, 16);
      drawOutlinedText(
        ctx,
        boss.bossPhase === 2 ? `${st.code}!` : st.code,
        bx + 21,
        by + 2,
        st.text,
        6,
        'left',
      );
      drawOutlinedText(
        ctx,
        `${Math.ceil(boss.hp)}/${boss.maxHp}`,
        bx + bw - 4,
        by + 2,
        '#DCE2EA',
        5.5,
        'right',
      );
      const barX = bx + 21;
      const barY = by + 11;
      const barW = bw - 25;
      const barH = 6;
      ctx.fillStyle = '#120A0E';
      ctx.fillRect(barX, barY, barW, barH);
      ctx.fillStyle = st.fill;
      ctx.fillRect(barX + 1, barY + 1, Math.round((barW - 2) * hpPct), barH - 2);
      ctx.fillStyle = 'rgba(255, 240, 180, 0.35)';
      ctx.fillRect(barX + 1, barY + 1, Math.round((barW - 2) * hpPct), 1);
      // 50% 转阶段刻度
      ctx.fillStyle = '#FFE58F';
      ctx.fillRect(barX + Math.round(barW * 0.5), barY - 1, 1, barH + 2);
    });
    // 双 Boss 同屏且同时开启进阶词缀时，将词缀小图标置于双血条正下方左侧留出右侧连击徽记呼吸区
    if (state.activeAffixes.length > 0) {
      this.drawBossAffixBadges(state, 92, by + bh + 2);
    }
  }

  /** 在无尽守护启用「巡礼周目词缀 / 双 Boss 试炼」时绘制紧凑锐利的状态微条 */
  private drawEndlessTrialStrip(state: GameState, y: number, centerX = CANVAS_WIDTH / 2): void {
    const label = formatEndlessTrialLabel(state.endlessTrial);
    if (!label || state.mode !== 'endless' || state.training.active || state.customRoom.active || state.micro.active) {
      return;
    }
    const ctx = this.ctx;
    const affixId = state.endlessTrial.currentAffix;
    const accent = affixId
      ? TOUR_LOOP_AFFIX_DEFS[affixId].accentColor
      : '#FFB85C';
    ctx.save();
    ctx.font = 'bold 6px "Microsoft YaHei", "Courier New", monospace';
    const textW = Math.ceil(ctx.measureText(label).width);
    const w = Math.max(54, textW + 10);
    const h = 10;
    const x = Math.round(centerX - w / 2);
    ctx.fillStyle = 'rgba(24, 14, 28, 0.9)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = state.endlessTrial.dualBossWaveActive ? '#FF7A6E' : accent;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = state.endlessTrial.dualBossWaveActive ? '#FFD0B8' : accent;
    ctx.fillText(label, x + w / 2, y + h / 2 + 0.5);
    ctx.restore();
  }

  /**
   * 绘制右侧精细像素浮动连击评级徽记（C → B → A → S → SS → 喵星传说）
   * 与「冲刺取消拍」实时黄金追击微条，严格使用整数坐标保证零糊边、零重叠。
   */
  private drawComboStyleBadge(
    state: GameState,
    rightX: number,
    topY: number,
    isCoop: boolean,
  ): void {
    const ctx = this.ctx;
    const reduceFlash = this.accessibility.reduceFlash;
    const style = state.comboStyle;
    const def = getComboRankDef(style.rank);
    const activeCancelActor =
      isCoop && state.p2 && state.p2.dashCancelTimer > state.player.dashCancelTimer
        ? state.p2
        : state.player;
    const cancelTimer = activeCancelActor.dashCancelTimer;

    let nextY = topY;

    if (def && state.combo >= 3) {
      const w = 88;
      const h = 30;
      const popRatio =
        style.rankPopTimer > 0 ? Math.min(1, style.rankPopTimer / COMBO_RANK_POP_DURATION) : 0;
      const liftY = reduceFlash ? 0 : Math.round(popRatio * -2);
      const x = Math.round(rightX - w);
      const y = Math.round(topY + liftY);
      const isHighTier = style.rank === 'S' || style.rank === 'SS' || style.rank === 'legend';
      const isLegend = style.rank === 'legend';
      const blink = reduceFlash ? false : Math.floor(state.time * (isLegend ? 12 : 8)) % 2 === 0;
      const borderCol =
        popRatio > 0.5 && !reduceFlash
          ? '#FFFFFF'
          : isHighTier && blink
            ? def.altBorderColor
            : def.borderColor;

      ctx.save();
      // 外层深色投影底框增强可读性
      ctx.fillStyle = 'rgba(10, 8, 14, 0.72)';
      ctx.fillRect(x + 1, y + 1, w, h);
      // 徽记主体
      ctx.fillStyle = def.bgColor;
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
      // 顶部 1px 高光细线
      ctx.fillStyle = borderCol;
      ctx.fillRect(x + 2, y + 2, w - 4, 1);

      // 左侧评级色块（28×26）
      const blockW = 28;
      ctx.fillStyle = isLegend && blink ? '#3E1C4A' : 'rgba(0, 0, 0, 0.42)';
      ctx.fillRect(x + 2, y + 2, blockW, h - 4);
      ctx.fillStyle = borderCol;
      ctx.fillRect(x + 2 + blockW, y + 2, 1, h - 4);

      // 大号评级符号（传说为两字 compact 8px，其余为醒目 10–11px）
      const badgeSize = isLegend ? 8 : style.rank === 'SS' ? 10 : 11;
      drawOutlinedText(
        ctx,
        def.shortBadge,
        x + 2 + blockW / 2,
        y + (isLegend ? 10 : 8),
        popRatio > 0.45 && !reduceFlash ? '#FFFFFF' : def.textColor,
        badgeSize,
        'center',
      );

      // 喵星传说专属迷你像素皇冠与角落微星
      if (isLegend) {
        const cx = x + 13;
        const cy = y - 4;
        ctx.fillStyle = '#1B101E';
        ctx.fillRect(cx - 1, cy - 1, 9, 6);
        ctx.fillStyle = blink ? '#FFF5B8' : '#FFD85C';
        ctx.fillRect(cx, cy + 1, 7, 3);
        ctx.fillRect(cx, cy, 1, 1);
        ctx.fillRect(cx + 3, cy - 1, 1, 2);
        ctx.fillRect(cx + 6, cy, 1, 1);
        ctx.fillStyle = '#FF6BA8';
        ctx.fillRect(cx + 3, cy + 2, 1, 1);
        if (!reduceFlash) {
          ctx.fillStyle = blink ? '#7CEEFF' : '#FFF5B8';
          ctx.fillRect(x - 3, y + 4, 2, 2);
          ctx.fillRect(x + w + 1, y + 18, 2, 2);
        }
      }

      // 右侧上行：连击数
      const hitPulse = reduceFlash || Math.sin(state.time * 16) > 0 ? '#FFE875' : '#FFFFFF';
      drawOutlinedText(ctx, `${state.combo} HIT`, x + w - 4, y + 4, hitPulse, 8, 'right');
      // 右侧中行：中文评级短称号 + 连击挑战三节点点阵（S / SS / 传）
      drawOutlinedText(ctx, def.title, x + w - 4, y + 14, def.textColor, 6, 'right');
      const dotStartX = x + 3 + blockW + 3;
      const dotY = y + 16;
      COMBO_CHALLENGE_MILESTONE_ORDER.forEach((mId, mIdx) => {
        const claimed = style.claimedMilestones.includes(mId);
        const col = COMBO_CHALLENGE_REWARDS[mId].accentColor;
        ctx.fillStyle = '#0E0B10';
        ctx.fillRect(dotStartX + mIdx * 6 - 1, dotY - 1, 5, 5);
        ctx.fillStyle = claimed ? col : '#3B3038';
        ctx.fillRect(dotStartX + mIdx * 6, dotY, 3, 3);
      });

      // 底部双细条：上 1px 升阶进度（满阶亮粉金），下 2px 连击衰减倒计时
      const barX = x + 3 + blockW + 2;
      const barW = w - blockW - 9;
      const prog = getComboRankProgress(state.combo).progress;
      ctx.fillStyle = '#100C12';
      ctx.fillRect(barX, y + 23, barW, 4);
      ctx.fillStyle = isLegend ? '#FFF5B8' : 'rgba(255,255,255,0.45)';
      ctx.fillRect(barX, y + 23, Math.round(barW * prog), 1);
      const decayPct = Math.max(0, Math.min(1, state.comboTimer / COMBO_EXPIRE_TIME));
      ctx.fillStyle = def.barColor;
      ctx.fillRect(barX, y + 25, Math.round(barW * decayPct), 2);
      ctx.restore();

      nextY = topY + h + 3;
    } else if (state.combo === 2 && !isCoop) {
      const pulse = reduceFlash || Math.sin(state.time * 16) > 0 ? '#FFE066' : '#FAF5EC';
      drawOutlinedText(ctx, `${state.combo} HIT!`, rightX - 6, topY + 1, pulse, 10, 'right');
      nextY = topY + 15;
    }

    // 冲刺取消拍黄金追击提示条（紧跟连击徽记下方，提醒随时打出 +22% 节拍追击）
    if (cancelTimer > 0) {
      const cw = 64;
      const ch = 12;
      const cx = Math.round(rightX - cw);
      const cy = Math.round(nextY);
      const pct = Math.max(0, Math.min(1, cancelTimer / DASH_CANCEL_WINDOW));
      const cCol = activeCancelActor.activeCat === 'haru' ? '#8CF2FF' : '#FFE875';
      ctx.save();
      ctx.fillStyle = 'rgba(14, 20, 28, 0.92)';
      ctx.fillRect(cx, cy, cw, ch);
      ctx.strokeStyle = cCol;
      ctx.strokeRect(cx + 0.5, cy + 0.5, cw - 1, ch - 1);
      drawOutlinedText(
        ctx,
        activeCancelActor.dashCancelChain > 1
          ? `取消拍×${activeCancelActor.dashCancelChain}`
          : '取消拍!',
        cx + cw / 2,
        cy + 1,
        cCol,
        6,
        'center',
      );
      ctx.fillStyle = '#0B0E14';
      ctx.fillRect(cx + 2, cy + 9, cw - 4, 2);
      ctx.fillStyle = cCol;
      ctx.fillRect(cx + 2, cy + 9, Math.round((cw - 4) * pct), 2);
      ctx.restore();
    }
  }

  /** 绘制顶部复古街机像素 HUD */
  private drawHud(state: GameState): void {
    if (state.coop.active && state.p2) {
      this.drawCoopHud(state);
      return;
    }
    const ctx = this.ctx;
    const p = state.player;
    const activeVital = p.roster[p.activeCat];
    const partnerId = getPartnerCat(p.activeCat);
    const partnerVital = p.roster[partnerId];
    const cfg = CAT_CONFIGS[p.activeCat];

    // --- 左上：主战角色头像框 + 血条 + 大招能量条 ---
    ctx.fillStyle = 'rgba(22, 16, 15, 0.94)';
    ctx.fillRect(8, 6, 134, 38);
    ctx.strokeStyle = cfg.accentColor;
    ctx.lineWidth = 1;
    ctx.strokeRect(8.5, 6.5, 133, 37);

    const basePortrait = p.activeCat === 'haru' ? this.assets.haruPortrait : this.assets.chuyiPortrait;
    const portrait = this.skinCache.getComposedPortraitCanvas(
      p.activeCat,
      p.activeCat === 'haru' ? this.activeHaruSkin : this.activeChuyiSkin,
      basePortrait,
      this.assets.accessoriesPortraitSheet,
      p.activeCat === 'haru' ? this.activeHaruAccessories : this.activeChuyiAccessories,
    );
    ctx.drawImage(portrait, 0, 0, 64, 64, 11, 9, 32, 32);

    // 名字
    drawOutlinedText(ctx, `${cfg.name} ${cfg.title}`, 46, 8, cfg.accentLight, 8, 'left');

    // HP 条
    const hpW = 90;
    const hpPct = Math.max(0, activeVital.hp / activeVital.maxHp);
    ctx.fillStyle = '#141010';
    ctx.fillRect(46, 20, hpW, 8);
    ctx.fillStyle = hpPct > 0.35 ? '#E05A5A' : '#FF3838';
    ctx.fillRect(47, 21, Math.round((hpW - 2) * hpPct), 6);
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(47, 21, Math.round((hpW - 2) * hpPct), 2);
    drawOutlinedText(
      ctx,
      `${Math.ceil(activeVital.hp)}/${activeVital.maxHp}`,
      46 + hpW / 2,
      19,
      '#FFFFFF',
      7,
      'center',
    );

    // 能量条（满格提示 [Q] 就绪；减少闪烁模式下保持稳定金亮）
    const enPct = Math.max(0, activeVital.energy / activeVital.maxEnergy);
    const ultReady = enPct >= 1;
    const reduceFlash = this.accessibility.reduceFlash;
    ctx.fillStyle = '#141010';
    ctx.fillRect(46, 31, hpW, 7);
    ctx.fillStyle = ultReady
      ? reduceFlash || Math.floor(state.time * 10) % 2 === 0
        ? '#FFF176'
        : '#F5B041'
      : p.activeCat === 'haru'
        ? '#8EA6C2'
        : '#E6A84C';
    const ultKey = formatKeyCode(this.accessibility.keyBindings.ult);
    const swapKey = formatKeyCode(this.accessibility.keyBindings.swap);
    const duoKey = formatKeyCode(this.accessibility.keyBindings.duoUlt);
    const cmdKey = formatKeyCode(this.accessibility.keyBindings.companionCmd);
    ctx.fillRect(47, 32, Math.round((hpW - 2) * enPct), 5);
    drawOutlinedText(ctx, ultReady ? `[${ultKey}] 大招就绪!` : 'SP', 46 + hpW / 2, 30, ultReady ? '#1B1614' : '#F4ECE0', 6, 'center', ultReady ? '#FFE97D' : '#141010');

    // 若拥有静电蓬毛护盾，在血条右上角显示小护盾徽章
    if (p.shieldCharges > 0) {
      drawOutlinedText(ctx, `盾×${p.shieldCharges}`, 138, 8, '#8CF2FF', 6, 'right');
    }

    // 若场上存在 Boss，顶部居中下方显示 Boss 血条横幅，并将词条栏避让至左下角避免重叠
    const activeBosses = state.enemies.filter((e) => e.isBoss && e.hp > 0);
    const activeBoss = activeBosses[0] ?? null;

    // 左上角下方（或 Boss 战时移至左下角）：已习得强化词条迷你像素徽章栏（完整容纳 12 张）
    const activeUpgrades = getActiveUpgrades(state.upgrades);
    if (activeUpgrades.length > 0) {
      const step = activeUpgrades.length > 9 ? 19 : 20;
      let bx = activeBoss ? 14 : 8;
      const by = activeBoss ? 231 : 47;
      for (const { def, stacks } of activeUpgrades.slice(0, 12)) {
        ctx.fillStyle = 'rgba(24, 18, 16, 0.86)';
        ctx.fillRect(bx, by, 18, 18);
        ctx.strokeStyle = def.rarity === 'rare' ? '#6CE5FF' : '#9C7B52';
        ctx.strokeRect(bx + 0.5, by + 0.5, 17, 17);
        ctx.drawImage(this.assets.upgradesSheet, def.iconIndex * 16, 0, 16, 16, bx + 1, by + 1, 16, 16);
        if (stacks > 1) {
          drawOutlinedText(ctx, `${stacks}`, bx + 17, by + 11, '#FFE478', 6, 'right');
        }
        bx += step;
      }
    }

    // 已激活的词条协同羁绊紧凑发光徽章条
    const activeSynergies = getActiveSynergies(state.upgrades);
    if (activeSynergies.length > 0) {
      let sxPos = activeBoss ? 14 : 8;
      const syPos = activeBoss ? 216 : activeUpgrades.length > 0 ? 67 : 47;
      const pulse = Math.floor(state.time * 6) % 2 === 0;
      for (const syn of activeSynergies) {
        const w = 44;
        ctx.fillStyle = 'rgba(20, 14, 18, 0.9)';
        ctx.fillRect(sxPos, syPos, w, 12);
        ctx.strokeStyle = pulse ? syn.accentColor : syn.secondaryColor;
        ctx.strokeRect(sxPos + 0.5, syPos + 0.5, w - 1, 11);
        drawOutlinedText(ctx, syn.shortLabel, sxPos + w / 2, syPos + 2, syn.accentColor, 6, 'center');
        sxPos += w + 4;
      }
    }

    // 离场/AI 伙伴徽章（[E] 切换援护；AI 开启时亮起角标与协同边框）
    const aiOn = state.companion.enabled;
    ctx.fillStyle = 'rgba(22, 16, 15, 0.94)';
    ctx.fillRect(146, 6, 30, 38);
    ctx.strokeStyle = partnerVital.fainted
      ? '#4A3F3B'
      : aiOn
        ? partnerId === 'haru'
          ? '#8FD4FF'
          : '#FFE082'
        : p.swapCooldown <= 0
          ? '#9CE288'
          : '#7A6E66';
    ctx.strokeRect(146.5, 6.5, 29, 37);
    const basePartnerPort = partnerId === 'haru' ? this.assets.haruPortrait : this.assets.chuyiPortrait;
    const partnerPort = this.skinCache.getComposedPortraitCanvas(
      partnerId,
      partnerId === 'haru' ? this.activeHaruSkin : this.activeChuyiSkin,
      basePartnerPort,
      this.assets.accessoriesPortraitSheet,
      partnerId === 'haru' ? this.activeHaruAccessories : this.activeChuyiAccessories,
    );
    ctx.save();
    if (partnerVital.fainted || (!aiOn && p.swapCooldown > 0)) ctx.globalAlpha = 0.45;
    ctx.drawImage(partnerPort, 0, 0, 64, 64, 151, 9, 20, 20);
    ctx.restore();
    if (aiOn) {
      const pipCmdDef = COMPANION_COMMAND_DEFS[state.companion.command];
      const pipCol = partnerVital.fainted ? '#D0AEE8' : pipCmdDef.color;
      drawPixelAiBadge(ctx, 169, 3, partnerVital.fainted ? '#E6C8FF' : '#FFFFFF', partnerVital.fainted ? '#3D2E47' : '#132638', pipCol);
    }
    // 伙伴微血条
    const pPct = partnerVital.fainted ? 0 : Math.max(0, partnerVital.hp / partnerVital.maxHp);
    ctx.fillStyle = '#141010';
    ctx.fillRect(149, 31, 24, 3);
    ctx.fillStyle = '#7EE081';
    ctx.fillRect(149, 31, Math.round(24 * pPct), 3);
    const swapLabel = partnerVital.fainted
      ? 'KO'
      : p.swapCooldown > 0
        ? `${Math.ceil(p.swapCooldown)}s`
        : `[${swapKey}]`;
    const labelRatio = p.swapCooldown / SWAP_COOLDOWN;
    drawOutlinedText(
      ctx,
      swapLabel,
      161,
      35,
      partnerVital.fainted ? '#B08080' : labelRatio <= 0 ? '#A8F088' : '#CFC5BA',
      6,
      'center',
    );

    // --- 顶部中央偏左：波次、模式/场景标签与剩余敌人（道场模式下显示实时 DPS） ---
    const remain = state.enemies.length + state.pendingSpawns.length;
    const themeShort = ARENA_THEMES[state.arenaTheme].shortName;
    const isTraining = state.training.active;
    const isCustom = state.customRoom.active;
    const isMicro = state.micro.active;
    const microUrgent = isMicro && state.micro.timeRemainingSec <= 15;
    const waveLabel = isTraining
      ? `道场 · ${themeShort}`
      : isMicro
        ? state.micro.kind === 'boss_echo'
          ? '残影速通'
          : `悬赏 ${state.wave}/2`
        : isCustom
          ? state.customRoom.totalBossStages > 0
            ? `自定 ${state.customRoom.bossStageIndex + 1}/${state.customRoom.totalBossStages}`
            : `自定 · W${state.wave}`
          : getModeWaveLabel(state.mode, state.wave, themeShort);
    const isChallenge = state.mode !== 'endless' || isCustom || isMicro;
    ctx.fillStyle = 'rgba(22, 16, 15, 0.94)';
    ctx.fillRect(180, 6, 74, 24);
    ctx.strokeStyle = isTraining
      ? '#7CE8A6'
      : isMicro
        ? microUrgent && (reduceFlash || Math.floor(state.time * 8) % 2 === 0)
          ? '#FF6B5C'
          : state.micro.kind === 'boss_echo'
            ? '#7CEEFF'
            : '#FF9A66'
        : isCustom
          ? '#D99EFF'
          : isChallenge
            ? GAME_MODE_DEFS[state.mode].accentColor
            : ARENA_THEMES[state.arenaTheme].accentColor;
    ctx.strokeRect(180.5, 6.5, 73, 23);
    drawOutlinedText(
      ctx,
      waveLabel,
      217,
      8,
      isTraining ? '#B6FFCE' : isMicro ? (microUrgent ? '#FFD0C8' : '#FFE8A8') : isCustom ? '#F0D4FF' : '#FFE59B',
      7,
      'center',
    );
    const subLabel = isTraining
      ? `DPS ${state.training.currentDps}`
      : isMicro
        ? `${formatMicroCountdown(state.micro.timeRemainingSec)} · 剩${remain}`
        : isCustom
          ? `W${state.wave} · 剩${remain}`
          : isChallenge
            ? `剩${remain} · ${formatDuration(state.runDuration)}`
            : `剩余 ${remain}`;
    drawOutlinedText(
      ctx,
      subLabel,
      217,
      19,
      isTraining ? '#FFE478' : isMicro ? (microUrgent ? '#FF9A8A' : '#FFE8C2') : isCustom ? '#E5C6FF' : isChallenge ? '#A8F0FF' : '#DCE2EA',
      6,
      'center',
    );

    // 猫薄荷增益倒计时条（或子弹时间倒计时条）；未触发子弹时间且 AI 协战开启时展示战术指令与 3 颗默契点
    if (state.bulletTimeTimer > 0) {
      const btPct = Math.min(1, state.bulletTimeTimer / BULLET_TIME_DURATION);
      ctx.fillStyle = 'rgba(16, 30, 44, 0.9)';
      ctx.fillRect(259, 33, 91, 8);
      ctx.fillStyle = '#6CE5FF';
      ctx.fillRect(260, 34, Math.round(89 * btPct), 6);
      drawOutlinedText(ctx, '子弹时间!', 304.5, 33, '#FFFFFF', 6, 'center');
    } else if (aiOn) {
      const cmdDef = COMPANION_COMMAND_DEFS[state.companion.command];
      const inSync = state.companion.syncStacks >= 3;
      const flashBorder = !reduceFlash && state.companion.commandBannerTimer > 1.05;
      ctx.fillStyle = 'rgba(18, 16, 24, 0.94)';
      ctx.fillRect(259, 31, 91, 11);
      ctx.strokeStyle = flashBorder || (inSync && (reduceFlash || Math.floor(state.time * 8) % 2 === 0)) ? '#FFE875' : cmdDef.color;
      ctx.strokeRect(259.5, 31.5, 90, 10);
      const chipText = `[${cmdKey}] ${cmdDef.shortName}`;
      drawOutlinedText(ctx, chipText, 264, 33, cmdDef.borderColor, 6, 'left');
      // 右侧 3 颗像素默契连携点（银→金→亮黄，直观展示心意相通进度）
      for (let i = 0; i < 3; i++) {
        const px = 329 + i * 6;
        const py = 35;
        ctx.fillStyle = '#120E14';
        ctx.fillRect(px - 1, py - 1, 6, 5);
        if (i < state.companion.syncStacks) {
          ctx.fillStyle = i === 0 ? '#9CE2FF' : i === 1 ? '#FFE07A' : '#FFF8B8';
        } else {
          ctx.fillStyle = '#3B343E';
        }
        ctx.fillRect(px, py, 4, 3);
      }
    }
    if (p.catnipTimer > 0) {
      const nipPct = Math.min(1, p.catnipTimer / CATNIP_DURATION);
      ctx.fillStyle = 'rgba(20, 32, 22, 0.88)';
      ctx.fillRect(180, 33, 74, 8);
      ctx.fillStyle = '#6AE87A';
      ctx.fillRect(181, 34, Math.round(72 * nipPct), 6);
      drawOutlinedText(ctx, '猫薄荷!', 217, 33, '#FFFFFF', 6, 'center');
    } else {
      this.drawEndlessWeatherStrip(state, 180, 31, 74, 12);
    }

    // --- 顶部中央偏右：双猫合体协同槽（按主导猫提示 破甲阵! / 狮吼潮! 或 唤醒!） ---
    const synPct = Math.max(0, Math.min(1, p.synergy / p.maxSynergy));
    const synReady = synPct >= 1;
    const synBlink = reduceFlash ? true : Math.floor(state.time * 10) % 2 === 0;
    const activeVariant = getDuoUltVariantDef(resolveDuoUltVariant(p.activeCat));
    ctx.fillStyle = 'rgba(22, 16, 15, 0.94)';
    ctx.fillRect(259, 6, 91, 24);
    ctx.strokeStyle = synReady ? (synBlink ? activeVariant.primaryColor : activeVariant.secondaryColor) : '#8A7058';
    ctx.strokeRect(259.5, 6.5, 90, 23);
    ctx.drawImage(this.assets.duoEmblem, 0, 0, 24, 24, 262, 10, 16, 16);

    const synLabel = synReady
      ? partnerVital.fainted
        ? `[${duoKey}] 唤醒!`
        : `[${duoKey}] ${activeVariant.hudTag}`
      : `合体 ${Math.floor(p.synergy)}%`;
    drawOutlinedText(
      ctx,
      synLabel,
      314,
      8,
      synReady ? (synBlink ? activeVariant.primaryColor : '#FFFFFF') : '#F4ECE0',
      6,
      'center',
    );
    ctx.fillStyle = '#141010';
    ctx.fillRect(281, 20, 64, 6);
    const fillW = Math.round(62 * synPct);
    if (fillW > 0) {
      if (synReady && synBlink) {
        ctx.fillStyle = '#FFF5B8';
        ctx.fillRect(282, 21, fillW, 4);
      } else {
        // 像素三段银→淡金→琥珀色阶条，保持锐利像素风格
        const w1 = Math.min(fillW, 24);
        const w2 = Math.min(Math.max(0, fillW - 24), 22);
        const w3 = Math.max(0, fillW - 46);
        ctx.fillStyle = '#9FB6D1';
        ctx.fillRect(282, 21, w1, 4);
        if (w2 > 0) {
          ctx.fillStyle = '#F5D376';
          ctx.fillRect(282 + 24, 21, w2, 4);
        }
        if (w3 > 0) {
          ctx.fillStyle = '#E09A4B';
          ctx.fillRect(282 + 46, 21, w3, 4);
        }
        ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
        ctx.fillRect(282, 21, fillW, 1);
      }
    }

    // --- 右上：分数、最高分、连击（道场模式显示最高单击与总命中数） ---
    ctx.fillStyle = 'rgba(22, 16, 15, 0.94)';
    ctx.fillRect(354, 6, 118, 32);
    ctx.strokeStyle = isTraining ? '#7CE8A6' : '#8F7352';
    ctx.strokeRect(354.5, 6.5, 117, 31);
    if (isTraining) {
      drawOutlinedText(ctx, `PEAK  ${state.training.peakHit.toString().padStart(6, '0')}`, 466, 9, '#FFE88A', 8, 'right');
      drawOutlinedText(
        ctx,
        `HITS  ${state.training.sessionHits.toString().padStart(4, '0')} · 闪${state.training.perfectDodgeCount}`,
        466,
        21,
        '#B8F2FF',
        7,
        'right',
      );
    } else {
      drawOutlinedText(ctx, `SCORE ${state.score.toString().padStart(6, '0')}`, 466, 9, '#FFF0B8', 8, 'right');
      drawOutlinedText(ctx, `BEST  ${Math.max(state.highScore.bestScore, state.score).toString().padStart(6, '0')}`, 466, 21, '#B8C1CC', 7, 'right');
    }

    // 右侧浮动连击评级徽记（C→B→A→S→SS→喵星传说）与冲刺取消拍状态
    this.drawComboStyleBadge(
      state,
      472,
      activeBosses.length >= 2 ? 66 : activeBoss && state.activeAffixes.length > 0 ? 64 : 42,
      false,
    );
    // 无尽守护试炼迷你状态条（无 Boss 时居于中右空地避开 12 张强化栏与连击徽记，有 Boss 时轻贴血条下沿）
    this.drawEndlessTrialStrip(
      state,
      activeBosses.length >= 2 ? 66 : activeBoss ? 68 : 47,
      activeBoss ? Math.round(CANVAS_WIDTH / 2) : 306,
    );

    // --- 招式训练道场：顶部墙面 5 项招式检核清单条（位于地板上方 y=46..59，零遮挡战斗区） ---
    if (isTraining) {
      this.drawTrainingDrillStrip(state);
    }

    // --- 顶部中央 Boss 血条横幅（单 Boss 保留经典 256px 横幅，双 Boss 自动切换为并排紧凑双血条） ---
    if (activeBosses.length >= 2) {
      this.drawDualBossHud(state, activeBosses, 44);
    } else if (activeBoss) {
      const p2 = activeBoss.bossPhase === 2;
      const isGolem = activeBoss.kind === 'boss_vacuum_golem';
      const isHound = activeBoss.kind === 'boss_mecha_hound';
      const isHawk = activeBoss.kind === 'boss_nighthawk_drone';
      const isEspresso = activeBoss.kind === 'boss_espresso_titan';
      const isOnsen = activeBoss.kind === 'boss_onsen_tanuki';
      const bw = 256;
      const bx = 112;
      const by = 44;
      const hpPct = Math.max(0, Math.min(1, activeBoss.hp / activeBoss.maxHp));
      const blink = reduceFlash ? true : Math.floor(state.time * 12) % 2 === 0;

      ctx.fillStyle = isGolem
        ? 'rgba(16, 12, 28, 0.92)'
        : isHound
          ? 'rgba(26, 10, 14, 0.93)'
          : isHawk
            ? 'rgba(14, 18, 38, 0.93)'
            : isEspresso
              ? 'rgba(30, 18, 14, 0.94)'
              : isOnsen
                ? 'rgba(16, 30, 40, 0.94)'
                : 'rgba(20, 12, 16, 0.92)';
      ctx.fillRect(bx, by, bw, 22);
      ctx.strokeStyle = isGolem
        ? p2
          ? blink
            ? '#FFF5B8'
            : '#9B5CF6'
          : '#6CE5FF'
        : isHound
          ? p2
            ? blink
              ? '#FFF0A6'
              : '#D62832'
            : '#E6A43E'
          : isHawk
            ? p2
              ? blink
                ? '#FF5CA8'
                : '#FFE680'
              : '#6CEEFF'
            : isEspresso
              ? p2
                ? blink
                  ? '#FF573B'
                  : '#F7D488'
                : '#D99F4F'
              : isOnsen
                ? p2
                  ? blink
                    ? '#FF624F'
                    : '#8CF2FF'
                  : '#62D4E6'
                : p2
                  ? blink
                    ? '#FF4242'
                    : '#FFE58F'
                  : '#E0A638';
      ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, 21);

      const badge = isGolem
        ? this.assets.bossGolemIcon
        : isHound
          ? this.assets.bossHoundIcon
          : isHawk
            ? this.assets.bossNighthawkIcon
            : isEspresso
              ? this.assets.bossEspressoIcon
              : isOnsen
                ? this.assets.bossOnsenIcon
                : this.assets.bossIcon;
      ctx.drawImage(badge, 0, 0, 20, 20, bx + 2, by + 1, 20, 20);
      drawOutlinedText(
        ctx,
        activeBoss.bossName,
        bx + 25,
        by + 2,
        p2 ? '#FFE58F' : isGolem ? '#C8F4FF' : isHound ? '#FFC6A6' : isHawk ? '#D8FAFF' : isEspresso ? '#F7DFB2' : isOnsen ? '#D8F8FF' : '#F4ECE0',
        7,
        'left',
      );
      drawOutlinedText(
        ctx,
        p2 ? activeBoss.bossSubtitle : `${Math.ceil(activeBoss.hp)}/${activeBoss.maxHp}`,
        bx + bw - 5,
        by + 2,
        p2 ? (blink ? (isGolem ? '#8CF2FF' : isHound ? '#FF7A2E' : isHawk ? '#FF9AD0' : isEspresso ? '#F7D488' : isOnsen ? '#8CF2FF' : '#FF6B4A') : '#FFFFFF') : '#DCE2EA',
        6,
        'right',
      );

      // Boss 主血条 + 50% 转阶段刻度线
      const barX = bx + 25;
      const barY = by + 12;
      const barW = bw - 30;
      const barH = 7;
      ctx.fillStyle = '#120A0E';
      ctx.fillRect(barX, barY, barW, barH);
      ctx.fillStyle = isGolem
        ? p2
          ? '#9B5CF6'
          : '#3ABFE0'
        : isHound
          ? p2
            ? '#D62832'
            : '#C84B31'
          : isHawk
            ? p2
              ? '#FF5CA8'
              : '#28B4E0'
            : isEspresso
              ? p2
                ? '#FF573B'
                : '#C98245'
              : isOnsen
                ? p2
                  ? '#FF624F'
                  : '#42BDD1'
                : p2
                  ? '#FF3838'
                  : '#E05A4A';
      ctx.fillRect(barX + 1, barY + 1, Math.round((barW - 2) * hpPct), barH - 2);
      ctx.fillStyle = isGolem
        ? 'rgba(204, 248, 255, 0.38)'
        : isHound
          ? 'rgba(255, 224, 152, 0.42)'
          : isHawk
            ? 'rgba(216, 250, 255, 0.42)'
            : 'rgba(255, 232, 148, 0.35)';
      ctx.fillRect(barX + 1, barY + 1, Math.round((barW - 2) * hpPct), 2);
      // 50% 半血刻度
      ctx.fillStyle = '#FFE58F';
      ctx.fillRect(barX + Math.round(barW * 0.5), barY - 1, 1, barH + 2);
      this.drawBossAffixBadges(state, bx + bw + 4, by + 5);
    }

    // --- 中央瞬时横幅（WAVE / 大招名 / 切换提示 / 图鉴解锁，宽度自适应避免长文案裁切） ---
    if (state.bannerTimer > 0 && state.bannerText) {
      const alpha = Math.min(1, state.bannerTimer * 2.5);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = 'bold 11px "Courier New", "Microsoft YaHei", monospace';
      const boxW = Math.max(220, Math.min(380, Math.ceil(ctx.measureText(state.bannerText).width) + 28));
      const boxX = Math.round((CANVAS_WIDTH - boxW) / 2);
      ctx.fillStyle = 'rgba(24, 18, 16, 0.8)';
      ctx.fillRect(boxX, 88, boxW, 22);
      ctx.strokeStyle = state.bannerText.includes('图鉴解锁')
        ? '#8CF2FF'
        : state.bannerText.includes('双倍事件')
          ? '#D99EFF'
          : state.bannerText.includes('六主题全巡礼')
            ? '#FFE57F'
            : state.bannerText.includes('羁绊激活')
              ? '#FFAD66'
              : state.bannerText.includes('成就达成')
                ? '#FFE875'
                : '#E6B873';
      ctx.strokeRect(boxX + 0.5, 88.5, boxW - 1, 21);
      drawOutlinedText(ctx, state.bannerText, 240, 93, '#FFE99E', 11, 'center');
      ctx.restore();
    }

    // --- 底部极简键位提示条（触控模式或训练道场快捷栏开启时隐藏，避免重叠） ---
    if (!this.touchMode && !state.training.active) {
      const hintLine = formatHudControlsLine(this.accessibility.keyBindings);
      ctx.font = 'bold 6px "Courier New", "Microsoft YaHei", monospace';
      const hintW = Math.min(390, Math.max(220, Math.ceil(ctx.measureText(hintLine).width) + 12));
      ctx.fillStyle = 'rgba(24, 18, 16, 0.72)';
      ctx.fillRect(8, 253, hintW, 13);
      drawOutlinedText(ctx, hintLine, 8 + hintW / 2, 256, '#E2D6C5', 6, 'center');
    }
    this.drawArenaEventPill(state);
    this.drawLiveDpsWidget(state);
  }

  /** 绘制小剧场像素表情符号（11×11 以内锐利纯像素几何） */
  private drawMoodGlyph(
    mood: import('../game/types').SkitMood,
    cx: number,
    cy: number,
    time: number,
    reduceFlash: boolean,
  ): void {
    const ctx = this.ctx;
    const x = Math.round(cx);
    const y = Math.round(cy);
    switch (mood) {
      case 'happy': {
        // 粉红像素爱心（7×6）
        ctx.fillStyle = '#FF6E97';
        ctx.fillRect(x - 2, y - 2, 2, 2);
        ctx.fillRect(x + 1, y - 2, 2, 2);
        ctx.fillRect(x - 3, y - 1, 7, 2);
        ctx.fillRect(x - 2, y + 1, 5, 1);
        ctx.fillRect(x - 1, y + 2, 3, 1);
        ctx.fillRect(x, y + 3, 1, 1);
        ctx.fillStyle = '#FFD9E5';
        ctx.fillRect(x - 2, y - 1, 1, 1);
        break;
      }
      case 'roar': {
        // 狮鬃咆哮三道橙金声波弧
        const pulse = reduceFlash ? 0 : Math.floor(time * 10) % 2;
        ctx.fillStyle = '#FF9C38';
        ctx.fillRect(x - 3, y - 1, 2, 3);
        ctx.fillStyle = '#FFE066';
        ctx.fillRect(x, y - 2 - pulse, 1, 5 + pulse * 2);
        ctx.fillRect(x + 2, y - 3, 1, 1);
        ctx.fillRect(x + 3, y - 2, 1, 5);
        ctx.fillRect(x + 2, y + 3, 1, 1);
        break;
      }
      case 'shock': {
        // 惊叹号闪烁标记
        ctx.fillStyle = reduceFlash || Math.floor(time * 12) % 2 === 0 ? '#FFE44A' : '#FF6B4A';
        ctx.fillRect(x - 1, y - 3, 2, 4);
        ctx.fillRect(x - 1, y + 2, 2, 2);
        break;
      }
      case 'smug': {
        // 银金四角十字星
        ctx.fillStyle = '#FFE97D';
        ctx.fillRect(x, y - 3, 1, 7);
        ctx.fillRect(x - 3, y, 7, 1);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(x - 1, y - 1, 3, 3);
        break;
      }
      case 'sleepy': {
        // 淡紫小 Z
        ctx.fillStyle = '#C9B8FF';
        ctx.fillRect(x - 2, y - 2, 5, 1);
        ctx.fillRect(x + 1, y - 1, 1, 1);
        ctx.fillRect(x, y, 1, 1);
        ctx.fillRect(x - 1, y + 1, 1, 1);
        ctx.fillRect(x - 2, y + 2, 5, 1);
        break;
      }
      case 'calm':
      default: {
        // 淡定省略双点
        ctx.fillStyle = '#A8D8FF';
        ctx.fillRect(x - 3, y, 2, 2);
        ctx.fillRect(x + 1, y, 2, 2);
        break;
      }
    }
  }

  /** 在场内发言猫咪头顶绘制紧凑像素小情绪气泡（避开耳尖毛簇与 AI/P1/P2 徽标） */
  private drawCatEmoteBubble(
    state: GameState,
    speaker: CatId,
    mood: import('../game/types').SkitMood,
  ): void {
    let targetX: number | null = null;
    let targetY: number | null = null;
    if (state.player.activeCat === speaker) {
      targetX = state.player.x;
      targetY = state.player.y - (state.coop.active ? 57 : 49);
    } else if (state.coop.active && state.p2 && state.p2.activeCat === speaker) {
      targetX = state.p2.x;
      targetY = state.p2.y - 57;
    } else if (state.companion.active && state.companion.catId === speaker) {
      targetX = state.companion.x;
      targetY = state.companion.y - 63;
    }
    if (targetX === null || targetY === null) return;

    const bob = this.accessibility.reduceFlash ? 0 : Math.round(Math.sin(state.time * 7) * 1.2);
    const bx = Math.round(targetX - 7);
    const by = Math.round(Math.max(46, targetY - 12 + bob));
    const ctx = this.ctx;
    ctx.save();
    ctx.fillStyle = '#1B1614';
    ctx.fillRect(bx - 1, by - 1, 16, 13);
    ctx.fillStyle = speaker === 'haru' ? '#F0F6FC' : '#FFF8EC';
    ctx.fillRect(bx, by, 14, 11);
    // 像素小尾巴
    ctx.fillStyle = '#1B1614';
    ctx.fillRect(bx + 6, by + 12, 3, 2);
    ctx.fillStyle = speaker === 'haru' ? '#F0F6FC' : '#FFF8EC';
    ctx.fillRect(bx + 6, by + 11, 3, 2);
    ctx.fillRect(bx + 7, by + 12, 1, 1);
    this.drawMoodGlyph(mood, bx + 7, by + 5, state.time, this.accessibility.reduceFlash);
    ctx.restore();
  }

  /**
   * 绘制 480×270 原生像素双猫对话气泡小剧场
   * - 固定于底部安全带（y=198..244），零遮挡顶栏 HUD、Boss 条与底栏按键提示
   * - 左右同步显示 Haru / Chuyi 换肤 + 三槽配饰实时 64→32 像素头像
   * - 中央气泡尾巴动态指向当前发言猫，支持点击推进与 [跳过] 热区
   */
  private drawSkitOverlay(state: GameState): void {
    const line = getSkitCurrentLine(state.skit);
    if (!line) return;
    const ctx = this.ctx;
    const isHaru = line.speaker === 'haru';
    const accent = isHaru ? '#8FD4FF' : '#FFE066';
    const bubbleBg = isHaru ? '#EEF5FC' : '#FFF7E8';
    const bubbleBorder = isHaru ? '#2A4058' : '#52341A';
    const nameBg = isHaru ? '#1A2B40' : '#402612';
    const nameFg = isHaru ? '#DCEEFF' : '#FFF0B8';

    // 先在场上发言猫头顶弹出小情绪气泡
    this.drawCatEmoteBubble(state, line.speaker, line.mood);

    const { x, y, w, h } = SKIT_BOX_RECT;
    ctx.save();

    // 1. 复古像素阴影底框
    ctx.fillStyle = 'rgba(10, 8, 12, 0.52)';
    ctx.fillRect(x + 2, y + 2, w, h);
    ctx.fillStyle = 'rgba(20, 14, 18, 0.94)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

    // 2. 左右双猫实时合成头像框（发言者上浮 2px 高亮，听众柔和暗化）
    const drawSpeakerFrame = (catId: CatId, fx: number): void => {
      const speaking = line.speaker === catId;
      const fy = y + 5 - (speaking ? 2 : 0);
      const skin = catId === 'haru' ? this.activeHaruSkin : this.activeChuyiSkin;
      const acc = catId === 'haru' ? this.activeHaruAccessories : this.activeChuyiAccessories;
      const basePort = catId === 'haru' ? this.assets.haruPortrait : this.assets.chuyiPortrait;
      const port = this.skinCache.getComposedPortraitCanvas(
        catId,
        skin,
        basePort,
        this.assets.accessoriesPortraitSheet,
        acc,
      );

      ctx.save();
      ctx.fillStyle = catId === 'haru' ? '#1E2A38' : '#332216';
      ctx.fillRect(fx, fy, 36, 36);
      ctx.strokeStyle = speaking ? (catId === 'haru' ? '#8FD4FF' : '#FFE066') : '#5D524A';
      ctx.strokeRect(fx + 0.5, fy + 0.5, 35, 35);
      ctx.globalAlpha = speaking ? 1 : 0.45;
      ctx.drawImage(port, 0, 0, 64, 64, fx + 2, fy + 2, 32, 32);
      ctx.restore();

      if (speaking) {
        // 发言者外角小表情徽章
        const gx = catId === 'haru' ? fx - 1 : fx + 35;
        const gy = fy + 2;
        ctx.fillStyle = '#141016';
        ctx.fillRect(gx - 5, gy - 5, 11, 11);
        ctx.strokeStyle = accent;
        ctx.strokeRect(gx - 4.5, gy - 4.5, 10, 10);
        this.drawMoodGlyph(line.mood, gx, gy, state.time, this.accessibility.reduceFlash);
      }
    };

    drawSpeakerFrame('haru', x + 4);
    drawSpeakerFrame('chuyi', x + w - 40);

    // 3. 中央像素漫画气泡（含指向左右发言者的像素阶梯尾巴）
    const bx = x + 48;
    const by = y + 4;
    const bw = w - 96;
    const bh = h - 8;
    ctx.fillStyle = bubbleBorder;
    ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
    ctx.fillStyle = bubbleBg;
    ctx.fillRect(bx, by, bw, bh);
    // 顶部细高光边
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(bx + 1, by + 1, bw - 2, 1);

    // 动态气泡尖尾
    if (isHaru) {
      ctx.fillStyle = bubbleBorder;
      ctx.fillRect(bx - 5, by + 15, 5, 8);
      ctx.fillRect(bx - 7, by + 17, 2, 4);
      ctx.fillStyle = bubbleBg;
      ctx.fillRect(bx - 4, by + 16, 5, 6);
      ctx.fillRect(bx - 6, by + 18, 2, 2);
    } else {
      ctx.fillStyle = bubbleBorder;
      ctx.fillRect(bx + bw, by + 15, 5, 8);
      ctx.fillRect(bx + bw + 5, by + 17, 2, 4);
      ctx.fillStyle = bubbleBg;
      ctx.fillRect(bx + bw - 1, by + 16, 5, 6);
      ctx.fillRect(bx + bw + 4, by + 18, 2, 2);
    }

    // 4. 发言猫名牌胶囊（骑在气泡上沿，高对比深底亮字无粗描边糊字）
    const nameText = isHaru ? 'HARU · 银霜' : 'CHUYI · 金鬃';
    const nw = 68;
    const nx = isHaru ? bx + 6 : bx + bw - nw - 6;
    const ny = by - 9;
    ctx.fillStyle = nameBg;
    ctx.fillRect(nx, ny, nw, 11);
    ctx.strokeStyle = accent;
    ctx.strokeRect(nx + 0.5, ny + 0.5, nw - 1, 10);
    ctx.font = 'bold 7px "Microsoft YaHei", "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = nameFg;
    ctx.fillText(nameText, Math.round(nx + nw / 2), Math.round(ny + 5.5));

    // 5. 打字机对白文字（单行高清深墨色，9px 常规笔画在 480×270 像素画布下最锐利）
    const visibleText = getSkitVisibleText(state.skit);
    ctx.font = '9px "Microsoft YaHei", "Courier New", monospace';
    const measuredW = ctx.measureText(line.text).width;
    const textSize = measuredW > bw - 16 ? 8 : 9;
    ctx.font = `${textSize}px "Microsoft YaHei", "Courier New", monospace`;
    ctx.fillStyle = '#1E1512';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(visibleText, bx + 8, by + 8);

    // 6. 底行进度圆点 + 轻提示 + [跳过] 像素热区按钮
    const total = state.skit.lines.length;
    for (let i = 0; i < total; i++) {
      ctx.fillStyle = i === state.skit.lineIndex ? bubbleBorder : '#BEB4AA';
      ctx.fillRect(bx + 8 + i * 7, by + 29, 4, 4);
    }
    const isTyping = state.skit.visibleChars < line.text.length;
    const tipText = isTyping ? '点击补全 [X]跳过' : '点击继续 [X]跳过';
    ctx.font = '7px "Microsoft YaHei", "Courier New", monospace';
    ctx.fillStyle = '#5A4D45';
    ctx.fillText(tipText, bx + 8 + total * 7 + 6, by + 26);

    // 跳过按钮（严格对齐 SKIT_SKIP_RECT，高对比无描边确保笔画清晰）
    const sk = SKIT_SKIP_RECT;
    ctx.fillStyle = '#2B1F20';
    ctx.fillRect(sk.x, sk.y, sk.w, sk.h);
    ctx.strokeStyle = accent;
    ctx.strokeRect(sk.x + 0.5, sk.y + 0.5, sk.w - 1, sk.h - 1);
    ctx.font = '7px "Microsoft YaHei", "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFF2C8';
    ctx.fillText('跳过 ×', Math.round(sk.x + sk.w / 2), Math.round(sk.y + sk.h / 2 + 0.5));

    ctx.restore();
  }
}

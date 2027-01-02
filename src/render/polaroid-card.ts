/**
 * 《喵星竞技场（Meow Arena）》双猫凯旋像素拍立得合照 PNG 导出器
 *
 * 视觉规格：
 * - 固定输出 800×960 竖版复古拍立得相纸（严格关闭双线性平滑 imageSmoothingEnabled = false）；
 * - 照片取景窗 640×480 为竞技场核心区（sx=80, sy=4, 320×240）的精确 2× 最近邻放大，
 *   完整框入窗户/天窗/挂画/挂钟与地毯舞台；
 * - 舞台中央渲染当前装备的双猫小窝装扮（48×40 精确 3× → 144×120）；
 * - 两侧渲染实时换肤 + 三槽整数像素配饰叠层（neck → face → head）的双猫精灵
 *   （48×48 精确 4× → 192×192），凯旋与衣橱模式摆出 Row 5 col 3/4 踩奶撒娇pose；
 * - 底部宽白相纸区展示胜场称号丝带铭牌、双猫穿搭铭牌（64×64 合成头像）、
 *   小窝装扮缩略徽章、模式/得分/评级或胜场纪念以及胶片日期戳与试玩水印。
 */

import { ARENA_THEMES } from '../game/arena';
import { CHUYI_SKINS, HARU_SKINS, NEST_DECORS, TITLE_DEFS } from '../game/meta';
import { TOYBOX_DEFS } from '../game/toybox';
import {
  formatAccessorySummary,
  formatFilmDateStamp,
  formatPolaroidDate,
  formatPolaroidFilename,
  getPolaroidStamp,
  POLAROID_FRAME_DEFS,
  POLAROID_HEIGHT,
  POLAROID_WIDTH,
  type PolaroidSnapshot,
} from '../game/polaroid';
import type { ArenaThemeId, CatId, EquippedAccessories, PolaroidFrameId } from '../game/types';
import { getSpriteAccessoryPlacements } from './accessory-anchors';
import { ITEM_RECTS, PROP_RECTS, type SpriteAssets } from './assets';
import type { SkinPaletteCache } from './skin-palette';

const FONT_STACK = '"Courier New", "Microsoft YaHei", "PingFang SC", monospace';

export interface PolaroidRenderDeps {
  assets: SpriteAssets;
  skinCache: SkinPaletteCache;
  getBackground: (theme: ArenaThemeId) => HTMLCanvasElement;
  versionLabel?: string;
}

/** 渲染带可选深色描边的锐利像素文字 */
function drawText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  size: number,
  align: CanvasTextAlign = 'left',
  weight: 'bold' | 'normal' = 'bold',
  strokeColor = '#171010',
  strokeWidth = 0,
): void {
  ctx.save();
  ctx.font = `${weight} ${size}px ${FONT_STACK}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
  ctx.lineJoin = 'round';
  if (strokeWidth > 0) {
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = strokeWidth;
    ctx.strokeText(text, Math.round(x), Math.round(y));
  }
  ctx.fillStyle = color;
  ctx.fillText(text, Math.round(x), Math.round(y));
  ctx.restore();
}

/** 截断过长文本避免相纸铭牌溢出 */
function clampLabel(text: string, maxChars: number): string {
  return text.length > maxChars ? `${text.slice(0, Math.max(1, maxChars - 1))}…` : text;
}

/** 手工 7×6 像素爱心贴纸 */
function drawPixelHeart(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  fill: string,
  hi: string,
  outline = '#2B151A',
): void {
  const rows = [
    '.XX.XX.',
    'XXXXXXX',
    'XXXXXXX',
    '.XXXXX.',
    '..XXX..',
    '...X...',
  ];
  // 深色描边层
  ctx.fillStyle = outline;
  for (let r = 0; r < rows.length; r++) {
    for (let c = 0; c < rows[r].length; c++) {
      if (rows[r][c] !== 'X') continue;
      ctx.fillRect(x + (c - 1) * scale, y + r * scale, scale, scale);
      ctx.fillRect(x + (c + 1) * scale, y + r * scale, scale, scale);
      ctx.fillRect(x + c * scale, y + (r - 1) * scale, scale, scale);
      ctx.fillRect(x + c * scale, y + (r + 1) * scale, scale, scale);
    }
  }
  // 主色填充
  ctx.fillStyle = fill;
  for (let r = 0; r < rows.length; r++) {
    for (let c = 0; c < rows[r].length; c++) {
      if (rows[r][c] === 'X') {
        ctx.fillRect(x + c * scale, y + r * scale, scale, scale);
      }
    }
  }
  // 高光点
  ctx.fillStyle = hi;
  ctx.fillRect(x + scale, y + scale, scale, scale);
  ctx.fillRect(x + 2 * scale, y + scale, scale, scale);
}

/** 手工 7×7 像素音符贴纸 ♪ */
function drawPixelNote(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  fill: string,
  outline = '#2A1B10',
): void {
  const rows = [
    '...XX..',
    '...XXX.',
    '...X.XX',
    '...X...',
    '.XXX...',
    'XXXX...',
    '.XX....',
  ];
  ctx.fillStyle = outline;
  for (let r = 0; r < rows.length; r++) {
    for (let c = 0; c < rows[r].length; c++) {
      if (rows[r][c] !== 'X') continue;
      ctx.fillRect(x + (c - 1) * scale, y + r * scale, scale, scale);
      ctx.fillRect(x + (c + 1) * scale, y + r * scale, scale, scale);
      ctx.fillRect(x + c * scale, y + (r - 1) * scale, scale, scale);
      ctx.fillRect(x + c * scale, y + (r + 1) * scale, scale, scale);
    }
  }
  ctx.fillStyle = fill;
  for (let r = 0; r < rows.length; r++) {
    for (let c = 0; c < rows[r].length; c++) {
      if (rows[r][c] === 'X') {
        ctx.fillRect(x + c * scale, y + r * scale, scale, scale);
      }
    }
  }
}

/** 手工像素四角闪光星 */
function drawPixelSparkle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  fill: string,
  hi = '#FFFFFF',
): void {
  const half = Math.floor(size / 2);
  ctx.fillStyle = fill;
  ctx.fillRect(cx - size * 2, cy - half, size * 4, size);
  ctx.fillRect(cx - half, cy - size * 2, size, size * 4);
  ctx.fillRect(cx - size, cy - size, size * 2, size * 2);
  ctx.fillStyle = hi;
  ctx.fillRect(cx - half, cy - half, size, size);
}

/** 绘制 48×48 离屏合成单猫帧（含换肤色板 + 三槽整数像素配饰，零漂移） */
function composeCatFrame48(
  catId: CatId,
  skinId: string,
  accessories: EquippedAccessories,
  row: number,
  col: number,
  facing: 1 | -1,
  assets: SpriteAssets,
  skinCache: SkinPaletteCache,
): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 48;
  c.height = 48;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  const baseSheet = catId === 'haru' ? assets.haruSheet : assets.chuyiSheet;
  const sheet = skinCache.getSheet(catId, skinId, baseSheet);
  const placements = getSpriteAccessoryPlacements(catId, row, col, accessories);

  ctx.save();
  if (facing === -1) {
    ctx.translate(48, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(sheet, col * 48, row * 48, 48, 48, 0, 0, 48, 48);
  for (const acc of placements) {
    ctx.drawImage(assets.accessoriesSheet, acc.iconIndex * 16, 0, 16, 16, acc.dx, acc.dy, 16, 16);
  }
  ctx.restore();
  return c;
}

/** 绘制顶部复古斜纹像素和纸胶带 */
function drawWashiTape(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  base: string,
  stripe: string,
): void {
  ctx.save();
  // 左右锯齿撕边
  ctx.fillStyle = 'rgba(20, 14, 16, 0.18)';
  ctx.fillRect(x + 2, y + 3, w - 4, h);
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = base;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = stripe;
  for (let sx = -h; sx < w + h; sx += 16) {
    for (let dy = 0; dy < h; dy++) {
      ctx.fillRect(x + sx + dy, y + dy, 6, 1);
    }
  }
  // 边缘高光
  ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.fillRect(x, y, w, 2);
  ctx.restore();
  ctx.strokeStyle = 'rgba(92, 66, 46, 0.32)';
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
}

/** 绘制像素桌面垫衬底（暖木色暗角点阵网格，凸显象牙白拍立得相纸） */
function drawBackdropDesk(ctx: CanvasRenderingContext2D, theme: ArenaThemeId): void {
  const palette: Record<ArenaThemeId, { a: string; b: string; dot: string }> = {
    living: { a: '#35261E', b: '#2A1D16', dot: '#4A3529' },
    balcony: { a: '#2F2130', b: '#241825', dot: '#473046' },
    study: { a: '#1B2235', b: '#131928', dot: '#2B3552' },
    greenhouse: { a: '#20322A', b: '#172620', dot: '#314B3F' },
    cafe: { a: '#2A1F1D', b: '#1F1715', dot: '#44322E' },
    onsen: { a: '#1E2D38', b: '#16222B', dot: '#2F4657' },
  };
  const pal = palette[theme] ?? palette.living;
  ctx.fillStyle = pal.a;
  ctx.fillRect(0, 0, POLAROID_WIDTH, POLAROID_HEIGHT);
  // 复古像素格纹桌布条带
  ctx.fillStyle = pal.b;
  for (let y = 0; y < POLAROID_HEIGHT; y += 32) {
    for (let x = 0; x < POLAROID_WIDTH; x += 32) {
      if (((x / 32) + (y / 32)) % 2 === 0) {
        ctx.fillRect(x, y, 32, 32);
      }
    }
  }
  ctx.fillStyle = pal.dot;
  for (let y = 8; y < POLAROID_HEIGHT; y += 32) {
    for (let x = 8; x < POLAROID_WIDTH; x += 32) {
      ctx.fillRect(x, y, 4, 4);
    }
  }
}

/** 绘制 7×7 整数像素巡礼主题小贴纸（sun/wave/moon/flower/mug/snow） */
function drawMiniThemeSticker(
  ctx: CanvasRenderingContext2D,
  kind: 0 | 1 | 2 | 3 | 4 | 5,
  x: number,
  y: number,
  s = 3,
): void {
  const maps: Record<0 | 1 | 2 | 3 | 4 | 5, { rows: string[]; palette: Record<string, string> }> = {
    // 客厅暖阳
    0: {
      rows: [
        '..Y.Y..',
        '.YYYYY.',
        'YYWWWYY',
        '.YWWWY.',
        'YYWWWYY',
        '.YYYYY.',
        '..Y.Y..',
      ],
      palette: { Y: '#FFB836', W: '#FFF7B8' },
    },
    // 阳台暮霞
    1: {
      rows: [
        '..OOO..',
        '.OPPPO.',
        '.PWWWP.',
        'BBBBBBB',
        'CCBBCCC',
        '.BBBBB.',
        '..CCC..',
      ],
      palette: { O: '#FF9E66', P: '#FF7088', W: '#FFE58F', B: '#4C2E54', C: '#875678' },
    },
    // 深夜书房星月
    2: {
      rows: [
        '..YYY..',
        '.YY...S',
        'YY.....',
        'YY..S..',
        'YY.....',
        '.YY....',
        '..YYYY.',
      ],
      palette: { Y: '#FFE57F', S: '#9CEBFF' },
    },
    // 温室山茶
    3: {
      rows: [
        '..PPP..',
        '.PPWPP.',
        'PPYWYPP',
        '.PPWPP.',
        '..PGP..',
        '.GGGGG.',
        '..G.G..',
      ],
      palette: { P: '#FF86A6', W: '#FFE0EA', Y: '#FFE066', G: '#5AD47A' },
    },
    // 雨夜咖啡
    4: {
      rows: [
        '.S..S..',
        '..S..S.',
        'CCCCCC.',
        'CWWWWCC',
        'CWWWWC.',
        '.CCCC..',
        '.BBBB..',
      ],
      palette: { S: '#D9F2FF', C: '#F2E5CF', W: '#B87442', B: '#7A4A28' },
    },
    // 晴雪温泉
    5: {
      rows: [
        '..W.W..',
        '.BWWWB.',
        'WWCCCWW',
        '.WWCWW.',
        'WWCCCWW',
        '.BWWWB.',
        '..W.W..',
      ],
      palette: { W: '#FFFFFF', B: '#8FD8FF', C: '#52C4E6' },
    },
  };
  const { rows, palette } = maps[kind];
  // 白色相纸贴纸衬底边（圆角像素轮廓）
  ctx.fillStyle = '#FFFFFF';
  for (let r = 0; r < rows.length; r++) {
    for (let c = 0; c < rows[r].length; c++) {
      if (rows[r][c] === '.') continue;
      ctx.fillRect(x + (c - 1) * s, y + r * s, s, s);
      ctx.fillRect(x + (c + 1) * s, y + r * s, s, s);
      ctx.fillRect(x + c * s, y + (r - 1) * s, s, s);
      ctx.fillRect(x + c * s, y + (r + 1) * s, s, s);
    }
  }
  for (let r = 0; r < rows.length; r++) {
    for (let c = 0; c < rows[r].length; c++) {
      const ch = rows[r][c];
      if (ch === '.') continue;
      ctx.fillStyle = palette[ch] ?? '#FFE066';
      ctx.fillRect(x + c * s, y + r * s, s, s);
    }
  }
}

/** 绘制拍立得「双倍幸运 ×2」或「6/6★ 巡礼」对称小徽章贴纸（整数像素） */
function drawPolaroidRibbonTag(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  w: number,
  h: number,
  bg: string,
  border: string,
  textColor: string,
): void {
  ctx.fillStyle = '#211033';
  ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
  ctx.fillStyle = bg;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = border;
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
  drawText(ctx, text, x + w / 2, y + Math.floor((h - 12) / 2), textColor, 12, 'center', 'bold', '#180B26', 2);
}

/** 绘制拍立得相纸特殊边框装饰（六界巡礼 / 双倍彩蛋 / 星辉典藏） */
function drawPolaroidFrameDecor(
  ctx: CanvasRenderingContext2D,
  frameId: PolaroidFrameId,
  stickersEnabled: boolean,
  cardX: number,
  cardY: number,
  cardW: number,
  cardH: number,
): void {
  const themeColors = ['#FFE066', '#FF8FA3', '#7FB8FF', '#75E68B', '#E8A65C', '#68E2F2'];

  if (frameId === 'tour_six' || frameId === 'tour_deluxe') {
    // 内环细金线框与六色琉璃珠边距
    ctx.strokeStyle = frameId === 'tour_deluxe' ? '#E0A834' : '#3C8DB5';
    ctx.lineWidth = 3;
    ctx.strokeRect(cardX + 12, cardY + 12, cardW - 24, cardH - 24);
    ctx.strokeStyle = frameId === 'tour_deluxe' ? 'rgba(217, 158, 255, 0.55)' : 'rgba(124, 238, 255, 0.55)';
    ctx.lineWidth = 1;
    ctx.strokeRect(cardX + 17, cardY + 17, cardW - 34, cardH - 34);
    // 左右两侧对称排列 6 颗主题色琉璃宝石
    for (let i = 0; i < 6; i++) {
      const gy = 148 + i * 64;
      const col = themeColors[i];
      ctx.fillStyle = '#24181C';
      ctx.fillRect(cardX + 18, gy - 2, 12, 12);
      ctx.fillRect(cardX + cardW - 30, gy - 2, 12, 12);
      ctx.fillStyle = col;
      ctx.fillRect(cardX + 20, gy, 8, 8);
      ctx.fillRect(cardX + cardW - 28, gy, 8, 8);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(cardX + 21, gy + 1, 2, 2);
      ctx.fillRect(cardX + cardW - 27, gy + 1, 2, 2);
    }
  } else if (frameId === 'double_egg') {
    // 紫晶鎏金波点双边框
    ctx.strokeStyle = '#9E4ED4';
    ctx.lineWidth = 4;
    ctx.strokeRect(cardX + 12, cardY + 12, cardW - 24, cardH - 24);
    ctx.strokeStyle = '#FFE082';
    ctx.lineWidth = 2;
    ctx.strokeRect(cardX + 17, cardY + 17, cardW - 34, cardH - 34);
    for (let x = cardX + 34; x < cardX + cardW - 34; x += 36) {
      const col = ((x / 36) | 0) % 2 === 0 ? '#FFE082' : '#D99EFF';
      ctx.fillStyle = col;
      ctx.fillRect(x, cardY + 21, 5, 5);
      ctx.fillRect(x, cardY + cardH - 26, 5, 5);
    }
  }

  // 典藏框上下镶嵌六色主题宝石与四角星芒
  if (frameId === 'tour_deluxe') {
    for (let i = 0; i < 6; i++) {
      const tx = cardX + 94 + i * 102;
      ctx.fillStyle = themeColors[i];
      ctx.fillRect(tx, cardY + 20, 8, 6);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(tx + 1, cardY + 21, 2, 2);
    }
    drawPixelSparkle(ctx, cardX + 34, cardY + 34, 3, '#FFE066');
    drawPixelSparkle(ctx, cardX + cardW - 34, cardY + 34, 3, '#7CEEFF');
    drawPixelSparkle(ctx, cardX + 34, cardY + cardH - 34, 3, '#D99EFF');
    drawPixelSparkle(ctx, cardX + cardW - 34, cardY + cardH - 34, 3, '#FFE066');
  }

  // 可开关的巡礼/双倍相纸贴纸（全部落于纯白边留白区，零压迫照片框与文字）
  if (!stickersEnabled) return;

  if (frameId === 'tour_six' || frameId === 'tour_deluxe') {
    // 六款迷你主题像素贴纸（s=2 → 14×14，精准贴合相纸白边四角与底部两侧）
    drawMiniThemeSticker(ctx, 0, cardX + 20, 84, 2);
    drawMiniThemeSticker(ctx, 1, cardX + cardW - 34, 84, 2);
    drawMiniThemeSticker(ctx, 2, cardX + 20, 536, 2);
    drawMiniThemeSticker(ctx, 3, cardX + cardW - 34, 536, 2);
    drawMiniThemeSticker(ctx, 4, cardX + 18, 864, 2);
    drawMiniThemeSticker(ctx, 5, cardX + cardW - 32, 864, 2);
  }
  if (frameId === 'tour_six') {
    drawPolaroidRibbonTag(ctx, '6/6★ TOUR', 80, 586, 98, 26, '#163B52', '#7CEEFF', '#E0FAFF');
    drawPolaroidRibbonTag(ctx, '巡礼纪念', 622, 586, 98, 26, '#2B2114', '#FFE066', '#FFF2B8');
  } else if (frameId === 'double_egg') {
    drawPolaroidRibbonTag(ctx, '×2 LUCKY', 80, 586, 98, 26, '#4B1F75', '#FFE082', '#FFE88A');
    drawPolaroidRibbonTag(ctx, '双倍彩蛋', 622, 586, 98, 26, '#3B1A5C', '#D99EFF', '#F2D9FF');
    drawPixelSparkle(ctx, cardX + 28, 72, 3, '#FFE082', '#FFFFFF');
    drawPixelSparkle(ctx, cardX + cardW - 28, 72, 3, '#D99EFF', '#FFFFFF');
  } else if (frameId === 'tour_deluxe') {
    drawPolaroidRibbonTag(ctx, '×2 LUCKY', 80, 586, 98, 26, '#4B1F75', '#FFE082', '#FFE88A');
    drawPolaroidRibbonTag(ctx, '6/6★ 巡礼', 622, 586, 98, 26, '#163B52', '#7CEEFF', '#E0FAFF');
  }
}

/** 绘制 800×960 高精细像素风双猫凯旋拍立得合照 Canvas */
export function renderPolaroidCanvas(
  snapshot: PolaroidSnapshot,
  deps: PolaroidRenderDeps,
): HTMLCanvasElement {
  const { assets, skinCache, getBackground, versionLabel = 'v0.53' } = deps;
  const canvas = document.createElement('canvas');
  canvas.width = POLAROID_WIDTH;
  canvas.height = POLAROID_HEIGHT;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  const themeDef = ARENA_THEMES[snapshot.arenaTheme] ?? ARENA_THEMES.living;
  const nestDef = NEST_DECORS[snapshot.nestDecor] ?? NEST_DECORS.default;
  const titleDef = TITLE_DEFS[snapshot.equippedTitle] ?? TITLE_DEFS.newcomer;
  const frameDef = POLAROID_FRAME_DEFS[snapshot.polaroidFrame] ?? POLAROID_FRAME_DEFS.classic;
  const stamp = getPolaroidStamp(snapshot);

  // 1. 像素桌面格纹衬底
  drawBackdropDesk(ctx, snapshot.arenaTheme);

  // 2. 拍立得相纸本体（按边框样式切换暖象牙白 / 巡礼冰雪白 / 紫晶星辉纸色）
  const cardX = 40;
  const cardY = 44;
  const cardW = 720;
  const cardH = 876;

  // 软硬双层像素投影
  ctx.fillStyle = 'rgba(10, 6, 8, 0.36)';
  ctx.fillRect(cardX + 14, cardY + 14, cardW, cardH);
  ctx.fillStyle = 'rgba(10, 6, 8, 0.56)';
  ctx.fillRect(cardX + 8, cardY + 8, cardW, cardH);

  // 相纸深色像素外框 + 边框主色 + 纸面 + 内缘高光
  ctx.fillStyle = frameDef.id === 'classic' ? '#2B201A' : frameDef.borderColor;
  ctx.fillRect(cardX - 4, cardY - 4, cardW + 8, cardH + 8);
  ctx.fillStyle = frameDef.paperBg;
  ctx.fillRect(cardX, cardY, cardW, cardH);
  ctx.fillStyle = '#FFFBF2';
  ctx.fillRect(cardX + 4, cardY + 4, cardW - 8, 4);
  ctx.fillRect(cardX + 4, cardY + 4, 4, cardH - 8);
  ctx.fillStyle = frameDef.id === 'classic' ? '#E6DAC4' : frameDef.accentColor;
  ctx.fillRect(cardX + 4, cardY + cardH - 8, cardW - 8, 4);
  ctx.fillRect(cardX + cardW - 8, cardY + 4, 4, cardH - 8);

  // 细微相纸纤维噪点点缀
  ctx.fillStyle = 'rgba(182, 160, 130, 0.14)';
  for (let i = 0; i < 64; i++) {
    const px = cardX + 12 + ((i * 97) % (cardW - 24));
    const py = cardY + 16 + ((i * 151) % (cardH - 32));
    ctx.fillRect(px, py, 2, 2);
  }

  // 顶部复古像素和纸胶带（特殊相纸框同步显示专属胶带配色与印字）
  const tapeColors =
    frameDef.id !== 'classic'
      ? { base: frameDef.tapeBase, stripe: frameDef.tapeStripe }
      : snapshot.victory
        ? { base: 'rgba(255, 214, 102, 0.88)', stripe: 'rgba(242, 152, 72, 0.55)' }
        : { base: frameDef.tapeBase, stripe: frameDef.tapeStripe };
  drawWashiTape(ctx, 300, 22, 200, 34, tapeColors.base, tapeColors.stripe);
  if (frameDef.id !== 'classic') {
    const tapeLabel =
      frameDef.id === 'tour_six'
        ? '6/6★ TOUR EDITION'
        : frameDef.id === 'double_egg'
          ? '×2 LUCKY EDITION'
          : '★ DELUXE EDITION ★';
    drawText(ctx, tapeLabel, 400, 31, '#261816', 13, 'center', 'bold', 'rgba(255,255,255,0.65)', 2);
  }

  // 3. 核心取景照片框（640×480 = 320×240 精确 2× 最近邻整数放大）
  const photoX = 80;
  const photoY = 82;
  const photoW = 640;
  const photoH = 480;

  ctx.fillStyle = '#2A1F1B';
  ctx.fillRect(photoX - 4, photoY - 4, photoW + 8, photoH + 8);
  ctx.fillStyle = '#D9CBB4';
  ctx.fillRect(photoX - 2, photoY - 2, photoW + 4, photoH + 4);

  const bg = getBackground(snapshot.arenaTheme);
  ctx.save();
  ctx.beginPath();
  ctx.rect(photoX, photoY, photoW, photoH);
  ctx.clip();

  // 取背景中间 320×240 核心舞台区域（完整含窗户/天窗/挂画/挂钟与地毯）
  ctx.drawImage(bg, 80, 4, 320, 240, photoX, photoY, photoW, photoH);

  // 轻微暖胶片氛围光（凯旋加金曦，日常柔暖，保持像素色块透亮）
  ctx.fillStyle = snapshot.victory
    ? 'rgba(255, 232, 172, 0.08)'
    : 'rgba(255, 244, 220, 0.04)';
  ctx.fillRect(photoX, photoY, photoW, photoH);

  // 3.1 照片角落微景装饰（地面投影 + 滚球毛线球 + 小鱼干/罐头/猫薄荷）
  const floorBaseY = photoY + 372;
  // 中心小窝稳稳落地于地毯中央（48×40 精确 3× → 144×120，底部与猫脚齐平零悬浮）
  const nestDrawX = photoX + 320 - 72;
  const nestDrawY = floorBaseY - 94;
  ctx.fillStyle = 'rgba(18, 12, 16, 0.28)';
  ctx.beginPath();
  ctx.ellipse(photoX + 320, floorBaseY + 20, 68, 15, 0, 0, Math.PI * 2);
  ctx.fill();
  if (nestDef.id === 'star_rug') {
    ctx.fillStyle = 'rgba(255, 226, 132, 0.22)';
    ctx.beginPath();
    ctx.ellipse(photoX + 320 + 48, nestDrawY + 42, 36, 26, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (nestDef.id === 'fish_crown') {
    ctx.fillStyle = 'rgba(255, 230, 128, 0.26)';
    ctx.beginPath();
    ctx.ellipse(photoX + 320, nestDrawY + 78, 76, 32, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (nestDef.id === 'ribbon_cushion') {
    ctx.fillStyle = 'rgba(255, 160, 170, 0.16)';
    ctx.beginPath();
    ctx.ellipse(photoX + 320, nestDrawY + 78, 72, 26, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (nestDef.id === 'cafe_nook') {
    ctx.fillStyle = 'rgba(255, 206, 124, 0.24)';
    ctx.beginPath();
    ctx.ellipse(photoX + 320 + 48, nestDrawY + 42, 42, 30, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (nestDef.id === 'onsen_nook') {
    ctx.fillStyle = 'rgba(255, 208, 128, 0.24)';
    ctx.beginPath();
    ctx.ellipse(photoX + 320 + 48, nestDrawY + 38, 40, 28, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(110, 224, 240, 0.16)';
    ctx.beginPath();
    ctx.ellipse(photoX + 320 - 44, nestDrawY + 56, 30, 18, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.drawImage(
    assets.nestDecorSheet,
    nestDef.frameIndex * 48,
    0,
    48,
    40,
    nestDrawX,
    nestDrawY,
    144,
    120,
  );

  // 地面小道具摆拍：左侧滚球毛线球（20×20 → 40×40），前景小鱼干 / 罐头 / 猫薄荷（16×16 → 32×32）
  ctx.fillStyle = 'rgba(18, 12, 16, 0.26)';
  ctx.beginPath();
  ctx.ellipse(photoX + 62, floorBaseY + 34, 18, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.drawImage(
    assets.propsSheet,
    PROP_RECTS.yarnProp.x,
    PROP_RECTS.yarnProp.y,
    PROP_RECTS.yarnProp.w,
    PROP_RECTS.yarnProp.h,
    photoX + 42,
    floorBaseY + 2,
    40,
    40,
  );

  ctx.fillStyle = 'rgba(18, 12, 16, 0.25)';
  ctx.beginPath();
  ctx.ellipse(photoX + 320, floorBaseY + 46, 17, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.drawImage(
    assets.itemsSheet,
    ITEM_RECTS.can.x,
    ITEM_RECTS.can.y,
    ITEM_RECTS.can.w,
    ITEM_RECTS.can.h,
    photoX + 304,
    floorBaseY + 18,
    32,
    32,
  );

  ctx.drawImage(
    assets.itemsSheet,
    ITEM_RECTS.fish.x,
    ITEM_RECTS.fish.y,
    ITEM_RECTS.fish.w,
    ITEM_RECTS.fish.h,
    photoX + 556,
    floorBaseY + 14,
    32,
    32,
  );
  ctx.drawImage(
    assets.itemsSheet,
    ITEM_RECTS.catnip.x,
    ITEM_RECTS.catnip.y,
    ITEM_RECTS.catnip.w,
    ITEM_RECTS.catnip.h,
    photoX + 586,
    floorBaseY - 2,
    32,
    32,
  );

  // 3.2 双猫合照主体（48×48 精确 4× 放大 → 192×192，拉开间距避免与小窝台灯/旗杆重叠）
  const catRow = snapshot.pose === 'victory' ? 5 : 0;
  const haruCol = snapshot.pose === 'victory' ? 3 : 0;
  const chuyiCol = snapshot.pose === 'victory' ? 4 : 0;

  const haruCenterX = photoX + 168;
  const chuyiCenterX = photoX + 472;
  const catFootY = floorBaseY + 28;

  // 双猫地面椭圆投影
  ctx.fillStyle = 'rgba(18, 12, 16, 0.34)';
  ctx.beginPath();
  ctx.ellipse(haruCenterX, catFootY + 2, 54, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(chuyiCenterX, catFootY + 2, 58, 16, 0, 0, Math.PI * 2);
  ctx.fill();

  const haruFrame = composeCatFrame48(
    'haru',
    snapshot.haruSkin,
    snapshot.haruAccessories,
    catRow,
    haruCol,
    1,
    assets,
    skinCache,
  );
  const chuyiFrame = composeCatFrame48(
    'chuyi',
    snapshot.chuyiSkin,
    snapshot.chuyiAccessories,
    catRow,
    chuyiCol,
    -1,
    assets,
    skinCache,
  );
  ctx.drawImage(haruFrame, 0, 0, 48, 48, haruCenterX - 96, catFootY - 168, 192, 192);
  ctx.drawImage(chuyiFrame, 0, 0, 48, 48, chuyiCenterX - 96, catFootY - 168, 192, 192);

  // 3.3 玩具箱悬浮陈列木架（仅在玩家摆出了至少 1 件纪念品时呈现，32×32 精确 2× → 64×64）
  const displayedToys = (snapshot.displayedToybox ?? []).filter((id) => Boolean(TOYBOX_DEFS[id])).slice(0, 3);
  if (displayedToys.length > 0) {
    const slotStep = 68;
    const shelfW = displayedToys.length * slotStep + 16;
    const shelfX = Math.round(photoX + 320 - shelfW / 2);
    const shelfY = photoY + 230;
    // 墙面投影与木托架
    ctx.fillStyle = 'rgba(20, 12, 16, 0.34)';
    ctx.fillRect(shelfX + 4, shelfY + 6, shelfW, 12);
    ctx.fillRect(shelfX + 18, shelfY + 12, 8, 12);
    ctx.fillRect(shelfX + shelfW - 26, shelfY + 12, 8, 12);
    // 黄铜支撑角码
    ctx.fillStyle = '#996A22';
    ctx.fillRect(shelfX + 16, shelfY + 10, 8, 11);
    ctx.fillRect(shelfX + shelfW - 24, shelfY + 10, 8, 11);
    ctx.fillStyle = '#FFE082';
    ctx.fillRect(shelfX + 18, shelfY + 10, 4, 8);
    ctx.fillRect(shelfX + shelfW - 22, shelfY + 10, 4, 8);
    // 胡桃木厚搁板（三层像素倒角）
    ctx.fillStyle = '#2B1912';
    ctx.fillRect(shelfX - 2, shelfY - 2, shelfW + 4, 14);
    ctx.fillStyle = '#734427';
    ctx.fillRect(shelfX, shelfY, shelfW, 10);
    ctx.fillStyle = '#B57949';
    ctx.fillRect(shelfX, shelfY, shelfW, 3);
    ctx.fillStyle = '#4A2B18';
    ctx.fillRect(shelfX, shelfY + 8, shelfW, 2);

    // 逐件摆上纪念品（严格 2× 最近邻无模糊放大）
    for (let i = 0; i < displayedToys.length; i++) {
      const def = TOYBOX_DEFS[displayedToys[i]];
      const tx = shelfX + 10 + i * slotStep;
      const ty = shelfY - 60;
      // 柔和贴架小椭圆影
      ctx.fillStyle = 'rgba(20, 12, 16, 0.25)';
      ctx.beginPath();
      ctx.ellipse(tx + 32, shelfY - 1, 20, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.drawImage(
        assets.toyboxSheet,
        def.iconIndex * 32,
        0,
        32,
        32,
        tx,
        ty,
        64,
        64,
      );
    }
  }

  // 3.4 情绪像素贴纸与双猫合体共鸣星辉（错开木架、旗杆、台灯与猫耳）
  if (snapshot.pose === 'victory') {
    drawPixelHeart(ctx, photoX + 302, displayedToys.length > 0 ? photoY + 120 : photoY + 148, 5, '#FF7C9C', '#FFD0DE');
    drawPixelNote(ctx, photoX + 106, photoY + 158, 4, '#FFE27A');
    drawPixelNote(ctx, photoX + 516, photoY + 154, 4, '#FFE27A');
    drawPixelSparkle(ctx, photoX + 66, photoY + 196, 4, '#8CF2FF');
    drawPixelSparkle(ctx, photoX + 572, photoY + 194, 4, '#FFE082');
    drawPixelSparkle(ctx, photoX + 320, displayedToys.length > 0 ? photoY + 88 : photoY + 108, 4, '#FFE88A');
  } else {
    drawPixelSparkle(ctx, photoX + 320, displayedToys.length > 0 ? photoY + 124 : photoY + 152, 4, '#9DC4EB');
  }

  // 双猫合体徽章悬停于上方墙面正中（24×24 → 48×48）
  ctx.drawImage(assets.duoEmblem, 0, 0, 24, 24, photoX + 320 - 24, photoY + 24, 48, 48);

  // 照片底部柔和暗角衬托胶片时间戳
  const botGrad = ctx.createLinearGradient(0, photoY + photoH - 64, 0, photoY + photoH);
  botGrad.addColorStop(0, 'rgba(18, 12, 16, 0)');
  botGrad.addColorStop(1, 'rgba(18, 12, 16, 0.42)');
  ctx.fillStyle = botGrad;
  ctx.fillRect(photoX, photoY + photoH - 64, photoW, 64);

  // 左下胶片橙红日期戳（经典胶片相机质感）
  const filmStamp = formatFilmDateStamp(snapshot.capturedAt);
  drawText(
    ctx,
    filmStamp,
    photoX + 18,
    photoY + photoH - 34,
    '#FFB156',
    18,
    'left',
    'bold',
    '#2E160A',
    3,
  );
  // 右下场景短标签
  drawText(
    ctx,
    themeDef.name,
    photoX + photoW - 18,
    photoY + photoH - 32,
    '#FFF5DF',
    15,
    'right',
    'bold',
    '#1A1210',
    3,
  );

  // 右上复古双线像素印章（凯旋 / 评级 / 合照室）
  const sx = photoX + photoW - 108;
  const sy = photoY + 12;
  ctx.fillStyle = 'rgba(20, 14, 18, 0.82)';
  ctx.fillRect(sx, sy, 94, 48);
  ctx.strokeStyle = stamp.color;
  ctx.lineWidth = 3;
  ctx.strokeRect(sx + 2, sy + 2, 90, 44);
  ctx.strokeStyle = 'rgba(255, 250, 232, 0.45)';
  ctx.lineWidth = 1;
  ctx.strokeRect(sx + 6, sy + 6, 82, 36);
  drawText(ctx, stamp.top, sx + 47, sy + 8, stamp.color, 12, 'center', 'bold', '#120C0C', 0);
  drawText(ctx, stamp.bottom, sx + 47, sy + 23, '#FFF7E4', 20, 'center', 'bold', '#120C0C', 2);

  ctx.restore();

  // 4. 拍立得底部宽白相纸纪念区（y=568..912）
  const paperCenter = POLAROID_WIDTH / 2;

  // 4.1 胜场称号丝带铭牌
  const ribbonText = `称号「${titleDef.name}」`;
  const ribbonW = Math.min(390, Math.max(220, ribbonText.length * 22 + 54));
  const ribbonH = 34;
  const ribbonX = Math.round(paperCenter - ribbonW / 2);
  const ribbonY = 582;
  ctx.fillStyle = '#2A1E18';
  ctx.fillRect(ribbonX - 2, ribbonY - 2, ribbonW + 4, ribbonH + 4);
  ctx.fillStyle = '#332520';
  ctx.fillRect(ribbonX, ribbonY, ribbonW, ribbonH);
  ctx.strokeStyle = titleDef.accentColor;
  ctx.lineWidth = 2;
  ctx.strokeRect(ribbonX + 2, ribbonY + 2, ribbonW - 4, ribbonH - 4);
  // 两侧像素菱星饰点
  ctx.fillStyle = titleDef.accentColor;
  ctx.fillRect(ribbonX + 10, ribbonY + 14, 6, 6);
  ctx.fillRect(ribbonX + ribbonW - 16, ribbonY + 14, 6, 6);
  drawText(
    ctx,
    ribbonText,
    paperCenter,
    ribbonY + 8,
    titleDef.accentColor,
    17,
    'center',
    'bold',
    '#150F0C',
    0,
  );

  // 4.2 拍立得主标题（手写感暖墨字色）
  const captionTitle =
    snapshot.kind === 'portrait'
      ? 'Haru & Chuyi · 今日小窝合照'
      : snapshot.victory
        ? snapshot.mode === 'boss_rush'
          ? '六冠制霸 · 凯旋合影!'
          : snapshot.mode === 'daily'
            ? '每日种子 · 凯旋合影!'
            : '十波守护 · 凯旋合影!'
        : `Haru & Chuyi · ${snapshot.modeName ?? '竞技场'}留念`;
  drawText(ctx, captionTitle, paperCenter, 628, '#2C201A', 26, 'center', 'bold', '', 0);

  // 细像素虚线分隔
  ctx.fillStyle = '#D5C6AE';
  for (let dx = 80; dx < POLAROID_WIDTH - 80; dx += 12) {
    ctx.fillRect(dx, 668, 6, 2);
  }

  // 4.3 双猫穿搭铭牌并排两格（严格 64×64 换肤+三槽配饰合成头像）
  const drawOutfitCard = (
    catId: CatId,
    skinId: string,
    accessories: EquippedAccessories,
    cx: number,
    cy: number,
    accent: string,
  ) => {
    const cardBoxW = 308;
    const cardBoxH = 86;
    ctx.fillStyle = '#EDE4D3';
    ctx.fillRect(cx, cy, cardBoxW, cardBoxH);
    ctx.strokeStyle = '#C9B79C';
    ctx.lineWidth = 2;
    ctx.strokeRect(cx + 1, cy + 1, cardBoxW - 2, cardBoxH - 2);
    // 顶部细色条
    ctx.fillStyle = accent;
    ctx.fillRect(cx + 2, cy + 2, cardBoxW - 4, 4);

    // 头像框
    ctx.fillStyle = '#2B201A';
    ctx.fillRect(cx + 10, cy + 12, 68, 68);
    ctx.fillStyle = '#3B2F2B';
    ctx.fillRect(cx + 12, cy + 14, 64, 64);
    const baseImg = catId === 'haru' ? assets.haruPortrait : assets.chuyiPortrait;
    const portCanvas = skinCache.getComposedPortraitCanvas(
      catId,
      skinId,
      baseImg,
      assets.accessoriesPortraitSheet,
      accessories,
    );
    ctx.drawImage(portCanvas, cx + 12, cy + 14, 64, 64);

    const catName = catId === 'haru' ? 'Haru' : 'Chuyi';
    const skinName =
      catId === 'haru'
        ? (HARU_SKINS[skinId as keyof typeof HARU_SKINS]?.name ?? '经典')
        : (CHUYI_SKINS[skinId as keyof typeof CHUYI_SKINS]?.name ?? '经典');
    const accSummary = clampLabel(formatAccessorySummary(accessories), 22);

    drawText(ctx, catName, cx + 88, cy + 14, '#2A1E18', 18, 'left', 'bold', '', 0);
    drawText(ctx, skinName, cx + 88, cy + 37, '#6F5844', 13, 'left', 'bold', '', 0);
    drawText(ctx, accSummary, cx + 88, cy + 58, '#8B6E52', 11, 'left', 'normal', '', 0);
  };

  drawOutfitCard('haru', snapshot.haruSkin, snapshot.haruAccessories, 80, 684, '#6A9ED4');
  drawOutfitCard('chuyi', snapshot.chuyiSkin, snapshot.chuyiAccessories, 412, 684, '#D98E3F');

  // 4.4 小窝装扮缩略徽章 + 战绩/胜场纪念胶囊行
  const metaBarY = 786;
  ctx.fillStyle = '#ECE2D0';
  ctx.fillRect(80, metaBarY, 640, 56);
  ctx.strokeStyle = '#C9B79C';
  ctx.lineWidth = 2;
  ctx.strokeRect(81, metaBarY + 1, 638, 54);

  // 左侧：小窝装扮（48×40 原生整数 1× 展示）
  ctx.fillStyle = '#3B2F2B';
  ctx.fillRect(92, metaBarY + 6, 52, 44);
  ctx.drawImage(
    assets.nestDecorSheet,
    nestDef.frameIndex * 48,
    0,
    48,
    40,
    94,
    metaBarY + 8,
    48,
    40,
  );
  drawText(ctx, '双猫小窝', 154, metaBarY + 10, '#7E664E', 12, 'left', 'normal', '', 0);
  drawText(ctx, nestDef.name, 154, metaBarY + 28, '#2E211A', 16, 'left', 'bold', '', 0);

  // 竖分隔线
  ctx.fillStyle = '#C9B79C';
  ctx.fillRect(360, metaBarY + 10, 2, 36);

  // 右侧：战报数据 或 衣橱累计胜场
  if (snapshot.kind === 'battle') {
    const waveLabel =
      (snapshot.maxWaves ?? 0) > 0
        ? `${Math.min(snapshot.wave ?? 1, snapshot.maxWaves ?? 1)}/${snapshot.maxWaves}`
        : `W${snapshot.wave ?? 1}`;
    const lineTop = `${snapshot.modeName ?? '挑战'} · 进度 ${waveLabel}${snapshot.dailySeedCode ? ` · ${snapshot.dailySeedCode}` : ''}`;
    const lineBot = `得分 ${snapshot.score ?? 0}  ·  用时 ${snapshot.formattedDuration ?? '--:--'}  ·  评级 ${snapshot.rank ?? '-'}`;
    drawText(ctx, lineTop, 378, metaBarY + 10, '#7E664E', 12, 'left', 'bold', '', 0);
    drawText(ctx, lineBot, 378, metaBarY + 29, '#2E211A', 15, 'left', 'bold', '', 0);
  } else {
    drawText(ctx, '竞技场主题 / 荣耀胜场', 378, metaBarY + 10, '#7E664E', 12, 'left', 'normal', '', 0);
    drawText(
      ctx,
      `${themeDef.name}  ·  累计胜场 ${snapshot.totalWins}`,
      378,
      metaBarY + 29,
      '#2E211A',
      16,
      'left',
      'bold',
      '',
      0,
    );
  }

  // 4.5 底部水印与拍摄日期
  const dateText = formatPolaroidDate(snapshot.capturedAt);
  const footRight = dateText
    ? `MEOW ARENA · ${versionLabel} · ${dateText}`
    : `MEOW ARENA · ${versionLabel} · Fine Pixel Art`;
  drawText(
    ctx,
    'https://ocgn.github.io/meow-arena/',
    80,
    866,
    '#8A745D',
    13,
    'left',
    'normal',
    '',
    0,
  );
  drawText(ctx, footRight, 720, 866, '#6F5B48', 13, 'right', 'bold', '', 0);

  // 5. 巡礼/双倍彩蛋特殊相纸边框宝石边与像素小贴纸（最后一层确保压边锐利清晰）
  drawPolaroidFrameDecor(
    ctx,
    frameDef.id,
    Boolean(snapshot.polaroidStickers),
    cardX,
    cardY,
    cardW,
    cardH,
  );

  return canvas;
}

/** 触发浏览器下载拍立得合照 PNG，返回是否成功发起下载及文件名 */
export function downloadPolaroidPng(
  canvas: HTMLCanvasElement,
  snapshot: PolaroidSnapshot,
): Promise<{ ok: boolean; filename: string }> {
  const filename = formatPolaroidFilename(snapshot);
  return new Promise((resolve) => {
    const triggerDownload = (url: string, revoke: boolean) => {
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      if (revoke) {
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
      resolve({ ok: true, filename });
    };

    try {
      if (typeof canvas.toBlob === 'function') {
        canvas.toBlob((blob) => {
          if (!blob) {
            triggerDownload(canvas.toDataURL('image/png'), false);
            return;
          }
          triggerDownload(URL.createObjectURL(blob), true);
        }, 'image/png');
      } else {
        triggerDownload(canvas.toDataURL('image/png'), false);
      }
    } catch {
      resolve({ ok: false, filename });
    }
  });
}

/**
 * 预烘焙 480×270 多主题竞技场像素背景离屏 Canvas
 * 支持六套高精细像素风主题：
 * - living（午后客厅）：奶杏条纹壁纸、阳光窗户、猫爪挂画、橡木地板与红陶地毯
 * - balcony（暮光阳台）：Bayer 抖动晚霞渐变、城市剪影、铁艺护栏、盆栽、赤陶方砖与青灰户外垫
 * - study（深夜书房）：深蓝护墙板、月夜格窗、满排精装书架、星图挂画、胡桃木地板与宝蓝金纹地毯
 * - greenhouse（暖阳温室）：维多利亚拱形玻璃天窗、石质花房护墙、园艺浇水壶与幼苗架、青苔石灰石棋盘砖与草木金纹地毯
 * - cafe（雨夜咖啡）：深墨绿咖啡馆壁纸、三扇雨夜橱窗、复古黄铜吊灯与黑板菜单、温润胡桃木地板与冷灰蓝咖啡徽记地毯
 * - onsen（晴雪温泉）：晴雪远山雪帽与松林剪影、竹垣与石灯笼、碧蓝露天汤池与柚子暖帘、温润桧木露台地板与藏青波纹温泉垫
 */

import { ARENA_DECOR } from '../game/arena';
import { ARENA_BOUNDS, type ArenaThemeId, CANVAS_HEIGHT, CANVAS_WIDTH } from '../game/types';

/** 4×4 Bayer 有序抖动阈值矩阵，用于天空与光影的细腻像素渐变 */
const BAYER4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
] as const;

/** 确定性微弱像素噪点，营造温暖手工木纹/陶砖肌理 */
function hash2D(x: number, y: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/** 绘制整数像素矩形 */
function px(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.floor(x), Math.floor(y), Math.floor(w), Math.floor(h));
}

/** 绘制带 2×2/4×4 有序抖动的竖向像素渐变色带 */
function drawDitheredSky(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  w: number,
  h: number,
  bands: readonly string[],
): void {
  const segCount = bands.length - 1;
  for (let y = 0; y < h; y++) {
    const t = (y / Math.max(1, h - 1)) * segCount;
    const idx = Math.min(segCount - 1, Math.floor(t));
    const frac = t - idx;
    const c0 = bands[idx];
    const c1 = bands[idx + 1];
    for (let x = 0; x < w; x++) {
      const thresh = BAYER4[y & 3][x & 3] / 16;
      ctx.fillStyle = frac > thresh ? c1 : c0;
      ctx.fillRect(x0 + x, y0 + y, 1, 1);
    }
  }
}

/** 绘制地板四周投影与真实边界暗线 */
function drawArenaBorderOverlay(ctx: CanvasRenderingContext2D, frameDark: string, frameTrim: string): void {
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = `rgba(20, 14, 18, ${0.28 - i * 0.04})`;
    ctx.fillRect(18, 64 + i, CANVAS_WIDTH - 36, 1);
  }
  px(ctx, 14, 60, 6, CANVAS_HEIGHT - 74, frameDark);
  px(ctx, 20, 60, 2, CANVAS_HEIGHT - 74, frameTrim);
  px(ctx, CANVAS_WIDTH - 20, 60, 6, CANVAS_HEIGHT - 74, frameDark);
  px(ctx, CANVAS_WIDTH - 22, 60, 2, CANVAS_HEIGHT - 74, frameTrim);
  px(ctx, 14, CANVAS_HEIGHT - 16, CANVAS_WIDTH - 28, 6, frameDark);
  px(ctx, 14, CANVAS_HEIGHT - 18, CANVAS_WIDTH - 28, 2, frameTrim);

  ctx.strokeStyle = 'rgba(24, 16, 18, 0.28)';
  ctx.lineWidth = 1;
  ctx.strokeRect(
    ARENA_BOUNDS.left - 0.5,
    ARENA_BOUNDS.top - 0.5,
    ARENA_BOUNDS.right - ARENA_BOUNDS.left + 1,
    ARENA_BOUNDS.bottom - ARENA_BOUNDS.top + 1,
  );
}

/** 绘制带两侧流苏与低对比纹样的客厅/阳台/书房中央地毯 */
function drawThemedRug(
  ctx: CanvasRenderingContext2D,
  outerCol: string,
  innerCol: string,
  goldCol: string,
  centerCol: string,
  patternCol: string,
  patternBaseCol: string,
  fringeCol: string,
  motif: 'paw' | 'wave' | 'star' | 'botanic' | 'coffee' | 'onsen',
): void {
  const { rug } = ARENA_DECOR;
  ctx.fillStyle = 'rgba(22, 14, 16, 0.25)';
  ctx.fillRect(rug.x + 2, rug.y + 3, rug.w, rug.h);
  for (let ry = rug.y + 4; ry < rug.y + rug.h - 4; ry += 5) {
    px(ctx, rug.x - 4, ry, 4, 2, fringeCol);
    px(ctx, rug.x + rug.w, ry, 4, 2, fringeCol);
  }
  px(ctx, rug.x, rug.y, rug.w, rug.h, outerCol);
  px(ctx, rug.x + 2, rug.y + 2, rug.w - 4, rug.h - 4, innerCol);
  px(ctx, rug.x + 6, rug.y + 6, rug.w - 12, rug.h - 12, goldCol);
  px(ctx, rug.x + 9, rug.y + 9, rug.w - 18, rug.h - 18, centerCol);

  for (let ry = rug.y + 12; ry < rug.y + rug.h - 12; ry++) {
    for (let rx = rug.x + 12; rx < rug.x + rug.w - 12; rx++) {
      const dx = Math.abs(((rx - rug.x) % 24) - 12);
      const dy = Math.abs(((ry - rug.y) % 24) - 12);
      if (motif === 'wave') {
        const wave = ((rx - rug.x) + Math.floor(Math.sin((ry - rug.y) * 0.26) * 4)) % 18;
        if (wave === 0 || wave === 1) {
          px(ctx, rx, ry, 1, 1, patternCol);
        } else if ((rx + ry) % 4 === 0) {
          px(ctx, rx, ry, 1, 1, patternBaseCol);
        }
      } else if (motif === 'star') {
        if ((dx === 0 && dy < 3) || (dy === 0 && dx < 3)) {
          px(ctx, rx, ry, 1, 1, patternCol);
        } else if ((rx + ry) % 4 === 0) {
          px(ctx, rx, ry, 1, 1, patternBaseCol);
        }
      } else if (motif === 'botanic') {
        if ((dx === dy && dx % 6 < 2) || (dx + dy === 12 && dy < 4)) {
          px(ctx, rx, ry, 1, 1, patternCol);
        } else if ((rx + ry) % 4 === 0) {
          px(ctx, rx, ry, 1, 1, patternBaseCol);
        }
      } else if (motif === 'coffee') {
        // 复古咖啡馆菱格与豆点暗纹
        if (dx + dy === 11 || (dx === 0 && dy === 0)) {
          px(ctx, rx, ry, 1, 1, patternCol);
        } else if ((rx + ry) % 4 === 0) {
          px(ctx, rx, ry, 1, 1, patternBaseCol);
        }
      } else if (motif === 'onsen') {
        // 日式温泉露台青海波纹暗纹
        const arc = Math.abs(dx) * 2 + dy;
        if (arc === 10 || arc === 15) {
          px(ctx, rx, ry, 1, 1, patternCol);
        } else if ((rx + ry) % 4 === 0) {
          px(ctx, rx, ry, 1, 1, patternBaseCol);
        }
      } else {
        if (dx + dy === 8 || dx + dy === 9) {
          px(ctx, rx, ry, 1, 1, patternCol);
        } else if ((rx + ry) % 4 === 0) {
          px(ctx, rx, ry, 1, 1, patternBaseCol);
        }
      }
    }
  }

  // 中央低调主题徽记
  const mx = rug.x + Math.floor(rug.w / 2);
  const my = rug.y + Math.floor(rug.h / 2);
  if (motif === 'star') {
    // 鎏金罗盘星芒 + 中心暗宝蓝核
    px(ctx, mx - 14, my - 1, 28, 3, goldCol);
    px(ctx, mx - 1, my - 11, 3, 22, goldCol);
    px(ctx, mx - 7, my - 6, 14, 12, goldCol);
    px(ctx, mx - 5, my - 4, 10, 8, centerCol);
    px(ctx, mx - 2, my - 2, 4, 4, goldCol);
  } else if (motif === 'botanic') {
    // 四叶幸运草与晨露金芯徽记
    px(ctx, mx - 1, my - 1, 2, 2, goldCol);
    px(ctx, mx - 6, my - 5, 5, 4, patternCol);
    px(ctx, mx + 1, my - 5, 5, 4, patternCol);
    px(ctx, mx - 6, my + 1, 5, 4, patternCol);
    px(ctx, mx + 1, my + 1, 5, 4, patternCol);
    px(ctx, mx - 5, my - 4, 3, 2, goldCol);
    px(ctx, mx + 2, my - 4, 3, 2, goldCol);
    px(ctx, mx - 5, my + 2, 3, 2, goldCol);
    px(ctx, mx + 2, my + 2, 3, 2, goldCol);
    px(ctx, mx - 1, my - 1, 2, 2, '#FFF2C2');
    px(ctx, mx, my + 5, 1, 5, goldCol);
    px(ctx, mx + 1, my + 8, 2, 2, goldCol);
  } else if (motif === 'coffee') {
    // 热气拿铁小咖啡杯与弯月蒸汽徽记
    px(ctx, mx - 8, my + 4, 16, 2, goldCol);
    px(ctx, mx - 6, my - 2, 11, 6, goldCol);
    px(ctx, mx - 4, my - 1, 7, 4, '#6E452E');
    px(ctx, mx - 2, my, 3, 2, '#F2E6D2');
    px(ctx, mx + 5, my - 1, 2, 4, goldCol);
    px(ctx, mx + 5, my, 1, 2, centerCol);
    px(ctx, mx - 3, my - 6, 1, 2, fringeCol);
    px(ctx, mx - 2, my - 8, 1, 2, fringeCol);
    px(ctx, mx + 1, my - 6, 1, 2, fringeCol);
    px(ctx, mx + 2, my - 8, 1, 2, fringeCol);
  } else if (motif === 'onsen') {
    // 温泉汤池波纹圆徽 + 三缕金色蒸汽丝 + 小金柚点缀
    px(ctx, mx - 9, my + 2, 18, 4, goldCol);
    px(ctx, mx - 7, my + 3, 14, 2, '#4BA6BA');
    px(ctx, mx - 5, my + 1, 10, 2, '#9CE8F6');
    px(ctx, mx - 1, my + 2, 2, 2, '#F2C238');
    // 三缕标志性对称温泉蒸汽曲线
    for (const ox of [-5, 0, 5]) {
      const hOff = ox === 0 ? -1 : 0;
      px(ctx, mx + ox, my - 2 + hOff, 1, 2, fringeCol);
      px(ctx, mx + ox - 1, my - 5 + hOff, 1, 3, fringeCol);
      px(ctx, mx + ox, my - 8 + hOff, 1, 3, fringeCol);
    }
  } else if (motif === 'wave') {
    // 落日与双海浪圆纹
    px(ctx, mx - 9, my - 7, 18, 14, goldCol);
    px(ctx, mx - 7, my - 5, 14, 10, '#C9705C');
    px(ctx, mx - 9, my + 1, 18, 2, fringeCol);
    px(ctx, mx - 7, my + 4, 14, 2, centerCol);
    px(ctx, mx - 5, my - 3, 4, 2, '#F4C983');
  } else {
    px(ctx, mx - 8, my - 4, 16, 12, goldCol);
    px(ctx, mx - 6, my - 2, 12, 8, innerCol);
    px(ctx, mx - 11, my - 10, 4, 4, goldCol);
    px(ctx, mx - 4, my - 14, 4, 4, goldCol);
    px(ctx, mx + 2, my - 14, 4, 4, goldCol);
    px(ctx, mx + 8, my - 10, 4, 4, goldCol);
  }
}

/** 主题 1：午后客厅（保留标志性暖阳居家像素风） */
function drawLivingBackground(ctx: CanvasRenderingContext2D): void {
  px(ctx, 0, 0, CANVAS_WIDTH, CANVAS_HEIGHT, '#2D201A');

  // 顶部奶杏竖条纹壁纸
  for (let x = 14; x < CANVAS_WIDTH - 14; x++) {
    const isStripe = Math.floor(x / 8) % 2 === 0;
    px(ctx, x, 6, 1, 40, isStripe ? '#EFE0C6' : '#E5D2B2');
  }
  px(ctx, 14, 4, CANVAS_WIDTH - 28, 3, '#A87D52');
  px(ctx, 14, 7, CANVAS_WIDTH - 28, 1, '#C99E70');

  // 墙裙与木质踢脚线
  px(ctx, 14, 44, CANVAS_WIDTH - 28, 16, '#8B6240');
  px(ctx, 14, 44, CANVAS_WIDTH - 28, 2, '#B6885E');
  px(ctx, 14, 58, CANVAS_WIDTH - 28, 3, '#63432B');
  px(ctx, 14, 61, CANVAS_WIDTH - 28, 3, '#3B281B');
  for (let x = 22; x < CANVAS_WIDTH - 22; x += 28) {
    px(ctx, x, 48, 20, 8, '#7A5436');
    px(ctx, x, 48, 20, 1, '#9E734E');
  }

  // 左侧阳光窗户（动态白云与窗框十字格在渲染层叠绘）
  const wx = 86;
  const wy = 10;
  px(ctx, wx - 3, wy - 2, 66, 36, '#6E4B30');
  px(ctx, wx, wy, 60, 30, '#8AD4F5');
  px(ctx, wx, wy + 12, 60, 18, '#B8ECFA');
  px(ctx, wx - 5, wy + 30, 70, 4, '#D9C0A0');
  px(ctx, wx - 5, wy + 33, 70, 2, '#8F6A47');
  // 木质窗帘顶杆（动态微风摆动窗帘在渲染层叠绘）
  px(ctx, wx - 11, wy - 3, 82, 2, '#5A3A24');
  px(ctx, wx - 10, wy - 3, 80, 1, '#8C623D');
  px(ctx, wx - 12, wy - 4, 2, 4, '#C99E70');
  px(ctx, wx + 70, wy - 4, 2, 4, '#C99E70');

  // 中右方像素猫爪挂画与挂钟表盘
  const fx = 286;
  const fy = 12;
  px(ctx, fx - 2, fy - 2, 34, 26, '#5A3A24');
  px(ctx, fx, fy, 30, 22, '#F8F0E0');
  px(ctx, fx + 2, fy + 2, 26, 18, '#B98C6A');
  px(ctx, fx + 12, fy + 11, 6, 5, '#FAF5EC');
  px(ctx, fx + 9, fy + 8, 2, 2, '#FAF5EC');
  px(ctx, fx + 12, fy + 6, 2, 2, '#FAF5EC');
  px(ctx, fx + 16, fy + 6, 2, 2, '#FAF5EC');
  px(ctx, fx + 19, fy + 8, 2, 2, '#FAF5EC');

  const cx = 362;
  const cy = 24;
  px(ctx, cx - 9, cy - 9, 18, 18, '#5C3B24');
  px(ctx, cx - 7, cy - 7, 14, 14, '#FAF5EC');
  px(ctx, cx, cy - 6, 1, 1, '#9A7C5E');
  px(ctx, cx, cy + 5, 1, 1, '#9A7C5E');
  px(ctx, cx - 6, cy, 1, 1, '#9A7C5E');
  px(ctx, cx + 5, cy, 1, 1, '#9A7C5E');

  // 暖橡木地板
  const plankH = 12;
  const floorPalette = ['#C89A68', '#C0915F', '#CE9F6E', '#BA8B59'];
  for (let y = 64; y < CANVAS_HEIGHT - 14; y++) {
    const row = Math.floor((y - 64) / plankH);
    const localY = (y - 64) % plankH;
    const offset = (row % 2) * 26;
    for (let x = 18; x < CANVAS_WIDTH - 18; x++) {
      const col = Math.floor((x + offset) / 52);
      const localX = (x + offset) % 52;
      let color = floorPalette[(row * 7 + col * 3) % floorPalette.length];
      if (localY === 0) color = '#9E7144';
      else if (localY === 1 && localX > 1 && localX < 50) color = '#DAB07E';
      else if (localX === 0) color = '#94683D';
      else if (localY % 4 === 2 && hash2D(x >> 2, y) > 0.72) color = '#B08050';
      px(ctx, x, y, 1, 1, color);
    }
  }

  drawArenaBorderOverlay(ctx, '#4E3422', '#7D5838');
  drawThemedRug(ctx, '#914338', '#B55B4B', '#E2C084', '#A94F41', '#C46C59', '#9E4639', '#EFE2C9', 'paw');

  // 斜射阳光光斑
  ctx.save();
  ctx.fillStyle = 'rgba(255, 240, 196, 0.13)';
  ctx.beginPath();
  ctx.moveTo(wx, 64);
  ctx.lineTo(wx + 60, 64);
  ctx.lineTo(wx + 126, 178);
  ctx.lineTo(wx + 48, 178);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 248, 220, 0.10)';
  ctx.beginPath();
  ctx.moveTo(wx + 14, 64);
  ctx.lineTo(wx + 42, 64);
  ctx.lineTo(wx + 94, 152);
  ctx.lineTo(wx + 62, 152);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** 主题 2：暮光阳台（晚霞渐变、屋顶剪影、铁艺护栏、赤陶砖与青灰户外垫） */
function drawBalconyBackground(ctx: CanvasRenderingContext2D): void {
  px(ctx, 0, 0, CANVAS_WIDTH, CANVAS_HEIGHT, '#241824');

  // 1. 开放式晚霞天空（4×4 Bayer 有序抖动）
  drawDitheredSky(ctx, 14, 6, CANVAS_WIDTH - 28, 38, [
    '#2F2854',
    '#5D3D6A',
    '#A4536A',
    '#DB7D5E',
    '#F5B472',
  ]);

  // 落日余晖圆盘（柔和双层像素太阳）
  const sunX = 114;
  const sunY = 34;
  ctx.fillStyle = 'rgba(255, 214, 138, 0.28)';
  ctx.beginPath();
  ctx.arc(sunX, sunY, 17, 0, Math.PI * 2);
  ctx.fill();
  px(ctx, sunX - 10, sunY - 6, 20, 12, '#FFE08A');
  px(ctx, sunX - 8, sunY - 8, 16, 16, '#FFE08A');
  px(ctx, sunX - 6, sunY - 6, 12, 12, '#FFF3C4');

  // 2. 远处屋顶与树梢剪影 + 暖黄灯火小窗
  const skyline = [
    { x: 14, w: 34, h: 14 },
    { x: 48, w: 22, h: 10 },
    { x: 70, w: 26, h: 7 },
    { x: 142, w: 30, h: 11 },
    { x: 172, w: 22, h: 17 },
    { x: 194, w: 38, h: 9 },
    { x: 232, w: 28, h: 14 },
    { x: 260, w: 46, h: 8 },
    { x: 306, w: 26, h: 16 },
    { x: 332, w: 36, h: 11 },
    { x: 368, w: 24, h: 19 },
    { x: 392, w: 34, h: 12 },
    { x: 426, w: 40, h: 15 },
  ];
  for (const b of skyline) {
    px(ctx, b.x, 44 - b.h, b.w, b.h, '#3A2842');
    px(ctx, b.x, 44 - b.h, b.w, 1, '#6C4359');
    for (let wy = 44 - b.h + 3; wy < 42; wy += 3) {
      for (let wx = b.x + 3; wx < b.x + b.w - 4; wx += 5) {
        if (hash2D(wx, wy) > 0.5) {
          px(ctx, wx, wy, 2, 2, wy >= 38 ? '#FFE8A0' : '#FFD37A');
        }
      }
    }
  }
  // 小型屋顶尖顶与松树剪影点缀
  px(ctx, 180, 23, 6, 4, '#3A2842');
  px(ctx, 182, 20, 2, 3, '#3A2842');
  px(ctx, 377, 21, 6, 4, '#3A2842');
  px(ctx, 379, 17, 2, 4, '#3A2842');

  // 3. 阳台石质矮墙与深青铁艺护栏（位于可走边界上方 y=42..64）
  px(ctx, 14, 42, CANVAS_WIDTH - 28, 3, '#4B5B66');
  px(ctx, 14, 42, CANVAS_WIDTH - 28, 1, '#849BA3');
  for (let x = 22; x < CANVAS_WIDTH - 22; x += 12) {
    px(ctx, x, 45, 2, 13, '#323E48');
    // 铁艺菱形花纹
    if (x + 6 < CANVAS_WIDTH - 22) {
      px(ctx, x + 5, 49, 2, 2, '#536873');
      px(ctx, x + 4, 51, 1, 2, '#41525C');
      px(ctx, x + 7, 51, 1, 2, '#41525C');
      px(ctx, x + 5, 53, 2, 2, '#536873');
    }
  }
  // 下缘石墩台基
  px(ctx, 14, 57, CANVAS_WIDTH - 28, 4, '#7E6568');
  px(ctx, 14, 57, CANVAS_WIDTH - 28, 1, '#A68884');
  px(ctx, 14, 61, CANVAS_WIDTH - 28, 3, '#4C363C');

  // 两侧石柱与赤陶花盆绿植
  for (const pillarX of [14, CANVAS_WIDTH - 32]) {
    px(ctx, pillarX, 12, 18, 52, '#6A535B');
    px(ctx, pillarX + 2, 14, 14, 46, '#7E656B');
    px(ctx, pillarX - 1, 10, 20, 4, '#9E8281');
    px(ctx, pillarX, 14, 3, 46, '#9B7F80');
  }
  for (const potX of [36, 426]) {
    // 陶土花盆
    px(ctx, potX + 2, 50, 14, 10, '#B05D46');
    px(ctx, potX, 48, 18, 3, '#C97257');
    px(ctx, potX + 2, 50, 3, 9, '#D88A6F');
    px(ctx, potX + 12, 50, 4, 9, '#7E3D2E');
    // 龟背竹/蕨类叶片（4 层绿阶）
    px(ctx, potX + 4, 38, 10, 10, '#2F5C44');
    px(ctx, potX + 1, 41, 6, 5, '#467D58');
    px(ctx, potX + 11, 40, 6, 6, '#467D58');
    px(ctx, potX + 5, 34, 8, 6, '#5D9B66');
    px(ctx, potX + 6, 35, 3, 2, '#8CC47E');
    px(ctx, potX + 12, 41, 2, 2, '#7AB372');
  }

  // 4. 悬挂串灯电线（发光暖灯泡在渲染层按相位闪烁）
  ctx.fillStyle = '#2B222F';
  for (let x = 28; x <= CANVAS_WIDTH - 28; x++) {
    const t = ((x - 28) % 106) / 106;
    const sag = Math.sin(t * Math.PI) * 10;
    ctx.fillRect(x, Math.round(9 + sag), 1, 1);
  }

  // 5. 地中海风赤陶方砖地板
  const tileW = 24;
  const tileH = 16;
  const tilePalette = ['#B56D54', '#AA634B', '#BD765B', '#A05B45'];
  for (let y = 64; y < CANVAS_HEIGHT - 14; y++) {
    const row = Math.floor((y - 64) / tileH);
    const localY = (y - 64) % tileH;
    const offset = (row % 2) * 12;
    for (let x = 18; x < CANVAS_WIDTH - 18; x++) {
      const col = Math.floor((x + offset) / tileW);
      const localX = (x + offset) % tileW;
      let color = tilePalette[(row * 5 + col * 3) % tilePalette.length];
      if (localY === 0 || localX === 0) color = '#6E3E34';
      else if (localY === 1 && localX > 1 && localX < tileW - 1) color = '#D1896A';
      else if (localX === 1 && localY > 1) color = '#C47B5E';
      else if (hash2D(x, y) > 0.94) color = '#94523E';
      px(ctx, x, y, 1, 1, color);
    }
  }

  drawArenaBorderOverlay(ctx, '#47303C', '#7D5B63');
  // 冷青灰户外编织垫：与暖橙砖面互补，令银猫 Haru 和金猫 Chuyi 双双极度显眼
  drawThemedRug(ctx, '#2C515C', '#3F6F7A', '#EED3A1', '#35606B', '#4F8996', '#2D525C', '#F2E5CE', 'wave');

  // 6. 暮光斜射晚霞光柱（暖杏玫瑰柔和色）
  ctx.save();
  ctx.fillStyle = 'rgba(255, 188, 128, 0.14)';
  ctx.beginPath();
  ctx.moveTo(76, 64);
  ctx.lineTo(156, 64);
  ctx.lineTo(240, 198);
  ctx.lineTo(118, 198);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 224, 168, 0.08)';
  ctx.beginPath();
  ctx.moveTo(96, 64);
  ctx.lineTo(136, 64);
  ctx.lineTo(192, 162);
  ctx.lineTo(134, 162);
  ctx.closePath();
  ctx.fill();

  // 栏杆上方串灯投映在赤陶砖北缘的柔和暖橙光晕
  for (const gx of [70, 174, 278, 382]) {
    const glow = ctx.createRadialGradient(gx, 66, 2, gx, 74, 34);
    glow.addColorStop(0, 'rgba(255, 214, 128, 0.17)');
    glow.addColorStop(1, 'rgba(255, 180, 110, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(gx - 34, 62, 68, 42);
  }
  ctx.restore();
}

/** 绘制书架单排精细像素精装书脊 */
function drawBookRow(ctx: CanvasRenderingContext2D, x0: number, yBottom: number, width: number, seed: number): void {
  const bookColors = ['#8F3F49', '#3E6E58', '#3E5A82', '#B5884B', '#CBBBA0', '#6E4C78', '#99583D', '#4A7B80'];
  let x = x0;
  let i = 0;
  while (x < x0 + width - 4) {
    const hHash = hash2D(x + seed, yBottom);
    const w = hHash > 0.72 ? 5 : 4;
    const h = 8 + Math.floor(hash2D(x, seed * 3) * 5);
    if (hash2D(i * 11, seed) > 0.88 && x + w < x0 + width - 5) {
      // 偶留空隙增加呼吸感
      x += 4;
      i++;
      continue;
    }
    const base = bookColors[(i * 3 + seed) % bookColors.length];
    px(ctx, x, yBottom - h, w, h, base);
    px(ctx, x, yBottom - h, 1, h, 'rgba(255, 248, 228, 0.22)');
    px(ctx, x + w - 1, yBottom - h, 1, h, 'rgba(12, 10, 18, 0.35)');
    // 金箔书脊细条纹
    px(ctx, x + 1, yBottom - h + 2, w - 2, 1, '#E0C07A');
    if (h >= 11) {
      px(ctx, x + 1, yBottom - 3, w - 2, 1, '#E0C07A');
    }
    x += w + 1;
    i++;
  }
}

/** 主题 3：深夜书房（星月拱窗、精装书架、星图挂画、胡桃木地板与宝蓝金纹地毯） */
function drawStudyBackground(ctx: CanvasRenderingContext2D): void {
  px(ctx, 0, 0, CANVAS_WIDTH, CANVAS_HEIGHT, '#12111D');

  // 1. 深海蓝暗纹护墙壁纸
  for (let x = 14; x < CANVAS_WIDTH - 14; x++) {
    const isStripe = Math.floor(x / 10) % 2 === 0;
    px(ctx, x, 6, 1, 40, isStripe ? '#202E44' : '#1B273B');
  }
  px(ctx, 14, 4, CANVAS_WIDTH - 28, 3, '#5E3D2D');
  px(ctx, 14, 7, CANVAS_WIDTH - 28, 1, '#855A42');

  // 胡桃木墙裙与踢脚线
  px(ctx, 14, 44, CANVAS_WIDTH - 28, 16, '#462E24');
  px(ctx, 14, 44, CANVAS_WIDTH - 28, 2, '#6E4A39');
  px(ctx, 14, 58, CANVAS_WIDTH - 28, 3, '#2E1E17');
  px(ctx, 14, 61, CANVAS_WIDTH - 28, 3, '#1B120E');
  for (let x = 22; x < CANVAS_WIDTH - 22; x += 28) {
    px(ctx, x, 48, 20, 8, '#3B261E');
    px(ctx, x, 48, 20, 1, '#5B3D2F');
  }

  // 2. 左侧月夜书房大窗（动态满月、繁星与流星在渲染层叠绘）
  const wx = 78;
  const wy = 10;
  px(ctx, wx - 4, wy - 2, 74, 36, '#3D281E');
  drawDitheredSky(ctx, wx, wy, 66, 30, ['#0E142B', '#18244A', '#26396B']);
  // 窗台与书堆 + 复古黄铜小烛台（跳动烛火与飞蛾在渲染层叠绘）
  px(ctx, wx - 6, wy + 30, 78, 4, '#6E4B39');
  px(ctx, wx - 6, wy + 33, 78, 2, '#3D281E');
  px(ctx, wx + 4, wy + 27, 11, 3, '#8F3F49');
  px(ctx, wx + 6, wy + 24, 9, 3, '#3E6E58');
  px(ctx, wx + 22, wy + 29, 7, 1, '#B3853C');
  px(ctx, wx + 23, wy + 28, 5, 1, '#E0B55E');
  px(ctx, wx + 24, wy + 23, 3, 5, '#F2E8D5');
  px(ctx, wx + 24, wy + 23, 1, 5, '#FFFFFF');
  px(ctx, wx + 25, wy + 22, 1, 1, '#3D281E');
  // 深藏蓝绒布窗帘
  px(ctx, wx - 9, wy - 2, 10, 34, '#2A3A5E');
  px(ctx, wx - 6, wy - 2, 3, 34, '#3D5382');
  px(ctx, wx + 65, wy - 2, 10, 34, '#2A3A5E');
  px(ctx, wx + 68, wy - 2, 3, 34, '#3D5382');

  // 3. 中央星图挂画（月亮与北斗小猫星座）
  const cx = 286;
  const cy = 12;
  px(ctx, cx - 2, cy - 2, 32, 28, '#5C3C28');
  px(ctx, cx, cy, 28, 24, '#C8A052');
  px(ctx, cx + 2, cy + 2, 24, 20, '#16223D');
  // 金色小星座连线
  px(ctx, cx + 6, cy + 14, 1, 1, '#FFE89E');
  px(ctx, cx + 11, cy + 11, 1, 1, '#FFE89E');
  px(ctx, cx + 16, cy + 12, 1, 1, '#FFE89E');
  px(ctx, cx + 20, cy + 7, 1, 1, '#FFE89E');
  px(ctx, cx + 8, cy + 6, 3, 3, '#FFE89E');
  px(ctx, cx + 9, cy + 6, 2, 2, '#16223D');

  // 4. 两侧红木书架（精装彩脊书排）
  for (const shelf of [
    { x: 176, w: 96, seed: 3 },
    { x: 326, w: 108, seed: 9 },
  ]) {
    px(ctx, shelf.x - 2, 9, shelf.w + 4, 37, '#2C1B14');
    px(ctx, shelf.x, 11, shelf.w, 33, '#3D261C');
    // 上下隔板背景凹槽
    px(ctx, shelf.x + 2, 13, shelf.w - 4, 13, '#1F1412');
    px(ctx, shelf.x + 2, 29, shelf.w - 4, 13, '#1F1412');
    drawBookRow(ctx, shelf.x + 4, 26, shelf.w - 8, shelf.seed);
    drawBookRow(ctx, shelf.x + 4, 42, shelf.w - 8, shelf.seed + 5);
    // 横隔板高光边缘
    px(ctx, shelf.x, 26, shelf.w, 2, '#6A4636');
    px(ctx, shelf.x, 42, shelf.w, 2, '#6A4636');
  }

  // 右侧复古黄铜壁灯座（温暖呼吸光晕在渲染层叠绘）
  px(ctx, 444, 21, 6, 10, '#8A6332');
  px(ctx, 442, 18, 10, 5, '#D4A553');
  px(ctx, 444, 23, 6, 3, '#FFE89E');

  // 5. 深胡桃木地板（保留中暗明度，确保敌人与红线预警绝不淹没）
  const plankH = 12;
  const floorPalette = ['#544033', '#4B382C', '#5C4638', '#443328'];
  for (let y = 64; y < CANVAS_HEIGHT - 14; y++) {
    const row = Math.floor((y - 64) / plankH);
    const localY = (y - 64) % plankH;
    const offset = (row % 2) * 28;
    for (let x = 18; x < CANVAS_WIDTH - 18; x++) {
      const col = Math.floor((x + offset) / 56);
      const localX = (x + offset) % 56;
      let color = floorPalette[(row * 7 + col * 3) % floorPalette.length];
      if (localY === 0) color = '#2E2119';
      else if (localY === 1 && localX > 1 && localX < 54) color = '#6E5544';
      else if (localX === 0) color = '#291D16';
      else if (localY % 4 === 2 && hash2D(x >> 2, y) > 0.72) color = '#3C2C23';
      px(ctx, x, y, 1, 1, color);
    }
  }

  drawArenaBorderOverlay(ctx, '#261A16', '#563D31');
  // 宝蓝鎏金星纹地毯
  drawThemedRug(ctx, '#1E2D4D', '#2C4270', '#CCA354', '#24355C', '#3F5D94', '#1E2D4D', '#E8D6B0', 'star');

  // 6. 冷银月光斜照 + 右侧黄铜壁灯暖金光晕（绝美冷暖对比）
  ctx.save();
  ctx.fillStyle = 'rgba(170, 208, 255, 0.13)';
  ctx.beginPath();
  ctx.moveTo(wx, 64);
  ctx.lineTo(wx + 66, 64);
  ctx.lineTo(wx + 138, 192);
  ctx.lineTo(wx + 48, 192);
  ctx.closePath();
  ctx.fill();

  const lampGrad = ctx.createRadialGradient(444, 48, 8, 422, 98, 126);
  lampGrad.addColorStop(0, 'rgba(255, 214, 128, 0.28)');
  lampGrad.addColorStop(0.45, 'rgba(255, 198, 108, 0.14)');
  lampGrad.addColorStop(1, 'rgba(255, 190, 90, 0)');
  ctx.fillStyle = lampGrad;
  ctx.fillRect(280, 4, 190, 210);
  ctx.restore();
}

/** 主题 4：暖阳温室（维多利亚拱形玻璃天窗、园艺花架与铜壶、青苔石灰石棋盘砖、鼠尾草金纹草木地毯） */
function drawGreenhouseBackground(ctx: CanvasRenderingContext2D): void {
  px(ctx, 0, 0, CANVAS_WIDTH, CANVAS_HEIGHT, '#1A2B24');

  // 1. 顶部奶油白与浅青石玻璃花房墙体底座
  px(ctx, 14, 4, CANVAS_WIDTH - 28, 42, '#C8C4B4');
  px(ctx, 14, 4, CANVAS_WIDTH - 28, 3, '#3E5E4E');
  px(ctx, 14, 7, CANVAS_WIDTH - 28, 1, '#6C947C');

  // 2. 三扇宽阔维多利亚铁艺拱形玻璃天窗（Bayer 抖动晨曦薄荷蓝天）
  const windows = [
    { x: 30, w: 122 },
    { x: 174, w: 132 },
    { x: 328, w: 122 },
  ];
  for (const win of windows) {
    const wy = 9;
    const wh = 33;
    // 外层深墨绿铁艺窗框
    px(ctx, win.x - 3, wy - 2, win.w + 6, wh + 4, '#2C463A');
    px(ctx, win.x - 2, wy - 1, win.w + 4, wh + 2, '#4A735F');
    // 晨曦晴空渐变玻璃底
    drawDitheredSky(ctx, win.x, wy, win.w, wh, ['#6FC4DC', '#A6E3EA', '#DAF7EB']);
    // 拱顶圆角切边营造维多利亚穹顶感
    px(ctx, win.x, wy, 4, 2, '#4A735F');
    px(ctx, win.x, wy, 2, 4, '#4A735F');
    px(ctx, win.x + win.w - 4, wy, 4, 2, '#4A735F');
    px(ctx, win.x + win.w - 2, wy, 2, 4, '#4A735F');
    // 柔和斜向玻璃反光条（像素阶梯）
    ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
    for (let i = 0; i < 22; i++) {
      ctx.fillRect(win.x + 12 + i, wy + 2 + i, 5, 1);
      ctx.fillRect(win.x + Math.floor(win.w * 0.56) + i, wy + 4 + i, 3, 1);
    }
    // 墨绿铁艺花窗竖棂与横梁（动态白云/小鸟绘在渲染层之后再叠绘细棂）
    px(ctx, win.x, wy + wh - 1, win.w, 2, '#3B5C4C');
    // 顶部金属垂链挂钩（摇摆蕨类篮绘在渲染层）
    const midX = win.x + Math.floor(win.w / 2);
    px(ctx, midX, wy - 1, 1, 3, '#2B4035');
  }

  // 铸铁立柱与顶部叶饰浮雕
  for (const pxCol of [14, 155, 309, CANVAS_WIDTH - 28]) {
    px(ctx, pxCol, 6, 16, 40, '#365445');
    px(ctx, pxCol + 2, 8, 12, 36, '#4D7560');
    px(ctx, pxCol + 2, 8, 3, 36, '#6E9B81');
    px(ctx, pxCol + 11, 8, 3, 36, '#2A4236');
    // 柱头奶油石雕横饰
    px(ctx, pxCol - 1, 41, 18, 3, '#DED8C5');
    px(ctx, pxCol - 1, 43, 18, 1, '#9A937F');
  }

  // 3. 暖石灰石半墙裙与踢脚线（y=44..64）
  px(ctx, 14, 44, CANVAS_WIDTH - 28, 16, '#9B9483');
  px(ctx, 14, 44, CANVAS_WIDTH - 28, 2, '#CFC8B6');
  px(ctx, 14, 58, CANVAS_WIDTH - 28, 3, '#686A5C');
  px(ctx, 14, 61, CANVAS_WIDTH - 28, 3, '#3D443A');
  for (let x = 24; x < CANVAS_WIDTH - 24; x += 30) {
    px(ctx, x, 48, 22, 8, '#878170');
    px(ctx, x, 48, 22, 1, '#B3AC9A');
    // 小型苔藓叶饰砖点缀
    if ((x / 30) % 3 === 1) {
      px(ctx, x + 2, 55, 4, 1, '#6C946B');
      px(ctx, x + 3, 54, 2, 1, '#8CC07E');
    }
  }

  // 窗台小幼苗盆与复古铜制园艺浇水壶（纯背景细节，不遮挡战斗区域）
  const sillY = 41;
  for (const potX of [48, 66, 198, 276, 362, 412]) {
    const isTall = potX === 66 || potX === 362;
    px(ctx, potX, sillY - 4, 8, 5, '#B86E52');
    px(ctx, potX - 1, sillY - 5, 10, 2, '#D38A6C');
    px(ctx, potX + 6, sillY - 4, 2, 5, '#7D4231');
    px(ctx, potX + 1, sillY - (isTall ? 10 : 8), 6, isTall ? 5 : 3, '#3D7A54');
    px(ctx, potX + 2, sillY - (isTall ? 12 : 9), 4, 3, '#72BE7C');
    if (potX === 198 || potX === 412) {
      px(ctx, potX + 3, sillY - 10, 2, 2, '#FFBACD');
    }
  }
  // 复古铜制浇水壶（位于中央窗台右侧 x=292）
  const canX = 290;
  px(ctx, canX, sillY - 7, 9, 8, '#C8894B');
  px(ctx, canX + 1, sillY - 7, 3, 6, '#E8B67A');
  px(ctx, canX + 7, sillY - 7, 2, 8, '#8E572C');
  px(ctx, canX - 5, sillY - 8, 5, 2, '#C8894B');
  px(ctx, canX - 6, sillY - 9, 2, 3, '#E8B67A');
  px(ctx, canX + 9, sillY - 6, 3, 4, '#8E572C');
  px(ctx, canX + 9, sillY - 5, 2, 2, '#7FCFE2');

  // 4. 青苔石灰石棋盘方砖地板（温和低饱和中明度，确保银猫/金猫/红黄预警均极度清晰）
  const tileW = 24;
  const tileH = 16;
  const lightStone = ['#B9BDA9', '#B2B7A3', '#BEC2AE'];
  const sageStone = ['#9AA896', '#92A18E', '#A1AF9D'];
  for (let y = 64; y < CANVAS_HEIGHT - 14; y++) {
    const row = Math.floor((y - 64) / tileH);
    const localY = (y - 64) % tileH;
    for (let x = 18; x < CANVAS_WIDTH - 18; x++) {
      const col = Math.floor((x - 18) / tileW);
      const localX = (x - 18) % tileW;
      const isSage = (row + col) % 2 === 1;
      const pal = isSage ? sageStone : lightStone;
      let color = pal[(row * 3 + col * 5) % pal.length];
      if (localY === 0 || localX === 0) color = '#6E7A68';
      else if (localY === 1 && localX > 1 && localX < tileW - 1) {
        color = isSage ? '#B2BFAD' : '#CDD1BE';
      } else if (localX === 1 && localY > 1) {
        color = isSage ? '#A9B6A4' : '#C5C9B6';
      } else if (hash2D(x, y) > 0.945) {
        color = isSage ? '#7F9179' : '#A2A792';
      } else if (hash2D(x * 3, y * 7) > 0.992 && (localX < 4 || localY < 3)) {
        // 砖缝角落点缀一星浅青苔藓
        color = '#74A36C';
      }
      px(ctx, x, y, 1, 1, color);
    }
  }

  drawArenaBorderOverlay(ctx, '#2E4338', '#5B7C67');
  // 鼠尾草绿鎏金四叶草植物地毯
  drawThemedRug(ctx, '#395C4C', '#4E7A65', '#DFC684', '#436B58', '#5C8D74', '#395D4C', '#F2EAD4', 'botanic');

  // 5. 透过玻璃天窗斜射的暖金晨曦光柱（裁剪在可活动石砖内，避免溢出右侧墙壁边界）
  ctx.save();
  ctx.beginPath();
  ctx.rect(20, 64, CANVAS_WIDTH - 40, CANVAS_HEIGHT - 78);
  ctx.clip();
  for (const bx of [52, 200, 354]) {
    ctx.fillStyle = 'rgba(255, 250, 214, 0.13)';
    ctx.beginPath();
    ctx.moveTo(bx, 64);
    ctx.lineTo(bx + 68, 64);
    ctx.lineTo(bx + 122, 186);
    ctx.lineTo(bx + 36, 186);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(202, 252, 226, 0.08)';
    ctx.beginPath();
    ctx.moveTo(bx + 16, 64);
    ctx.lineTo(bx + 46, 64);
    ctx.lineTo(bx + 90, 158);
    ctx.lineTo(bx + 54, 158);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/** 主题 5：雨夜窗台咖啡角（三扇雨夜橱窗、黑板菜单、复古黄铜吊灯、中暗胡桃木地板与冷灰蓝咖啡徽记地毯） */
function drawCafeBackground(ctx: CanvasRenderingContext2D): void {
  px(ctx, 0, 0, CANVAS_WIDTH, CANVAS_HEIGHT, '#1B1618');

  // 1. 顶部深墨绿细条纹复古咖啡馆壁纸
  for (let x = 14; x < CANVAS_WIDTH - 14; x++) {
    const isStripe = Math.floor(x / 8) % 2 === 0;
    px(ctx, x, 6, 1, 40, isStripe ? '#223632' : '#1C2E2B');
  }
  px(ctx, 14, 4, CANVAS_WIDTH - 28, 3, '#4A3022');
  px(ctx, 14, 7, CANVAS_WIDTH - 28, 1, '#8E6240');

  // 2. 三扇宽幅雨夜玻璃大窗（斜掠雨丝与滑落水痕在渲染层叠绘）
  const windows = [
    { x: 32, w: 118 },
    { x: 180, w: 120 },
    { x: 330, w: 118 },
  ];
  for (let wi = 0; wi < windows.length; wi++) {
    const win = windows[wi];
    const wy = 9;
    const wh = 33;
    // 深胡桃木与黑铁窗框
    px(ctx, win.x - 3, wy - 2, win.w + 6, wh + 4, '#291B14');
    px(ctx, win.x - 2, wy - 1, win.w + 4, wh + 2, '#57392A');
    // 4×4 Bayer 雨夜靛蓝天空渐变
    drawDitheredSky(ctx, win.x, wy, win.w, wh, ['#0E162B', '#1A2945', '#2E3F60']);

    // 远景城市低对比雨夜剪影与暖黄/珊瑚霓虹小散景窗灯
    let bx = win.x + 2;
    let bi = 0;
    while (bx < win.x + win.w - 8) {
      const bw = 12 + Math.floor(hash2D(bx, wi + 7) * 12);
      const bh = 8 + Math.floor(hash2D(bx + wi * 13, 3) * 11);
      px(ctx, bx, wy + wh - bh, Math.min(bw, win.x + win.w - bx), bh, '#151E32');
      // 零星温暖街窗与微弱霓虹散景
      for (let ly = wy + wh - bh + 2; ly < wy + wh - 2; ly += 4) {
        for (let lx = bx + 2; lx < Math.min(bx + bw - 3, win.x + win.w - 3); lx += 4) {
          const r = hash2D(lx, ly + wi * 19);
          if (r > 0.62) {
            const col = r > 0.88 ? '#F29A7A' : r > 0.78 ? '#7AD8E6' : '#FFD282';
            px(ctx, lx, ly, 2, 2, col);
          }
        }
      }
      bx += bw + 2;
      bi++;
    }

    // 窗外湿润暖黄街道低雾反光带
    ctx.fillStyle = 'rgba(255, 198, 128, 0.08)';
    ctx.fillRect(win.x, wy + wh - 6, win.w, 6);
    // 玻璃微光斜带
    ctx.fillStyle = 'rgba(186, 218, 255, 0.08)';
    for (let i = 0; i < 20; i++) {
      ctx.fillRect(win.x + 10 + i, wy + 2 + i, 4, 1);
    }
    // 深胡桃木加厚窗台（置于雨滴下方，留出咖啡器具陈列空间）
    px(ctx, win.x - 4, wy + wh, win.w + 8, 3, '#724C36');
    px(ctx, win.x - 4, wy + wh, win.w + 8, 1, '#9E7052');
    px(ctx, win.x - 4, wy + wh + 2, win.w + 8, 2, '#3A251A');
    void bi;
  }

  // 3. 窗间深胡桃木立柱与两枚复古小黑板菜单 / 铜制壁徽
  for (const colX of [14, 156, 306, CANVAS_WIDTH - 28]) {
    px(ctx, colX, 6, 18, 40, '#2E1E17');
    px(ctx, colX + 2, 8, 14, 36, '#473024');
    px(ctx, colX + 2, 8, 3, 36, '#6B4836');
    px(ctx, colX + 13, 8, 3, 36, '#241611');
  }
  // 左侧立柱迷你手写菜单板（x=159, y=14）
  px(ctx, 158, 13, 14, 20, '#8A603B');
  px(ctx, 159, 14, 12, 18, '#1B2421');
  px(ctx, 161, 16, 8, 1, '#FFE4A8');
  px(ctx, 161, 19, 6, 1, '#DCE8E0');
  px(ctx, 161, 22, 7, 1, '#DCE8E0');
  px(ctx, 161, 25, 5, 1, '#E8A878');
  px(ctx, 161, 28, 7, 1, '#DCE8E0');
  // 右侧立柱咖啡豆圆徽挂牌（x=309, y=14）
  px(ctx, 309, 15, 12, 12, '#A67A44');
  px(ctx, 310, 16, 10, 10, '#3D251B');
  px(ctx, 312, 18, 6, 6, '#F2E0C4');
  px(ctx, 313, 19, 1, 1, '#3D251B');
  px(ctx, 314, 20, 2, 2, '#3D251B');
  px(ctx, 316, 22, 1, 1, '#3D251B');

  // 4. 窗台咖啡馆精致小物（手冲铜壶、咖啡豆罐、热拿铁小瓷杯与蛋糕碟）
  const sillY = 41;
  // 左窗：手冲铜壶 + 咖啡豆玻璃罐
  px(ctx, 56, sillY - 6, 7, 7, '#B87640');
  px(ctx, 57, sillY - 6, 2, 5, '#E4AD72');
  px(ctx, 63, sillY - 4, 3, 1, '#9A5F30');
  px(ctx, 53, sillY - 5, 3, 2, '#B87640');
  px(ctx, 52, sillY - 6, 2, 2, '#E4AD72');
  px(ctx, 69, sillY - 5, 6, 6, '#6E4C3B');
  px(ctx, 70, sillY - 4, 4, 4, '#3A2319');
  px(ctx, 69, sillY - 6, 6, 1, '#C9A474');
  // 左窗小瓷杯（热气在渲染层缓缓升起）
  px(ctx, 120, sillY - 4, 6, 5, '#F2E6D2');
  px(ctx, 121, sillY - 4, 2, 4, '#FFFFFF');
  px(ctx, 126, sillY - 3, 2, 3, '#D1BBA0');
  // 中窗：暖色小菜单牌 + 小奶壶与咖啡杯
  px(ctx, 198, sillY - 7, 9, 8, '#3B281F');
  px(ctx, 199, sillY - 6, 7, 6, '#1F2B28');
  px(ctx, 200, sillY - 4, 5, 1, '#FFE4A8');
  px(ctx, 200, sillY - 2, 4, 1, '#D8E0D4');
  px(ctx, 274, sillY - 4, 6, 5, '#F5E7CE');
  px(ctx, 275, sillY - 4, 2, 4, '#FFFFFF');
  px(ctx, 280, sillY - 3, 2, 3, '#D1BBA0');
  // 右窗：小蛋糕罩碟 + 复古小绿植
  px(ctx, 356, sillY - 2, 12, 3, '#EAE0CF');
  px(ctx, 358, sillY - 5, 8, 3, '#C9825A');
  px(ctx, 358, sillY - 6, 8, 1, '#FFF3DE');
  px(ctx, 361, sillY - 7, 2, 1, '#D95E6A');
  px(ctx, 412, sillY - 4, 7, 5, '#A66248');
  px(ctx, 413, sillY - 8, 5, 4, '#3B7558');
  px(ctx, 414, sillY - 9, 3, 2, '#6AB884');

  // 5. 胡桃木墙裙与踢脚线（y=44..64），点缀黄铜小铆钉
  px(ctx, 14, 44, CANVAS_WIDTH - 28, 16, '#483024');
  px(ctx, 14, 44, CANVAS_WIDTH - 28, 2, '#75503B');
  px(ctx, 14, 58, CANVAS_WIDTH - 28, 3, '#312018');
  px(ctx, 14, 61, CANVAS_WIDTH - 28, 3, '#1C120E');
  for (let x = 22; x < CANVAS_WIDTH - 22; x += 28) {
    px(ctx, x, 48, 20, 8, '#3B261C');
    px(ctx, x, 48, 20, 1, '#5F4030');
    px(ctx, x + 2, 50, 1, 1, '#CFA25A');
    px(ctx, x + 17, 50, 1, 1, '#CFA25A');
  }

  // 三盏复古黄铜锥形吊灯座（呼吸光晕在渲染层叠绘）
  for (const lx of [91, 240, 389]) {
    px(ctx, lx, 6, 1, 7, '#2B201C');
    px(ctx, lx - 5, 13, 11, 3, '#8E6234');
    px(ctx, lx - 7, 15, 15, 2, '#CFA05A');
    px(ctx, lx - 4, 17, 9, 2, '#FFE6A8');
  }

  // 6. 温润中暗咖啡馆胡桃拼花木地板（确保银白 Haru 与琥珀金 Chuyi 均极度醒目）
  const plankH = 12;
  const floorPalette = ['#684B39', '#5E4232', '#70523F', '#563C2D'];
  for (let y = 64; y < CANVAS_HEIGHT - 14; y++) {
    const row = Math.floor((y - 64) / plankH);
    const localY = (y - 64) % plankH;
    const offset = (row % 2) * 24;
    for (let x = 18; x < CANVAS_WIDTH - 18; x++) {
      const col = Math.floor((x + offset) / 48);
      const localX = (x + offset) % 48;
      let color = floorPalette[(row * 5 + col * 3) % floorPalette.length];
      if (localY === 0) color = '#3A281E';
      else if (localY === 1 && localX > 1 && localX < 46) color = '#81604A';
      else if (localX === 0) color = '#34231A';
      else if (localY % 4 === 2 && hash2D(x >> 2, y) > 0.74) color = '#4D3628';
      px(ctx, x, y, 1, 1, color);
    }
  }

  drawArenaBorderOverlay(ctx, '#2C1E17', '#6E4C36');
  // 冷灰蓝×焦糖金咖啡馆复古编织垫：与暖胡桃地板及两只主角形成绝佳冷暖衬托
  drawThemedRug(ctx, '#26343F', '#334552', '#CFA065', '#2B3B47', '#445C6C', '#25333E', '#E6D5B8', 'coffee');

  // 7. 窗外淡冷雨夜蓝光 + 三盏吊灯暖琥珀咖啡光晕（裁剪至地板内）
  ctx.save();
  ctx.beginPath();
  ctx.rect(20, 64, CANVAS_WIDTH - 40, CANVAS_HEIGHT - 78);
  ctx.clip();
  for (const win of windows) {
    ctx.fillStyle = 'rgba(130, 178, 232, 0.08)';
    ctx.beginPath();
    ctx.moveTo(win.x, 64);
    ctx.lineTo(win.x + win.w, 64);
    ctx.lineTo(win.x + win.w + 34, 152);
    ctx.lineTo(win.x + 16, 152);
    ctx.closePath();
    ctx.fill();
  }
  for (const lx of [91, 240, 389]) {
    const glow = ctx.createRadialGradient(lx, 62, 6, lx, 82, 74);
    glow.addColorStop(0, 'rgba(255, 208, 128, 0.24)');
    glow.addColorStop(0.5, 'rgba(255, 186, 102, 0.10)');
    glow.addColorStop(1, 'rgba(255, 170, 90, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(lx - 76, 56, 152, 110);
  }
  ctx.restore();
}

/** 主题 6：晴雪露台温泉角（晴雪远山雪帽、松林竹垣、露天石砌汤池与金柚、雪见灯笼与ゆ暖帘、温润桧木露台与藏青温泉垫） */
function drawOnsenBackground(ctx: CanvasRenderingContext2D): void {
  px(ctx, 0, 0, CANVAS_WIDTH, CANVAS_HEIGHT, '#1C242B');

  // 1. 开放式晴朗冬日蓝天（4×4 Bayer 有序抖动）
  drawDitheredSky(ctx, 14, 6, CANVAS_WIDTH - 28, 38, [
    '#3E7FC2',
    '#68AEE0',
    '#A8D8F2',
    '#E8F6FF',
  ]);

  // 2. 远处晴雪山峦与标志性雪冠主峰
  for (let x = 14; x < CANVAS_WIDTH - 14; x++) {
    // 柔和层叠起伏山脉
    const ridgeA = 29 + Math.round(Math.sin(x * 0.025) * 4 + Math.cos(x * 0.055) * 2);
    const fujiDist = Math.abs(x - 246);
    const fujiH = fujiDist < 58 ? Math.round((58 - fujiDist) * 0.36) : 0;
    const topY = Math.min(ridgeA, 38 - fujiH);
    const height = Math.max(2, 44 - topY);

    if (fujiH > 0 && topY === 38 - fujiH) {
      // 主峰：浅雾蓝山体 + 锯齿状晶莹雪冠
      const snowLine = 17 + (fujiDist > 26 ? 99 : Math.round((fujiDist * fujiDist) / 72 + ((x * 3) % 3)));
      px(ctx, x, topY, 1, height, '#5E80A6');
      if (topY < snowLine) {
        const capH = Math.min(height, snowLine - topY);
        px(ctx, x, topY, 1, capH, x > 246 ? '#DCEEF9' : '#F6FBFF');
      }
      // 山峰东侧淡淡冬青阴影
      if (x > 250 && topY + 2 < 44) {
        ctx.fillStyle = 'rgba(38, 60, 92, 0.22)';
        ctx.fillRect(x, topY + 4, 1, 44 - topY - 4);
      }
    } else {
      px(ctx, x, topY, 1, height, '#7B9EC0');
      px(ctx, x, topY, 1, 2, '#E4F3FC');
      px(ctx, x, topY + 2, 1, 1, '#B6D3EB');
    }
  }

  // 3. 左右两侧覆雪常青雪松剪影（营造日式露天汤池深远意境）
  const pines = [
    { x: 42, h: 20, w: 12 },
    { x: 64, h: 25, w: 14 },
    { x: 96, h: 17, w: 11 },
    { x: 356, h: 19, w: 12 },
    { x: 382, h: 26, w: 15 },
    { x: 422, h: 21, w: 13 },
  ];
  for (const pine of pines) {
    const baseY = 42;
    for (let layer = 0; layer < 3; layer++) {
      const ly = baseY - pine.h + layer * 6;
      const lw = Math.max(4, Math.round(pine.w * (0.45 + layer * 0.28)));
      const lh = 8;
      for (let dy = 0; dy < lh; dy++) {
        const span = Math.max(2, Math.round(((dy + 1) / lh) * lw));
        px(ctx, pine.x - span, ly + dy, span * 2, 1, dy < 2 ? '#EEF7FC' : layer === 2 ? '#29443B' : '#36584C');
      }
      // 树枝左缘高光雪帽
      px(ctx, pine.x - Math.round(lw * 0.5), ly + 1, Math.max(2, Math.round(lw * 0.5)), 1, '#D1E7F6');
    }
  }

  // 4. 竹垣护栏（左右翼编织金棕竹篱，顶部覆着厚实软雪枕）
  for (const fence of [
    { x: 14, w: 124 },
    { x: 342, w: 124 },
  ]) {
    // 竖排竹竿与明暗层次
    for (let x = fence.x + 2; x < fence.x + fence.w - 2; x += 6) {
      px(ctx, x, 37, 4, 21, '#7D6840');
      px(ctx, x, 37, 1, 21, '#A68D5A');
      px(ctx, x + 3, 37, 1, 21, '#54452B');
    }
    // 两道横向剖竹压条与黑绳交叉结
    px(ctx, fence.x, 42, fence.w, 2, '#9E8552');
    px(ctx, fence.x, 44, fence.w, 1, '#4C3E26');
    px(ctx, fence.x, 51, fence.w, 2, '#9E8552');
    px(ctx, fence.x, 53, fence.w, 1, '#4C3E26');
    for (let kx = fence.x + 14; kx < fence.x + fence.w - 10; kx += 24) {
      px(ctx, kx, 41, 2, 4, '#241D18');
      px(ctx, kx, 50, 2, 4, '#241D18');
    }
    // 顶部软萌蓬松积雪枕
    px(ctx, fence.x, 35, fence.w, 3, '#F4FAFF');
    px(ctx, fence.x, 37, fence.w, 1, '#C5DFF0');
    for (let sx = fence.x + 4; sx < fence.x + fence.w - 6; sx += 16) {
      px(ctx, sx, 34, 9, 1, '#FFFFFF');
    }
  }

  // 5. 中央嵌入式露天石砌温泉汤槽（x=136..344, y=38..59，热气涟漪与浮柚在渲染层动态描绘）
  px(ctx, 136, 39, 208, 21, '#585E64');
  px(ctx, 138, 41, 204, 15, '#2E8394');
  px(ctx, 140, 42, 200, 11, '#4FB8C8');
  px(ctx, 140, 42, 200, 4, '#79D6E6');
  // 汤槽周围错落圆润温泉鹅卵石与软雪帽
  const rocks = [
    { x: 132, y: 39, w: 12, h: 7 },
    { x: 146, y: 37, w: 10, h: 6 },
    { x: 170, y: 38, w: 13, h: 5 },
    { x: 214, y: 37, w: 11, h: 6 },
    { x: 266, y: 38, w: 12, h: 5 },
    { x: 306, y: 37, w: 13, h: 6 },
    { x: 326, y: 39, w: 16, h: 7 },
  ];
  for (const r of rocks) {
    px(ctx, r.x + 1, r.y, r.w - 2, r.h, '#626A72');
    px(ctx, r.x, r.y + 1, r.w, Math.max(1, r.h - 2), '#626A72');
    px(ctx, r.x + 1, r.y + 1, r.w - 2, Math.max(1, r.h - 2), '#7D868F');
    px(ctx, r.x + 2, r.y - 1, r.w - 4, 2, '#F2FAFF');
    px(ctx, r.x + 1, r.y, r.w - 2, 1, '#DCEEF9');
  }
  // 左侧竹制添水（ししおどし）引泉竹筒（滴水光点在渲染层叠绘）
  px(ctx, 122, 34, 18, 4, '#739448');
  px(ctx, 122, 34, 18, 1, '#A4C86C');
  px(ctx, 122, 37, 18, 1, '#445C29');
  px(ctx, 126, 38, 3, 18, '#5C7A3A');

  // 6. 两侧暖桧木廊柱与檐顶积雪 + 左侧雪见灯笼 + 右侧「ゆ」靛蓝小暖帘
  for (const colX of [14, CANVAS_WIDTH - 30]) {
    px(ctx, colX, 6, 16, 58, '#5A3A24');
    px(ctx, colX + 2, 8, 12, 54, '#8A5E3B');
    px(ctx, colX + 2, 8, 3, 54, '#BA8B5E');
    px(ctx, colX + 11, 8, 3, 54, '#462C1A');
    // 柱顶雪帽
    px(ctx, colX - 1, 6, 18, 3, '#F4FAFF');
    px(ctx, colX - 1, 9, 18, 1, '#C2DCEE');
  }
  // 左侧暖木雪见灯笼（x=64, y=28..56，柔琥珀光晕在渲染层叠绘）
  px(ctx, 64, 42, 4, 15, '#5E402A');
  px(ctx, 59, 55, 14, 3, '#4B3220');
  px(ctx, 57, 29, 18, 3, '#5E402A');
  px(ctx, 59, 27, 14, 2, '#F4FAFF');
  px(ctx, 60, 32, 12, 10, '#4E3422');
  px(ctx, 62, 33, 8, 8, '#FFE8A8');
  px(ctx, 64, 34, 4, 6, '#FFF7DA');
  // 右侧靛蓝「ゆ」温泉小暖帘挂杆（x=384..424, y=10..27）
  px(ctx, 382, 9, 44, 2, '#4A301F');
  for (let ni = 0; ni < 2; ni++) {
    const nx = 385 + ni * 20;
    px(ctx, nx, 11, 18, 16, '#284060');
    px(ctx, nx + 1, 11, 16, 1, '#41608A');
    px(ctx, nx, 26, 18, 1, '#1B2C42');
    // 左片画温泉圆弧三缕热气徽，右片画清晰圆润「ゆ」像素字形
    if (ni === 0) {
      px(ctx, nx + 4, 20, 10, 2, '#F4EFE4');
      px(ctx, nx + 6, 15, 1, 4, '#F4EFE4');
      px(ctx, nx + 9, 14, 1, 5, '#F4EFE4');
      px(ctx, nx + 12, 15, 1, 4, '#F4EFE4');
    } else {
      // 左侧竖钩 + 中部「ゆ」圆弧曲线 + 竖笔穿心
      px(ctx, nx + 4, 15, 1, 7, '#F4EFE4');
      px(ctx, nx + 5, 21, 1, 1, '#F4EFE4');
      px(ctx, nx + 7, 16, 4, 1, '#F4EFE4');
      px(ctx, nx + 6, 17, 1, 3, '#F4EFE4');
      px(ctx, nx + 11, 16, 2, 1, '#F4EFE4');
      px(ctx, nx + 13, 17, 1, 3, '#F4EFE4');
      px(ctx, nx + 11, 20, 2, 1, '#F4EFE4');
      px(ctx, nx + 9, 14, 1, 9, '#F4EFE4');
      px(ctx, nx + 8, 22, 1, 1, '#F4EFE4');
    }
  }

  // 7. 露台石阶护沿（y=56..64）
  px(ctx, 14, 57, CANVAS_WIDTH - 28, 4, '#7E654B');
  px(ctx, 14, 57, CANVAS_WIDTH - 28, 1, '#B39879');
  px(ctx, 14, 61, CANVAS_WIDTH - 28, 3, '#443226');

  // 8. 温润中暗桧木风化露台木板地板（突出银白 Haru、暖金 Chuyi 与红/青技能特效）
  const plankH = 12;
  const floorPalette = ['#6C5A4C', '#625043', '#736052', '#5B4A3E'];
  for (let y = 64; y < CANVAS_HEIGHT - 14; y++) {
    const row = Math.floor((y - 64) / plankH);
    const localY = (y - 64) % plankH;
    const offset = (row % 2) * 28;
    for (let x = 18; x < CANVAS_WIDTH - 18; x++) {
      const col = Math.floor((x + offset) / 56);
      const localX = (x + offset) % 56;
      let color = floorPalette[(row * 7 + col * 3) % floorPalette.length];
      if (localY === 0) color = '#3E322B';
      else if (localY === 1 && localX > 1 && localX < 54) color = '#846F5E';
      else if (localX === 0) color = '#362B24';
      else if (localY % 4 === 2 && hash2D(x >> 2, y) > 0.72) color = '#504036';
      px(ctx, x, y, 1, 1, color);
    }
  }

  // 四角手工圆润柔雪枕积雪（替代杂点条带，画面更干净温润）
  const drawSnowCorner = (ox: number, oy: number, dirX: 1 | -1, dirY: 1 | -1, w: number, h: number) => {
    for (let dy = 0; dy < h; dy++) {
      const span = Math.max(0, Math.round(w * (1 - Math.pow(dy / h, 1.35))));
      if (span <= 0) continue;
      for (let dx = 0; dx < span; dx++) {
        const pxX = dirX === 1 ? ox + dx : ox - dx;
        const pxY = dirY === 1 ? oy + dy : oy - dy;
        const edgeShade = dx >= span - 2 || dy >= h - 2;
        px(ctx, pxX, pxY, 1, 1, edgeShade ? '#BDD8EC' : dy < 2 && dirY === 1 ? '#FFFFFF' : '#EBF5FC');
      }
    }
  };
  drawSnowCorner(22, 64, 1, 1, 34, 11);
  drawSnowCorner(CANVAS_WIDTH - 23, 64, -1, 1, 34, 11);
  drawSnowCorner(22, CANVAS_HEIGHT - 19, 1, -1, 24, 9);
  drawSnowCorner(CANVAS_WIDTH - 23, CANVAS_HEIGHT - 19, -1, -1, 24, 9);

  drawArenaBorderOverlay(ctx, '#2C3742', '#647C8E');
  // 藏青青海波 × 暖金温泉露台编织垫（与双猫极度对比协调）
  drawThemedRug(ctx, '#223547', '#324C63', '#E6C37E', '#2A4156', '#456885', '#213445', '#F2EDE2', 'onsen');

  // 9. 冬日斜照清透日光柱 + 左侧雪见灯笼暖金光晕（裁剪在木地板内）
  ctx.save();
  ctx.beginPath();
  ctx.rect(20, 64, CANVAS_WIDTH - 40, CANVAS_HEIGHT - 78);
  ctx.clip();
  for (const bx of [86, 250]) {
    ctx.fillStyle = 'rgba(232, 248, 255, 0.11)';
    ctx.beginPath();
    ctx.moveTo(bx, 64);
    ctx.lineTo(bx + 70, 64);
    ctx.lineTo(bx + 132, 192);
    ctx.lineTo(bx + 42, 192);
    ctx.closePath();
    ctx.fill();
  }
  const lanternGlow = ctx.createRadialGradient(66, 64, 4, 66, 78, 56);
  lanternGlow.addColorStop(0, 'rgba(255, 218, 134, 0.24)');
  lanternGlow.addColorStop(0.55, 'rgba(255, 192, 108, 0.09)');
  lanternGlow.addColorStop(1, 'rgba(255, 178, 96, 0)');
  ctx.fillStyle = lanternGlow;
  ctx.fillRect(16, 56, 112, 84);
  ctx.restore();
}

/** 根据主题构建完整背景离屏缓存 */
export function buildArenaBackground(theme: ArenaThemeId = 'living'): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = CANVAS_WIDTH;
  canvas.height = CANVAS_HEIGHT;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  if (theme === 'balcony') {
    drawBalconyBackground(ctx);
  } else if (theme === 'study') {
    drawStudyBackground(ctx);
  } else if (theme === 'greenhouse') {
    drawGreenhouseBackground(ctx);
  } else if (theme === 'cafe') {
    drawCafeBackground(ctx);
  } else if (theme === 'onsen') {
    drawOnsenBackground(ctx);
  } else {
    drawLivingBackground(ctx);
  }

  return canvas;
}

/**
 * 预烘焙 480×270 客厅像素竞技场背景离屏 Canvas
 * 包含暖色条纹壁纸、窗外晴空与斜射阳光光斑、像素猫爪挂画、挂钟、橡木地板与编织地毯。
 */

import { ARENA_DECOR } from '../game/arena';
import { ARENA_BOUNDS, CANVAS_HEIGHT, CANVAS_WIDTH } from '../game/types';

/** 确定性微弱像素噪点，营造温暖手工木纹感 */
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

/** 构建完整客厅背景离屏缓存 */
export function buildArenaBackground(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = CANVAS_WIDTH;
  canvas.height = CANVAS_HEIGHT;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  // 1. 外框暗暖木墙边
  px(ctx, 0, 0, CANVAS_WIDTH, CANVAS_HEIGHT, '#2D201A');

  // 2. 顶部壁纸区域（奶杏色竖条纹）
  for (let x = 14; x < CANVAS_WIDTH - 14; x++) {
    const isStripe = Math.floor(x / 8) % 2 === 0;
    px(ctx, x, 6, 1, 40, isStripe ? '#EFE0C6' : '#E5D2B2');
  }
  // 墙顶冠线
  px(ctx, 14, 4, CANVAS_WIDTH - 28, 3, '#A87D52');
  px(ctx, 14, 7, CANVAS_WIDTH - 28, 1, '#C99E70');

  // 3. 墙裙与木质踢脚线
  px(ctx, 14, 44, CANVAS_WIDTH - 28, 16, '#8B6240');
  px(ctx, 14, 44, CANVAS_WIDTH - 28, 2, '#B6885E');
  px(ctx, 14, 58, CANVAS_WIDTH - 28, 3, '#63432B');
  px(ctx, 14, 61, CANVAS_WIDTH - 28, 3, '#3B281B');
  for (let x = 22; x < CANVAS_WIDTH - 22; x += 28) {
    px(ctx, x, 48, 20, 8, '#7A5436');
    px(ctx, x, 48, 20, 1, '#9E734E');
  }

  // 4. 左侧阳光窗户
  const wx = 86;
  const wy = 10;
  px(ctx, wx - 3, wy - 2, 66, 36, '#6E4B30');
  px(ctx, wx, wy, 60, 30, '#8AD4F5');
  px(ctx, wx, wy + 12, 60, 18, '#B8ECFA');
  // 窗外像素白云
  px(ctx, wx + 8, wy + 8, 16, 4, '#FFFFFF');
  px(ctx, wx + 12, wy + 5, 8, 3, '#FFFFFF');
  px(ctx, wx + 38, wy + 13, 14, 4, '#F5FBFF');
  px(ctx, wx + 41, wy + 10, 7, 3, '#F5FBFF');
  // 窗框十字格与窗台
  px(ctx, wx + 29, wy, 2, 30, '#F5EFE2');
  px(ctx, wx, wy + 15, 60, 2, '#F5EFE2');
  px(ctx, wx - 5, wy + 30, 70, 4, '#D9C0A0');
  px(ctx, wx - 5, wy + 33, 70, 2, '#8F6A47');
  // 窗帘两侧（柔和鼠尾草绿）
  px(ctx, wx - 8, wy - 2, 9, 34, '#6A8F73');
  px(ctx, wx - 5, wy - 2, 3, 34, '#84AB8B');
  px(ctx, wx + 59, wy - 2, 9, 34, '#6A8F73');
  px(ctx, wx + 62, wy - 2, 3, 34, '#84AB8B');

  // 5. 中右方像素猫爪挂画与小壁钟
  const fx = 286;
  const fy = 12;
  px(ctx, fx - 2, fy - 2, 34, 26, '#5A3A24');
  px(ctx, fx, fy, 30, 22, '#F8F0E0');
  px(ctx, fx + 2, fy + 2, 26, 18, '#B98C6A');
  // 小猫爪印像素
  px(ctx, fx + 12, fy + 11, 6, 5, '#FAF5EC');
  px(ctx, fx + 9, fy + 8, 2, 2, '#FAF5EC');
  px(ctx, fx + 12, fy + 6, 2, 2, '#FAF5EC');
  px(ctx, fx + 16, fy + 6, 2, 2, '#FAF5EC');
  px(ctx, fx + 19, fy + 8, 2, 2, '#FAF5EC');

  // 小猫挂钟
  const cx = 362;
  const cy = 24;
  px(ctx, cx - 9, cy - 9, 18, 18, '#5C3B24');
  px(ctx, cx - 7, cy - 7, 14, 14, '#FAF5EC');
  px(ctx, cx, cy - 5, 1, 5, '#2B1A10');
  px(ctx, cx, cy, 4, 1, '#C66248');

  // 6. 客厅暖橡木地板拼接瓦片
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
      if (localY === 0) {
        color = '#9E7144';
      } else if (localY === 1 && localX > 1 && localX < 50) {
        color = '#DAB07E';
      } else if (localX === 0) {
        color = '#94683D';
      } else if (localY % 4 === 2 && hash2D(x >> 2, y) > 0.72) {
        color = '#B08050';
      }
      px(ctx, x, y, 1, 1, color);
    }
  }

  // 7. 地板边缘投影与两侧木框压边
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = `rgba(38, 22, 12, ${0.26 - i * 0.04})`;
    ctx.fillRect(18, 64 + i, CANVAS_WIDTH - 36, 1);
  }
  px(ctx, 14, 60, 6, CANVAS_HEIGHT - 74, '#4E3422');
  px(ctx, 20, 60, 2, CANVAS_HEIGHT - 74, '#7D5838');
  px(ctx, CANVAS_WIDTH - 20, 60, 6, CANVAS_HEIGHT - 74, '#4E3422');
  px(ctx, CANVAS_WIDTH - 22, 60, 2, CANVAS_HEIGHT - 74, '#7D5838');
  px(ctx, 14, CANVAS_HEIGHT - 16, CANVAS_WIDTH - 28, 6, '#4E3422');
  px(ctx, 14, CANVAS_HEIGHT - 18, CANVAS_WIDTH - 28, 2, '#7D5838');

  // 8. 编织客厅地毯（中央战斗视觉焦点）
  const { rug } = ARENA_DECOR;
  // 轻微投影
  ctx.fillStyle = 'rgba(42, 26, 16, 0.22)';
  ctx.fillRect(rug.x + 2, rug.y + 3, rug.w, rug.h);
  // 流苏边
  for (let ry = rug.y + 4; ry < rug.y + rug.h - 4; ry += 5) {
    px(ctx, rug.x - 4, ry, 4, 2, '#EFE2C9');
    px(ctx, rug.x + rug.w, ry, 4, 2, '#EFE2C9');
  }
  // 外框红陶与金线
  px(ctx, rug.x, rug.y, rug.w, rug.h, '#914338');
  px(ctx, rug.x + 2, rug.y + 2, rug.w - 4, rug.h - 4, '#B55B4B');
  px(ctx, rug.x + 6, rug.y + 6, rug.w - 12, rug.h - 12, '#E2C084');
  px(ctx, rug.x + 9, rug.y + 9, rug.w - 18, rug.h - 18, '#A94F41');
  // 织纹菱形点缀（低对比度不抢角色视线）
  for (let ry = rug.y + 12; ry < rug.y + rug.h - 12; ry++) {
    for (let rx = rug.x + 12; rx < rug.x + rug.w - 12; rx++) {
      const dx = Math.abs(((rx - rug.x) % 24) - 12);
      const dy = Math.abs(((ry - rug.y) % 24) - 12);
      if (dx + dy === 8 || dx + dy === 9) {
        px(ctx, rx, ry, 1, 1, '#C46C59');
      } else if ((rx + ry) % 4 === 0) {
        px(ctx, rx, ry, 1, 1, '#9E4639');
      }
    }
  }
  // 中央低调喵星徽记
  const mx = rug.x + Math.floor(rug.w / 2);
  const my = rug.y + Math.floor(rug.h / 2);
  px(ctx, mx - 8, my - 4, 16, 12, '#D9B173');
  px(ctx, mx - 6, my - 2, 12, 8, '#B86250');
  px(ctx, mx - 11, my - 10, 4, 4, '#D9B173');
  px(ctx, mx - 4, my - 14, 4, 4, '#D9B173');
  px(ctx, mx + 2, my - 14, 4, 4, '#D9B173');
  px(ctx, mx + 8, my - 10, 4, 4, '#D9B173');

  // 9. 斜射阳光光斑（柔和透明暖金层，增加空间通透感）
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

  // 10. 角落微弱暗角指示竞技场真实边界
  ctx.strokeStyle = 'rgba(42, 24, 14, 0.25)';
  ctx.lineWidth = 1;
  ctx.strokeRect(
    ARENA_BOUNDS.left - 0.5,
    ARENA_BOUNDS.top - 0.5,
    ARENA_BOUNDS.right - ARENA_BOUNDS.left + 1,
    ARENA_BOUNDS.bottom - ARENA_BOUNDS.top + 1,
  );

  return canvas;
}

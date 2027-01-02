/**
 * 像素风战斗特效与投射物绘制模块
 * 严格使用整数坐标绘制，杜绝糊边与过度渐变。
 */

import type { EnemyOrb, Particle, Projectile } from '../game/types';

/** 敌方投射物渲染无障碍选项 */
export interface EnemyOrbRenderOptions {
  reduceFlash?: boolean;
  highContrastTelegraph?: boolean;
}

/** 绘制敌方投射物（靛紫静电球 / Boss 过载炽红尘球，鲜明区分于我方金弹） */
export function drawEnemyOrb(
  ctx: CanvasRenderingContext2D,
  orb: EnemyOrb,
  time: number,
  options?: EnemyOrbRenderOptions,
): void {
  const x = Math.round(orb.x);
  const y = Math.round(orb.y);
  const reduceFlash = Boolean(options?.reduceFlash);
  const highContrast = Boolean(options?.highContrastTelegraph);
  const pulse = reduceFlash ? true : Math.floor(time * 20) % 2 === 0;
  ctx.save();
  // 高对比度模式：额外绘制深黑底 + 明黄像素警示框，确保混乱弹幕中一眼识别
  if (highContrast) {
    ctx.fillStyle = '#09060C';
    ctx.fillRect(x - 7, y - 7, 14, 14);
    ctx.strokeStyle = '#FFF176';
    ctx.lineWidth = 1;
    ctx.strokeRect(x - 6.5, y - 6.5, 13, 13);
  }
  if (orb.kind === 'plasma_orb') {
    // 深棕红轮廓 + 炽橙核心
    ctx.fillStyle = '#2B0D14';
    ctx.fillRect(x - 5, y - 4, 10, 8);
    ctx.fillRect(x - 4, y - 5, 8, 10);
    ctx.fillStyle = '#E0323B';
    ctx.fillRect(x - 4, y - 3, 8, 6);
    ctx.fillRect(x - 3, y - 4, 6, 8);
    ctx.fillStyle = pulse ? '#FFA63D' : '#FF6B3D';
    ctx.fillRect(x - 2, y - 2, 4, 4);
    ctx.fillStyle = '#FFF5C2';
    ctx.fillRect(x - 1, y - 1, 2, 2);
    if (pulse) {
      ctx.fillRect(x - 6, y, 2, 1);
      ctx.fillRect(x + 4, y, 2, 1);
    } else {
      ctx.fillRect(x, y - 6, 1, 2);
      ctx.fillRect(x, y + 4, 1, 2);
    }
    ctx.restore();
    return;
  }
  // 深靛外轮廓
  ctx.fillStyle = '#1A1030';
  ctx.fillRect(x - 5, y - 4, 10, 8);
  ctx.fillRect(x - 4, y - 5, 8, 10);
  // 电紫内圈
  ctx.fillStyle = '#6E4FD6';
  ctx.fillRect(x - 4, y - 3, 8, 6);
  ctx.fillRect(x - 3, y - 4, 6, 8);
  // 天蓝核心
  ctx.fillStyle = pulse ? '#7EEAFF' : '#55D1F5';
  ctx.fillRect(x - 2, y - 2, 4, 4);
  // 亮白跳动电火花点
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(x - 1, y - 1, 2, 2);
  if (pulse) {
    ctx.fillRect(x - 6, y, 2, 1);
    ctx.fillRect(x + 4, y, 2, 1);
  } else {
    ctx.fillRect(x, y - 6, 1, 2);
    ctx.fillRect(x, y + 4, 1, 2);
  }
  ctx.restore();
}

/** 绘制单一投射物（Chuyi 金色星火 / 甩尾毛球星弹 / 彗星毛球炮 / 狮吼波 / 双猫共鸣波） */
export function drawProjectile(ctx: CanvasRenderingContext2D, proj: Projectile, time: number): void {
  const x = Math.round(proj.x);
  const y = Math.round(proj.y);

  ctx.save();
  if (proj.kind === 'spark') {
    // 菱形闪烁金色毛火花
    const pulse = (Math.floor(time * 18) % 2) === 0 ? 1 : 0;
    ctx.fillStyle = '#3B2310';
    ctx.fillRect(x - 4, y - 4, 8, 8);
    ctx.fillStyle = '#E6B873';
    ctx.fillRect(x - 3, y - 3, 6, 6);
    ctx.fillStyle = '#FAF5EC';
    ctx.fillRect(x - 2, y - 2, 4, 4);
    ctx.fillStyle = '#FFF9C4';
    ctx.fillRect(x - 5 - pulse, y - 1, 10 + pulse * 2, 2);
    ctx.fillRect(x - 1, y - 5 - pulse, 2, 10 + pulse * 2);
  } else if (proj.kind === 'starball') {
    // 蓬松旋转金色星弹（Chuyi 三段重击）
    const rot = time * 10;
    // 尾部金屑
    const bx = Math.round(x - Math.cos(proj.angle) * 8);
    const by = Math.round(y - Math.sin(proj.angle) * 8);
    ctx.fillStyle = 'rgba(230, 184, 115, 0.55)';
    ctx.fillRect(bx - 3, by - 3, 6, 6);
    // 外轮廓
    ctx.fillStyle = '#2B1A10';
    ctx.fillRect(x - 7, y - 5, 14, 10);
    ctx.fillRect(x - 5, y - 7, 10, 14);
    // 琥珀主体
    ctx.fillStyle = '#C6833E';
    ctx.fillRect(x - 6, y - 4, 12, 8);
    ctx.fillRect(x - 4, y - 6, 8, 12);
    // 奶油蓬松高光
    ctx.fillStyle = '#F4ECE0';
    ctx.fillRect(x - 4, y - 4, 8, 6);
    ctx.fillStyle = '#FFFDF5';
    const sx = Math.round(Math.cos(rot) * 2);
    const sy = Math.round(Math.sin(rot) * 2);
    ctx.fillRect(x + sx - 1, y + sy - 1, 3, 3);
  } else if (proj.kind === 'comet') {
    // 蓄力重击金色彗星毛球炮：拖尾火焰星屑 + 超大旋转光球
    const rot = time * 14;
    for (let i = 1; i <= 3; i++) {
      const tx = Math.round(x - Math.cos(proj.angle) * (i * 9));
      const ty = Math.round(y - Math.sin(proj.angle) * (i * 9));
      const sz = Math.max(4, 12 - i * 3);
      ctx.fillStyle = i === 1 ? 'rgba(255, 224, 118, 0.72)' : 'rgba(224, 139, 46, 0.45)';
      ctx.fillRect(tx - Math.floor(sz / 2), ty - Math.floor(sz / 2), sz, sz);
    }
    const r = Math.round(proj.radius);
    ctx.fillStyle = '#2B1A10';
    ctx.fillRect(x - r, y - r + 2, r * 2, r * 2 - 4);
    ctx.fillRect(x - r + 2, y - r, r * 2 - 4, r * 2);
    ctx.fillStyle = '#C6833E';
    ctx.fillRect(x - r + 1, y - r + 3, r * 2 - 2, r * 2 - 6);
    ctx.fillRect(x - r + 3, y - r + 1, r * 2 - 6, r * 2 - 2);
    ctx.fillStyle = '#FFE082';
    ctx.fillRect(x - r + 3, y - r + 3, r * 2 - 6, r * 2 - 6);
    ctx.fillStyle = '#FFFDF5';
    const sx = Math.round(Math.cos(rot) * 3);
    const sy = Math.round(Math.sin(rot) * 3);
    ctx.fillRect(x - 3, y - 3, 6, 6);
    ctx.fillRect(x + sx - 1, y + sy - 1, 2, 2);
  } else if (proj.kind === 'duo_wave') {
    // 双猫共鸣波：银霜与金鬃双色穿刺月牙弧
    ctx.translate(x, y);
    ctx.rotate(proj.angle);
    const alpha = Math.max(0.32, proj.life / proj.maxLife);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#232934';
    ctx.fillRect(-5, -14, 7, 28);
    ctx.fillStyle = '#C6833E';
    ctx.fillRect(-4, -13, 6, 13);
    ctx.fillStyle = '#8EA6C2';
    ctx.fillRect(-4, 0, 6, 13);
    ctx.fillStyle = '#FFE88A';
    ctx.fillRect(-2, -10, 4, 10);
    ctx.fillStyle = '#DCE8F7';
    ctx.fillRect(-2, 0, 4, 10);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(1, -8, 3, 16);
  } else {
    // 狮吼波：宽幅金色声波月牙；金辉暮霞共鸣态叠加虹彩暖桃折射棱边与闪光棱点
    ctx.translate(x, y);
    ctx.rotate(proj.angle);
    const alpha = Math.max(0.25, proj.life / proj.maxLife);
    ctx.globalAlpha = alpha;
    if (proj.goldenRefract) {
      ctx.fillStyle = '#FF9C54';
      ctx.fillRect(-6, -15, 7, 30);
      ctx.fillStyle = '#FFE07A';
      ctx.fillRect(-4, -13, 6, 26);
      ctx.fillStyle = '#FFD6E6';
      ctx.fillRect(-2, -11, 3, 22);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(1, -8, 3, 16);
      const gl = (Math.floor(time * 22) % 2) === 0 ? 0 : 2;
      ctx.fillStyle = '#FFF9C4';
      ctx.fillRect(4, -7 + gl, 2, 2);
      ctx.fillRect(4, 5 - gl, 2, 2);
    } else {
      ctx.fillStyle = '#C6833E';
      ctx.fillRect(-4, -12, 6, 24);
      ctx.fillStyle = '#F4ECE0';
      ctx.fillRect(-2, -10, 4, 20);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(1, -7, 3, 14);
    }
  }
  ctx.restore();
}

/** 绘制像素风战斗粒子（爪痕弧光、黑爪踢击圈、震地波、狮吼环、木屑/猫毛） */
export function drawParticle(ctx: CanvasRenderingContext2D, pt: Particle): void {
  const ratio = Math.max(0, pt.life / pt.maxLife);
  const x = Math.round(pt.x);
  const y = Math.round(pt.y);

  ctx.save();
  ctx.globalAlpha = ratio;

  if (pt.kind === 'slash') {
    ctx.translate(x, y);
    ctx.rotate(pt.angle);
    const r = Math.round(pt.size * (0.75 + (1 - ratio) * 0.35));
    // 三道利落像素爪痕弧线
    ctx.strokeStyle = pt.colorAlt ?? '#8EA6C2';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(-6, 0, r * 0.72, -0.95, 0.95);
    ctx.stroke();

    ctx.strokeStyle = pt.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(-5, 0, r * 0.74, -0.82, 0.82);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-9, -4, r * 0.56, -0.6, 0.6);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-9, 4, r * 0.56, -0.6, 0.6);
    ctx.stroke();
  } else if (pt.kind === 'kick_ring') {
    // Haru 招牌双黑后爪蹬踢冲击波
    const r = Math.round(pt.size * (0.45 + (1 - ratio) * 0.9));
    ctx.strokeStyle = '#232934';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#F2F4F7';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, Math.max(2, r - 1), 0, Math.PI * 2);
    ctx.stroke();

    // 放射爪气线条
    for (let i = 0; i < 6; i++) {
      const a = pt.angle + (i - 2.5) * 0.36;
      const px0 = Math.round(x + Math.cos(a) * (r * 0.6));
      const py0 = Math.round(y + Math.sin(a) * (r * 0.6));
      ctx.fillStyle = i % 2 === 0 ? '#FFFFFF' : '#232934';
      ctx.fillRect(px0 - 1, py0 - 1, 3, 3);
    }
  } else if (pt.kind === 'slam_ring') {
    // 透视椭圆震地波
    const progress = 1 - ratio;
    const rx = Math.round(pt.size * (0.28 + progress * 0.78));
    const ry = Math.round(rx * 0.58);
    ctx.strokeStyle = pt.colorAlt ?? '#232934';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = pt.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(x, y, Math.max(2, rx - 1), Math.max(2, ry - 1), 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (pt.kind === 'roar_arc') {
    // Chuyi 狮鬃咆哮扩散声波弧
    const r = Math.round(pt.size * (0.55 + (1 - ratio) * 1.15));
    ctx.translate(x, y);
    ctx.rotate(pt.angle);
    ctx.strokeStyle = '#C6833E';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(-8, 0, r, -0.78, 0.78);
    ctx.stroke();

    ctx.strokeStyle = '#FAF5EC';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(-8, 0, r, -0.72, 0.72);
    ctx.stroke();
  } else if (pt.kind === 'static_arc') {
    // 静电蓬毛护盾 / 深夜跑酷电击环
    const progress = 1 - ratio;
    const r = Math.max(4, Math.round(pt.size * (0.35 + progress * 0.72)));
    ctx.strokeStyle = pt.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i < 6; i++) {
      const a = pt.angle + progress * 4 + (i * Math.PI) / 3;
      const sx = Math.round(x + Math.cos(a) * r);
      const sy = Math.round(y + Math.sin(a) * r);
      ctx.fillStyle = i % 2 === 0 ? (pt.colorAlt ?? '#FFF4A3') : '#FFFFFF';
      ctx.fillRect(sx - 1, sy - 1, 2, 2);
    }
  } else if (pt.kind === 'duo_ring') {
    // 双猫终极共鸣银金双层透视震波 + 八向星屑
    const progress = 1 - ratio;
    const rx = Math.round(pt.size * (0.22 + progress * 0.85));
    const ry = Math.round(rx * 0.58);
    ctx.strokeStyle = pt.colorAlt ?? '#FFE066';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = pt.color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(x, y, Math.max(4, rx - 4), Math.max(3, ry - 2), 0, 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i < 8; i++) {
      const a = progress * 3.5 + (i * Math.PI) / 4;
      const sx = Math.round(x + Math.cos(a) * rx);
      const sy = Math.round(y + Math.sin(a) * ry);
      ctx.fillStyle = i % 2 === 0 ? '#FFFFFF' : '#FFE88A';
      ctx.fillRect(sx - 2, sy - 2, 4, 4);
    }
  } else if (pt.kind === 'crit_star') {
    // 磨爪暴击四角闪星
    const arm = Math.max(3, Math.round(pt.size * (0.45 + (1 - ratio) * 0.55)));
    ctx.fillStyle = pt.colorAlt ?? '#FF7A3D';
    ctx.fillRect(x - arm, y - 1, arm * 2 + 1, 3);
    ctx.fillRect(x - 1, y - arm, 3, arm * 2 + 1);
    ctx.fillStyle = pt.color;
    ctx.fillRect(x - Math.floor(arm * 0.7), y, Math.floor(arm * 1.4) + 1, 1);
    ctx.fillRect(x, y - Math.floor(arm * 0.7), 1, Math.floor(arm * 1.4) + 1);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x - 1, y - 1, 3, 3);
  } else if (pt.kind === 'time_ring') {
    // 完美闪避冷青金双层扩散时间波纹
    const progress = 1 - ratio;
    const r = Math.max(6, Math.round(pt.size * (0.2 + progress * 0.9)));
    ctx.strokeStyle = pt.colorAlt ?? '#FFE994';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = pt.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, Math.max(4, r - 3), 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i < 8; i++) {
      const a = progress * 2.5 + (i * Math.PI) / 4;
      ctx.fillStyle = i % 2 === 0 ? '#FFFFFF' : '#8CF2FF';
      ctx.fillRect(Math.round(x + Math.cos(a) * r) - 1, Math.round(y + Math.sin(a) * r) - 1, 3, 3);
    }
  } else if (pt.kind === 'charge_ring') {
    // 蓄力就绪/爆发双色透视星环
    const progress = 1 - ratio;
    const rx = Math.max(5, Math.round(pt.size * (0.35 + progress * 0.72)));
    const ry = Math.round(rx * 0.62);
    ctx.strokeStyle = pt.colorAlt ?? '#232934';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = pt.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(x, y, Math.max(3, rx - 1), Math.max(2, ry - 1), 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (pt.kind === 'boss_ring') {
    // Boss 登场/转阶段/重砸猩红鎏金双层扩张震波环
    const progress = 1 - ratio;
    const rx = Math.max(8, Math.round(pt.size * (0.24 + progress * 0.88)));
    const ry = Math.round(rx * 0.6);
    ctx.strokeStyle = pt.colorAlt ?? '#FF4242';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = pt.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(x, y, Math.max(4, rx - 3), Math.max(3, ry - 2), 0, 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i < 8; i++) {
      const a = pt.angle + progress * 2.2 + (i * Math.PI) / 4;
      const sx = Math.round(x + Math.cos(a) * rx);
      const sy = Math.round(y + Math.sin(a) * ry);
      ctx.fillStyle = i % 2 === 0 ? '#FFE58F' : '#FF5A4E';
      ctx.fillRect(sx - 2, sy - 2, 4, 4);
    }
  } else if (pt.kind === 'lightning_bolt') {
    // 雷霆吸尘器魔像 G-IX 垂直青金像素落雷柱（从画面顶端劈落至地面靶心）
    const r = Math.max(10, Math.round(pt.size));
    const segments = 9;
    const topY = -8;
    const pts: Array<{ px: number; py: number }> = [];
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const jitter =
        i === 0 || i === segments ? 0 : Math.round(Math.sin(t * 21 + pt.x * 0.25 + ratio * 18) * (7 * ratio + 2));
      pts.push({ px: x + jitter, py: Math.round(topY + (y - topY) * t) });
    }
    // 外层紫青电晕
    ctx.strokeStyle = pt.colorAlt ?? '#9B5CF6';
    ctx.lineWidth = Math.max(3, Math.round(10 * ratio));
    ctx.beginPath();
    ctx.moveTo(pts[0].px, pts[0].py);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].px, pts[i].py);
    ctx.stroke();
    // 中层天蓝雷柱
    ctx.strokeStyle = pt.color;
    ctx.lineWidth = Math.max(2, Math.round(6 * ratio));
    ctx.beginPath();
    ctx.moveTo(pts[0].px, pts[0].py);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].px, pts[i].py);
    ctx.stroke();
    // 内核炽白高光
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = Math.max(1, Math.round(2.5 * ratio));
    ctx.beginPath();
    ctx.moveTo(pts[0].px, pts[0].py);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].px, pts[i].py);
    ctx.stroke();
    // 落点爆闪椭圆
    ctx.fillStyle = pt.color;
    ctx.fillRect(x - Math.round(r * 0.45 * ratio), y - 4, Math.round(r * 0.9 * ratio), 8);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x - 4, y - 2, 8, 4);
  } else if (pt.kind === 'sonic_cone') {
    // 机械狗王 K-9 声波咆哮三层扩散锯齿弧
    const r = Math.max(12, Math.round(pt.size * (0.42 + (1 - ratio) * 1.15)));
    ctx.translate(x, y);
    ctx.rotate(pt.angle);
    ctx.strokeStyle = pt.colorAlt ?? '#D62832';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(-6, 0, r, -0.68, 0.68);
    ctx.stroke();

    ctx.strokeStyle = pt.color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(-6, 0, Math.max(6, r - 2), -0.62, 0.62);
    ctx.stroke();

    ctx.strokeStyle = '#FFF7CC';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(-6, 0, Math.max(4, r - 4), -0.52, 0.52);
    ctx.stroke();
  } else if (pt.kind === 'heart') {
    // 胜利踩奶撒娇粉红像素小爱心（7×6 带深色描边与高光点）
    ctx.fillStyle = '#4A1F2D';
    ctx.fillRect(x - 3, y - 3, 2, 1);
    ctx.fillRect(x + 1, y - 3, 2, 1);
    ctx.fillRect(x - 4, y - 2, 8, 2);
    ctx.fillRect(x - 3, y, 6, 1);
    ctx.fillRect(x - 2, y + 1, 4, 1);
    ctx.fillRect(x - 1, y + 2, 2, 1);
    ctx.fillStyle = pt.color;
    ctx.fillRect(x - 3, y - 2, 2, 2);
    ctx.fillRect(x + 1, y - 2, 2, 2);
    ctx.fillRect(x - 2, y - 1, 4, 1);
    ctx.fillRect(x - 2, y, 4, 1);
    ctx.fillRect(x - 1, y + 1, 2, 1);
    ctx.fillStyle = pt.colorAlt ?? '#FFD4DF';
    ctx.fillRect(x - 2, y - 2, 1, 1);
  } else if (pt.kind === 'note') {
    // 呼噜撒娇复古 8-bit 音符 ♪（整数像素块绘制）
    ctx.fillStyle = '#3B2310';
    ctx.fillRect(x - 3, y + 1, 4, 3);
    ctx.fillRect(x, y - 4, 3, 7);
    ctx.fillRect(x + 2, y - 3, 2, 3);
    ctx.fillStyle = pt.color;
    ctx.fillRect(x - 2, y + 2, 2, 1);
    ctx.fillRect(x + 1, y - 3, 1, 6);
    ctx.fillRect(x + 2, y - 2, 1, 1);
    ctx.fillStyle = pt.colorAlt ?? '#FFF6C8';
    ctx.fillRect(x - 2, y + 1, 1, 1);
    ctx.fillRect(x + 1, y - 3, 1, 1);
  } else if (pt.kind === 'sweat') {
    // 受击紧张高对比天蓝像素汗珠（5×6 水滴）
    ctx.fillStyle = '#1E2F45';
    ctx.fillRect(x - 1, y - 3, 2, 1);
    ctx.fillRect(x - 2, y - 2, 4, 4);
    ctx.fillRect(x - 1, y + 2, 2, 1);
    ctx.fillStyle = pt.color;
    ctx.fillRect(x - 1, y - 2, 2, 4);
    ctx.fillStyle = pt.colorAlt ?? '#FFFFFF';
    ctx.fillRect(x - 1, y - 1, 1, 2);
  } else if (pt.kind === 'anger') {
    // 受击瞬间十字闪星 / 惊叹情绪符号 ※
    const arm = Math.max(2, Math.round(pt.size * (0.45 + (1 - ratio) * 0.45)));
    ctx.fillStyle = '#3B2310';
    ctx.fillRect(x - arm - 1, y - 1, arm * 2 + 3, 3);
    ctx.fillRect(x - 1, y - arm - 1, 3, arm * 2 + 3);
    ctx.fillStyle = pt.color;
    ctx.fillRect(x - arm, y, arm * 2 + 1, 1);
    ctx.fillRect(x, y - arm, 1, arm * 2 + 1);
    ctx.fillStyle = pt.colorAlt ?? '#FFFFFF';
    ctx.fillRect(x - 1, y - 1, 3, 3);
  } else if (pt.kind === 'chain_lightning') {
    // 「静电连环」锯齿链式闪电（从起点跳跃折线至目标坐标）
    const tx = Math.round(pt.targetX ?? x);
    const ty = Math.round(pt.targetY ?? y);
    const segs = 6;
    const dx = tx - x;
    const dy = ty - y;
    const len = Math.hypot(dx, dy) || 1;
    const perpX = -dy / len;
    const perpY = dx / len;
    const pts: Array<{ px: number; py: number }> = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const jitter = i === 0 || i === segs ? 0 : Math.sin(t * 17 + ratio * 28 + x * 0.13) * 6;
      pts.push({
        px: Math.round(x + dx * t + perpX * jitter),
        py: Math.round(y + dy * t + perpY * jitter),
      });
    }
    ctx.strokeStyle = pt.color;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(pts[0].px, pts[0].py);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].px, pts[i].py);
    ctx.stroke();
    ctx.strokeStyle = pt.colorAlt ?? '#FFF275';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pts[0].px, pts[0].py);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].px, pts[i].py);
    ctx.stroke();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pts[0].px, pts[0].py);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].px, pts[i].py);
    ctx.stroke();
  } else if (pt.kind === 'steam_burst') {
    // 「冰火双爪」融爆双色冰火交融冲击环 + 交替蒸汽像素块
    const progress = 1 - ratio;
    const r = Math.max(8, Math.round(pt.size * (0.28 + progress * 0.85)));
    ctx.strokeStyle = pt.colorAlt ?? '#FF8A4C';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(x, y, r, pt.angle, pt.angle + Math.PI);
    ctx.stroke();
    ctx.strokeStyle = pt.color;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(x, y, r, pt.angle + Math.PI, pt.angle + Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 6; i++) {
      const a = pt.angle + progress * 3 + (i * Math.PI) / 3;
      const px0 = Math.round(x + Math.cos(a) * r * 0.9);
      const py0 = Math.round(y + Math.sin(a) * r * 0.7);
      ctx.fillStyle = i % 2 === 0 ? '#DCF8FF' : '#FFE099';
      ctx.fillRect(px0 - 2, py0 - 2, 4, 4);
    }
  } else if (pt.kind === 'lucky_star') {
    // 「罐头幸运星」飘升闪耀金黄四角幸运星
    const arm = Math.max(2, Math.round(pt.size * (0.55 + ratio * 0.45)));
    ctx.fillStyle = '#38220D';
    ctx.fillRect(x - arm - 1, y - 1, arm * 2 + 3, 3);
    ctx.fillRect(x - 1, y - arm - 1, 3, arm * 2 + 3);
    ctx.fillStyle = pt.color;
    ctx.fillRect(x - arm, y, arm * 2 + 1, 1);
    ctx.fillRect(x, y - arm, 1, arm * 2 + 1);
    ctx.fillStyle = pt.colorAlt ?? '#FFFFFF';
    ctx.fillRect(x - 1, y - 1, 2, 2);
  } else if (pt.kind === 'paper_leaf') {
    // 深夜书房飘落翻飞的精装书页纸片（带深边折角感与水平翻页闪动）
    const flip = Math.floor(pt.life * 14 + pt.angle) % 2 === 0;
    const w = flip ? 4 : 3;
    const h = flip ? 2 : 3;
    ctx.fillStyle = '#4A3A28';
    ctx.fillRect(x - 2, y - 1, w + 1, h + 1);
    ctx.fillStyle = pt.color;
    ctx.fillRect(x - 2, y - 2, w, h);
    ctx.fillStyle = pt.colorAlt ?? '#BDA988';
    ctx.fillRect(x - 2, y - 2 + h - 1, w, 1);
  } else if (pt.kind === 'petal') {
    // 暮光阳台/暖阳温室碎盆飞散的绿叶与粉/奶油小花瓣
    const w = Math.max(2, Math.round(pt.size));
    const h = Math.floor(pt.life * 12 + pt.angle) % 2 === 0 ? 2 : 1;
    ctx.fillStyle = pt.colorAlt ?? '#2B1814';
    ctx.fillRect(x - 1, y, w, h);
    ctx.fillStyle = pt.color;
    ctx.fillRect(x - 1, y - 1, w, h);
  } else if (pt.kind === 'steam_puff') {
    // 雨夜咖啡角马克杯袅袅升腾的柔和奶白热气团（无重描边，随寿命舒展淡出）
    const sz = Math.max(2, Math.round(pt.size * (0.85 + (1 - ratio) * 0.65)));
    const sway = Math.round(Math.sin((1 - ratio) * 6 + pt.angle) * 1.4);
    ctx.fillStyle = pt.colorAlt ?? '#C9B29A';
    ctx.fillRect(x + sway - Math.floor(sz / 2), y - Math.floor(sz / 2) + 1, sz, sz - 1);
    ctx.fillStyle = pt.color;
    ctx.fillRect(x + sway - Math.floor(sz / 2), y - Math.floor(sz / 2), sz, Math.max(1, sz - 1));
  } else if (pt.kind === 'frost_matrix') {
    // Haru「银霜彗星破甲阵」：旋转双层八角形冰霜破甲符文阵 + 四正四斜冰晶尖角
    const progress = 1 - ratio;
    const rx = Math.max(12, Math.round(pt.size * (0.34 + progress * 0.68)));
    const ry = Math.round(rx * 0.58);
    ctx.strokeStyle = '#18324E';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = pt.color;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();

    // 内旋双层菱形星阵（随时间旋转保持整数像素锐度）
    const rot = pt.angle + progress * 1.4;
    ctx.strokeStyle = pt.colorAlt ?? '#FFFFFF';
    ctx.lineWidth = 1.5;
    for (let layer = 0; layer < 2; layer++) {
      const offset = rot + (layer * Math.PI) / 4;
      ctx.beginPath();
      for (let i = 0; i <= 4; i++) {
        const a = offset + (i * Math.PI) / 2;
        const px0 = Math.round(x + Math.cos(a) * rx * 0.86);
        const py0 = Math.round(y + Math.sin(a) * ry * 0.86);
        if (i === 0) ctx.moveTo(px0, py0);
        else ctx.lineTo(px0, py0);
      }
      ctx.stroke();
    }

    // 八向冰晶尖柱与碎屑亮点
    for (let i = 0; i < 8; i++) {
      const a = rot + (i * Math.PI) / 4;
      const vx0 = Math.round(x + Math.cos(a) * rx);
      const vy0 = Math.round(y + Math.sin(a) * ry);
      ctx.fillStyle = '#18324E';
      ctx.fillRect(vx0 - 2, vy0 - 3, 5, 6);
      ctx.fillStyle = i % 2 === 0 ? '#FFFFFF' : '#9CEBFF';
      ctx.fillRect(vx0 - 1, vy0 - 2, 3, 4);
    }
  } else if (pt.kind === 'comet_drop') {
    // Haru 破甲阵斜向坠落的银霜巨型彗星（左上至右下光尾 + 落点十字冰晶爆闪）
    const progress = 1 - ratio;
    const tx = Math.round(pt.targetX ?? x);
    const ty = Math.round(pt.targetY ?? y);
    const startX = tx - 46;
    const startY = ty - 98;
    const travel = Math.min(1, progress * 2.3);
    const curX = Math.round(startX + (tx - startX) * travel);
    const curY = Math.round(startY + (ty - startY) * travel);

    // 沿运动反方向（左上）拖曳冰银彗尾光束
    for (let i = 1; i <= 5; i++) {
      const bx = Math.round(curX - i * 6);
      const by = Math.round(curY - i * 13);
      if (by < -16) continue;
      const sz = Math.max(2, 9 - i);
      ctx.fillStyle = i <= 2 ? pt.color : (pt.colorAlt ?? '#7CE4FF');
      ctx.fillRect(bx - Math.floor(sz / 2), by - Math.floor(sz / 2), sz, sz);
    }
    // 彗星冰晶核
    ctx.fillStyle = '#1B3452';
    ctx.fillRect(curX - 5, curY - 5, 10, 10);
    ctx.fillStyle = pt.colorAlt ?? '#7CE4FF';
    ctx.fillRect(curX - 4, curY - 4, 8, 8);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(curX - 2, curY - 2, 4, 4);

    // 落地后绽放十字碎甲星芒与小裂环
    if (progress > 0.36) {
      const blast = Math.min(1, (progress - 0.36) / 0.64);
      const arm = Math.max(4, Math.round(pt.size * (0.45 + blast * 0.8)));
      ctx.fillStyle = '#1B3452';
      ctx.fillRect(tx - arm - 1, ty - 2, arm * 2 + 3, 5);
      ctx.fillRect(tx - 2, ty - arm - 1, 5, arm * 2 + 3);
      ctx.fillStyle = pt.colorAlt ?? '#7CE4FF';
      ctx.fillRect(tx - arm, ty - 1, arm * 2 + 1, 3);
      ctx.fillRect(tx - 1, ty - arm, 3, arm * 2 + 1);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(tx - 2, ty - 2, 5, 5);
    }
  } else if (pt.kind === 'roar_tide') {
    // Chuyi「金鬃万象狮吼潮」：锐利三层琥珀金/奶油白声波海啸扩散环 + 飞扬金羽
    const progress = 1 - ratio;
    const rx = Math.max(12, Math.round(pt.size * (0.28 + progress * 0.86)));
    const ry = Math.round(rx * 0.56);
    ctx.strokeStyle = '#3B1E0E';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = pt.colorAlt ?? '#FF9E44';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = pt.color;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(x, y, Math.max(4, rx - 3), Math.max(3, ry - 2), 0, 0, Math.PI * 2);
    ctx.stroke();

    // 狮鬃外涌金羽星屑与锯齿浪花点
    for (let i = 0; i < 12; i++) {
      const a = pt.angle + progress * 2.1 + (i * Math.PI * 2) / 12;
      const sx = Math.round(x + Math.cos(a) * (rx + (i % 2 === 0 ? 3 : -1)));
      const sy = Math.round(y + Math.sin(a) * (ry + (i % 2 === 0 ? 2 : -1)));
      ctx.fillStyle = i % 3 === 0 ? '#FFFFFF' : i % 3 === 1 ? '#FFE066' : '#FF8A38';
      ctx.fillRect(sx - 1, sy - 1, i % 2 === 0 ? 4 : 2, 2);
    }
  } else if (pt.kind === 'tandem_burst') {
    // 双猫「默契连携」银霜×金鬃双色交叉星芒与扩散共鸣环
    const progress = 1 - ratio;
    const r = Math.max(5, Math.round(pt.size * (0.35 + progress * 0.8)));
    ctx.strokeStyle = pt.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, r, pt.angle, pt.angle + Math.PI);
    ctx.stroke();
    ctx.strokeStyle = pt.colorAlt ?? '#FFE07A';
    ctx.beginPath();
    ctx.arc(x, y, r, pt.angle + Math.PI, pt.angle + Math.PI * 2);
    ctx.stroke();
    // 交叉十字像素星芒
    const arm = Math.max(3, Math.round(pt.size * 0.52 * ratio));
    ctx.fillStyle = '#1E161E';
    ctx.fillRect(x - arm - 1, y - 1, arm * 2 + 3, 3);
    ctx.fillRect(x - 1, y - arm - 1, 3, arm * 2 + 3);
    ctx.fillStyle = pt.color;
    ctx.fillRect(x - arm, y, arm * 2 + 1, 1);
    ctx.fillStyle = pt.colorAlt ?? '#FFE07A';
    ctx.fillRect(x, y - arm, 1, arm * 2 + 1);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x - 1, y - 1, 2, 2);
  } else if (pt.kind === 'dash_cancel_ring') {
    // 冲刺取消拍：倾斜双层像素节拍扩散环 + 4 枚高速旋绕菱形星点
    const progress = 1 - ratio;
    const rx = Math.max(8, Math.round(pt.size * (0.42 + progress * 0.72)));
    const ry = Math.round(rx * 0.56);
    ctx.strokeStyle = '#18141C';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = pt.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 4; i++) {
      const a = pt.angle + progress * 1.4 + (i * Math.PI) / 2;
      const sx = Math.round(x + Math.cos(a) * rx);
      const sy = Math.round(y + Math.sin(a) * ry);
      ctx.fillStyle = i % 2 === 0 ? '#FFFFFF' : (pt.colorAlt ?? pt.color);
      ctx.fillRect(sx - 1, sy - 1, 3, 3);
    }
  } else if (pt.kind === 'combo_beat_star') {
    // 连击升阶 / 取消拍追击锐利四角像素菱星
    const arm = Math.max(2, Math.round(pt.size * 0.55 * (0.45 + ratio * 0.55)));
    ctx.fillStyle = '#18121B';
    ctx.fillRect(x - arm - 1, y - 1, arm * 2 + 3, 3);
    ctx.fillRect(x - 1, y - arm - 1, 3, arm * 2 + 3);
    ctx.fillStyle = pt.colorAlt ?? pt.color;
    ctx.fillRect(x - arm, y, arm * 2 + 1, 1);
    ctx.fillRect(x, y - arm, 1, arm * 2 + 1);
    ctx.fillStyle = pt.color;
    ctx.fillRect(x - 1, y - 1, 3, 3);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x, y, 1, 1);
  } else if (pt.kind === 'paw_print') {
    // 轻雪纷飞天气共鸣：地板留痕小肉垫印（区分 Haru 深炭黑爪垫 / Chuyi 奶油蓬毛粉棕大肉垫）
    ctx.translate(x, y);
    const snapped = Math.round(pt.angle / (Math.PI / 4)) * (Math.PI / 4);
    ctx.rotate(snapped);
    ctx.globalAlpha = Math.min(0.88, ratio * 1.15);
    const isHaru = pt.catId !== 'chuyi';
    if (isHaru) {
      // Haru 标志性深炭黑爪垫配极淡雪坑白沿，厚实圆润
      ctx.fillStyle = 'rgba(232, 246, 255, 0.72)';
      ctx.fillRect(-3, -2, 6, 5);
      ctx.fillStyle = '#3E4652';
      ctx.fillRect(-2, 0, 4, 2);
      ctx.fillStyle = '#252B34';
      ctx.fillRect(-1, 0, 2, 2);
      // 3 枚深炭黑圆润小趾垫
      ctx.fillRect(-2, -2, 1, 1);
      ctx.fillRect(0, -3, 1, 1);
      ctx.fillRect(2, -2, 1, 1);
    } else {
      // Chuyi 蓬松奶油米白绒毛晕影 + 暖棕粉大掌心，毛茸茸更大一圈
      ctx.fillStyle = 'rgba(244, 236, 224, 0.78)';
      ctx.fillRect(-4, -3, 8, 6);
      ctx.fillStyle = '#9C725D';
      ctx.fillRect(-2, 0, 4, 2);
      ctx.fillStyle = '#C99680';
      ctx.fillRect(-1, 0, 2, 1);
      // 4 枚暖粉棕蓬松小趾垫
      ctx.fillRect(-3, -2, 1, 1);
      ctx.fillRect(-1, -3, 1, 1);
      ctx.fillRect(1, -3, 1, 1);
      ctx.fillRect(3, -2, 1, 1);
    }
  } else if (pt.kind === 'frost_prism') {
    // 细雨霜晶共鸣：深海青描边 + 冰蓝十字六角霜晶 + 纯白星核
    const arm = Math.max(2, Math.round(pt.size * (0.45 + ratio * 0.55)));
    ctx.fillStyle = '#18364F';
    ctx.fillRect(x - arm - 1, y - 1, arm * 2 + 3, 3);
    ctx.fillRect(x - 1, y - arm - 1, 3, arm * 2 + 3);
    ctx.fillStyle = pt.colorAlt ?? '#7CE4FF';
    ctx.fillRect(x - arm, y, arm * 2 + 1, 1);
    ctx.fillRect(x, y - arm, 1, arm * 2 + 1);
    if (arm >= 3) {
      ctx.fillRect(x - 2, y - 2, 1, 1);
      ctx.fillRect(x + 2, y - 2, 1, 1);
      ctx.fillRect(x - 2, y + 2, 1, 1);
      ctx.fillRect(x + 2, y + 2, 1, 1);
    }
    ctx.fillStyle = pt.color;
    ctx.fillRect(x - 1, y - 1, 3, 3);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x, y, 1, 1);
  } else if (pt.kind === 'sun_prism') {
    // 金辉暮霞折射共鸣：琥珀金与暖桃粉双色透视棱镜扩散环 + 4 枚虹彩菱点
    const progress = 1 - ratio;
    const rx = Math.max(8, Math.round(pt.size * (0.3 + progress * 0.85)));
    const ry = Math.round(rx * 0.55);
    ctx.strokeStyle = pt.colorAlt ?? '#FFAD7A';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = pt.color;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(x, y, Math.max(4, rx - 2), Math.max(2, ry - 1), 0, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 4; i++) {
      const a = pt.angle + progress * 1.8 + (i * Math.PI) / 2;
      const sx = Math.round(x + Math.cos(a) * rx);
      const sy = Math.round(y + Math.sin(a) * ry);
      ctx.fillStyle = i === 0 ? '#FFFFFF' : i === 1 ? '#FFE482' : i === 2 ? '#FFC4D8' : '#A8F2FF';
      ctx.fillRect(sx - 1, sy - 1, 3, 3);
    }
  } else {
    // 方形像素粒子（毛絮/火星/木屑/尘埃）
    const s = Math.max(1, Math.round(pt.size * (0.5 + ratio * 0.5)));
    ctx.fillStyle = pt.color;
    ctx.fillRect(x - Math.floor(s / 2), y - Math.floor(s / 2), s, s);
  }

  ctx.restore();
}

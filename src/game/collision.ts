/**
 * 几何碰撞与命中判定纯函数集合
 */

import { ARENA_BOUNDS, type Obstacle, type Vec2 } from './types';

/** 归一化角度差到 [-PI, PI] */
export function normalizeAngle(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/** 限制数值在 [min, max] 之间 */
export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

/** 计算两点距离 */
export function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(bx - ax, by - ay);
}

/** 圆形实体与竞技场边界约束，返回是否撞墙 */
export function clampToArena(entity: { x: number; y: number; radius: number }): boolean {
  let hitWall = false;
  const minX = ARENA_BOUNDS.left + entity.radius;
  const maxX = ARENA_BOUNDS.right - entity.radius;
  const minY = ARENA_BOUNDS.top + entity.radius;
  const maxY = ARENA_BOUNDS.bottom - entity.radius;

  if (entity.x < minX) {
    entity.x = minX;
    hitWall = true;
  } else if (entity.x > maxX) {
    entity.x = maxX;
    hitWall = true;
  }

  if (entity.y < minY) {
    entity.y = minY;
    hitWall = true;
  } else if (entity.y > maxY) {
    entity.y = maxY;
    hitWall = true;
  }
  return hitWall;
}

/** 判断圆与矩形障碍物是否重叠，若重叠返回推出向量 */
export function resolveCircleObstacle(
  x: number,
  y: number,
  radius: number,
  obs: Obstacle,
): Vec2 | null {
  const closestX = clamp(x, obs.x - obs.halfW, obs.x + obs.halfW);
  const closestY = clamp(y, obs.y - obs.halfH, obs.y + obs.halfH);
  const dx = x - closestX;
  const dy = y - closestY;
  const dSq = dx * dx + dy * dy;

  if (dSq >= radius * radius) {
    return null;
  }

  if (dSq > 1e-6) {
    const d = Math.sqrt(dSq);
    const push = radius - d;
    return { x: (dx / d) * push, y: (dy / d) * push };
  }

  // 圆心已落入矩形内部时，选择最短轴推出
  const penLeft = Math.abs(x - (obs.x - obs.halfW));
  const penRight = Math.abs(obs.x + obs.halfW - x);
  const penTop = Math.abs(y - (obs.y - obs.halfH));
  const penBottom = Math.abs(obs.y + obs.halfH - y);
  const minPen = Math.min(penLeft, penRight, penTop, penBottom);

  if (minPen === penLeft) return { x: -(penLeft + radius), y: 0 };
  if (minPen === penRight) return { x: penRight + radius, y: 0 };
  if (minPen === penTop) return { x: 0, y: -(penTop + radius) };
  return { x: 0, y: penBottom + radius };
}

/** 判断圆是否处于指定方向的扇形攻击范围内 */
export function isCircleInArc(
  originX: number,
  originY: number,
  dirAngle: number,
  range: number,
  halfSpreadRad: number,
  targetX: number,
  targetY: number,
  targetRadius: number,
): boolean {
  const dx = targetX - originX;
  const dy = targetY - originY;
  const d = Math.hypot(dx, dy);
  if (d > range + targetRadius) return false;
  // 贴身判定直接命中，避免背后贴脸打空手感差
  if (d <= Math.max(8, targetRadius * 0.9)) return true;
  const angleToTarget = Math.atan2(dy, dx);
  return Math.abs(normalizeAngle(angleToTarget - dirAngle)) <= halfSpreadRad;
}

/** 判断两个圆形是否相交 */
export function circlesOverlap(
  ax: number,
  ay: number,
  ar: number,
  bx: number,
  by: number,
  br: number,
): boolean {
  const dx = bx - ax;
  const dy = by - ay;
  const rSum = ar + br;
  return dx * dx + dy * dy <= rSum * rSum;
}

/** 分离两个重叠的圆形实体（返回施加在 A 上的偏移比例由 weightA 决定） */
export function separateCircles(
  a: { x: number; y: number; radius: number },
  b: { x: number; y: number; radius: number },
  weightA = 0.5,
): boolean {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dSq = dx * dx + dy * dy;
  const minD = a.radius + b.radius;
  if (dSq >= minD * minD) return false;

  const d = Math.sqrt(dSq);
  const nx = d > 1e-4 ? dx / d : 1;
  const ny = d > 1e-4 ? dy / d : 0;
  const overlap = minD - d;
  a.x -= nx * overlap * weightA;
  a.y -= ny * overlap * weightA;
  b.x += nx * overlap * (1 - weightA);
  b.y += ny * overlap * (1 - weightA);
  return true;
}

/** 计算点 P 到线段 AB 的最短距离（用于 Boss 旋转吸尘激光判定） */
export function pointToSegmentDist(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const abx = bx - ax;
  const aby = by - ay;
  const lenSq = abx * abx + aby * aby;
  if (lenSq <= 1e-6) {
    return Math.hypot(px - ax, py - ay);
  }
  const t = clamp(((px - ax) * abx + (py - ay) * aby) / lenSq, 0, 1);
  const cx = ax + abx * t;
  const cy = ay + aby * t;
  return Math.hypot(px - cx, py - cy);
}

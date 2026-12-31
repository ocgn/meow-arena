import { describe, expect, it } from 'vitest';
import {
  circlesOverlap,
  clampToArena,
  isCircleInArc,
  resolveCircleObstacle,
  separateCircles,
} from '../src/game/collision';
import { ARENA_BOUNDS, type Obstacle } from '../src/game/types';

describe('collision 碰撞与命中判定', () => {
  it('clampToArena 会正确将实体限制在客厅地板范围内', () => {
    const entity = { x: 0, y: 999, radius: 10 };
    const hit = clampToArena(entity);
    expect(hit).toBe(true);
    expect(entity.x).toBe(ARENA_BOUNDS.left + 10);
    expect(entity.y).toBe(ARENA_BOUNDS.bottom - 10);
  });

  it('resolveCircleObstacle 会沿最短轴推出重叠障碍物的圆形', () => {
    const box: Obstacle = {
      id: 1,
      kind: 'box',
      x: 100,
      y: 100,
      halfW: 12,
      halfH: 10,
      hp: 36,
      maxHp: 36,
      flashTimer: 0,
      destructible: true,
    };
    expect(resolveCircleObstacle(140, 100, 10, box)).toBeNull();
    const push = resolveCircleObstacle(118, 100, 10, box);
    expect(push).not.toBeNull();
    expect(push!.x).toBeCloseTo(4, 3);
    expect(push!.y).toBeCloseTo(0, 3);
  });

  it('isCircleInArc 正确判断正前方与背面扇形范围', () => {
    expect(isCircleInArc(100, 100, 0, 40, 1.0, 130, 100, 8)).toBe(true);
    expect(isCircleInArc(100, 100, 0, 40, 1.0, 60, 100, 8)).toBe(false);
    // 超出射程
    expect(isCircleInArc(100, 100, 0, 40, 1.0, 160, 100, 8)).toBe(false);
    // 贴身背击容错
    expect(isCircleInArc(100, 100, 0, 40, 1.0, 96, 100, 8)).toBe(true);
  });

  it('circlesOverlap 与 separateCircles 工作正常', () => {
    expect(circlesOverlap(0, 0, 10, 15, 0, 10)).toBe(true);
    expect(circlesOverlap(0, 0, 10, 25, 0, 10)).toBe(false);

    const a = { x: 100, y: 100, radius: 10 };
    const b = { x: 110, y: 100, radius: 10 };
    expect(separateCircles(a, b, 0.5)).toBe(true);
    expect(b.x - a.x).toBeCloseTo(20, 3);
  });
});

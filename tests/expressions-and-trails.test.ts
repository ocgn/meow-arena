import { describe, expect, it } from 'vitest';
import { CHARGE_MAX_TIME } from '../src/game/characters';
import {
  castDuoUlt,
  createEmptyInput,
  createGameState,
  spawnEnemy,
  spawnPickup,
  startNewGame,
  tickGame,
} from '../src/game/simulation';
import type { GameState, InputState } from '../src/game/types';

/** 按固定 60fps 推进指定秒数 */
function advance(state: GameState, seconds: number, inputBuilder?: (i: number) => InputState): void {
  const steps = Math.round(seconds * 60);
  for (let i = 0; i < steps; i++) {
    tickGame(state, inputBuilder ? inputBuilder(i) : createEmptyInput(), 1 / 60);
  }
}

describe('双猫表情演出、受击飞毛与蓄力残影拖尾（v0.13）', () => {
  it('Haru 与 Chuyi 受击均会迸发专属飞毛、冲击星与像素汗珠并保持 0.30s 三帧硬直', () => {
    for (const cat of ['haru', 'chuyi'] as const) {
      const state = createGameState(undefined, cat === 'haru' ? 9101 : 9102);
      startNewGame(state, cat);
      state.waveState = 'fighting';
      state.pendingSpawns = [];
      state.player.invulnTimer = 0;
      state.player.shieldCharges = 0;
      state.particles = [];

      spawnEnemy(state, 'mouse', { x: state.player.x, y: state.player.y });
      tickGame(state, createEmptyInput(), 1 / 60);

      expect(state.player.hurtTimer).toBeGreaterThan(0.25);
      expect(state.player.anim).toBe('hurt');
      expect(state.player.animTime).toBe(0);
      expect(state.particles.some((pt) => pt.kind === (cat === 'haru' ? 'fur_silver' : 'fur_gold'))).toBe(true);
      expect(state.particles.some((pt) => pt.kind === 'anger')).toBe(true);
      expect(state.particles.some((pt) => pt.kind === 'sweat')).toBe(true);
    }
  });

  it('静电蓬毛护盾挡伤时不会掉落猫毛或弹出受击汗珠', () => {
    const state = createGameState(undefined, 9103);
    startNewGame(state, 'haru');
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.player.invulnTimer = 0;
    state.player.shieldCharges = 1;
    state.particles = [];

    const startHp = state.player.roster.haru.hp;
    spawnEnemy(state, 'mouse', { x: state.player.x, y: state.player.y });
    tickGame(state, createEmptyInput(), 1 / 60);

    expect(state.player.shieldCharges).toBe(0);
    expect(state.player.roster.haru.hp).toBe(startHp);
    expect(state.player.hurtTimer).toBe(0);
    expect(state.player.anim).not.toBe('hurt');
    expect(state.particles.some((pt) => pt.kind === 'static_arc')).toBe(true);
    expect(state.particles.some((pt) => pt.kind === 'sweat')).toBe(false);
    expect(state.particles.some((pt) => pt.kind === 'anger')).toBe(false);
  });

  it('波次清场、强化选卡、拾取罐头与双猫合体终结拍均会飘出爱心/音符像素符号', () => {
    // 1. 波次清场踩奶撒娇期间周期性飘出爱心与音符
    const s1 = createGameState(undefined, 9201);
    startNewGame(s1, 'haru');
    s1.waveState = 'clear';
    s1.waveTimer = 1.3;
    s1.particles = [];
    advance(s1, 1.25);
    expect(s1.player.anim).toBe('victory');
    expect(s1.particles.some((pt) => pt.kind === 'heart')).toBe(true);
    expect(s1.particles.some((pt) => pt.kind === 'note')).toBe(true);

    // 2. 拾取金枪鱼罐头双猫开心呼噜
    const s2 = createGameState(undefined, 9202);
    startNewGame(s2, 'chuyi');
    s2.waveState = 'fighting';
    s2.pendingSpawns = [];
    s2.particles = [];
    spawnPickup(s2, 'can', s2.player.x, s2.player.y);
    tickGame(s2, createEmptyInput(), 1 / 60);
    expect(s2.particles.some((pt) => pt.kind === 'heart')).toBe(true);
    expect(s2.particles.some((pt) => pt.kind === 'note')).toBe(true);

    // 3. 强化选卡阶段持续踩奶撒娇并飘出情绪符号
    const s3 = createGameState(undefined, 9203);
    startNewGame(s3, 'haru');
    s3.phase = 'upgrade';
    s3.particles = [];
    advance(s3, 1.5);
    expect(s3.player.anim).toBe('victory');
    expect(s3.particles.some((pt) => pt.kind === 'heart' || pt.kind === 'note')).toBe(true);

    // 4. 双猫合体终结拍同步飘出爱心与音符
    const s4 = createGameState(undefined, 9204);
    startNewGame(s4, 'haru');
    s4.waveState = 'fighting';
    s4.pendingSpawns = [];
    s4.player.synergy = s4.player.maxSynergy;
    s4.particles = [];
    expect(castDuoUlt(s4)).toBe(true);
    advance(s4, 1.0);
    expect(s4.particles.some((pt) => pt.kind === 'heart')).toBe(true);
    expect(s4.particles.some((pt) => pt.kind === 'note')).toBe(true);
  });

  it('闪避均匀生成带角色专属着色剪影的像素残影（Haru 冰蓝 / Chuyi 暖金）', () => {
    const h = createGameState(undefined, 9301);
    startNewGame(h, 'haru');
    h.particles = [];
    tickGame(h, { ...createEmptyInput(), moveX: 1, dodgePressed: true }, 1 / 60);
    advance(h, 0.16);
    const haruAfter = h.particles.filter((pt) => pt.kind === 'afterimage' && pt.anim === 'dodge');
    expect(haruAfter.length).toBeGreaterThanOrEqual(4);
    expect(haruAfter.every((pt) => pt.tintColor === '#AEEBFF')).toBe(true);

    const c = createGameState(undefined, 9302);
    startNewGame(c, 'chuyi');
    c.particles = [];
    tickGame(c, { ...createEmptyInput(), moveX: 1, dodgePressed: true }, 1 / 60);
    advance(c, 0.16);
    const chuyiAfter = c.particles.filter((pt) => pt.kind === 'afterimage' && pt.anim === 'dodge');
    expect(chuyiAfter.length).toBeGreaterThanOrEqual(4);
    expect(chuyiAfter.every((pt) => pt.tintColor === '#FFE082')).toBe(true);
  });

  it('蓄力聚气生成向内吸入粒子，二阶释放与完美闪避反击喷吐高密度流光残影拖尾', () => {
    const state = createGameState(undefined, 9401);
    startNewGame(state, 'haru');
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.particles = [];

    // 蓄力聚气阶段应产生聚气星屑粒子
    advance(state, CHARGE_MAX_TIME + 0.05, () => ({ ...createEmptyInput(), chargeHeld: true }));
    expect(state.particles.some((pt) => pt.kind === 'spark')).toBe(true);

    // 松开释放二阶满蓄力重击，产生高密度 charge 残影拖尾
    state.particles = [];
    tickGame(state, { ...createEmptyInput(), chargeHeld: false }, 1 / 60);
    advance(state, 0.25);
    const chargeTrails = state.particles.filter((pt) => pt.kind === 'afterimage' && pt.anim === 'charge');
    expect(chargeTrails.length).toBeGreaterThanOrEqual(5);
    expect(chargeTrails.some((pt) => pt.tintColor === '#B8F2FF')).toBe(true);

    // 完美闪避反击重击呈现青金双色交替流光残影
    const s2 = createGameState(undefined, 9402);
    startNewGame(s2, 'chuyi');
    s2.waveState = 'fighting';
    s2.pendingSpawns = [];
    s2.player.counterChargeTimer = 1.0;
    s2.particles = [];
    tickGame(s2, { ...createEmptyInput(), attackPressed: true }, 1 / 60);
    advance(s2, 0.22);
    const counterTrails = s2.particles.filter((pt) => pt.kind === 'afterimage' && pt.anim === 'charge');
    const uniqueTints = new Set(counterTrails.map((pt) => pt.tintColor));
    expect(counterTrails.length).toBeGreaterThanOrEqual(5);
    expect(uniqueTints.has('#8CF2FF')).toBe(true);
    expect(uniqueTints.has('#FFE97D')).toBe(true);
  });
});

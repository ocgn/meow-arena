import { describe, expect, it } from 'vitest';
import { buildWaveQueue } from '../src/game/arena';
import {
  createEmptyInput,
  createGameState,
  spawnEnemy,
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

describe('elites 精英怪变种与像素电球机制', () => {
  it('波次曲线在第 3 波首发强化发条鼠、第 4 波引入静电毛线球并限制精英上限', () => {
    const w1 = buildWaveQueue(1);
    const w2 = buildWaveQueue(2);
    const w3 = buildWaveQueue(3);
    const w4 = buildWaveQueue(4);
    const w10 = buildWaveQueue(10);

    expect(w1.includes('elite_mouse') || w1.includes('elite_yarn')).toBe(false);
    expect(w2.includes('elite_mouse') || w2.includes('elite_yarn')).toBe(false);
    expect(w3).toContain('elite_mouse');
    expect(w3).not.toContain('elite_yarn');
    expect(w4).toContain('elite_mouse');
    expect(w4).toContain('elite_yarn');

    expect(w10.filter((k) => k === 'elite_mouse').length).toBeLessThanOrEqual(2);
    expect(w10.filter((k) => k === 'elite_yarn').length).toBeLessThanOrEqual(2);
  });

  it('强化发条鼠会触发登场横幅与二连冲刺，并可在蓄力期被重击打断', () => {
    const state = createGameState(undefined, 2026);
    startNewGame(state, 'haru');
    state.wave = 3;
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.player.invulnTimer = 8;

    const em = spawnEnemy(state, 'elite_mouse', { x: state.player.x + 80, y: state.player.y });
    expect(em.isElite).toBe(true);
    expect(state.bannerText).toContain('强化发条鼠');
    expect(state.audioEvents.some((e) => e.type === 'elite_spawn')).toBe(true);

    // 同一波第二只精英不会重复覆盖横幅
    state.bannerText = '保持';
    spawnEnemy(state, 'elite_yarn', { x: state.player.x + 150, y: state.player.y + 40 });
    expect(state.bannerText).toBe('保持');

    // 将精英鼠冷却归零，验证进入蓄力并拥有 2 段冲刺
    em.attackCooldown = 0;
    advance(state, 0.05);
    expect(em.behavior).toBe('windup');
    expect(em.eliteDashCount).toBe(2);
    expect(state.audioEvents.some((e) => e.type === 'mouse_charge')).toBe(true);

    // 推进至第一段冲刺，应递减为剩余 1 段
    advance(state, 0.5);
    expect(em.behavior).toBe('dash');
    expect(em.eliteDashCount).toBe(1);

    // 推进至第一段结束转身蓄力第二段
    advance(state, 0.34);
    expect(em.behavior).toBe('windup');
    expect(em.eliteDashCount).toBe(1);

    // 使用 Haru 大招重击打断其第二段蓄力，应进入 recover 且清空剩余冲刺段数
    em.x = state.player.x + 32;
    em.y = state.player.y;
    em.behavior = 'windup';
    em.behaviorTimer = 0.45;
    em.eliteDashCount = 1;
    state.player.roster.haru.energy = state.player.roster.haru.maxEnergy;
    tickGame(state, { ...createEmptyInput(), ultPressed: true }, 1 / 60);
    advance(state, 0.35);
    expect(em.behavior).toBe('recover');
    expect(em.eliteDashCount).toBe(0);
  });

  it('强化发条鼠冲刺撞击可破坏纸箱会损伤纸箱并反弹进入恢复态', () => {
    const state = createGameState(undefined, 2027);
    startNewGame(state, 'haru');
    state.wave = 3;
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.player.invulnTimer = 5;

    const box = state.obstacles.find((o) => o.kind === 'box')!;
    const startBoxHp = box.hp;
    const em = spawnEnemy(state, 'elite_mouse', { x: box.x - 28, y: box.y });
    em.behavior = 'dash';
    em.behaviorTimer = 0.3;
    em.eliteDashCount = 1;
    em.vx = 215;
    em.vy = 0;

    advance(state, 0.15);
    expect(box.hp).toBeLessThan(startBoxHp);
    expect(em.behavior).toBe('recover');
    expect(em.eliteDashCount).toBe(0);
  });

  it('静电毛线球会释放四向电球，玩家闪避无敌帧可安全穿越而未无敌时会扣血', () => {
    const state = createGameState(undefined, 3030);
    startNewGame(state, 'chuyi');
    state.wave = 4;
    state.waveState = 'fighting';
    state.pendingSpawns = [];

    const ey = spawnEnemy(state, 'elite_yarn', { x: state.player.x + 76, y: state.player.y });
    expect(ey.isElite).toBe(true);
    ey.attackCooldown = 0;

    // 触发蓄力 -> 释放脉冲与四向慢速电球
    advance(state, 0.72);
    expect(state.audioEvents.some((e) => e.type === 'elite_zap')).toBe(true);
    expect(state.enemyOrbs.length).toBe(4);
    expect(ey.behavior).toBe('recover');

    // 验证无敌帧期间穿越电球不扣血
    const startHp = state.player.roster.chuyi.hp;
    state.player.invulnTimer = 0.5;
    state.enemyOrbs[0].x = state.player.x;
    state.enemyOrbs[0].y = state.player.y - 2;
    advance(state, 0.05);
    expect(state.player.roster.chuyi.hp).toBe(startHp);

    // 验证取消无敌后电球命中会扣血并消散
    state.player.invulnTimer = 0;
    state.player.shieldCharges = 0;
    const orb = state.enemyOrbs[0];
    orb.x = state.player.x;
    orb.y = state.player.y - 2;
    orb.vx = 0;
    orb.vy = 0;
    const beforeCount = state.enemyOrbs.length;
    advance(state, 0.05);
    expect(state.player.roster.chuyi.hp).toBeLessThan(startHp);
    expect(state.enemyOrbs.length).toBeLessThan(beforeCount);
  });

  it('击破精英怪 100% 掉落补给、叠加双倍小鱼干额外掉落且奖励协同值', () => {
    const state = createGameState(undefined, 4040);
    startNewGame(state, 'haru');
    state.wave = 3;
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.upgrades.double_fish = 1;

    // 放在磁吸半径（46px）外但仍在 Haru 震地波（76px）内，避免掉落物被瞬间拾取
    const em = spawnEnemy(state, 'elite_mouse', { x: state.player.x + 62, y: state.player.y });
    em.hp = 1;
    const startSyn = state.player.synergy;
    const startScore = state.score;

    state.player.roster.haru.energy = state.player.roster.haru.maxEnergy;
    tickGame(state, { ...createEmptyInput(), ultPressed: true }, 1 / 60);
    advance(state, 0.36);

    expect(state.enemies.length).toBe(0);
    // 保底 1 份高价值补给 + 双倍小鱼干额外 1 条小鱼干
    expect(state.pickups.length).toBeGreaterThanOrEqual(2);
    expect(state.player.synergy).toBeGreaterThanOrEqual(startSyn + 10);
    expect(state.score).toBeGreaterThan(startScore);
  });
});

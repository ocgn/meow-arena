import { describe, expect, it } from 'vitest';
import { buildWaveQueue } from '../src/game/arena';
import { pointToSegmentDist } from '../src/game/collision';
import {
  BOSS_LASER_LENGTH,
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

describe('boss 巨型暴走扫地机 MK-V 多阶段战斗', () => {
  it('pointToSegmentDist 正确计算点到激光线段的距离', () => {
    expect(pointToSegmentDist(5, 3, 0, 0, 10, 0)).toBeCloseTo(3, 5);
    expect(pointToSegmentDist(14, 0, 0, 0, 10, 0)).toBeCloseTo(4, 5);
    expect(pointToSegmentDist(-3, 4, 0, 0, 10, 0)).toBeCloseTo(5, 5);
    expect(pointToSegmentDist(2, 2, 2, 2, 2, 2)).toBeCloseTo(0, 5);
  });

  it('波次曲线在每 5 波按六位 Boss 轮换派驻（W5 MK-V、W10 G-IX、W15 K-9、W20 O-IV、W25 E-X、W30 T-VI）且不影响前 4 波', () => {
    for (const w of [1, 2, 3, 4]) {
      expect(buildWaveQueue(w)).not.toContain('boss_robovac');
    }
    const w5 = buildWaveQueue(5);
    const w10 = buildWaveQueue(10);
    const w15 = buildWaveQueue(15);
    const w20 = buildWaveQueue(20);
    const w25 = buildWaveQueue(25);
    const w30 = buildWaveQueue(30);
    const w35 = buildWaveQueue(35);
    expect(w5).toContain('boss_robovac');
    expect(w10).toContain('boss_vacuum_golem');
    expect(w15).toContain('boss_mecha_hound');
    expect(w20).toContain('boss_nighthawk_drone');
    expect(w25).toContain('boss_espresso_titan');
    expect(w30).toContain('boss_onsen_tanuki');
    expect(w35).toContain('boss_robovac');
    expect(w10.filter((k) => k === 'elite_mouse').length).toBeLessThanOrEqual(2);
    expect(w10.filter((k) => k === 'elite_yarn').length).toBeLessThanOrEqual(2);
  });

  it('Boss 半血自动进入二阶段过载暴走态并释放六向尘球，且轻击不打断蓄力', () => {
    const state = createGameState(undefined, 5050);
    startNewGame(state, 'haru');
    state.wave = 5;
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.player.invulnTimer = 8;

    const boss = spawnEnemy(state, 'boss_robovac', { x: state.player.x + 52, y: state.player.y });
    expect(boss.isBoss).toBe(true);
    expect(boss.bossPhase).toBe(1);
    expect(state.bannerText).toContain('MK-V');
    expect(state.audioEvents.some((e) => e.type === 'boss_spawn')).toBe(true);

    // 轻击命中 Boss slam 蓄力不应打断其动作
    boss.behavior = 'windup';
    boss.bossPattern = 'slam';
    boss.behaviorTimer = 0.8;
    const baseSpeed = boss.speed;

    // 使用一次轻击将其血量打至恰好略低于 50% 前先验证轻击不打断
    tickGame(state, { ...createEmptyInput(), attackPressed: true, aimX: boss.x, aimY: boss.y, hasAim: true }, 1 / 60);
    advance(state, 0.25);
    expect(boss.bossPattern).toBe('slam');

    // 将血量压至 50% 附近再挨一击触发二阶段暴走
    boss.hp = Math.round(boss.maxHp * 0.52);
    state.player.attackTimer = 0;
    state.player.comboWindowTimer = 0;
    state.player.x = boss.x - 42;
    state.player.y = boss.y;
    tickGame(state, { ...createEmptyInput(), attackPressed: true, aimX: boss.x, aimY: boss.y, hasAim: true }, 1 / 60);
    advance(state, 0.25);

    expect(boss.bossPhase).toBe(2);
    expect(boss.bossSubtitle).toBe('过载暴走态!');
    expect(boss.speed).toBeGreaterThan(baseSpeed);
    expect(state.audioEvents.some((e) => e.type === 'boss_phase2')).toBe(true);
    expect(state.enemyOrbs.length).toBe(6);
    expect(state.enemyOrbs.every((o) => o.kind === 'plasma_orb')).toBe(true);
  });

  it('Boss 冲刺撞碎纸箱并反弹尘球，红圈重砸与旋转激光可伤害未闪避玩家或触发完美闪避', () => {
    const state = createGameState(undefined, 6060);
    startNewGame(state, 'chuyi');
    state.wave = 5;
    state.waveState = 'fighting';
    state.pendingSpawns = [];

    // 1) charge 撞击纸箱
    const box = state.obstacles.find((o) => o.kind === 'box')!;
    const boss = spawnEnemy(state, 'boss_robovac', { x: box.x - 42, y: box.y });
    boss.behavior = 'dash';
    boss.bossPattern = 'charge';
    boss.behaviorTimer = 0.6;
    boss.vx = 212;
    boss.vy = 0;
    state.player.invulnTimer = 3;
    advance(state, 0.22);
    expect(box.hp).toBeLessThan(0);
    expect(boss.behavior).toBe('recover');
    expect(state.enemyOrbs.length).toBeGreaterThanOrEqual(4);

    // 2) slam 红圈重砸伤害玩家
    state.enemyOrbs = [];
    state.player.invulnTimer = 0;
    state.player.shieldCharges = 0;
    state.player.x = 240;
    state.player.y = 160;
    boss.behavior = 'windup';
    boss.bossPattern = 'slam';
    boss.bossSlamTargetX = 240;
    boss.bossSlamTargetY = 160;
    boss.bossSlamRadius = 52;
    boss.behaviorTimer = 0.1;
    const hpBeforeSlam = state.player.roster.chuyi.hp;
    advance(state, 0.2);
    expect(state.audioEvents.some((e) => e.type === 'boss_slam')).toBe(true);
    expect(state.player.roster.chuyi.hp).toBeLessThan(hpBeforeSlam);

    // 3) spin_laser 激光穿越触发完美闪避子弹时间
    state.player.invulnTimer = 0;
    state.player.dodgeTimer = 0;
    state.player.dodgeCooldown = 0;
    state.player.perfectDodgeUsed = false;
    state.bulletTimeTimer = 0;
    boss.x = 200;
    boss.y = 160;
    boss.behavior = 'dash';
    boss.bossPattern = 'spin_laser';
    boss.behaviorTimer = 1.6;
    boss.bossLaserAngle = 0;
    state.player.x = 200 + Math.round(BOSS_LASER_LENGTH * 0.55);
    state.player.y = 160;
    const dodgesBefore = state.perfectDodges;
    tickGame(state, { ...createEmptyInput(), dodgePressed: true, moveX: 0, moveY: 1 }, 1 / 60);
    expect(state.perfectDodges).toBe(dodgesBefore + 1);
    expect(state.bulletTimeTimer).toBeGreaterThan(0);
  });

  it('击破 Boss 清空残余弹幕、奖励协同值并保底掉落罐头/猫薄荷/小鱼干', () => {
    const state = createGameState(undefined, 7070);
    startNewGame(state, 'haru');
    state.wave = 5;
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.upgrades.double_fish = 1;

    const boss = spawnEnemy(state, 'boss_robovac', { x: state.player.x + 56, y: state.player.y });
    boss.hp = 1;
    boss.bossPhase = 2;
    state.enemyOrbs.push({
      id: state.nextEntityId++,
      kind: 'plasma_orb',
      x: 100,
      y: 120,
      vx: 0,
      vy: 0,
      radius: 5,
      damage: 10,
      life: 2,
      maxLife: 2,
    });
    const startSyn = state.player.synergy;

    state.player.roster.haru.energy = state.player.roster.haru.maxEnergy;
    tickGame(state, { ...createEmptyInput(), ultPressed: true }, 1 / 60);
    advance(state, 0.36);

    expect(state.enemies.length).toBe(0);
    expect(state.enemyOrbs.length).toBe(0);
    expect(state.audioEvents.some((e) => e.type === 'boss_ko')).toBe(true);
    expect(state.player.synergy).toBeGreaterThanOrEqual(startSyn + 35);
    expect(state.pickups.some((p) => p.kind === 'can')).toBe(true);
    expect(state.pickups.some((p) => p.kind === 'catnip')).toBe(true);
    expect(state.pickups.filter((p) => p.kind === 'fish').length).toBeGreaterThanOrEqual(3);
  });
});

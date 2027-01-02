import { describe, expect, it } from 'vitest';
import { buildWaveQueue } from '../src/game/arena';
import {
  createEmptyInput,
  createGameState,
  HOUND_LEAP_RADIUS,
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

describe('第三位 Boss 机械狗王 K-9 多阶段战斗与铁骨护心牌解锁', () => {
  it('每 5 波按六位 Boss 轮换派驻，第 15/45 波登场机械狗王 K-9', () => {
    expect(buildWaveQueue(5)).toContain('boss_robovac');
    expect(buildWaveQueue(10)).toContain('boss_vacuum_golem');
    expect(buildWaveQueue(15)).toContain('boss_mecha_hound');
    expect(buildWaveQueue(20)).toContain('boss_nighthawk_drone');
    expect(buildWaveQueue(25)).toContain('boss_espresso_titan');
    expect(buildWaveQueue(30)).toContain('boss_onsen_tanuki');
    expect(buildWaveQueue(35)).toContain('boss_robovac');
    expect(buildWaveQueue(40)).toContain('boss_vacuum_golem');
    expect(buildWaveQueue(45)).toContain('boss_mecha_hound');
  });

  it('K-9 扑咬锁链支持撞碎纸箱反弹、闪避穿越触发完美闪避子弹时间，且仅重击可打断蓄力', () => {
    const state = createGameState(undefined, 15001);
    startNewGame(state, 'haru');
    state.wave = 15;
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.player.invulnTimer = 5;

    const boss = spawnEnemy(state, 'boss_mecha_hound', { x: 240, y: 160 });
    expect(boss.isBoss).toBe(true);
    expect(boss.bossName).toBe('机械狗王 K-9');
    expect(boss.bossSubtitle).toBe('铁链巡猎模式');
    expect(state.bannerText).toContain('机械狗王 K-9');

    // 1) 轻击无法打断扑咬锁链蓄力
    boss.behavior = 'windup';
    boss.bossPattern = 'chain_lunge';
    boss.bossChainCount = 1;
    boss.behaviorTimer = 0.72;
    state.player.x = boss.x - 42;
    state.player.y = boss.y;
    tickGame(state, { ...createEmptyInput(), attackPressed: true, aimX: boss.x, aimY: boss.y, hasAim: true }, 1 / 60);
    advance(state, 0.25);
    expect(boss.bossPattern).toBe('chain_lunge');

    // 蓄力一阶重击可打断扑咬锁链蓄力并清零连扑计数
    boss.behavior = 'windup';
    boss.bossPattern = 'chain_lunge';
    boss.bossChainCount = 2;
    boss.behaviorTimer = 0.72;
    state.player.attackTimer = 0;
    state.player.comboWindowTimer = 0;
    advance(state, 0.48, () => ({ ...createEmptyInput(), chargeHeld: true, aimX: boss.x, aimY: boss.y, hasAim: true }));
    advance(state, 0.25, () => ({ ...createEmptyInput(), chargeHeld: false, aimX: boss.x, aimY: boss.y, hasAim: true }));
    expect(boss.bossPattern).toBe('none');
    expect(boss.bossChainCount).toBe(0);
    expect(boss.behavior).toBe('recover');

    // 2) 精钢锁链穿越可触发完美闪避子弹时间（清理上一拍重击残留硬直）
    boss.stunTimer = 0;
    state.player.invulnTimer = 0;
    state.player.dodgeTimer = 0;
    state.player.dodgeCooldown = 0;
    state.player.perfectDodgeUsed = false;
    state.bulletTimeTimer = 0;
    boss.x = 300;
    boss.y = 160;
    boss.bossChainEndX = 180;
    boss.bossChainEndY = 160;
    boss.behavior = 'dash';
    boss.bossPattern = 'chain_lunge';
    boss.behaviorTimer = 0.5;
    boss.vx = 0;
    boss.vy = 0;
    state.player.x = 240;
    state.player.y = 160;
    const dodgesBefore = state.perfectDodges;
    tickGame(state, { ...createEmptyInput(), dodgePressed: true, moveX: 0, moveY: 1 }, 1 / 60);
    expect(state.perfectDodges).toBe(dodgesBefore + 1);
    expect(state.bulletTimeTimer).toBeGreaterThan(0);

    // 3) 锁链扑咬撞碎纸箱并反弹 4 向 plasma_orb
    state.bulletTimeTimer = 0;
    state.enemyOrbs = [];
    const box = state.obstacles.find((o) => o.kind === 'box')!;
    boss.x = box.x - 42;
    boss.y = box.y;
    boss.behavior = 'dash';
    boss.bossPattern = 'chain_lunge';
    boss.behaviorTimer = 0.55;
    boss.vx = 238;
    boss.vy = 0;
    state.player.invulnTimer = 3;
    advance(state, 0.22);
    expect(box.hp).toBeLessThan(0);
    expect(boss.behavior).toBe('recover');
    expect(state.enemyOrbs.length).toBeGreaterThanOrEqual(4);
    expect(state.enemyOrbs.every((o) => o.kind === 'plasma_orb')).toBe(true);
  });

  it('K-9 声波咆哮发射 sonic_cone 与扇形弹幕，飞跃重扑伤害玩家并震裂纸箱', () => {
    const state = createGameState(undefined, 15002);
    startNewGame(state, 'chuyi');
    state.wave = 15;
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.player.invulnTimer = 5;

    const boss = spawnEnemy(state, 'boss_mecha_hound', { x: 240, y: 160 });
    state.player.x = 340;
    state.player.y = 160;

    // 声波咆哮
    boss.behavior = 'windup';
    boss.bossPattern = 'bark_wave';
    boss.behaviorTimer = 0.05;
    advance(state, 0.2);
    expect(state.audioEvents.some((e) => e.type === 'boss_bark')).toBe(true);
    expect(state.particles.some((pt) => pt.kind === 'sonic_cone')).toBe(true);
    expect(state.enemyOrbs.length).toBeGreaterThanOrEqual(5);

    // 飞跃重扑
    const box = state.obstacles.find((o) => o.kind === 'box')!;
    state.player.invulnTimer = 0;
    state.player.shieldCharges = 0;
    state.player.x = box.x;
    state.player.y = box.y + 8;
    boss.behavior = 'windup';
    boss.bossPattern = 'hound_leap';
    boss.bossSlamTargetX = box.x;
    boss.bossSlamTargetY = box.y;
    boss.bossSlamRadius = HOUND_LEAP_RADIUS;
    boss.behaviorTimer = 0.06;
    const hpBeforeLeap = state.player.roster.chuyi.hp;
    advance(state, 0.16);
    expect(state.player.roster.chuyi.hp).toBeLessThan(hpBeforeLeap);
    expect(box.hp).toBeLessThan(box.maxHp);
  });

  it('K-9 半血进入狂吠猎杀态释放 8 向 fire 弹幕，首次击破解锁铁骨护心牌（双猫最大生命 +16）', () => {
    const state = createGameState(undefined, 15003);
    startNewGame(state, 'haru');
    state.wave = 15;
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.player.invulnTimer = 8;

    const boss = spawnEnemy(state, 'boss_mecha_hound', { x: state.player.x + 48, y: state.player.y });
    boss.hp = Math.round(boss.maxHp * 0.51);
    tickGame(state, { ...createEmptyInput(), attackPressed: true, aimX: boss.x, aimY: boss.y, hasAim: true }, 1 / 60);
    advance(state, 0.25);

    expect(boss.bossPhase).toBe(2);
    expect(boss.bossSubtitle).toBe('狂吠猎杀态!');
    expect(state.bannerText).toContain('狂吠猎杀');
    expect(state.enemyOrbs.length).toBe(8);

    // 二阶段链扑蓄力应赋予双连扑计数（bossChainCount === 2）
    boss.behavior = 'chase';
    boss.bossCycleStep = 0;
    boss.attackCooldown = 0;
    advance(state, 0.05);
    expect(boss.bossPattern).toBe('chain_lunge');
    expect(boss.bossChainCount).toBe(2);

    // 击破 K-9 解锁图鉴并验证下一局双猫开局最大生命值 +16
    boss.hp = 1;
    state.player.roster.haru.energy = state.player.roster.haru.maxEnergy;
    tickGame(state, { ...createEmptyInput(), ultPressed: true }, 1 / 60);
    advance(state, 0.36);

    expect(state.bossCodex.boss_mecha_hound.defeated).toBe(true);
    expect(state.meta.enemyCodex.boss_mecha_hound.defeated).toBe(true);
    expect(state.newBossUnlocks).toContain('boss_mecha_hound');
    expect(state.bannerText).toContain('K-9');

    startNewGame(state, 'haru');
    expect(state.player.roster.haru.maxHp).toBe(146);
    expect(state.player.roster.haru.hp).toBe(146);
    expect(state.player.roster.chuyi.maxHp).toBe(112);
    expect(state.player.roster.chuyi.hp).toBe(112);
  });
});

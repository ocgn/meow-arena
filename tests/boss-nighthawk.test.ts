import { describe, expect, it } from 'vitest';
import { buildWaveQueue, computeEnemyWaveStats } from '../src/game/arena';
import { computeCodexBonuses, countDefeatedBosses } from '../src/game/codex';
import {
  createEmptyInput,
  createGameState,
  NIGHTHAWK_METEOR_RADIUS,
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

describe('第四位 Boss 星辉夜鹰无人机 O-IV 多阶段战斗与星辉翎羽徽章解锁', () => {
  it('每 5 波按六位 Boss 轮换派驻，第 20/50 波登场星辉夜鹰无人机 O-IV', () => {
    expect(buildWaveQueue(5)).toContain('boss_robovac');
    expect(buildWaveQueue(10)).toContain('boss_vacuum_golem');
    expect(buildWaveQueue(15)).toContain('boss_mecha_hound');
    expect(buildWaveQueue(20)).toContain('boss_nighthawk_drone');
    expect(buildWaveQueue(25)).toContain('boss_espresso_titan');
    expect(buildWaveQueue(30)).toContain('boss_onsen_tanuki');
    expect(buildWaveQueue(35)).toContain('boss_robovac');
    expect(buildWaveQueue(50)).toContain('boss_nighthawk_drone');
    expect(computeEnemyWaveStats('boss_nighthawk_drone', 20).maxHp).toBe(1446);
  });

  it('O-IV 星羽扇射轻击不打断、重击可打断；星陨俯冲撞碎纸箱反弹四向星弹', () => {
    const state = createGameState(undefined, 20001);
    startNewGame(state, 'haru');
    state.wave = 20;
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.player.invulnTimer = 5;

    const boss = spawnEnemy(state, 'boss_nighthawk_drone', { x: 240, y: 160 });
    expect(boss.isBoss).toBe(true);
    expect(boss.bossName).toBe('星辉夜鹰无人机 O-IV');
    expect(boss.bossSubtitle).toBe('星轨巡弋模式');
    expect(state.bannerText).toContain('O-IV');

    // 1) 轻击无法打断星羽扇射蓄力
    boss.behavior = 'windup';
    boss.bossPattern = 'feather_fan';
    boss.behaviorTimer = 0.72;
    state.player.x = boss.x - 42;
    state.player.y = boss.y;
    tickGame(state, { ...createEmptyInput(), attackPressed: true, aimX: boss.x, aimY: boss.y, hasAim: true }, 1 / 60);
    advance(state, 0.25);
    expect(boss.bossPattern).toBe('feather_fan');

    // 蓄力一阶重击可打断星羽扇射蓄力
    boss.behavior = 'windup';
    boss.bossPattern = 'feather_fan';
    boss.behaviorTimer = 0.72;
    state.player.attackTimer = 0;
    state.player.comboWindowTimer = 0;
    advance(state, 0.48, () => ({ ...createEmptyInput(), chargeHeld: true, aimX: boss.x, aimY: boss.y, hasAim: true }));
    advance(state, 0.25, () => ({ ...createEmptyInput(), chargeHeld: false, aimX: boss.x, aimY: boss.y, hasAim: true }));
    expect(boss.bossPattern).toBe('none');
    expect(boss.behavior).toBe('recover');

    // 2) 星陨俯冲撞碎纸箱并反弹 4 向 plasma_orb
    boss.stunTimer = 0;
    state.enemyOrbs = [];
    const box = state.obstacles.find((o) => o.kind === 'box')!;
    boss.x = box.x - 42;
    boss.y = box.y;
    boss.behavior = 'dash';
    boss.bossPattern = 'star_dive';
    boss.behaviorTimer = 0.55;
    boss.vx = 246;
    boss.vy = 0;
    state.player.invulnTimer = 3;
    advance(state, 0.22);
    expect(box.hp).toBeLessThan(0);
    expect(boss.behavior).toBe('recover');
    expect(state.enemyOrbs.length).toBeGreaterThanOrEqual(4);
    expect(state.enemyOrbs.every((o) => o.kind === 'plasma_orb')).toBe(true);
  });

  it('O-IV 星羽扇射发射 static_orb，穹顶流星阵引发 boss_meteor、lightning_bolt 与障碍破损', () => {
    const state = createGameState(undefined, 20002);
    startNewGame(state, 'chuyi');
    state.wave = 20;
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.player.invulnTimer = 5;

    const boss = spawnEnemy(state, 'boss_nighthawk_drone', { x: 240, y: 160 });
    state.player.x = 340;
    state.player.y = 160;

    // 星羽扇射发射青金 static_orb 扇弹
    boss.behavior = 'windup';
    boss.bossPattern = 'feather_fan';
    boss.behaviorTimer = 0.05;
    advance(state, 0.2);
    expect(state.audioEvents.some((e) => e.type === 'boss_wing')).toBe(true);
    expect(state.enemyOrbs.length).toBeGreaterThanOrEqual(5);
    expect(state.enemyOrbs.every((o) => o.kind === 'static_orb')).toBe(true);

    // 穹顶流星阵轰炸目标玩家与纸箱
    const box = state.obstacles.find((o) => o.kind === 'box')!;
    state.player.invulnTimer = 0;
    state.player.shieldCharges = 0;
    state.player.x = box.x;
    state.player.y = box.y + 6;
    boss.behavior = 'windup';
    boss.bossPattern = 'meteor_sweep';
    boss.bossStrikeTargets = [
      { x: box.x, y: box.y, radius: NIGHTHAWK_METEOR_RADIUS },
      { x: 160, y: 150, radius: NIGHTHAWK_METEOR_RADIUS },
    ];
    boss.behaviorTimer = 0.06;
    const hpBeforeMeteor = state.player.roster.chuyi.hp;
    advance(state, 0.16);
    expect(state.audioEvents.some((e) => e.type === 'boss_meteor')).toBe(true);
    expect(state.particles.some((pt) => pt.kind === 'lightning_bolt')).toBe(true);
    expect(state.player.roster.chuyi.hp).toBeLessThan(hpBeforeMeteor);
    expect(box.hp).toBeLessThan(box.maxHp);
  });

  it('O-IV 半血进入星陨俯冲态释放 8 向星辉环弹，首破解锁星辉翎羽徽章（移速 +8%）', () => {
    const state = createGameState(undefined, 20003);
    startNewGame(state, 'haru');
    state.wave = 20;
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.player.invulnTimer = 8;

    const boss = spawnEnemy(state, 'boss_nighthawk_drone', { x: state.player.x + 48, y: state.player.y });
    boss.hp = Math.round(boss.maxHp * 0.51);
    tickGame(state, { ...createEmptyInput(), attackPressed: true, aimX: boss.x, aimY: boss.y, hasAim: true }, 1 / 60);
    advance(state, 0.25);

    expect(boss.bossPhase).toBe(2);
    expect(boss.bossSubtitle).toBe('星陨俯冲态!');
    expect(state.bannerText).toContain('星陨俯冲');
    expect(state.enemyOrbs.length).toBe(8);
    expect(state.enemyOrbs.every((o) => o.kind === 'static_orb')).toBe(true);

    // 二阶段星陨俯冲赋予双连俯冲计数（bossChainCount === 2）
    boss.behavior = 'chase';
    boss.bossCycleStep = 1;
    boss.attackCooldown = 0;
    advance(state, 0.05);
    expect(boss.bossPattern).toBe('star_dive');
    expect(boss.bossChainCount).toBe(2);

    // 击破 O-IV 解锁图鉴并验证开局移速奖励 +8%
    boss.hp = 1;
    state.player.roster.haru.energy = state.player.roster.haru.maxEnergy;
    tickGame(state, { ...createEmptyInput(), ultPressed: true }, 1 / 60);
    advance(state, 0.36);

    expect(state.bossCodex.boss_nighthawk_drone.defeated).toBe(true);
    expect(state.meta.enemyCodex.boss_nighthawk_drone.defeated).toBe(true);
    expect(state.newBossUnlocks).toContain('boss_nighthawk_drone');
    expect(countDefeatedBosses(state.bossCodex)).toBe(1);
    expect(computeCodexBonuses(state.bossCodex).startMoveSpeedBonus).toBeCloseTo(0.08, 5);
    expect(state.bannerText).toContain('O-IV');
  });
});

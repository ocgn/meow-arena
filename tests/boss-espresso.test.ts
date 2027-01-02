import { describe, expect, it } from 'vitest';
import { buildWaveQueue, computeEnemyWaveStats } from '../src/game/arena';
import {
  BOSS_CODEX_ORDER,
  computeCodexBonuses,
  countDefeatedBosses,
  createEmptyBossCodex,
  DUAL_BOSS_REWARD_NAME,
  recordBossDefeat,
} from '../src/game/codex';
import { getBossShortCode } from '../src/game/daily';
import { ENEMY_CODEX_ORDER } from '../src/game/meta';
import {
  createEmptyInput,
  createGameState,
  ESPRESSO_BEAM_LENGTH,
  ESPRESSO_GEYSER_RADIUS,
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

describe('第五位 Boss 蒸汽浓缩咖啡泰坦 E-X、全 10 种图鉴与五冠至尊奖励体系', () => {
  it('六位 Boss 与六套场景一一对应轮换，W25/W55 登场蒸汽浓缩咖啡泰坦 E-X', () => {
    expect(BOSS_CODEX_ORDER).toHaveLength(6);
    expect(ENEMY_CODEX_ORDER).toHaveLength(11);
    expect(DUAL_BOSS_REWARD_NAME).toBe('六冠至尊徽章');
    expect(getBossShortCode('boss_espresso_titan')).toBe('E-X');
    expect(buildWaveQueue(25)).toContain('boss_espresso_titan');
    expect(buildWaveQueue(55)).toContain('boss_espresso_titan');
    expect(computeEnemyWaveStats('boss_espresso_titan', 25).maxHp).toBe(1849);
  });

  it('E-X 高压蒸汽柱轻击不打断、蓄力重击可打断，并喷出蒸汽颗粒与 plasma_orb', () => {
    const state = createGameState(undefined, 25001);
    startNewGame(state, 'haru');
    state.wave = 25;
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.player.invulnTimer = 5;

    const boss = spawnEnemy(state, 'boss_espresso_titan', { x: 240, y: 160 });
    expect(boss.isBoss).toBe(true);
    expect(boss.bossName).toBe('蒸汽浓缩咖啡泰坦 E-X');
    expect(boss.bossSubtitle).toBe('浓缩压煮模式');
    expect(state.bannerText).toContain('E-X');

    // 1) 轻击无法打断蓄压
    boss.behavior = 'windup';
    boss.bossPattern = 'steam_surge';
    boss.behaviorTimer = 0.72;
    state.player.x = boss.x - 42;
    state.player.y = boss.y;
    tickGame(state, { ...createEmptyInput(), attackPressed: true, aimX: boss.x, aimY: boss.y, hasAim: true }, 1 / 60);
    advance(state, 0.25);
    expect(boss.bossPattern).toBe('steam_surge');

    // 2) 一阶蓄力重击可打断蓄压
    boss.behavior = 'windup';
    boss.bossPattern = 'steam_surge';
    boss.behaviorTimer = 0.72;
    state.player.attackTimer = 0;
    state.player.comboWindowTimer = 0;
    advance(state, 0.48, () => ({ ...createEmptyInput(), chargeHeld: true, aimX: boss.x, aimY: boss.y, hasAim: true }));
    advance(state, 0.25, () => ({ ...createEmptyInput(), chargeHeld: false, aimX: boss.x, aimY: boss.y, hasAim: true }));
    expect(boss.bossPattern).toBe('none');
    expect(boss.behavior).toBe('recover');

    // 3) 放行高压蒸汽柱发射 plasma_orb 并产生 steam_puff 粒子与 boss_steam 音效
    boss.stunTimer = 0;
    state.enemyOrbs = [];
    state.player.x = 340;
    state.player.y = 160;
    boss.behavior = 'windup';
    boss.bossPattern = 'steam_surge';
    boss.behaviorTimer = 0.04;
    advance(state, 0.16);
    expect(state.audioEvents.some((e) => e.type === 'boss_steam')).toBe(true);
    expect(state.particles.some((pt) => pt.kind === 'steam_puff')).toBe(true);
    expect(state.enemyOrbs.length).toBeGreaterThanOrEqual(3);
    expect(state.enemyOrbs.every((o) => o.kind === 'plasma_orb')).toBe(true);
  });

  it('E-X 浓缩沸泉涌爆损箱伤人；意式旋压光束闪避穿越触发完美闪避子弹时间', () => {
    const state = createGameState(undefined, 25002);
    startNewGame(state, 'chuyi');
    state.wave = 25;
    state.waveState = 'fighting';
    state.pendingSpawns = [];

    const boss = spawnEnemy(state, 'boss_espresso_titan', { x: 240, y: 160 });
    const box = state.obstacles.find((o) => o.kind === 'box')!;
    state.player.invulnTimer = 0;
    state.player.shieldCharges = 0;
    state.player.x = box.x;
    state.player.y = box.y + 6;
    boss.behavior = 'windup';
    boss.bossPattern = 'crema_geyser';
    boss.bossStrikeTargets = [
      { x: box.x, y: box.y, radius: ESPRESSO_GEYSER_RADIUS },
      { x: 160, y: 150, radius: ESPRESSO_GEYSER_RADIUS },
    ];
    boss.behaviorTimer = 0.05;
    const hpBefore = state.player.roster.chuyi.hp;
    advance(state, 0.16);
    expect(state.audioEvents.some((e) => e.type === 'boss_geyser')).toBe(true);
    expect(state.player.roster.chuyi.hp).toBeLessThan(hpBefore);
    expect(box.hp).toBeLessThan(box.maxHp);

    // 意式双臂旋压穿越完美闪避
    state.player.invulnTimer = 0;
    state.player.dodgeTimer = 0;
    state.player.dodgeCooldown = 0;
    state.player.perfectDodgeUsed = false;
    state.bulletTimeTimer = 0;
    boss.x = 200;
    boss.y = 160;
    boss.behavior = 'dash';
    boss.bossPattern = 'espresso_whirl';
    boss.behaviorTimer = 1.6;
    boss.bossLaserAngle = 0;
    state.player.x = 200 + Math.round(ESPRESSO_BEAM_LENGTH * 0.55);
    state.player.y = 160;
    const dodgesBefore = state.perfectDodges;
    tickGame(state, { ...createEmptyInput(), dodgePressed: true, moveX: 0, moveY: 1 }, 1 / 60);
    expect(state.perfectDodges).toBe(dodgesBefore + 1);
    expect(state.bulletTimeTimer).toBeGreaterThan(0);
  });

  it('E-X 半血进入「高压萃沸态!」并解锁浓缩鎏金徽章 (+8% 基础攻击) 与五冠至尊徽章 (+5% 暴击)', () => {
    const codex = createEmptyBossCodex();
    const state = createGameState(undefined, 25003, codex);
    startNewGame(state, 'haru');
    state.wave = 25;
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.player.invulnTimer = 8;

    const boss = spawnEnemy(state, 'boss_espresso_titan', { x: state.player.x + 48, y: state.player.y });
    // W25 E-X 满血 1849；置为 50.5%（934）保证 Haru 一记 18 伤害轻爪稳稳跌破半血 924.5
    boss.hp = Math.round(boss.maxHp * 0.505);
    tickGame(state, { ...createEmptyInput(), attackPressed: true, aimX: boss.x, aimY: boss.y, hasAim: true }, 1 / 60);
    advance(state, 0.25);

    expect(boss.bossPhase).toBe(2);
    expect(boss.bossSubtitle).toBe('高压萃沸态!');
    expect(state.bannerText).toContain('高压萃沸');
    expect(state.enemyOrbs.length).toBe(8);

    // 击破 E-X 首破解锁图鉴与浓缩鎏金徽章
    boss.hp = 1;
    state.player.roster.haru.energy = state.player.roster.haru.maxEnergy;
    tickGame(state, { ...createEmptyInput(), ultPressed: true }, 1 / 60);
    advance(state, 0.36);

    expect(state.bossCodex.boss_espresso_titan.defeated).toBe(true);
    expect(state.meta.enemyCodex.boss_espresso_titan.defeated).toBe(true);
    expect(state.newBossUnlocks).toContain('boss_espresso_titan');
    expect(countDefeatedBosses(state.bossCodex)).toBe(1);
    expect(computeCodexBonuses(state.bossCodex).startAttackBonus).toBeCloseTo(0.08, 5);
    expect(computeCodexBonuses(state.bossCodex).startCritBonus).toBe(0);
    expect(state.bannerText).toContain('E-X');

    // 集齐其余 5 位 Boss 达成六冠至尊
    recordBossDefeat(state.bossCodex, 'boss_robovac', 5);
    recordBossDefeat(state.bossCodex, 'boss_vacuum_golem', 10);
    recordBossDefeat(state.bossCodex, 'boss_mecha_hound', 15);
    recordBossDefeat(state.bossCodex, 'boss_nighthawk_drone', 20);
    recordBossDefeat(state.bossCodex, 'boss_onsen_tanuki', 30);
    const full = computeCodexBonuses(state.bossCodex);
    expect(full.dualMastered).toBe(true);
    expect(full.startAttackBonus).toBeCloseTo(0.08, 5);
    expect(full.startDodgeCooldownBonus).toBeCloseTo(0.08, 5);
    expect(full.startCritBonus).toBeCloseTo(0.05, 5);
    expect(full.startEnergyBonus).toBe(15);
  });
});

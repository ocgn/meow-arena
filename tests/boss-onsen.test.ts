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
  ONSEN_YUZU_RADIUS,
  spawnEnemy,
  startNewGame,
  tickGame,
} from '../src/game/simulation';
import { CAT_CONFIGS } from '../src/game/characters';
import type { GameState, InputState } from '../src/game/types';

/** 按固定 60fps 推进指定秒数 */
function advance(state: GameState, seconds: number, inputBuilder?: (i: number) => InputState): void {
  const steps = Math.round(seconds * 60);
  for (let i = 0; i < steps; i++) {
    tickGame(state, inputBuilder ? inputBuilder(i) : createEmptyInput(), 1 / 60);
  }
}

describe('第六位 Boss 晴雪温泉机械狸猫 T-VI、全 11 种图鉴与六冠至尊奖励体系', () => {
  it('六位 Boss 与六套场景一一对应轮换，W30/W60 登场晴雪温泉机械狸猫 T-VI', () => {
    expect(BOSS_CODEX_ORDER).toHaveLength(6);
    expect(ENEMY_CODEX_ORDER).toHaveLength(11);
    expect(DUAL_BOSS_REWARD_NAME).toBe('六冠至尊徽章');
    expect(getBossShortCode('boss_onsen_tanuki')).toBe('T-VI');
    expect(buildWaveQueue(30)).toContain('boss_onsen_tanuki');
    expect(buildWaveQueue(60)).toContain('boss_onsen_tanuki');
    expect(computeEnemyWaveStats('boss_onsen_tanuki', 30).maxHp).toBe(2232);
  });

  it('T-VI 竹筒水炮轻击不打断、蓄力重击可打断，并喷出水雾颗粒与 static_orb', () => {
    const state = createGameState(undefined, 30001);
    startNewGame(state, 'haru');
    state.wave = 30;
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.player.invulnTimer = 5;

    const boss = spawnEnemy(state, 'boss_onsen_tanuki', { x: 240, y: 160 });
    expect(boss.isBoss).toBe(true);
    expect(boss.bossName).toBe('晴雪温泉机械狸猫 T-VI');
    expect(boss.bossSubtitle).toBe('踏雪泡汤模式');
    expect(state.bannerText).toContain('T-VI');

    // 1) 轻击无法打断水炮蓄能
    boss.behavior = 'windup';
    boss.bossPattern = 'bamboo_cannon';
    boss.behaviorTimer = 0.72;
    state.player.x = boss.x - 42;
    state.player.y = boss.y;
    tickGame(state, { ...createEmptyInput(), attackPressed: true, aimX: boss.x, aimY: boss.y, hasAim: true }, 1 / 60);
    advance(state, 0.25);
    expect(boss.bossPattern).toBe('bamboo_cannon');

    // 2) 一阶蓄力重击可打断水炮蓄能
    boss.behavior = 'windup';
    boss.bossPattern = 'bamboo_cannon';
    boss.behaviorTimer = 0.72;
    state.player.attackTimer = 0;
    state.player.comboWindowTimer = 0;
    advance(state, 0.48, () => ({ ...createEmptyInput(), chargeHeld: true, aimX: boss.x, aimY: boss.y, hasAim: true }));
    advance(state, 0.25, () => ({ ...createEmptyInput(), chargeHeld: false, aimX: boss.x, aimY: boss.y, hasAim: true }));
    expect(boss.bossPattern).toBe('none');
    expect(boss.behavior).toBe('recover');

    // 3) 放行竹筒水炮发射 static_orb 并产生 steam_puff 粒子与 boss_water 音效
    boss.stunTimer = 0;
    state.enemyOrbs = [];
    state.player.x = 340;
    state.player.y = 160;
    boss.behavior = 'windup';
    boss.bossPattern = 'bamboo_cannon';
    boss.behaviorTimer = 0.04;
    advance(state, 0.16);
    expect(state.audioEvents.some((e) => e.type === 'boss_water')).toBe(true);
    expect(state.particles.some((pt) => pt.kind === 'steam_puff')).toBe(true);
    expect(state.enemyOrbs.length).toBeGreaterThanOrEqual(3);
    expect(state.enemyOrbs.every((o) => o.kind === 'static_orb')).toBe(true);
  });

  it('T-VI 柚子爆弹损箱伤人；温泉雾隐冲阵位移显形释放水雾弹环', () => {
    const state = createGameState(undefined, 30002);
    startNewGame(state, 'chuyi');
    state.wave = 30;
    state.waveState = 'fighting';
    state.pendingSpawns = [];

    const boss = spawnEnemy(state, 'boss_onsen_tanuki', { x: 240, y: 160 });
    const box = state.obstacles.find((o) => o.kind === 'box')!;
    state.player.invulnTimer = 0;
    state.player.shieldCharges = 0;
    state.player.x = box.x;
    state.player.y = box.y + 6;
    boss.behavior = 'windup';
    boss.bossPattern = 'yuzu_bomb';
    boss.bossStrikeTargets = [
      { x: box.x, y: box.y, radius: ONSEN_YUZU_RADIUS },
      { x: 160, y: 150, radius: ONSEN_YUZU_RADIUS },
    ];
    boss.behaviorTimer = 0.05;
    const hpBefore = state.player.roster.chuyi.hp;
    advance(state, 0.16);
    expect(state.audioEvents.some((e) => e.type === 'boss_yuzu')).toBe(true);
    expect(state.player.roster.chuyi.hp).toBeLessThan(hpBefore);
    expect(box.hp).toBeLessThan(box.maxHp);

    // 二阶段雾隐冲阵滑行显形后迸发双环水雾弹
    state.enemyOrbs = [];
    state.player.invulnTimer = 5;
    state.player.x = 380;
    state.player.y = 160;
    boss.bossPhase = 2;
    boss.x = 180;
    boss.y = 160;
    boss.behavior = 'dash';
    boss.bossPattern = 'onsen_mist';
    boss.dashDirX = 1;
    boss.dashDirY = 0;
    boss.behaviorTimer = 0.12;
    advance(state, 0.28);
    expect(boss.x).toBeGreaterThan(190);
    expect(state.audioEvents.some((e) => e.type === 'boss_mist')).toBe(true);
    expect(state.enemyOrbs.length).toBeGreaterThanOrEqual(10);
    expect(boss.behavior).toBe('recover');
  });

  it('T-VI 半血进入「温泉雾隐态!」，解锁柚子暖汤徽章 (-8% 闪避冷却) 与六冠至尊徽章', () => {
    const codex = createEmptyBossCodex();
    const state = createGameState(undefined, 30003, codex);
    startNewGame(state, 'haru');
    state.wave = 30;
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.player.invulnTimer = 8;

    const boss = spawnEnemy(state, 'boss_onsen_tanuki', { x: state.player.x + 48, y: state.player.y });
    // W30 T-VI 满血 2232；置为 50.4%（1125）保证 Haru 轻爪跌破半血 1116
    boss.hp = Math.round(boss.maxHp * 0.504);
    tickGame(state, { ...createEmptyInput(), attackPressed: true, aimX: boss.x, aimY: boss.y, hasAim: true }, 1 / 60);
    advance(state, 0.25);

    expect(boss.bossPhase).toBe(2);
    expect(boss.bossSubtitle).toBe('温泉雾隐态!');
    expect(state.bannerText).toContain('温泉雾隐');
    expect(state.enemyOrbs.length).toBe(10);

    // 击破 T-VI 首破解锁图鉴与柚子暖汤徽章
    boss.hp = 1;
    state.player.roster.haru.energy = state.player.roster.haru.maxEnergy;
    tickGame(state, { ...createEmptyInput(), ultPressed: true }, 1 / 60);
    advance(state, 0.36);

    expect(state.bossCodex.boss_onsen_tanuki.defeated).toBe(true);
    expect(state.meta.enemyCodex.boss_onsen_tanuki.defeated).toBe(true);
    expect(state.newBossUnlocks).toContain('boss_onsen_tanuki');
    expect(countDefeatedBosses(state.bossCodex)).toBe(1);
    expect(computeCodexBonuses(state.bossCodex).startDodgeCooldownBonus).toBeCloseTo(0.08, 5);
    expect(state.bannerText).toContain('T-VI');

    // 验证开局实战闪避冷却确实减少 8%
    startNewGame(state, 'haru');
    tickGame(state, { ...createEmptyInput(), dodgePressed: true, moveX: 1, moveY: 0 }, 1 / 60);
    expect(state.player.dodgeCooldown).toBeCloseTo(CAT_CONFIGS.haru.dodgeCooldown * 0.92, 2);

    // 集齐其余 5 位 Boss 达成六冠至尊
    recordBossDefeat(state.bossCodex, 'boss_robovac', 5);
    recordBossDefeat(state.bossCodex, 'boss_vacuum_golem', 10);
    recordBossDefeat(state.bossCodex, 'boss_mecha_hound', 15);
    recordBossDefeat(state.bossCodex, 'boss_nighthawk_drone', 20);
    recordBossDefeat(state.bossCodex, 'boss_espresso_titan', 25);
    const full = computeCodexBonuses(state.bossCodex);
    expect(full.dualMastered).toBe(true);
    expect(full.startDodgeCooldownBonus).toBeCloseTo(0.08, 5);
    expect(full.startCritBonus).toBeCloseTo(0.05, 5);
    expect(full.startEnergyBonus).toBe(15);
  });
});

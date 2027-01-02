import { describe, expect, it } from 'vitest';
import { buildWaveQueue } from '../src/game/arena';
import {
  computeCodexBonuses,
  countDefeatedBosses,
  createEmptyBossCodex,
  normalizeBossCodex,
  recordBossDefeat,
} from '../src/game/codex';
import {
  createEmptyInput,
  createGameState,
  GOLEM_STRIKE_RADIUS,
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

describe('第二位 Boss 雷霆吸尘器魔像 G-IX 与 Boss 图鉴解锁奖励', () => {
  it('每 5 波按 MK-V → G-IX → K-9 → O-IV → E-X → T-VI 六位 Boss 轮换压轴', () => {
    expect(buildWaveQueue(5)).toContain('boss_robovac');
    expect(buildWaveQueue(5)).not.toContain('boss_vacuum_golem');

    expect(buildWaveQueue(10)).toContain('boss_vacuum_golem');
    expect(buildWaveQueue(10)).not.toContain('boss_robovac');

    expect(buildWaveQueue(15)).toContain('boss_mecha_hound');
    expect(buildWaveQueue(20)).toContain('boss_nighthawk_drone');
    expect(buildWaveQueue(25)).toContain('boss_espresso_titan');
    expect(buildWaveQueue(30)).toContain('boss_onsen_tanuki');
    expect(buildWaveQueue(35)).toContain('boss_robovac');
    expect(buildWaveQueue(40)).toContain('boss_vacuum_golem');
    expect(buildWaveQueue(45)).toContain('boss_mecha_hound');
  });

  it('G-IX 三段招式（旋风吸尘、落雷阵、电弧螺旋弹）与轻重击打断规则正常运转', () => {
    const state = createGameState(undefined, 8080);
    startNewGame(state, 'haru');
    state.wave = 10;
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.player.invulnTimer = 0;
    state.player.shieldCharges = 0;

    const boss = spawnEnemy(state, 'boss_vacuum_golem', { x: 240, y: 160 });
    expect(boss.isBoss).toBe(true);
    expect(boss.bossName).toBe('雷霆吸尘器魔像 G-IX');
    expect(boss.bossSubtitle).toBe('旋风吸尘模式');
    expect(state.bannerText).toContain('雷霆吸尘器魔像');

    // 1) 旋风吸尘会温和牵引未闪避玩家靠近 Boss 中心，并拉动毛线球
    state.player.x = 310;
    state.player.y = 160;
    state.decorBall.x = 300;
    state.decorBall.y = 160;
    boss.behavior = 'dash';
    boss.bossPattern = 'suction';
    boss.behaviorTimer = 0.8;
    const distBefore = state.player.x - boss.x;
    advance(state, 0.35);
    expect(state.player.x - boss.x).toBeLessThan(distBefore);
    expect(state.decorBall.x).toBeLessThan(300);

    // 2) 落雷阵齐劈：触发 boss_thunder、生成 lightning_bolt、伤害落点玩家并震裂纸箱
    const box = state.obstacles.find((o) => o.kind === 'box')!;
    state.player.invulnTimer = 0;
    state.player.x = 240;
    state.player.y = 160;
    boss.behavior = 'windup';
    boss.bossPattern = 'lightning_strikes';
    boss.behaviorTimer = 0.08;
    boss.bossStrikeTargets = [
      { x: 240, y: 160, radius: GOLEM_STRIKE_RADIUS },
      { x: box.x, y: box.y, radius: GOLEM_STRIKE_RADIUS },
    ];
    const hpBeforeStrike = state.player.roster.haru.hp;
    advance(state, 0.16);
    expect(state.audioEvents.some((e) => e.type === 'boss_thunder')).toBe(true);
    expect(state.particles.some((pt) => pt.kind === 'lightning_bolt')).toBe(true);
    expect(state.player.roster.haru.hp).toBeLessThan(hpBeforeStrike);
    expect(box.hp).toBeLessThan(box.maxHp);

    // 3) 轻击不能打断电弧弹蓄力，重击可以打断
    boss.behavior = 'windup';
    boss.bossPattern = 'arc_burst';
    boss.behaviorTimer = 0.7;
    state.player.invulnTimer = 5;
    state.player.x = boss.x - 42;
    state.player.y = boss.y;
    tickGame(state, { ...createEmptyInput(), attackPressed: true, aimX: boss.x, aimY: boss.y, hasAim: true }, 1 / 60);
    advance(state, 0.25);
    expect(boss.bossPattern).toBe('arc_burst');

    // 使用蓄力一阶重击打断电弧蓄力
    boss.behavior = 'windup';
    boss.bossPattern = 'arc_burst';
    boss.behaviorTimer = 0.7;
    state.player.attackTimer = 0;
    state.player.comboWindowTimer = 0;
    advance(state, 0.48, () => ({ ...createEmptyInput(), chargeHeld: true, aimX: boss.x, aimY: boss.y, hasAim: true }));
    // 松开蓄力释放破甲重踢
    advance(state, 0.25, () => ({ ...createEmptyInput(), chargeHeld: false, aimX: boss.x, aimY: boss.y, hasAim: true }));
    expect(boss.bossPattern).toBe('none');
    expect(boss.behavior).toBe('recover');
  });

  it('G-IX 半血进入雷暴超频态释放八向 static_orb，并在二阶段发射 5 处落雷', () => {
    const state = createGameState(undefined, 9090);
    startNewGame(state, 'chuyi');
    state.wave = 10;
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.player.invulnTimer = 8;

    const boss = spawnEnemy(state, 'boss_vacuum_golem', { x: 240, y: 160 });
    boss.hp = Math.round(boss.maxHp * 0.51);
    state.player.x = boss.x - 45;
    state.player.y = boss.y;
    tickGame(state, { ...createEmptyInput(), attackPressed: true, aimX: boss.x, aimY: boss.y, hasAim: true }, 1 / 60);
    advance(state, 0.25);

    expect(boss.bossPhase).toBe(2);
    expect(boss.bossSubtitle).toBe('雷暴超频态!');
    expect(state.bannerText).toContain('雷暴超频');
    expect(state.enemyOrbs.length).toBe(8);
    expect(state.enemyOrbs.every((o) => o.kind === 'static_orb')).toBe(true);

    // 验证二阶段落雷轮次生成 5 个目标圈
    boss.behavior = 'chase';
    boss.bossCycleStep = 1;
    boss.attackCooldown = 0;
    advance(state, 0.05);
    expect(boss.bossPattern).toBe('lightning_strikes');
    expect(boss.bossStrikeTargets.length).toBe(5);
  });

  it('Boss 图鉴首次击破解锁永久奖励并在开局立即生效，五 Boss 制霸叠加能量、暴击、攻击、移速与生命奖励', () => {
    const codex = createEmptyBossCodex();
    expect(countDefeatedBosses(codex)).toBe(0);
    expect(computeCodexBonuses(codex)).toEqual({
      startSynergyBonus: 0,
      startShieldBonus: 0,
      startMaxHpBonus: 0,
      startMoveSpeedBonus: 0,
      startAttackBonus: 0,
      startDodgeCooldownBonus: 0,
      startEnergyBonus: 0,
      startCritBonus: 0,
      dualMastered: false,
    });

    // 首次击破 G-IX：记录图鉴并写入 newBossUnlocks
    const state = createGameState(undefined, 9191, codex);
    startNewGame(state, 'haru');
    state.wave = 10;
    state.waveState = 'fighting';
    state.pendingSpawns = [];

    const golem = spawnEnemy(state, 'boss_vacuum_golem', { x: state.player.x + 56, y: state.player.y });
    golem.hp = 1;
    state.player.roster.haru.energy = state.player.roster.haru.maxEnergy;
    tickGame(state, { ...createEmptyInput(), ultPressed: true }, 1 / 60);
    advance(state, 0.36);

    expect(state.bossCodex.boss_vacuum_golem.defeated).toBe(true);
    expect(state.bossCodex.boss_vacuum_golem.kills).toBe(1);
    expect(state.bossCodex.boss_vacuum_golem.firstWave).toBe(10);
    expect(state.newBossUnlocks).toContain('boss_vacuum_golem');
    expect(state.bannerText).toContain('图鉴解锁');

    // 重新开局应立即享有 G-IX 绝缘蓬毛徽章（开局自带 1 层护盾）
    startNewGame(state, 'haru');
    expect(state.player.shieldCharges).toBe(1);
    expect(state.player.synergy).toBe(25);
    expect(state.newBossUnlocks.length).toBe(0);

    // 再记录 MK-V 解锁（2/3 尚未三冠制霸）
    expect(recordBossDefeat(state.bossCodex, 'boss_robovac', 5)).toBe(true);
    expect(recordBossDefeat(state.bossCodex, 'boss_robovac', 20)).toBe(false);
    expect(state.bossCodex.boss_robovac.kills).toBe(2);
    expect(state.bossCodex.boss_robovac.firstWave).toBe(5);
    expect(computeCodexBonuses(state.bossCodex).dualMastered).toBe(false);

    // 解锁第三位机械狗王 K-9（3/4 尚未四冠制霸）
    expect(recordBossDefeat(state.bossCodex, 'boss_mecha_hound', 15)).toBe(true);
    expect(computeCodexBonuses(state.bossCodex).dualMastered).toBe(false);

    // 解锁第四位星辉夜鹰无人机 O-IV（4/5 尚未五冠制霸）
    expect(recordBossDefeat(state.bossCodex, 'boss_nighthawk_drone', 20)).toBe(true);
    expect(computeCodexBonuses(state.bossCodex).dualMastered).toBe(false);

    // 解锁第五位蒸汽浓缩咖啡泰坦 E-X（5/6 尚未六冠制霸）
    expect(recordBossDefeat(state.bossCodex, 'boss_espresso_titan', 25)).toBe(true);
    expect(computeCodexBonuses(state.bossCodex).dualMastered).toBe(false);

    // 解锁第六位晴雪温泉机械狸猫 T-VI：六 Boss 制霸后协同 +15、护盾 +1、最大生命 +16、移速 +8%、攻击 +8%、闪避冷却 -8%、能量 +15、暴击 +5%
    expect(recordBossDefeat(state.bossCodex, 'boss_onsen_tanuki', 30)).toBe(true);
    const normalized = normalizeBossCodex(state.bossCodex);
    expect(countDefeatedBosses(normalized)).toBe(6);
    expect(computeCodexBonuses(normalized).startMoveSpeedBonus).toBeCloseTo(0.08, 5);
    expect(computeCodexBonuses(normalized).startAttackBonus).toBeCloseTo(0.08, 5);
    expect(computeCodexBonuses(normalized).startDodgeCooldownBonus).toBeCloseTo(0.08, 5);
    expect(computeCodexBonuses(normalized).startCritBonus).toBeCloseTo(0.05, 5);
    expect(computeCodexBonuses(normalized).dualMastered).toBe(true);
    startNewGame(state, 'chuyi');
    expect(state.player.shieldCharges).toBe(1);
    expect(state.player.synergy).toBe(40);
    expect(state.player.roster.haru.energy).toBe(50);
    expect(state.player.roster.chuyi.energy).toBe(50);
    expect(state.player.roster.haru.maxHp).toBe(130 + 16);
    expect(state.player.roster.chuyi.maxHp).toBe(96 + 16);
  });
});

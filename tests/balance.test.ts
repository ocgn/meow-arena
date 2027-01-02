import { describe, expect, it } from 'vitest';
import {
  buildWaveQueue,
  computeEnemyWaveStats,
  computeWavePacing,
  ENEMY_TEMPLATES,
} from '../src/game/arena';
import {
  CAT_CONFIGS,
  CHARGE_BASE_DAMAGE,
  CHARGE_MAX_TIME,
  ULT_BASE_DAMAGE,
} from '../src/game/characters';
import {
  createEmptyInput,
  createGameState,
  spawnEnemy,
  startNewGame,
  tickGame,
} from '../src/game/simulation';
import type { EnemyKind, GameState, InputState } from '../src/game/types';
import { computeUpgradeMods, createEmptyUpgrades, UPGRADE_LIST } from '../src/game/upgrades';

const ALL_ENEMY_KINDS: readonly EnemyKind[] = [
  'mouse',
  'yarn',
  'robovac',
  'elite_mouse',
  'elite_yarn',
  'boss_robovac',
  'boss_vacuum_golem',
  'boss_mecha_hound',
  'boss_nighthawk_drone',
];

/** 按固定 60fps 推进指定秒数 */
function advance(state: GameState, seconds: number, inputBuilder?: (i: number) => InputState): void {
  const steps = Math.round(seconds * 60);
  for (let i = 0; i < steps; i++) {
    tickGame(state, inputBuilder ? inputBuilder(i) : createEmptyInput(), 1 / 60);
  }
}

/** 根据当前波次保守估算玩家输出能力（假设约 40% 词条为输出类，有效输出占比 65%） */
function estimatePlayerEffectiveDps(wave: number): number {
  const picks = Math.max(0, wave - 1);
  const upgrades = createEmptyUpgrades();
  upgrades.sharp_claws = Math.min(4, Math.floor(picks * 0.16));
  upgrades.crit_pounce = Math.min(3, Math.floor(picks * 0.12));
  upgrades.catnip_frenzy = Math.min(3, Math.floor(picks * 0.12));
  const mods = computeUpgradeMods(upgrades);
  const expectedCritMult = 1 + mods.critChance * (mods.critMult - 1);
  const dpsMult = mods.damageMult * expectedCritMult * (1 / mods.attackDurationMult);

  const haruComboTotal = CAT_CONFIGS.haru.comboDamage[0] + CAT_CONFIGS.haru.comboDamage[1] + CAT_CONFIGS.haru.comboDamage[2];
  const haruComboTime = CAT_CONFIGS.haru.comboDuration[0] + CAT_CONFIGS.haru.comboDuration[1] + CAT_CONFIGS.haru.comboDuration[2];
  const baseHaruDps = haruComboTotal / haruComboTime; // ≈ 97.5
  return baseHaruDps * dpsMult * 0.65;
}

describe('波次伤害曲线回归测试与双猫平衡性', () => {
  it('第 1–30 波普通/精英属性单调递增、无异常值且伤害/移速温和封顶', () => {
    for (const kind of ALL_ENEMY_KINDS) {
      if (ENEMY_TEMPLATES[kind].isBoss) continue;
      let prevHp = 0;
      let prevDmg = 0;
      for (let wave = 1; wave <= 30; wave++) {
        const stats = computeEnemyWaveStats(kind, wave);
        expect(Number.isFinite(stats.maxHp)).toBe(true);
        expect(Number.isFinite(stats.damage)).toBe(true);
        expect(stats.maxHp).toBeGreaterThanOrEqual(prevHp);
        expect(stats.damage).toBeGreaterThanOrEqual(prevDmg);
        expect(stats.damageScale).toBeLessThanOrEqual(1.6 + 1e-6);
        expect(stats.orbDamage).toBeLessThanOrEqual(14);
        expect(stats.scoreValue).toBeGreaterThanOrEqual(ENEMY_TEMPLATES[kind].score);
        // 即使第 30 波，单只普通/精英伤害也不应秒杀未拿血量词条的 Chuyi（至少可扛 3 下）
        expect(stats.damage).toBeLessThan(Math.ceil(CAT_CONFIGS.chuyi.maxHp / 3));
        prevHp = stats.maxHp;
        prevDmg = stats.damage;
      }
    }
  });

  it('第 5–30 波五位 Boss 按登场阶数统一缩放，TTK 稳定落在健康节奏区间且伤害有界', () => {
    const bossWaves = [5, 10, 15, 20, 25, 30] as const;
    const bossRotation = [
      'boss_robovac',
      'boss_vacuum_golem',
      'boss_mecha_hound',
      'boss_nighthawk_drone',
      'boss_espresso_titan',
    ] as const;
    let prevBossHp = 0;
    for (const wave of bossWaves) {
      const queue = buildWaveQueue(wave);
      const bossKind = queue.find((k) => ENEMY_TEMPLATES[k].isBoss)!;
      expect(bossKind).toBe(bossRotation[(Math.floor(wave / 5) - 1) % 5]);

      const stats = computeEnemyWaveStats(bossKind, wave);
      if (wave <= 25) {
        expect(stats.maxHp).toBeGreaterThan(prevBossHp);
      } else {
        // W30 循环回 MK-V（tier 6），血量仍明显高于前轮同名 Boss
        expect(stats.maxHp).toBeGreaterThan(computeEnemyWaveStats('boss_robovac', 5).maxHp * 2.5);
      }
      expect(stats.damageScale).toBeLessThanOrEqual(1.42 + 1e-6);
      expect(stats.orbDamage).toBeLessThanOrEqual(16);
      // 保障第 30 波二阶段重砸（基础伤害 +3）仍低于 Chuyi 满血的 32%
      expect(stats.damage + 3).toBeLessThanOrEqual(CAT_CONFIGS.chuyi.maxHp * 0.32);

      const estDps = estimatePlayerEffectiveDps(wave);
      const estimatedBossTtk = stats.maxHp / estDps;
      expect(estimatedBossTtk).toBeGreaterThanOrEqual(7.0);
      expect(estimatedBossTtk).toBeLessThanOrEqual(13.8);

      prevBossHp = stats.maxHp;
    }

    // 校验 W10 G-IX、W15 K-9、W20 O-IV 与 W25 E-X 首战均呈平滑阶梯增长
    expect(computeEnemyWaveStats('boss_robovac', 5).maxHp).toBe(560);
    expect(computeEnemyWaveStats('boss_vacuum_golem', 10).maxHp).toBeGreaterThanOrEqual(850);
    expect(computeEnemyWaveStats('boss_mecha_hound', 15).maxHp).toBeGreaterThanOrEqual(1150);
    expect(computeEnemyWaveStats('boss_nighthawk_drone', 20).maxHp).toBeGreaterThanOrEqual(1400);
    expect(computeEnemyWaveStats('boss_espresso_titan', 25).maxHp).toBeGreaterThanOrEqual(1800);
  });

  it('波次队列过渡平滑（无 W4→W6 陡跳），高波次精英上限与刷怪节奏受控', () => {
    const w4 = buildWaveQueue(4);
    const w6 = buildWaveQueue(6);
    const w10 = buildWaveQueue(10);
    const w20 = buildWaveQueue(20);
    const w30 = buildWaveQueue(30);

    expect(w4.length).toBeLessThanOrEqual(12);
    expect(w6.length).toBeLessThanOrEqual(18);
    expect(w10.filter((k) => k === 'elite_mouse').length).toBeLessThanOrEqual(2);
    expect(w10.filter((k) => k === 'elite_yarn').length).toBeLessThanOrEqual(2);
    // 第 20 波 Boss 战配备双精英护卫但各类仍不超过 1 只
    expect(w20.filter((k) => k === 'elite_mouse').length).toBe(1);
    expect(w20.filter((k) => k === 'elite_yarn').length).toBe(1);
    expect(w30.filter((k) => k === 'elite_mouse').length).toBe(1);
    expect(w30.filter((k) => k === 'elite_yarn').length).toBe(1);

    // 任意波次 1..30 刷怪并发与间隔均满足上下界约束
    for (let wave = 1; wave <= 30; wave++) {
      const pacing = computeWavePacing(wave);
      expect(pacing.maxActive).toBeGreaterThanOrEqual(4);
      expect(pacing.maxActive).toBeLessThanOrEqual(9);
      expect(pacing.spawnInterval).toBeGreaterThanOrEqual(0.42);
      expect(pacing.spawnInterval).toBeLessThanOrEqual(0.95);
    }
  });

  it('双猫基础连招 DPS、蓄力重击与大招伤害处于合理互补区间', () => {
    const haru = CAT_CONFIGS.haru;
    const chuyi = CAT_CONFIGS.chuyi;

    const haruComboTotal = haru.comboDamage[0] + haru.comboDamage[1] + haru.comboDamage[2];
    const haruDps = haruComboTotal / (haru.comboDuration[0] + haru.comboDuration[1] + haru.comboDuration[2]);

    // Chuyi 远距（假设第 2 段只命中 1 颗星火）与中近距（第 2 段双发全中）
    const chuyiTime = chuyi.comboDuration[0] + chuyi.comboDuration[1] + chuyi.comboDuration[2];
    const chuyiSingleDps = (chuyi.comboDamage[0] + chuyi.comboDamage[1] * 0.85 + chuyi.comboDamage[2]) / chuyiTime;
    const chuyiDualDps = (chuyi.comboDamage[0] + chuyi.comboDamage[1] * 1.7 + chuyi.comboDamage[2]) / chuyiTime;

    expect(chuyiSingleDps / haruDps).toBeGreaterThan(0.75);
    expect(chuyiDualDps / haruDps).toBeLessThan(1.2);

    // Haru 二阶蓄力重击高于自身三段连招总和，鼓励破甲重踢；大招高于 Chuyi 单列三波声波
    expect(CHARGE_BASE_DAMAGE.haru.tier2).toBeGreaterThan(haruComboTotal);
    expect(CHARGE_BASE_DAMAGE.haru.tier2).toBeGreaterThan(CHARGE_BASE_DAMAGE.haru.tier1);
    expect(ULT_BASE_DAMAGE.haruSlam).toBeGreaterThan(ULT_BASE_DAMAGE.chuyiRoarWave * 3);
    // 远距三波 Chuyi 大招仍有可观伤害（≥ 60）且单列不过度失衡
    expect(ULT_BASE_DAMAGE.chuyiRoarWave * 3).toBeGreaterThanOrEqual(60);
    // Chuyi 蓄力总伤（主彗星 + 双伴星）略高于 Haru 单发但不至于倍杀
    const chuyiChargeMax = CHARGE_BASE_DAMAGE.chuyi.tier2Comet + CHARGE_BASE_DAMAGE.chuyi.tier2Wing * 2;
    expect(chuyiChargeMax).toBeGreaterThan(CHARGE_BASE_DAMAGE.haru.tier2);
    expect(chuyiChargeMax / CHARGE_BASE_DAMAGE.haru.tier2).toBeLessThan(1.5);
  });

  it('全 12 张肉鸽词条满叠加倍率有安全下限与上限保护，避免数值爆炸或动画瞬移', () => {
    const maxed = createEmptyUpgrades();
    for (const def of UPGRADE_LIST) {
      maxed[def.id] = def.maxStacks;
    }
    const mods = computeUpgradeMods(maxed);
    expect(mods.damageMult).toBeCloseTo(1.8, 5);
    expect(mods.critChance).toBeLessThanOrEqual(0.8);
    expect(mods.attackDurationMult).toBeGreaterThanOrEqual(0.55);
    expect(mods.dodgeCooldownMult).toBeGreaterThanOrEqual(0.45);
    expect(mods.swapCooldownMult).toBeGreaterThanOrEqual(0.4);
    expect(mods.maxShields).toBe(3);
    expect(mods.frostSlowRatio).toBeLessThanOrEqual(0.6);
    expect(mods.burnDamage).toBeLessThanOrEqual(22);
    expect(mods.canUpgradeChance).toBeLessThanOrEqual(0.4);

    // 极端超叠输入也必须受到封顶保护
    const extreme = {
      ...maxed,
      crit_pounce: 99,
      catnip_frenzy: 99,
      zoomies_dash: 99,
      duo_bond: 99,
      frost_paw: 99,
      ember_spark: 99,
      lucky_can: 99,
    };
    const extremeMods = computeUpgradeMods(extreme);
    expect(extremeMods.critChance).toBe(0.8);
    expect(extremeMods.attackDurationMult).toBe(0.55);
    expect(extremeMods.dodgeCooldownMult).toBe(0.45);
    expect(extremeMods.swapCooldownMult).toBe(0.4);
    expect(extremeMods.frostSlowRatio).toBe(0.6);
    expect(extremeMods.burnDamage).toBe(22);
    expect(extremeMods.canUpgradeChance).toBe(0.4);
  });

  it('模拟层 spawnEnemy 与 Boss 弹幕严格对齐 computeEnemyWaveStats（含 W15 MK-V 二阶段）', () => {
    const state = createGameState(undefined, 12001);
    startNewGame(state, 'haru');
    state.wave = 15;
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.player.invulnTimer = 8;

    const expected = computeEnemyWaveStats('boss_robovac', 15);
    const boss = spawnEnemy(state, 'boss_robovac', { x: state.player.x + 52, y: state.player.y });
    expect(boss.maxHp).toBe(expected.maxHp);
    expect(boss.damage).toBe(expected.damage);
    expect(boss.speed).toBeCloseTo(expected.speed, 5);
    expect(boss.scoreValue).toBe(expected.scoreValue);

    // 压血线后一击触发二阶段暴走，检查生成的 plasma_orb 伤害跟随 W15 缩放 + 1
    boss.hp = Math.round(boss.maxHp * 0.51);
    tickGame(state, { ...createEmptyInput(), attackPressed: true, aimX: boss.x, aimY: boss.y, hasAim: true }, 1 / 60);
    advance(state, 0.25);

    expect(boss.bossPhase).toBe(2);
    expect(state.enemyOrbs.length).toBe(6);
    expect(state.enemyOrbs[0].damage).toBe(Math.min(17, expected.orbDamage + 1));

    // 同时验证 Haru 二阶满蓄力实机伤害对齐 CHARGE_BASE_DAMAGE.haru.tier2
    const s2 = createGameState(undefined, 12002);
    startNewGame(s2, 'haru');
    s2.wave = 1;
    s2.waveState = 'fighting';
    s2.pendingSpawns = [];
    s2.player.invulnTimer = 5;
    const dummy = spawnEnemy(s2, 'robovac', { x: s2.player.x + 36, y: s2.player.y });
    advance(s2, CHARGE_MAX_TIME + 0.05, () => ({
      ...createEmptyInput(),
      aimX: dummy.x,
      aimY: dummy.y,
      hasAim: true,
      chargeHeld: true,
    }));
    advance(s2, 0.35, () => ({
      ...createEmptyInput(),
      aimX: dummy.x,
      aimY: dummy.y,
      hasAim: true,
      chargeHeld: false,
    }));
    expect(dummy.maxHp - dummy.hp).toBe(CHARGE_BASE_DAMAGE.haru.tier2);
  });
});

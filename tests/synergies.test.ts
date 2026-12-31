import { describe, expect, it } from 'vitest';
import {
  chooseUpgrade,
  createEmptyInput,
  createGameState,
  spawnEnemy,
  spawnPickup,
  startNewGame,
  tickGame,
} from '../src/game/simulation';
import type { GameState, InputState } from '../src/game/types';
import {
  computeUpgradeMods,
  createEmptyUpgrades,
  getActiveSynergies,
  getCandidateSynergyTriggers,
  SYNERGY_LIST,
  UPGRADE_LIST,
} from '../src/game/upgrades';

function advance(state: GameState, seconds: number, inputBuilder?: (i: number) => InputState): void {
  const steps = Math.round(seconds * 60);
  for (let i = 0; i < steps; i++) {
    tickGame(state, inputBuilder ? inputBuilder(i) : createEmptyInput(), 1 / 60);
  }
}

describe('12 张肉鸽强化词条与三大协同羁绊系统', () => {
  it('UPGRADE_LIST 扩至 12 张且图标下标 0..11 唯一连续，羁绊预览/激活纯函数正确', () => {
    expect(UPGRADE_LIST).toHaveLength(12);
    expect(SYNERGY_LIST).toHaveLength(3);
    const icons = new Set(UPGRADE_LIST.map((u) => u.iconIndex));
    expect(icons.size).toBe(12);
    for (let i = 0; i < 12; i++) {
      expect(icons.has(i)).toBe(true);
    }

    const upgrades = createEmptyUpgrades();
    expect(getActiveSynergies(upgrades)).toHaveLength(0);
    expect(getCandidateSynergyTriggers(upgrades, 'ember_spark')).toHaveLength(0);

    upgrades.frost_paw = 1;
    const triggers = getCandidateSynergyTriggers(upgrades, 'ember_spark');
    expect(triggers.map((s) => s.id)).toEqual(['frost_ember']);
    expect(getCandidateSynergyTriggers(upgrades, 'frost_paw')).toHaveLength(0);

    upgrades.ember_spark = 1;
    expect(getActiveSynergies(upgrades).map((s) => s.id)).toEqual(['frost_ember']);

    // 极端超叠保护
    const extreme = { ...upgrades, frost_paw: 99, ember_spark: 99, lucky_can: 99 };
    const mods = computeUpgradeMods(extreme);
    expect(mods.frostSlowRatio).toBeLessThanOrEqual(0.6);
    expect(mods.burnDamage).toBeLessThanOrEqual(22);
    expect(mods.canUpgradeChance).toBeLessThanOrEqual(0.4);
  });

  it('银霜寒爪对普通敌人全额减速、对 Boss 减速减半，并随时间自动褪去', () => {
    const state = createGameState(undefined, 9101);
    startNewGame(state, 'haru');
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.player.invulnTimer = 8;
    state.upgrades.frost_paw = 1;

    const mob = spawnEnemy(state, 'robovac', { x: state.player.x + 34, y: state.player.y });
    const boss = spawnEnemy(state, 'boss_robovac', { x: state.player.x + 36, y: state.player.y + 8 });

    tickGame(
      state,
      { ...createEmptyInput(), attackPressed: true, aimX: mob.x, aimY: mob.y, hasAim: true },
      1 / 60,
    );
    advance(state, 0.25);

    expect(mob.frostTimer).toBeGreaterThan(1.5);
    expect(mob.frostRatio).toBeCloseTo(0.38, 3);
    expect(boss.frostTimer).toBeGreaterThan(1.5);
    expect(boss.frostRatio).toBeCloseTo(0.19, 3);

    // 推进 2.5s 后冰霜自然到期清零
    advance(state, 2.5);
    expect(mob.frostTimer).toBe(0);
    expect(mob.frostRatio).toBe(0);
  });

  it('琥珀火尾造成持续灼烧跳伤且可正常击杀敌人并记录击杀数', () => {
    const state = createGameState(undefined, 9102);
    startNewGame(state, 'chuyi');
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.player.invulnTimer = 8;
    state.upgrades.ember_spark = 2; // burnDamage = 10

    const mob = spawnEnemy(state, 'robovac', { x: state.player.x + 56, y: state.player.y });
    mob.speed = 0; // 静止方便观察跳伤

    tickGame(
      state,
      { ...createEmptyInput(), attackPressed: true, aimX: mob.x, aimY: mob.y, hasAim: true },
      1 / 60,
    );
    advance(state, 0.35);
    expect(mob.burnTimer).toBeGreaterThan(2.2);
    const hpAfterHit = mob.hp;

    // 推动 1.2s（应触发 2 跳灼烧伤害）
    advance(state, 1.2);
    expect(mob.hp).toBeLessThanOrEqual(hpAfterHit - 18);

    // 压低血量后由灼烧收尾斩杀
    mob.hp = 5;
    mob.burnTimer = 1.5;
    mob.burnTickTimer = 0.05;
    const killsBefore = state.kills;
    advance(state, 0.15);
    expect(state.kills).toBe(killsBefore + 1);
    expect(state.enemies).toHaveLength(0);
  });

  it('「冰火双爪」激活弹窗横幅，命中冰火双状态敌人触发融爆与冷却', () => {
    const state = createGameState(undefined, 9103);
    startNewGame(state, 'haru');
    state.upgrades.frost_paw = 1;
    state.phase = 'upgrade';
    state.upgradeChoices = ['ember_spark', 'sharp_claws', 'chubby_heart'];

    expect(chooseUpgrade(state, 'ember_spark')).toBe(true);
    expect(state.audioEvents.some((e) => e.type === 'synergy_unlock')).toBe(true);
    expect(state.bannerText).toContain('冰火双爪');
    state.audioEvents.length = 0;

    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.player.invulnTimer = 8;

    const boss = spawnEnemy(state, 'boss_robovac', { x: state.player.x + 36, y: state.player.y });
    boss.frostTimer = 2.5;
    boss.frostRatio = 0.19;
    boss.burnTimer = 2.5;
    boss.burnDamage = 6;
    boss.burnTickTimer = 2.0;

    const hpBefore = boss.hp;
    tickGame(
      state,
      { ...createEmptyInput(), attackPressed: true, aimX: boss.x, aimY: boss.y, hasAim: true },
      1 / 60,
    );
    advance(state, 0.25);

    // Haru 一段基础伤害 18 + 融爆 34 = 52（允许暴击更高）
    expect(hpBefore - boss.hp).toBeGreaterThanOrEqual(52);
    expect(boss.meltCooldown).toBeGreaterThan(1.0);
    expect(state.audioEvents.some((e) => e.type === 'synergy_melt')).toBe(true);
    expect(state.particles.some((pt) => pt.kind === 'steam_burst')).toBe(true);

    // 冷却期内再次攻击不应二次触发融爆
    state.audioEvents.length = 0;
    tickGame(
      state,
      { ...createEmptyInput(), attackPressed: true, aimX: boss.x, aimY: boss.y, hasAim: true },
      1 / 60,
    );
    advance(state, 0.25);
    expect(state.audioEvents.some((e) => e.type === 'synergy_melt')).toBe(false);
  });

  it('「静电连环」破盾与跑酷闪避均弹射链式闪电，单挑也能触发强化电弧', () => {
    const state = createGameState(undefined, 9104);
    startNewGame(state, 'haru');
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.upgrades.static_fluff = 1;
    state.upgrades.zoomies_dash = 1;
    state.player.shieldCharges = 1;

    const e1 = spawnEnemy(state, 'robovac', { x: state.player.x + 12, y: state.player.y });
    const e2 = spawnEnemy(state, 'robovac', { x: state.player.x + 56, y: state.player.y });
    e1.speed = 0;
    e2.speed = 0;
    const e2HpBefore = e2.hp;

    // 触发破盾，应该连锁闪电弹射到 e2
    advance(state, 0.05);
    expect(state.player.shieldCharges).toBe(0);
    expect(e2.hp).toBeLessThan(e2HpBefore);
    expect(state.particles.some((pt) => pt.kind === 'chain_lightning')).toBe(true);
    expect(state.audioEvents.some((e) => e.type === 'synergy_zap')).toBe(true);

    // 1v1 单挑跑酷闪避擦身兜底电弧
    state.enemies = [e1];
    state.particles = [];
    state.audioEvents.length = 0;
    state.player.invulnTimer = 0;
    state.player.dodgeCooldown = 0;
    e1.x = state.player.x + 16;
    e1.y = state.player.y;
    const e1HpBefore = e1.hp;

    tickGame(state, { ...createEmptyInput(), moveX: 1, dodgePressed: true }, 1 / 60);
    advance(state, 0.14);
    expect(e1.hp).toBeLessThanOrEqual(e1HpBefore - 20); // 擦身 12 + 单挑兜底电弧 8
    expect(state.audioEvents.some((e) => e.type === 'synergy_zap')).toBe(true);
  });

  it('「罐头幸运星」支持鱼干升罐、拾取触发幸运星雨与伙伴回血，且 bonus 鱼干不递归', () => {
    const state = createGameState(undefined, 9105);
    startNewGame(state, 'haru');
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.upgrades.double_fish = 1;
    state.upgrades.lucky_can = 2; // canUpgradeChance = 0.28, extraMetaCanBonus = 2

    // 连续生成小鱼干，应存在升罐为 'can' 的掉落
    for (let i = 0; i < 40; i++) {
      spawnPickup(state, 'fish', 240, 160);
    }
    expect(state.pickups.some((p) => p.kind === 'can')).toBe(true);

    // 清理后单独测试拾取触发幸运星雨（在远角放置静止占位敌人避免空波次自动结算 +150 分）
    state.pickups = [];
    const anchor = spawnEnemy(state, 'robovac', { x: 420, y: 220 });
    anchor.speed = 0;
    state.player.roster.chuyi.hp = 40;
    state.player.roster.haru.hp = 80;
    const scoreBefore = state.score;
    const synBefore = state.player.synergy;
    const cansBefore = state.meta.cans;

    spawnPickup(state, 'can', state.player.x, state.player.y, false);
    state.pickups[0].kind = 'can';
    advance(state, 0.05);

    expect(state.audioEvents.some((e) => e.type === 'synergy_lucky')).toBe(true);
    expect(state.particles.some((pt) => pt.kind === 'lucky_star')).toBe(true);
    expect(state.player.roster.chuyi.hp).toBeCloseTo(40 + Math.round(20 * 1.3) + 12 + 0.1, 1); // 基础 20×1.3 + 羁绊 12 + 后台回血 0.1
    expect(state.score).toBe(scoreBefore + 150 + 160 + 100); // 基础 150 + 幸运星Lv2 160 + 羁绊 100
    expect(state.player.synergy).toBeGreaterThan(synBefore + 25);
    expect(state.meta.cans).toBe(cansBefore + 3 + 2); // 基础 3 + extraMetaCanBonus 2

    // 验证 isBonus 鱼干不触发幸运星雨（无递归爆道具）
    state.audioEvents.length = 0;
    state.pickups = [];
    spawnPickup(state, 'fish', state.player.x, state.player.y, true);
    advance(state, 0.05);
    expect(state.audioEvents.some((e) => e.type === 'synergy_lucky')).toBe(false);
  });
});

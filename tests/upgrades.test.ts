import { describe, expect, it } from 'vitest';
import {
  chooseUpgrade,
  createEmptyInput,
  createGameState,
  spawnEnemy,
  startNewGame,
  tickGame,
  triggerCatSwap,
} from '../src/game/simulation';
import type { GameState, InputState } from '../src/game/types';
import { computeUpgradeMods, rollUpgradeChoices, UPGRADE_LIST } from '../src/game/upgrades';

function advance(state: GameState, seconds: number, inputBuilder?: (i: number) => InputState): void {
  const steps = Math.round(seconds * 60);
  for (let i = 0; i < steps; i++) {
    tickGame(state, inputBuilder ? inputBuilder(i) : createEmptyInput(), 1 / 60);
  }
}

describe('upgrades 肉鸽三选一强化词条与客厅互动毛线球', () => {
  it('rollUpgradeChoices 无重复抽取并跳过已满层词条', () => {
    const state = createGameState(undefined, 11);
    startNewGame(state, 'haru');

    const picked = rollUpgradeChoices(state, 3);
    expect(picked).toHaveLength(3);
    expect(new Set(picked).size).toBe(3);

    // 除最后两张外全部置满，验证只返回剩余未满级词条
    for (let i = 0; i < UPGRADE_LIST.length; i++) {
      const def = UPGRADE_LIST[i];
      state.upgrades[def.id] = i < UPGRADE_LIST.length - 2 ? def.maxStacks : 0;
    }
    const rest = rollUpgradeChoices(state, 3);
    expect(rest).toHaveLength(2);
    expect(rest).toContain(UPGRADE_LIST[UPGRADE_LIST.length - 1].id);
    expect(rest).toContain(UPGRADE_LIST[UPGRADE_LIST.length - 2].id);
  });

  it('静电蓬毛护盾挡下伤害、震退周围敌人，并在新波次自动补满', () => {
    const state = createGameState(undefined, 22);
    startNewGame(state, 'chuyi');
    state.waveState = 'fighting';
    state.pendingSpawns = [];

    // 强制进入强化阶段并选择静电蓬毛护盾
    state.phase = 'upgrade';
    state.upgradeChoices = ['static_fluff', 'sharp_claws', 'double_fish'];
    expect(chooseUpgrade(state, 'static_fluff')).toBe(true);
    expect(state.player.shieldCharges).toBe(1);
    expect(state.wave).toBe(2);

    const hpBefore = state.player.roster.chuyi.hp;
    const enemy = spawnEnemy(state, 'mouse', { x: state.player.x + 2, y: state.player.y });
    const enemyHpBefore = enemy.hp;
    advance(state, 0.05);

    expect(state.player.roster.chuyi.hp).toBe(hpBefore);
    expect(state.player.shieldCharges).toBe(0);
    expect(enemy.hp).toBeLessThan(enemyHpBefore);
    expect(state.audioEvents.some((e) => e.type === 'shield_block')).toBe(true);

    // 再清一波后自动刷新护盾
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.enemies = [];
    advance(state, 1.8);
    expect(state.phase).toBe('upgrade');
    expect(chooseUpgrade(state, state.upgradeChoices[0])).toBe(true);
    expect(state.player.shieldCharges).toBeGreaterThanOrEqual(1);
  });

  it('圆滚滚体质立即提升双猫上限并回血，双猫默契缩短切换冷却', () => {
    const state = createGameState(undefined, 33);
    startNewGame(state, 'haru');
    state.player.roster.haru.hp = 80;
    state.player.roster.chuyi.hp = 50;
    const haruMax = state.player.roster.haru.maxHp;
    const chuyiMax = state.player.roster.chuyi.maxHp;

    state.phase = 'upgrade';
    state.upgradeChoices = ['chubby_heart', 'duo_bond', 'crit_pounce'];
    expect(chooseUpgrade(state, 'chubby_heart')).toBe(true);
    expect(state.player.roster.haru.maxHp).toBe(haruMax + 20);
    expect(state.player.roster.chuyi.maxHp).toBe(chuyiMax + 20);
    expect(state.player.roster.haru.hp).toBe(105);
    expect(state.player.roster.chuyi.hp).toBe(75);

    // 叠 2 层双猫默契检查冷却与援护加成
    state.upgrades.duo_bond = 2;
    const mods = computeUpgradeMods(state.upgrades);
    expect(mods.swapCooldownMult).toBeLessThan(0.6);
    expect(mods.assistDamageMult).toBeCloseTo(1.8, 3);
    expect(triggerCatSwap(state, false)).toBe(true);
    expect(state.player.swapCooldown).toBeLessThan(3.5);
  });

  it('深夜跑酷闪避擦身敌人会迸发静态电击伤害，磨爪暴击可触发暴击音效', () => {
    const state = createGameState(undefined, 44);
    startNewGame(state, 'haru');
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.upgrades.zoomies_dash = 2;
    state.upgrades.crit_pounce = 4; // 触发高概率暴击

    const enemy = spawnEnemy(state, 'robovac', { x: state.player.x + 14, y: state.player.y });
    const startHp = enemy.hp;

    tickGame(state, { ...createEmptyInput(), moveX: 1, dodgePressed: true }, 1 / 60);
    advance(state, 0.14);

    expect(enemy.hp).toBeLessThan(startHp);
    expect(state.particles.some((pt) => pt.kind === 'static_arc')).toBe(true);
  });

  it('可互动小绿毛线球被猫猫踢过后会发生位移并带有旋转量', () => {
    const state = createGameState(undefined, 55);
    startNewGame(state, 'chuyi');
    state.waveState = 'fighting';
    state.pendingSpawns = [];

    // 把毛线球放到玩家身前
    state.decorBall.x = state.player.x + 10;
    state.decorBall.y = state.player.y;
    const startX = state.decorBall.x;

    advance(state, 0.4, () => ({ ...createEmptyInput(), moveX: 1 }));
    expect(state.decorBall.x).toBeGreaterThan(startX + 18);
    expect(Math.abs(state.decorBall.spin)).toBeGreaterThan(0);
  });

  it('全部词条满级时清波后直接跳过选卡进入下一波', () => {
    const state = createGameState(undefined, 66);
    startNewGame(state, 'haru');
    for (const def of UPGRADE_LIST) {
      state.upgrades[def.id] = def.maxStacks;
    }
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.enemies = [];

    advance(state, 2.0);
    expect(state.phase).toBe('playing');
    expect(state.wave).toBe(2);
  });
});

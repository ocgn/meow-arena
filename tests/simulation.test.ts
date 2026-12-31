import { describe, expect, it } from 'vitest';
import {
  chooseUpgrade,
  createEmptyInput,
  createGameState,
  selectStartCat,
  spawnEnemy,
  spawnPickup,
  startNewGame,
  tickGame,
  togglePause,
  triggerCatSwap,
} from '../src/game/simulation';
import type { GameState, InputState } from '../src/game/types';

/** 按固定 60fps 推进指定秒数 */
function advance(state: GameState, seconds: number, inputBuilder?: (i: number) => InputState): void {
  const steps = Math.round(seconds * 60);
  for (let i = 0; i < steps; i++) {
    tickGame(state, inputBuilder ? inputBuilder(i) : createEmptyInput(), 1 / 60);
  }
}

describe('simulation 核心玩法与双猫机制', () => {
  it('可在标题画面切换主角并进入游戏', () => {
    const state = createGameState(undefined, 42);
    expect(state.phase).toBe('title');
    selectStartCat(state, 'chuyi');
    expect(state.selectedStartCat).toBe('chuyi');

    startNewGame(state);
    expect(state.phase).toBe('playing');
    expect(state.player.activeCat).toBe('chuyi');
    expect(state.wave).toBe(1);
    expect(state.pendingSpawns.length).toBeGreaterThan(0);
    expect(state.obstacles.some((o) => o.kind === 'box')).toBe(true);
  });

  it('Haru 三段连招会触发第三段双黑后爪蹬踢并击飞敌人', () => {
    const state = createGameState(undefined, 100);
    startNewGame(state, 'haru');
    state.waveState = 'fighting';
    state.pendingSpawns = [];

    const enemy = spawnEnemy(state, 'robovac', { x: state.player.x + 26, y: state.player.y });
    const initialHp = enemy.hp;

    // 连续按住攻击键打出三段连招
    advance(state, 0.9, (i) => ({
      ...createEmptyInput(),
      aimX: enemy.x,
      aimY: enemy.y,
      hasAim: true,
      attackPressed: i === 0,
      attackHeld: true,
    }));

    expect(enemy.hp).toBeLessThan(initialHp);
    expect(state.player.comboStep).toBeGreaterThanOrEqual(1);
    expect(state.audioEvents.some((e) => e.type === 'kick_haru')).toBe(true);
  });

  it('Chuyi 攻击发射金色星火/毛球弹并可远程击中敌人', () => {
    const state = createGameState(undefined, 101);
    startNewGame(state, 'chuyi');
    state.waveState = 'fighting';
    state.pendingSpawns = [];

    const enemy = spawnEnemy(state, 'mouse', { x: state.player.x + 95, y: state.player.y });
    advance(state, 0.65, (i) => ({
      ...createEmptyInput(),
      aimX: enemy.x,
      aimY: enemy.y,
      hasAim: true,
      attackPressed: i === 0,
      attackHeld: true,
    }));

    expect(enemy.hp).toBeLessThan(enemy.maxHp);
  });

  it('闪避提供无敌帧与残影，且有冷却保护', () => {
    const state = createGameState(undefined, 202);
    startNewGame(state, 'haru');
    const startX = state.player.x;

    tickGame(
      state,
      { ...createEmptyInput(), moveX: 1, dodgePressed: true },
      1 / 60,
    );
    expect(state.player.dodgeTimer).toBeGreaterThan(0);
    expect(state.player.invulnTimer).toBeGreaterThan(0);
    expect(state.player.dodgeCooldown).toBeGreaterThan(0);

    // 闪避期间接触敌人不会扣血
    spawnEnemy(state, 'mouse', { x: state.player.x + 4, y: state.player.y });
    advance(state, 0.12);
    expect(state.player.x).toBeGreaterThan(startX + 10);
    expect(state.player.roster.haru.hp).toBe(state.player.roster.haru.maxHp);
  });

  it('Haru 大招银霜震地重拍会击退周围敌人并震裂纸箱', () => {
    const state = createGameState(undefined, 303);
    startNewGame(state, 'haru');
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.player.roster.haru.energy = state.player.roster.haru.maxEnergy;

    const enemy = spawnEnemy(state, 'yarn', { x: state.player.x + 36, y: state.player.y });
    tickGame(state, { ...createEmptyInput(), ultPressed: true }, 1 / 60);
    expect(state.player.roster.haru.energy).toBe(0);
    expect(state.player.ultTimer).toBeGreaterThan(0);

    advance(state, 0.7);
    expect(enemy.hp).toBeLessThanOrEqual(0);
    expect(state.audioEvents.some((e) => e.type === 'slam_haru')).toBe(true);
  });

  it('Chuyi 大招狮鬃咆哮波会释放扇形穿刺声波击伤前方敌人', () => {
    const state = createGameState(undefined, 404);
    startNewGame(state, 'chuyi');
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.player.roster.chuyi.energy = state.player.roster.chuyi.maxEnergy;

    const enemy = spawnEnemy(state, 'robovac', { x: state.player.x + 70, y: state.player.y });
    tickGame(
      state,
      { ...createEmptyInput(), aimX: enemy.x, aimY: enemy.y, hasAim: true, ultPressed: true },
      1 / 60,
    );
    advance(state, 0.8);
    expect(enemy.hp).toBeLessThan(enemy.maxHp);
    expect(state.audioEvents.some((e) => e.type === 'roar_chuyi')).toBe(true);
  });

  it('支持双猫局内切换援护与冷却限制', () => {
    const state = createGameState(undefined, 505);
    startNewGame(state, 'haru');
    state.waveState = 'fighting';
    state.pendingSpawns = [];

    // 生成耐久较高的扫地机器人并保持玩家无敌，避免测试 6 秒冷却期间因站桩被撞倒触发自动救场
    const enemy = spawnEnemy(state, 'robovac', { x: state.player.x + 40, y: state.player.y });
    expect(triggerCatSwap(state, false)).toBe(true);
    expect(state.player.activeCat).toBe('chuyi');
    expect(state.projectiles.length).toBeGreaterThanOrEqual(3);
    // 冷却期间无法立即切回
    expect(triggerCatSwap(state, false)).toBe(false);

    // 冷却结束后可再切回 Haru，并触发银霜援护震波
    state.player.invulnTimer = 7.0;
    advance(state, 6.0);
    expect(state.phase).toBe('playing');
    expect(state.player.roster.haru.fainted).toBe(false);
    expect(triggerCatSwap(state, false)).toBe(true);
    expect(state.player.activeCat).toBe('haru');
    expect(enemy.hp).toBeLessThan(enemy.maxHp);
  });

  it('小鱼干与猫薄荷拾取生效，且波次清怪后自动进入下一波', () => {
    const state = createGameState(undefined, 606);
    startNewGame(state, 'haru');
    state.player.roster.haru.hp = 60;
    spawnPickup(state, 'fish', state.player.x + 4, state.player.y);
    spawnPickup(state, 'catnip', state.player.x + 6, state.player.y);

    advance(state, 0.1);
    expect(state.player.roster.haru.hp).toBeGreaterThan(60);
    expect(state.player.catnipTimer).toBeGreaterThan(0);

    // 清空当前波次敌人后先进入肉鸽三选一强化，再选卡推进至 WAVE 2
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.enemies = [];
    advance(state, 2.0);
    expect(state.phase).toBe('upgrade');
    expect(state.upgradeChoices).toHaveLength(3);
    expect(chooseUpgrade(state, state.upgradeChoices[0])).toBe(true);
    expect(state.phase).toBe('playing');
    expect(state.wave).toBe(2);
    expect(state.totalUpgradesTaken).toBe(1);
  });

  it('暂停状态冻结模拟，双猫均阵亡触发 gameover 并更新最高分', () => {
    const state = createGameState({ bestScore: 10, bestWave: 1, bestCombo: 1 }, 707);
    startNewGame(state, 'haru');
    togglePause(state);
    expect(state.phase).toBe('paused');
    const prevX = state.player.x;
    advance(state, 0.5, () => ({ ...createEmptyInput(), moveX: 1 }));
    expect(state.player.x).toBe(prevX);

    togglePause(state);
    expect(state.phase).toBe('playing');
    state.score = 999;
    state.player.roster.haru.hp = 1;
    state.player.roster.chuyi.fainted = true;
    state.player.roster.chuyi.hp = 0;
    state.player.invulnTimer = 0;
    spawnEnemy(state, 'robovac', { x: state.player.x, y: state.player.y });
    advance(state, 0.05);

    expect(state.phase).toBe('gameover');
    expect(state.newBestScore).toBe(true);
    expect(state.highScore.bestScore).toBe(999);
  });
});

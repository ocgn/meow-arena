import { describe, expect, it } from 'vitest';
import {
  COOP_ENEMY_HP_MULT,
  COOP_RESONANCE_WINDOW,
  COOP_REVIVE_TIME,
  createEmptyP2Input,
  normalizeCoopEnabled,
  P2_KEY_MAP,
  isP2ControlCode,
} from '../src/game/coop';
import {
  castDuoUlt,
  createEmptyInput,
  createGameState,
  setCompanionAiEnabled,
  setCoopEnabled,
  spawnEnemy,
  startNewGame,
  startTrainingDojo,
  tickGame,
  toggleCoopMode,
  triggerCatSwap,
} from '../src/game/simulation';

/** 以固定 60fps 帧步进双人世界 */
function stepCoop(
  state: ReturnType<typeof createGameState>,
  seconds: number,
  p1Input = createEmptyInput(),
  p2Input = createEmptyP2Input(),
): void {
  const frames = Math.round(seconds * 60);
  for (let i = 0; i < frames; i++) {
    tickGame(state, p1Input, 1 / 60, p2Input);
  }
}

describe('本地双人同屏合作模式（v0.26）', () => {
  it('默认关闭零漂移，开关归一化准确且与 AI 伙伴严格互斥', () => {
    expect(normalizeCoopEnabled(null)).toBe(false);
    expect(normalizeCoopEnabled('0')).toBe(false);
    expect(normalizeCoopEnabled(false)).toBe(false);
    expect(normalizeCoopEnabled('1')).toBe(true);
    expect(normalizeCoopEnabled(true)).toBe(true);

    // 检查 P2 专用键位与 P1 默认 WASD 零重叠
    expect(isP2ControlCode('ArrowUp')).toBe(true);
    expect(isP2ControlCode('Slash')).toBe(true);
    expect(isP2ControlCode('Numpad0')).toBe(true);
    expect(isP2ControlCode('KeyW')).toBe(false);
    expect(isP2ControlCode('KeyF')).toBe(false);
    expect(P2_KEY_MAP.attack.length).toBeGreaterThan(0);

    const state = createGameState(undefined, 26001);
    expect(state.coop.enabled).toBe(false);
    expect(state.p2).toBeNull();

    // 先开 AI 再开 2P，AI 自动关闭；反之亦然
    setCompanionAiEnabled(state, true);
    expect(state.companion.enabled).toBe(true);
    expect(toggleCoopMode(state)).toBe(true);
    expect(state.coop.enabled).toBe(true);
    expect(state.companion.enabled).toBe(false);

    setCompanionAiEnabled(state, true);
    expect(state.companion.enabled).toBe(true);
    expect(state.coop.enabled).toBe(false);
  });

  it('双人开局固定 P1 Haru / P2 Chuyi，共享 roster 且支持独立移动、攻击与敌人轻量协同血量', () => {
    const solo = createGameState(undefined, 26002);
    startNewGame(solo, 'haru');
    const soloEnemy = spawnEnemy(solo, 'mouse', { x: 350, y: 160 });

    const coop = createGameState(undefined, 26002);
    setCoopEnabled(coop, true);
    startNewGame(coop, 'chuyi'); // 双人固定 P1=Haru, P2=Chuyi
    expect(coop.coop.active).toBe(true);
    expect(coop.player.activeCat).toBe('haru');
    expect(coop.p2).not.toBeNull();
    expect(coop.p2!.activeCat).toBe('chuyi');
    expect(coop.p2!.roster).toBe(coop.player.roster);
    expect(coop.companion.active).toBe(false);

    // 敌人血量按 COOP_ENEMY_HP_MULT 轻量协同缩放
    const coopEnemy = spawnEnemy(coop, 'mouse', { x: 350, y: 160 });
    expect(coopEnemy.maxHp).toBe(Math.round(soloEnemy.maxHp * COOP_ENEMY_HP_MULT));

    // 双人模式禁用主动切猫
    expect(triggerCatSwap(coop, false)).toBe(false);

    const startP1X = coop.player.x;
    const startP2X = coop.p2!.x;
    const p1Move = createEmptyInput();
    p1Move.moveX = -1; // Haru 向左
    const p2Move = createEmptyP2Input();
    p2Move.moveX = 1; // Chuyi 向右
    stepCoop(coop, 0.35, p1Move, p2Move);

    expect(coop.player.x).toBeLessThan(startP1X - 10);
    expect(coop.p2!.x).toBeGreaterThan(startP2X + 10);

    // P2 Chuyi 独立朝右侧敌人攻击并造成伤害
    coop.enemies = [];
    const target = spawnEnemy(coop, 'mouse', { x: coop.p2!.x + 42, y: coop.p2!.y });
    target.speed = 0;
    const p2Atk = createEmptyP2Input();
    p2Atk.moveX = 1;
    p2Atk.attackPressed = true;
    tickGame(coop, createEmptyInput(), 1 / 60, p2Atk);
    p2Atk.attackPressed = false;
    stepCoop(coop, 0.45, createEmptyInput(), p2Atk);
    expect(coop.runStats.damageByCat.chuyi).toBeGreaterThan(0);
  });

  it('合体共鸣双按判定：窗口内双按触发强化双人合体技，超时自动复位且单按不误耗协同槽', () => {
    const state = createGameState(undefined, 26003);
    setCoopEnabled(state, true);
    startNewGame(state);
    state.player.synergy = state.player.maxSynergy;

    // 1. 仅 P1 按 [F] -> 进入等待 P2 状态，不消耗协同槽
    expect(castDuoUlt(state, 'p1')).toBe(false);
    expect(state.duoUlt.active).toBe(false);
    expect(state.coop.p1PressTimer).toBeCloseTo(COOP_RESONANCE_WINDOW, 2);
    expect(state.player.synergy).toBe(state.player.maxSynergy);

    // 2. 等待超过判定窗 -> 自动复位
    stepCoop(state, COOP_RESONANCE_WINDOW + 0.1);
    expect(state.coop.p1PressTimer).toBe(0);

    // 3. P1 先按、0.2s 后 P2 按 [/] -> 成功触发强化版「双人共鸣·银霜狮吼交响」
    expect(castDuoUlt(state, 'p1')).toBe(false);
    stepCoop(state, 0.2);
    expect(castDuoUlt(state, 'p2')).toBe(true);
    expect(state.duoUlt.active).toBe(true);
    expect(state.duoUlt.coopResonance).toBe(true);
    expect(state.player.synergy).toBe(0);
    expect(state.bannerText).toContain('双人共鸣');
  });

  it('单方力竭倒地不直接判负，支持贴身 1.5s 拉起、单按羁绊唤醒以及过波自动归队', () => {
    const state = createGameState(undefined, 26004);
    setCoopEnabled(state, true);
    startNewGame(state);
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.enemies = [];

    // 放置 1 名远端静止敌人以保持波次处于 fighting 态
    const guardEnemy = spawnEnemy(state, 'mouse', { x: 420, y: 210 });
    guardEnemy.speed = 0;

    // 模拟 P2 Chuyi 力竭倒地（P1 仍健康）
    state.player.roster.chuyi.hp = 0;
    state.player.roster.chuyi.fainted = true;
    state.player.x = state.p2!.x;
    state.player.y = state.p2!.y;

    // 贴身停留 1.6s -> 自动拉起至 40% HP
    stepCoop(state, COOP_REVIVE_TIME + 0.1);
    expect(state.player.roster.chuyi.fainted).toBe(false);
    expect(state.player.roster.chuyi.hp).toBeGreaterThanOrEqual(
      Math.round(state.player.roster.chuyi.maxHp * 0.4),
    );

    // 再次倒地时，满协同槽支持存活方单按直接「羁绊唤醒」
    state.player.roster.chuyi.hp = 0;
    state.player.roster.chuyi.fainted = true;
    state.player.synergy = state.player.maxSynergy;
    expect(castDuoUlt(state, 'p1')).toBe(true);
    expect(state.duoUlt.active).toBe(true);
    expect(state.duoUlt.reviveMode).toBe(true);
    expect(state.player.roster.chuyi.fainted).toBe(false);

    // 演练收尾后再次模拟倒地并清空敌人，验证过波自动归队
    stepCoop(state, 1.2);
    state.player.roster.chuyi.hp = 0;
    state.player.roster.chuyi.fainted = true;
    state.enemies = [];
    stepCoop(state, 0.2);
    expect(state.waveState).toBe('clear');
    expect(state.player.roster.chuyi.fainted).toBe(false);
    expect(state.player.roster.chuyi.hp).toBeGreaterThanOrEqual(
      Math.round(state.player.roster.chuyi.maxHp * 0.45),
    );
  });

  it('双人模式下双方交替命中触发「默契连携」，且招式道场双人合练保持零污染存档', () => {
    const state = createGameState(undefined, 26005);
    setCoopEnabled(state, true);
    startTrainingDojo(state);
    expect(state.coop.active).toBe(true);
    expect(state.p2).not.toBeNull();
    expect(state.training.active).toBe(true);

    // P1 Haru 与 P2 Chuyi 站在左侧稻草木桩旁交替出招触发默契连携
    const straw = state.trainingDummies.find((d) => d.kind === 'straw')!;
    state.player.x = straw.x - 18;
    state.player.y = straw.y;
    state.player.facing = 1;
    state.player.aimAngle = 0;

    state.p2!.x = straw.x + 18;
    state.p2!.y = straw.y;
    state.p2!.facing = -1;
    state.p2!.aimAngle = Math.PI;

    const p1Atk = createEmptyInput();
    p1Atk.attackPressed = true;
    tickGame(state, p1Atk, 1 / 60, createEmptyP2Input());
    stepCoop(state, 0.25);

    const p2Atk = createEmptyP2Input();
    p2Atk.attackPressed = true;
    tickGame(state, createEmptyInput(), 1 / 60, p2Atk);
    stepCoop(state, 0.35);

    expect(state.companion.tandemCount).toBeGreaterThanOrEqual(1);
    expect(state.companion.syncStacks).toBeGreaterThanOrEqual(1);
    // 道场严格零污染
    expect(state.score).toBe(0);
    expect(state.highScore.bestScore).toBe(0);
    expect(state.battleHistory.length).toBe(0);
  });
});

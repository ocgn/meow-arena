import { describe, expect, it } from 'vitest';
import {
  CHARGE_AUTO_RELEASE_TIME,
  CHARGE_MAX_TIME,
  CHARGE_TIER1_TIME,
  PERFECT_DODGE_WINDOW,
} from '../src/game/characters';
import {
  createEmptyInput,
  createGameState,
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

describe('蓄力重击与完美闪避子弹时间机制', () => {
  it('Haru 蓄力一阶/二阶可释放更高伤害破甲踢、打断蓄力并震裂纸箱', () => {
    // 一阶蓄力验证
    const s1 = createGameState(undefined, 5001);
    startNewGame(s1, 'haru');
    s1.waveState = 'fighting';
    s1.pendingSpawns = [];
    s1.player.invulnTimer = 5;

    const e1 = spawnEnemy(s1, 'robovac', { x: s1.player.x + 36, y: s1.player.y });
    e1.behavior = 'windup';
    e1.behaviorTimer = 1.0;

    advance(s1, CHARGE_TIER1_TIME + 0.05, () => ({
      ...createEmptyInput(),
      aimX: e1.x,
      aimY: e1.y,
      hasAim: true,
      chargeHeld: true,
    }));
    expect(s1.player.chargeActive).toBe(true);
    expect(s1.player.anim).toBe('charge');
    expect(s1.audioEvents.some((ev) => ev.type === 'charge_ready')).toBe(true);

    // 松开触发一阶破甲重踢
    advance(s1, 0.35, () => ({
      ...createEmptyInput(),
      aimX: e1.x,
      aimY: e1.y,
      hasAim: true,
      chargeHeld: false,
    }));
    const tier1Dmg = e1.maxHp - e1.hp;
    expect(tier1Dmg).toBeGreaterThanOrEqual(40);
    expect(e1.behavior).toBe('recover');
    expect(s1.audioEvents.some((ev) => ev.type === 'charge_release_haru')).toBe(true);

    // 二阶满蓄力验证（伤害应显著高于一阶并震裂近身纸箱）
    const s2 = createGameState(undefined, 5002);
    startNewGame(s2, 'haru');
    s2.waveState = 'fighting';
    s2.pendingSpawns = [];
    s2.player.invulnTimer = 5;
    const box = s2.obstacles.find((o) => o.kind === 'box')!;
    s2.player.x = box.x - 32;
    s2.player.y = box.y;
    const boxStartHp = box.hp;
    const e2 = spawnEnemy(s2, 'robovac', { x: s2.player.x + 36, y: s2.player.y });
    const startEnergy = s2.player.roster.haru.energy;
    const startSyn = s2.player.synergy;

    advance(s2, CHARGE_MAX_TIME + 0.05, () => ({
      ...createEmptyInput(),
      aimX: e2.x,
      aimY: e2.y,
      hasAim: true,
      chargeHeld: true,
    }));
    expect(s2.audioEvents.some((ev) => ev.type === 'charge_full')).toBe(true);

    advance(s2, 0.4, () => ({
      ...createEmptyInput(),
      aimX: e2.x,
      aimY: e2.y,
      hasAim: true,
      chargeHeld: false,
    }));
    const tier2Dmg = e2.maxHp - e2.hp;
    expect(tier2Dmg).toBeGreaterThan(tier1Dmg);
    expect(box.hp).toBeLessThan(boxStartHp);
    expect(s2.player.roster.haru.energy).toBeGreaterThan(startEnergy);
    expect(s2.player.synergy).toBeGreaterThan(startSyn);
  });

  it('Chuyi 蓄力发射彗星毛球炮，二阶满蓄力追加双伴星并穿透纸箱', () => {
    // 一阶单发 comet
    const s1 = createGameState(undefined, 5101);
    startNewGame(s1, 'chuyi');
    s1.waveState = 'fighting';
    s1.pendingSpawns = [];

    advance(s1, CHARGE_TIER1_TIME + 0.04, () => ({
      ...createEmptyInput(),
      aimX: s1.player.x + 120,
      aimY: s1.player.y,
      hasAim: true,
      chargeHeld: true,
    }));
    advance(s1, 0.16, () => ({
      ...createEmptyInput(),
      aimX: s1.player.x + 120,
      aimY: s1.player.y,
      hasAim: true,
      chargeHeld: false,
    }));
    expect(s1.projectiles.some((pr) => pr.kind === 'comet')).toBe(true);
    expect(s1.projectiles.filter((pr) => pr.kind === 'starball').length).toBe(0);
    expect(s1.audioEvents.some((ev) => ev.type === 'charge_release_chuyi')).toBe(true);

    // 二阶主彗星 + 双伴星，并能穿透纸箱伤到后方敌人
    const s2 = createGameState(undefined, 5102);
    startNewGame(s2, 'chuyi');
    s2.waveState = 'fighting';
    s2.pendingSpawns = [];
    const box = s2.obstacles.find((o) => o.kind === 'box')!;
    s2.player.x = box.x - 42;
    s2.player.y = box.y;
    const target = spawnEnemy(s2, 'robovac', { x: box.x + 48, y: box.y });
    const startBoxHp = box.hp;

    advance(s2, CHARGE_MAX_TIME + 0.05, () => ({
      ...createEmptyInput(),
      aimX: target.x,
      aimY: target.y,
      hasAim: true,
      chargeHeld: true,
    }));
    advance(s2, 0.2, () => ({
      ...createEmptyInput(),
      aimX: target.x,
      aimY: target.y,
      hasAim: true,
      chargeHeld: false,
    }));
    expect(s2.projectiles.some((pr) => pr.kind === 'comet')).toBe(true);
    expect(s2.projectiles.filter((pr) => pr.kind === 'starball').length).toBe(2);

    advance(s2, 0.55);
    expect(box.hp).toBeLessThan(startBoxHp);
    expect(target.hp).toBeLessThan(target.maxHp);
  });

  it('蓄力未满一阶回退普通攻击，可被闪避/受击取消，且超时会自动释放', () => {
    // 未满一阶回退常规连招
    const s1 = createGameState(undefined, 5201);
    startNewGame(s1, 'haru');
    advance(s1, 0.15, () => ({ ...createEmptyInput(), chargeHeld: true }));
    expect(s1.player.chargeActive).toBe(true);
    tickGame(s1, { ...createEmptyInput(), chargeHeld: false }, 1 / 60);
    expect(s1.player.chargeActive).toBe(false);
    expect(s1.player.attackTimer).toBeGreaterThan(0);
    expect(s1.player.comboStep).toBe(1);

    // 闪避取消蓄力
    advance(s1, 0.25, () => ({ ...createEmptyInput(), chargeHeld: true }));
    expect(s1.player.chargeActive).toBe(true);
    tickGame(s1, { ...createEmptyInput(), chargeHeld: true, dodgePressed: true }, 1 / 60);
    expect(s1.player.chargeActive).toBe(false);
    expect(s1.player.dodgeTimer).toBeGreaterThan(0);

    // 受击打断蓄力
    const s2 = createGameState(undefined, 5202);
    startNewGame(s2, 'haru');
    s2.waveState = 'fighting';
    s2.pendingSpawns = [];
    advance(s2, 0.2, () => ({ ...createEmptyInput(), chargeHeld: true }));
    expect(s2.player.chargeActive).toBe(true);
    s2.player.invulnTimer = 0;
    s2.player.shieldCharges = 0;
    spawnEnemy(s2, 'mouse', { x: s2.player.x, y: s2.player.y });
    advance(s2, 0.05);
    expect(s2.player.chargeActive).toBe(false);
    expect(s2.player.hurtTimer).toBeGreaterThan(0);

    // 超时自动释放
    const s3 = createGameState(undefined, 5203);
    startNewGame(s3, 'haru');
    advance(s3, CHARGE_AUTO_RELEASE_TIME + 0.05, () => ({ ...createEmptyInput(), chargeHeld: true }));
    expect(s3.player.chargeActive).toBe(false);
    expect(s3.player.chargeAttackTimer).toBeGreaterThan(0);
    expect(s3.player.chargeAttackTier).toBe(2);
  });

  it('闪避起步前段擦身敌人触发完美闪避子弹时间，且仅触发一次并使敌人慢动作', () => {
    const state = createGameState(undefined, 5301);
    startNewGame(state, 'haru');
    state.waveState = 'fighting';
    state.pendingSpawns = [];

    const startScore = state.score;
    const startEnergy = state.player.roster.haru.energy;
    const startSyn = state.player.synergy;

    // 放置高速冲刺中的发条鼠于近身触发完美闪避
    const threat = spawnEnemy(state, 'mouse', { x: state.player.x + 8, y: state.player.y });
    threat.behavior = 'dash';
    threat.behaviorTimer = 0.5;
    threat.vx = -120;
    threat.vy = 0;

    tickGame(state, { ...createEmptyInput(), moveX: 1, dodgePressed: true }, 1 / 60);
    expect(state.player.perfectDodgeUsed).toBe(true);
    expect(state.bulletTimeTimer).toBeGreaterThan(0);
    expect(state.player.counterChargeTimer).toBeGreaterThan(0);
    expect(state.perfectDodges).toBe(1);
    expect(state.score).toBe(startScore + 80);
    expect(state.player.roster.haru.energy).toBeGreaterThan(startEnergy);
    expect(state.player.synergy).toBeGreaterThan(startSyn);
    expect(state.audioEvents.some((ev) => ev.type === 'perfect_dodge')).toBe(true);

    // 对比子弹时间期间与正常状态下的敌人移动距离（置于空旷中线避免撞到右下角纸箱）
    state.hitstopTimer = 0;
    const slowMob = spawnEnemy(state, 'mouse', { x: 400, y: 162 });
    slowMob.behavior = 'dash';
    slowMob.behaviorTimer = 1.0;
    slowMob.vx = -100;
    slowMob.vy = 0;
    const slowStartX = slowMob.x;
    advance(state, 0.2);
    const slowDist = Math.abs(slowMob.x - slowStartX);

    state.bulletTimeTimer = 0;
    const normalStartX = slowMob.x;
    slowMob.vx = -100;
    slowMob.behaviorTimer = 1.0;
    advance(state, 0.2);
    const normalDist = Math.abs(slowMob.x - normalStartX);
    expect(slowDist).toBeLessThan(normalDist * 0.5);
    // 同一闪避不重复计数
    expect(state.perfectDodges).toBe(1);
  });

  it('完美闪避电球会开启瞬时满蓄力反击窗口，按下攻击直接瞬发二阶反击重击', () => {
    const state = createGameState(undefined, 5401);
    startNewGame(state, 'haru');
    state.waveState = 'fighting';
    state.pendingSpawns = [];

    // 注入一颗紧贴玩家的敌方电球
    state.enemyOrbs.push({
      id: 999,
      kind: 'static_orb',
      x: state.player.x + 6,
      y: state.player.y - 2,
      vx: -60,
      vy: 0,
      radius: 5,
      damage: 12,
      life: 2.0,
      maxLife: 2.0,
    });
    const hpBefore = state.player.roster.haru.hp;

    tickGame(state, { ...createEmptyInput(), moveX: 1, dodgePressed: true }, 1 / 60);
    expect(state.perfectDodges).toBe(1);
    expect(state.player.roster.haru.hp).toBe(hpBefore);
    expect(state.player.counterChargeTimer).toBeGreaterThan(0);

    // 跳过定格后，仅轻按一次 attackPressed 应立即触发二阶满蓄力反击重击
    state.hitstopTimer = 0;
    tickGame(state, { ...createEmptyInput(), attackPressed: true }, 1 / 60);
    expect(state.player.chargeAttackTimer).toBeGreaterThan(0);
    expect(state.player.chargeAttackTier).toBe(2);
    expect(state.player.chargeAttackCounter).toBe(true);
    expect(state.player.counterChargeTimer).toBe(0);
  });

  it('超过完美闪避窗口后不再触发子弹时间', () => {
    const state = createGameState(undefined, 5501);
    startNewGame(state, 'haru');
    state.waveState = 'fighting';
    state.pendingSpawns = [];

    // 开始闪避并推进超过 PERFECT_DODGE_WINDOW
    tickGame(state, { ...createEmptyInput(), moveX: 1, dodgePressed: true }, 1 / 60);
    advance(state, PERFECT_DODGE_WINDOW + 0.02);
    expect(state.player.dodgeTimer).toBeGreaterThan(0);

    // 此时才出现近身威胁，不应触发完美闪避
    spawnEnemy(state, 'mouse', { x: state.player.x + 2, y: state.player.y });
    tickGame(state, createEmptyInput(), 1 / 60);
    expect(state.perfectDodges).toBe(0);
    expect(state.bulletTimeTimer).toBe(0);
  });
});

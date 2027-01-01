import { describe, expect, it } from 'vitest';
import {
  ARENA_EVENT_DEFS,
  ARENA_EVENT_ORDER,
  buildAirdropKinds,
  buildPatrolSpawnList,
  canRollArenaEvent,
  createInitialArenaEventState,
  EVENT_AIRDROP_ALTITUDE,
  EVENT_GOLDEN_CATNIP_SCORE_MULT,
  EVENT_GOLDEN_CATNIP_SPEED_MULT,
  EVENT_PATROL_CLEAR_CANS,
  EVENT_PATROL_CLEAR_SCORE,
  getArenaEventScoreMult,
  getArenaEventSpeedMult,
  isGoldenCatnipActive,
  pickSafeAirdropPosition,
  resetArenaEventForWave,
  rollArenaEventId,
} from '../src/game/events';
import { ARENA_BOUNDS } from '../src/game/types';
import {
  createEmptyInput,
  createGameState,
  selectStartMode,
  spawnEnemy,
  startNewGame,
  startTrainingDojo,
  tickGame,
  triggerArenaEvent,
} from '../src/game/simulation';

const DT = 1 / 60;

describe('竞技场随机小事件纯逻辑（v0.29）', () => {
  it('三大事件定义完整、波次护栏准确且支持保底与防连重', () => {
    expect(ARENA_EVENT_ORDER).toEqual(['can_airdrop', 'golden_catnip', 'clockwork_patrol']);
    for (const id of ARENA_EVENT_ORDER) {
      expect(ARENA_EVENT_DEFS[id].duration).toBeGreaterThan(0);
    }

    // W1、道场与 Boss 连战禁止自动触发
    expect(canRollArenaEvent('endless', 1, false)).toBe(false);
    expect(canRollArenaEvent('endless', 2, true)).toBe(false);
    expect(canRollArenaEvent('boss_rush', 2, false)).toBe(false);
    expect(canRollArenaEvent('endless', 2, false)).toBe(true);
    expect(canRollArenaEvent('daily', 5, false)).toBe(true);

    // 保底触发（pityReady=true）且避免连续两波抽到同一款事件
    const nextFromCatnip = rollArenaEventId(3, 'golden_catnip', true, () => 0.01);
    expect(nextFromCatnip).not.toBeNull();
    expect(nextFromCatnip).not.toBe('golden_catnip');

    // Boss 波只允许支援型事件（绝不触发巡逻队干扰 Boss 战）
    for (let i = 0; i < 6; i++) {
      const r = i / 6;
      const bossEvent = rollArenaEventId(5, null, true, () => r * 0.4);
      if (bossEvent !== null) {
        expect(bossEvent).not.toBe('clockwork_patrol');
      }
    }

    // 重置状态保留 pityReady 与 lastEventId
    const ev = createInitialArenaEventState();
    ev.pityReady = true;
    ev.lastEventId = 'can_airdrop';
    resetArenaEventForWave(ev, 3, 'endless');
    expect(ev.pityReady).toBe(true);
    expect(ev.lastEventId).toBe('can_airdrop');
    expect(ev.rolledThisWave).toBe(false);
    expect(ev.rollDelayTimer).toBeGreaterThan(0);

    // 每日空投序列保底至少 2 罐
    const kinds = buildAirdropKinds(2, () => 0.99);
    expect(kinds.length).toBe(5);
    expect(kinds.filter((k) => k === 'can').length).toBeGreaterThanOrEqual(2);
    expect(buildPatrolSpawnList(4).some((s) => s.kind === 'elite_mouse')).toBe(true);
    expect(buildPatrolSpawnList(2).every((s) => s.kind === 'mouse')).toBe(true);
  });

  it('空投坐标安全避开障碍物并严格留在可走地板内', () => {
    const state = createGameState();
    startNewGame(state, 'haru');
    for (let i = 0; i < 20; i++) {
      const v = i / 20;
      const pos = pickSafeAirdropPosition(state.obstacles, () => v);
      expect(pos.x).toBeGreaterThanOrEqual(ARENA_BOUNDS.left + 20);
      expect(pos.x).toBeLessThanOrEqual(ARENA_BOUNDS.right - 20);
      expect(pos.y).toBeGreaterThanOrEqual(ARENA_BOUNDS.top + 20);
      expect(pos.y).toBeLessThanOrEqual(ARENA_BOUNDS.bottom - 20);
      for (const obs of state.obstacles) {
        const hit = Math.abs(pos.x - obs.x) < obs.halfW + 18 && Math.abs(pos.y - obs.y) < obs.halfH + 16;
        expect(hit).toBe(false);
      }
    }
  });
});

describe('竞技场随机小事件模拟层行为（v0.29）', () => {
  it('招式道场严禁触发随机事件，且 W1 常规战斗保持静默', () => {
    const dojo = createGameState();
    startTrainingDojo(dojo, 'haru');
    expect(triggerArenaEvent(dojo, 'can_airdrop')).toBe(false);
    expect(dojo.arenaEvent.activeId).toBeNull();

    const state = createGameState();
    startNewGame(state, 'haru');
    expect(state.arenaEvent.rolledThisWave).toBe(true);
    for (let i = 0; i < 240; i++) {
      tickGame(state, createEmptyInput(), DT);
    }
    expect(state.arenaEvent.triggeredCount).toBe(0);
  });

  it('罐头空投雨：降落伞飘落并在落地后生成真实 Pickup 与至少 2 罐补给', () => {
    const state = createGameState();
    startNewGame(state, 'haru');
    state.wave = 2;
    state.waveState = 'fighting';
    state.enemies = [spawnEnemy(state, 'mouse', { x: 400, y: 200 })];

    expect(triggerArenaEvent(state, 'can_airdrop')).toBe(true);
    expect(state.arenaEvent.activeId).toBe('can_airdrop');
    expect(state.arenaEvent.airdrops.length).toBe(1);
    expect(state.arenaEvent.airdrops[0].altitude).toBe(EVENT_AIRDROP_ALTITUDE);

    const prevCount = state.pickups.length;
    // 推进 9 秒，确保所有空投补给投放并落地
    for (let i = 0; i < 540; i++) {
      // 避免猫误吃掉落物，移到左下角远处原地不动
      state.player.x = 40;
      state.player.y = 220;
      state.enemies[0].x = 420;
      state.enemies[0].y = 90;
      state.enemies[0].behavior = 'chase';
      tickGame(state, createEmptyInput(), DT);
    }
    expect(state.arenaEvent.activeId).toBeNull();
    expect(state.arenaEvent.airdrops.length).toBe(0);
    expect(state.arenaEvent.completedCount).toBe(1);
    const gainedPickups = state.pickups.slice(prevCount);
    expect(gainedPickups.length).toBeGreaterThanOrEqual(5);
    expect(gainedPickups.filter((p) => p.kind === 'can').length).toBeGreaterThanOrEqual(2);
  });

  it('黄金猫薄荷狂欢：赋予狂暴加速、+25% 得分倍率与双株猫薄荷投放', () => {
    const state = createGameState();
    startNewGame(state, 'chuyi');
    state.wave = 2;
    state.waveState = 'fighting';
    state.enemies = [spawnEnemy(state, 'mouse', { x: 400, y: 200 })];

    const scoreBefore = state.score;
    expect(triggerArenaEvent(state, 'golden_catnip')).toBe(true);
    expect(isGoldenCatnipActive(state.arenaEvent)).toBe(true);
    expect(getArenaEventScoreMult(state.arenaEvent)).toBeCloseTo(EVENT_GOLDEN_CATNIP_SCORE_MULT, 4);
    expect(getArenaEventSpeedMult(state.arenaEvent)).toBeCloseTo(EVENT_GOLDEN_CATNIP_SPEED_MULT, 4);
    expect(state.player.catnipTimer).toBeGreaterThanOrEqual(2.5);
    expect(state.pickups.filter((p) => p.kind === 'catnip').length).toBe(2);

    // 击杀一只鼠验证 1.25× 得分加成生效
    const mouse = state.enemies[0];
    const expectedScore = Math.round(mouse.scoreValue * EVENT_GOLDEN_CATNIP_SCORE_MULT);
    mouse.hp = 1;
    mouse.burnTimer = 0.6;
    mouse.burnTickTimer = 0.01;
    mouse.burnDamage = 5;
    tickGame(state, createEmptyInput(), DT);
    expect(state.score - scoreBefore).toBe(expectedScore);
  });

  it('突袭发条巡逻队：限时全歼发放截击大奖，且每日种子同日触发序列完全一致', () => {
    const state = createGameState();
    startNewGame(state, 'haru');
    state.wave = 3;
    state.waveState = 'fighting';
    // 保留一名非巡逻敌人确保不提前清波
    state.enemies = [spawnEnemy(state, 'yarn', { x: 420, y: 80 })];

    expect(triggerArenaEvent(state, 'clockwork_patrol')).toBe(true);
    expect(state.arenaEvent.patrolTotal).toBe(4);
    expect(state.arenaEvent.patrolEnemyIds.length).toBe(4);

    const scoreBefore = state.score;
    const cansBefore = state.meta.cans;
    // 模拟玩家击破全部 4 只巡逻队发条鼠
    state.enemies = state.enemies.filter((e) => !state.arenaEvent.patrolEnemyIds.includes(e.id));
    tickGame(state, createEmptyInput(), DT);

    expect(state.arenaEvent.activeId).toBeNull();
    expect(state.arenaEvent.completedCount).toBe(1);
    expect(state.score - scoreBefore).toBe(EVENT_PATROL_CLEAR_SCORE);
    expect(state.meta.cans - cansBefore).toBe(EVENT_PATROL_CLEAR_CANS);
    expect(state.pickups.some((p) => p.kind === 'can')).toBe(true);

    // 验证每日挑战同种子确定性（相同的 RNG 流产生完全相同的事件结果）
    const makeDailyAtW2 = () => {
      const s = createGameState();
      selectStartMode(s, 'daily');
      startNewGame(s, 'haru');
      s.wave = 2;
      s.waveState = 'fighting';
      s.enemies = [spawnEnemy(s, 'mouse', { x: 400, y: 200 })];
      resetArenaEventForWave(s.arenaEvent, 2, 'daily');
      s.arenaEvent.rollDelayTimer = 0.05;
      s.arenaEvent.pityReady = true;
      for (let i = 0; i < 6; i++) {
        tickGame(s, createEmptyInput(), DT);
      }
      return s.arenaEvent.activeId;
    };
    const evA = makeDailyAtW2();
    const evB = makeDailyAtW2();
    expect(evA).not.toBeNull();
    expect(evA).toBe(evB);
  });
});

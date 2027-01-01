import { describe, expect, it } from 'vitest';
import {
  COMPANION_CHUYI_MAX_RANGE,
  COMPANION_CHUYI_MIN_RANGE,
  COMPANION_GUARD_PLAYER_DR,
  computeCompanionSyncMods,
  createInitialCompanionState,
  detectCompanionThreat,
  findCompanionTarget,
  getCompanionGuardPlayerReduction,
  getNextCompanionCommand,
  normalizeCompanionCommand,
  normalizeCompanionEnabled,
  TANDEM_MAX_SYNC_STACKS,
} from '../src/game/companion-ai';
import {
  castDuoUlt,
  createEmptyInput,
  createGameState,
  cycleCompanionCommand,
  setCompanionAiEnabled,
  setCompanionCommand,
  spawnEnemy,
  startNewGame,
  startTrainingDojo,
  tickGame,
  toggleCompanionAi,
  triggerCatSwap,
} from '../src/game/simulation';

/** 推进固定步长若干秒 */
function stepSeconds(state: ReturnType<typeof createGameState>, seconds: number): void {
  const frames = Math.round(seconds * 60);
  const input = createEmptyInput();
  for (let i = 0; i < frames; i++) {
    tickGame(state, input, 1 / 60);
  }
}

describe('智能猫咪 AI 援护跟随伙伴（实验开关 v0.24）', () => {
  it('默认关闭且保持单猫零漂移；持久化值归一化准确', () => {
    expect(normalizeCompanionEnabled(null)).toBe(false);
    expect(normalizeCompanionEnabled('0')).toBe(false);
    expect(normalizeCompanionEnabled('false')).toBe(false);
    expect(normalizeCompanionEnabled(false)).toBe(false);
    expect(normalizeCompanionEnabled('1')).toBe(true);
    expect(normalizeCompanionEnabled('true')).toBe(true);
    expect(normalizeCompanionEnabled(true)).toBe(true);

    const state = createGameState(undefined, 24001);
    expect(state.companion.enabled).toBe(false);
    expect(state.companion.active).toBe(false);

    startNewGame(state, 'haru');
    expect(state.companion.active).toBe(false);
    stepSeconds(state, 1.0);
    expect(state.runStats.damageByCat.chuyi).toBe(0);

    const c = createInitialCompanionState('chuyi', true);
    expect(c.catId).toBe('haru');
    expect(c.enabled).toBe(true);
  });

  it('开启后实时召唤另一只猫咪入场并可随时退场休整', () => {
    const state = createGameState(undefined, 24002);
    startNewGame(state, 'haru');
    expect(state.companion.active).toBe(false);

    expect(toggleCompanionAi(state)).toBe(true);
    expect(state.companion.active).toBe(true);
    expect(state.companion.catId).toBe('chuyi');
    expect(state.bannerText).toContain('Chuyi');

    // 再开局应保留实验开关偏好
    startNewGame(state, 'chuyi');
    expect(state.companion.enabled).toBe(true);
    expect(state.companion.active).toBe(true);
    expect(state.companion.catId).toBe('haru');

    expect(setCompanionAiEnabled(state, false)).toBe(false);
    expect(state.companion.active).toBe(false);
    expect(state.bannerText).toContain('退场');
  });

  it('Chuyi AI 保持中距风筝发射星火/微吼波，Haru AI 贴身护主挥爪/护卫拍并精确归属伤害', () => {
    // 场景 1：主猫 Haru，Chuyi AI 远距输出
    const s1 = createGameState(undefined, 24003);
    setCompanionAiEnabled(s1, true);
    startNewGame(s1, 'haru');
    s1.waveState = 'fighting';
    s1.pendingSpawns = [];
    s1.companion.assistCooldown = 0;
    const dummyTarget = spawnEnemy(s1, 'robovac', { x: 320, y: 160 });
    dummyTarget.hp = 600;
    dummyTarget.maxHp = 600;
    dummyTarget.attackCooldown = 99;
    s1.player.x = 180;
    s1.player.y = 160;
    s1.companion.x = 240;
    s1.companion.y = 160;
    const startSynergy1 = s1.player.synergy;

    stepSeconds(s1, 1.5);
    expect(s1.runStats.damageByCat.chuyi).toBeGreaterThan(0);
    expect(s1.player.synergy).toBeGreaterThan(startSynergy1);
    const d1 = Math.hypot(dummyTarget.x - s1.companion.x, dummyTarget.y - s1.companion.y);
    expect(d1).toBeGreaterThanOrEqual(COMPANION_CHUYI_MIN_RANGE - 32);
    expect(d1).toBeLessThanOrEqual(COMPANION_CHUYI_MAX_RANGE + 115);

    // 场景 2：主猫 Chuyi，Haru AI 贴身护主近战与护卫拍
    const s2 = createGameState(undefined, 24004);
    setCompanionAiEnabled(s2, true);
    startNewGame(s2, 'chuyi');
    s2.waveState = 'fighting';
    s2.pendingSpawns = [];
    s2.companion.assistCooldown = 0;
    const nearMob = spawnEnemy(s2, 'mouse', { x: 256, y: 160 });
    nearMob.hp = 500;
    nearMob.maxHp = 500;
    nearMob.attackCooldown = 99;
    s2.player.x = 230;
    s2.player.y = 160;
    s2.companion.x = 240;
    s2.companion.y = 160;

    stepSeconds(s2, 1.2);
    expect(s2.runStats.damageByCat.haru).toBeGreaterThan(0);
    expect(s2.companion.assistCooldown).toBeGreaterThan(0);
  });

  it('危险预警探测可识别电球、Boss 重砸圈与扫地机冲刺轨道并触发闪避', () => {
    const state = createGameState(undefined, 24005);
    setCompanionAiEnabled(state, true);
    startNewGame(state, 'haru');
    state.waveState = 'fighting';
    state.pendingSpawns = [];

    // 迎面飞来的静电电球
    state.enemyOrbs.push({
      id: 9001,
      kind: 'static_orb',
      x: state.companion.x - 28,
      y: state.companion.y,
      vx: 110,
      vy: 0,
      radius: 5,
      damage: 10,
      life: 2,
      maxLife: 2,
    });
    const orbThreat = detectCompanionThreat(state.companion, state.enemies, state.enemyOrbs);
    expect(orbThreat).not.toBeNull();

    // Boss 红圈重砸威胁
    const boss = spawnEnemy(state, 'boss_robovac', { x: 300, y: 160 });
    boss.behavior = 'windup';
    boss.bossPattern = 'slam';
    boss.bossSlamTargetX = state.companion.x;
    boss.bossSlamTargetY = state.companion.y;
    boss.bossSlamRadius = 46;
    const slamThreat = detectCompanionThreat(state.companion, state.enemies, []);
    expect(slamThreat).not.toBeNull();

    // 模拟推进：AI 伙伴自动进入 dodge 无敌态避险
    stepSeconds(state, 0.1);
    expect(state.companion.dodgeCooldown).toBeGreaterThan(0);
  });

  it('无缝换猫互换站位；伙伴力竭绝不触发战败且可由 [F] 羁绊唤醒或过波复活；道场零污染', () => {
    const state = createGameState(undefined, 24006);
    setCompanionAiEnabled(state, true);
    startNewGame(state, 'haru');
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.player.x = 140;
    state.player.y = 130;
    state.companion.x = 340;
    state.companion.y = 200;

    expect(triggerCatSwap(state, false)).toBe(true);
    expect(state.player.activeCat).toBe('chuyi');
    expect(state.companion.catId).toBe('haru');
    expect(Math.round(state.player.x)).toBe(340);
    expect(Math.round(state.player.y)).toBe(200);
    expect(Math.round(state.companion.x)).toBe(140);
    expect(Math.round(state.companion.y)).toBe(130);

    // 保留一只远离双方的小鼠防止空场立刻触发过波自动复活，验证力竭后保持 resting 且不判负
    const keepWaveAlive = spawnEnemy(state, 'mouse', { x: 430, y: 220 });
    keepWaveAlive.attackCooldown = 99;
    // 伙伴生命降至极低且闪避冷却中，被敌球击中 -> 进入 resting，绝不 gameover
    state.player.roster.haru.hp = 1;
    state.companion.invulnTimer = 0;
    state.companion.dodgeTimer = 0;
    state.companion.dodgeCooldown = 99;
    state.enemyOrbs.push({
      id: 9500,
      kind: 'plasma_orb',
      x: state.companion.x,
      y: state.companion.y - 2,
      vx: 0,
      vy: 0,
      radius: 8,
      damage: 40,
      life: 1,
      maxLife: 1,
    });
    stepSeconds(state, 0.05);
    expect(state.phase).toBe('playing');
    expect(state.player.roster.haru.fainted).toBe(true);
    expect(state.companion.tactic).toBe('resting');

    // [F] 羁绊唤醒复活伙伴
    state.player.synergy = state.player.maxSynergy;
    expect(castDuoUlt(state)).toBe(true);
    expect(state.player.roster.haru.fainted).toBe(false);
    expect(state.player.roster.haru.hp).toBeGreaterThan(0);

    // 训练道场中 AI 伙伴协同打桩且不污染最高分/历史/成就
    const bestBefore = state.highScore.bestScore;
    const histBefore = state.battleHistory.length;
    startTrainingDojo(state, 'haru');
    expect(state.companion.active).toBe(true);
    stepSeconds(state, 1.4);
    expect(state.training.sessionHits).toBeGreaterThan(0);
    expect(state.score).toBe(0);
    expect(state.highScore.bestScore).toBe(bestBefore);
    expect(state.battleHistory.length).toBe(histBefore);
  });

  it('三档战术指令归一化、防抖轮换、跨局保留与未开启提示', () => {
    expect(normalizeCompanionCommand(null)).toBe('guard');
    expect(normalizeCompanionCommand('invalid')).toBe('guard');
    expect(normalizeCompanionCommand('assault')).toBe('assault');
    expect(normalizeCompanionCommand('kite')).toBe('kite');
    expect(getNextCompanionCommand('guard')).toBe('assault');
    expect(getNextCompanionCommand('assault')).toBe('kite');
    expect(getNextCompanionCommand('kite')).toBe('guard');

    const state = createGameState(undefined, 25001);
    startNewGame(state, 'haru');
    // 未开启 AI 协战时按 [G] 仅提示，不修改战术
    expect(cycleCompanionCommand(state)).toBe('guard');
    expect(state.bannerText).toContain('AI 协战');

    setCompanionAiEnabled(state, true);
    expect(cycleCompanionCommand(state)).toBe('assault');
    expect(state.companion.commandBannerTimer).toBeGreaterThan(0);
    expect(state.audioEvents.some((ev) => ev.type === 'command_switch')).toBe(true);
    // 防抖窗口内连续触发应忽略
    expect(cycleCompanionCommand(state)).toBe('assault');

    stepSeconds(state, 0.2);
    expect(cycleCompanionCommand(state)).toBe('kite');
    stepSeconds(state, 0.2);
    expect(cycleCompanionCommand(state)).toBe('guard');

    // 预设突袭后开新局与进道场均保留战术偏好
    setCompanionCommand(state, 'assault', false);
    startNewGame(state, 'chuyi');
    expect(state.companion.command).toBe('assault');
    startTrainingDojo(state, 'haru');
    expect(state.companion.command).toBe('assault');
  });

  it('战术指令差异化：突袭锁定 Boss、护主减伤光环与风筝灵敏预警', () => {
    const state = createGameState(undefined, 25002);
    setCompanionAiEnabled(state, true);
    startNewGame(state, 'chuyi');
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.player.x = 120;
    state.player.y = 160;
    state.companion.x = 150;
    state.companion.y = 160;

    const nearMouse = spawnEnemy(state, 'mouse', { x: 168, y: 160 });
    nearMouse.attackCooldown = 99;
    const farBoss = spawnEnemy(state, 'boss_robovac', { x: 350, y: 160 });
    farBoss.attackCooldown = 99;

    // 护主：优先拦截主猫近身小鼠，并提供 12% 减伤光环
    setCompanionCommand(state, 'guard', false);
    const guardTarget = findCompanionTarget(state.companion, state.player, state.enemies, [], false);
    expect(guardTarget?.id).toBe(nearMouse.id);
    expect(getCompanionGuardPlayerReduction(state.companion, state.player, false)).toBe(COMPANION_GUARD_PLAYER_DR);

    // 离远后护卫光环自动失效
    state.companion.x = 310;
    expect(getCompanionGuardPlayerReduction(state.companion, state.player, false)).toBe(0);

    // 突袭：优先追猎远端 Boss 并关闭护卫减伤
    setCompanionCommand(state, 'assault', false);
    state.companion.x = 150;
    const assaultTarget = findCompanionTarget(state.companion, state.player, state.enemies, [], false);
    expect(assaultTarget?.id).toBe(farBoss.id);
    expect(getCompanionGuardPlayerReduction(state.companion, state.player, false)).toBe(0);

    // 风筝：对更远处飞来的电球即刻响应预警
    const distantOrb = {
      id: 9901,
      kind: 'static_orb' as const,
      x: state.companion.x - 53,
      y: state.companion.y,
      vx: 110,
      vy: 0,
      radius: 5,
      damage: 10,
      life: 2,
      maxLife: 2,
    };
    setCompanionCommand(state, 'guard', false);
    expect(detectCompanionThreat(state.companion, [], [distantOrb])).toBeNull();
    setCompanionCommand(state, 'kite', false);
    expect(detectCompanionThreat(state.companion, [], [distantOrb])).not.toBeNull();

    // 验证护主近身减伤实际作用于玩家受击
    setCompanionCommand(state, 'guard', false);
    const hpBefore = state.player.roster.chuyi.hp;
    state.player.invulnTimer = 0;
    state.player.shieldCharges = 0;
    state.enemyOrbs.push({
      id: 9902,
      kind: 'static_orb',
      x: state.player.x,
      y: state.player.y,
      vx: 0,
      vy: 0,
      radius: 8,
      damage: 25,
      life: 1,
      maxLife: 1,
    });
    stepSeconds(state, 0.05);
    expect(hpBefore - state.player.roster.chuyi.hp).toBe(Math.round(25 * (1 - COMPANION_GUARD_PLAYER_DR)));
  });

  it('双猫交替命中触发「默契连携」叠满 3 层心意相通并强化协同/移速/伤害', () => {
    const sync0 = computeCompanionSyncMods(0);
    const sync3 = computeCompanionSyncMods(TANDEM_MAX_SYNC_STACKS);
    expect(sync0.inSync).toBe(false);
    expect(sync3.inSync).toBe(true);
    expect(sync3.companionDmgMult).toBeGreaterThan(sync0.companionDmgMult);
    expect(sync3.playerSpeedMult).toBeGreaterThan(sync0.playerSpeedMult);
    expect(sync3.synergyGainMult).toBeGreaterThan(sync0.synergyGainMult);

    const state = createGameState(undefined, 25003);
    setCompanionAiEnabled(state, true);
    setCompanionCommand(state, 'assault', false);
    startNewGame(state, 'haru');
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    const target = spawnEnemy(state, 'robovac', { x: 255, y: 160 });
    target.hp = 800;
    target.maxHp = 800;
    target.attackCooldown = 99;
    state.player.x = 228;
    state.player.y = 160;
    state.player.aimAngle = 0;
    state.companion.x = 305;
    state.companion.y = 160;

    // 连续数秒：主猫挥爪 + AI Chuyi 射击共同命中同一靶子，应触发默契连携与心意相通粒子
    const input = createEmptyInput();
    input.hasAim = true;
    input.aimX = 255;
    input.aimY = 160;
    for (let i = 0; i < 180; i++) {
      input.attackPressed = i % 18 === 0;
      input.attackHeld = true;
      tickGame(state, input, 1 / 60);
    }

    expect(state.companion.tandemCount).toBeGreaterThan(0);
    expect(state.runStats.tandemStrikes ?? 0).toBe(state.companion.tandemCount);
    expect(state.companion.syncStacks).toBeGreaterThanOrEqual(1);
    expect(state.runStats.damageByCat.haru).toBeGreaterThan(0);
    expect(state.runStats.damageByCat.chuyi).toBeGreaterThan(0);

    // 默契计时归零后层数自然衰减至 0
    state.companion.syncTimer = 0.01;
    state.enemies = [];
    stepSeconds(state, 0.05);
    expect(state.companion.syncStacks).toBe(0);
  });
});

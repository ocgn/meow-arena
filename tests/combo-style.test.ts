import { describe, expect, it } from 'vitest';
import {
  clearActiveComboRank,
  claimComboMilestonesForRank,
  COMBO_CHALLENGE_REWARDS,
  COMBO_EXPIRE_TIME,
  COMBO_RANK_DEFS,
  COMBO_RANK_ORDER,
  createInitialComboStyleState,
  DASH_CANCEL_AIR_COOLDOWN_REFUND,
  DASH_CANCEL_COOLDOWN_REFUND,
  DASH_CANCEL_DAMAGE_MULT,
  DASH_CANCEL_FOLLOW_WINDOW,
  DASH_CANCEL_WINDOW,
  formatComboRankBanner,
  getComboRankDef,
  getComboRankIndex,
  getComboRankProgress,
  getDashCancelLabel,
  resolveComboRank,
  tickComboStyleTimers,
  updateComboStyleRank,
} from '../src/game/combo-style';
import { CAT_CONFIGS } from '../src/game/characters';
import {
  createEmptyInput,
  createGameState,
  resetTrainingDojo,
  startNewGame,
  startTrainingDojo,
  tickGame,
  toggleCoopMode,
} from '../src/game/simulation';

/** 推进固定步长模拟多帧 */
function stepFrames(
  state: ReturnType<typeof createGameState>,
  input: ReturnType<typeof createEmptyInput>,
  frames: number,
  dt = 1 / 60,
  p2Input?: ReturnType<typeof createEmptyInput>,
): void {
  for (let i = 0; i < frames; i++) {
    tickGame(state, input, dt, p2Input);
  }
}

/** 生成一名贴身静止靶怪（关闭索敌冲刺方便精准测伤与取消拍） */
function spawnDummyTarget(state: ReturnType<typeof createGameState>, x: number, y: number): void {
  state.enemies = [
    {
      id: state.nextEntityId++,
      kind: 'mouse',
      x,
      y,
      vx: 0,
      vy: 0,
      radius: 10,
      hp: 5000,
      maxHp: 5000,
      speed: 0,
      damage: 0,
      scoreValue: 100,
      facing: -1,
      behavior: 'recover',
      behaviorTimer: 99,
      dashDirX: -1,
      dashDirY: 0,
      animTime: 0,
      flashTimer: 0,
      stunTimer: 99,
      attackCooldown: 99,
      telegraphAngle: 0,
      isElite: false,
      eliteDashCount: 0,
      isBoss: false,
      bossPhase: 1,
      bossPattern: 'none',
      bossCycleStep: 0,
      bossName: '',
      bossSubtitle: '',
      bossLaserAngle: 0,
      bossSlamTargetX: 0,
      bossSlamTargetY: 0,
      bossSlamRadius: 0,
      bossLaserHitCd: 0,
      bossStrikeTargets: [],
      bossVolleyTimer: 0,
      bossVolleyStep: 0,
      bossChainEndX: 0,
      bossChainEndY: 0,
      bossChainCount: 0,
      frostTimer: 0,
      frostRatio: 0,
      burnTimer: 0,
      burnTickTimer: 0,
      burnDamage: 0,
      meltCooldown: 0,
    },
  ];
}

describe('连击评级（C→B→A→S→SS→喵星传说）纯逻辑', () => {
  it('阈值映射、升阶检测、进度计算与峰值保留准确无误', () => {
    expect([...COMBO_RANK_ORDER]).toEqual(['C', 'B', 'A', 'S', 'SS', 'legend']);
    expect(resolveComboRank(0)).toBe('none');
    expect(resolveComboRank(2)).toBe('none');
    expect(resolveComboRank(3)).toBe('C');
    expect(resolveComboRank(7)).toBe('C');
    expect(resolveComboRank(8)).toBe('B');
    expect(resolveComboRank(15)).toBe('A');
    expect(resolveComboRank(25)).toBe('S');
    expect(resolveComboRank(40)).toBe('SS');
    expect(resolveComboRank(60)).toBe('legend');
    expect(resolveComboRank(120)).toBe('legend');

    expect(getComboRankDef('none')).toBeNull();
    expect(getComboRankDef('legend')?.title).toBe('喵星传说');
    expect(formatComboRankBanner('legend')).toBe('★ 喵星传说!');
    expect(formatComboRankBanner('S')).toBe('S 锋芒毕露!');
    expect(getDashCancelLabel('haru', true)).toBe('凌空取消!');
    expect(getDashCancelLabel('haru', false)).toBe('取消拍!');
    expect(getDashCancelLabel('chuyi', false)).toBe('疾影取消!');
    expect(getDashCancelLabel('chuyi', true)).toBe('星跃取消!');

    const mid = getComboRankProgress(11);
    expect(mid.currentRank).toBe('B');
    expect(mid.nextRank).toBe('A');
    expect(mid.nextThreshold).toBe(15);
    expect(mid.progress).toBeCloseTo((11 - 8) / (15 - 8), 5);
    expect(getComboRankProgress(65).progress).toBe(1);
    expect(getComboRankProgress(65).nextRank).toBeNull();

    const style = createInitialComboStyleState();
    const r1 = updateComboStyleRank(style, 3);
    expect(r1.rankedUp).toBe(true);
    expect(r1.prevRank).toBe('none');
    expect(r1.nextRank).toBe('C');
    expect(style.rankPopTimer).toBeGreaterThan(0);

    const r2 = updateComboStyleRank(style, 26);
    expect(r2.rankedUp).toBe(true);
    expect(r2.nextRank).toBe('S');
    expect(style.peakRank).toBe('S');
    expect(style.rankHighlightTimer).toBeGreaterThan(0);

    // 断连后清空当前评级与动画计时，但保留本局最高评级
    clearActiveComboRank(style);
    expect(style.rank).toBe('none');
    expect(style.rankPopTimer).toBe(0);
    expect(style.peakRank).toBe('S');

    // 重新爬到 B 不应覆盖更高峰值 S，也不会把 A 级以下视作错误顺序
    const r3 = updateComboStyleRank(style, 10);
    expect(r3.rankedUp).toBe(true);
    expect(getComboRankIndex(style.peakRank)).toBe(getComboRankIndex('S'));

    tickComboStyleTimers(style, 1.0);
    expect(style.rankPopTimer).toBe(0);

    // 确认分数与协同倍率严格单调非降
    let prevScore = 0;
    let prevSyn = 0;
    for (const id of COMBO_RANK_ORDER) {
      expect(COMBO_RANK_DEFS[id].scoreMult).toBeGreaterThanOrEqual(prevScore);
      expect(COMBO_RANK_DEFS[id].synergyGainMult).toBeGreaterThanOrEqual(prevSyn);
      prevScore = COMBO_RANK_DEFS[id].scoreMult;
      prevSyn = COMBO_RANK_DEFS[id].synergyGainMult;
    }
  });
});

describe('冲刺取消拍与局内连击评级模拟层集成', () => {
  it('命中后摇闪避触发冲刺取消拍，保留段位、返还冷却并强化下一段追击', () => {
    const state = createGameState(undefined, 123456);
    startNewGame(state, 'haru');
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.player.x = 220;
    state.player.y = 160;
    state.player.aimAngle = 0;
    state.player.facing = 1;
    // 放置在近战射程（34px）内但避开身体接触判定（20px）
    spawnDummyTarget(state, 246, 160);

    const idle = createEmptyInput();
    idle.hasAim = true;
    idle.aimX = 256;
    idle.aimY = 160;

    // 发起第 1 段攻击并推进到命中后摇（attackHitDone === true）
    const atk = { ...idle, attackPressed: true };
    tickGame(state, atk, 1 / 60);
    for (let i = 0; i < 12 && !state.player.attackHitDone; i++) {
      tickGame(state, idle, 1 / 60);
    }
    expect(state.player.attackHitDone).toBe(true);
    expect(state.player.attackTimer).toBeGreaterThan(0);
    expect(state.player.comboStep).toBe(1);
    const dmgBefore = 5000 - state.enemies[0].hp;
    expect(dmgBefore).toBeGreaterThan(0);

    // 清理上一阶段音效方便断言
    state.audioEvents.length = 0;

    // 等待极短命中顿帧（hitstop）结束后按下闪避 -> 触发冲刺取消拍！
    for (let i = 0; i < 6 && state.hitstopTimer > 0; i++) {
      tickGame(state, idle, 1 / 60);
    }
    const dodge = { ...idle, dodgePressed: true };
    tickGame(state, dodge, 1 / 60);
    expect(state.comboStyle.dashCancelCount).toBe(1);
    expect(state.player.dashCancelTimer).toBeCloseTo(DASH_CANCEL_WINDOW, 4);
    expect(state.player.comboStep).toBe(1);
    expect(state.player.comboWindowTimer).toBeGreaterThanOrEqual(DASH_CANCEL_FOLLOW_WINDOW - 0.02);
    expect(state.player.dodgeCooldown).toBeCloseTo(
      CAT_CONFIGS.haru.dodgeCooldown * (1 - DASH_CANCEL_COOLDOWN_REFUND),
      3,
    );
    expect(state.audioEvents.some((e) => e.type === 'dash_cancel')).toBe(true);
    expect(state.particles.some((pt) => pt.kind === 'dash_cancel_ring')).toBe(true);

    // 闪避结束后立刻跟进攻击，自动接第 2 段并享受 +22% 节拍追击伤害与额外连击
    // 先将玩家固定在射程内并避免闪避滑出射程（敌方仍位于身体接触外）
    state.player.x = 220;
    state.player.y = 160;
    state.player.dodgeTimer = 0;
    state.player.vx = 0;
    state.player.vy = 0;
    state.enemies[0].x = 248;
    state.enemies[0].y = 160;
    state.enemies[0].vx = 0;
    state.enemies[0].vy = 0;
    state.enemies[0].hp = 5000;
    const comboBeforeFollow = state.combo;
    tickGame(state, atk, 1 / 60);
    expect(state.player.comboStep).toBe(2);
    expect(state.player.attackCancelBoost).toBe(true);
    expect(state.player.dashCancelTimer).toBe(0);

    for (let i = 0; i < 15 && state.enemies[0].hp === 5000; i++) {
      tickGame(state, idle, 1 / 60);
    }
    const followDmg = 5000 - state.enemies[0].hp;
    expect(followDmg).toBeGreaterThanOrEqual(
      Math.round(CAT_CONFIGS.haru.comboDamage[1] * DASH_CANCEL_DAMAGE_MULT),
    );
    expect(state.comboStyle.dashCancelBoostHits).toBe(1);
    expect(state.combo).toBeGreaterThanOrEqual(comboBeforeFollow + 2);
  });

  it('Haru 三段双黑后爪蹬踢后摇取消触发「凌空取消!」并获得 32% 冷却返还', () => {
    const state = createGameState(undefined, 9876);
    startNewGame(state, 'haru');
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.player.comboStep = 3;
    state.player.attackDuration = 0.34;
    state.player.attackTimer = 0.14;
    state.player.attackHitDone = true;
    state.player.dodgeCooldown = 0;

    const dodge = createEmptyInput();
    dodge.dodgePressed = true;
    tickGame(state, dodge, 1 / 60);

    expect(state.player.dodgeCooldown).toBeCloseTo(
      CAT_CONFIGS.haru.dodgeCooldown * (1 - DASH_CANCEL_AIR_COOLDOWN_REFUND),
      3,
    );
    expect(state.floatingTexts.some((ft) => ft.text === '凌空取消!')).toBe(true);
    expect(state.comboStyle.dashCancelCount).toBe(1);
  });

  it('连击跨过 60 阶跃至「喵星传说」并在衰减过期后保留 peakRank；双人模式独立维护取消窗', () => {
    const state = createGameState(undefined, 4242);
    startNewGame(state, 'haru');
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.player.x = 220;
    state.player.y = 160;
    state.player.aimAngle = 0;
    state.player.facing = 1;
    spawnDummyTarget(state, 246, 160);

    // 模拟已积攒 59 连击后挥爪命中升至 60 阶「喵星传说」
    state.combo = 59;
    state.comboTimer = COMBO_EXPIRE_TIME;
    updateComboStyleRank(state.comboStyle, 59);
    expect(state.comboStyle.rank).toBe('SS');
    state.audioEvents.length = 0;

    const atk = createEmptyInput();
    atk.hasAim = true;
    atk.aimX = 256;
    atk.aimY = 160;
    atk.attackPressed = true;
    tickGame(state, atk, 1 / 60);
    stepFrames(state, createEmptyInput(), 12, 1 / 60);

    expect(state.combo).toBeGreaterThanOrEqual(60);
    expect(state.comboStyle.rank).toBe('legend');
    expect(state.comboStyle.peakRank).toBe('legend');
    expect(state.comboStyle.claimedMilestones).toEqual(['S', 'SS', 'legend']);
    expect(state.meta.stats.totalComboSRanks).toBe(1);
    expect(state.meta.stats.totalComboSSRanks).toBe(1);
    expect(state.meta.stats.totalComboLegendRanks).toBe(1);
    expect(state.meta.achievements.combo_rank_ss).toBe(true);
    expect(state.meta.achievements.combo_legend).toBe(true);
    expect(state.meta.unlockedToybox).toContain('legend_paw_bell');
    expect(state.score).toBeGreaterThanOrEqual(
      COMBO_CHALLENGE_REWARDS.S.bonusScore +
        COMBO_CHALLENGE_REWARDS.SS.bonusScore +
        COMBO_CHALLENGE_REWARDS.legend.bonusScore,
    );
    expect(state.meta.cans).toBeGreaterThanOrEqual(
      COMBO_CHALLENGE_REWARDS.S.bonusCans +
        COMBO_CHALLENGE_REWARDS.SS.bonusCans +
        COMBO_CHALLENGE_REWARDS.legend.bonusCans,
    );
    expect(state.audioEvents.some((e) => e.type === 'combo_rank_up')).toBe(true);
    expect(state.floatingTexts.some((ft) => ft.text === '★ 喵星传说!')).toBe(true);

    // 将靶怪移至远处保持战斗中（避免清波进 upgrade 暂停连击衰减计时），等待自动断连
    state.enemies[0].x = 430;
    state.enemies[0].y = 220;
    stepFrames(state, createEmptyInput(), Math.ceil((COMBO_EXPIRE_TIME + 0.25) * 60), 1 / 60);
    expect(state.combo).toBe(0);
    expect(state.comboStyle.rank).toBe('none');
    expect(state.comboStyle.peakRank).toBe('legend');
    // 断连后已领取的挑战里程碑不重置，防止同局刷奖
    expect(claimComboMilestonesForRank(state.comboStyle, 'legend')).toEqual([]);

    // 验证训练道场重置会清零 comboStyle
    startTrainingDojo(state, 'chuyi');
    state.comboStyle.peakRank = 'S';
    state.comboStyle.dashCancelCount = 4;
    resetTrainingDojo(state);
    expect(state.comboStyle.peakRank).toBe('none');
    expect(state.comboStyle.dashCancelCount).toBe(0);
    expect(state.comboStyle.claimedMilestones).toEqual([]);

    // 验证双人模式 P2 独立取消拍窗口不覆盖 P1
    toggleCoopMode(state);
    startNewGame(state);
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    expect(state.p2).not.toBeNull();
    state.p2!.comboStep = 1;
    state.p2!.attackTimer = 0.12;
    state.p2!.attackHitDone = true;
    const p2Dodge = createEmptyInput();
    p2Dodge.dodgePressed = true;
    tickGame(state, createEmptyInput(), 1 / 60, p2Dodge);
    expect(state.p2!.dashCancelTimer).toBeGreaterThan(0);
    expect(state.player.dashCancelTimer).toBe(0);
  });

  it('累计 10 次取消拍解锁「取消拍大师」与「传说节拍金铃」；道场严格零污染', () => {
    const state = createGameState(undefined, 9912);
    startNewGame(state, 'haru');
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.meta.stats.totalDashCancels = 9;

    // 常规实战第 10 次取消拍 -> 解锁成就与玩具箱纪念品
    state.player.comboStep = 1;
    state.player.attackTimer = 0.14;
    state.player.attackHitDone = true;
    state.player.dodgeCooldown = 0;
    const dodge = createEmptyInput();
    dodge.dodgePressed = true;
    tickGame(state, dodge, 1 / 60);
    expect(state.meta.stats.totalDashCancels).toBe(10);
    expect(state.meta.achievements.dash_cancel_master).toBe(true);
    expect(state.meta.unlockedToybox).toContain('legend_paw_bell');

    // 招式道场内取消拍严禁增加生涯计数
    startTrainingDojo(state, 'chuyi');
    state.player.comboStep = 1;
    state.player.attackTimer = 0.14;
    state.player.attackHitDone = true;
    state.player.dodgeCooldown = 0;
    tickGame(state, dodge, 1 / 60);
    expect(state.meta.stats.totalDashCancels).toBe(10);
  });

  it('抵达晴雪温泉场景解锁「晴雪温泉巡礼」成就，S 阶累计 3 局解锁「锋芒毕露」', () => {
    const state = createGameState(undefined, 6161);
    state.selectedStartTheme = 'onsen';
    startNewGame(state, 'chuyi');
    expect(state.meta.achievements.onsen_pilgrim).toBe(true);
    expect(state.meta.achievements.combo_rank_s).toBe(false);

    // 模拟前 2 局达成 S 阶挑战，第 3 局达成时应解锁「锋芒毕露」
    state.meta.stats.totalComboSRanks = 2;
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.player.x = 220;
    state.player.y = 160;
    state.player.aimAngle = 0;
    state.player.facing = 1;
    spawnDummyTarget(state, 246, 160);
    state.combo = 24;
    state.comboTimer = COMBO_EXPIRE_TIME;
    updateComboStyleRank(state.comboStyle, 24);
    const atk = createEmptyInput();
    atk.hasAim = true;
    atk.aimX = 256;
    atk.aimY = 160;
    atk.attackPressed = true;
    tickGame(state, atk, 1 / 60);
    stepFrames(state, createEmptyInput(), 12, 1 / 60);
    expect(state.meta.stats.totalComboSRanks).toBe(3);
    expect(state.meta.achievements.combo_rank_s).toBe(true);
  });
});

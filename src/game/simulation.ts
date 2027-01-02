/**
 * 《喵星竞技场（Meow Arena）》核心固定步长模拟引擎
 *
 * 严格与渲染层、DOM、Web Audio 解耦：
 * - 全部状态集中保存在 GameState
 * - 每帧由 tickGame(state, input, dt) 推进
 * - 通过 audioEvents 与 particles/floatingTexts 向表现层输出事件
 */

import {
  ARENA_DECOR,
  ARENA_THEMES,
  buildWaveQueue,
  computeEnemyWaveStats,
  computeWavePacing,
  createInitialObstacles,
  ENEMY_TEMPLATES,
  getThemeForWave,
  replenishBoxes,
  syncThemeObstacles,
  THEME_TRANSITION_DURATION,
} from './arena';
import {
  applyDoubleEliteToQueue,
  computeBossAffixMods,
  formatBossAffixTags,
  normalizeBossAffixes,
  scaleBossWindup,
  toggleBossAffix,
} from './affixes';
import {
  createEmptyLiveDpsState,
  recomputeLiveDps,
  recordLiveDpsDamage,
} from './dps';
import {
  advanceSkitState,
  createInitialSkitState,
  selectBossKoSkitScript,
  selectIntroSkitScript,
  selectVictorySkitScript,
  SKIT_SCRIPTS,
  skipSkitState,
  startSkit,
  stepSkit,
} from './skit';
import {
  createEmptySkitCodex,
  normalizeSkitCodex,
  recordSkitSeen,
  syncSkitCodexFromProgress,
} from './skit-codex';
import {
  ARENA_EVENT_DEFS,
  buildAirdropKinds,
  buildPatrolSpawnList,
  canRollArenaEvent,
  createInitialArenaEventState,
  EVENT_AIRDROP_ALTITUDE,
  EVENT_AIRDROP_FALL_SPEED,
  EVENT_AIRDROP_INTERVAL,
  EVENT_DOUBLE_CLEAR_CANS,
  EVENT_DOUBLE_CLEAR_SCORE,
  EVENT_DOUBLE_CLEAR_SYNERGY,
  EVENT_PATROL_CLEAR_CANS,
  EVENT_PATROL_CLEAR_SCORE,
  EVENT_PATROL_CLEAR_SYNERGY,
  getArenaEventScoreMult,
  getArenaEventSpeedMult,
  hasArenaEventActive,
  isDoubleEventMilestoneWave,
  pickSafeAirdropPosition,
  resetArenaEventForWave,
  rollArenaEventId,
  rollDoubleEventPair,
} from './events';
import {
  applyDualBossToQueue,
  computeEndlessTrialMods,
  createInitialEndlessTrialState,
  DUAL_BOSS_TRIAL_MODS,
  type EndlessTrialConfig,
  formatTourLoopRoman,
  getDualBossSpawnPos,
  normalizeEndlessTrialConfig,
  syncEndlessTrialForWave,
  TOUR_LOOP_AFFIX_DEFS,
} from './endless-trial';
import {
  computeDrizzleFrostParams,
  createInitialWeatherState,
  getWeatherMods,
  markWeatherResonanceTriggered,
  recordTourTheme,
  resetWeatherForEndless,
  rollNextWeather,
  TOUR_COMPLETE_REWARDS,
  WEATHER_DEFS,
  WEATHER_RESONANCE_DEFS,
  WEATHER_RESONANCE_MODS,
  WEATHER_SHIFT_DURATION,
  type WeatherResonanceId,
} from './weather';
import {
  COMPANION_CHUYI_MAX_RANGE,
  COMPANION_COMMAND_DEFS,
  COMPANION_DAMAGE_SCALE,
  COMPANION_HURT_IFRAMES,
  COMPANION_SPEED_SCALE,
  COMPANION_TAKEN_SCALE,
  computeCompanionMoveDir,
  computeCompanionSyncMods,
  createInitialCompanionState,
  detectCompanionThreat,
  findCompanionTarget,
  getCompanionGuardPlayerReduction,
  getNextCompanionCommand,
  placeCompanionBesidePlayer,
  TANDEM_BONUS_RATIO,
  TANDEM_COOLDOWN,
  TANDEM_ENERGY_BONUS,
  TANDEM_MARK_DURATION,
  TANDEM_MAX_SYNC_STACKS,
  TANDEM_MIN_BONUS,
  TANDEM_SYNC_DURATION,
  TANDEM_SYNERGY_BONUS,
} from './companion-ai';
import {
  clearDuoResonance,
  COOP_DUO_DAMAGE_MULT,
  COOP_ENEMY_HP_MULT,
  COOP_REVIVE_HP_RATIO,
  COOP_WAVE_REVIVE_HP_RATIO,
  createEmptyP2Input,
  createInitialCoopState,
  stepCoopProximityRevive,
  submitDuoResonancePress,
  tickDuoResonance,
} from './coop';
import {
  findAutoAimTarget,
  getAutoAimRange,
} from './touch';
import {
  BENCH_REGEN_PER_SEC,
  BULLET_TIME_DURATION,
  BULLET_TIME_ENEMY_SCALE,
  CAT_CONFIGS,
  CATNIP_DURATION,
  CHARGE_AUTO_RELEASE_TIME,
  CHARGE_BASE_DAMAGE,
  CHARGE_MAX_TIME,
  CHARGE_TIER1_TIME,
  COUNTER_CHARGE_WINDOW,
  getPartnerCat,
  PERFECT_DODGE_WINDOW,
  SWAP_COOLDOWN,
  ULT_BASE_DAMAGE,
} from './characters';
import {
  CHUYI_ROAR_MODS,
  computeCometDropTargets,
  DUO_ULT_TIMING,
  formatDuoUltBanner,
  getDuoUltVariantDef,
  HARU_COMET_MODS,
  resolveDuoUltVariant,
} from './duo-ult';
import {
  BOSS_CODEX_DEFS,
  computeCodexBonuses,
  createEmptyBossCodex,
  isBossKind,
  normalizeBossCodex,
  recordBossDefeat,
} from './codex';
import {
  ACHIEVEMENT_DEFS,
  CAN_REWARDS,
  ACCESSORY_DEFS,
  ACCESSORY_ORDER,
  CHUYI_SKIN_ORDER,
  CHUYI_SKINS,
  computeTotalWins,
  countUnlockedAchievements,
  createEmptyEquippedAccessories,
  createEmptyMetaProgress,
  evaluateAchievements,
  getUnlockedTitles,
  HARU_SKIN_ORDER,
  HARU_SKINS,
  isTitleUnlocked,
  NEST_DECOR_ORDER,
  NEST_DECORS,
  normalizeMetaProgress,
  recordEnemyDefeat,
  recordVisitedTheme,
  TITLE_ORDER,
  type TitleProgressSnapshot,
} from './meta';
import {
  circlesOverlap,
  clamp,
  clampToArena,
  isCircleInArc,
  pointToSegmentDist,
  resolveCircleObstacle,
  separateCircles,
} from './collision';
import { nextRand, randRange } from './rng';
import {
  applyDailyClearStreak,
  buildDailyWaveQueue,
  createEmptyDailyRecord,
  getDailyChallengeConfig,
  normalizeDailyRecord,
} from './daily';
import {
  appendBattleHistory,
  BOSS_RUSH_ORDER,
  buildBattleReport,
  buildBossRushQueue,
  createBattleHistoryEntry,
  createEmptyModeRecords,
  createEmptyRunStats,
  GAME_MODE_DEFS,
  getBossRushEffectiveWave,
  normalizeBattleHistory,
  normalizeModeRecords,
} from './modes';
import { isPolaroidFrameUnlocked } from './polaroid';
import {
  evaluateToyboxUnlocks,
  pickAutoDisplayToybox,
  TOYBOX_DEFS,
  toggleToyboxDisplayList,
  type ToyboxItemId,
} from './toybox';
import {
  BOSS_ECHO_EFFECTIVE_WAVE,
  BOSS_ECHO_THEME_MAP,
  createEmptyMicroState,
  getDailyBountyContract,
  getDailyEchoBoss,
  MICRO_CHALLENGE_DEFS,
  normalizeMicroRecords,
  recordMicroChallengeResult,
  type MicroChallengeId,
  type MicroChallengeRecords,
} from './micro-challenges';
import {
  createMilestoneToastState,
  dismissActiveMilestoneToast,
  enqueueAchievementMilestones,
  enqueueMilestonePreview,
  tickMilestoneToasts,
} from './milestone-toast';
import {
  type AccessoryId,
  ARENA_BOUNDS,
  type ArenaEventId,
  type ArenaThemeId,
  type AudioEventType,
  type BattleHistoryEntry,
  type BossAffixId,
  type BossCodexData,
  type BossStrikeTarget,
  type CatId,
  type ChuyiSkinId,
  type DailyChallengeConfig,
  type DailyRecord,
  type DecorYarnBall,
  type DuoUltState,
  type Enemy,
  type EnemyKind,
  type GameMode,
  type GameState,
  type HaruSkinId,
  type HighScoreData,
  type InputState,
  type MetaProgressData,
  type ModeRecords,
  type NestDecorId,
  type Obstacle,
  type PickupKind,
  type PlayerState,
  type PolaroidFrameId,
  type TitleId,
  type TrainingDrillId,
  type TrainingDummy,
  type UpgradeId,
} from './types';
import {
  clearActiveComboRank,
  claimComboMilestonesForRank,
  COMBO_EXPIRE_TIME,
  createInitialComboStyleState,
  DASH_CANCEL_AIR_COOLDOWN_REFUND,
  DASH_CANCEL_BONUS_COMBO,
  DASH_CANCEL_COOLDOWN_REFUND,
  DASH_CANCEL_DAMAGE_MULT,
  DASH_CANCEL_DURATION_MULT,
  DASH_CANCEL_FOLLOW_WINDOW,
  DASH_CANCEL_LUNGE_MULT,
  DASH_CANCEL_WINDOW,
  formatComboRankBanner,
  getComboRankDef,
  getComboRankIndex,
  getDashCancelLabel,
  tickComboStyleTimers,
  updateComboStyleRank,
} from './combo-style';
import {
  buildCustomBossQueue,
  createEmptyCustomRoomState,
  type CustomRoomBadgesData,
  type CustomRoomConfig,
  encodeCustomRoomCode,
  evaluateCustomRoomBadges,
  normalizeCustomRoomBadges,
  normalizeCustomRoomConfig,
} from './custom-room';
import {
  createEmptyTrainingState,
  createTrainingDummies,
  markTrainingDrill,
  recomputeTrainingDps,
  recordTrainingDamage,
  SPARRING_COOLDOWN,
  SPARRING_WINDUP_TIME,
  TRAINING_DRILL_DEFS,
  TRAINING_DRILL_ORDER,
} from './training';
import {
  computeUpgradeMods,
  createEmptyUpgrades,
  getActiveSynergies,
  rollUpgradeChoices,
  type SynergyDef,
  UPGRADE_DEFS,
} from './upgrades';

/** 空输入快照（测试与标题画面默认复用） */
export function createEmptyInput(): InputState {
  return {
    moveX: 0,
    moveY: 0,
    aimX: 300,
    aimY: 160,
    hasAim: false,
    attackPressed: false,
    attackHeld: false,
    chargeHeld: false,
    dodgePressed: false,
    ultPressed: false,
    swapPressed: false,
    duoUltPressed: false,
  };
}

/** 创建初始未激活的双猫合体连携演出状态 */
function createInitialDuoUlt(): DuoUltState {
  return {
    active: false,
    reviveMode: false,
    leadCat: 'haru',
    variant: 'haru_comet',
    timer: 0,
    duration: DUO_ULT_TIMING.normalDuration,
    centerX: 240,
    centerY: 160,
    aimAngle: 0,
    haruX: 212,
    haruY: 160,
    haruJump: 0,
    haruFacing: 1,
    haruAnim: 'idle',
    haruAnimTime: 0,
    chuyiX: 268,
    chuyiY: 160,
    chuyiFacing: -1,
    chuyiAnim: 'idle',
    chuyiAnimTime: 0,
    phaseFlags: 0,
  };
}

/** 创建初始客厅可滚动毛线球 */
function createInitialDecorBall(): DecorYarnBall {
  return {
    x: ARENA_DECOR.yarnProp.x,
    y: ARENA_DECOR.yarnProp.y,
    vx: 0,
    vy: 0,
    radius: 7,
    spin: 0,
  };
}

/** 创建初始角色状态 */
function createInitialPlayer(startCat: CatId): PlayerState {
  const haruCfg = CAT_CONFIGS.haru;
  const chuyiCfg = CAT_CONFIGS.chuyi;
  const activeCfg = CAT_CONFIGS[startCat];
  return {
    activeCat: startCat,
    x: 240,
    y: 160,
    vx: 0,
    vy: 0,
    aimAngle: 0,
    facing: 1,
    radius: activeCfg.radius,
    anim: 'idle',
    animTime: 0,
    comboStep: 0,
    attackTimer: 0,
    attackDuration: 0.22,
    attackHitDone: false,
    comboWindowTimer: 0,
    attackBuffered: false,
    dashCancelTimer: 0,
    attackCancelBoost: false,
    dashCancelChain: 0,
    weatherStepDist: 0,
    weatherStepSide: 1,
    kneadPrintTimer: 0,
    dodgeTimer: 0,
    dodgeCooldown: 0,
    dodgeDirX: 1,
    dodgeDirY: 0,
    dodgeHitIds: [],
    perfectDodgeUsed: false,
    counterChargeTimer: 0,
    chargeActive: false,
    chargeTimer: 0,
    chargeTierNotified: 0,
    chargeAttackTimer: 0,
    chargeAttackDuration: 0.36,
    chargeAttackTier: 0,
    chargeAttackHitDone: false,
    chargeAttackCounter: false,
    ultTimer: 0,
    ultPulseCount: 0,
    invulnTimer: 0,
    hurtTimer: 0,
    flashTimer: 0,
    swapCooldown: 0,
    catnipTimer: 0,
    shieldCharges: 0,
    synergy: 25,
    maxSynergy: 100,
    roster: {
      haru: {
        id: 'haru',
        hp: haruCfg.maxHp,
        maxHp: haruCfg.maxHp,
        energy: 35,
        maxEnergy: haruCfg.maxEnergy,
        fainted: false,
      },
      chuyi: {
        id: 'chuyi',
        hp: chuyiCfg.maxHp,
        maxHp: chuyiCfg.maxHp,
        energy: 35,
        maxEnergy: chuyiCfg.maxEnergy,
        fainted: false,
      },
    },
  };
}

/** 创建双人合作模式下 P2（Chuyi）的独立角色实体，共享 roster 保证 HP/能量/战报单源真理 */
function createCoopP2Player(p1: PlayerState): PlayerState {
  const p2 = createInitialPlayer('chuyi');
  p2.x = clamp(p1.x + 48, ARENA_BOUNDS.left + 20, ARENA_BOUNDS.right - 20);
  p2.y = p1.y;
  p2.facing = -1;
  p2.aimAngle = Math.PI;
  p2.roster = p1.roster;
  return p2;
}

/** 获取当前所有存活的可受击/交互猫咪实体（单人仅返回 [P1]，双人返回存活的 P1/P2） */
function getActiveFighters(state: GameState): PlayerState[] {
  const list: PlayerState[] = [];
  if (!state.player.roster[state.player.activeCat].fainted) {
    list.push(state.player);
  }
  if (state.coop.active && state.p2 && !state.player.roster[state.p2.activeCat].fainted) {
    list.push(state.p2);
  }
  if (list.length === 0) {
    list.push(state.player);
  }
  return list;
}

/** 选取距离指定坐标最近的存活猫咪（供敌人索敌、弹幕瞄准与道场演武木桩复用） */
function getNearestLivingFighter(state: GameState, x: number, y: number): PlayerState {
  const fighters = getActiveFighters(state);
  let best = fighters[0];
  let bestDistSq = (best.x - x) ** 2 + (best.y - y) ** 2;
  for (let i = 1; i < fighters.length; i++) {
    const f = fighters[i];
    const dSq = (f.x - x) ** 2 + (f.y - y) ** 2;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      best = f;
    }
  }
  return best;
}

/** 判断当前双猫「默契连携」是否处于可触发状态（AI 伙伴存活在场，或双人合作双方均存活） */
function isTandemSynergyActive(state: GameState): boolean {
  if (state.coop.active && state.p2) {
    return !state.player.roster.haru.fainted && !state.player.roster.chuyi.fainted;
  }
  return state.companion.active && !state.player.roster[state.companion.catId].fainted;
}

/** 创建全新游戏世界状态（初始位于 title 界面） */
export function createGameState(
  highScore: HighScoreData = { bestScore: 0, bestWave: 0, bestCombo: 0 },
  seed = 20261231,
  bossCodex?: Partial<BossCodexData> | null,
  meta?: Partial<MetaProgressData> | null,
  modeRecords?: Partial<ModeRecords> | null,
  battleHistory?: readonly BattleHistoryEntry[] | null,
  dailyConfig?: DailyChallengeConfig | null,
  dailyRecord?: Partial<DailyRecord> | null,
): GameState {
  let idCounter = 1;
  const normalizedBoss = bossCodex ? normalizeBossCodex(bossCodex) : createEmptyBossCodex();
  const normalizedMeta = meta
    ? normalizeMetaProgress(meta, normalizedBoss, highScore)
    : normalizeMetaProgress(null, normalizedBoss, highScore);
  const normalizedModes = modeRecords ? normalizeModeRecords(modeRecords) : createEmptyModeRecords();
  const normalizedHistory = battleHistory ? normalizeBattleHistory(battleHistory) : [];
  const resolvedDailyConfig = dailyConfig ?? getDailyChallengeConfig('2027-01-01');
  const resolvedDailyRecord = dailyRecord
    ? normalizeDailyRecord(dailyRecord, resolvedDailyConfig.dateKey)
    : { ...createEmptyDailyRecord(), todayDateKey: resolvedDailyConfig.dateKey };
  const initialPlayer = createInitialPlayer('haru');
  const state: GameState = {
    phase: 'title',
    selectedStartCat: 'haru',
    selectedStartTheme: 'living',
    selectedStartMode: 'endless',
    selectedAffixes: [],
    activeAffixes: [],
    mode: 'endless',
    victory: false,
    runDuration: 0,
    pendingUpgradePicks: 0,
    arenaTheme: 'living',
    themeTransitionTimer: 0,
    time: 0,
    player: initialPlayer,
    enemies: [],
    enemyOrbs: [],
    projectiles: [],
    obstacles: createInitialObstacles(() => idCounter++),
    pickups: [],
    particles: [],
    floatingTexts: [],
    audioEvents: [],
    wave: 1,
    waveState: 'intro',
    waveTimer: 1.1,
    pendingSpawns: [],
    spawnTimer: 0,
    score: 0,
    kills: 0,
    perfectDodges: 0,
    combo: 0,
    comboTimer: 0,
    maxCombo: 0,
    comboStyle: createInitialComboStyleState(),
    hitstopTimer: 0,
    bulletTimeTimer: 0,
    shakeTimer: 0,
    shakeMagnitude: 0,
    ultSpotlightTimer: 0,
    duoUlt: createInitialDuoUlt(),
    bannerText: '',
    bannerTimer: 0,
    eliteBannerShownWave: 0,
    upgrades: createEmptyUpgrades(),
    upgradeChoices: [],
    totalUpgradesTaken: 0,
    chainZapCooldown: 0,
    decorBall: createInitialDecorBall(),
    highScore: { ...highScore },
    newBestScore: false,
    bossCodex: normalizedBoss,
    newBossUnlocks: [],
    meta: normalizedMeta,
    newAchievements: [],
    milestoneToasts: createMilestoneToastState(),
    newTitles: [],
    newToyboxUnlocks: [],
    runCansEarned: 0,
    runStats: createEmptyRunStats('haru'),
    modeRecords: normalizedModes,
    newModeRecord: false,
    battleHistory: normalizedHistory,
    dailyConfig: resolvedDailyConfig,
    dailyRecord: resolvedDailyRecord,
    training: createEmptyTrainingState(),
    trainingDummies: [],
    customRoom: createEmptyCustomRoomState(),
    micro: createEmptyMicroState(null, resolvedDailyConfig.dateKey),
    companion: createInitialCompanionState('haru', false),
    coop: createInitialCoopState(false),
    p2: null,
    arenaEvent: createInitialArenaEventState(),
    weather: createInitialWeatherState(),
    endlessTrial: createInitialEndlessTrialState(),
    liveDps: createEmptyLiveDpsState(),
    skit: createInitialSkitState(true),
    skitCodex: createEmptySkitCodex(),
    nextEntityId: idCounter,
    rngState: seed | 0,
  };
  return state;
}

/** 刷新每日挑战种子配置与对应日期的持久化纪录（跨天零点或入口初始化时调用） */
export function setDailyChallenge(
  state: GameState,
  config: DailyChallengeConfig,
  record?: Partial<DailyRecord> | null,
): void {
  state.dailyConfig = config;
  state.dailyRecord = normalizeDailyRecord(record ?? state.dailyRecord, config.dateKey);
  state.micro.records = normalizeMicroRecords(state.micro.records, config.dateKey);
  if (state.phase === 'title' && state.selectedStartMode === 'daily') {
    state.arenaTheme = config.startTheme;
    syncThemeObstacles(state, config.startTheme);
  }
}

/** 在渲染循环按真实秒数推进成就里程碑弹窗（不受暂停/选卡/结算影响） */
export function advanceMilestoneToasts(state: GameState, dt: number): boolean {
  return tickMilestoneToasts(state.milestoneToasts, dt);
}

/** 手动点击提前关闭当前成就里程碑弹窗并切至下一条 */
export function dismissMilestoneToast(state: GameState): boolean {
  return dismissActiveMilestoneToast(state.milestoneToasts);
}

/** 在「喵星档案 → 成就」点击试播弹窗预览动画（零存档污染，附带提示音效） */
export function triggerMilestoneToastPreview(state: GameState): void {
  enqueueMilestonePreview(state.milestoneToasts, state.meta);
  emitAudio(state, 'achievement_unlock', 0.9);
}

/** 判断当前对局是否处于沙盒/限时微挑战隔离态（严禁污染主线榜单、图鉴与成就） */
function isSandboxRun(state: GameState): boolean {
  return state.training.active || state.customRoom.active || state.micro.active;
}

/** 发放局外猫罐头并累加到本局战利品统计（沙盒模式严禁发奖） */
function awardMetaCans(state: GameState, amount: number): void {
  if (amount <= 0 || isSandboxRun(state)) return;
  const gain = Math.floor(amount);
  state.meta.cans += gain;
  state.meta.totalCansEarned += gain;
  state.runCansEarned += gain;
}

/** 实时检测并结算新达成的成就徽章（沙盒模式严禁解锁） */
function checkAndUnlockAchievements(state: GameState, showBanner = true): void {
  if (isSandboxRun(state)) return;
  const newly = evaluateAchievements(state.meta, {
    wave: state.wave,
    maxCombo: state.maxCombo,
    bestWave: state.highScore.bestWave,
    bestCombo: state.highScore.bestCombo,
    sprint10Clears: state.modeRecords.sprint10Clears,
    bossRushClears: state.modeRecords.bossRushClears,
    dailyClears: state.dailyRecord.totalDailyClears,
    dailyBestStreak: state.dailyRecord.bestStreak,
    dailyUniqueBiases: state.dailyRecord.clearedBiases.length,
  });
  if (newly.length === 0) return;

  for (const id of newly) {
    const def = ACHIEVEMENT_DEFS[id];
    if (!state.newAchievements.includes(id)) {
      state.newAchievements.push(id);
    }
    state.runCansEarned += def.rewardCans;
    addFloatingText(
      state,
      `成就: ${def.name} +${def.rewardCans}罐`,
      state.player.x,
      Math.max(54, state.player.y - 42),
      '#FFE875',
      0.95,
      1.25,
    );
  }
  // 将本批真实新解锁成就推送至右上角「成就里程碑弹窗」队列（含 5/10/15/20/24 里程碑祝贺）
  enqueueAchievementMilestones(
    state.milestoneToasts,
    newly,
    countUnlockedAchievements(state.meta),
  );
  emitAudio(state, 'achievement_unlock', 1);
  if (showBanner && state.phase === 'playing') {
    const first = ACHIEVEMENT_DEFS[newly[0]];
    if (!state.bannerText.includes('图鉴解锁') || state.bannerTimer <= 0) {
      state.bannerText =
        newly.length > 1
          ? `成就达成! ${first.name} 等 ${newly.length} 项`
          : `成就达成! ${first.name} (+${first.rewardCans}罐)`;
      state.bannerTimer = 1.65;
    }
  }
}

/** 实时检测并解锁「喵星玩具箱」像素纪念品（沙盒模式严禁解锁） */
function checkAndUnlockToybox(state: GameState, showBanner = true): ToyboxItemId[] {
  if (isSandboxRun(state)) return [];
  const newly = evaluateToyboxUnlocks(state.meta, {
    dailyClears: state.dailyRecord.totalDailyClears,
    dailyBestStreak: state.dailyRecord.bestStreak,
    bestCombo: Math.max(state.maxCombo, state.highScore.bestCombo),
  });
  if (newly.length === 0) return [];

  for (const id of newly) {
    const def = TOYBOX_DEFS[id];
    if (!state.newToyboxUnlocks.includes(id)) {
      state.newToyboxUnlocks.push(id);
    }
    addFloatingText(
      state,
      `玩具箱: ${def.name}!`,
      state.player.x,
      Math.max(54, state.player.y - 54),
      def.accentColor,
      1.0,
      1.35,
    );
  }
  if (showBanner && state.phase === 'playing') {
    const first = TOYBOX_DEFS[newly[0]];
    if (!state.bannerText.includes('图鉴解锁') || state.bannerTimer <= 0) {
      state.bannerText =
        newly.length > 1
          ? `玩具箱收藏! ${first.name} 等 ${newly.length} 件`
          : `玩具箱收藏! ${first.name}`;
      state.bannerTimer = 1.6;
    }
  }
  return newly;
}

/** 启动时静默补发老存档已满足条件的玩具箱纪念品（不写入本局新解锁提示） */
export function syncToyboxFromProgress(state: GameState): ToyboxItemId[] {
  return evaluateToyboxUnlocks(
    state.meta,
    {
      dailyClears: state.dailyRecord.totalDailyClears,
      dailyBestStreak: state.dailyRecord.bestStreak,
      bestCombo: Math.max(state.maxCombo, state.highScore.bestCombo),
    },
    true,
  );
}

/** 切换某件已解锁纪念品在胡桃木陈列垫与拍立得上的陈列状态 */
export function toggleToyboxDisplay(state: GameState, itemId: ToyboxItemId): boolean {
  const { next, action } = toggleToyboxDisplayList(
    state.meta.displayedToybox,
    state.meta.unlockedToybox,
    itemId,
  );
  if (action === 'ignored') return false;
  state.meta.displayedToybox = next;
  emitAudio(state, 'skin_equip', 0.9);
  return true;
}

/** 清空全部桌面陈列纪念品 */
export function clearToyboxDisplay(state: GameState): void {
  if (state.meta.displayedToybox.length === 0) return;
  state.meta.displayedToybox = [];
  emitAudio(state, 'select', 0.8);
}

/** 自动挑选最多 3 件最高稀有度纪念品陈列上桌 */
export function autoFillToyboxDisplay(state: GameState): boolean {
  const auto = pickAutoDisplayToybox(state.meta.unlockedToybox);
  if (auto.length === 0) return false;
  state.meta.displayedToybox = auto;
  emitAudio(state, 'skin_equip', 0.95);
  return true;
}

/** 切换拍立得合照相纸边框样式（未解锁时拒绝切换） */
export function setPolaroidFrame(state: GameState, frameId: PolaroidFrameId): boolean {
  if (!isPolaroidFrameUnlocked(state.meta, frameId)) return false;
  if (state.meta.polaroidFrame === frameId) return true;
  state.meta.polaroidFrame = frameId;
  emitAudio(state, 'skin_equip', 0.9);
  return true;
}

/** 切换拍立得合照巡礼/双倍彩蛋像素贴纸显示开关 */
export function togglePolaroidStickers(state: GameState): void {
  state.meta.polaroidStickers = !state.meta.polaroidStickers;
  emitAudio(state, 'select', 0.85);
}

/** 兑换解锁指定猫咪配色皮肤（余额充足且尚未拥有时成功并自动穿戴） */
export function purchaseCatSkin(state: GameState, catId: CatId, skinId: string): boolean {
  if (catId === 'haru') {
    if (!HARU_SKIN_ORDER.includes(skinId as HaruSkinId)) return false;
    const id = skinId as HaruSkinId;
    if (state.meta.unlockedHaruSkins.includes(id)) return false;
    const cost = HARU_SKINS[id].cost;
    if (state.meta.cans < cost) return false;
    state.meta.cans -= cost;
    state.meta.unlockedHaruSkins.push(id);
    state.meta.equippedHaruSkin = id;
    emitAudio(state, 'shop_buy', 1);
    return true;
  }
  if (!CHUYI_SKIN_ORDER.includes(skinId as ChuyiSkinId)) return false;
  const id = skinId as ChuyiSkinId;
  if (state.meta.unlockedChuyiSkins.includes(id)) return false;
  const cost = CHUYI_SKINS[id].cost;
  if (state.meta.cans < cost) return false;
  state.meta.cans -= cost;
  state.meta.unlockedChuyiSkins.push(id);
  state.meta.equippedChuyiSkin = id;
  emitAudio(state, 'shop_buy', 1);
  return true;
}

/** 穿戴已解锁的指定猫咪配色皮肤 */
export function equipCatSkin(state: GameState, catId: CatId, skinId: string): boolean {
  if (catId === 'haru') {
    const id = skinId as HaruSkinId;
    if (!state.meta.unlockedHaruSkins.includes(id)) return false;
    state.meta.equippedHaruSkin = id;
    emitAudio(state, 'skin_equip', 0.9);
    return true;
  }
  const id = skinId as ChuyiSkinId;
  if (!state.meta.unlockedChuyiSkins.includes(id)) return false;
  state.meta.equippedChuyiSkin = id;
  emitAudio(state, 'skin_equip', 0.9);
  return true;
}

/** 兑换解锁双猫小窝装扮（余额充足且尚未拥有时成功并自动布置） */
export function purchaseNestDecor(state: GameState, nestId: NestDecorId): boolean {
  if (!NEST_DECOR_ORDER.includes(nestId)) return false;
  if (state.meta.unlockedNests.includes(nestId)) return false;
  const cost = NEST_DECORS[nestId].cost;
  if (state.meta.cans < cost) return false;
  state.meta.cans -= cost;
  state.meta.unlockedNests.push(nestId);
  state.meta.equippedNest = nestId;
  emitAudio(state, 'shop_buy', 1);
  return true;
}

/** 布置已解锁的双猫小窝装扮 */
export function equipNestDecor(state: GameState, nestId: NestDecorId): boolean {
  if (!state.meta.unlockedNests.includes(nestId)) return false;
  state.meta.equippedNest = nestId;
  emitAudio(state, 'skin_equip', 0.9);
  return true;
}

/** 构造当前存档的胜场称号判定快照 */
export function buildTitleSnapshot(state: GameState): TitleProgressSnapshot {
  return {
    bestWave: Math.max(state.highScore.bestWave, state.wave),
    sprint10Clears: state.modeRecords.sprint10Clears,
    bossRushClears: state.modeRecords.bossRushClears,
    dailyClears: state.dailyRecord.totalDailyClears,
    dailyBestStreak: state.dailyRecord.bestStreak,
  };
}

/** 获取当前累计挑战模式总胜场（极速十波 + Boss 连战 + 每日挑战） */
export function getTotalWins(state: GameState): number {
  return computeTotalWins(buildTitleSnapshot(state));
}

/** 兑换解锁像素外观配饰（可选同时给指定猫咪戴上） */
export function purchaseAccessory(state: GameState, accessoryId: AccessoryId, equipCat?: CatId): boolean {
  if (!ACCESSORY_ORDER.includes(accessoryId)) return false;
  if (state.meta.unlockedAccessories.includes(accessoryId)) return false;
  const def = ACCESSORY_DEFS[accessoryId];
  if (state.meta.cans < def.cost) return false;
  state.meta.cans -= def.cost;
  state.meta.unlockedAccessories.push(accessoryId);
  if (equipCat) {
    const target =
      equipCat === 'haru' ? state.meta.equippedHaruAccessories : state.meta.equippedChuyiAccessories;
    target[def.slot] = accessoryId;
  }
  emitAudio(state, 'shop_buy', 1);
  return true;
}

/** 叠戴或摘下指定猫咪某一款已解锁像素配饰（同槽位自动替换，其他槽位保持不变） */
export function toggleCatAccessory(state: GameState, catId: CatId, accessoryId: AccessoryId): boolean {
  if (!ACCESSORY_ORDER.includes(accessoryId)) return false;
  if (!state.meta.unlockedAccessories.includes(accessoryId)) return false;
  const def = ACCESSORY_DEFS[accessoryId];
  const target =
    catId === 'haru' ? state.meta.equippedHaruAccessories : state.meta.equippedChuyiAccessories;
  target[def.slot] = target[def.slot] === accessoryId ? null : accessoryId;
  emitAudio(state, 'skin_equip', 0.9);
  return true;
}

/** 一键清空指定猫咪身上的三槽外观配饰 */
export function clearCatAccessories(state: GameState, catId: CatId): boolean {
  const cur =
    catId === 'haru' ? state.meta.equippedHaruAccessories : state.meta.equippedChuyiAccessories;
  if (!cur.head && !cur.neck && !cur.face) return false;
  if (catId === 'haru') {
    state.meta.equippedHaruAccessories = createEmptyEquippedAccessories();
  } else {
    state.meta.equippedChuyiAccessories = createEmptyEquippedAccessories();
  }
  emitAudio(state, 'skin_equip', 0.85);
  return true;
}

/** 佩戴已解锁的胜场称号 */
export function equipTitle(state: GameState, titleId: TitleId): boolean {
  if (!TITLE_ORDER.includes(titleId)) return false;
  if (!isTitleUnlocked(state.meta, titleId, buildTitleSnapshot(state))) return false;
  state.meta.equippedTitle = titleId;
  emitAudio(state, 'skin_equip', 0.9);
  return true;
}

/** 批量设置玩家预选的进阶 Boss 挑战词缀（不影响正在进行中的对局快照） */
export function setSelectedAffixes(state: GameState, affixes: readonly BossAffixId[]): BossAffixId[] {
  state.selectedAffixes = normalizeBossAffixes(affixes);
  return [...state.selectedAffixes];
}

/** 切换单项进阶 Boss 挑战词缀并返回最新规范化列表 */
export function toggleSelectedAffix(state: GameState, affixId: BossAffixId): BossAffixId[] {
  state.selectedAffixes = toggleBossAffix(state.selectedAffixes, affixId);
  emitAudio(state, 'select', 0.8);
  return [...state.selectedAffixes];
}

/** 重置无尽守护试炼的局内运行态（保留玩家在标题页勾选的偏好开关） */
function resetEndlessTrialRun(trial: GameState['endlessTrial']): void {
  trial.activeTourLoop = false;
  trial.activeDualBoss = false;
  trial.loopLevel = 0;
  trial.peakLoopLevel = 0;
  trial.currentAffix = null;
  trial.dualBossWaveActive = false;
  trial.dualBossWavesCleared = 0;
  trial.survivorEnraged = false;
}

/** 批量恢复持久化的无尽守护试炼偏好（不影响正在进行中的对局快照） */
export function setEndlessTrialConfig(
  state: GameState,
  raw: Partial<EndlessTrialConfig>,
): EndlessTrialConfig {
  const norm = normalizeEndlessTrialConfig(raw);
  state.endlessTrial.tourLoopEnabled = norm.tourLoopAffix;
  state.endlessTrial.dualBossEnabled = norm.dualBossTrial;
  return norm;
}

/** 切换无尽守护「巡礼周目词缀」偏好开关 */
export function toggleEndlessTourLoop(state: GameState): boolean {
  state.endlessTrial.tourLoopEnabled = !state.endlessTrial.tourLoopEnabled;
  emitAudio(state, 'select', 0.82);
  return state.endlessTrial.tourLoopEnabled;
}

/** 切换无尽守护「高波次双 Boss 同屏试炼」偏好开关 */
export function toggleEndlessDualBoss(state: GameState): boolean {
  state.endlessTrial.dualBossEnabled = !state.endlessTrial.dualBossEnabled;
  emitAudio(state, 'select', 0.82);
  return state.endlessTrial.dualBossEnabled;
}

/** 导出给测试或外部检查空档案的便捷重导出 */
export { createEmptyMetaProgress };

/** 设置双猫剧情小剧场显示开关（关闭时立即收起当前气泡） */
export function setSkitsEnabled(state: GameState, enabled: boolean): boolean {
  state.skit.enabled = enabled;
  if (!enabled && state.skit.active) {
    skipSkitState(state.skit);
  }
  return enabled;
}

/** 推进当前小剧场（打字中立即补全整句，已展开则进入下一句或收尾） */
export function advanceSkit(state: GameState): 'revealed' | 'next' | 'closed' | 'idle' {
  return advanceSkitState(state.skit);
}

/** 立即跳过当前播出的整段小剧场 */
export function skipSkit(state: GameState): boolean {
  return skipSkitState(state.skit);
}

/** 结算页一键重看本局对应的凯旋小剧场（即便全局开关关闭也允许主动重播） */
export function replayVictorySkit(state: GameState): boolean {
  if (state.phase !== 'gameover' || !state.victory) return false;
  const savedId = state.skit.lastVictoryScriptId;
  const script =
    (savedId ? SKIT_SCRIPTS[savedId] : undefined) ??
    selectVictorySkitScript(state.mode, {
      flawless: state.runStats.damageTaken === 0,
      balancedDuo: false,
    });
  return startSkit(state.skit, script, true);
}

/** 主动触发指定剧本小剧场（供模拟流程与测试使用） */
export function triggerSkit(state: GameState, scriptId: string, force = false): boolean {
  const script = SKIT_SCRIPTS[scriptId];
  if (!script) return false;
  const started = startSkit(state.skit, script, force);
  if (started && !isSandboxRun(state)) {
    recordSkitSeen(state.skitCodex, script.id);
  }
  return started;
}

/** 载入双猫羁绊剧情图鉴持久化记录（独立存储键 meow-arena-skit-codex-v1） */
export function setSkitCodex(
  state: GameState,
  raw?: Partial<import('./types').SkitCodexData> | null,
): void {
  state.skitCodex = normalizeSkitCodex(raw);
}

/** 静默补发老存档已体验过的剧情图鉴条目（严格基于既有主题/Boss/模式胜利纪录） */
export function syncGameSkitCodex(state: GameState): string[] {
  return syncSkitCodexFromProgress(state.skitCodex, {
    visitedThemes: state.meta.stats.visitedThemes,
    bossCodex: state.bossCodex,
    sprint10Clears: state.modeRecords.sprint10Clears,
    bossRushClears: state.modeRecords.bossRushClears,
    dailyClears: state.dailyRecord.totalDailyClears,
    totalFlawlessClears: state.meta.stats.totalFlawlessClears,
    totalBalancedDuoRuns: state.meta.stats.totalBalancedDuoRuns,
  });
}

/** 记录离散音效事件 */
function emitAudio(state: GameState, type: AudioEventType, gain = 1): void {
  state.audioEvents.push({ type, gain });
}

/** 添加像素伤害/提示跳字 */
function addFloatingText(
  state: GameState,
  text: string,
  x: number,
  y: number,
  color: string,
  scale = 1,
  life = 0.65,
): void {
  state.floatingTexts.push({
    text,
    x,
    y,
    vy: -26,
    color,
    life,
    maxLife: life,
    scale,
  });
}

/** 触发屏幕震动 */
function addShake(state: GameState, magnitude: number, duration: number): void {
  if (magnitude >= state.shakeMagnitude || state.shakeTimer <= 0) {
    state.shakeMagnitude = magnitude;
    state.shakeTimer = Math.max(state.shakeTimer, duration);
  }
}

/** 选择初始出战猫咪 */
export function selectStartCat(state: GameState, catId: CatId): void {
  state.selectedStartCat = catId;
  state.player.activeCat = catId;
  emitAudio(state, 'select', 0.85);
}

/** 记录单次对敌人实际伤害（支持双猫合体终结共鸣均分与单次最高伤害统计） */
function recordCatDamage(state: GameState, dmg: number, sourceCat: CatId, sharedDuo = false): void {
  const safe = Math.max(0, Math.round(dmg));
  if (safe <= 0) return;
  const rs = state.runStats;
  if (sharedDuo) {
    const half = Math.round(safe * 0.5);
    rs.damageByCat.haru += half;
    rs.damageByCat.chuyi += safe - half;
  } else {
    rs.damageByCat[sourceCat] += safe;
  }
  if (safe > rs.maxSingleHit) {
    rs.maxSingleHit = safe;
    rs.maxSingleHitCat = sourceCat;
  }
  // 同步写入局内可选实时 DPS 滚动浮窗统计态（纯显示，不影响战报与随机流）
  recordLiveDpsDamage(state.liveDps, safe, sourceCat, state.time, sharedDuo);
}

/** 计算当前模式下敌方数值缩放对应的标准波次（Boss 连战按 W5/W10/W15 阶梯，微挑战按残影/悬赏标定） */
function getEffectiveStatsWave(state: GameState): number {
  if (state.micro.active) {
    if (state.micro.kind === 'boss_echo' && state.micro.bossKind) {
      return BOSS_ECHO_EFFECTIVE_WAVE[state.micro.bossKind];
    }
    return 3;
  }
  if (state.customRoom.active) return state.wave;
  return state.mode === 'boss_rush' ? getBossRushEffectiveWave(state.wave) : state.wave;
}

/** 在对局结束（胜利或战败）时更新挑战模式最佳纪录 */
function updateChallengeRecordOnEnd(state: GameState, cleared: boolean): void {
  if (state.mode === 'sprint10') {
    let improved = false;
    if (state.score > state.modeRecords.bestSprintScore) {
      state.modeRecords.bestSprintScore = state.score;
      improved = true;
    }
    if (cleared) {
      state.modeRecords.sprint10Clears += 1;
      const runSec = Math.round(state.runDuration * 100) / 100;
      if (state.modeRecords.bestSprintTime <= 0 || runSec < state.modeRecords.bestSprintTime) {
        state.modeRecords.bestSprintTime = runSec;
        improved = true;
      }
    }
    if (improved) state.newModeRecord = true;
  } else if (state.mode === 'boss_rush') {
    let improved = false;
    if (state.score > state.modeRecords.bestBossRushScore) {
      state.modeRecords.bestBossRushScore = state.score;
      improved = true;
    }
    if (cleared) {
      state.modeRecords.bossRushClears += 1;
      const runSec = Math.round(state.runDuration * 100) / 100;
      if (state.modeRecords.bestBossRushTime <= 0 || runSec < state.modeRecords.bestBossRushTime) {
        state.modeRecords.bestBossRushTime = runSec;
        improved = true;
      }
    }
    if (improved) state.newModeRecord = true;
  } else if (state.mode === 'daily') {
    let improved = false;
    const dr = state.dailyRecord;
    const todayKey = state.dailyConfig.dateKey;
    if (dr.todayDateKey !== todayKey) {
      dr.todayDateKey = todayKey;
      dr.todayCleared = false;
      dr.todayBestScore = 0;
      dr.todayBestTime = 0;
    }
    dr.lastPlayedDate = todayKey;
    if (state.score > dr.todayBestScore) {
      dr.todayBestScore = state.score;
      improved = true;
    }
    if (state.score > dr.allTimeBestScore) {
      dr.allTimeBestScore = state.score;
      improved = true;
    }
    if (cleared) {
      dr.totalDailyClears += 1;
      dr.todayCleared = true;
      // 更新每日连续通关天数与已攻略偏置集合（同日重复通关保持连签幂等）
      applyDailyClearStreak(dr, todayKey, state.dailyConfig.biasId);
      const runSec = Math.round(state.runDuration * 100) / 100;
      if (dr.todayBestTime <= 0 || runSec < dr.todayBestTime) {
        dr.todayBestTime = runSec;
        improved = true;
      }
    }
    if (improved) state.newModeRecord = true;
  }
}

/** 在对局结束（胜利或战败）时统一统计模式成就、称号解锁奖赏并收录最近 5 局战报 */
function finalizeRunEnd(state: GameState, cleared: boolean, titlesBefore?: TitleId[]): void {
  const beforeSet = new Set<TitleId>(titlesBefore ?? getUnlockedTitles(state.meta, buildTitleSnapshot(state)));
  const preReport = buildBattleReport(state);
  // 双猫平分秋色：总输出 ≥ 300 且两只猫输出占比均处于 40%–60%
  if (preReport.totalDamage >= 300 && preReport.haruSharePct >= 40 && preReport.haruSharePct <= 60) {
    state.meta.stats.totalBalancedDuoRuns += 1;
  }
  // 无伤通关大师：挑战模式胜利通关且整局 HP 承伤为 0（允许护盾挡伤）
  if (cleared && state.runStats.damageTaken === 0) {
    state.meta.stats.totalFlawlessClears += 1;
  }
  checkAndUnlockAchievements(state, false);
  checkAndUnlockToybox(state, false);
  const afterTitles = getUnlockedTitles(state.meta, buildTitleSnapshot(state));
  for (const tid of afterTitles) {
    if (!beforeSet.has(tid) && !state.newTitles.includes(tid)) {
      state.newTitles.push(tid);
    }
  }

  const finalReport = buildBattleReport(state);
  const maxExistingId = state.battleHistory.reduce((acc, item) => Math.max(acc, item.id), 0);
  const entry = createBattleHistoryEntry(state, finalReport, maxExistingId + 1, 0);
  state.battleHistory = appendBattleHistory(state.battleHistory, entry);
}

/** 载入自定义挑战房纯外观纪念角标（独立持久化键，不影响常规局外档案与猫罐头） */
export function setCustomRoomBadges(state: GameState, raw: CustomRoomBadgesData): void {
  state.customRoom.badges = normalizeCustomRoomBadges(raw);
}

/** 结算自定义挑战房纯外观纪念角标（严格不触碰 meta / highScore / modeRecords / history / codex） */
function awardCustomRoomBadgesOnEnd(state: GameState, victory: boolean): void {
  const { updated, newlyUnlocked } = evaluateCustomRoomBadges(state.customRoom.badges, {
    victory,
    bossCount: state.customRoom.config.bosses.length,
    affixCount: state.customRoom.config.affixes.length,
  });
  state.customRoom.badges = updated;
  state.customRoom.newBadges = newlyUnlocked;
}

/** 载入限时微挑战持久化纪录（独立键 meow-arena-micro-v1） */
export function setMicroRecords(state: GameState, raw?: Partial<MicroChallengeRecords> | null): void {
  state.micro.records = normalizeMicroRecords(raw, state.dailyConfig.dateKey);
}

/** 限时微挑战超时结算（倒计时归零，仅写入战报历史供筛选复盘，不污染主线纪录） */
function finishMicroTimeout(state: GameState): void {
  state.micro.timeRemainingSec = 0;
  state.micro.timedOut = true;
  state.micro.earnedStars = 0;
  state.micro.newMicroRecord = false;
  state.micro.microCansEarned = 0;
  state.phase = 'gameover';
  state.victory = false;
  state.bannerText = '';
  emitAudio(state, 'gameover', 1);
  const report = buildBattleReport(state);
  const maxExistingId = state.battleHistory.reduce((acc, item) => Math.max(acc, item.id), 0);
  const entry = createBattleHistoryEntry(state, report, maxExistingId + 1, 0);
  state.battleHistory = appendBattleHistory(state.battleHistory, entry);
}

/** 挑战模式（极速十波 / Boss 连战 / 自定义挑战房 / 限时微挑战）通关凯旋结算 */
function finishRunVictory(state: GameState): void {
  const isCustom = state.customRoom.active;
  const isMicro = state.micro.active && state.micro.kind !== null;
  const titlesBefore =
    isCustom || isMicro
      ? []
      : getUnlockedTitles(state.meta, buildTitleSnapshot(state));
  state.phase = 'gameover';
  state.victory = true;
  state.pendingUpgradePicks = 0;
  state.bannerText = '';
  state.player.anim = 'victory';
  state.player.animTime = 0;
  if (state.coop.active && state.p2 && !state.player.roster[state.p2.activeCat].fainted) {
    state.p2.anim = 'victory';
    state.p2.animTime = 0;
  }
  const affixMods = computeBossAffixMods(state.activeAffixes);
  if (isMicro && state.micro.kind) {
    const timeBonus = Math.round(Math.max(0, state.micro.timeRemainingSec) * 18);
    state.score += 600 + timeBonus;
    const microRes = recordMicroChallengeResult(state.micro.records, {
      kind: state.micro.kind,
      cleared: true,
      elapsedSec: state.runDuration,
      score: state.score,
      dateKey: state.dailyConfig.dateKey,
      bossKind: state.micro.bossKind,
    });
    state.micro.records = microRes.updated;
    state.micro.newMicroRecord = microRes.newRecord;
    state.micro.earnedStars = microRes.newStars;
    state.micro.microCansEarned = microRes.cansEarned;
    if (microRes.cansEarned > 0) {
      // 微挑战仅发放受控阶梯罐头奖励，避免刷罐膨胀同时保留正向激励
      state.meta.cans += microRes.cansEarned;
      state.meta.totalCansEarned += microRes.cansEarned;
      state.runCansEarned += microRes.cansEarned;
    }
    const finalReport = buildBattleReport(state);
    const maxExistingId = state.battleHistory.reduce((acc, item) => Math.max(acc, item.id), 0);
    const entry = createBattleHistoryEntry(state, finalReport, maxExistingId + 1, 0);
    state.battleHistory = appendBattleHistory(state.battleHistory, entry);
  } else if (!isCustom) {
    const clearBonus = GAME_MODE_DEFS[state.mode].clearCanBonus;
    if (clearBonus > 0) {
      awardMetaCans(state, clearBonus + affixMods.clearCanBonus);
    }
    const baseClearScore = state.mode === 'boss_rush' ? 1200 : state.mode === 'daily' ? 1000 : 800;
    state.score += Math.round(baseClearScore * affixMods.scoreMult);
    if (state.score > state.highScore.bestScore) {
      state.highScore.bestScore = state.score;
      state.newBestScore = true;
    }
    if (state.wave > state.highScore.bestWave) {
      state.highScore.bestWave = state.wave;
    }
    if (state.maxCombo > state.highScore.bestCombo) {
      state.highScore.bestCombo = state.maxCombo;
    }
    updateChallengeRecordOnEnd(state, true);
  }
  emitAudio(state, 'run_victory', 1.15);
  spawnBurst(state, 'fur_silver', state.player.x - 10, state.player.y - 12, 12, '#F2F4F7', '#8EA6C2', 35, 115);
  spawnBurst(state, 'fur_gold', state.player.x + 10, state.player.y - 12, 12, '#FAF5EC', '#FFE066', 35, 115);
  state.particles.push({
    kind: 'heart',
    x: state.player.x + 8,
    y: state.player.y - 34,
    vx: 6,
    vy: -20,
    size: 7,
    color: '#FF7D9E',
    colorAlt: '#FFD4DF',
    angle: 0,
    life: 1.1,
    maxLife: 1.1,
  });
  state.particles.push({
    kind: 'note',
    x: state.player.x - 10,
    y: state.player.y - 32,
    vx: -6,
    vy: -18,
    size: 7,
    color: '#FFD56B',
    colorAlt: '#FFF6C8',
    angle: 0,
    life: 1.1,
    maxLife: 1.1,
  });
  if (isMicro) {
    // 限时微挑战保留轻量庆祝特效，不覆盖主线凯旋小剧场与常规档案
  } else if (!isCustom) {
    finalizeRunEnd(state, true, titlesBefore);
    // 触发凯旋双猫对话气泡小剧场（优先无伤 / 四冠 / 每日 / 均衡双猫专属对白）
    const endReport = buildBattleReport(state);
    const victoryScript = selectVictorySkitScript(state.mode, {
      flawless: state.runStats.damageTaken === 0,
      balancedDuo:
        endReport.totalDamage >= 300 &&
        endReport.haruSharePct >= 40 &&
        endReport.haruSharePct <= 60,
    });
    // 即使玩家关闭了弹出气泡，依然在剧情图鉴中静默收录本次凯旋剧本
    recordSkitSeen(state.skitCodex, victoryScript.id);
    startSkit(state.skit, victoryScript);
  } else {
    // 自定义挑战房仅记录纯外观纪念角标，绝对不污染常规成就、猫罐头与排行榜
    awardCustomRoomBadgesOnEnd(state, true);
  }
}

/** 选择初始开局场景主题（标题界面实时预览背景与下排互动道具） */
export function selectStartTheme(state: GameState, themeId: ArenaThemeId): void {
  state.selectedStartTheme = themeId;
  state.arenaTheme = themeId;
  state.themeTransitionTimer = 0;
  syncThemeObstacles(state, themeId);
  emitAudio(state, 'select', 0.78);
}

/** 选择开局挑战模式（无尽守护 / 极速十波 / Boss 连战 / 每日挑战） */
export function selectStartMode(state: GameState, mode: GameMode): void {
  state.selectedStartMode = mode;
  state.mode = mode;
  if (mode === 'boss_rush') {
    state.arenaTheme = 'living';
  } else if (mode === 'daily') {
    state.arenaTheme = state.dailyConfig.startTheme;
  } else {
    state.arenaTheme = state.selectedStartTheme;
  }
  state.themeTransitionTimer = 0;
  syncThemeObstacles(state, state.arenaTheme);
  emitAudio(state, 'select', 0.8);
}

/** 正式开始一局新游戏 */
export function startNewGame(state: GameState, catId?: CatId): void {
  const isCoop = state.coop.enabled;
  // 双人合作模式固定 P1=Haru、P2=Chuyi，并与 AI 伙伴互斥
  const chosen = isCoop ? 'haru' : (catId ?? state.selectedStartCat);
  const mode = state.selectedStartMode;
  const isBossRush = mode === 'boss_rush';
  const isDaily = mode === 'daily';
  state.training = createEmptyTrainingState();
  state.trainingDummies = [];
  state.customRoom = createEmptyCustomRoomState(state.customRoom.badges);
  state.micro = createEmptyMicroState(state.micro.records, state.dailyConfig.dateKey);
  if (!isCoop) {
    state.selectedStartCat = chosen;
  }
  state.mode = mode;
  // 开局锁定本局词缀快照，避免局内切换污染战报与平衡
  state.activeAffixes = normalizeBossAffixes(state.selectedAffixes);
  const startAffixMods = computeBossAffixMods(state.activeAffixes);
  state.victory = false;
  state.runDuration = 0;
  state.pendingUpgradePicks = 0;
  state.newModeRecord = false;
  state.runStats = createEmptyRunStats(chosen);
  state.arenaTheme = isBossRush
    ? 'living'
    : isDaily
      ? state.dailyConfig.startTheme
      : state.selectedStartTheme;
  if (isDaily) {
    // 每日挑战严格锁定当日种子，确保同日全球玩家随机流一致
    state.rngState = state.dailyConfig.seed | 0;
  }
  state.themeTransitionTimer = 0;
  state.phase = 'playing';
  state.time = 0;
  state.nextEntityId = 1;
  state.player = createInitialPlayer(chosen);
  const keepCompanionEnabled = isCoop ? false : state.companion.enabled;
  const keepCompanionCmd = state.companion.command;
  state.companion = createInitialCompanionState(chosen, keepCompanionEnabled, keepCompanionCmd);
  state.coop = createInitialCoopState(isCoop);
  if (isCoop) {
    state.coop.active = true;
    state.player.x = 212;
    state.player.y = 160;
    state.player.facing = 1;
    state.player.aimAngle = 0;
    state.p2 = createCoopP2Player(state.player);
    state.p2.x = 268;
    state.p2.y = 160;
  } else {
    state.p2 = null;
    if (keepCompanionEnabled) {
      state.companion.active = true;
      placeCompanionBesidePlayer(state.companion, state.player.x, state.player.y, state.player.facing);
    }
  }
  if (isBossRush) {
    // Boss 连战开局即直入强敌对决，赋予充足起始能量与协同槽提升爽感
    state.player.synergy = 60;
    state.player.roster.haru.energy = 65;
    state.player.roster.chuyi.energy = 65;
  }
  state.enemies = [];
  state.enemyOrbs = [];
  state.projectiles = [];
  state.obstacles = createInitialObstacles(() => state.nextEntityId++, state.arenaTheme);
  state.pickups = [];
  state.particles = [];
  state.floatingTexts = [];
  state.wave = 1;
  state.waveState = 'intro';
  resetArenaEventForWave(state.arenaEvent, state.wave, state.mode);
  state.waveTimer = isBossRush ? 0.95 : mode === 'sprint10' || isDaily ? 0.85 : 1.05;
  const baseQueue = isBossRush
    ? buildBossRushQueue(1)
    : isDaily
      ? buildDailyWaveQueue(1, state.dailyConfig)
      : buildWaveQueue(1);
  state.pendingSpawns = applyDoubleEliteToQueue(baseQueue, 1, mode, startAffixMods.hasDoubleElite);
  state.spawnTimer = 0.25;
  state.score = 0;
  state.kills = 0;
  state.perfectDodges = 0;
  state.combo = 0;
  state.comboTimer = 0;
  state.maxCombo = 0;
  state.comboStyle = createInitialComboStyleState();
  state.hitstopTimer = 0;
  state.bulletTimeTimer = 0;
  state.shakeTimer = 0;
  state.shakeMagnitude = 0;
  state.ultSpotlightTimer = 0;
  state.duoUlt = createInitialDuoUlt();
  skipSkitState(state.skit);
  state.bannerText = isCoop
    ? `双人合作 · ${ARENA_THEMES[state.arenaTheme].name}`
    : isBossRush
      ? `BOSS 连战 1/${BOSS_RUSH_ORDER.length} · ${BOSS_CODEX_DEFS[BOSS_RUSH_ORDER[0]].codeName}`
      : isDaily
        ? `每日挑战 1/10 · ${state.dailyConfig.biasShortTag}偏置`
        : mode === 'sprint10'
          ? `极速十波 1/10 · ${ARENA_THEMES[state.arenaTheme].name}`
          : `WAVE 1 · ${ARENA_THEMES[state.arenaTheme].name}`;
  state.bannerTimer = 1.15;
  state.eliteBannerShownWave = 0;
  state.arenaEvent = createInitialArenaEventState();
  resetArenaEventForWave(state.arenaEvent, 1, mode);
  state.weather = createInitialWeatherState();
  resetEndlessTrialRun(state.endlessTrial);
  if (mode === 'endless') {
    resetWeatherForEndless(state.weather, state.arenaTheme);
    // 开局锁定本局无尽守护试炼开关快照（局内更改不影响当前局）
    state.endlessTrial.activeTourLoop = state.endlessTrial.tourLoopEnabled;
    state.endlessTrial.activeDualBoss = state.endlessTrial.dualBossEnabled;
    syncEndlessTrialForWave(state.endlessTrial, 1);
    if (state.endlessTrial.activeTourLoop && state.endlessTrial.currentAffix) {
      const lDef = TOUR_LOOP_AFFIX_DEFS[state.endlessTrial.currentAffix];
      state.bannerText = `WAVE 1 · 周目${formatTourLoopRoman(state.endlessTrial.loopLevel)} ${lDef.shortName}`;
    }
  }
  // 开局播出一组轻量不阻塞战斗的双猫对话气泡小剧场（即使关闭弹窗也静默收录图鉴）
  skipSkitState(state.skit);
  const introScript = selectIntroSkitScript(
    mode,
    state.arenaTheme,
    isCoop,
    chosen,
    state.dailyConfig.seed,
  );
  recordSkitSeen(state.skitCodex, introScript.id);
  startSkit(state.skit, introScript);
  state.upgrades = createEmptyUpgrades();
  state.upgradeChoices = [];
  state.totalUpgradesTaken = 0;
  state.chainZapCooldown = 0;
  state.decorBall = createInitialDecorBall();
  state.newBestScore = false;
  state.newBossUnlocks = [];
  state.newAchievements = [];
  state.newTitles = [];
  state.newToyboxUnlocks = [];
  state.runCansEarned = 0;
  state.liveDps = createEmptyLiveDpsState();
  state.training = createEmptyTrainingState();
  state.trainingDummies = [];
  state.meta.stats.totalRuns += 1;
  recordVisitedTheme(state.meta, state.arenaTheme);
  // 生效 Boss 图鉴永久解锁奖励（不影响默认空图鉴）
  const codexBonus = computeCodexBonuses(state.bossCodex);
  if (codexBonus.startSynergyBonus > 0) {
    state.player.synergy = clamp(
      state.player.synergy + codexBonus.startSynergyBonus,
      0,
      state.player.maxSynergy,
    );
  }
  if (codexBonus.startShieldBonus > 0) {
    state.player.shieldCharges = Math.max(state.player.shieldCharges, codexBonus.startShieldBonus);
    if (state.p2) {
      state.p2.shieldCharges = Math.max(state.p2.shieldCharges, codexBonus.startShieldBonus);
    }
  }
  if (codexBonus.startMaxHpBonus > 0) {
    for (const id of ['haru', 'chuyi'] as const) {
      const vital = state.player.roster[id];
      vital.maxHp += codexBonus.startMaxHpBonus;
      vital.hp += codexBonus.startMaxHpBonus;
    }
  }
  if (codexBonus.startEnergyBonus > 0) {
    for (const id of ['haru', 'chuyi'] as const) {
      const vital = state.player.roster[id];
      vital.energy = clamp(vital.energy + codexBonus.startEnergyBonus, 0, vital.maxEnergy);
    }
  }
  emitAudio(state, 'wave_start', 1);
  checkAndUnlockAchievements(state, false);
}

/** 标记训练道场单项招式掌握并在首次达成或 5/5 全通时弹出奖励反馈 */
function recordDojoDrill(state: GameState, drillId: TrainingDrillId): void {
  if (!state.training.active) return;
  const unlocked = markTrainingDrill(state.training, drillId);
  if (!unlocked) return;
  const def = TRAINING_DRILL_DEFS[drillId];
  emitAudio(state, 'upgrade_pick', 1);
  addFloatingText(state, `掌握: ${def.shortLabel}!`, state.player.x, Math.max(58, state.player.y - 36), def.accentColor, 1.15, 1.0);
  spawnBurst(state, 'spark', state.player.x, state.player.y - 10, 10, def.accentColor, '#FFFFFF', 26, 88);
  if (state.training.completedDrills.length >= TRAINING_DRILL_ORDER.length) {
    state.bannerText = '五招精通! 喵星武神诞生!';
    state.bannerTimer = 2.0;
    emitAudio(state, 'run_victory', 0.95);
    state.particles.push({
      kind: 'heart',
      x: state.player.x + 10,
      y: state.player.y - 36,
      vx: 6,
      vy: -20,
      size: 7,
      color: '#FF7D9E',
      colorAlt: '#FFD4DF',
      angle: 0,
      life: 1.0,
      maxLife: 1.0,
    });
    state.particles.push({
      kind: 'note',
      x: state.player.x - 10,
      y: state.player.y - 34,
      vx: -6,
      vy: -18,
      size: 7,
      color: '#FFD56B',
      colorAlt: '#FFF6C8',
      angle: 0,
      life: 1.0,
      maxLife: 1.0,
    });
  }
}

/** 正式进入双猫招式训练木桩房（严格隔离所有局外存档、榜单、图鉴与成就） */
export function startTrainingDojo(state: GameState, catId?: CatId): void {
  const isCoop = state.coop.enabled;
  const chosen = isCoop ? 'haru' : (catId ?? state.selectedStartCat);
  if (!isCoop) {
    state.selectedStartCat = chosen;
  }
  state.arenaTheme = state.selectedStartTheme;
  state.themeTransitionTimer = 0;
  state.phase = 'playing';
  state.activeAffixes = [];
  state.customRoom = createEmptyCustomRoomState(state.customRoom.badges);
  state.micro = createEmptyMicroState(state.micro.records, state.dailyConfig.dateKey);
  state.victory = false;
  state.runDuration = 0;
  state.pendingUpgradePicks = 0;
  state.newBestScore = false;
  state.newModeRecord = false;
  state.newBossUnlocks = [];
  state.newAchievements = [];
  state.newTitles = [];
  state.newToyboxUnlocks = [];
  state.runCansEarned = 0;
  state.runStats = createEmptyRunStats(chosen);
  state.time = 0;
  state.nextEntityId = 1;
  state.enemies = [];
  state.enemyOrbs = [];
  state.projectiles = [];
  state.pickups = [];
  state.particles = [];
  state.floatingTexts = [];
  state.pendingSpawns = [];
  state.wave = 1;
  state.waveState = 'fighting';
  state.waveTimer = 0;
  state.score = 0;
  state.kills = 0;
  state.perfectDodges = 0;
  state.combo = 0;
  state.comboTimer = 0;
  state.maxCombo = 0;
  state.comboStyle = createInitialComboStyleState();
  state.hitstopTimer = 0;
  state.bulletTimeTimer = 0;
  state.shakeTimer = 0;
  state.shakeMagnitude = 0;
  state.ultSpotlightTimer = 0;
  state.duoUlt = createInitialDuoUlt();
  skipSkitState(state.skit);
  state.upgrades = createEmptyUpgrades();
  state.upgradeChoices = [];
  state.totalUpgradesTaken = 0;
  state.chainZapCooldown = 0;
  state.decorBall = createInitialDecorBall();
  // 道场保留猫爬架与下排 2 个主题互动道具，中央留足宽敞练招空间
  state.obstacles = createInitialObstacles(() => state.nextEntityId++, state.arenaTheme).filter(
    (o) => !o.destructible || o.y > 160,
  );
  state.player = createInitialPlayer(chosen);
  state.player.x = 240;
  state.player.y = 162;
  state.player.facing = -1;
  state.player.aimAngle = Math.PI;
  state.player.synergy = state.player.maxSynergy;
  state.player.roster.haru.energy = state.player.roster.haru.maxEnergy;
  state.player.roster.chuyi.energy = state.player.roster.chuyi.maxEnergy;
  const keepCompanionEnabled = isCoop ? false : state.companion.enabled;
  const keepCompanionCmd = state.companion.command;
  state.companion = createInitialCompanionState(chosen, keepCompanionEnabled, keepCompanionCmd);
  state.coop = createInitialCoopState(isCoop);
  if (isCoop) {
    state.coop.active = true;
    state.player.x = 212;
    state.player.y = 162;
    state.player.facing = -1;
    state.player.aimAngle = Math.PI;
    state.p2 = createCoopP2Player(state.player);
    state.p2.x = 268;
    state.p2.y = 162;
    state.p2.facing = 1;
    state.p2.aimAngle = 0;
  } else {
    state.p2 = null;
    if (keepCompanionEnabled) {
      state.companion.active = true;
      placeCompanionBesidePlayer(state.companion, state.player.x, state.player.y, state.player.facing);
    }
  }
  state.training = createEmptyTrainingState();
  state.training.active = true;
  state.liveDps = createEmptyLiveDpsState();
  state.arenaEvent = createInitialArenaEventState();
  state.weather = createInitialWeatherState();
  resetEndlessTrialRun(state.endlessTrial);
  state.trainingDummies = createTrainingDummies(() => state.nextEntityId++);
  state.bannerText = isCoop ? '双人招式道场 · 自由合练' : '招式道场 · 自由演练';
  state.bannerTimer = 1.25;
  emitAudio(state, 'wave_start', 0.9);
}

/** 开关训练道场右侧演武木桩慢速预警弹球 */
export function toggleTrainingSparring(state: GameState): boolean {
  if (!state.training.active) return false;
  state.training.sparringEnabled = !state.training.sparringEnabled;
  if (!state.training.sparringEnabled) {
    state.enemyOrbs = [];
    for (const d of state.trainingDummies) {
      d.windupTimer = 0;
      d.attackCooldown = 1.4;
    }
  }
  emitAudio(state, 'select', 0.85);
  return state.training.sparringEnabled;
}

/** 开关训练道场能量与协同槽自动回满 */
export function toggleTrainingAutoRefill(state: GameState): boolean {
  if (!state.training.active) return false;
  state.training.autoRefill = !state.training.autoRefill;
  if (state.training.autoRefill) {
    state.player.synergy = state.player.maxSynergy;
    state.player.roster.haru.energy = state.player.roster.haru.maxEnergy;
    state.player.roster.chuyi.energy = state.player.roster.chuyi.maxEnergy;
  }
  emitAudio(state, 'select', 0.85);
  return state.training.autoRefill;
}

/** 重置训练道场 DPS 统计、招式清单与双猫/木桩满状态 */
export function resetTrainingDojo(state: GameState): void {
  if (!state.training.active) return;
  const keepSparring = state.training.sparringEnabled;
  const keepRefill = state.training.autoRefill;
  state.training = createEmptyTrainingState();
  state.training.active = true;
  state.training.sparringEnabled = keepSparring;
  state.training.autoRefill = keepRefill;
  state.liveDps = createEmptyLiveDpsState();
  state.trainingDummies = createTrainingDummies(() => state.nextEntityId++);
  state.enemyOrbs = [];
  state.projectiles = [];
  state.particles = [];
  state.floatingTexts = [];
  state.combo = 0;
  state.comboTimer = 0;
  state.maxCombo = 0;
  state.comboStyle = createInitialComboStyleState();
  state.player.x = 240;
  state.player.y = 162;
  state.player.vx = 0;
  state.player.vy = 0;
  state.player.facing = -1;
  state.player.aimAngle = Math.PI;
  state.player.hurtTimer = 0;
  state.player.invulnTimer = 0;
  state.player.dodgeCooldown = 0;
  state.player.swapCooldown = 0;
  for (const id of ['haru', 'chuyi'] as const) {
    const v = state.player.roster[id];
    v.fainted = false;
    v.hp = v.maxHp;
    if (keepRefill) v.energy = v.maxEnergy;
  }
  if (keepRefill) state.player.synergy = state.player.maxSynergy;
  if (state.coop.active && state.p2) {
    state.player.x = 212;
    state.player.y = 162;
    state.p2.x = 268;
    state.p2.y = 162;
    state.p2.vx = 0;
    state.p2.vy = 0;
    state.p2.facing = 1;
    state.p2.aimAngle = 0;
    state.p2.hurtTimer = 0;
    state.p2.invulnTimer = 0;
    state.p2.dodgeCooldown = 0;
    state.coop.p1PressTimer = 0;
    state.coop.p2PressTimer = 0;
    state.coop.reviveProgress = 0;
    state.coop.reviveTarget = null;
  } else if (state.companion.enabled) {
    state.companion.active = true;
    state.companion.catId = getPartnerCat(state.player.activeCat);
    state.companion.tactic = 'follow';
    state.companion.hurtTimer = 0;
    state.companion.invulnTimer = 0;
    state.companion.dodgeTimer = 0;
    state.companion.attackTimer = 0;
    placeCompanionBesidePlayer(state.companion, state.player.x, state.player.y, state.player.facing);
  }
  state.bannerText = '统计已重置 · 随时开练!';
  state.bannerTimer = 0.9;
  emitAudio(state, 'select', 0.95);
}

/** 对单个训练木桩造成反馈伤害（永不阵亡，更新实时 DPS / 峰值 / 摇晃 / 粒子 / 默契连携演练） */
function damageTrainingDummy(
  state: GameState,
  dummy: TrainingDummy,
  damage: number,
  knockDirX: number,
  knockDirY: number,
  isHeavy = false,
  tag?: string,
  drillId?: TrainingDrillId,
  sourceCat?: CatId,
  fromCompanion = false,
): void {
  if (!state.training.active) return;
  const hitCat: CatId = sourceCat ?? (fromCompanion ? state.companion.catId : state.player.activeCat);
  let finalDmg = Math.max(1, Math.round(damage));
  let tandemTriggered = false;
  let tandemBonus = 0;

  // 若 AI 伙伴在场或双人合作双方存活，训练木桩同样演示双猫交替「默契连携」与满层「心意相通」
  if (isTandemSynergyActive(state)) {
    const prevMark = dummy.tandemMarkCat;
    const prevTimer = dummy.tandemMarkTimer ?? 0;
    const prevCd = dummy.tandemCooldown ?? 0;
    if (prevMark && prevTimer > 0 && prevMark !== hitCat && prevCd <= 0) {
      tandemTriggered = true;
      tandemBonus = Math.max(TANDEM_MIN_BONUS, Math.round(finalDmg * TANDEM_BONUS_RATIO));
      finalDmg += tandemBonus;
      dummy.tandemMarkCat = hitCat;
      dummy.tandemMarkTimer = TANDEM_MARK_DURATION;
      dummy.tandemCooldown = TANDEM_COOLDOWN;
      triggerCompanionTandemFeedback(state, dummy.x, dummy.y - 12, tandemBonus);
    } else {
      dummy.tandemMarkCat = hitCat;
      dummy.tandemMarkTimer = TANDEM_MARK_DURATION;
    }
  }

  dummy.totalDamage += finalDmg;
  dummy.flashTimer = 0.095;
  dummy.wobbleTimer = isHeavy || tandemTriggered ? 0.36 : 0.24;
  dummy.wobbleDir = knockDirX >= 0 ? 1 : -1;
  // 轻微位移营造击飞分量，随后由弹性弹簧拉回原木十字底座
  const pushLen = Math.hypot(knockDirX, knockDirY) || 1;
  dummy.x += (knockDirX / pushLen) * (isHeavy ? 9 : 4);
  dummy.y += (knockDirY / pushLen) * (isHeavy ? 5 : 2);
  dummy.x = clamp(dummy.x, dummy.homeX - 18, dummy.homeX + 18);
  dummy.y = clamp(dummy.y, dummy.homeY - 10, dummy.homeY + 10);

  recordTrainingDamage(state.training, finalDmg, state.time);
  recordLiveDpsDamage(state.liveDps, finalDmg, hitCat, state.time, false);
  if (tag) state.training.lastActionTag = tandemTriggered ? '默契连携' : tag;
  bumpCombo(state, 1);
  if (!state.training.autoRefill) {
    addEnergy(state, hitCat, isHeavy ? 10 : 6);
    addSynergy(state, isHeavy ? 8 : 4);
  }
  emitAudio(state, 'hit_enemy', fromCompanion ? 0.45 : isHeavy ? 1.0 : 0.78);

  addFloatingText(
    state,
    tag ? `${finalDmg} ${tag}` : String(finalDmg),
    dummy.x + randRange(state, -5, 5),
    dummy.y - (tag === '破甲' || tag === '狮吼' ? 38 : isHeavy ? 28 : 22),
    isHeavy ? '#FFE45E' : '#FFFFFF',
    isHeavy ? 1.25 : 1.0,
    isHeavy ? 0.72 : 0.56,
  );
  if (hitCat === 'haru') {
    spawnBurst(state, 'fur_silver', dummy.x, dummy.y - 12, isHeavy ? 8 : 4, '#DCE2EA', '#6E7782', 26, 86);
  } else {
    spawnBurst(state, 'fur_gold', dummy.x, dummy.y - 12, isHeavy ? 8 : 4, '#F4ECE0', '#E6B873', 26, 86);
  }
  if (dummy.kind === 'straw') {
    spawnBurst(state, 'wood_chip', dummy.x, dummy.y - 14, isHeavy ? 6 : 3, '#E0B866', '#B6853C', 22, 74);
  } else {
    spawnBurst(state, 'spark', dummy.x, dummy.y - 14, isHeavy ? 6 : 3, '#8CF2FF', '#FFF0A6', 24, 80);
  }
  if (drillId) {
    recordDojoDrill(state, drillId);
  }
}

/** 检测扇形近战攻击命中的训练木桩 */
function hitTrainingDummiesInArc(
  state: GameState,
  x: number,
  y: number,
  angle: number,
  range: number,
  spread: number,
  damage: number,
  isHeavy: boolean,
  tag?: string,
  drillId?: TrainingDrillId,
  sourceCat?: CatId,
  fromCompanion = false,
): boolean {
  if (!state.training.active || state.trainingDummies.length === 0) return false;
  let hitAny = false;
  for (const d of state.trainingDummies) {
    if (isCircleInArc(x, y, angle, range, spread, d.x, d.y, d.radius)) {
      damageTrainingDummy(state, d, damage, Math.cos(angle), Math.sin(angle), isHeavy, tag, drillId, sourceCat, fromCompanion);
      hitAny = true;
    }
  }
  return hitAny;
}

/** 检测圆形震波命中的训练木桩 */
function hitTrainingDummiesInRadius(
  state: GameState,
  x: number,
  y: number,
  radius: number,
  damage: number,
  isHeavy: boolean,
  tag?: string,
  drillId?: TrainingDrillId,
  sourceCat?: CatId,
  fromCompanion = false,
): boolean {
  if (!state.training.active || state.trainingDummies.length === 0) return false;
  let hitAny = false;
  for (const d of state.trainingDummies) {
    if (Math.hypot(d.x - x, d.y - y) <= radius + d.radius) {
      damageTrainingDummy(state, d, damage, d.x - x || 1, d.y - y, isHeavy, tag, drillId, sourceCat, fromCompanion);
      hitAny = true;
    }
  }
  return hitAny;
}

/** 推进训练木桩弹性回正、滚动 DPS 衰减、慢速演武预警弹球与自动满能回血 */
function updateTrainingDojo(state: GameState, dt: number): void {
  if (!state.training.active) return;
  const p = state.player;
  const tr = state.training;
  tr.recentHitTimer = Math.max(0, tr.recentHitTimer - dt);
  recomputeTrainingDps(tr, state.time);

  // 自动回满大招能量与协同槽（不在释放瞬间回满，保证玩家清晰看到技能消耗动画）
  if (tr.autoRefill && p.ultTimer <= 0 && !state.duoUlt.active) {
    p.synergy = p.maxSynergy;
    p.roster.haru.energy = p.roster.haru.maxEnergy;
    p.roster.chuyi.energy = p.roster.chuyi.maxEnergy;
  }

  // 非受击硬直时温和回血，保证演练不中断
  const anyHurt = p.hurtTimer > 0 || (state.p2?.hurtTimer ?? 0) > 0;
  if (!anyHurt) {
    for (const id of ['haru', 'chuyi'] as const) {
      const v = p.roster[id];
      v.fainted = false;
      if (v.hp < v.maxHp) {
        v.hp = Math.min(v.maxHp, v.hp + 20 * dt);
      }
    }
  }

  for (const d of state.trainingDummies) {
    d.flashTimer = Math.max(0, d.flashTimer - dt);
    d.wobbleTimer = Math.max(0, d.wobbleTimer - dt);
    d.tandemCooldown = Math.max(0, (d.tandemCooldown ?? 0) - dt);
    if ((d.tandemMarkTimer ?? 0) > 0) {
      d.tandemMarkTimer = Math.max(0, (d.tandemMarkTimer ?? 0) - dt);
      if (d.tandemMarkTimer <= 0) d.tandemMarkCat = undefined;
    }
    // 弹簧拉回十字木底座原位
    const pull = 1 - Math.exp(-10 * dt);
    d.x += (d.homeX - d.x) * pull;
    d.y += (d.homeY - d.y) * pull;

    if (d.kind === 'sparring' && tr.sparringEnabled) {
      if (d.windupTimer > 0) {
        d.windupTimer -= dt;
        // 前段微追踪瞄准最近存活猫咪，最后 0.25s 锁定方向方便闪避
        if (d.windupTimer > 0.25) {
          const tgt = getNearestLivingFighter(state, d.x, d.y);
          d.orbAngle = Math.atan2(tgt.y - d.y, tgt.x - d.x);
        }
        if (d.windupTimer <= 0) {
          d.windupTimer = 0;
          d.attackCooldown = SPARRING_COOLDOWN;
          state.enemyOrbs.push({
            id: state.nextEntityId++,
            kind: 'static_orb',
            x: d.x + Math.cos(d.orbAngle) * 16,
            y: d.y - 10 + Math.sin(d.orbAngle) * 10,
            vx: Math.cos(d.orbAngle) * 108,
            vy: Math.sin(d.orbAngle) * 108,
            radius: 5,
            damage: 6,
            life: 3.4,
            maxLife: 3.4,
          });
          emitAudio(state, 'elite_zap', 0.65);
          spawnBurst(state, 'spark', d.x + Math.cos(d.orbAngle) * 14, d.y - 10, 5, '#8CF2FF', '#FFFFFF', 22, 68);
        }
      } else {
        d.attackCooldown -= dt;
        if (d.attackCooldown <= 0) {
          const tgt = getNearestLivingFighter(state, d.x, d.y);
          d.windupTimer = SPARRING_WINDUP_TIME;
          d.orbAngle = Math.atan2(tgt.y - d.y, tgt.x - d.x);
          emitAudio(state, 'robovac_warn', 0.62);
        }
      }
    }
  }
}

/** 切换暂停状态 */
export function togglePause(state: GameState): void {
  if (state.phase === 'playing') {
    state.phase = 'paused';
  } else if (state.phase === 'paused') {
    state.phase = 'playing';
  }
}

/**
 * 进入「自定义挑战房」沙盒对局（严格隔离所有局外存档、榜单、图鉴、成就、玩具箱与猫罐头）
 * - 支持自由起始波次（W1–W30）、固定场景主题、有序 Boss 组合（0 个=纯波次无尽混战）、词缀与 12 张开局词条；
 * - 完整兼容单人 / 智能 AI 伙伴 / 本地双人同屏合作模式，并锁定本局短码供暂停与结算复制分享。
 */
export function startCustomRoom(
  state: GameState,
  rawConfig: CustomRoomConfig,
  catId?: CatId,
): void {
  const isCoop = state.coop.enabled;
  const chosen = isCoop ? 'haru' : (catId ?? state.selectedStartCat);
  const config = normalizeCustomRoomConfig(rawConfig);
  const shareCode = encodeCustomRoomCode(config);
  const affixMods = computeBossAffixMods(config.affixes);

  if (!isCoop) {
    state.selectedStartCat = chosen;
  }
  state.training = createEmptyTrainingState();
  state.trainingDummies = [];
  state.micro = createEmptyMicroState(state.micro.records, state.dailyConfig.dateKey);
  state.customRoom = {
    active: true,
    config,
    shareCode,
    bossStageIndex: 0,
    totalBossStages: config.bosses.length,
    badges: normalizeCustomRoomBadges(state.customRoom.badges),
    newBadges: [],
  };
  state.mode = 'endless';
  state.activeAffixes = [...config.affixes];
  state.victory = false;
  state.runDuration = 0;
  state.pendingUpgradePicks = 0;
  state.newModeRecord = false;
  state.newBestScore = false;
  state.newBossUnlocks = [];
  state.newAchievements = [];
  state.newTitles = [];
  state.newToyboxUnlocks = [];
  state.runCansEarned = 0;
  state.runStats = createEmptyRunStats(chosen);
  state.arenaTheme = config.theme;
  state.themeTransitionTimer = 0;
  state.phase = 'playing';
  state.time = 0;
  state.nextEntityId = 1;
  state.player = createInitialPlayer(chosen);

  // 应用自定义开局强化词条（同步生效圆滚滚体质上限与静电蓬毛护盾）
  const upgrades = createEmptyUpgrades();
  let totalTaken = 0;
  for (const [uid, stacks] of Object.entries(config.upgrades)) {
    const id = uid as UpgradeId;
    if (typeof stacks === 'number' && stacks > 0) {
      upgrades[id] = stacks;
      totalTaken += stacks;
    }
  }
  state.upgrades = upgrades;
  state.upgradeChoices = [];
  state.totalUpgradesTaken = totalTaken;
  if (upgrades.chubby_heart > 0) {
    const bonusHp = upgrades.chubby_heart * 20;
    for (const id of ['haru', 'chuyi'] as const) {
      const vital = state.player.roster[id];
      vital.maxHp += bonusHp;
      vital.hp += bonusHp;
    }
  }
  if (upgrades.static_fluff > 0) {
    state.player.shieldCharges = upgrades.static_fluff;
  }
  if (config.fullEnergy) {
    state.player.synergy = state.player.maxSynergy;
    state.player.roster.haru.energy = state.player.roster.haru.maxEnergy;
    state.player.roster.chuyi.energy = state.player.roster.chuyi.maxEnergy;
  }

  const keepCompanionEnabled = isCoop ? false : state.companion.enabled;
  const keepCompanionCmd = state.companion.command;
  state.companion = createInitialCompanionState(chosen, keepCompanionEnabled, keepCompanionCmd);
  state.coop = createInitialCoopState(isCoop);
  if (isCoop) {
    state.coop.active = true;
    state.player.x = 212;
    state.player.y = 160;
    state.player.facing = 1;
    state.player.aimAngle = 0;
    state.p2 = createCoopP2Player(state.player);
    state.p2.x = 268;
    state.p2.y = 160;
    if (upgrades.static_fluff > 0) {
      state.p2.shieldCharges = upgrades.static_fluff;
    }
  } else {
    state.p2 = null;
    if (keepCompanionEnabled) {
      state.companion.active = true;
      placeCompanionBesidePlayer(state.companion, state.player.x, state.player.y, state.player.facing);
    }
  }

  state.enemies = [];
  state.enemyOrbs = [];
  state.projectiles = [];
  state.obstacles = createInitialObstacles(() => state.nextEntityId++, state.arenaTheme);
  state.pickups = [];
  state.particles = [];
  state.floatingTexts = [];
  state.wave = config.startWave;
  state.waveState = 'intro';
  state.waveTimer = 0.85;
  state.arenaEvent = createInitialArenaEventState();
  state.weather = createInitialWeatherState();
  resetEndlessTrialRun(state.endlessTrial);
  resetArenaEventForWave(state.arenaEvent, 1, state.mode);

  if (config.bosses.length > 0) {
    const firstBoss = config.bosses[0];
    const baseQueue = buildCustomBossQueue(state.wave, firstBoss);
    state.pendingSpawns = applyDoubleEliteToQueue(
      baseQueue,
      state.wave,
      'boss_rush',
      affixMods.hasDoubleElite,
    );
    state.bannerText = `自定义 1/${config.bosses.length} · ${BOSS_CODEX_DEFS[firstBoss].codeName} (W${state.wave})`;
  } else {
    // 0 个 Boss 时严格剔除标准波次中的 Boss，兑现纯波次混战语义
    const baseQueue = buildWaveQueue(state.wave).filter((k) => !isBossKind(k));
    const safeQueue: EnemyKind[] = baseQueue.length > 0 ? baseQueue : ['mouse', 'yarn'];
    state.pendingSpawns = applyDoubleEliteToQueue(
      safeQueue,
      state.wave,
      'endless',
      affixMods.hasDoubleElite,
    );
    state.bannerText = `自定义沙盒 · W${state.wave} ${ARENA_THEMES[config.theme].shortName}`;
  }
  state.spawnTimer = 0.2;
  state.bannerTimer = 1.45;
  state.eliteBannerShownWave = 0;
  state.score = 0;
  state.kills = 0;
  state.perfectDodges = 0;
  state.combo = 0;
  state.comboTimer = 0;
  state.maxCombo = 0;
  state.comboStyle = createInitialComboStyleState();
  state.hitstopTimer = 0;
  state.bulletTimeTimer = 0;
  state.shakeTimer = 0;
  state.shakeMagnitude = 0;
  state.ultSpotlightTimer = 0;
  state.duoUlt = createInitialDuoUlt();
  skipSkitState(state.skit);
  state.chainZapCooldown = 0;
  state.decorBall = createInitialDecorBall();
  state.liveDps = createEmptyLiveDpsState();
  emitAudio(state, 'wave_start', 1);
}

/**
 * 开启一局「限时微挑战」（`boss_echo` 残影速通 / `daily_bounty` 每日精英悬赏）
 * - 独立于主线波次、Boss 图鉴与成就系统，保留合理阶梯罐头与专属速度星级纪录；
 * - 战报以 `microKind` 标签收入 `battleHistory`，可在「战绩回顾」与对比曲线图中独立筛选。
 */
export function startMicroChallenge(
  state: GameState,
  kind: MicroChallengeId,
  options?: { bossKind?: import('./types').BossKind; catId?: CatId },
): void {
  const isCoop = state.coop.enabled;
  const chosen = isCoop ? 'haru' : (options?.catId ?? state.selectedStartCat);
  const dateKey = state.dailyConfig.dateKey;
  const def = MICRO_CHALLENGE_DEFS[kind];

  if (!isCoop) {
    state.selectedStartCat = chosen;
  }
  state.training = createEmptyTrainingState();
  state.trainingDummies = [];
  state.customRoom = createEmptyCustomRoomState(state.customRoom.badges);

  const echoBoss =
    kind === 'boss_echo' ? (options?.bossKind ?? getDailyEchoBoss(dateKey)) : null;
  const contract = kind === 'daily_bounty' ? getDailyBountyContract(dateKey) : null;
  const theme: ArenaThemeId =
    kind === 'boss_echo' && echoBoss
      ? BOSS_ECHO_THEME_MAP[echoBoss]
      : contract?.theme ?? 'living';

  state.micro = {
    active: true,
    kind,
    bossKind: echoBoss,
    bountyContract: contract,
    timeLimitSec: def.timeLimitSec,
    timeRemainingSec: def.timeLimitSec,
    timedOut: false,
    earnedStars: 0,
    newMicroRecord: false,
    microCansEarned: 0,
    records: normalizeMicroRecords(state.micro.records, dateKey),
  };

  state.mode = kind === 'boss_echo' ? 'boss_rush' : 'daily';
  state.activeAffixes = [];
  state.victory = false;
  state.runDuration = 0;
  state.pendingUpgradePicks = 0;
  state.newModeRecord = false;
  state.newBestScore = false;
  state.newBossUnlocks = [];
  state.newAchievements = [];
  state.newTitles = [];
  state.newToyboxUnlocks = [];
  state.runCansEarned = 0;
  state.runStats = createEmptyRunStats(chosen);
  state.arenaTheme = theme;
  state.themeTransitionTimer = 0;
  state.phase = 'playing';
  state.time = 0;
  state.nextEntityId = 1;
  if (contract) {
    // 每日悬赏锁定当日种子，保证同一天全服面对完全一致的刷新节奏
    state.rngState = contract.seed | 0;
  }

  state.player = createInitialPlayer(chosen);
  const upgrades = createEmptyUpgrades();
  let totalTaken = 0;
  if (kind === 'boss_echo') {
    upgrades.sharp_claws = 2;
    totalTaken = 2;
    state.player.synergy = 60;
    state.player.roster.haru.energy = state.player.roster.haru.maxEnergy;
    state.player.roster.chuyi.energy = state.player.roster.chuyi.maxEnergy;
  } else if (contract) {
    upgrades[contract.bonusUpgrade] = 1;
    totalTaken = 1;
    state.player.synergy = 40;
    state.player.roster.haru.energy = 75;
    state.player.roster.chuyi.energy = 75;
  }
  state.upgrades = upgrades;
  state.upgradeChoices = [];
  state.totalUpgradesTaken = totalTaken;
  if (upgrades.static_fluff > 0) {
    state.player.shieldCharges = upgrades.static_fluff;
  }

  const keepCompanionEnabled = isCoop ? false : state.companion.enabled;
  const keepCompanionCmd = state.companion.command;
  state.companion = createInitialCompanionState(chosen, keepCompanionEnabled, keepCompanionCmd);
  state.coop = createInitialCoopState(isCoop);
  if (isCoop) {
    state.coop.active = true;
    state.player.x = 212;
    state.player.y = 160;
    state.player.facing = 1;
    state.player.aimAngle = 0;
    state.p2 = createCoopP2Player(state.player);
    state.p2.x = 268;
    state.p2.y = 160;
    if (upgrades.static_fluff > 0) {
      state.p2.shieldCharges = upgrades.static_fluff;
    }
  } else {
    state.p2 = null;
    if (keepCompanionEnabled) {
      state.companion.active = true;
      placeCompanionBesidePlayer(state.companion, state.player.x, state.player.y, state.player.facing);
    }
  }

  state.enemies = [];
  state.enemyOrbs = [];
  state.projectiles = [];
  state.obstacles = createInitialObstacles(() => state.nextEntityId++, state.arenaTheme);
  state.pickups = [];
  state.particles = [];
  state.floatingTexts = [];
  state.wave = 1;
  state.waveState = 'intro';
  state.waveTimer = 0.65;
  state.arenaEvent = createInitialArenaEventState();
  state.weather = createInitialWeatherState();
  resetEndlessTrialRun(state.endlessTrial);
  resetArenaEventForWave(state.arenaEvent, 1, state.mode);

  if (kind === 'boss_echo' && echoBoss) {
    state.pendingSpawns = [echoBoss];
    state.bannerText = `残影速通 · ${BOSS_CODEX_DEFS[echoBoss].codeName} (${def.timeLimitSec}s)`;
  } else if (contract) {
    state.pendingSpawns = [...contract.waves[0]];
    state.bannerText = `${contract.title} · 1/2 (${def.timeLimitSec}s)`;
  } else {
    state.pendingSpawns = ['elite_mouse'];
    state.bannerText = def.name;
  }

  state.spawnTimer = 0.12;
  state.bannerTimer = 1.4;
  state.eliteBannerShownWave = 0;
  state.score = 0;
  state.kills = 0;
  state.perfectDodges = 0;
  state.combo = 0;
  state.comboTimer = 0;
  state.maxCombo = 0;
  state.comboStyle = createInitialComboStyleState();
  state.hitstopTimer = 0;
  state.bulletTimeTimer = 0;
  state.shakeTimer = 0;
  state.shakeMagnitude = 0;
  state.ultSpotlightTimer = 0;
  state.duoUlt = createInitialDuoUlt();
  skipSkitState(state.skit);
  state.chainZapCooldown = 0;
  state.decorBall = createInitialDecorBall();
  state.liveDps = createEmptyLiveDpsState();
  emitAudio(state, 'wave_start', 1);
}

/** 回到标题/选角画面 */
export function returnToTitle(state: GameState): void {
  state.phase = 'title';
  state.training = createEmptyTrainingState();
  state.trainingDummies = [];
  state.customRoom = createEmptyCustomRoomState(state.customRoom.badges);
  state.micro = createEmptyMicroState(state.micro.records, state.dailyConfig.dateKey);
  state.liveDps = createEmptyLiveDpsState();
  skipSkitState(state.skit);
  state.activeAffixes = [];
  state.mode = state.selectedStartMode;
  state.victory = false;
  state.runDuration = 0;
  state.pendingUpgradePicks = 0;
  state.newModeRecord = false;
  state.runStats = createEmptyRunStats(state.selectedStartCat);
  state.arenaTheme =
    state.selectedStartMode === 'boss_rush'
      ? 'living'
      : state.selectedStartMode === 'daily'
        ? state.dailyConfig.startTheme
        : state.selectedStartTheme;
  state.themeTransitionTimer = 0;
  state.enemies = [];
  state.enemyOrbs = [];
  state.projectiles = [];
  state.obstacles = createInitialObstacles(() => state.nextEntityId++, state.arenaTheme);
  state.pickups = [];
  state.particles = [];
  state.floatingTexts = [];
  state.bannerTimer = 0;
  state.eliteBannerShownWave = 0;
  state.arenaEvent = createInitialArenaEventState();
  state.weather = createInitialWeatherState();
  resetEndlessTrialRun(state.endlessTrial);
  state.combo = 0;
  state.comboTimer = 0;
  state.maxCombo = 0;
  state.comboStyle = createInitialComboStyleState();
  state.hitstopTimer = 0;
  state.bulletTimeTimer = 0;
  state.shakeTimer = 0;
  state.ultSpotlightTimer = 0;
  state.duoUlt = createInitialDuoUlt();
  state.upgrades = createEmptyUpgrades();
  state.upgradeChoices = [];
  state.totalUpgradesTaken = 0;
  state.chainZapCooldown = 0;
  state.decorBall = createInitialDecorBall();
  state.player = createInitialPlayer(state.selectedStartCat);
  state.companion = createInitialCompanionState(
    state.selectedStartCat,
    state.companion.enabled,
    state.companion.command,
  );
  state.coop = createInitialCoopState(state.coop.enabled);
  state.p2 = null;
}

/**
 * 设置「本地双人同屏合作模式」开关（与 AI 伙伴实验开关互斥）
 * - 开启后 P1 固定操控 Haru（WASD），P2 固定操控 Chuyi（方向键）
 * - 支持标题页预设，也支持战斗/道场中实时切入或切回单人
 */
export function setCoopEnabled(state: GameState, enabled: boolean): boolean {
  const prev = state.coop.enabled;
  state.coop.enabled = enabled;
  if (prev === enabled) {
    if (enabled && state.phase === 'playing' && (!state.coop.active || !state.p2)) {
      state.coop.active = true;
      state.companion.active = false;
      state.player.activeCat = 'haru';
      state.player.radius = CAT_CONFIGS.haru.radius;
      state.p2 = createCoopP2Player(state.player);
    }
    return enabled;
  }

  if (enabled) {
    // 双人模式与 AI 协战互斥，开启时自动关闭 AI 伙伴
    state.companion.enabled = false;
    state.companion.active = false;
    state.companion.syncStacks = 0;
    state.companion.syncTimer = 0;
    if (state.phase === 'playing' || state.phase === 'paused' || state.phase === 'upgrade') {
      state.coop.active = true;
      clearDuoResonance(state.coop);
      state.coop.reviveProgress = 0;
      state.coop.reviveTarget = null;
      state.player.activeCat = 'haru';
      state.player.radius = CAT_CONFIGS.haru.radius;
      state.p2 = createCoopP2Player(state.player);
      spawnBurst(state, 'fur_gold', state.p2.x, state.p2.y - 6, 10, '#FAF5EC', '#E6B873', 25, 82);
      state.bannerText = '双人合作启动! P1 Haru / P2 Chuyi';
      state.bannerTimer = 1.25;
      emitAudio(state, 'swap', 0.9);
    } else {
      state.selectedStartCat = 'haru';
      state.player.activeCat = 'haru';
      emitAudio(state, 'select', 0.85);
    }
  } else {
    state.coop.active = false;
    clearDuoResonance(state.coop);
    state.coop.reviveProgress = 0;
    state.coop.reviveTarget = null;
    if (state.p2) {
      spawnBurst(state, 'fur_gold', state.p2.x, state.p2.y - 6, 8, '#FAF5EC', '#E6B873', 20, 68);
      state.p2 = null;
      state.bannerText = '已切换回单人模式';
      state.bannerTimer = 0.9;
    }
    // 若 P1 在双人退出时恰好倒下而 P2 存活，自动接管存活猫避免瞬死
    if (state.phase === 'playing' && state.player.roster[state.player.activeCat].fainted) {
      const partnerId = getPartnerCat(state.player.activeCat);
      if (!state.player.roster[partnerId].fainted) {
        state.player.activeCat = partnerId;
        state.player.radius = CAT_CONFIGS[partnerId].radius;
      }
    }
    emitAudio(state, 'select', 0.8);
  }
  return enabled;
}

/** 切换本地双人同屏合作模式 */
export function toggleCoopMode(state: GameState): boolean {
  return setCoopEnabled(state, !state.coop.enabled);
}

/**
 * 设置「智能猫咪 AI 援护跟随伙伴」实验开关
 * 支持标题页预设，也支持正式战斗/招式道场中实时召唤或退场休整。
 */
export function setCompanionAiEnabled(state: GameState, enabled: boolean): boolean {
  const prev = state.companion.enabled;
  state.companion.enabled = enabled;
  state.companion.catId = getPartnerCat(state.player.activeCat);
  if (prev === enabled) {
    if (enabled && state.phase === 'playing' && !state.companion.active) {
      state.companion.active = true;
      placeCompanionBesidePlayer(state.companion, state.player.x, state.player.y, state.player.facing);
    }
    return enabled;
  }

  if (enabled) {
    // AI 伙伴与本地双人合作互斥，开启 AI 伙伴时自动退出双人模式
    if (state.coop.enabled || state.coop.active) {
      state.coop.enabled = false;
      state.coop.active = false;
      clearDuoResonance(state.coop);
      state.coop.reviveProgress = 0;
      state.coop.reviveTarget = null;
      state.p2 = null;
    }
    if (state.phase === 'playing' || state.phase === 'paused' || state.phase === 'upgrade') {
      const partnerId = getPartnerCat(state.player.activeCat);
      const partnerVital = state.player.roster[partnerId];
      state.companion.active = true;
      state.companion.catId = partnerId;
      state.companion.radius = CAT_CONFIGS[partnerId].radius;
      state.companion.tactic = partnerVital.fainted ? 'resting' : 'follow';
      state.companion.anim = partnerVital.fainted ? 'hurt' : 'idle';
      state.companion.animTime = 0;
      state.companion.attackTimer = 0;
      state.companion.dodgeTimer = 0;
      state.companion.hurtTimer = 0;
      state.companion.invulnTimer = 0.65;
      placeCompanionBesidePlayer(state.companion, state.player.x, state.player.y, state.player.facing);
      if (partnerId === 'haru') {
        spawnBurst(state, 'fur_silver', state.companion.x, state.companion.y - 6, 10, '#F2F4F7', '#8EA6C2', 25, 82);
      } else {
        spawnBurst(state, 'fur_gold', state.companion.x, state.companion.y - 6, 10, '#FAF5EC', '#E6B873', 25, 82);
      }
      if (!state.training.active || state.phase === 'playing') {
        state.bannerText = partnerVital.fainted
          ? `AI ${CAT_CONFIGS[partnerId].name} 休整中 · [F]可唤醒`
          : `AI 伙伴 ${CAT_CONFIGS[partnerId].name} 参战!`;
        state.bannerTimer = 1.05;
      }
      emitAudio(state, 'swap', 0.85);
    } else {
      emitAudio(state, 'select', 0.85);
    }
  } else {
    if (state.companion.active) {
      const oldId = state.companion.catId;
      if (oldId === 'haru') {
        spawnBurst(state, 'fur_silver', state.companion.x, state.companion.y - 6, 8, '#F2F4F7', '#8EA6C2', 20, 68);
      } else {
        spawnBurst(state, 'fur_gold', state.companion.x, state.companion.y - 6, 8, '#FAF5EC', '#E6B873', 20, 68);
      }
      state.bannerText = `${CAT_CONFIGS[oldId].name} 退场休整`;
      state.bannerTimer = 0.85;
    }
    state.companion.active = false;
    state.companion.attackTimer = 0;
    state.companion.dodgeTimer = 0;
    state.companion.commandBannerTimer = 0;
    state.companion.syncStacks = 0;
    state.companion.syncTimer = 0;
    state.companion.tactic = 'follow';
    emitAudio(state, 'select', 0.8);
  }
  return enabled;
}

/** 切换「智能猫咪 AI 援护跟随伙伴」实验开关 */
export function toggleCompanionAi(state: GameState): boolean {
  return setCompanionAiEnabled(state, !state.companion.enabled);
}

/** 触发双猫交替命中「默契连携」的协同层数、能量、粒子与音效反馈 */
function triggerCompanionTandemFeedback(
  state: GameState,
  x: number,
  y: number,
  bonusDmg: number,
): void {
  const c = state.companion;
  const prevStacks = c.syncStacks;
  c.syncStacks = Math.min(TANDEM_MAX_SYNC_STACKS, c.syncStacks + 1);
  c.syncTimer = TANDEM_SYNC_DURATION;
  c.tandemCount += 1;
  if (!state.training.active) {
    state.runStats.tandemStrikes = (state.runStats.tandemStrikes ?? 0) + 1;
  }
  addSynergy(state, TANDEM_SYNERGY_BONUS);
  addEnergy(state, state.player.activeCat, TANDEM_ENERGY_BONUS);
  emitAudio(state, 'tandem_strike', 0.9);
  state.particles.push({
    kind: 'tandem_burst',
    x,
    y,
    vx: 0,
    vy: 0,
    size: c.syncStacks >= TANDEM_MAX_SYNC_STACKS ? 22 : 16,
    color: '#A8E4FF',
    colorAlt: '#FFE07A',
    angle: randRange(state, 0, Math.PI * 0.5),
    life: 0.34,
    maxLife: 0.34,
  });
  const text = c.syncStacks >= TANDEM_MAX_SYNC_STACKS && prevStacks < TANDEM_MAX_SYNC_STACKS
    ? `心意相通! +${bonusDmg}`
    : `连携+${bonusDmg}`;
  addFloatingText(state, text, x, y - 24, c.syncStacks >= TANDEM_MAX_SYNC_STACKS ? '#FFF09E' : '#B8F2FF', 1.12, 0.85);
}

/**
 * 设置 AI 伙伴战术指令（护主 / 突袭 / 风筝）
 * 支持标题页预设、设置/暂停菜单切换及局内快捷键实时下令。
 */
export function setCompanionCommand(
  state: GameState,
  command: import('./types').CompanionCommand,
  showFeedback = true,
): import('./types').CompanionCommand {
  const c = state.companion;
  const changed = c.command !== command;
  c.command = command;
  const def = COMPANION_COMMAND_DEFS[command];
  if (showFeedback && (state.phase === 'playing' || state.phase === 'paused' || state.phase === 'upgrade')) {
    c.commandBannerTimer = 1.4;
    c.commandCooldown = 0.16;
    if (c.active) {
      state.particles.push({
        kind: 'charge_ring',
        x: c.x,
        y: c.y + 2,
        vx: 0,
        vy: 0,
        size: 24,
        color: def.color,
        colorAlt: def.borderColor,
        angle: 0,
        life: 0.28,
        maxLife: 0.28,
      });
      addFloatingText(state, `${def.shortName}!`, c.x, c.y - 78, def.color, 0.96, 0.8);
    }
    if (changed) {
      emitAudio(state, 'command_switch', 0.85);
    } else {
      emitAudio(state, 'select', 0.65);
    }
  } else if (changed && showFeedback) {
    emitAudio(state, 'select', 0.72);
  }
  return c.command;
}

/** 按护主 → 突袭 → 风筝顺序轮换 AI 伙伴战术指令（供快捷键 [G] / [4] 调用） */
export function cycleCompanionCommand(state: GameState): import('./types').CompanionCommand {
  if (!state.companion.enabled) {
    state.bannerText = '请先开启「AI 协战」再切换战术';
    state.bannerTimer = 1.05;
    emitAudio(state, 'select', 0.6);
    return state.companion.command;
  }
  if (state.companion.commandCooldown > 0) {
    return state.companion.command;
  }
  const next = getNextCompanionCommand(state.companion.command);
  return setCompanionCommand(state, next, true);
}

/** 递增连击并刷新计时器与连击评级（C→B→A→S→SS→喵星传说） */
function bumpCombo(state: GameState, amount = 1): void {
  state.combo += amount;
  state.comboTimer = COMBO_EXPIRE_TIME + computeEndlessTrialMods(state.endlessTrial).comboExpireBonusSec;
  if (state.combo > state.maxCombo) {
    state.maxCombo = state.combo;
  }
  const rankRes = updateComboStyleRank(state.comboStyle, state.combo);
  if (rankRes.rankedUp) {
    const def = getComboRankDef(rankRes.nextRank);
    const idx = getComboRankIndex(rankRes.nextRank);
    if (def) {
      // 升阶时播放递增清脆音色，高阶（S/SS/喵星传说）补出像素星芒庆祝与短促跳字
      emitAudio(state, 'combo_rank_up', Math.min(1.12, 0.72 + idx * 0.08));
      if (idx >= getComboRankIndex('S')) {
        const p = state.player;
        const count = rankRes.nextRank === 'legend' ? 8 : 4;
        for (let i = 0; i < count; i++) {
          const ang = (Math.PI * 2 * i) / count;
          state.particles.push({
            kind: 'combo_beat_star',
            x: p.x + Math.cos(ang) * 14,
            y: p.y - 16 + Math.sin(ang) * 10,
            vx: Math.cos(ang) * 42,
            vy: Math.sin(ang) * 28 - 14,
            size: rankRes.nextRank === 'legend' ? 9 : 7,
            color: def.textColor,
            colorAlt: def.borderColor,
            angle: ang,
            life: 0.36,
            maxLife: 0.36,
          });
        }
        addFloatingText(
          state,
          formatComboRankBanner(rankRes.nextRank),
          p.x,
          Math.max(54, p.y - 36),
          def.textColor,
          rankRes.nextRank === 'legend' ? 1.25 : 1.12,
          0.95,
        );
      }
    }
  }
  // 局内「连击评级联动挑战」：每局首次达成 S / SS / 喵星传说发放一次性突破奖励（沙盒仅保留视觉/分/回复乐趣，严禁发罐/记生涯统计）
  const newlyClaimedMilestones = claimComboMilestonesForRank(state.comboStyle, rankRes.nextRank);
  if (newlyClaimedMilestones.length > 0) {
    const p = state.player;
    for (const reward of newlyClaimedMilestones) {
      state.score += reward.bonusScore;
      addEnergy(state, p.activeCat, reward.bonusEnergy);
      addSynergy(state, reward.bonusSynergy);
      if (state.coop.active && state.p2 && !p.roster.chuyi.fainted) {
        addEnergy(state, 'chuyi', Math.round(reward.bonusEnergy * 0.7));
      }
      if (reward.bonusHeal > 0) {
        for (const cid of ['haru', 'chuyi'] as const) {
          const v = p.roster[cid];
          if (!v.fainted) {
            v.hp = Math.min(v.maxHp, v.hp + reward.bonusHeal);
          }
        }
      }
      if (!isSandboxRun(state)) {
        if (reward.rank === 'S') state.meta.stats.totalComboSRanks += 1;
        else if (reward.rank === 'SS') state.meta.stats.totalComboSSRanks += 1;
        else if (reward.rank === 'legend') state.meta.stats.totalComboLegendRanks += 1;
        awardMetaCans(state, reward.bonusCans);
      }
      emitAudio(state, reward.rank === 'legend' ? 'synergy_lucky' : 'combo_rank_up', reward.rank === 'legend' ? 1.1 : 1.0);
      addFloatingText(
        state,
        isSandboxRun(state)
          ? `${reward.title}! +${reward.bonusScore}分`
          : `${reward.title}! +${reward.bonusScore}分 +${reward.bonusCans}罐`,
        p.x,
        Math.max(54, p.y - 48),
        reward.accentColor,
        reward.rank === 'legend' ? 1.2 : 1.05,
        1.15,
      );
      if (reward.rank === 'legend' && state.phase === 'playing') {
        state.bannerText = `喵星传说达成! +${reward.bonusScore}分`;
        state.bannerTimer = 1.8;
      }
      const starCount = reward.rank === 'legend' ? 10 : reward.rank === 'SS' ? 6 : 4;
      for (let i = 0; i < starCount; i++) {
        const ang = (Math.PI * 2 * i) / starCount;
        state.particles.push({
          kind: 'lucky_star',
          x: p.x + Math.cos(ang) * 10,
          y: p.y - 16 + Math.sin(ang) * 8,
          vx: Math.cos(ang) * (28 + (i % 2) * 18),
          vy: Math.sin(ang) * 24 - 18,
          size: reward.rank === 'legend' ? 8 : 6,
          color: reward.accentColor,
          colorAlt: '#FFFFFF',
          angle: ang,
          life: 0.48,
          maxLife: 0.48,
        });
      }
    }
    if (!isSandboxRun(state)) {
      checkAndUnlockAchievements(state, true);
      checkAndUnlockToybox(state, true);
    }
  } else if (state.combo >= 25 && !state.meta.achievements.combo_25) {
    checkAndUnlockAchievements(state, true);
  }
}

/** 给指定猫咪补充能量（受猫薄荷增益与重爪冲击波词条影响） */
function addEnergy(state: GameState, catId: CatId, baseAmount: number): void {
  const vital = state.player.roster[catId];
  if (vital.fainted) return;
  const mods = computeUpgradeMods(state.upgrades);
  const catnipOn =
    state.coop.active && catId === 'chuyi'
      ? (state.p2?.catnipTimer ?? 0) > 0
      : state.player.catnipTimer > 0;
  const mult = (catnipOn ? 1.5 : 1) * mods.energyGainMult * getWeatherMods(state.weather).energyGainMult;
  vital.energy = clamp(vital.energy + baseAmount * mult, 0, vital.maxEnergy);
}

/** 增长双猫合体协同值（受猫薄荷、「双猫默契羁绊」、实时默契层数与连击评级加成） */
function addSynergy(state: GameState, baseAmount: number): void {
  if (state.duoUlt.active) return;
  const p = state.player;
  const mods = computeUpgradeMods(state.upgrades);
  const syncMult = isTandemSynergyActive(state)
    ? computeCompanionSyncMods(state.companion.syncStacks).synergyGainMult
    : 1;
  const styleMult = getComboRankDef(state.comboStyle.rank)?.synergyGainMult ?? 1;
  const anyCatnip = p.catnipTimer > 0 || (state.coop.active && (state.p2?.catnipTimer ?? 0) > 0);
  const mult =
    (anyCatnip ? 1.25 : 1) *
    mods.synergyGainMult *
    syncMult *
    styleMult *
    getWeatherMods(state.weather).synergyGainMult *
    computeEndlessTrialMods(state.endlessTrial).synergyGainMult;
  p.synergy = clamp(p.synergy + baseAmount * mult, 0, p.maxSynergy);
}

/** 生成一批毛絮/火星粒子 */
function spawnBurst(
  state: GameState,
  kind: 'spark' | 'fur_silver' | 'fur_gold' | 'wood_chip' | 'dust' | 'steam_puff',
  x: number,
  y: number,
  count: number,
  color: string,
  colorAlt?: string,
  speedMin = 24,
  speedMax = 88,
): void {
  for (let i = 0; i < count; i++) {
    const angle = randRange(state, 0, Math.PI * 2);
    const speed = randRange(state, speedMin, speedMax);
    const maxLife = randRange(state, 0.22, 0.48);
    state.particles.push({
      kind,
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - (kind === 'wood_chip' ? 28 : 8),
      size: randRange(state, 2, 4),
      color: i % 2 === 0 || !colorAlt ? color : colorAlt,
      angle,
      life: maxLife,
      maxLife,
    });
  }
}

/** 触发双猫天气共鸣的轻提示：刷新 HUD 边框脉冲，首次触发时弹出短促彩色跳字与水晶泛音铃 */
function notifyWeatherResonance(
  state: GameState,
  id: WeatherResonanceId,
  x: number,
  y: number,
): void {
  if (!markWeatherResonanceTriggered(state.weather, id)) return;
  const def = WEATHER_RESONANCE_DEFS[id];
  emitAudio(state, 'weather_resonance', 0.85);
  addFloatingText(state, def.hintText, x, Math.max(56, y - 34), def.accentColor, 0.96, 1.05);
}

/** 生成细雨霜晶十字雪花碎粒（深海青描边 + 冰蓝雪晶） */
function spawnFrostPrismBurst(state: GameState, x: number, y: number, count: number): void {
  for (let i = 0; i < count; i++) {
    const ang = randRange(state, 0, Math.PI * 2);
    const spd = randRange(state, 22, 68);
    state.particles.push({
      kind: 'frost_prism',
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 12,
      size: Math.round(randRange(state, 3, 5)),
      color: i % 2 === 0 ? '#FFFFFF' : '#9EEFFF',
      colorAlt: '#64D8FF',
      angle: ang,
      life: randRange(state, 0.28, 0.44),
      maxLife: 0.44,
    });
  }
}

/** 在指定位置生成金辉暮霞棱镜折射环 */
function spawnSunPrismRing(state: GameState, x: number, y: number, size: number, angle: number): void {
  state.particles.push({
    kind: 'sun_prism',
    x,
    y,
    vx: 0,
    vy: 0,
    size,
    color: '#FFF2B2',
    colorAlt: '#FFAD7A',
    angle,
    life: 0.42,
    maxLife: 0.42,
  });
}

/** 在地板留下轻雪猫爪肉垫印，超过上限自动淘汰最旧脚印保证帧率稳定 */
function pushSnowPawPrint(
  state: GameState,
  catId: CatId,
  x: number,
  y: number,
  angle: number,
  side: 1 | -1,
  isKnead = false,
): void {
  let printCount = 0;
  let oldestIdx = -1;
  for (let i = 0; i < state.particles.length; i++) {
    if (state.particles[i].kind === 'paw_print') {
      if (oldestIdx === -1) oldestIdx = i;
      printCount += 1;
    }
  }
  if (printCount >= WEATHER_RESONANCE_MODS.snowMaxPrints && oldestIdx >= 0) {
    state.particles.splice(oldestIdx, 1);
  }
  const latAng = angle + (Math.PI / 2) * side;
  const latOffset = isKnead ? 5 : 3.5;
  const fwdOffset = isKnead ? 6 : 0;
  const px = clamp(x + Math.cos(latAng) * latOffset + Math.cos(angle) * fwdOffset, ARENA_BOUNDS.left + 4, ARENA_BOUNDS.right - 4);
  const py = clamp(y + 3 + Math.sin(latAng) * (latOffset * 0.55) + Math.sin(angle) * (fwdOffset * 0.5), ARENA_BOUNDS.top + 4, ARENA_BOUNDS.bottom - 2);
  state.particles.push({
    kind: 'paw_print',
    x: px,
    y: py,
    vx: 0,
    vy: 0,
    size: catId === 'chuyi' ? 8 : 6,
    color: catId === 'chuyi' ? '#9C725D' : '#252B34',
    angle: angle + Math.PI / 2,
    life: WEATHER_RESONANCE_MODS.snowPrintLife,
    maxLife: WEATHER_RESONANCE_MODS.snowPrintLife,
    catId,
  });
  // 踩雪时带出极轻的两粒冰白雪沫
  if (!isKnead || Math.floor(state.time * 10) % 2 === 0) {
    state.particles.push({
      kind: 'spark',
      x: px,
      y: py - 1,
      vx: -Math.cos(angle) * 14 + side * 6,
      vy: -12,
      size: 1.5,
      color: '#FFFFFF',
      angle: 0,
      life: 0.24,
      maxLife: 0.24,
    });
  }
}

/** 根据移动位移驱动天气共鸣脚印（轻雪）或飞叶蓬毛（暖风） */
function stepWeatherMovementResonance(
  state: GameState,
  catId: CatId,
  x: number,
  y: number,
  dist: number,
  moveAngle: number,
  tracker: { weatherStepDist?: number; weatherStepSide?: 1 | -1 },
): void {
  if (!state.weather.enabled || dist <= 0.1) return;
  if (state.weather.current === 'snow_flurry') {
    const nextDist = (tracker.weatherStepDist ?? 0) + dist;
    if (nextDist >= WEATHER_RESONANCE_MODS.snowStepDistance) {
      const nextSide: 1 | -1 = (tracker.weatherStepSide ?? 1) === 1 ? -1 : 1;
      tracker.weatherStepDist = nextDist - WEATHER_RESONANCE_MODS.snowStepDistance;
      tracker.weatherStepSide = nextSide;
      pushSnowPawPrint(state, catId, x, y, moveAngle, nextSide, false);
      notifyWeatherResonance(state, 'snow_pawprints', x, y);
    } else {
      tracker.weatherStepDist = nextDist;
    }
  } else if (state.weather.current === 'breeze') {
    const nextDist = (tracker.weatherStepDist ?? 0) + dist;
    if (nextDist >= WEATHER_RESONANCE_MODS.breezeStepDistance) {
      tracker.weatherStepDist = nextDist - WEATHER_RESONANCE_MODS.breezeStepDistance;
      spawnFlutterBurst(state, 'petal', x, y - 8, 1, ['#98F0B4', '#FFD698', '#FFF8DC'], '#2A4F38', 18, 40);
      spawnBurst(
        state,
        catId === 'haru' ? 'fur_silver' : 'fur_gold',
        x,
        y - 6,
        1,
        catId === 'haru' ? '#DCE2EA' : '#F4ECE0',
        catId === 'haru' ? '#9AA3AE' : '#E0A863',
        12,
        28,
      );
      notifyWeatherResonance(state, 'breeze_fluff', x, y);
    } else {
      tracker.weatherStepDist = nextDist;
    }
  }
}

/** 在指定位置生成掉落物（支持罐头幸运星升罐与防递归 bonus 标记） */
export function spawnPickup(
  state: GameState,
  kind: PickupKind,
  x: number,
  y: number,
  isBonus = false,
): void {
  let finalKind = kind;
  if (!isBonus && kind === 'fish') {
    const mods = computeUpgradeMods(state.upgrades);
    if (mods.canUpgradeChance > 0 && nextRand(state) < mods.canUpgradeChance) {
      finalKind = 'can';
    }
  }
  const clamped = { x, y, radius: 7 };
  clampToArena(clamped);
  state.pickups.push({
    id: state.nextEntityId++,
    kind: finalKind,
    x: clamped.x,
    y: clamped.y,
    bobPhase: randRange(state, 0, Math.PI * 2),
    life: 16,
    isBonus: isBonus || undefined,
  });
}

/** 喷射飘舞的书页、花瓣或咖啡热气像素粒子（热气轻盈上浮，书页与花瓣柔和飘落） */
function spawnFlutterBurst(
  state: GameState,
  kind: 'paper_leaf' | 'petal' | 'steam_puff',
  x: number,
  y: number,
  count: number,
  colors: readonly string[],
  altColor: string,
  minSpeed: number,
  maxSpeed: number,
): void {
  for (let i = 0; i < count; i++) {
    const a = randRange(state, 0, Math.PI * 2);
    const sp = randRange(state, minSpeed, maxSpeed);
    const col = colors[i % colors.length];
    const life = kind === 'steam_puff' ? randRange(state, 0.55, 0.9) : randRange(state, 0.55, 0.95);
    state.particles.push({
      kind,
      x: x + randRange(state, -6, 6),
      y: y + randRange(state, -6, 4),
      vx: kind === 'steam_puff' ? Math.cos(a) * sp * 0.45 : Math.cos(a) * sp,
      vy:
        kind === 'steam_puff'
          ? -randRange(state, 22, 42)
          : Math.sin(a) * sp * 0.55 - randRange(state, 26, 56),
      size: kind === 'petal' ? (i % 2 === 0 ? 3 : 2) : kind === 'steam_puff' ? (i % 2 === 0 ? 4 : 3) : 4,
      color: col,
      colorAlt: altColor,
      angle: randRange(state, 0, Math.PI * 2),
      life,
      maxLife: life,
    });
  }
}

/** 对单个障碍物造成伤害（纸箱裂开掉落；书房小书堆倒塌掀翻书浪击退敌人；阳台花盆碎裂飞散花瓣且高概率掉猫薄荷；温室青釉盆栽碎裂绽放花瓣并散发花露微疗） */
function damageObstacle(
  state: GameState,
  obs: Obstacle,
  damage: number,
  pushDirX?: number,
  pushDirY?: number,
): void {
  if (!obs.destructible || obs.hp <= 0) return;
  const rawDx = pushDirX ?? obs.x - state.player.x;
  const rawDy = pushDirY ?? obs.y - state.player.y;
  const dirLen = Math.hypot(rawDx, rawDy) || 1;
  const nx = rawDx / dirLen;
  const ny = rawDy / dirLen;

  obs.hp -= damage;
  obs.flashTimer = 0.09;
  obs.wobbleTimer = obs.kind === 'bookStack' ? 0.3 : 0.18;
  obs.toppleDirX = nx >= 0 ? 1 : -1;

  if (obs.kind === 'bookStack') {
    emitAudio(state, 'box_hit', 0.72);
    spawnFlutterBurst(state, 'paper_leaf', obs.x, obs.y - 10, 4, ['#FAF4E6', '#E3D4B7'], '#BDA988', 18, 52);
  } else if (obs.kind === 'planter') {
    emitAudio(state, 'box_hit', 0.75);
    spawnBurst(state, 'wood_chip', obs.x, obs.y - 6, 3, '#BF694E', '#E09475', 18, 56);
    spawnFlutterBurst(state, 'petal', obs.x, obs.y - 12, 3, ['#FF99B2', '#FFF0A6', '#5D9B66'], '#2D5E3F', 18, 50);
  } else if (obs.kind === 'greenhousePot') {
    emitAudio(state, 'box_hit', 0.74);
    spawnBurst(state, 'wood_chip', obs.x, obs.y - 6, 3, '#6AA5AA', '#D8F2EF', 18, 56);
    spawnFlutterBurst(state, 'petal', obs.x, obs.y - 12, 4, ['#FFCBD8', '#F28FAA', '#FFF4DE', '#6FC07D'], '#255A44', 18, 52);
  } else if (obs.kind === 'cafeMug') {
    emitAudio(state, 'box_hit', 0.72);
    spawnBurst(state, 'wood_chip', obs.x, obs.y - 6, 3, '#F2E6D2', '#AE6334', 18, 54);
    spawnFlutterBurst(state, 'steam_puff', obs.x, obs.y - 14, 3, ['#FFF8EC', '#EADBC8'], '#C9B29A', 12, 28);
  } else if (obs.kind === 'onsenTub') {
    emitAudio(state, 'box_hit', 0.72);
    spawnBurst(state, 'wood_chip', obs.x, obs.y - 6, 3, '#D8A66C', '#875930', 18, 54);
    spawnBurst(state, 'spark', obs.x, obs.y - 10, 3, '#98EBF6', '#FFFFFF', 14, 42);
    spawnFlutterBurst(state, 'steam_puff', obs.x, obs.y - 15, 3, ['#FFFFFF', '#DCF2FA'], '#B8DEEC', 12, 26);
  } else {
    emitAudio(state, 'box_hit', 0.8);
    spawnBurst(state, 'wood_chip', obs.x, obs.y - 6, 4, '#C69054', '#E6B778', 22, 65);
  }

  if (obs.hp <= 0) {
    if (!state.training.active) {
      state.score += 50;
    }
    if (!isSandboxRun(state)) {
      state.meta.stats.totalBoxesBroken += 1;
    }

    if (obs.kind === 'bookStack') {
      emitAudio(state, 'book_topple', 1);
      addShake(state, 3.0, 0.15);
      spawnFlutterBurst(state, 'paper_leaf', obs.x, obs.y - 10, 14, ['#FAF4E6', '#F0E2C4', '#E8C474'], '#BDA988', 26, 98);
      spawnBurst(state, 'wood_chip', obs.x, obs.y - 6, 6, '#963E4A', '#356B52', 20, 74);
      state.particles.push({
        kind: 'slam_ring',
        x: obs.x,
        y: obs.y,
        vx: 0,
        vy: 0,
        size: 56,
        color: '#FAF4E6',
        colorAlt: '#8E6A47',
        angle: 0,
        life: 0.28,
        maxLife: 0.28,
      });
      addFloatingText(
        state,
        state.training.active ? '哗啦!' : '哗啦! +50',
        obs.x,
        obs.y - 18,
        '#FAF4E6',
        0.9,
        0.65,
      );

      // 书堆倒塌书浪冲击：震击 58px 内敌方（14 基础伤害 + 沿推倒方向轻击退，可打断普通追击）
      for (const enemy of state.enemies) {
        if (enemy.hp <= 0) continue;
        const edx = enemy.x - obs.x;
        const edy = enemy.y - obs.y;
        const dist = Math.hypot(edx, edy);
        if (dist <= 58 + enemy.radius) {
          const kx = dist > 1 ? edx / dist : nx;
          const ky = dist > 1 ? edy / dist : ny;
          damageEnemy(
            state,
            enemy,
            14,
            kx * 135 + nx * 45,
            ky * 135 + ny * 45,
            0.22,
            false,
            false,
            false,
          );
        }
      }
      hitTrainingDummiesInRadius(state, obs.x, obs.y, 58, 14, false, '书浪');
      state.enemies = state.enemies.filter((e) => e.hp > 0);
    } else if (obs.kind === 'planter') {
      emitAudio(state, 'planter_break', 1);
      addShake(state, 2.2, 0.11);
      spawnBurst(state, 'wood_chip', obs.x, obs.y - 6, 10, '#BF694E', '#7E3D2E', 28, 96);
      spawnFlutterBurst(state, 'petal', obs.x, obs.y - 10, 12, ['#FF99B2', '#FFF0A6', '#76BA74', '#4A8759'], '#2D5E3F', 24, 92);
      addFloatingText(
        state,
        state.training.active ? '碎啦!' : '+50',
        obs.x,
        obs.y - 16,
        '#FFD2E0',
        0.9,
        0.6,
      );
    } else if (obs.kind === 'greenhousePot') {
      emitAudio(state, 'pot_shatter', 1);
      addShake(state, 2.3, 0.12);
      spawnBurst(state, 'wood_chip', obs.x, obs.y - 6, 9, '#9CD0CF', '#395E8C', 26, 94);
      spawnFlutterBurst(
        state,
        'petal',
        obs.x,
        obs.y - 12,
        16,
        ['#FFCBD8', '#F28FAA', '#FFF4DE', '#B5EE9E', '#6FC07D'],
        '#255A44',
        26,
        102,
      );
      state.particles.push({
        kind: 'slam_ring',
        x: obs.x,
        y: obs.y,
        vx: 0,
        vy: 0,
        size: 42,
        color: '#C7F9DC',
        colorAlt: '#4D858C',
        angle: 0,
        life: 0.3,
        maxLife: 0.3,
      });
      // 温室山茶花露生机：若当前出战猫咪未满血，温柔回复 +6 HP 并飘出翡翠微光
      const activeVital = state.player.roster[state.player.activeCat];
      if (!activeVital.fainted && activeVital.hp < activeVital.maxHp) {
        const healed = Math.min(6, activeVital.maxHp - activeVital.hp);
        activeVital.hp += healed;
        spawnBurst(state, 'spark', state.player.x, state.player.y - 16, 5, '#92F2B6', '#FFFFFF', 14, 34);
        addFloatingText(state, `花露 +${healed}`, obs.x, obs.y - 18, '#9BF5BF', 0.92, 0.72);
      } else {
        addFloatingText(
          state,
          state.training.active ? '碎啦!' : '花绽! +50',
          obs.x,
          obs.y - 16,
          '#FFD2E2',
          0.9,
          0.62,
        );
      }
    } else if (obs.kind === 'cafeMug') {
      emitAudio(state, 'mug_shatter', 1);
      addShake(state, 2.4, 0.12);
      spawnBurst(state, 'wood_chip', obs.x, obs.y - 6, 10, '#F2E6D2', '#AE6334', 26, 94);
      spawnBurst(state, 'spark', obs.x, obs.y - 8, 6, '#6E4027', '#D98C52', 18, 64);
      spawnFlutterBurst(
        state,
        'steam_puff',
        obs.x,
        obs.y - 14,
        10,
        ['#FFF8EC', '#F2E2C9', '#E6CFAF'],
        '#C9A982',
        16,
        44,
      );
      state.particles.push({
        kind: 'slam_ring',
        x: obs.x,
        y: obs.y,
        vx: 0,
        vy: 0,
        size: 42,
        color: '#FFE3B8',
        colorAlt: '#8E532E',
        angle: 0,
        life: 0.3,
        maxLife: 0.3,
      });
      // 雨夜暖心拿铁提神：为当前出战猫咪回复 +20 大招能量并轻续 2.0s 提神节奏（与温室回血鲜明区分）
      const activeVital = state.player.roster[state.player.activeCat];
      if (!activeVital.fainted) {
        activeVital.energy = Math.min(activeVital.maxEnergy, activeVital.energy + 20);
        state.player.catnipTimer = Math.max(state.player.catnipTimer, 2.0);
        spawnBurst(state, 'spark', state.player.x, state.player.y - 16, 5, '#FFE0A3', '#FFFFFF', 14, 34);
        addFloatingText(state, '提神! +20⚡', obs.x, obs.y - 18, '#FFD89B', 0.92, 0.72);
      } else {
        addFloatingText(
          state,
          state.training.active ? '碎啦!' : '醇香! +50',
          obs.x,
          obs.y - 16,
          '#FFD89B',
          0.9,
          0.62,
        );
      }
    } else if (obs.kind === 'onsenTub') {
      emitAudio(state, 'onsen_splash', 1);
      addShake(state, 2.4, 0.12);
      spawnBurst(state, 'wood_chip', obs.x, obs.y - 6, 9, '#D8A66C', '#875930', 26, 94);
      spawnBurst(state, 'spark', obs.x, obs.y - 10, 9, '#8CE8F6', '#FFF294', 22, 74);
      spawnFlutterBurst(
        state,
        'steam_puff',
        obs.x,
        obs.y - 15,
        12,
        ['#FFFFFF', '#DCF2FA', '#C6EAF5'],
        '#A6D4E6',
        16,
        46,
      );
      state.particles.push({
        kind: 'slam_ring',
        x: obs.x,
        y: obs.y,
        vx: 0,
        vy: 0,
        size: 44,
        color: '#A8F2FF',
        colorAlt: '#F2C238',
        angle: 0,
        life: 0.32,
        maxLife: 0.32,
      });
      // 晴雪暖汤柚子浸润：双效温补（未满血回复 +4 HP，同时回复 +12 能量与 1.2s 轻盈暖身节奏）
      const activeVital = state.player.roster[state.player.activeCat];
      if (!activeVital.fainted) {
        const healed =
          activeVital.hp < activeVital.maxHp ? Math.min(4, activeVital.maxHp - activeVital.hp) : 0;
        if (healed > 0) {
          activeVital.hp += healed;
        }
        activeVital.energy = Math.min(activeVital.maxEnergy, activeVital.energy + 12);
        state.player.catnipTimer = Math.max(state.player.catnipTimer, 1.2);
        spawnBurst(state, 'spark', state.player.x, state.player.y - 16, 6, '#9CE8FF', '#FFF4A3', 14, 36);
        const label = healed > 0 ? `暖汤! +${healed}♥ +12⚡` : '暖汤! +12⚡';
        addFloatingText(state, label, obs.x, obs.y - 18, '#B8F6FF', 0.92, 0.76);
      } else {
        addFloatingText(
          state,
          state.training.active ? '哗啦!' : '暖汤! +50',
          obs.x,
          obs.y - 16,
          '#B8F6FF',
          0.9,
          0.62,
        );
      }
    } else {
      emitAudio(state, 'box_break', 1);
      addShake(state, 2.5, 0.12);
      spawnBurst(state, 'wood_chip', obs.x, obs.y - 8, 12, '#A8733B', '#F0D2A2', 30, 105);
      addFloatingText(
        state,
        state.training.active ? '碎啦!' : '+50',
        obs.x,
        obs.y - 16,
        '#FFE38E',
        0.9,
        0.6,
      );
    }

    checkAndUnlockAchievements(state, true);

    const roll = nextRand(state);
    if (obs.kind === 'onsenTub') {
      // 晴雪温泉柚子木桶：均衡小鱼干与高罐头惊喜率
      if (roll < 0.4) {
        spawnPickup(state, 'fish', obs.x, obs.y);
      } else if (roll < 0.75) {
        spawnPickup(state, 'can', obs.x, obs.y);
      } else {
        spawnPickup(state, 'catnip', obs.x, obs.y);
      }
    } else if (obs.kind === 'cafeMug') {
      // 雨夜咖啡角陶瓷马克杯：高罐头与猫薄荷惊喜掉落
      if (roll < 0.35) {
        spawnPickup(state, 'can', obs.x, obs.y);
      } else if (roll < 0.7) {
        spawnPickup(state, 'catnip', obs.x, obs.y);
      } else {
        spawnPickup(state, 'fish', obs.x, obs.y);
      }
    } else if (obs.kind === 'greenhousePot') {
      // 温室青釉山茶花盆栽：较高猫薄荷与罐头惊喜掉落
      if (roll < 0.4) {
        spawnPickup(state, 'catnip', obs.x, obs.y);
      } else if (roll < 0.75) {
        spawnPickup(state, 'fish', obs.x, obs.y);
      } else {
        spawnPickup(state, 'can', obs.x, obs.y);
      }
    } else if (obs.kind === 'planter') {
      // 阳台花盆草木盎然：大幅提升猫薄荷掉落率
      if (roll < 0.45) {
        spawnPickup(state, 'catnip', obs.x, obs.y);
      } else if (roll < 0.85) {
        spawnPickup(state, 'fish', obs.x, obs.y);
      } else {
        spawnPickup(state, 'can', obs.x, obs.y);
      }
    } else if (obs.kind === 'bookStack') {
      if (roll < 0.6) {
        spawnPickup(state, 'fish', obs.x, obs.y);
      } else if (roll < 0.8) {
        spawnPickup(state, 'catnip', obs.x, obs.y);
      } else {
        spawnPickup(state, 'can', obs.x, obs.y);
      }
    } else if (roll < 0.65) {
      spawnPickup(state, 'fish', obs.x, obs.y);
    } else if (roll < 0.85) {
      spawnPickup(state, 'catnip', obs.x, obs.y);
    } else {
      spawnPickup(state, 'can', obs.x, obs.y);
    }
    // 「双倍小鱼干」词条：概率额外再蹦出一份补给
    const mods = computeUpgradeMods(state.upgrades);
    if (mods.dropChanceBonus > 0 && nextRand(state) < mods.dropChanceBonus) {
      spawnPickup(state, 'fish', obs.x + 8, obs.y + 4);
    }
    // 「罐头幸运星」羁绊：破箱/推书/碎盆额外掉落 +1 局外猫罐头
    if (mods.hasCanJackpot) {
      awardMetaCans(state, 1);
      state.particles.push({
        kind: 'lucky_star',
        x: obs.x,
        y: obs.y - 12,
        vx: 0,
        vy: -18,
        size: 6,
        color: '#FFE866',
        colorAlt: '#FFFFFF',
        angle: 0,
        life: 0.45,
        maxLife: 0.45,
      });
    }
  }
}

/** 结算敌人阵亡后的积分、图鉴、Boss 爆礼与掉落 */
function handleEnemyDefeated(
  state: GameState,
  enemy: Enemy,
  isHeavy: boolean,
  isCrit: boolean,
  mods: ReturnType<typeof computeUpgradeMods>,
): void {
  state.kills += 1;
  const inSandbox = isSandboxRun(state);
  if (!inSandbox) {
    state.meta.stats.totalKills += 1;
    recordEnemyDefeat(state.meta, enemy.kind, state.wave);
  }
  const trialMods = computeEndlessTrialMods(state.endlessTrial);
  const dualBossMult =
    enemy.isBoss && state.endlessTrial.dualBossWaveActive ? DUAL_BOSS_TRIAL_MODS.scoreMult : 1;
  if (enemy.isElite && !enemy.isBoss && !inSandbox) {
    state.meta.stats.totalEliteKills += 1;
    awardMetaCans(
      state,
      CAN_REWARDS.eliteKill + (mods.hasCanJackpot ? 1 : 0) + trialMods.extraCanBonus,
    );
  }
  const comboBonus = Math.min(2.0, 1 + state.combo * 0.04);
  const styleScoreMult = getComboRankDef(state.comboStyle.rank)?.scoreMult ?? 1;
  const affixMods = computeBossAffixMods(state.activeAffixes);
  const eventScoreMult = getArenaEventScoreMult(state.arenaEvent);
  const weatherScoreMult = getWeatherMods(state.weather).scoreMult;
  const gained = Math.round(
    enemy.scoreValue *
      comboBonus *
      styleScoreMult *
      (enemy.isBoss ? affixMods.scoreMult : 1) *
      eventScoreMult *
      weatherScoreMult *
      trialMods.scoreMult *
      dualBossMult,
  );
  state.score += gained;
  if (enemy.isBoss) {
    if (!inSandbox) {
      state.meta.stats.totalBossKills += 1;
      awardMetaCans(
        state,
        CAN_REWARDS.bossKill + affixMods.bossCanBonus + trialMods.extraCanBonus,
      );
    }
    const isGolem = enemy.kind === 'boss_vacuum_golem';
    const isHound = enemy.kind === 'boss_mecha_hound';
    const isHawk = enemy.kind === 'boss_nighthawk_drone';
    const isEspresso = enemy.kind === 'boss_espresso_titan';
    const isOnsen = enemy.kind === 'boss_onsen_tanuki';
    const unlockedFirst =
      !inSandbox && isBossKind(enemy.kind)
        ? recordBossDefeat(state.bossCodex, enemy.kind, state.wave)
        : false;
    if (unlockedFirst && isBossKind(enemy.kind)) {
      state.newBossUnlocks.push(enemy.kind);
    }
    emitAudio(state, 'boss_ko', 1.2);
    addShake(state, 9.0, 0.42);
    state.hitstopTimer = Math.max(state.hitstopTimer, 0.09);
    addSynergy(state, 35);
    // 击破 Boss 清空场上残余敌方弹幕，营造震撼凯旋瞬间
    state.enemyOrbs = [];
    // 双 Boss 同屏试炼：击破其中一只后触发另一只「孤王怒吼!」轻微提速并送出清弹反打窗
    if (state.endlessTrial.dualBossWaveActive && !state.endlessTrial.survivorEnraged) {
      const survivorBoss = state.enemies.find(
        (other) => other.id !== enemy.id && other.isBoss && other.hp > 0,
      );
      if (survivorBoss) {
        state.endlessTrial.survivorEnraged = true;
        survivorBoss.speed = Math.round(survivorBoss.speed * DUAL_BOSS_TRIAL_MODS.survivorEnrageSpeedMult);
        addFloatingText(state, '孤王怒吼!', survivorBoss.x, survivorBoss.y - 36, '#FF9E66', 1.12, 1.15);
        state.particles.push({
          kind: 'boss_ring',
          x: survivorBoss.x,
          y: survivorBoss.y,
          vx: 0,
          vy: 0,
          size: 72,
          color: '#FF9E66',
          colorAlt: '#FFE58F',
          angle: 0,
          life: 0.45,
          maxLife: 0.45,
        });
      }
    }
    addFloatingText(
      state,
      'BOSS 击破!',
      enemy.x,
      enemy.y - 38,
      isGolem ? '#9CEBFF' : isHound ? '#FFB38A' : isHawk ? '#FFE680' : isEspresso ? '#F7D488' : isOnsen ? '#8CF2FF' : '#FFE97D',
      1.35,
      1.2,
    );
    if (unlockedFirst && isBossKind(enemy.kind)) {
      const def = BOSS_CODEX_DEFS[enemy.kind];
      addFloatingText(state, `图鉴解锁: ${def.rewardName}!`, enemy.x, enemy.y - 54, '#FFE58F', 1.0, 1.45);
      state.bannerText = `图鉴解锁! ${def.codeName} 已记录`;
    } else {
      state.bannerText = isGolem
        ? 'G-IX 魔像已停机! 大胜利!'
        : isHound
          ? 'K-9 机械犬王已缴械! 大胜利!'
          : isHawk
            ? 'O-IV 星辉夜鹰已迫降! 大胜利!'
            : isEspresso
              ? 'E-X 蒸汽泰坦已泄压! 大胜利!'
              : isOnsen
                ? 'T-VI 温泉狸猫已收工! 大胜利!'
                : 'MK-V 已瘫痪! 大胜利!';
    }
    state.bannerTimer = 1.7;
    if (!inSandbox && isBossKind(enemy.kind)) {
      const bossKoScript = selectBossKoSkitScript(enemy.kind);
      // 即使关闭气泡弹窗也收录对应 Boss 击败吐槽剧场
      recordSkitSeen(state.skitCodex, bossKoScript.id);
      startSkit(state.skit, bossKoScript);
    }
    checkAndUnlockToybox(state, false);
    state.particles.push({
      kind: 'boss_ring',
      x: enemy.x,
      y: enemy.y,
      vx: 0,
      vy: 0,
      size: 112,
      color: isGolem ? '#8CF2FF' : isHound ? '#FF7A2E' : isHawk ? '#6CEEFF' : isEspresso ? '#E8A85C' : '#FFE97D',
      colorAlt: isGolem ? '#9B5CF6' : isHound ? '#D62832' : isHawk ? '#FF5CA8' : isEspresso ? '#FF573B' : '#FF4242',
      angle: 0,
      life: 0.62,
      maxLife: 0.62,
    });
    state.particles.push({
      kind: 'boss_ring',
      x: enemy.x,
      y: enemy.y,
      vx: 0,
      vy: 0,
      size: 68,
      color: '#FFFFFF',
      colorAlt: isGolem ? '#FFD24A' : isHound ? '#FFF0A6' : isHawk ? '#FFE680' : '#FF8B2E',
      angle: 0.4,
      life: 0.44,
      maxLife: 0.44,
    });
    spawnBurst(
      state,
      'spark',
      enemy.x,
      enemy.y - 12,
      26,
      isGolem ? '#8CF2FF' : isHound ? '#FFF0A6' : isHawk ? '#6CEEFF' : '#FFE88A',
      isGolem ? '#C4A0FF' : isHound ? '#FF5A4E' : isHawk ? '#FF5CA8' : '#FF6B4A',
      52,
      165,
    );
    // Boss 丰厚保底战利品：金枪鱼罐头 + 猫薄荷 + 双倍香脆小鱼干
    spawnPickup(state, 'can', enemy.x, enemy.y);
    spawnPickup(state, 'catnip', enemy.x - 16, enemy.y + 6);
    spawnPickup(state, 'fish', enemy.x + 16, enemy.y + 6);
    spawnPickup(state, 'fish', enemy.x + 4, enemy.y + 14);
    if (mods.dropChanceBonus > 0) {
      spawnPickup(state, 'fish', enemy.x - 10, enemy.y - 10);
    }
    checkAndUnlockAchievements(state, false);
    return;
  }
  emitAudio(state, 'enemy_ko', enemy.isElite ? 1.15 : 0.95);
  addShake(state, enemy.isElite ? 5.2 : isHeavy || isCrit ? 4.2 : 2.6, enemy.isElite ? 0.2 : 0.14);
  if (enemy.isElite) {
    addSynergy(state, 10);
    state.hitstopTimer = Math.max(state.hitstopTimer, 0.05);
    addFloatingText(state, '精英击破!', enemy.x, enemy.y - 26, '#FFE478', 1.15, 0.85);
    spawnBurst(state, 'spark', enemy.x, enemy.y - 8, 16, '#FFE88A', '#8CF2FF', 42, 138);
  } else {
    spawnBurst(state, 'spark', enemy.x, enemy.y - 8, 11, '#FFE88A', '#F2F4F7', 35, 115);
  }

  // 敌人掉落逻辑（精英 100% 高价值保底掉落，叠加双倍小鱼干与罐头幸运星）
  if (enemy.isElite) {
    const r = nextRand(state);
    const dropKind: PickupKind = r < 0.55 ? 'can' : r < 0.8 ? 'catnip' : 'fish';
    spawnPickup(state, dropKind, enemy.x, enemy.y);
    if (mods.dropChanceBonus > 0) {
      spawnPickup(state, 'fish', enemy.x + 10, enemy.y + 4);
    }
  } else {
    const baseDrop = enemy.kind === 'robovac' ? 0.75 : enemy.kind === 'yarn' ? 0.36 : 0.24;
    const dropChance = Math.min(0.98, baseDrop + mods.dropChanceBonus + trialMods.dropChanceBonus);
    if (nextRand(state) < dropChance) {
      const r = nextRand(state);
      if (enemy.kind === 'robovac' && r < 0.4) {
        spawnPickup(state, 'can', enemy.x, enemy.y);
      } else if (r < 0.72) {
        spawnPickup(state, 'fish', enemy.x, enemy.y);
      } else {
        spawnPickup(state, 'catnip', enemy.x, enemy.y);
      }
    }
  }
  checkAndUnlockAchievements(state, true);
}

/** 触发「静电连环」锯齿链式闪电（从源点向周围最多 2 名存活敌人弹射，单目标时则爆出强化电弧） */
function triggerStaticChain(
  state: GameState,
  originX: number,
  originY: number,
  excludeEnemyId?: number,
  sourceCat: CatId = state.player.activeCat,
): void {
  const mods = computeUpgradeMods(state.upgrades);
  const candidates = state.enemies
    .filter((e) => e.hp > 0 && e.id !== excludeEnemyId)
    .map((e) => ({ enemy: e, dist: Math.hypot(e.x - originX, e.y - originY) }))
    .filter((item) => item.dist <= 98)
    .sort((a, b) => a.dist - b.dist)
    .slice(0, 2);

  if (candidates.length === 0) {
    // 1v1 强敌或 Boss 战兜底：向源目标迸发强化电弧追加 8 伤
    const self = excludeEnemyId !== undefined ? state.enemies.find((e) => e.id === excludeEnemyId && e.hp > 0) : undefined;
    if (self) {
      emitAudio(state, 'synergy_zap', 0.9);
      state.particles.push({
        kind: 'static_arc',
        x: self.x,
        y: self.y - 6,
        vx: 0,
        vy: 0,
        size: 26,
        color: '#76EEFF',
        colorAlt: '#FFF275',
        angle: 0,
        life: 0.24,
        maxLife: 0.24,
      });
      const soloDmg = Math.max(1, Math.round(8 * mods.damageMult));
      self.hp -= soloDmg;
      self.lastHitBy = sourceCat;
      recordCatDamage(state, soloDmg, sourceCat, false);
      self.flashTimer = 0.08;
      addFloatingText(state, `电弧 ${soloDmg}`, self.x, self.y - 26, '#76EEFF', 0.95, 0.58);
      if (self.hp <= 0) {
        handleEnemyDefeated(state, self, false, false, mods);
      } else if (self.isBoss && self.bossPhase === 1 && self.hp <= self.maxHp * 0.5) {
        enterBossPhase2(state, self);
      }
    }
    return;
  }

  emitAudio(state, 'synergy_zap', 1.0);
  let prevX = originX;
  let prevY = originY - 8;
  for (const { enemy } of candidates) {
    state.particles.push({
      kind: 'chain_lightning',
      x: prevX,
      y: prevY,
      targetX: enemy.x,
      targetY: enemy.y - 8,
      vx: 0,
      vy: 0,
      size: 2,
      color: '#76EEFF',
      colorAlt: '#FFF275',
      angle: 0,
      life: 0.24,
      maxLife: 0.24,
    });
    state.particles.push({
      kind: 'static_arc',
      x: enemy.x,
      y: enemy.y - 6,
      vx: 0,
      vy: 0,
      size: 16,
      color: '#76EEFF',
      colorAlt: '#FFFFFF',
      angle: 0,
      life: 0.2,
      maxLife: 0.2,
    });
    const ang = Math.atan2(enemy.y - prevY, enemy.x - prevX);
    damageEnemy(state, enemy, 16, Math.cos(ang) * 75, Math.sin(ang) * 75, 0.16, false, false, false, sourceCat);
    prevX = enemy.x;
    prevY = enemy.y - 8;
  }
}

/** 对敌人造成伤害、暴击判定、元素状态/羁绊触发、击退、顿帧与结算掉落 */
function damageEnemy(
  state: GameState,
  enemy: Enemy,
  damage: number,
  knockX: number,
  knockY: number,
  stunDuration = 0.14,
  isHeavy = false,
  allowCrit = true,
  allowElemental = true,
  sourceCat?: CatId,
  sharedDuo = false,
  fromCompanion = false,
): void {
  if (enemy.hp <= 0) return;
  const hitCat: CatId = sourceCat ?? state.player.activeCat;
  const mods = computeUpgradeMods(state.upgrades);
  // 叠加 Boss 图鉴永久奖励（E-X 浓缩鎏金徽章 +8% 攻击、五冠至尊徽章 +5% 暴击率）
  const codexBonus = computeCodexBonuses(state.bossCodex);
  const totalCritChance = mods.critChance + codexBonus.startCritBonus;
  const totalDmgMult = mods.damageMult * (1 + codexBonus.startAttackBonus);
  const isCrit = allowCrit && totalCritChance > 0 && nextRand(state) < totalCritChance;
  // 银霜彗星破甲阵施加的破甲易伤（如 +25% 最终伤害）
  const armorBreakMult = (enemy.armorBreakTimer ?? 0) > 0 ? 1 + (enemy.armorBreakRatio ?? HARU_COMET_MODS.armorBreakRatio) : 1;
  const scaledDmg = damage * totalDmgMult * armorBreakMult * (isCrit ? mods.critMult : 1);
  let finalDmg = Math.max(1, Math.round(scaledDmg));
  let tandemTriggered = false;
  let tandemBonus = 0;

  // 双猫「默契连携」：AI 伙伴在场或双人合作双方存活时，交替命中同一敌人触发额外追击与默契叠层
  if (allowElemental && isTandemSynergyActive(state) && !sharedDuo) {
    const prevMark = enemy.tandemMarkCat;
    const prevTimer = enemy.tandemMarkTimer ?? 0;
    const prevCd = enemy.tandemCooldown ?? 0;
    if (prevMark && prevTimer > 0 && prevMark !== hitCat && prevCd <= 0) {
      tandemTriggered = true;
      tandemBonus = Math.max(TANDEM_MIN_BONUS, Math.round(finalDmg * TANDEM_BONUS_RATIO));
      finalDmg += tandemBonus;
      enemy.tandemMarkCat = hitCat;
      enemy.tandemMarkTimer = TANDEM_MARK_DURATION;
      enemy.tandemCooldown = TANDEM_COOLDOWN;
    } else {
      enemy.tandemMarkCat = hitCat;
      enemy.tandemMarkTimer = TANDEM_MARK_DURATION;
    }
  }

  enemy.hp -= finalDmg;
  enemy.lastHitBy = hitCat;
  recordCatDamage(state, finalDmg, hitCat, sharedDuo);
  if (tandemTriggered) {
    triggerCompanionTandemFeedback(state, enemy.x, enemy.y - 10, tandemBonus);
  }
  if (isCrit) state.runStats.crits += 1;
  enemy.flashTimer = 0.1;
  enemy.stunTimer = Math.max(enemy.stunTimer, stunDuration * mods.stunMult * (enemy.isBoss ? 0.25 : 1));
  // 扫地机器人或精英怪在重击或暴击下会打断蓄力并清空连续冲刺；Boss 仅重击可打断冲刺/电弧/锁链/咆哮/星羽/俯冲/蒸汽蓄力
  if (enemy.isBoss) {
    if (
      isHeavy &&
      enemy.behavior === 'windup' &&
      (enemy.bossPattern === 'charge' ||
        enemy.bossPattern === 'arc_burst' ||
        enemy.bossPattern === 'chain_lunge' ||
        enemy.bossPattern === 'bark_wave' ||
        enemy.bossPattern === 'feather_fan' ||
        enemy.bossPattern === 'star_dive' ||
        enemy.bossPattern === 'steam_surge' ||
        enemy.bossPattern === 'yuzu_bomb' ||
        enemy.bossPattern === 'bamboo_cannon')
    ) {
      enemy.behavior = 'recover';
      enemy.behaviorTimer = 0.5;
      enemy.bossPattern = 'none';
      enemy.bossChainCount = 0;
    }
  } else if ((isHeavy || isCrit) && enemy.behavior === 'windup') {
    enemy.behavior = 'recover';
    enemy.behaviorTimer = enemy.isElite ? 0.55 : 0.45;
    enemy.eliteDashCount = 0;
  }

  const kbScale =
    (enemy.isBoss
      ? 0.14
      : enemy.kind === 'robovac'
        ? 0.45
        : enemy.kind === 'elite_yarn'
          ? 0.55
          : enemy.kind === 'elite_mouse'
            ? 0.72
            : enemy.kind === 'yarn'
              ? 0.85
              : 1.0) * mods.knockbackMult;
  enemy.vx += knockX * kbScale;
  enemy.vy += knockY * kbScale;

  bumpCombo(state, 1);
  if (fromCompanion) {
    const cmdDef = COMPANION_COMMAND_DEFS[state.companion.command];
    addEnergy(state, hitCat, isHeavy ? 3.5 : 2.0);
    addSynergy(state, cmdDef.synergyPerHit);
    emitAudio(state, isCrit ? 'crit_hit' : 'hit_enemy', isHeavy || isCrit ? 0.52 : 0.36);
  } else {
    addEnergy(state, hitCat, isHeavy ? 8 : 4.5);
    addSynergy(state, isHeavy || isCrit ? 5.5 : 2.8);
    emitAudio(state, isCrit ? 'crit_hit' : 'hit_enemy', isHeavy || isCrit ? 1.0 : 0.78);
  }

  const color = fromCompanion
    ? hitCat === 'haru'
      ? '#C8E6FF'
      : '#FFE3A3'
    : isCrit
      ? '#FFE45E'
      : isHeavy
        ? '#FFE066'
        : '#FFFFFF';
  addFloatingText(
    state,
    isCrit ? `${finalDmg}!` : String(finalDmg),
    enemy.x + randRange(state, -5, 5),
    enemy.y - (isCrit ? 20 : 16),
    color,
    fromCompanion ? (isCrit ? 1.08 : 0.84) : isCrit ? 1.4 : isHeavy ? 1.25 : 1.0,
    isCrit ? 0.68 : 0.54,
  );

  if (isCrit) {
    state.particles.push({
      kind: 'crit_star',
      x: enemy.x,
      y: enemy.y - 8,
      vx: 0,
      vy: 0,
      size: 14,
      color: '#FFE45E',
      colorAlt: '#FF7A3D',
      angle: randRange(state, 0, Math.PI),
      life: 0.24,
      maxLife: 0.24,
    });
  }

  if (hitCat === 'haru') {
    spawnBurst(state, 'fur_silver', enemy.x, enemy.y - 6, isHeavy && !fromCompanion ? 8 : 4, '#DCE2EA', '#6E7782', 28, 92);
  } else {
    spawnBurst(state, 'fur_gold', enemy.x, enemy.y - 6, isHeavy && !fromCompanion ? 8 : 4, '#F4ECE0', '#E6B873', 28, 92);
  }

  // 元素词条附着与「冰火双爪」融爆判定（在阵亡结算前执行，允许融爆直接斩杀并爆礼）
  if (allowElemental && enemy.hp > 0) {
    if (
      mods.hasFrostEmber &&
      enemy.frostTimer > 0 &&
      enemy.burnTimer > 0 &&
      enemy.meltCooldown <= 0
    ) {
      enemy.meltCooldown = 1.8;
      const meltDmg = Math.max(1, Math.round(34 * mods.damageMult));
      enemy.hp -= meltDmg;
      recordCatDamage(state, meltDmg, hitCat, sharedDuo);
      emitAudio(state, 'synergy_melt', 1.05);
      addShake(state, 3.8, 0.15);
      state.hitstopTimer = Math.max(state.hitstopTimer, 0.03);
      addFloatingText(state, `融爆! ${meltDmg}`, enemy.x, enemy.y - 30, '#FFB36B', 1.32, 0.85);
      state.particles.push({
        kind: 'steam_burst',
        x: enemy.x,
        y: enemy.y - 6,
        vx: 0,
        vy: 0,
        size: 38,
        color: '#7BE4FF',
        colorAlt: '#FF8A4C',
        angle: randRange(state, 0, Math.PI),
        life: 0.36,
        maxLife: 0.36,
      });
      state.particles.push({
        kind: 'crit_star',
        x: enemy.x,
        y: enemy.y - 10,
        vx: 0,
        vy: 0,
        size: 16,
        color: '#7BE4FF',
        colorAlt: '#FF8A4C',
        angle: 0.4,
        life: 0.28,
        maxLife: 0.28,
      });
      spawnBurst(state, 'spark', enemy.x, enemy.y - 8, 10, '#7BE4FF', '#FF8A4C', 32, 105);
    }

    const drizzleActive = state.weather.enabled && state.weather.current === 'drizzle';
    if (mods.frostSlowRatio > 0) {
      const wasFrosted = enemy.frostTimer > 0;
      const frost = computeDrizzleFrostParams(
        mods.frostDuration,
        mods.frostSlowRatio,
        enemy.isBoss,
        drizzleActive,
      );
      enemy.frostTimer = Math.max(enemy.frostTimer, frost.duration);
      enemy.frostRatio = Math.max(enemy.frostRatio, frost.slowRatio);
      spawnBurst(state, 'spark', enemy.x, enemy.y - 6, 2, '#9EEFFF', '#FFFFFF', 14, 42);
      if (drizzleActive) {
        spawnFrostPrismBurst(state, enemy.x, enemy.y - 8, isHeavy || !wasFrosted ? 4 : 2);
        if ((isHeavy || !wasFrosted) && enemy.hp > 0) {
          const shardDmg = Math.max(2, Math.round(WEATHER_RESONANCE_MODS.drizzleFrostShardBaseDmg * totalDmgMult));
          enemy.hp -= shardDmg;
          recordCatDamage(state, shardDmg, hitCat, sharedDuo);
          addFloatingText(state, `霜晶+${shardDmg}`, enemy.x + randRange(state, -6, 6), enemy.y - 26, '#8CF2FF', 0.88, 0.62);
        }
        notifyWeatherResonance(state, 'drizzle_frost', enemy.x, enemy.y);
      }
    } else if (drizzleActive && hitCat === 'haru' && isHeavy) {
      // 细雨小彩蛋：即使未选寒爪词条，Haru 重踢/蓄力/震地也会沾染微寒湿霜并溅起霜晶
      const wet = computeDrizzleFrostParams(
        WEATHER_RESONANCE_MODS.drizzleHaruWetFrostDuration,
        WEATHER_RESONANCE_MODS.drizzleHaruWetFrostSlow,
        enemy.isBoss,
        false,
      );
      enemy.frostTimer = Math.max(enemy.frostTimer, wet.duration);
      enemy.frostRatio = Math.max(enemy.frostRatio, wet.slowRatio);
      spawnFrostPrismBurst(state, enemy.x, enemy.y - 8, 3);
      notifyWeatherResonance(state, 'drizzle_frost', enemy.x, enemy.y);
    }

    if (mods.burnDamage > 0) {
      const wasUnburned = enemy.burnTimer <= 0;
      enemy.burnTimer = Math.max(enemy.burnTimer, mods.burnDuration);
      enemy.burnDamage = Math.max(enemy.burnDamage, mods.burnDamage);
      if (wasUnburned) enemy.burnTickTimer = 0.5;
      spawnBurst(state, 'spark', enemy.x, enemy.y - 8, 2, '#FF8A4C', '#FFE066', 16, 48);
    }
  }

  // 「静电连环」暴击弹射（独立内部冷却避免高频群攻刷屏）
  if (allowElemental && isCrit && mods.hasStaticChain && state.chainZapCooldown <= 0) {
    state.chainZapCooldown = 1.2;
    triggerStaticChain(state, enemy.x, enemy.y, enemy.id, hitCat);
  }

  if (enemy.hp <= 0) {
    handleEnemyDefeated(state, enemy, isHeavy, isCrit, mods);
  } else if (enemy.isBoss && enemy.bossPhase === 1 && enemy.hp <= enemy.maxHp * 0.5) {
    enterBossPhase2(state, enemy);
  }
}

/** 发射一圈 Boss 过载炽红尘球弹幕 */
function spawnBossPlasmaRing(
  state: GameState,
  x: number,
  y: number,
  count: number,
  baseAngle: number,
  speed: number,
  damage: number,
): void {
  for (let i = 0; i < count; i++) {
    const ang = baseAngle + (i * Math.PI * 2) / count;
    state.enemyOrbs.push({
      id: state.nextEntityId++,
      kind: 'plasma_orb',
      x: x + Math.cos(ang) * 18,
      y: y - 4 + Math.sin(ang) * 12,
      vx: Math.cos(ang) * speed,
      vy: Math.sin(ang) * speed,
      radius: 5,
      damage,
      life: 2.6,
      maxLife: 2.6,
    });
  }
}

/** 发射一圈 Boss 静电蓝紫球弹幕（雷霆吸尘器魔像 G-IX） */
function spawnBossStaticRing(
  state: GameState,
  x: number,
  y: number,
  count: number,
  baseAngle: number,
  speed: number,
  damage: number,
): void {
  for (let i = 0; i < count; i++) {
    const ang = baseAngle + (i * Math.PI * 2) / count;
    state.enemyOrbs.push({
      id: state.nextEntityId++,
      kind: 'static_orb',
      x: x + Math.cos(ang) * 20,
      y: y - 10 + Math.sin(ang) * 12,
      vx: Math.cos(ang) * speed,
      vy: Math.sin(ang) * speed,
      radius: 5,
      damage,
      life: 2.7,
      maxLife: 2.7,
    });
  }
}

/** Boss 半血过载二阶段转阶段演出与震波 */
function enterBossPhase2(state: GameState, boss: Enemy): void {
  const isGolem = boss.kind === 'boss_vacuum_golem';
  const isHound = boss.kind === 'boss_mecha_hound';
  const isHawk = boss.kind === 'boss_nighthawk_drone';
  const isEspresso = boss.kind === 'boss_espresso_titan';
  const isOnsen = boss.kind === 'boss_onsen_tanuki';
  const affixMods = computeBossAffixMods(state.activeAffixes);
  boss.bossPhase = 2;
  boss.bossSubtitle = isGolem
    ? '雷暴超频态!'
    : isHound
      ? '狂吠猎杀态!'
      : isHawk
        ? '星陨俯冲态!'
        : isEspresso
          ? '高压萃沸态!'
          : isOnsen
            ? '温泉雾隐态!'
            : '过载暴走态!';
  boss.speed *= isGolem ? 1.22 : isHound ? 1.25 : isEspresso ? 1.2 : isOnsen ? 1.24 : 1.24;
  boss.stunTimer = 0;
  boss.behavior = 'recover';
  boss.behaviorTimer = 0.65 * affixMods.bossCooldownMult;
  boss.bossPattern = 'none';
  boss.bossStrikeTargets = [];
  boss.bossChainCount = 0;
  boss.attackCooldown = 0.45 * affixMods.bossCooldownMult;
  emitAudio(state, 'boss_phase2', 1.15);
  addShake(state, 6.8, 0.34);
  state.hitstopTimer = Math.max(state.hitstopTimer, 0.07);
  state.bannerText = isGolem
    ? '警告! G-IX 雷暴超频!'
    : isHound
      ? '警告! K-9 狂吠猎杀!'
      : isHawk
        ? '警告! O-IV 星陨俯冲!'
        : isEspresso
          ? '警告! E-X 高压萃沸!'
          : isOnsen
            ? '警告! T-VI 温泉雾隐!'
            : '警告! MK-V 过载暴走!';
  state.bannerTimer = 1.4;
  addFloatingText(
    state,
    isGolem
      ? '雷暴超频!'
      : isHound
        ? '狂吠猎杀!'
        : isHawk
          ? '星陨俯冲!'
          : isEspresso
            ? '高压萃沸!'
            : isOnsen
              ? '温泉雾隐!'
              : '二阶段暴走!',
    boss.x,
    boss.y - 44,
    isGolem ? '#9CEBFF' : isHound ? '#FF7A2E' : isHawk ? '#FF5CA8' : isEspresso ? '#F7D488' : isOnsen ? '#7CEEFF' : '#FF6B4A',
    1.25,
    1.0,
  );
  state.particles.push({
    kind: 'boss_ring',
    x: boss.x,
    y: boss.y,
    vx: 0,
    vy: 0,
    size: 98,
    color: isGolem ? '#8CF2FF' : isHound ? '#FFF0A6' : isHawk ? '#6CEEFF' : isEspresso ? '#E8A85C' : isOnsen ? '#62D4E6' : '#FF4242',
    colorAlt: isGolem ? '#9B5CF6' : isHound ? '#D62832' : isHawk ? '#FF5CA8' : isEspresso ? '#FF573B' : isOnsen ? '#FFF4A8' : '#FFE58F',
    angle: 0,
    life: 0.48,
    maxLife: 0.48,
  });
  spawnBurst(
    state,
    'spark',
    boss.x,
    boss.y - 10,
    18,
    isGolem ? '#8CF2FF' : isHound ? '#FF7A2E' : isHawk ? '#6CEEFF' : isEspresso ? '#F7D488' : isOnsen ? '#8CF2FF' : '#FF6B4A',
    isGolem ? '#FFF5B8' : isHawk ? '#FFE680' : isEspresso ? '#FF573B' : isOnsen ? '#FFF4A8' : '#FFE58F',
    40,
    132,
  );
  // 若任意存活猫咪贴身则温柔震退并给足反应机会，闪避期间仍可触发完美闪避
  for (const f of getActiveFighters(state)) {
    if (circlesOverlap(f.x, f.y, f.radius, boss.x, boss.y, 68)) {
      if (!tryTriggerPerfectDodge(state, boss.x, boss.y, f)) {
        const ang = Math.atan2(f.y - boss.y, f.x - boss.x);
        f.vx += Math.cos(ang) * 165;
        f.vy += Math.sin(ang) * 165;
      }
    }
  }
  const nearestP = getNearestLivingFighter(state, boss.x, boss.y);
  const baseAng = Math.atan2(nearestP.y - boss.y, nearestP.x - boss.x);
  const orbDmg = Math.min(17, computeEnemyWaveStats(boss.kind, getEffectiveStatsWave(state)).orbDamage + 1);
  if (isGolem || isHawk) {
    spawnBossStaticRing(
      state,
      boss.x,
      boss.y,
      8 + affixMods.extraOrbs,
      baseAng,
      Math.round((isHawk ? 98 : 92) * affixMods.orbSpeedMult),
      orbDmg,
    );
  } else if (isHound || isEspresso || isOnsen) {
    spawnBossPlasmaRing(
      state,
      boss.x,
      boss.y,
      (isOnsen ? 10 : 8) + affixMods.extraOrbs,
      baseAng,
      Math.round((isEspresso ? 94 : isOnsen ? 92 : 96) * affixMods.orbSpeedMult),
      orbDmg,
    );
  } else {
    spawnBossPlasmaRing(
      state,
      boss.x,
      boss.y,
      6 + affixMods.extraOrbs,
      baseAng,
      Math.round(88 * affixMods.orbSpeedMult),
      orbDmg,
    );
  }
}

/** 生成一只指定类型敌人（沿竞技场边缘安全入场） */
export function spawnEnemy(state: GameState, kind: EnemyKind, customPos?: { x: number; y: number }): Enemy {
  const tpl = ENEMY_TEMPLATES[kind];
  const waveStats = computeEnemyWaveStats(kind, getEffectiveStatsWave(state));

  let x = customPos?.x ?? ARENA_BOUNDS.left + 20;
  let y = customPos?.y ?? 150;
  if (!customPos) {
    if (tpl.isBoss) {
      if (state.endlessTrial.dualBossWaveActive) {
        // 双 Boss 同屏试炼：按已存活 Boss 数对称错位入场，绝不重叠穿模
        const existingBossCount = state.enemies.filter((e) => e.isBoss && e.hp > 0).length;
        const pos = getDualBossSpawnPos(
          existingBossCount,
          state.player.y,
          ARENA_BOUNDS.top,
          ARENA_BOUNDS.bottom,
        );
        x = pos.x;
        y = pos.y;
      } else {
        // Boss 优先从场地中央偏远端气派入场
        x = 240;
        y = state.player.y < 158 ? ARENA_BOUNDS.bottom - 38 : ARENA_BOUNDS.top + 42;
      }
    } else {
      // 避开玩家附近，从左/右/下三侧边缘入场
      for (let attempt = 0; attempt < 8; attempt++) {
        const side = Math.floor(nextRand(state) * 3);
        if (side === 0) {
          x = ARENA_BOUNDS.left + 16;
          y = randRange(state, ARENA_BOUNDS.top + 18, ARENA_BOUNDS.bottom - 18);
        } else if (side === 1) {
          x = ARENA_BOUNDS.right - 16;
          y = randRange(state, ARENA_BOUNDS.top + 18, ARENA_BOUNDS.bottom - 18);
        } else {
          x = randRange(state, ARENA_BOUNDS.left + 32, ARENA_BOUNDS.right - 32);
          y = ARENA_BOUNDS.bottom - 16;
        }
        if (Math.hypot(x - state.player.x, y - state.player.y) > 88) break;
      }
    }
  }

  const isGolem = kind === 'boss_vacuum_golem';
  const isHound = kind === 'boss_mecha_hound';
  const isHawk = kind === 'boss_nighthawk_drone';
  const isEspresso = kind === 'boss_espresso_titan';
  const isOnsen = kind === 'boss_onsen_tanuki';
  const affixMods = computeBossAffixMods(state.activeAffixes);
  const trialMods = computeEndlessTrialMods(state.endlessTrial);
  const dualHpMult =
    tpl.isBoss && state.endlessTrial.dualBossWaveActive ? DUAL_BOSS_TRIAL_MODS.hpRatio : 1;
  const dualDmgMult =
    tpl.isBoss && state.endlessTrial.dualBossWaveActive ? DUAL_BOSS_TRIAL_MODS.damageRatio : 1;
  const baseHp =
    state.coop.active && !state.training.active
      ? Math.round(waveStats.maxHp * COOP_ENEMY_HP_MULT)
      : waveStats.maxHp;
  const maxHp = Math.max(1, Math.round(baseHp * trialMods.enemyHpMult * dualHpMult));
  const enemySpeed =
    (tpl.isBoss ? waveStats.speed * affixMods.bossSpeedMult : waveStats.speed) *
    trialMods.enemySpeedMult;
  const enemyDamage = Math.max(
    1,
    Math.round(waveStats.damage * trialMods.enemyDamageMult * dualDmgMult),
  );
  const enemy: Enemy = {
    id: state.nextEntityId++,
    kind,
    x,
    y,
    vx: 0,
    vy: 0,
    radius: tpl.radius,
    hp: maxHp,
    maxHp,
    speed: enemySpeed,
    damage: enemyDamage,
    scoreValue: waveStats.scoreValue,
    facing: x > state.player.x ? -1 : 1,
    behavior: 'chase',
    behaviorTimer: randRange(state, 1.0, 2.0),
    dashDirX: 0,
    dashDirY: 0,
    animTime: randRange(state, 0, 1),
    flashTimer: 0,
    stunTimer: 0,
    attackCooldown: tpl.isBoss ? 1.1 : randRange(state, 0.7, 1.3),
    telegraphAngle: 0,
    isElite: tpl.isElite,
    eliteDashCount: 0,
    isBoss: tpl.isBoss,
    bossPhase: 1,
    bossPattern: 'none',
    bossCycleStep: 0,
    bossName: tpl.isBoss
      ? isGolem
        ? '雷霆吸尘器魔像 G-IX'
        : isHound
          ? '机械狗王 K-9'
          : isHawk
            ? '星辉夜鹰无人机 O-IV'
            : isEspresso
              ? '蒸汽浓缩咖啡泰坦 E-X'
              : isOnsen
                ? '晴雪温泉机械狸猫 T-VI'
                : '巨型暴走扫地机 MK-V'
      : '',
    bossSubtitle: tpl.isBoss
      ? isGolem
        ? '旋风吸尘模式'
        : isHound
          ? '铁链巡猎模式'
          : isHawk
            ? '星轨巡弋模式'
            : isEspresso
              ? '浓缩压煮模式'
              : isOnsen
                ? '踏雪泡汤模式'
                : '客厅清理模式'
      : '',
    bossLaserAngle: 0,
    bossSlamTargetX: x,
    bossSlamTargetY: y,
    bossSlamRadius: 52,
    bossLaserHitCd: 0,
    bossStrikeTargets: [],
    bossVolleyTimer: 0,
    bossVolleyStep: 0,
    bossChainEndX: x,
    bossChainEndY: y,
    bossChainCount: 0,
    frostTimer: 0,
    frostRatio: 0,
    burnTimer: 0,
    burnTickTimer: 0,
    burnDamage: 0,
    meltCooldown: 0,
  };
  state.enemies.push(enemy);
  if (tpl.isBoss) {
    emitAudio(state, 'boss_spawn', 1.15);
    addShake(state, 5.8, 0.32);
    state.particles.push({
      kind: 'boss_ring',
      x,
      y,
      vx: 0,
      vy: 0,
      size: 92,
      color: isGolem ? '#6CE5FF' : isHound ? '#FF7A2E' : isHawk ? '#6CEEFF' : isEspresso ? '#E8A85C' : isOnsen ? '#62D4E6' : '#FF4242',
      colorAlt: isGolem ? '#9B5CF6' : isHound ? '#FFF0A6' : isHawk ? '#FF5CA8' : isEspresso ? '#FF573B' : isOnsen ? '#FFF4A8' : '#FFE58F',
      angle: 0,
      life: 0.52,
      maxLife: 0.52,
    });
    spawnBurst(
      state,
      'spark',
      x,
      y - 10,
      16,
      isGolem ? '#8CF2FF' : isHound ? '#FFF0A6' : isHawk ? '#6CEEFF' : isEspresso ? '#F7D488' : isOnsen ? '#8CF2FF' : '#FFE58F',
      isGolem ? '#9B5CF6' : isHound ? '#D62832' : isHawk ? '#FF5CA8' : isEspresso ? '#FF573B' : isOnsen ? '#FFF4A8' : '#FF5A4E',
      36,
      118,
    );
    if (state.phase === 'playing') {
      const affixTags = formatBossAffixTags(state.activeAffixes);
      const baseBanner = isGolem
        ? 'BOSS 来袭! 雷霆吸尘器魔像'
        : isHound
          ? 'BOSS 来袭! 机械狗王 K-9'
          : isHawk
            ? 'BOSS 来袭! 星辉夜鹰 O-IV'
            : isEspresso
              ? 'BOSS 来袭! 浓缩泰坦 E-X'
              : isOnsen
                ? 'BOSS 来袭! 温泉狸猫 T-VI'
                : 'BOSS 来袭! 暴走扫地机 MK-V';
      state.bannerText = affixTags ? `${baseBanner} [${affixTags}]` : baseBanner;
      state.bannerTimer = 1.65;
    }
  } else if (tpl.isElite) {
    emitAudio(state, 'elite_spawn', 1);
    spawnBurst(
      state,
      'spark',
      x,
      y - 6,
      10,
      kind === 'elite_yarn' ? '#8CF2FF' : '#FFE478',
      '#FFFFFF',
      24,
      80,
    );
    state.particles.push({
      kind: kind === 'elite_yarn' ? 'static_arc' : 'kick_ring',
      x,
      y,
      vx: 0,
      vy: 0,
      size: 28,
      color: kind === 'elite_yarn' ? '#8CF2FF' : '#FFE066',
      colorAlt: '#FFFFFF',
      angle: 0,
      life: 0.38,
      maxLife: 0.38,
    });
    if (state.phase === 'playing' && state.eliteBannerShownWave !== state.wave) {
      state.eliteBannerShownWave = state.wave;
      state.bannerText = kind === 'elite_yarn' ? '精英来袭! 静电毛线球' : '精英来袭! 强化发条鼠';
      state.bannerTimer = 1.25;
    }
  } else {
    spawnBurst(state, 'dust', x, y, 6, '#DCD4C8', '#A69D8E', 14, 42);
  }
  return enemy;
}

/** 发起指定角色三段连招的下一段（支持消耗「冲刺取消拍」窗口触发强化节拍追击） */
function beginComboAttack(state: GameState, actor: PlayerState = state.player): void {
  const p = actor;
  const cfg = CAT_CONFIGS[p.activeCat];
  const isCancelBeat = p.dashCancelTimer > 0;
  if (isCancelBeat) {
    p.dashCancelTimer = 0;
  }
  const nextStep: 1 | 2 | 3 =
    p.comboWindowTimer > 0 && p.comboStep > 0 && p.comboStep < 3
      ? ((p.comboStep + 1) as 1 | 2 | 3)
      : 1;
  const haste =
    (p.catnipTimer > 0 ? 0.78 : 1.0) *
    computeUpgradeMods(state.upgrades).attackDurationMult *
    (isCancelBeat ? DASH_CANCEL_DURATION_MULT : 1.0);

  p.comboStep = nextStep;
  p.attackDuration = cfg.comboDuration[nextStep - 1] * haste;
  p.attackTimer = p.attackDuration;
  p.attackHitDone = false;
  p.comboWindowTimer = 0.56;
  p.attackBuffered = false;
  p.attackCancelBoost = isCancelBeat;
  p.anim = 'attack';
  p.animTime = 0;

  // 轻微突进惯性，冲刺取消拍追击额外增强切入速度与闪星反馈
  const baseLunge = p.activeCat === 'haru' ? (nextStep === 3 ? 130 : 62) : nextStep === 3 ? 52 : 34;
  const lunge = baseLunge * (isCancelBeat ? DASH_CANCEL_LUNGE_MULT : 1);
  p.vx += Math.cos(p.aimAngle) * lunge;
  p.vy += Math.sin(p.aimAngle) * lunge;
  if (isCancelBeat) {
    state.particles.push({
      kind: 'combo_beat_star',
      x: p.x + Math.cos(p.aimAngle) * 10,
      y: p.y - 10 + Math.sin(p.aimAngle) * 6,
      vx: Math.cos(p.aimAngle) * 28,
      vy: Math.sin(p.aimAngle) * 18,
      size: 9,
      color: p.activeCat === 'haru' ? '#8CF2FF' : '#FFE875',
      colorAlt: '#FFFFFF',
      angle: p.aimAngle,
      life: 0.24,
      maxLife: 0.24,
    });
  }
}

/** 触发当前段位的近战爪痕或法战毛球弹 */
function executeAttackHit(state: GameState, actor: PlayerState = state.player): void {
  const p = actor;
  const cfg = CAT_CONFIGS[p.activeCat];
  const stepIdx = Math.max(0, p.comboStep - 1) as 0 | 1 | 2;
  const cancelBoost = p.attackCancelBoost;
  p.attackCancelBoost = false;
  const baseDmg =
    cfg.comboDamage[stepIdx] *
    (p.catnipTimer > 0 ? 1.25 : 1) *
    (cancelBoost ? DASH_CANCEL_DAMAGE_MULT : 1);
  const range = cfg.comboRange[stepIdx];
  const angle = p.aimAngle;

  if (p.activeCat === 'haru') {
    const isKick = p.comboStep === 3;
    emitAudio(state, isKick ? 'kick_haru' : 'slash_haru', cancelBoost ? 1.08 : 1);

    // 爪痕/黑爪踢击特效
    if (isKick) {
      state.particles.push({
        kind: 'kick_ring',
        x: p.x + Math.cos(angle) * 20,
        y: p.y - 4 + Math.sin(angle) * 14,
        vx: Math.cos(angle) * 28,
        vy: Math.sin(angle) * 28,
        size: 26,
        color: '#DCE2EA',
        colorAlt: '#232934',
        angle,
        life: 0.28,
        maxLife: 0.28,
      });
      addShake(state, 4.2, 0.14);
    } else {
      state.particles.push({
        kind: 'slash',
        x: p.x + Math.cos(angle) * 18,
        y: p.y - 6 + Math.sin(angle) * 14,
        vx: 0,
        vy: 0,
        size: stepIdx === 1 ? 24 : 21,
        color: '#F2F4F7',
        colorAlt: '#8EA6C2',
        angle,
        life: 0.18,
        maxLife: 0.18,
      });
    }

    const spread = isKick ? 1.38 : 1.15;
    let hitAny = false;
    for (const enemy of state.enemies) {
      if (isCircleInArc(p.x, p.y, angle, range, spread, enemy.x, enemy.y, enemy.radius)) {
        const kb = isKick ? 235 : 105;
        damageEnemy(
          state,
          enemy,
          baseDmg,
          Math.cos(angle) * kb,
          Math.sin(angle) * kb,
          isKick ? 0.36 : 0.16,
          isKick,
          true,
          true,
          p.activeCat,
        );
        hitAny = true;
      }
    }
    for (const obs of state.obstacles) {
      if (
        obs.destructible &&
        isCircleInArc(p.x, p.y, angle, range, spread, obs.x, obs.y, Math.max(obs.halfW, obs.halfH))
      ) {
        damageObstacle(state, obs, baseDmg);
      }
    }
    if (hitAny) {
      state.hitstopTimer = Math.max(state.hitstopTimer, isKick ? 0.065 : 0.032);
    }
    const hitDummy = hitTrainingDummiesInArc(
      state,
      p.x,
      p.y,
      angle,
      range,
      spread,
      baseDmg,
      isKick,
      isKick ? (cancelBoost ? '取消重踢' : '重踢') : cancelBoost ? '节拍爪' : undefined,
      isKick ? 'combo3' : undefined,
      p.activeCat,
    );
    if (hitDummy) {
      state.hitstopTimer = Math.max(state.hitstopTimer, isKick ? 0.06 : 0.028);
    }
    if (cancelBoost && (hitAny || hitDummy)) {
      state.comboStyle.dashCancelBoostHits += 1;
      bumpCombo(state, DASH_CANCEL_BONUS_COMBO);
      addEnergy(state, 'haru', 3);
      addSynergy(state, 2.5);
      state.particles.push({
        kind: 'dash_cancel_ring',
        x: p.x + Math.cos(angle) * 20,
        y: p.y - 6 + Math.sin(angle) * 12,
        vx: 0,
        vy: 0,
        size: 24,
        color: '#8CF2FF',
        colorAlt: '#FFFFFF',
        angle,
        life: 0.24,
        maxLife: 0.24,
      });
      addFloatingText(state, '节拍连击!', p.x, Math.max(54, p.y - 30), '#8CF2FF', 1.05, 0.72);
    }
  } else {
    // Chuyi：短距金爪挥击 + 金色星火 / 甩尾毛球弹
    const isStarball = p.comboStep === 3;
    emitAudio(state, isStarball ? 'star_chuyi' : 'slash_chuyi', cancelBoost ? 1.08 : 1);

    state.particles.push({
      kind: 'slash',
      x: p.x + Math.cos(angle) * 15,
      y: p.y - 6 + Math.sin(angle) * 12,
      vx: 0,
      vy: 0,
      size: isStarball ? 22 : 17,
      color: '#FAF5EC',
      colorAlt: '#E6B873',
      angle,
      life: 0.16,
      maxLife: 0.16,
    });

    // 近身防贴脸挥爪
    let hitMelee = false;
    for (const enemy of state.enemies) {
      if (isCircleInArc(p.x, p.y, angle, range, 1.0, enemy.x, enemy.y, enemy.radius)) {
        damageEnemy(
          state,
          enemy,
          baseDmg * 0.55,
          Math.cos(angle) * 70,
          Math.sin(angle) * 70,
          0.12,
          false,
          true,
          true,
          'chuyi',
        );
        hitMelee = true;
      }
    }
    const hitDummyMelee = hitTrainingDummiesInArc(
      state,
      p.x,
      p.y,
      angle,
      range,
      1.0,
      baseDmg * 0.55,
      false,
      isStarball ? (cancelBoost ? '取消星爪' : '星爪') : cancelBoost ? '节拍爪' : undefined,
      isStarball ? 'combo3' : undefined,
      'chuyi',
    );

    if (p.comboStep === 1) {
      spawnProjectile(state, 'chuyi', 'spark', angle, 215, baseDmg, 62, 0.72, 1, 5, { x: p.x, y: p.y });
    } else if (p.comboStep === 2) {
      spawnProjectile(state, 'chuyi', 'spark', angle - 0.14, 215, baseDmg * 0.85, 58, 0.72, 1, 5, { x: p.x, y: p.y });
      spawnProjectile(state, 'chuyi', 'spark', angle + 0.14, 215, baseDmg * 0.85, 58, 0.72, 1, 5, { x: p.x, y: p.y });
    } else {
      spawnProjectile(state, 'chuyi', 'starball', angle, 200, baseDmg, 145, 0.95, 3, 9, { x: p.x, y: p.y });
      addShake(state, 2.2, 0.1);
    }

    if (cancelBoost) {
      state.comboStyle.dashCancelBoostHits += 1;
      if (hitMelee || hitDummyMelee) {
        bumpCombo(state, DASH_CANCEL_BONUS_COMBO);
      }
      addEnergy(state, 'chuyi', 3);
      addSynergy(state, 2.5);
      state.particles.push({
        kind: 'dash_cancel_ring',
        x: p.x + Math.cos(angle) * 14,
        y: p.y - 6 + Math.sin(angle) * 10,
        vx: 0,
        vy: 0,
        size: 22,
        color: '#FFE875',
        colorAlt: '#FFFFFF',
        angle,
        life: 0.24,
        maxLife: 0.24,
      });
      addFloatingText(state, '节拍连击!', p.x, Math.max(54, p.y - 30), '#FFE875', 1.05, 0.72);
    }
  }
}

/** 发射一枚玩家投射物（支持指定发射坐标供合体技多猫同屏齐射） */
function spawnProjectile(
  state: GameState,
  ownerCat: CatId,
  kind: 'spark' | 'starball' | 'comet' | 'roarwave' | 'duo_wave',
  angle: number,
  speed: number,
  damage: number,
  knockback: number,
  maxLife: number,
  pierceLeft: number,
  radius: number,
  fromPos?: { x: number; y: number },
  sharedDuo = false,
  fromCompanion = false,
  goldenRefract = false,
): void {
  const p = state.player;
  const sx = fromPos?.x ?? p.x;
  const sy = fromPos?.y ?? p.y;
  state.projectiles.push({
    id: state.nextEntityId++,
    ownerCat,
    kind,
    x: sx + Math.cos(angle) * 14,
    y: sy - 6 + Math.sin(angle) * 10,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    angle,
    radius,
    damage,
    knockback,
    life: maxLife,
    maxLife,
    pierceLeft,
    hitEnemyIds: [],
    hitObstacleIds: [],
    sharedDuo: sharedDuo || undefined,
    fromCompanion: fromCompanion || undefined,
    goldenRefract: goldenRefract || undefined,
  });
}

/** 清理蓄力聚气状态 */
function resetChargeState(p: PlayerState): void {
  p.chargeActive = false;
  p.chargeTimer = 0;
  p.chargeTierNotified = 0;
}

/** 释放角色专属蓄力重击（一阶/二阶，或完美闪避瞬发反击重击） */
function beginChargeAttackRelease(
  state: GameState,
  tier: 1 | 2,
  isCounter: boolean,
  actor: PlayerState = state.player,
): void {
  const p = actor;
  const haste = (p.catnipTimer > 0 ? 0.8 : 1.0) * computeUpgradeMods(state.upgrades).attackDurationMult;
  resetChargeState(p);
  if (isCounter) {
    p.counterChargeTimer = 0;
  }

  p.comboStep = 0;
  p.attackTimer = 0;
  p.attackBuffered = false;
  p.chargeAttackTier = tier;
  p.chargeAttackCounter = isCounter;
  p.chargeAttackHitDone = false;
  if (!state.training.active) {
    state.runStats.chargeAttacks += 1;
  }
  if (!isSandboxRun(state)) {
    state.meta.stats.totalChargeAttacks += 1;
  }
  p.chargeAttackDuration = (p.activeCat === 'haru' ? (tier === 2 ? 0.42 : 0.36) : tier === 2 ? 0.38 : 0.32) * haste;
  p.chargeAttackTimer = p.chargeAttackDuration;
  p.anim = 'charge';
  p.animTime = 0;

  // 轻微突进/后坐提升重击分量感
  if (p.activeCat === 'haru') {
    const lunge = tier === 2 ? 235 : 175;
    p.vx += Math.cos(p.aimAngle) * lunge;
    p.vy += Math.sin(p.aimAngle) * lunge;
  } else {
    const recoil = tier === 2 ? -64 : -42;
    p.vx += Math.cos(p.aimAngle) * recoil;
    p.vy += Math.sin(p.aimAngle) * recoil;
  }

  if (isCounter) {
    addFloatingText(state, '反击重击!', p.x, p.y - 26, '#9CEBFF', 1.15, 0.78);
  }
}

/** 触发蓄力重击命中帧 */
function executeChargeAttackHit(state: GameState, actor: PlayerState = state.player): void {
  const p = actor;
  const tier = p.chargeAttackTier === 2 ? 2 : 1;
  const isMax = tier === 2;
  const catnipMult = p.catnipTimer > 0 ? 1.25 : 1.0;
  const counterMult = p.chargeAttackCounter ? 1.15 : 1.0;
  const angle = p.aimAngle;

  if (p.activeCat === 'haru') {
    emitAudio(state, 'charge_release_haru', isMax ? 1.1 : 0.95);
    const dmg = (isMax ? CHARGE_BASE_DAMAGE.haru.tier2 : CHARGE_BASE_DAMAGE.haru.tier1) * catnipMult * counterMult;
    const range = isMax ? 60 : 50;
    const spread = 1.55;
    const kb = isMax ? 340 : 290;

    state.particles.push({
      kind: 'charge_ring',
      x: p.x + Math.cos(angle) * 20,
      y: p.y - 2 + Math.sin(angle) * 14,
      vx: Math.cos(angle) * 32,
      vy: Math.sin(angle) * 32,
      size: isMax ? 46 : 36,
      color: isMax ? '#B8F2FF' : '#DCE8F7',
      colorAlt: '#232934',
      angle,
      life: 0.34,
      maxLife: 0.34,
    });
    spawnBurst(state, 'fur_silver', p.x + Math.cos(angle) * 16, p.y - 6, isMax ? 14 : 9, '#F2F4F7', '#4A525D', 42, 132);
    addShake(state, isMax ? 6.2 : 4.6, isMax ? 0.22 : 0.16);

    let hitAny = false;
    for (const enemy of state.enemies) {
      if (isCircleInArc(p.x, p.y, angle, range, spread, enemy.x, enemy.y, enemy.radius)) {
        damageEnemy(state, enemy, dmg, Math.cos(angle) * kb, Math.sin(angle) * kb, isMax ? 0.56 : 0.42, true, true, true, 'haru');
        hitAny = true;
      }
    }
    for (const obs of state.obstacles) {
      if (
        obs.destructible &&
        isCircleInArc(p.x, p.y, angle, range, spread, obs.x, obs.y, Math.max(obs.halfW, obs.halfH))
      ) {
        damageObstacle(state, obs, dmg);
      }
    }
    if (hitAny) {
      addEnergy(state, 'haru', isMax ? 12 : 8);
      addSynergy(state, isMax ? 9 : 5);
      state.hitstopTimer = Math.max(state.hitstopTimer, isMax ? 0.08 : 0.055);
    }
    const hitDummyCharge = hitTrainingDummiesInArc(
      state,
      p.x,
      p.y,
      angle,
      range,
      spread,
      dmg,
      true,
      p.chargeAttackCounter ? '反击' : isMax ? '二阶蓄力' : '一阶蓄力',
      isMax ? 'charge2' : undefined,
      'haru',
    );
    if (hitDummyCharge) {
      state.hitstopTimer = Math.max(state.hitstopTimer, isMax ? 0.08 : 0.05);
    }
  } else {
    emitAudio(state, 'charge_release_chuyi', isMax ? 1.1 : 0.95);
    const dmg = (isMax ? CHARGE_BASE_DAMAGE.chuyi.tier2Comet : CHARGE_BASE_DAMAGE.chuyi.tier1) * catnipMult * counterMult;
    state.particles.push({
      kind: 'charge_ring',
      x: p.x + Math.cos(angle) * 18,
      y: p.y - 6 + Math.sin(angle) * 12,
      vx: Math.cos(angle) * 24,
      vy: Math.sin(angle) * 24,
      size: isMax ? 38 : 28,
      color: isMax ? '#FFF5B8' : '#FFE082',
      colorAlt: '#C6833E',
      angle,
      life: 0.3,
      maxLife: 0.3,
    });
    spawnBurst(state, 'fur_gold', p.x + Math.cos(angle) * 14, p.y - 6, isMax ? 12 : 8, '#FAF5EC', '#E6B873', 45, 136);
    addShake(state, isMax ? 4.8 : 3.4, isMax ? 0.18 : 0.12);

    // 主体金色彗星毛球炮（高穿透并轰碎纸箱）
    spawnProjectile(
      state,
      'chuyi',
      'comet',
      angle,
      isMax ? 248 : 225,
      dmg,
      isMax ? 225 : 175,
      1.08,
      isMax ? 8 : 5,
      isMax ? 14 : 12,
      { x: p.x, y: p.y },
    );
    if (isMax && state.training.active) {
      recordDojoDrill(state, 'charge2');
    }
    if (isMax) {
      // 二阶满蓄力追加两翼伴星毛球弹
      const wingDmg = CHARGE_BASE_DAMAGE.chuyi.tier2Wing * catnipMult * counterMult;
      spawnProjectile(state, 'chuyi', 'starball', angle - 0.26, 228, wingDmg, 120, 0.9, 3, 8, { x: p.x, y: p.y });
      spawnProjectile(state, 'chuyi', 'starball', angle + 0.26, 228, wingDmg, 120, 0.9, 3, 8, { x: p.x, y: p.y });
    }
    addSynergy(state, isMax ? 6 : 3);
  }
}

/** 判定并触发「完美闪避子弹时间」 */
function tryTriggerPerfectDodge(
  state: GameState,
  threatX: number,
  threatY: number,
  actor: PlayerState = state.player,
): boolean {
  const p = actor;
  if (state.phase !== 'playing' || p.dodgeTimer <= 0 || p.perfectDodgeUsed) return false;
  const cfg = CAT_CONFIGS[p.activeCat];
  const mods = computeUpgradeMods(state.upgrades);
  const elapsed = cfg.dodgeDuration - p.dodgeTimer;
  const window = PERFECT_DODGE_WINDOW + mods.dodgeIFrameBonus * 0.5;
  if (elapsed > window) return false;

  p.perfectDodgeUsed = true;
  p.counterChargeTimer = COUNTER_CHARGE_WINDOW;
  p.dodgeCooldown = Math.max(0, p.dodgeCooldown - 0.25);
  state.bulletTimeTimer = Math.max(state.bulletTimeTimer, BULLET_TIME_DURATION);
  if (state.training.active) {
    state.training.perfectDodgeCount += 1;
    recordDojoDrill(state, 'perfect_dodge');
  } else {
    state.perfectDodges += 1;
    if (!isSandboxRun(state)) {
      state.meta.stats.totalPerfectDodges += 1;
    }
    state.score += 80;
  }
  // 极轻一帧冲击顿帧，既凸显高光又不打断闪避丝滑脱离感
  state.hitstopTimer = Math.max(state.hitstopTimer, 0.025);
  addEnergy(state, p.activeCat, 18);
  addSynergy(state, 12);
  addShake(state, 3.0, 0.12);
  emitAudio(state, 'perfect_dodge', 1);
  checkAndUnlockAchievements(state, true);

  const midX = (p.x + threatX) * 0.5;
  const midY = (p.y + threatY) * 0.5;
  state.particles.push({
    kind: 'time_ring',
    x: p.x,
    y: p.y - 4,
    vx: 0,
    vy: 0,
    size: 72,
    color: '#8CF2FF',
    colorAlt: '#FFE994',
    angle: 0,
    life: 0.45,
    maxLife: 0.45,
  });
  state.particles.push({
    kind: 'crit_star',
    x: midX,
    y: midY - 6,
    vx: 0,
    vy: 0,
    size: 16,
    color: '#8CF2FF',
    colorAlt: '#FFFFFF',
    angle: 0,
    life: 0.28,
    maxLife: 0.28,
  });
  addFloatingText(state, '完美闪避!', p.x, p.y - 26, '#8CF2FF', 1.2, 0.85);
  return true;
}

/** 释放指定猫咪的专属大招（Q / ;） */
function castUltimate(state: GameState, actor: PlayerState = state.player): void {
  const p = actor;
  const vital = p.roster[p.activeCat];
  const cfg = CAT_CONFIGS[p.activeCat];
  if (vital.energy < vital.maxEnergy || p.ultTimer > 0) return;

  vital.energy = 0;
  resetChargeState(p);
  p.chargeAttackTimer = 0;
  p.ultTimer = cfg.ultDuration;
  p.ultPulseCount = 0;
  p.dodgeTimer = 0;
  p.attackTimer = 0;
  p.invulnTimer = Math.max(p.invulnTimer, cfg.ultDuration + 0.18);
  p.anim = 'ult';
  p.animTime = 0;
  state.ultSpotlightTimer = cfg.ultDuration + 0.08;

  if (p.activeCat === 'haru') {
    state.bannerText = '银霜震地重拍!';
    state.bannerTimer = 0.85;
    p.vx += Math.cos(p.aimAngle) * 65;
    p.vy += Math.sin(p.aimAngle) * 65;
  } else {
    state.bannerText = '狮鬃咆哮波!';
    state.bannerTimer = 0.9;
  }
}

/** 更新大招演出与多段判定 */
function updateUltimate(state: GameState, dt: number, actor: PlayerState = state.player): void {
  const p = actor;
  p.ultTimer -= dt;
  const elapsed = CAT_CONFIGS[p.activeCat].ultDuration - p.ultTimer;

  if (p.activeCat === 'haru') {
    // 跃起蓄力 0.22s 后以双黑爪重踏震地
    if (p.ultPulseCount === 0 && elapsed >= 0.22) {
      p.ultPulseCount = 1;
      emitAudio(state, 'slam_haru', 1);
      addShake(state, 7.0, 0.28);
      state.hitstopTimer = 0.085;
      state.particles.push({
        kind: 'slam_ring',
        x: p.x,
        y: p.y + 2,
        vx: 0,
        vy: 0,
        size: 74,
        color: '#DCE2EA',
        colorAlt: '#232934',
        angle: 0,
        life: 0.42,
        maxLife: 0.42,
      });
      spawnBurst(state, 'fur_silver', p.x, p.y - 4, 16, '#F2F4F7', '#4A525D', 45, 130);

      for (const enemy of state.enemies) {
        const d = Math.hypot(enemy.x - p.x, enemy.y - p.y);
        if (d <= 76 + enemy.radius) {
          const ang = Math.atan2(enemy.y - p.y, enemy.x - p.x);
          damageEnemy(state, enemy, ULT_BASE_DAMAGE.haruSlam, Math.cos(ang) * 260, Math.sin(ang) * 260, 0.58, true, true, true, 'haru');
        }
      }
      for (const obs of state.obstacles) {
        if (obs.destructible && Math.hypot(obs.x - p.x, obs.y - p.y) <= 78) {
          damageObstacle(state, obs, 40);
        }
      }
      hitTrainingDummiesInRadius(state, p.x, p.y, 76, ULT_BASE_DAMAGE.haruSlam, true, '大招重拍', undefined, 'haru');
    }
  } else {
    // Chuyi：大张嘴三连发扇形金色狮吼声波
    const triggers = [0.08, 0.25, 0.42];
    if (p.ultPulseCount < triggers.length && elapsed >= triggers[p.ultPulseCount]) {
      const idx = p.ultPulseCount;
      p.ultPulseCount += 1;
      if (idx === 0) emitAudio(state, 'roar_chuyi', 1);
      addShake(state, 4.6, 0.16);
      state.particles.push({
        kind: 'roar_arc',
        x: p.x + Math.cos(p.aimAngle) * 16,
        y: p.y - 8 + Math.sin(p.aimAngle) * 12,
        vx: Math.cos(p.aimAngle) * 180,
        vy: Math.sin(p.aimAngle) * 180,
        size: 36 + idx * 10,
        color: '#FAF5EC',
        colorAlt: '#E6B873',
        angle: p.aimAngle,
        life: 0.44,
        maxLife: 0.44,
      });
      spawnBurst(state, 'fur_gold', p.x + Math.cos(p.aimAngle) * 12, p.y - 8, 8, '#FAF5EC', '#E6B873', 55, 135);

      // 发射穿刺声波判定弹体（金辉暮霞共鸣：主波强化并从外缘折射 2 道暖金虹彩副波）
      const goldenRoar = state.weather.enabled && state.weather.current === 'golden_hour';
      const waveSpeed = goldenRoar ? 235 * WEATHER_RESONANCE_MODS.goldenRoarSpeedMult : 235;
      const waveDmg = goldenRoar
        ? ULT_BASE_DAMAGE.chuyiRoarWave * WEATHER_RESONANCE_MODS.goldenRoarDamageMult
        : ULT_BASE_DAMAGE.chuyiRoarWave;
      const waveLife = goldenRoar ? 0.56 * WEATHER_RESONANCE_MODS.goldenRoarLifeMult : 0.56;
      if (goldenRoar) {
        spawnSunPrismRing(state, p.x, p.y + 1, 34 + idx * 8, p.aimAngle);
        notifyWeatherResonance(state, 'golden_roar', p.x, p.y);
      }
      for (const offset of [-0.28, 0, 0.28]) {
        spawnProjectile(
          state,
          'chuyi',
          'roarwave',
          p.aimAngle + offset,
          waveSpeed,
          waveDmg,
          175,
          waveLife,
          8,
          14,
          { x: p.x, y: p.y },
          false,
          false,
          goldenRoar,
        );
      }
      if (goldenRoar) {
        for (const offset of [-WEATHER_RESONANCE_MODS.goldenRefractAngleOffset, WEATHER_RESONANCE_MODS.goldenRefractAngleOffset]) {
          spawnProjectile(
            state,
            'chuyi',
            'roarwave',
            p.aimAngle + offset,
            waveSpeed * 0.96,
            Math.round(ULT_BASE_DAMAGE.chuyiRoarWave * WEATHER_RESONANCE_MODS.goldenRefractDamageRatio),
            125,
            WEATHER_RESONANCE_MODS.goldenRefractLife,
            WEATHER_RESONANCE_MODS.goldenRefractPierce,
            11,
            { x: p.x, y: p.y },
            false,
            false,
            true,
          );
        }
      }
    }
  }

  if (p.ultTimer <= 0) {
    p.ultTimer = 0;
  }
}

/**
 * 释放双猫合体连携技（F / /）：
 * - 单人 / AI 伙伴模式：满协同槽单按直接触发；
 * - 双人同屏合作模式：双方存活时须在 0.65s 窗口内双按共鸣触发（伤害 ×1.18），若一方倒下则存活方单按直接「羁绊唤醒」
 */
export function castDuoUlt(state: GameState, source: 'p1' | 'p2' = 'p1'): boolean {
  const p = state.player;
  if (state.phase !== 'playing' || state.duoUlt.active) {
    return false;
  }
  const synergyReady = p.synergy >= p.maxSynergy;
  const anyFainted = p.roster.haru.fainted || p.roster.chuyi.fainted;
  let coopResonance = false;

  if (state.coop.active && state.p2) {
    const res = submitDuoResonancePress(state.coop, source, synergyReady, anyFainted);
    if (res === 'blocked') return false;
    if (res === 'waiting_p2' || res === 'waiting_p1') {
      const origin = source === 'p1' ? state.player : state.p2;
      emitAudio(state, 'command_switch', 0.9);
      state.particles.push({
        kind: 'charge_ring',
        x: origin.x,
        y: origin.y + 2,
        vx: 0,
        vy: 0,
        size: 28,
        color: source === 'p1' ? '#9CEBFF' : '#FFE875',
        colorAlt: '#FFFFFF',
        angle: 0,
        life: 0.34,
        maxLife: 0.34,
      });
      addFloatingText(
        state,
        res === 'waiting_p2' ? 'P1✓' : 'P2✓',
        origin.x,
        origin.y + 12,
        '#FFF09E',
        0.95,
        0.72,
      );
      state.bannerText = res === 'waiting_p2' ? 'P1 已就绪! 请 P2 按 [/] 双按共鸣!' : 'P2 已就绪! 请 P1 按 [F] 双按共鸣!';
      state.bannerTimer = 0.72;
      return false;
    }
    coopResonance = res === 'triggered';
  } else if (!synergyReady) {
    return false;
  }

  const partnerId = getPartnerCat(p.activeCat);
  const partnerVital = p.roster[partnerId];
  const reviveMode = state.coop.active ? anyFainted : partnerVital.fainted;
  const downedVital = state.coop.active
    ? p.roster.haru.fainted
      ? p.roster.haru
      : p.roster.chuyi
    : partnerVital;
  const downedName = CAT_CONFIGS[downedVital.id].name;

  // 消耗满额协同值，清理双方硬直与动作缓冲
  p.synergy = 0;
  clearDuoResonance(state.coop);
  state.coop.reviveProgress = 0;
  state.coop.reviveTarget = null;
  for (const f of state.coop.active && state.p2 ? [state.player, state.p2] : [state.player]) {
    f.attackTimer = 0;
    resetChargeState(f);
    f.chargeAttackTimer = 0;
    f.dodgeTimer = 0;
    f.ultTimer = 0;
    f.hurtTimer = 0;
    f.comboStep = 0;
  }

  const duration = reviveMode ? DUO_ULT_TIMING.reviveDuration : DUO_ULT_TIMING.normalDuration;
  p.invulnTimer = Math.max(p.invulnTimer, duration + 0.32);
  if (state.p2) state.p2.invulnTimer = Math.max(state.p2.invulnTimer, duration + 0.32);
  state.ultSpotlightTimer = duration + 0.12;

  // 主导猫决定合体技终结变体：双人共鸣由收尾合拍方主导，单人/AI协战由出战猫主导
  const leadCat: CatId = state.coop.active && coopResonance ? (source === 'p2' ? 'chuyi' : 'haru') : p.activeCat;
  const variant = resolveDuoUltVariant(leadCat);

  // 计算双猫同屏对称阵型中心（双人存活时取双猫中点）
  const anchorX = state.coop.active && state.p2 ? (p.x + state.p2.x) * 0.5 : p.x;
  const anchorY = state.coop.active && state.p2 ? (p.y + state.p2.y) * 0.5 : p.y;
  const cx = clamp(anchorX, ARENA_BOUNDS.left + 44, ARENA_BOUNDS.right - 44);
  const cy = clamp(anchorY, ARENA_BOUNDS.top + 22, ARENA_BOUNDS.bottom - 18);
  const spread = 28;
  const refAim = source === 'p2' && state.p2 ? state.p2.aimAngle : p.aimAngle;
  const facing: 1 | -1 = Math.cos(refAim) < -0.05 ? -1 : 1;

  const haruX = cx - facing * spread;
  const chuyiX = cx + facing * spread;

  state.duoUlt = {
    active: true,
    reviveMode,
    leadCat,
    variant,
    coopResonance,
    timer: duration,
    duration,
    centerX: cx,
    centerY: cy,
    aimAngle: refAim,
    haruX,
    haruY: cy,
    haruJump: 0,
    haruFacing: facing,
    haruAnim: reviveMode ? 'victory' : 'ult',
    haruAnimTime: 0,
    chuyiX,
    chuyiY: cy,
    chuyiFacing: facing,
    chuyiAnim: reviveMode ? 'victory' : 'ult',
    chuyiAnimTime: 0,
    phaseFlags: 0,
  };

  if (reviveMode) {
    downedVital.fainted = false;
    downedVital.hp = Math.max(1, Math.round(downedVital.maxHp * 0.4));
    state.bannerText = `羁绊唤醒! ${downedName} 归队!`;
    state.bannerTimer = 1.1;
    emitAudio(state, 'duo_revive', 1);
  } else {
    state.bannerText = formatDuoUltBanner(variant, coopResonance);
    state.bannerTimer = 1.25;
    emitAudio(state, 'duo_start', 1);
  }

  spawnBurst(state, 'fur_silver', haruX, cy - 8, 12, '#F2F4F7', '#8EA6C2', 30, 105);
  spawnBurst(state, 'fur_gold', chuyiX, cy - 8, 12, '#FAF5EC', '#E6B873', 30, 105);
  if (state.training.active) {
    recordDojoDrill(state, 'duo_ult');
  } else {
    state.runStats.duoUlts += 1;
    if (!isSandboxRun(state)) {
      state.meta.stats.totalDuoUlts += 1;
      checkAndUnlockAchievements(state, false);
    }
  }
  return true;
}

/** 推进双猫合体连携技的分拍演出与判定 */
function updateDuoUlt(state: GameState, dt: number): void {
  const duo = state.duoUlt;
  if (!duo.active) return;

  duo.timer -= dt;
  const elapsed = duo.duration - duo.timer;
  const mods = computeUpgradeMods(state.upgrades);
  const dmgScale = mods.assistDamageMult * (duo.coopResonance ? COOP_DUO_DAMAGE_MULT : 1);

  duo.haruAnimTime += dt;
  duo.chuyiAnimTime += dt;

  if (duo.reviveMode) {
    // 羁绊唤醒：入场微跃 + 0.34s 银金苏醒震波击退周围威胁
    duo.haruJump = elapsed < 0.34 ? Math.round(Math.sin((elapsed / 0.34) * Math.PI) * 14) : 0;
    if ((duo.phaseFlags & 1) === 0 && elapsed >= 0.34) {
      duo.phaseFlags |= 1;
      addShake(state, 5.2, 0.22);
      state.particles.push({
        kind: 'duo_ring',
        x: duo.centerX,
        y: duo.centerY + 2,
        vx: 0,
        vy: 0,
        size: 96,
        color: '#DCE8F7',
        colorAlt: '#FFE88A',
        angle: 0,
        life: 0.45,
        maxLife: 0.45,
      });
      for (const enemy of state.enemies) {
        const d = Math.hypot(enemy.x - duo.centerX, enemy.y - duo.centerY);
        if (d <= 98 + enemy.radius) {
          const ang = Math.atan2(enemy.y - duo.centerY, enemy.x - duo.centerX);
          damageEnemy(state, enemy, 38 * dmgScale, Math.cos(ang) * 230, Math.sin(ang) * 230, 0.55, true);
        }
      }
      for (let i = 0; i < 6; i++) {
        const ang = duo.aimAngle + (i * Math.PI * 2) / 6;
        spawnProjectile(
          state,
          state.player.activeCat,
          'duo_wave',
          ang,
          215,
          22 * dmgScale,
          140,
          0.48,
          8,
          12,
          { x: duo.centerX, y: duo.centerY },
        );
      }
      addFloatingText(state, '伙伴归队!', duo.centerX, duo.centerY - 26, '#FFE88A', 1.15, 0.9);
    }
  } else {
    // 双猫合体技按主导猫区分两套三拍终结演出：
    // - haru_comet「银霜彗星破甲阵」：寒霜减速 + 破甲易伤(+25%) + 3 道坠落彗星 + 八角符文阵
    // - chuyi_roar「金鬃万象狮吼潮」：聚怪起拍 + 3 层声波海啸 + 正面巨型声波 + 灼烧击退 + 疾风提神
    const variant = duo.variant ?? 'haru_comet';
    const isHaruComet = variant === 'haru_comet';
    const variantDef = getDuoUltVariantDef(variant);
    const jumpAmp = isHaruComet ? 26 : 22;
    duo.haruJump = elapsed < DUO_ULT_TIMING.beat1Time
      ? Math.round(Math.sin((elapsed / DUO_ULT_TIMING.beat1Time) * Math.PI) * jumpAmp)
      : 0;

    // 第 1 拍：Haru 银霜黑爪跃起重踏
    if ((duo.phaseFlags & 1) === 0 && elapsed >= DUO_ULT_TIMING.beat1Time) {
      duo.phaseFlags |= 1;
      emitAudio(state, 'slam_haru', 1);
      addShake(state, isHaruComet ? 6.6 : 5.4, 0.24);
      state.hitstopTimer = 0.055;
      state.particles.push({
        kind: 'slam_ring',
        x: duo.haruX,
        y: duo.haruY + 2,
        vx: 0,
        vy: 0,
        size: isHaruComet ? 104 : 96,
        color: isHaruComet ? '#AEEBFF' : '#F2F4F7',
        colorAlt: isHaruComet ? '#1F3A56' : '#232934',
        angle: 0,
        life: 0.44,
        maxLife: 0.44,
      });
      if (isHaruComet) {
        state.particles.push({
          kind: 'frost_matrix',
          x: duo.centerX,
          y: duo.centerY + 2,
          vx: 0,
          vy: 0,
          size: 86,
          color: '#7CE4FF',
          colorAlt: '#DCE8F7',
          angle: duo.aimAngle,
          life: 0.48,
          maxLife: 0.48,
        });
      }
      spawnBurst(state, 'fur_silver', duo.haruX, duo.haruY - 6, 18, '#F2F4F7', isHaruComet ? '#7CE4FF' : '#6E7782', 42, 138);

      const beat1Radius = isHaruComet ? HARU_COMET_MODS.beat1Radius : CHUYI_ROAR_MODS.beat1Radius;
      const beat1Dmg = isHaruComet ? HARU_COMET_MODS.beat1Damage : CHUYI_ROAR_MODS.beat1Damage;
      for (const enemy of state.enemies) {
        const d = Math.hypot(enemy.x - duo.centerX, enemy.y - duo.centerY);
        if (d <= beat1Radius + enemy.radius) {
          const ang = Math.atan2(enemy.y - duo.centerY, enemy.x - duo.centerX);
          // Haru 变体震慑并挂霜/破甲；Chuyi 变体轻微向中心聚拢以便下一拍声波海啸一网打尽
          const kb = isHaruComet ? 78 : -52;
          damageEnemy(state, enemy, beat1Dmg * dmgScale, Math.cos(ang) * kb, Math.sin(ang) * kb, 0.65, true, true, true, 'haru');
          if (isHaruComet && enemy.hp > 0) {
            const drizzleActive = state.weather.enabled && state.weather.current === 'drizzle';
            const frost = computeDrizzleFrostParams(
              HARU_COMET_MODS.beat1FrostDuration,
              HARU_COMET_MODS.beat1FrostRatio,
              enemy.isBoss,
              drizzleActive,
            );
            enemy.frostTimer = Math.max(enemy.frostTimer, frost.duration);
            enemy.frostRatio = Math.max(enemy.frostRatio, frost.slowRatio);
            enemy.armorBreakTimer = Math.max(enemy.armorBreakTimer ?? 0, HARU_COMET_MODS.armorBreakDuration);
            enemy.armorBreakRatio = Math.max(enemy.armorBreakRatio ?? 0, HARU_COMET_MODS.armorBreakRatio);
            if (drizzleActive) {
              spawnFrostPrismBurst(state, enemy.x, enemy.y - 8, 4);
              notifyWeatherResonance(state, 'drizzle_frost', enemy.x, enemy.y);
            }
          }
        }
      }
      for (const obs of state.obstacles) {
        if (obs.destructible && Math.hypot(obs.x - duo.centerX, obs.y - duo.centerY) <= 102) {
          damageObstacle(state, obs, 45);
        }
      }
      hitTrainingDummiesInRadius(state, duo.centerX, duo.centerY, beat1Radius, beat1Dmg * dmgScale, true, '合体震击', 'duo_ult');
    }

    // 第 2 拍：Chuyi 狮鬃五向穿刺声波齐射 + 变体前兆铺垫
    if ((duo.phaseFlags & 2) === 0 && elapsed >= DUO_ULT_TIMING.beat2Time) {
      duo.phaseFlags |= 2;
      emitAudio(state, 'roar_chuyi', 1);
      addShake(state, isHaruComet ? 4.8 : 5.6, 0.18);
      state.particles.push({
        kind: 'roar_arc',
        x: duo.chuyiX + Math.cos(duo.aimAngle) * 14,
        y: duo.chuyiY - 8 + Math.sin(duo.aimAngle) * 10,
        vx: Math.cos(duo.aimAngle) * 185,
        vy: Math.sin(duo.aimAngle) * 185,
        size: isHaruComet ? 48 : 58,
        color: '#FAF5EC',
        colorAlt: isHaruComet ? '#E6B873' : '#FF9E44',
        angle: duo.aimAngle,
        life: 0.46,
        maxLife: 0.46,
      });
      if (isHaruComet) {
        // 提前在 3 个彗星靶点标示冰蓝蓄能预警圈，强化砸落节奏感
        const previewTargets = computeCometDropTargets(
          duo.centerX,
          duo.centerY,
          duo.aimAngle,
          state.enemies,
          HARU_COMET_MODS.matrixRadius,
        );
        for (const t of previewTargets) {
          state.particles.push({
            kind: 'charge_ring',
            x: t.x,
            y: t.y + 2,
            vx: 0,
            vy: 0,
            size: 26,
            color: '#9CEBFF',
            colorAlt: '#1B3452',
            angle: 0,
            life: 0.34,
            maxLife: 0.34,
          });
        }
      } else {
        // Chuyi 变体在第二拍先掀起一道先锋金浪
        state.particles.push({
          kind: 'roar_tide',
          x: duo.centerX,
          y: duo.centerY + 2,
          vx: 0,
          vy: 0,
          size: 84,
          color: '#FFE88A',
          colorAlt: '#FF9E44',
          angle: duo.aimAngle,
          life: 0.42,
          maxLife: 0.42,
        });
      }
      spawnBurst(state, 'fur_gold', duo.chuyiX, duo.chuyiY - 8, 16, '#FAF5EC', '#C6833E', 50, 140);

      for (const offset of [-0.44, -0.22, 0, 0.22, 0.44]) {
        spawnProjectile(
          state,
          'chuyi',
          'duo_wave',
          duo.aimAngle + offset,
          255,
          28 * dmgScale,
          170,
          0.62,
          10,
          15,
          { x: duo.chuyiX, y: duo.chuyiY },
        );
      }
    }

    // 第 3 拍：按主导猫触发专属终结大演出 + 基础共鸣环与双猫回血
    if ((duo.phaseFlags & 4) === 0 && elapsed >= DUO_ULT_TIMING.beat3Time) {
      duo.phaseFlags |= 4;
      duo.haruAnim = 'victory';
      duo.chuyiAnim = 'victory';
      duo.haruAnimTime = 0;
      duo.chuyiAnimTime = 0;
      emitAudio(state, 'duo_finale', 1);
      emitAudio(state, isHaruComet ? 'duo_comet_matrix' : 'duo_roar_tide', 1.05);
      addShake(state, isHaruComet ? 8.2 : 8.8, 0.34);
      state.hitstopTimer = 0.068;
      state.particles.push({
        kind: 'heart',
        x: duo.haruX + 6,
        y: duo.haruY - 36,
        vx: -8,
        vy: -22,
        size: 7,
        color: '#FF7D9E',
        colorAlt: '#FFD4DF',
        angle: 0,
        life: 0.95,
        maxLife: 0.95,
      });
      state.particles.push({
        kind: 'note',
        x: duo.chuyiX - 6,
        y: duo.chuyiY - 36,
        vx: 8,
        vy: -20,
        size: 7,
        color: '#FFD56B',
        colorAlt: '#FFF6C8',
        angle: 0,
        life: 0.95,
        maxLife: 0.95,
      });
      state.particles.push({
        kind: 'duo_ring',
        x: duo.centerX,
        y: duo.centerY + 2,
        vx: 0,
        vy: 0,
        size: variantDef.ringSize,
        color: isHaruComet ? '#DCE8F7' : '#FFF4C8',
        colorAlt: variantDef.primaryColor,
        angle: 0,
        life: 0.56,
        maxLife: 0.56,
      });

      // 清除变体专属半径内的敌方弹幕，转化成银冰/暖金星屑
      const clearRadius = variantDef.clearOrbRadius;
      const orbColorA = isHaruComet ? '#9CEBFF' : '#FFE066';
      const orbColorB = isHaruComet ? '#FFFFFF' : '#FF9E44';
      state.enemyOrbs = state.enemyOrbs.filter((orb) => {
        if (Math.hypot(orb.x - duo.centerX, orb.y - duo.centerY) <= clearRadius) {
          spawnBurst(state, 'spark', orb.x, orb.y, 3, orbColorA, orbColorB, 22, 68);
          return false;
        }
        return true;
      });

      // 公共 8 向双猫共鸣穿刺波（伤害按 50%/50% 均分归属）
      for (let i = 0; i < 8; i++) {
        const ang = duo.aimAngle + (i * Math.PI * 2) / 8;
        spawnProjectile(
          state,
          duo.leadCat ?? state.player.activeCat,
          'duo_wave',
          ang,
          245,
          34 * dmgScale,
          210,
          0.65,
          12,
          14,
          { x: duo.centerX, y: duo.centerY },
          true,
        );
      }

      if (isHaruComet) {
        // 银霜彗星破甲阵专属终结：双层八角符文阵 + 3 道高空彗星砸落 + 全阵寒霜与 +25% 破甲易伤
        state.particles.push({
          kind: 'frost_matrix',
          x: duo.centerX,
          y: duo.centerY + 2,
          vx: 0,
          vy: 0,
          size: HARU_COMET_MODS.matrixRadius,
          color: '#7CE4FF',
          colorAlt: '#FFFFFF',
          angle: 0,
          life: 0.72,
          maxLife: 0.72,
        });
        state.particles.push({
          kind: 'frost_matrix',
          x: duo.centerX,
          y: duo.centerY + 2,
          vx: 0,
          vy: 0,
          size: 86,
          color: '#DCE8F7',
          colorAlt: '#9CEBFF',
          angle: Math.PI / 8,
          life: 0.62,
          maxLife: 0.62,
        });
        const cometTargets = computeCometDropTargets(
          duo.centerX,
          duo.centerY,
          duo.aimAngle,
          state.enemies,
          HARU_COMET_MODS.matrixRadius,
        );
        for (const t of cometTargets) {
          state.particles.push({
            kind: 'comet_drop',
            x: t.x,
            y: t.y,
            targetX: t.x,
            targetY: t.y + 2,
            vx: 0,
            vy: 0,
            size: 16,
            color: '#FFFFFF',
            colorAlt: '#7CE4FF',
            angle: 0,
            life: 0.56,
            maxLife: 0.56,
          });
        }
        spawnBurst(state, 'fur_silver', duo.centerX, duo.centerY - 6, 24, '#F2F4F7', '#7CE4FF', 62, 175);

        for (const enemy of state.enemies) {
          const d = Math.hypot(enemy.x - duo.centerX, enemy.y - duo.centerY);
          if (d <= HARU_COMET_MODS.matrixRadius + enemy.radius) {
            const ang = Math.atan2(enemy.y - duo.centerY, enemy.x - duo.centerX);
            const slow = enemy.isBoss ? HARU_COMET_MODS.frostRatio * 0.5 : HARU_COMET_MODS.frostRatio;
            enemy.frostTimer = Math.max(enemy.frostTimer, HARU_COMET_MODS.frostDuration);
            enemy.frostRatio = Math.max(enemy.frostRatio, slow);
            enemy.armorBreakTimer = Math.max(enemy.armorBreakTimer ?? 0, HARU_COMET_MODS.armorBreakDuration);
            enemy.armorBreakRatio = Math.max(enemy.armorBreakRatio ?? 0, HARU_COMET_MODS.armorBreakRatio);
            damageEnemy(
              state,
              enemy,
              HARU_COMET_MODS.cometDamage * dmgScale,
              Math.cos(ang) * 90,
              Math.sin(ang) * 90,
              0.42,
              true,
              false,
              true,
              'haru',
              true,
            );
          }
        }
        for (const obs of state.obstacles) {
          if (obs.destructible && Math.hypot(obs.x - duo.centerX, obs.y - duo.centerY) <= HARU_COMET_MODS.matrixRadius) {
            damageObstacle(state, obs, 38);
          }
        }
        hitTrainingDummiesInRadius(
          state,
          duo.centerX,
          duo.centerY,
          HARU_COMET_MODS.matrixRadius,
          HARU_COMET_MODS.cometDamage * dmgScale,
          true,
          '破甲',
          'duo_ult',
        );
      } else {
        // 金鬃万象狮吼潮专属终结：三层声波海啸 + 3 枚巨型正面狮吼波 + 全阵灼烧击退 + 疾风提神
        for (let i = 0; i < 3; i++) {
          state.particles.push({
            kind: 'roar_tide',
            x: duo.centerX,
            y: duo.centerY + 2,
            vx: 0,
            vy: 0,
            size: 90 + i * 38,
            color: i === 2 ? '#FFFFFF' : '#FFE066',
            colorAlt: i === 0 ? '#FF8A38' : '#E0A863',
            angle: duo.aimAngle + i * 0.45,
            life: 0.48 + i * 0.14,
            maxLife: 0.48 + i * 0.14,
          });
        }
        spawnBurst(state, 'fur_gold', duo.centerX, duo.centerY - 6, 26, '#FAF5EC', '#FF9E44', 66, 185);
        const goldenDuoRoar = state.weather.enabled && state.weather.current === 'golden_hour';
        if (goldenDuoRoar) {
          spawnSunPrismRing(state, duo.centerX, duo.centerY + 2, 58, duo.aimAngle);
          notifyWeatherResonance(state, 'golden_roar', duo.centerX, duo.centerY);
        }
        for (const offset of [-0.22, 0, 0.22]) {
          spawnProjectile(
            state,
            'chuyi',
            'roarwave',
            duo.aimAngle + offset,
            goldenDuoRoar
              ? CHUYI_ROAR_MODS.surgeWaveSpeed * WEATHER_RESONANCE_MODS.goldenRoarSpeedMult
              : CHUYI_ROAR_MODS.surgeWaveSpeed,
            (goldenDuoRoar
              ? CHUYI_ROAR_MODS.surgeWaveDamage * WEATHER_RESONANCE_MODS.goldenRoarDamageMult
              : CHUYI_ROAR_MODS.surgeWaveDamage) * dmgScale,
            210,
            goldenDuoRoar ? 0.78 * WEATHER_RESONANCE_MODS.goldenRoarLifeMult : 0.78,
            14,
            16,
            { x: duo.centerX, y: duo.centerY },
            true,
            false,
            goldenDuoRoar,
          );
        }
        for (const enemy of state.enemies) {
          if (enemy.hp <= 0) continue;
          const d = Math.hypot(enemy.x - duo.centerX, enemy.y - duo.centerY);
          if (d <= CHUYI_ROAR_MODS.tideRadius + enemy.radius) {
            const ang = Math.atan2(enemy.y - duo.centerY, enemy.x - duo.centerX);
            const wasUnburned = enemy.burnTimer <= 0;
            enemy.burnTimer = Math.max(enemy.burnTimer, CHUYI_ROAR_MODS.burnDuration);
            enemy.burnDamage = Math.max(enemy.burnDamage, CHUYI_ROAR_MODS.burnDamage);
            if (wasUnburned) enemy.burnTickTimer = 0.5;
            damageEnemy(
              state,
              enemy,
              CHUYI_ROAR_MODS.tideDamage * dmgScale,
              Math.cos(ang) * CHUYI_ROAR_MODS.tideKnockback,
              Math.sin(ang) * CHUYI_ROAR_MODS.tideKnockback,
              0.46,
              true,
              false,
              true,
              'chuyi',
              true,
            );
          }
        }
        // 金鬃狮吼振奋士气：给予在场双猫短暂猫薄荷疾风律动（不缩短已有更长增益）
        state.player.catnipTimer = Math.max(state.player.catnipTimer, CHUYI_ROAR_MODS.catnipRefreshDuration);
        if (state.p2) {
          state.p2.catnipTimer = Math.max(state.p2.catnipTimer, CHUYI_ROAR_MODS.catnipRefreshDuration);
        }
        hitTrainingDummiesInRadius(
          state,
          duo.centerX,
          duo.centerY,
          CHUYI_ROAR_MODS.tideRadius,
          CHUYI_ROAR_MODS.tideDamage * dmgScale,
          true,
          '狮吼',
          'duo_ult',
        );
      }

      // 合体共鸣赋予双猫各 +10 HP 奖励与风格加分
      for (const id of ['haru', 'chuyi'] as const) {
        const v = state.player.roster[id];
        if (!v.fainted) {
          v.hp = Math.min(v.maxHp, v.hp + 10);
        }
      }
      state.score += state.training.active ? 0 : 120;
      addFloatingText(
        state,
        state.training.active ? variantDef.dojoFloatText : variantDef.finaleFloatText,
        duo.centerX,
        duo.centerY - 28,
        variantDef.primaryColor,
        1.2,
        0.95,
      );
    }
  }

  // 收招结束：主力猫平滑落回自己的演出坐标；若 AI 伙伴在场则衔接至另一侧
  if (duo.timer <= 0) {
    const p = state.player;
    p.x = p.activeCat === 'haru' ? duo.haruX : duo.chuyiX;
    p.y = p.activeCat === 'haru' ? duo.haruY : duo.chuyiY;
    p.vx = 0;
    p.vy = 0;
    p.anim = 'idle';
    resolvePlayerCollisions(state);
    if (state.coop.active && state.p2) {
      state.p2.x = duo.chuyiX;
      state.p2.y = duo.chuyiY;
      state.p2.vx = 0;
      state.p2.vy = 0;
      state.p2.anim = p.roster.chuyi.fainted ? 'hurt' : 'idle';
      resolvePlayerCollisions(state, state.p2);
    } else if (state.companion.active) {
      const c = state.companion;
      c.catId = getPartnerCat(p.activeCat);
      c.x = c.catId === 'haru' ? duo.haruX : duo.chuyiX;
      c.y = c.catId === 'haru' ? duo.haruY : duo.chuyiY;
      c.vx = 0;
      c.vy = 0;
      c.anim = p.roster[c.catId].fainted ? 'hurt' : 'idle';
      c.tactic = p.roster[c.catId].fainted ? 'resting' : 'follow';
      clampToArena(c);
    }
    duo.active = false;
    duo.haruJump = 0;
    spawnBurst(state, 'spark', duo.centerX, duo.centerY - 8, 10, '#DCE8F7', '#FFE88A', 28, 92);
  }
}

/** 切换出战猫并触发入场援护技（E/Tab 或伙伴濒危自动接力） */
export function triggerCatSwap(state: GameState, forced = false): boolean {
  if (state.coop.active) {
    if (!forced) {
      state.bannerText = '双人模式各自操控 Haru / Chuyi';
      state.bannerTimer = 0.85;
      emitAudio(state, 'select', 0.65);
    }
    return false;
  }
  const p = state.player;
  const partnerId = getPartnerCat(p.activeCat);
  const partnerVital = p.roster[partnerId];
  if (partnerVital.fainted) return false;
  if (!forced && (state.phase !== 'playing' || p.swapCooldown > 0 || p.ultTimer > 0)) return false;

  const mods = computeUpgradeMods(state.upgrades);
  const oldCat = p.activeCat;
  // 若 AI 伙伴在场，无缝互换两只猫咪的站位与朝向，让玩家原地接管另一只猫
  if (state.companion.active) {
    const c = state.companion;
    const prevPx = p.x;
    const prevPy = p.y;
    const prevPFacing = p.facing;
    p.x = c.x;
    p.y = c.y;
    p.facing = c.facing;
    c.x = prevPx;
    c.y = prevPy;
    c.facing = prevPFacing;
    c.vx = 0;
    c.vy = 0;
    c.catId = oldCat;
    c.radius = CAT_CONFIGS[oldCat].radius;
    c.attackTimer = 0;
    c.dodgeTimer = 0;
    c.hurtTimer = 0;
    c.comboStep = 0;
    c.invulnTimer = Math.max(c.invulnTimer, 0.55);
    c.tactic = p.roster[oldCat].fainted ? 'resting' : 'follow';
    c.anim = p.roster[oldCat].fainted ? 'hurt' : 'idle';
    c.animTime = 0;
    clampToArena(p);
    clampToArena(c);
  }
  p.activeCat = partnerId;
  p.radius = CAT_CONFIGS[partnerId].radius;
  p.swapCooldown = (state.training.active ? 0.9 : SWAP_COOLDOWN) * mods.swapCooldownMult;
  p.attackTimer = 0;
  resetChargeState(p);
  p.chargeAttackTimer = 0;
  p.dodgeTimer = 0;
  p.hurtTimer = 0;
  p.comboStep = 0;
  p.invulnTimer = Math.max(p.invulnTimer, forced ? 0.9 : 0.42);
  p.flashTimer = 0.14;
  if (!forced) {
    addSynergy(state, 18);
    if (state.training.active) {
      recordDojoDrill(state, 'swap_assist');
    }
  }
  emitAudio(state, 'swap', 1);

  if (partnerId === 'haru') {
    state.bannerText = forced ? 'Haru 救场重砸!' : 'Haru 援护登场!';
    state.bannerTimer = 0.9;
    state.particles.push({
      kind: 'slam_ring',
      x: p.x,
      y: p.y + 2,
      vx: 0,
      vy: 0,
      size: 48,
      color: '#DCE2EA',
      colorAlt: '#232934',
      angle: 0,
      life: 0.3,
      maxLife: 0.3,
    });
    spawnBurst(state, 'fur_silver', p.x, p.y - 6, 12, '#F2F4F7', '#6E7782', 35, 105);
    for (const enemy of state.enemies) {
      const d = Math.hypot(enemy.x - p.x, enemy.y - p.y);
      if (d <= 52 + enemy.radius) {
        const ang = Math.atan2(enemy.y - p.y, enemy.x - p.x);
        damageEnemy(
          state,
          enemy,
          24 * mods.assistDamageMult,
          Math.cos(ang) * 195,
          Math.sin(ang) * 195,
          0.35,
          true,
        );
      }
    }
    hitTrainingDummiesInRadius(state, p.x, p.y, 52, 24 * mods.assistDamageMult, true, '援护重砸', 'swap_assist');
    addShake(state, 3.6, 0.16);
  } else {
    state.bannerText = forced ? 'Chuyi 救场疾驰!' : 'Chuyi 援护登场!';
    state.bannerTimer = 0.9;
    spawnBurst(state, 'fur_gold', p.x, p.y - 6, 12, '#FAF5EC', '#C6833E', 35, 110);
    for (const offset of [-0.36, 0, 0.36]) {
      spawnProjectile(
        state,
        'chuyi',
        'spark',
        p.aimAngle + offset,
        225,
        15 * mods.assistDamageMult,
        70,
        0.72,
        2,
        6,
      );
    }
    // 短暂疾步加持
    p.catnipTimer = Math.max(p.catnipTimer, 1.8);
  }
  return true;
}

/** 玩家受击处理（优先消耗「静电蓬毛护盾」挡伤并释放静电脉冲；支持双人 P1/P2 独立判伤与倒地） */
function damagePlayer(
  state: GameState,
  damage: number,
  fromX: number,
  fromY: number,
  actor: PlayerState = state.player,
): void {
  const p = actor;
  if (p.invulnTimer > 0 || state.phase !== 'playing') return;
  if (p.roster[p.activeCat].fainted) return;

  if (p.shieldCharges > 0) {
    p.shieldCharges -= 1;
    state.runStats.shieldBlocks += 1;
    p.invulnTimer = 0.72;
    p.flashTimer = 0.16;
    emitAudio(state, 'shield_block', 1);
    addShake(state, 3.2, 0.14);
    addFloatingText(state, '护盾!', p.x, p.y - 22, '#8CF2FF', 1.15, 0.7);
    state.particles.push({
      kind: 'static_arc',
      x: p.x,
      y: p.y - 4,
      vx: 0,
      vy: 0,
      size: 46,
      color: '#A8F2FF',
      colorAlt: '#FFF4A3',
      angle: 0,
      life: 0.32,
      maxLife: 0.32,
    });
    spawnBurst(state, 'spark', p.x, p.y - 6, 10, '#8CF2FF', '#FFFFFF', 40, 120);
    for (const enemy of state.enemies) {
      const d = Math.hypot(enemy.x - p.x, enemy.y - p.y);
      if (d <= 56 + enemy.radius) {
        const ang = Math.atan2(enemy.y - p.y, enemy.x - p.x);
        damageEnemy(state, enemy, 14, Math.cos(ang) * 210, Math.sin(ang) * 210, 0.38, false, false);
      }
    }
    // 「静电连环」羁绊：破盾时额外弹射锯齿链式闪电
    if (computeUpgradeMods(state.upgrades).hasStaticChain) {
      triggerStaticChain(state, p.x, p.y);
    }
    return;
  }

  const vital = p.roster[p.activeCat];
  const cfg = CAT_CONFIGS[p.activeCat];
  // 护主战术光环：AI 伙伴近身守卫时为主猫提供 12% 减伤庇护（仅非双人 AI 模式下生效）
  const partnerFainted = state.player.roster[state.companion.catId].fainted;
  const guardDr = state.coop.active
    ? 0
    : getCompanionGuardPlayerReduction(state.companion, p, partnerFainted);
  const finalDamage = guardDr > 0 ? Math.max(1, Math.round(damage * (1 - guardDr))) : damage;
  const prevHp = vital.hp;
  // 训练道场最低保留 1 HP，让玩家能完整体验受击动画/飞毛与护盾，绝不意外判负
  vital.hp = state.training.active ? Math.max(1, vital.hp - finalDamage) : Math.max(0, vital.hp - finalDamage);
  if (!state.training.active) {
    state.runStats.damageTaken += Math.max(0, prevHp - vital.hp);
  }
  p.invulnTimer = 0.62;
  p.hurtTimer = 0.3;
  p.flashTimer = 0.16;
  p.anim = 'hurt';
  p.animTime = 0;
  p.attackTimer = 0;
  resetChargeState(p);
  p.chargeAttackTimer = 0;

  // 清零当前连击与实时评级（保留本局最高评级 peakRank 供回顾）
  state.combo = 0;
  state.comboTimer = 0;
  clearActiveComboRank(state.comboStyle);
  p.attackCancelBoost = false;
  p.dashCancelTimer = 0;
  p.dashCancelChain = 0;

  const ang = Math.atan2(p.y - fromY, p.x - fromX);
  const kb = 140 * (1 - cfg.knockbackResist);
  p.vx += Math.cos(ang) * kb;
  p.vy += Math.sin(ang) * kb;

  // 受击飞毛演出 + 情绪符号（冲击星 & 天蓝像素汗珠）
  if (p.activeCat === 'haru') {
    spawnBurst(state, 'fur_silver', p.x, p.y - 10, 10, '#F2F4F7', '#6E7782', 42, 118);
  } else {
    spawnBurst(state, 'fur_gold', p.x, p.y - 10, 10, '#FAF5EC', '#C6833E', 42, 118);
  }
  state.particles.push({
    kind: 'anger',
    x: p.x - p.facing * 8,
    y: p.y - 30,
    vx: -p.facing * 12,
    vy: -16,
    size: 4,
    color: '#FFE45E',
    colorAlt: '#FFFFFF',
    angle: 0,
    life: 0.38,
    maxLife: 0.38,
  });
  state.particles.push({
    kind: 'sweat',
    x: p.x + p.facing * 11,
    y: p.y - 24,
    vx: p.facing * 22,
    vy: -28,
    size: 5,
    color: '#6CE4FF',
    colorAlt: '#FFFFFF',
    angle: 0,
    life: 0.56,
    maxLife: 0.56,
  });

  emitAudio(state, 'player_hurt', 1);
  addShake(state, 4.5, 0.18);
  addFloatingText(
    state,
    guardDr > 0 ? `-${finalDamage} 护卫` : `-${finalDamage}`,
    p.x,
    p.y - 20,
    guardDr > 0 ? '#A8E2FF' : '#FF7B7B',
    1.15,
    0.65,
  );

  if (vital.hp <= 0) {
    vital.fainted = true;
    // 双人合作模式：若队友仍存活则保留倒地待拉起/唤醒态，不自动切猫
    if (state.coop.active && state.p2) {
      const otherCat = getPartnerCat(p.activeCat);
      if (!state.player.roster[otherCat].fainted) {
        p.vx = 0;
        p.vy = 0;
        state.bannerText = `${cfg.name} 力竭! 靠近拉起或单按合体唤醒!`;
        state.bannerTimer = 1.45;
        return;
      }
    } else if (triggerCatSwap(state, true)) {
      // 单人模式：若另一只猫仍健康，自动接力救场
      return;
    }
    // 双猫皆倒下，结算并更新本地最高纪录（沙盒模式跳过一切局外写盘）
    state.phase = 'gameover';
    state.bannerText = '';
    emitAudio(state, 'gameover', 1);
    if (state.micro.active) {
      // 限时微挑战战败仅写入战报历史供筛选复盘，不污染主线纪录
      state.micro.earnedStars = 0;
      state.micro.newMicroRecord = false;
      state.micro.microCansEarned = 0;
      const report = buildBattleReport(state);
      const maxExistingId = state.battleHistory.reduce((acc, item) => Math.max(acc, item.id), 0);
      const entry = createBattleHistoryEntry(state, report, maxExistingId + 1, 0);
      state.battleHistory = appendBattleHistory(state.battleHistory, entry);
    } else if (!state.customRoom.active) {
      if (state.score > state.highScore.bestScore) {
        state.highScore.bestScore = state.score;
        state.newBestScore = true;
      }
      if (state.wave > state.highScore.bestWave) {
        state.highScore.bestWave = state.wave;
      }
      if (state.maxCombo > state.highScore.bestCombo) {
        state.highScore.bestCombo = state.maxCombo;
      }
      updateChallengeRecordOnEnd(state, false);
      finalizeRunEnd(state, false);
    } else {
      // 自定义挑战房仅记录纯外观纪念角标（如「沙盒初探」），绝不污染常规存档
      awardCustomRoomBadgesOnEnd(state, false);
    }
  }
}

/** AI 伙伴受击处理（绝不单独触发战败；力竭后进入 resting 等待 [F] 唤醒或过波复活） */
function damageCompanion(state: GameState, damage: number, fromX: number, fromY: number): void {
  const c = state.companion;
  if (!c.active || c.invulnTimer > 0 || c.dodgeTimer > 0 || state.phase !== 'playing') return;
  const vital = state.player.roster[c.catId];
  if (vital.fainted) return;

  const cfg = CAT_CONFIGS[c.catId];
  const cmdDef = COMPANION_COMMAND_DEFS[c.command];
  const scaled = Math.max(1, Math.round(damage * COMPANION_TAKEN_SCALE * cmdDef.takenMult));
  vital.hp = state.training.active ? Math.max(1, vital.hp - scaled) : Math.max(0, vital.hp - scaled);
  c.invulnTimer = COMPANION_HURT_IFRAMES;
  c.hurtTimer = 0.28;
  c.flashTimer = 0.14;
  c.anim = 'hurt';
  c.animTime = 0;
  c.attackTimer = 0;

  const ang = Math.atan2(c.y - fromY, c.x - fromX);
  const kb = 105 * (1 - cfg.knockbackResist);
  c.vx += Math.cos(ang) * kb;
  c.vy += Math.sin(ang) * kb;

  if (c.catId === 'haru') {
    spawnBurst(state, 'fur_silver', c.x, c.y - 8, 5, '#F2F4F7', '#6E7782', 26, 80);
  } else {
    spawnBurst(state, 'fur_gold', c.x, c.y - 8, 5, '#FAF5EC', '#C6833E', 26, 80);
  }
  addFloatingText(state, `-${scaled}`, c.x, c.y - 18, '#FFB0B8', 0.85, 0.56);

  if (vital.hp <= 0) {
    vital.fainted = true;
    c.tactic = 'resting';
    c.vx = 0;
    c.vy = 0;
    state.bannerText = `${cfg.name} 力竭休整 · [F]可唤醒`;
    state.bannerTimer = 1.2;
    emitAudio(state, 'player_hurt', 0.65);
  }
}

/**
 * 推进智能猫咪 AI 援护跟随伙伴状态机
 * 仅在 experimental 开关开启时运行，确保默认单猫玩法零性能开销与零行为漂移。
 */
function updateCompanion(state: GameState, dt: number): void {
  const c = state.companion;
  const p = state.player;
  const partnerId = getPartnerCat(p.activeCat);

  if (!c.enabled || state.coop.active) {
    c.active = false;
    return;
  }

  if (c.catId !== partnerId || !c.active) {
    c.catId = partnerId;
    c.radius = CAT_CONFIGS[partnerId].radius;
    if (!c.active) {
      c.active = true;
      placeCompanionBesidePlayer(c, p.x, p.y, p.facing);
    }
  }

  const vital = p.roster[c.catId];
  const cfg = CAT_CONFIGS[c.catId];
  const cmdDef = COMPANION_COMMAND_DEFS[c.command];
  const syncMods = computeCompanionSyncMods(c.syncStacks);
  c.invulnTimer = Math.max(0, c.invulnTimer - dt);
  c.hurtTimer = Math.max(0, c.hurtTimer - dt);
  c.flashTimer = Math.max(0, c.flashTimer - dt);
  c.dodgeCooldown = Math.max(0, c.dodgeCooldown - dt);
  c.attackCooldown = Math.max(0, c.attackCooldown - dt);
  c.assistCooldown = Math.max(0, c.assistCooldown - dt);
  c.commandBannerTimer = Math.max(0, c.commandBannerTimer - dt);
  c.commandCooldown = Math.max(0, c.commandCooldown - dt);
  if (c.syncTimer > 0) {
    c.syncTimer = Math.max(0, c.syncTimer - dt);
    if (c.syncTimer <= 0) c.syncStacks = 0;
  }

  // 伙伴已力竭：原地安心喘息等待 [F] 羁绊唤醒或过波自动归队
  if (vital.fainted) {
    c.tactic = 'resting';
    c.vx = 0;
    c.vy = 0;
    c.attackTimer = 0;
    c.dodgeTimer = 0;
    c.anim = 'hurt';
    c.animTime += dt;
    return;
  }

  // 闪避冲刺滑行阶段
  if (c.dodgeTimer > 0) {
    c.dodgeTimer = Math.max(0, c.dodgeTimer - dt);
    const spd = cfg.dodgeSpeed * 0.94;
    c.vx = c.dodgeDirX * spd;
    c.vy = c.dodgeDirY * spd;
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.anim = 'dodge';
    c.animTime += dt;
    if (Math.floor(c.animTime * 28) !== Math.floor((c.animTime - dt) * 28)) {
      state.particles.push({
        kind: 'afterimage',
        x: c.x,
        y: c.y,
        vx: 0,
        vy: 0,
        size: 1,
        color: c.catId === 'haru' ? '#AEEBFF' : '#FFE082',
        tintColor: c.catId === 'haru' ? '#AEEBFF' : '#FFE082',
        angle: 0,
        life: 0.16,
        maxLife: 0.16,
        catId: c.catId,
        anim: 'dodge',
        animTime: c.animTime,
        facing: c.facing,
      });
    }
    for (const obs of state.obstacles) {
      const push = resolveCircleObstacle(c.x, c.y, c.radius, obs);
      if (push) {
        c.x += push.x;
        c.y += push.y;
      }
    }
    clampToArena(c);
    return;
  }

  const target = findCompanionTarget(c, p, state.enemies, state.trainingDummies, state.training.active);
  const threat = detectCompanionThreat(c, state.enemies, state.enemyOrbs, BOSS_LASER_LENGTH);

  // 高危弹幕/红圈/激光预警：自动触发灵动闪避
  if (threat && c.dodgeCooldown <= 0 && c.hurtTimer <= 0 && c.attackTimer <= 0) {
    c.dodgeDirX = threat.x;
    c.dodgeDirY = threat.y;
    c.dodgeTimer = cfg.dodgeDuration * 0.9;
    c.dodgeCooldown = cfg.dodgeCooldown * cmdDef.dodgeCdMult;
    c.invulnTimer = Math.max(c.invulnTimer, cfg.dodgeIFrames * 0.95);
    c.facing = threat.x < -0.05 ? -1 : 1;
    c.tactic = 'evade';
    c.anim = 'dodge';
    c.animTime = 0;
    emitAudio(state, 'dodge', 0.42);
    return;
  }

  // 更新朝向与瞄准角
  if (target) {
    c.aimAngle = Math.atan2(target.y - c.y, target.x - c.x);
    if (c.hurtTimer <= 0) c.facing = Math.cos(c.aimAngle) < -0.05 ? -1 : 1;
  } else if (Math.hypot(c.vx, c.vy) > 6) {
    c.facing = c.vx < 0 ? -1 : 1;
  }

  // 正在播放攻击帧：过半触发伤害判定
  if (c.attackTimer > 0) {
    c.attackTimer = Math.max(0, c.attackTimer - dt);
    c.anim = 'attack';
    c.animTime += dt;
    if (!c.attackHitDone && c.attackTimer <= c.attackDuration * 0.52) {
      c.attackHitDone = true;
      const stepIdx = Math.max(0, Math.min(2, c.comboStep - 1)) as 0 | 1 | 2;
      const mods = computeUpgradeMods(state.upgrades);
      const baseDmg = cfg.comboDamage[stepIdx] * COMPANION_DAMAGE_SCALE * cmdDef.damageMult * syncMods.companionDmgMult;
      const isHeavy = c.comboStep === 3;

      if (c.catId === 'haru') {
        const range = cfg.comboRange[stepIdx] + (isHeavy ? 4 : 0);
        state.particles.push({
          kind: isHeavy ? 'kick_ring' : 'slash',
          x: c.x + Math.cos(c.aimAngle) * (isHeavy ? 20 : 18),
          y: c.y - 6 + Math.sin(c.aimAngle) * 14,
          vx: 0,
          vy: 0,
          size: isHeavy ? 28 : 22,
          color: '#DCE8F7',
          colorAlt: '#6E7782',
          angle: c.aimAngle,
          life: 0.18,
          maxLife: 0.18,
        });
        emitAudio(state, isHeavy ? 'kick_haru' : 'slash_haru', 0.44);
        for (const e of state.enemies) {
          if (e.hp <= 0) continue;
          if (isCircleInArc(c.x, c.y, c.aimAngle, isHeavy ? 2.15 : 1.75, range, e.x, e.y, e.radius)) {
            const ang = Math.atan2(e.y - c.y, e.x - c.x);
            const kb = isHeavy ? 175 : 85;
            damageEnemy(
              state,
              e,
              baseDmg,
              Math.cos(ang) * kb,
              Math.sin(ang) * kb,
              isHeavy ? 0.24 : 0.12,
              isHeavy,
              true,
              true,
              'haru',
              false,
              true,
            );
          }
        }
        hitTrainingDummiesInArc(
          state,
          c.x,
          c.y,
          c.aimAngle,
          isHeavy ? 2.15 : 1.75,
          range,
          baseDmg * mods.damageMult,
          isHeavy,
          isHeavy ? 'AI蹬踢' : 'AI挥爪',
          undefined,
          'haru',
          true,
        );
      } else {
        // Chuyi AI：远程发射金色星火或三段穿透星弹
        const kind = isHeavy ? 'starball' : 'spark';
        emitAudio(state, isHeavy ? 'star_chuyi' : 'slash_chuyi', 0.42);
        spawnProjectile(
          state,
          'chuyi',
          kind,
          c.aimAngle,
          isHeavy ? 235 : 220,
          baseDmg,
          isHeavy ? 105 : 46,
          isHeavy ? 0.85 : 0.68,
          isHeavy ? 2 : 1,
          isHeavy ? 8 : 5,
          { x: c.x, y: c.y },
          false,
          true,
        );
      }
    }
    if (c.attackTimer <= 0) {
      const baseCd = c.catId === 'haru' ? (c.comboStep === 3 ? 0.56 : 0.24) : c.comboStep === 3 ? 0.68 : 0.32;
      c.attackCooldown = baseCd * cmdDef.attackCdMult * syncMods.companionCdMult;
    }
  } else if (c.hurtTimer <= 0 && target) {
    // 尝试触发 AI 招牌援护小招
    if (
      c.assistCooldown <= 0 &&
      ((c.catId === 'haru' && target.distToCompanion <= 58) ||
        (c.catId === 'chuyi' && target.distToCompanion <= cmdDef.chuyiEngageRange))
    ) {
      c.assistCooldown = cmdDef.assistCooldown * syncMods.companionCdMult;
      c.tactic = 'assist';
      c.anim = 'ult';
      c.animTime = 0;
      c.attackCooldown = 0.65 * cmdDef.attackCdMult;
      const mods = computeUpgradeMods(state.upgrades);
      if (c.catId === 'haru') {
        const dmg = 22 * COMPANION_DAMAGE_SCALE * cmdDef.damageMult * syncMods.companionDmgMult * mods.assistDamageMult;
        emitAudio(state, 'slam_haru', 0.52);
        state.particles.push({
          kind: 'slam_ring',
          x: c.x,
          y: c.y + 2,
          vx: 0,
          vy: 0,
          size: 46,
          color: '#DCE8F7',
          colorAlt: '#232934',
          angle: 0,
          life: 0.28,
          maxLife: 0.28,
        });
        addFloatingText(state, '护卫拍!', c.x, c.y - 24, '#BFE2FF', 0.86, 0.72);
        for (const e of state.enemies) {
          if (e.hp <= 0) continue;
          if (Math.hypot(e.x - c.x, e.y - c.y) <= 52 + e.radius) {
            const ang = Math.atan2(e.y - c.y, e.x - c.x);
            damageEnemy(state, e, dmg, Math.cos(ang) * 185, Math.sin(ang) * 185, 0.32, true, true, true, 'haru', false, true);
          }
        }
        hitTrainingDummiesInRadius(state, c.x, c.y, 52, dmg * mods.damageMult, true, 'AI护卫拍', undefined, 'haru', true);
      } else {
        const dmg = 18 * COMPANION_DAMAGE_SCALE * cmdDef.damageMult * syncMods.companionDmgMult * mods.assistDamageMult;
        emitAudio(state, 'roar_chuyi', 0.48);
        addFloatingText(state, '微吼波!', c.x, c.y - 24, '#FFE39C', 0.86, 0.72);
        for (const off of [-0.18, 0.18]) {
          spawnProjectile(
            state,
            'chuyi',
            'roarwave',
            c.aimAngle + off,
            215,
            dmg,
            115,
            0.52,
            6,
            10,
            { x: c.x, y: c.y },
            false,
            true,
          );
        }
      }
    } else if (c.attackCooldown <= 0) {
      const canHit =
        c.catId === 'haru'
          ? target.distToCompanion <= cfg.comboRange[Math.min(2, c.comboStep)] + target.radius + 4
          : target.distToCompanion <= Math.max(COMPANION_CHUYI_MAX_RANGE + 52, cmdDef.chuyiEngageRange + 16);
      if (canHit) {
        const nextStep = ((c.comboStep % 3) + 1) as 1 | 2 | 3;
        c.comboStep = nextStep;
        c.attackDuration = cfg.comboDuration[nextStep - 1] * 1.12;
        c.attackTimer = c.attackDuration;
        c.attackHitDone = false;
        c.anim = 'attack';
        c.animTime = 0;
      }
    }
  }

  // 计算并应用 AI 移动向量（攻击与受击时适当减速保持自然重心）
  const steer = computeCompanionMoveDir(c, p, target, threat, dt);
  if (c.tactic !== 'assist' || c.attackCooldown < 0.35) {
    c.tactic = steer.tactic;
  }
  const moveMult = c.hurtTimer > 0 ? 0.25 : c.attackTimer > 0 ? 0.38 : 1;
  const maxSpd =
    cfg.moveSpeed *
    COMPANION_SPEED_SCALE *
    cmdDef.speedMult *
    (1 + computeCodexBonuses(state.bossCodex).startMoveSpeedBonus) *
    moveMult;
  c.vx = c.vx * 0.72 + steer.mx * maxSpd * 0.28;
  c.vy = c.vy * 0.72 + steer.my * maxSpd * 0.28;
  const prevCx = c.x;
  const prevCy = c.y;
  c.x += c.vx * dt;
  c.y += c.vy * dt;

  // 障碍碰撞与边界钳制
  for (const obs of state.obstacles) {
    const push = resolveCircleObstacle(c.x, c.y, c.radius, obs);
    if (push) {
      c.x += push.x;
      c.y += push.y;
    }
  }
  clampToArena(c);
  const compMoveDist = Math.hypot(c.x - prevCx, c.y - prevCy);
  if (compMoveDist > 0.2) {
    stepWeatherMovementResonance(state, c.catId, c.x, c.y, compMoveDist, Math.atan2(c.y - prevCy, c.x - prevCx), c);
  }

  if (c.hurtTimer <= 0 && c.attackTimer <= 0 && (c.anim !== 'ult' || c.attackCooldown < 0.2)) {
    const moving = Math.hypot(c.vx, c.vy) > 10;
    c.anim = moving ? 'run' : 'idle';
    c.animTime += dt;
  } else if (c.hurtTimer > 0 || c.anim === 'ult') {
    c.animTime += dt;
  }
}

/** 推进双人合作辅助状态（双按共鸣窗口计时、倒地贴身拉起、默契层数衰减） */
function updateCoopSupport(state: GameState, dt: number): void {
  if (!state.coop.active || !state.p2) return;
  tickDuoResonance(state.coop, dt);

  const c = state.companion;
  if (c.syncTimer > 0) {
    c.syncTimer = Math.max(0, c.syncTimer - dt);
    if (c.syncTimer <= 0) c.syncStacks = 0;
  }

  // 若恰好一方倒下且另一方存活，支持贴身 1.5s 读条拉起
  const haruDown = state.player.roster.haru.fainted;
  const chuyiDown = state.player.roster.chuyi.fainted;
  if (haruDown !== chuyiDown) {
    const downedCat: CatId = haruDown ? 'haru' : 'chuyi';
    const downedActor = haruDown ? state.player : state.p2;
    const rescuer = haruDown ? state.p2 : state.player;
    const dist = Math.hypot(rescuer.x - downedActor.x, rescuer.y - downedActor.y);
    if (stepCoopProximityRevive(state.coop, downedCat, dist, dt)) {
      const vital = state.player.roster[downedCat];
      vital.fainted = false;
      vital.hp = Math.max(1, Math.round(vital.maxHp * COOP_REVIVE_HP_RATIO));
      downedActor.invulnTimer = 1.0;
      downedActor.hurtTimer = 0;
      downedActor.anim = 'victory';
      downedActor.animTime = 0;
      emitAudio(state, 'duo_revive', 0.9);
      addFloatingText(state, '已拉起!', downedActor.x, downedActor.y - 26, '#9BFFB8', 1.12, 0.9);
      state.particles.push({
        kind: 'heart',
        x: downedActor.x,
        y: downedActor.y - 32,
        vx: 0,
        vy: -20,
        size: 7,
        color: '#FF7D9E',
        colorAlt: '#FFD4DF',
        angle: 0,
        life: 0.95,
        maxLife: 0.95,
      });
    }
  } else {
    state.coop.reviveTarget = null;
    state.coop.reviveProgress = 0;
  }
}

/** 更新玩家移动、攻击、闪避、大招与切换（支持双人合作 P1/P2 独立驱动） */
function updatePlayer(
  state: GameState,
  input: InputState,
  dt: number,
  actor: PlayerState = state.player,
): void {
  const p = actor;
  const isP2 = actor !== state.player;
  const cfg = CAT_CONFIGS[p.activeCat];
  const mods = computeUpgradeMods(state.upgrades);

  // 单人模式下离场伙伴缓缓回血（叠加双猫默契羁绊）
  if (!state.coop.active && !isP2) {
    const partnerId = getPartnerCat(p.activeCat);
    const partnerVital = p.roster[partnerId];
    if (!partnerVital.fainted && partnerVital.hp < partnerVital.maxHp) {
      partnerVital.hp = Math.min(
        partnerVital.maxHp,
        partnerVital.hp + BENCH_REGEN_PER_SEC * mods.benchRegenMult * dt,
      );
    }
  }

  // 计时器递减
  p.invulnTimer = Math.max(0, p.invulnTimer - dt);
  p.hurtTimer = Math.max(0, p.hurtTimer - dt);
  p.flashTimer = Math.max(0, p.flashTimer - dt);
  p.dodgeCooldown = Math.max(0, p.dodgeCooldown - dt);
  p.swapCooldown = Math.max(0, p.swapCooldown - dt);
  p.comboWindowTimer = Math.max(0, p.comboWindowTimer - dt);
  p.dashCancelTimer = Math.max(0, p.dashCancelTimer - dt);
  p.catnipTimer = Math.max(0, p.catnipTimer - dt);
  p.counterChargeTimer = Math.max(0, p.counterChargeTimer - dt);

  // 双人模式下若当前猫咪力竭倒下，则原地喘息等待队友靠近拉起/合体唤醒或过波自动归队
  if (state.coop.active && p.roster[p.activeCat].fainted) {
    p.vx = 0;
    p.vy = 0;
    p.attackTimer = 0;
    p.dodgeTimer = 0;
    p.ultTimer = 0;
    resetChargeState(p);
    p.chargeAttackTimer = 0;
    p.anim = 'hurt';
    p.animTime += dt;
    return;
  }

  if (p.comboWindowTimer <= 0 && p.attackTimer <= 0) {
    p.comboStep = 0;
    p.attackCancelBoost = false;
  }
  if (p.dashCancelTimer <= 0 && p.comboWindowTimer <= 0 && p.attackTimer <= 0 && p.chargeAttackTimer <= 0) {
    p.dashCancelChain = 0;
  }

  // 更新瞄准方向（鼠标优先，无鼠标时跟随移动向量）
  const moveLen = Math.hypot(input.moveX, input.moveY);
  const mx = moveLen > 0.01 ? input.moveX / moveLen : 0;
  const my = moveLen > 0.01 ? input.moveY / moveLen : 0;

  if (input.hasAim) {
    p.aimAngle = Math.atan2(input.aimY - (p.y - 6), input.aimX - p.x);
  } else if (
    input.autoAim &&
    (input.attackPressed ||
      input.attackHeld ||
      input.chargeHeld ||
      p.chargeActive ||
      input.ultPressed ||
      input.duoUltPressed)
  ) {
    // 移动端触控单摇杆智能自瞄：出招、蓄力或释放技能时自动瞄准射程内最近存活敌人（道场中瞄准最近木桩）
    const aimPool: readonly { x: number; y: number; hp: number }[] =
      state.training.active && state.enemies.length === 0 ? state.trainingDummies : state.enemies;
    const target = findAutoAimTarget(p.x, p.y, aimPool, getAutoAimRange(p.activeCat));
    if (target) {
      p.aimAngle = Math.atan2(target.y - p.y, target.x - p.x);
    } else if (moveLen > 0.1) {
      p.aimAngle = Math.atan2(my, mx);
    }
  } else if (moveLen > 0.1) {
    p.aimAngle = Math.atan2(my, mx);
  }
  if (Math.cos(p.aimAngle) < -0.05) p.facing = -1;
  else if (Math.cos(p.aimAngle) > 0.05) p.facing = 1;

  // 切换援护（E / Tab，仅单人模式生效）
  if (input.swapPressed && !isP2) {
    triggerCatSwap(state, false);
  }

  // 释放双猫合体连携技（F / /）
  if (input.duoUltPressed) {
    castDuoUlt(state, isP2 ? 'p2' : 'p1');
    if (state.duoUlt.active) return;
  }

  // 释放专属大招（Q / ;）
  if (input.ultPressed) {
    castUltimate(state, p);
  }

  if (p.ultTimer > 0) {
    const prevUltAnim = p.animTime;
    updateUltimate(state, dt, p);
    p.vx *= Math.pow(0.08, dt);
    p.vy *= Math.pow(0.08, dt);
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    resolvePlayerCollisions(state, p);
    p.anim = 'ult';
    p.animTime += dt;
    // 大招高潮段补出少量专属着色残影强化气势
    if (Math.floor(prevUltAnim * 18) !== Math.floor(p.animTime * 18)) {
      state.particles.push({
        kind: 'afterimage',
        x: p.x,
        y: p.y,
        vx: 0,
        vy: 0,
        size: 1,
        color: p.activeCat === 'haru' ? '#DCE8F7' : '#FFE082',
        tintColor: p.activeCat === 'haru' ? '#B8F2FF' : '#FFC857',
        angle: 0,
        life: 0.18,
        maxLife: 0.18,
        catId: p.activeCat,
        anim: 'ult',
        animTime: p.animTime,
        facing: p.facing,
      });
    }
    return;
  }

  // 完美闪避后的瞬时满蓄力反击窗口：即使仍在闪避滑步中也能零延迟取消后摇瞬发二阶反击重击
  if (p.counterChargeTimer > 0 && (input.attackPressed || input.chargeHeld)) {
    p.dodgeTimer = 0;
    beginChargeAttackRelease(state, 2, true, p);
    return;
  }

  // 闪避输入（Space / 右键）：命中后摇期间按下可触发「冲刺取消拍」保留段位并返还冷却
  if (input.dodgePressed && p.dodgeTimer <= 0 && p.dodgeCooldown <= 0) {
    const isAttackCancel =
      (p.attackTimer > 0 && p.attackHitDone) || (p.chargeAttackTimer > 0 && p.chargeAttackHitDone);
    const isLeapCancel =
      (p.chargeAttackTimer > 0 && p.chargeAttackHitDone) ||
      (p.activeCat === 'haru' && p.comboStep === 3 && p.attackTimer > 0 && p.attackHitDone);
    const dx = moveLen > 0.05 ? mx : Math.cos(p.aimAngle);
    const dy = moveLen > 0.05 ? my : Math.sin(p.aimAngle);
    const baseCd =
      cfg.dodgeCooldown *
      mods.dodgeCooldownMult *
      (1 - computeCodexBonuses(state.bossCodex).startDodgeCooldownBonus) *
      getWeatherMods(state.weather).dodgeCdMult;
    p.dodgeDirX = dx;
    p.dodgeDirY = dy;
    p.dodgeTimer = cfg.dodgeDuration;
    p.dodgeCooldown = isAttackCancel
      ? baseCd * (1 - (isLeapCancel ? DASH_CANCEL_AIR_COOLDOWN_REFUND : DASH_CANCEL_COOLDOWN_REFUND))
      : baseCd;
    p.dodgeHitIds = [];
    p.perfectDodgeUsed = false;
    if (!state.training.active) {
      state.runStats.dodgeAttempts += 1;
    }
    p.invulnTimer = Math.max(p.invulnTimer, cfg.dodgeIFrames + mods.dodgeIFrameBonus);
    p.attackTimer = 0;
    p.attackCancelBoost = false;
    resetChargeState(p);
    p.chargeAttackTimer = 0;
    p.anim = 'dodge';
    p.animTime = 0;
    if (isAttackCancel) {
      // 冲刺取消拍：延长段位接续窗口，开启强化节拍追击并奖励少量能量/协同
      p.comboWindowTimer = Math.max(p.comboWindowTimer, DASH_CANCEL_FOLLOW_WINDOW);
      p.dashCancelTimer = DASH_CANCEL_WINDOW;
      p.dashCancelChain += 1;
      state.comboStyle.dashCancelCount += 1;
      if (!isSandboxRun(state)) {
        state.meta.stats.totalDashCancels += 1;
        if (state.meta.stats.totalDashCancels >= 10) {
          checkAndUnlockAchievements(state, true);
          checkAndUnlockToybox(state, true);
        }
      }
      addEnergy(state, p.activeCat, 4);
      addSynergy(state, 3);
      if (state.training.active) {
        state.training.lastActionTag = isLeapCancel ? '凌空取消' : '取消拍';
      }
      emitAudio(state, 'dash_cancel', isLeapCancel ? 1.08 : 0.96);
      const cancelCol = isLeapCancel ? '#FFF5B8' : p.activeCat === 'haru' ? '#8CF2FF' : '#FFE07A';
      state.particles.push({
        kind: 'dash_cancel_ring',
        x: p.x,
        y: p.y - 4,
        vx: 0,
        vy: 0,
        size: isLeapCancel ? 32 : 26,
        color: cancelCol,
        colorAlt: p.activeCat === 'haru' ? '#DCE8F7' : '#FFAD6E',
        angle: Math.atan2(dy, dx),
        life: 0.28,
        maxLife: 0.28,
      });
      if (isLeapCancel) {
        for (let i = 0; i < 2; i++) {
          const sAng = Math.atan2(dy, dx) + (i === 0 ? 1.2 : -1.2);
          state.particles.push({
            kind: 'combo_beat_star',
            x: p.x + Math.cos(sAng) * 8,
            y: p.y - 10 + Math.sin(sAng) * 6,
            vx: Math.cos(sAng) * 32,
            vy: Math.sin(sAng) * 20 - 10,
            size: 8,
            color: cancelCol,
            colorAlt: '#FFFFFF',
            angle: sAng,
            life: 0.28,
            maxLife: 0.28,
          });
        }
      }
      addFloatingText(
        state,
        getDashCancelLabel(p.activeCat, isLeapCancel),
        p.x,
        Math.max(54, p.y - 28),
        cancelCol,
        isLeapCancel ? 1.08 : 1.0,
        0.72,
      );
    } else {
      emitAudio(state, 'dodge', 0.9);
    }
    // 暖风拂叶彩蛋：起手闪避顺风额外轻回少量大招能量
    if (state.weather.enabled && state.weather.current === 'breeze') {
      addEnergy(state, p.activeCat, WEATHER_RESONANCE_MODS.breezeDodgeEnergyBonus);
      spawnFlutterBurst(state, 'petal', p.x, p.y - 6, 2, ['#98F0B4', '#FFD698'], '#2A4F38', 22, 46);
      notifyWeatherResonance(state, 'breeze_fluff', p.x, p.y);
    }
    spawnBurst(state, 'dust', p.x, p.y + 2, 5, '#E4D8C6', '#AFA494', 18, 52);
  }

  if (p.dodgeTimer > 0) {
    const prevDx = p.x;
    const prevDy = p.y;
    p.dodgeTimer -= dt;
    p.vx = p.dodgeDirX * cfg.dodgeSpeed;
    p.vy = p.dodgeDirY * cfg.dodgeSpeed;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    const dodgeDist = Math.hypot(p.x - prevDx, p.y - prevDy);
    if (dodgeDist > 0.2) {
      stepWeatherMovementResonance(state, p.activeCat, p.x, p.y, dodgeDist, Math.atan2(p.dodgeDirY, p.dodgeDirX), p);
    }
    // 「深夜跑酷闪避」：闪避擦身时迸发静电伤害
    if (mods.zoomiesDamage > 0) {
      for (const enemy of state.enemies) {
        if (enemy.hp <= 0 || p.dodgeHitIds.includes(enemy.id)) continue;
        if (Math.hypot(enemy.x - p.x, enemy.y - p.y) <= p.radius + enemy.radius + 12) {
          p.dodgeHitIds.push(enemy.id);
          addSynergy(state, 4);
          const ang = Math.atan2(enemy.y - p.y, enemy.x - p.x);
          damageEnemy(
            state,
            enemy,
            mods.zoomiesDamage,
            Math.cos(ang) * 115,
            Math.sin(ang) * 115,
            0.22,
            false,
            true,
            true,
            p.activeCat,
          );
          state.particles.push({
            kind: 'static_arc',
            x: enemy.x,
            y: enemy.y - 6,
            vx: 0,
            vy: 0,
            size: 18,
            color: '#9CEBFF',
            colorAlt: '#FFF4A3',
            angle: ang,
            life: 0.22,
            maxLife: 0.22,
          });
          // 「静电连环」羁绊：擦身电击额外连锁弹射 2 名敌人
          if (mods.hasStaticChain) {
            triggerStaticChain(state, enemy.x, enemy.y, enemy.id);
          }
        }
      }
    }
    // 按均匀节奏生成带专属着色剪影的像素残影（彻底告别随机断帧空隙）
    const prevAnimTime = p.animTime;
    p.anim = 'dodge';
    p.animTime += dt;
    if (prevAnimTime === 0 || Math.floor(prevAnimTime * 28) !== Math.floor(p.animTime * 28)) {
      state.particles.push({
        kind: 'afterimage',
        x: p.x,
        y: p.y,
        vx: 0,
        vy: 0,
        size: 1,
        color: p.activeCat === 'haru' ? '#B8C1CC' : '#E6B873',
        tintColor: p.activeCat === 'haru' ? '#AEEBFF' : '#FFE082',
        angle: 0,
        life: 0.18,
        maxLife: 0.18,
        catId: p.activeCat,
        anim: 'dodge',
        animTime: p.animTime,
        facing: p.facing,
      });
    }
    resolvePlayerCollisions(state, p);
    return;
  }

  // 蓄力重击释放动画与命中判定（独立于常规三段连招，配高密度流光残影拖尾）
  if (p.chargeAttackTimer > 0) {
    const prevAnimTime = p.animTime;
    const isMax = p.chargeAttackTier === 2;
    const isCounter = p.chargeAttackCounter;
    p.chargeAttackTimer -= dt;
    const progress = 1 - p.chargeAttackTimer / Math.max(0.05, p.chargeAttackDuration);
    if (!p.chargeAttackHitDone && progress >= 0.3) {
      p.chargeAttackHitDone = true;
      executeChargeAttackHit(state, p);
    }
    const damp = Math.pow(0.06, dt);
    p.vx *= damp;
    p.vy *= damp;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    resolvePlayerCollisions(state, p);
    p.anim = 'charge';
    p.animTime += dt;
    // 冲刺爆发阶段均匀喷吐高密度着色残影拖尾（反击重击呈现青金双色交替流光）
    const trailRate = isMax ? 38 : 26;
    if (progress < 0.78 && (prevAnimTime === 0 || Math.floor(prevAnimTime * trailRate) !== Math.floor(p.animTime * trailRate))) {
      const frameCol = progress < 0.5 ? 2 : 3;
      const useAlt = isCounter && Math.floor(p.animTime * trailRate) % 2 === 0;
      const tint = useAlt
        ? '#8CF2FF'
        : p.activeCat === 'haru'
          ? isMax
            ? '#B8F2FF'
            : '#DCE8F7'
          : isMax
            ? '#FFE97D'
            : '#FFC857';
      state.particles.push({
        kind: 'afterimage',
        x: p.x,
        y: p.y,
        vx: 0,
        vy: 0,
        size: 1,
        color: tint,
        tintColor: tint,
        angle: 0,
        life: isMax ? 0.24 : 0.19,
        maxLife: isMax ? 0.24 : 0.19,
        catId: p.activeCat,
        anim: 'charge',
        animTime: frameCol,
        facing: p.facing,
      });
      if (isMax) {
        state.particles.push({
          kind: 'spark',
          x: p.x - p.facing * 8,
          y: p.y - 12 + randRange(state, -6, 6),
          vx: -Math.cos(p.aimAngle) * randRange(state, 28, 72),
          vy: -Math.sin(p.aimAngle) * randRange(state, 22, 54) - 10,
          size: randRange(state, 2, 3),
          color: useAlt ? '#8CF2FF' : p.activeCat === 'haru' ? '#FFFFFF' : '#FFF5B8',
          angle: 0,
          life: 0.22,
          maxLife: 0.22,
        });
      }
    }
    if (p.chargeAttackTimer <= 0) {
      p.chargeAttackTimer = 0;
      p.chargeAttackTier = 0;
      p.chargeAttackCounter = false;
    }
    return;
  }

  // 独立蓄力重击聚气（L / C / 鼠标中键）
  if (input.chargeHeld) {
    const prevCharge = p.chargeTimer;
    if (!p.chargeActive) {
      p.chargeActive = true;
      p.chargeTimer = 0;
      p.chargeTierNotified = 0;
      p.attackTimer = 0;
      p.attackBuffered = false;
    }
    p.chargeTimer += dt;
    // 聚气期间周期性吸入银霜/金芒粒子，强化爆发蓄势张力
    const gatherRate = p.chargeTimer >= CHARGE_MAX_TIME ? 14 : p.chargeTimer >= CHARGE_TIER1_TIME ? 10 : 6;
    if (Math.floor(prevCharge * gatherRate) !== Math.floor(p.chargeTimer * gatherRate)) {
      const ang = randRange(state, 0, Math.PI * 2);
      const dist = randRange(state, 18, 28);
      const isFull = p.chargeTimer >= CHARGE_MAX_TIME;
      state.particles.push({
        kind: 'spark',
        x: p.x + Math.cos(ang) * dist,
        y: p.y - 10 + Math.sin(ang) * dist * 0.65,
        vx: -Math.cos(ang) * (isFull ? 78 : 54),
        vy: -Math.sin(ang) * (isFull ? 52 : 36),
        size: isFull ? 3 : 2,
        color: p.activeCat === 'haru' ? (isFull ? '#B8F2FF' : '#DCE8F7') : isFull ? '#FFF5B8' : '#FFD56B',
        angle: ang,
        life: 0.24,
        maxLife: 0.24,
      });
    }
    if (p.chargeTimer >= CHARGE_TIER1_TIME && p.chargeTierNotified === 0) {
      p.chargeTierNotified = 1;
      emitAudio(state, 'charge_ready', 0.9);
      state.particles.push({
        kind: 'charge_ring',
        x: p.x,
        y: p.y - 2,
        vx: 0,
        vy: 0,
        size: 24,
        color: p.activeCat === 'haru' ? '#DCE8F7' : '#FFE082',
        colorAlt: '#FFFFFF',
        angle: 0,
        life: 0.24,
        maxLife: 0.24,
      });
    } else if (p.chargeTimer >= CHARGE_MAX_TIME && p.chargeTierNotified === 1) {
      p.chargeTierNotified = 2;
      emitAudio(state, 'charge_full', 1);
      state.particles.push({
        kind: 'charge_ring',
        x: p.x,
        y: p.y - 2,
        vx: 0,
        vy: 0,
        size: 32,
        color: p.activeCat === 'haru' ? '#AEEBFF' : '#FFF5B8',
        colorAlt: p.activeCat === 'haru' ? '#232934' : '#E08B2E',
        angle: 0,
        life: 0.3,
        maxLife: 0.3,
      });
    }
    // 蓄力期间缓慢微调走位（叠加默契层数移速鼓舞与黄金猫薄荷狂欢）
    const syncSpdMult = isTandemSynergyActive(state)
      ? computeCompanionSyncMods(state.companion.syncStacks).playerSpeedMult
      : 1;
    const speedBoost =
      (p.catnipTimer > 0 ? 1.26 : 1.0) *
      mods.moveSpeedMult *
      syncSpdMult *
      (1 + computeCodexBonuses(state.bossCodex).startMoveSpeedBonus) *
      getArenaEventSpeedMult(state.arenaEvent) *
      getWeatherMods(state.weather).speedMult;
    const accel = 1 - Math.exp(-14 * dt);
    p.vx += (mx * cfg.moveSpeed * speedBoost * 0.48 - p.vx) * accel;
    p.vy += (my * cfg.moveSpeed * speedBoost * 0.48 - p.vy) * accel;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    resolvePlayerCollisions(state, p);
    // 蓄满超时自动释放防止按死卡住
    if (p.chargeTimer >= CHARGE_AUTO_RELEASE_TIME) {
      beginChargeAttackRelease(state, 2, false, p);
      return;
    }
    p.anim = 'charge';
    p.animTime += dt;
    return;
  } else if (p.chargeActive) {
    // 松开蓄力键：不足一阶平滑回退为普通第一段挥击
    const heldTime = p.chargeTimer;
    resetChargeState(p);
    if (heldTime >= CHARGE_MAX_TIME) {
      beginChargeAttackRelease(state, 2, false, p);
    } else if (heldTime >= CHARGE_TIER1_TIME) {
      beginChargeAttackRelease(state, 1, false, p);
    } else {
      beginComboAttack(state, p);
    }
    return;
  }

  // 攻击输入缓冲
  if (input.attackPressed || (input.attackHeld && p.attackTimer <= 0.03)) {
    if (p.attackTimer <= 0) {
      beginComboAttack(state, p);
    } else if (p.attackTimer < p.attackDuration * 0.6) {
      p.attackBuffered = true;
    }
  }

  // 正常移动速度计算（叠加猫薄荷狂暴词条、默契连携移速鼓舞与黄金猫薄荷狂欢）
  const syncSpdMult = isTandemSynergyActive(state)
    ? computeCompanionSyncMods(state.companion.syncStacks).playerSpeedMult
    : 1;
  const speedBoost =
    (p.catnipTimer > 0 ? 1.26 : 1.0) *
    mods.moveSpeedMult *
    syncSpdMult *
    (1 + computeCodexBonuses(state.bossCodex).startMoveSpeedBonus) *
    getArenaEventSpeedMult(state.arenaEvent) *
    getWeatherMods(state.weather).speedMult;
  const moveFactor = p.attackTimer > 0 ? 0.42 : 1.0;
  const targetVx = mx * cfg.moveSpeed * speedBoost * moveFactor;
  const targetVy = my * cfg.moveSpeed * speedBoost * moveFactor;
  const accel = 1 - Math.exp(-16 * dt);
  p.vx += (targetVx - p.vx) * accel;
  p.vy += (targetVy - p.vy) * accel;
  const prevPx = p.x;
  const prevPy = p.y;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  resolvePlayerCollisions(state, p);
  const movedDist = Math.hypot(p.x - prevPx, p.y - prevPy);
  if (movedDist > 0.2) {
    stepWeatherMovementResonance(state, p.activeCat, p.x, p.y, movedDist, Math.atan2(p.y - prevPy, p.x - prevPx), p);
  }

  // 更新攻击状态
  if (p.attackTimer > 0) {
    p.attackTimer -= dt;
    const progress = 1 - p.attackTimer / p.attackDuration;
    if (!p.attackHitDone && progress >= 0.34) {
      p.attackHitDone = true;
      executeAttackHit(state, p);
    }
    if (p.attackTimer <= 0) {
      p.attackTimer = 0;
      if (p.attackBuffered || input.attackHeld) {
        beginComboAttack(state, p);
      }
    }
  }

  // 选择当前动画状态（切换动作时归零 animTime，确保受击 0→1→2 三帧与踩奶循环从第 0 帧完整起播）
  const nextAnim =
    p.hurtTimer > 0
      ? 'hurt'
      : p.attackTimer > 0
        ? 'attack'
        : state.waveState === 'clear'
          ? 'victory'
          : moveLen > 0.08
            ? 'run'
            : 'idle';
  if (nextAnim !== p.anim) {
    p.anim = nextAnim;
    p.animTime = 0;
  }
  const prevAnimTime = p.animTime;
  p.animTime += dt;
  // 胜利踩奶撒娇期间周期性飘出粉红小爱心 / 呼噜小音符；轻雪纷飞时身前同步交替盖出踩奶肉垫印
  if (p.anim === 'victory') {
    const prevBeat = Math.floor(prevAnimTime * 1.7);
    const curBeat = Math.floor(p.animTime * 1.7);
    if (curBeat !== prevBeat) {
      const isHeart = curBeat % 2 === 0;
      state.particles.push({
        kind: isHeart ? 'heart' : 'note',
        x: p.x + (isHeart ? 8 : -8),
        y: p.y - 34,
        vx: isHeart ? 5 : -5,
        vy: -18,
        size: 7,
        color: isHeart ? '#FF7D9E' : '#FFD56B',
        colorAlt: isHeart ? '#FFD4DF' : '#FFF6C8',
        angle: 0,
        life: 0.9,
        maxLife: 0.9,
      });
    }
    if (state.weather.enabled && state.weather.current === 'snow_flurry') {
      p.kneadPrintTimer -= dt;
      if (p.kneadPrintTimer <= 0) {
        p.kneadPrintTimer = WEATHER_RESONANCE_MODS.snowKneadInterval;
        p.weatherStepSide = p.weatherStepSide === 1 ? -1 : 1;
        pushSnowPawPrint(state, p.activeCat, p.x, p.y, p.aimAngle, p.weatherStepSide, true);
        notifyWeatherResonance(state, 'snow_pawprints', p.x, p.y);
      }
    }
  } else {
    p.kneadPrintTimer = 0;
  }
}

/** 玩家与墙体、障碍物碰撞修正（闪避撞击可推倒书房小书堆/撞裂阳台花盆，跑动蹭碰会轻晃书堆） */
function resolvePlayerCollisions(state: GameState, actor: PlayerState = state.player): void {
  const p = actor;
  let brokeAny = false;
  for (const obs of state.obstacles) {
    const push = resolveCircleObstacle(p.x, p.y, p.radius, obs);
    if (!push) continue;

    if (
      (obs.kind === 'bookStack' ||
        obs.kind === 'planter' ||
        obs.kind === 'greenhousePot' ||
        obs.kind === 'cafeMug' ||
        obs.kind === 'onsenTub') &&
      (obs.pushCooldown ?? 0) <= 0
    ) {
      const pushDirX = -push.x;
      const pushDirY = -push.y;
      if (p.dodgeTimer > 0) {
        obs.pushCooldown = 0.28;
        damageObstacle(state, obs, obs.kind === 'bookStack' ? 28 : 18, pushDirX, pushDirY);
        if (obs.hp <= 0) {
          brokeAny = true;
          continue;
        }
      } else if (obs.kind === 'bookStack' && Math.hypot(p.vx, p.vy) > 40) {
        obs.wobbleTimer = 0.28;
        obs.toppleDirX = pushDirX >= 0 ? 1 : -1;
        obs.pushCooldown = 0.42;
        spawnFlutterBurst(state, 'paper_leaf', obs.x, obs.y - 12, 2, ['#FAF4E6', '#E3D4B7'], '#BDA988', 12, 34);
      } else if (obs.kind === 'greenhousePot' && Math.hypot(p.vx, p.vy) > 40) {
        obs.wobbleTimer = 0.24;
        obs.toppleDirX = pushDirX >= 0 ? 1 : -1;
        obs.pushCooldown = 0.42;
        spawnFlutterBurst(state, 'petal', obs.x, obs.y - 14, 2, ['#FFCBD8', '#FFF4DE', '#6FC07D'], '#255A44', 10, 30);
      } else if (obs.kind === 'cafeMug' && Math.hypot(p.vx, p.vy) > 40) {
        obs.wobbleTimer = 0.24;
        obs.toppleDirX = pushDirX >= 0 ? 1 : -1;
        obs.pushCooldown = 0.42;
        spawnFlutterBurst(state, 'steam_puff', obs.x, obs.y - 16, 2, ['#FFF8EC', '#EADBC8'], '#C9B29A', 10, 26);
      } else if (obs.kind === 'onsenTub' && Math.hypot(p.vx, p.vy) > 40) {
        obs.wobbleTimer = 0.24;
        obs.toppleDirX = pushDirX >= 0 ? 1 : -1;
        obs.pushCooldown = 0.42;
        spawnFlutterBurst(state, 'steam_puff', obs.x, obs.y - 16, 2, ['#FFFFFF', '#DCF2FA'], '#B8DEEC', 10, 24);
        spawnBurst(state, 'spark', obs.x, obs.y - 12, 2, '#9CE8FF', '#FFFFFF', 10, 28);
      }
    }

    p.x += push.x;
    p.y += push.y;
  }
  if (brokeAny) {
    state.obstacles = state.obstacles.filter((o) => !o.destructible || o.hp > 0);
  }
  clampToArena(p);
}

/** Boss 旋转吸尘激光束有效长度 */
export const BOSS_LASER_LENGTH = 138;

/** 雷霆吸尘器魔像 G-IX 旋风吸尘半径与落雷半径 */
export const GOLEM_SUCTION_RADIUS = 134;
export const GOLEM_STRIKE_RADIUS = 28;

/** 机械狗王 K-9 扑咬锁链最大射程与飞扑重砸半径 */
export const HOUND_CHAIN_LENGTH = 152;
export const HOUND_LEAP_RADIUS = 50;

/** 星辉夜鹰无人机 O-IV 穹顶流星阵落点半径与俯冲轨迹长度 */
export const NIGHTHAWK_METEOR_RADIUS = 30;
export const NIGHTHAWK_DIVE_LENGTH = 186;

/** 蒸汽浓缩咖啡泰坦 E-X 蒸汽柱长度、沸泉半径与旋压蒸汽光束长度 */
export const ESPRESSO_STEAM_LENGTH = 148;
export const ESPRESSO_GEYSER_RADIUS = 30;
export const ESPRESSO_BEAM_LENGTH = 144;

/** 晴雪温泉机械狸猫 T-VI 柚子爆弹半径、竹筒水炮长度与雾隐滑行速度 */
export const ONSEN_YUZU_RADIUS = 30;
export const ONSEN_CANNON_LENGTH = 154;
export const ONSEN_MIST_DASH_SPEED = 235;

/** 生成雷霆魔像的落雷阵目标坐标（首枚锁住随机存活猫咪落点，其余均匀散布） */
function buildGolemStrikeTargets(state: GameState, count: number): BossStrikeTarget[] {
  const fighters = getActiveFighters(state);
  const p = fighters[Math.floor(nextRand(state) * fighters.length)] ?? state.player;
  const targets: BossStrikeTarget[] = [
    {
      x: clamp(p.x, ARENA_BOUNDS.left + 28, ARENA_BOUNDS.right - 28),
      y: clamp(p.y, ARENA_BOUNDS.top + 26, ARENA_BOUNDS.bottom - 22),
      radius: GOLEM_STRIKE_RADIUS,
    },
  ];
  for (let i = 1; i < count; i++) {
    let chosen: BossStrikeTarget | null = null;
    for (let attempt = 0; attempt < 12; attempt++) {
      const tx = randRange(state, ARENA_BOUNDS.left + 32, ARENA_BOUNDS.right - 32);
      const ty = randRange(state, ARENA_BOUNDS.top + 28, ARENA_BOUNDS.bottom - 26);
      const tooClose = targets.some((t) => Math.hypot(t.x - tx, t.y - ty) < GOLEM_STRIKE_RADIUS * 1.9);
      if (!tooClose) {
        chosen = { x: tx, y: ty, radius: GOLEM_STRIKE_RADIUS };
        break;
      }
    }
    if (!chosen) {
      const ang = (i * Math.PI * 2) / count;
      chosen = {
        x: clamp(p.x + Math.cos(ang) * 76, ARENA_BOUNDS.left + 28, ARENA_BOUNDS.right - 28),
        y: clamp(p.y + Math.sin(ang) * 52, ARENA_BOUNDS.top + 26, ARENA_BOUNDS.bottom - 22),
        radius: GOLEM_STRIKE_RADIUS,
      };
    }
    targets.push(chosen);
  }
  return targets;
}

/** 推进雷霆吸尘器魔像 G-IX 的三段招牌攻击循环 */
function updateVacuumGolemBoss(
  state: GameState,
  e: Enemy,
  dt: number,
  dx: number,
  dy: number,
  nx: number,
  ny: number,
): void {
  const p2 = e.bossPhase === 2;
  const affixMods = computeBossAffixMods(state.activeAffixes);
  e.bossLaserHitCd = Math.max(0, e.bossLaserHitCd - dt);

  if (e.stunTimer > 0) {
    e.stunTimer -= dt;
    e.vx *= Math.pow(0.08, dt);
    e.vy *= Math.pow(0.08, dt);
    return;
  }

  if (e.behavior === 'windup') {
    e.behaviorTimer -= dt;
    e.vx *= Math.pow(0.04, dt);
    e.vy *= Math.pow(0.04, dt);
    if (e.bossPattern === 'suction' && e.behaviorTimer <= 0) {
      e.behavior = 'dash';
      e.behaviorTimer = p2 ? 1.9 : 1.65;
      emitAudio(state, 'boss_suction', 1.15);
      addShake(state, 3.2, 0.25);
    } else if (e.bossPattern === 'lightning_strikes' && e.behaviorTimer <= 0) {
      // 落雷齐劈：垂直青金像素雷柱轰击全部锁定圆环
      emitAudio(state, 'boss_thunder', 1.2);
      addShake(state, p2 ? 7.4 : 5.8, 0.3);
      let playerHit = false;
      for (const t of e.bossStrikeTargets) {
        state.particles.push({
          kind: 'lightning_bolt',
          x: t.x,
          y: t.y,
          vx: 0,
          vy: 0,
          size: t.radius,
          color: '#8CF2FF',
          colorAlt: p2 ? '#FFF5B8' : '#9B5CF6',
          angle: 0,
          life: 0.36,
          maxLife: 0.36,
        });
        state.particles.push({
          kind: 'static_arc',
          x: t.x,
          y: t.y,
          vx: 0,
          vy: 0,
          size: t.radius * 1.4,
          color: '#8CF2FF',
          colorAlt: '#FFF5B8',
          angle: 0,
          life: 0.32,
          maxLife: 0.32,
        });
        spawnBurst(state, 'spark', t.x, t.y - 4, 8, '#8CF2FF', '#FFF5B8', 28, 92);
        if (!playerHit) {
          for (const f of getActiveFighters(state)) {
            if (circlesOverlap(f.x, f.y, f.radius, t.x, t.y, t.radius)) {
              if (!tryTriggerPerfectDodge(state, t.x, t.y, f)) {
                damagePlayer(state, e.damage + (p2 ? 2 : 0), t.x, t.y, f);
                playerHit = f === state.player;
              }
            }
          }
        }
        for (const obs of state.obstacles) {
          if (obs.destructible && Math.hypot(obs.x - t.x, obs.y - t.y) <= t.radius + 12) {
            damageObstacle(state, obs, 36);
          }
        }
      }
      e.bossStrikeTargets = [];
      e.behavior = 'recover';
      e.behaviorTimer = (p2 ? 0.56 : 0.72) * affixMods.bossCooldownMult;
      e.bossPattern = 'none';
    } else if (e.bossPattern === 'arc_burst' && e.behaviorTimer <= 0) {
      e.behavior = 'dash';
      e.behaviorTimer = p2 ? 1.65 : 1.4;
      e.bossVolleyTimer = 0.02;
      e.bossVolleyStep = 0;
      e.telegraphAngle = Math.atan2(dy, dx);
      emitAudio(state, 'elite_zap', 1.1);
    }
    return;
  }

  if (e.behavior === 'dash') {
    e.behaviorTimer -= dt;
    e.vx *= Math.pow(0.05, dt);
    e.vy *= Math.pow(0.05, dt);

    if (e.bossPattern === 'suction') {
      // 持续负压吸尘：温和牵引全部存活猫咪与毛线球靠近中心（可跑动抗衡或闪避脱离）
      for (const f of getActiveFighters(state)) {
        const fdx = f.x - e.x;
        const fdy = f.y - e.y;
        const fdist = Math.hypot(fdx, fdy);
        if (fdist > 16 && fdist <= GOLEM_SUCTION_RADIUS) {
          const strength = (1 - fdist / GOLEM_SUCTION_RADIUS) * (p2 ? 142 : 112);
          const pullX = (-fdx / fdist) * strength;
          const pullY = (-fdy / fdist) * strength;
          if (f.dodgeTimer <= 0 && f.ultTimer <= 0) {
            f.x += pullX * dt;
            f.y += pullY * dt;
            resolvePlayerCollisions(state, f);
          } else if (fdist <= 78) {
            tryTriggerPerfectDodge(state, e.x, e.y, f);
          }
        }
      }
      // 牵引客厅小绿毛线球制造有趣互动
      const b = state.decorBall;
      const bdx = e.x - b.x;
      const bdy = e.y - b.y;
      const bd = Math.hypot(bdx, bdy);
      if (bd > 18 && bd <= GOLEM_SUCTION_RADIUS) {
        b.vx += (bdx / bd) * 95 * dt;
        b.vy += (bdy / bd) * 95 * dt;
      }

      if (e.behaviorTimer <= 0) {
        // 吸尘收尾静电爆震脉冲
        emitAudio(state, 'elite_zap', 1.15);
        addShake(state, 4.6, 0.2);
        state.particles.push({
          kind: 'static_arc',
          x: e.x,
          y: e.y - 2,
          vx: 0,
          vy: 0,
          size: 72,
          color: '#8CF2FF',
          colorAlt: '#9B5CF6',
          angle: 0,
          life: 0.36,
          maxLife: 0.36,
        });
        for (const f of getActiveFighters(state)) {
          if (circlesOverlap(f.x, f.y, f.radius, e.x, e.y, 56)) {
            if (!tryTriggerPerfectDodge(state, e.x, e.y, f)) {
              damagePlayer(state, Math.max(10, e.damage - 2), e.x, e.y, f);
            }
          }
        }
        e.behavior = 'recover';
        e.behaviorTimer = p2 ? 0.56 : 0.72;
        e.bossPattern = 'none';
      }
      return;
    }

    if (e.bossPattern === 'arc_burst') {
      e.bossVolleyTimer -= dt;
      if (e.bossVolleyTimer <= 0) {
        e.bossVolleyTimer = (p2 ? 0.32 : 0.42) * affixMods.bossCooldownMult;
        const count = (p2 ? 6 : 4) + affixMods.extraOrbs;
        const angleOffset = e.telegraphAngle + e.bossVolleyStep * (p2 ? 0.38 : 0.46);
        e.bossVolleyStep += 1;
        const orbDmg = computeEnemyWaveStats(e.kind, state.wave).orbDamage;
        spawnBossStaticRing(
          state,
          e.x,
          e.y,
          count,
          angleOffset,
          Math.round((p2 ? 104 : 92) * affixMods.orbSpeedMult),
          orbDmg,
        );
        emitAudio(state, 'elite_zap', 0.85);
      }
      if (e.behaviorTimer <= 0) {
        e.behavior = 'recover';
        e.behaviorTimer = (p2 ? 0.58 : 0.76) * affixMods.bossCooldownMult;
        e.bossPattern = 'none';
      }
      return;
    }

    if (e.behaviorTimer <= 0) {
      e.behavior = 'recover';
      e.behaviorTimer = 0.6;
      e.bossPattern = 'none';
    }
    return;
  }

  if (e.behavior === 'recover') {
    e.behaviorTimer -= dt;
    e.vx *= Math.pow(0.06, dt);
    e.vy *= Math.pow(0.06, dt);
    if (e.behaviorTimer <= 0) {
      e.behavior = 'chase';
      e.attackCooldown = (p2 ? 0.68 : 0.96) * affixMods.bossCooldownMult;
    }
    return;
  }

  // chase 追击与三段轮换起手（旋风吸尘 -> 雷霆落雷阵 -> 电弧螺旋弹）
  const blend = 1 - Math.exp(-5.5 * dt);
  e.vx += (nx * e.speed - e.vx) * blend;
  e.vy += (ny * e.speed - e.vy) * blend;

  if (e.attackCooldown <= 0) {
    const patternIndex = e.bossCycleStep % 3;
    e.bossCycleStep += 1;
    if (patternIndex === 0) {
      e.bossPattern = 'suction';
      e.behavior = 'windup';
      e.behaviorTimer = scaleBossWindup(p2 ? 0.48 : 0.62, affixMods);
      emitAudio(state, 'robovac_warn', 1.1);
    } else if (patternIndex === 1) {
      e.bossPattern = 'lightning_strikes';
      e.behavior = 'windup';
      e.behaviorTimer = scaleBossWindup(p2 ? 0.7 : 0.85, affixMods);
      e.bossStrikeTargets = buildGolemStrikeTargets(state, (p2 ? 5 : 3) + affixMods.extraStrikes);
      emitAudio(state, 'robovac_warn', 1.2);
    } else {
      e.bossPattern = 'arc_burst';
      e.behavior = 'windup';
      e.behaviorTimer = scaleBossWindup(p2 ? 0.5 : 0.64, affixMods);
      e.telegraphAngle = Math.atan2(dy, dx);
      emitAudio(state, 'mouse_charge', 1.05);
    }
  }
}

/** 推进机械狗王 K-9 的三段招牌攻击循环（扑咬锁链 → 声波咆哮 → 猎犬飞跃重扑） */
function updateMechaHoundBoss(
  state: GameState,
  e: Enemy,
  dt: number,
  dx: number,
  dy: number,
  nx: number,
  ny: number,
): void {
  const p = getNearestLivingFighter(state, e.x, e.y);
  const p2 = e.bossPhase === 2;
  const affixMods = computeBossAffixMods(state.activeAffixes);
  e.bossLaserHitCd = Math.max(0, e.bossLaserHitCd - dt);

  if (e.stunTimer > 0) {
    e.stunTimer -= dt;
    e.vx *= Math.pow(0.08, dt);
    e.vy *= Math.pow(0.08, dt);
    return;
  }

  if (e.behavior === 'windup') {
    e.behaviorTimer -= dt;
    e.vx *= Math.pow(0.04, dt);
    e.vy *= Math.pow(0.04, dt);

    if (e.bossPattern === 'chain_lunge') {
      // 蓄力前段微追踪，后段锁定精钢锁链直轨方便玩家横闪
      if (e.behaviorTimer > 0.28) {
        e.telegraphAngle = Math.atan2(dy, dx);
        e.dashDirX = Math.cos(e.telegraphAngle);
        e.dashDirY = Math.sin(e.telegraphAngle);
      }
      e.bossChainEndX = clamp(e.x + e.dashDirX * HOUND_CHAIN_LENGTH, ARENA_BOUNDS.left + 12, ARENA_BOUNDS.right - 12);
      e.bossChainEndY = clamp(e.y + e.dashDirY * HOUND_CHAIN_LENGTH, ARENA_BOUNDS.top + 12, ARENA_BOUNDS.bottom - 12);
      if (e.behaviorTimer <= 0) {
        e.behavior = 'dash';
        e.behaviorTimer = p2 ? 0.56 : 0.6;
        // 锚定飞扑起点并向目标甩出精钢锁链
        e.bossChainEndX = e.x;
        e.bossChainEndY = e.y;
        e.bossChainCount = Math.max(0, e.bossChainCount - 1);
        const speed = Math.round((p2 ? 276 : 238) * (affixMods.hasFrenzy ? 1.14 : 1));
        e.vx = e.dashDirX * speed;
        e.vy = e.dashDirY * speed;
        emitAudio(state, 'boss_chain', 1.15);
        addShake(state, 3.6, 0.16);
        spawnBurst(state, 'spark', e.x, e.y - 6, 8, '#E4EBF2', '#E6A43E', 28, 86);
      }
    } else if (e.bossPattern === 'bark_wave') {
      if (e.behaviorTimer > 0.22) {
        e.telegraphAngle = Math.atan2(dy, dx);
      }
      if (e.behaviorTimer <= 0) {
        e.behavior = 'dash';
        e.behaviorTimer = p2 ? 1.18 : 0.88;
        e.bossVolleyTimer = 0.01;
        e.bossVolleyStep = 0;
      }
    } else if (e.bossPattern === 'hound_leap') {
      if (e.behaviorTimer > 0.3) {
        e.bossSlamTargetX = clamp(p.x, ARENA_BOUNDS.left + 28, ARENA_BOUNDS.right - 28);
        e.bossSlamTargetY = clamp(p.y, ARENA_BOUNDS.top + 28, ARENA_BOUNDS.bottom - 24);
      }
      if (e.behaviorTimer <= 0) {
        e.x = e.bossSlamTargetX;
        e.y = e.bossSlamTargetY;
        clampToArena(e);
        emitAudio(state, 'boss_slam', 1.12);
        emitAudio(state, 'boss_bark', 0.85);
        addShake(state, p2 ? 7.4 : 6.0, 0.28);
        state.particles.push({
          kind: 'boss_ring',
          x: e.x,
          y: e.y + 2,
          vx: 0,
          vy: 0,
          size: e.bossSlamRadius * 1.48,
          color: '#FF7A2E',
          colorAlt: '#FFF0A6',
          angle: 0,
          life: 0.44,
          maxLife: 0.44,
        });
        spawnBurst(state, 'dust', e.x, e.y + 4, 14, '#E4D8C8', '#C85A56', 36, 108);
        for (const f of getActiveFighters(state)) {
          if (circlesOverlap(f.x, f.y, f.radius, e.x, e.y, e.bossSlamRadius)) {
            if (!tryTriggerPerfectDodge(state, e.x, e.y, f)) {
              damagePlayer(state, e.damage + (p2 ? 3 : 0), e.x, e.y, f);
            }
          }
        }
        for (const obs of state.obstacles) {
          if (obs.destructible && Math.hypot(obs.x - e.x, obs.y - e.y) <= e.bossSlamRadius + 10) {
            damageObstacle(state, obs, 40);
          }
        }
        const orbDmg = computeEnemyWaveStats(e.kind, state.wave).orbDamage;
        const aimTarget = getNearestLivingFighter(state, e.x, e.y);
        spawnBossPlasmaRing(
          state,
          e.x,
          e.y,
          (p2 ? 8 : 6) + affixMods.extraOrbs,
          Math.atan2(aimTarget.y - e.y, aimTarget.x - e.x),
          Math.round((p2 ? 102 : 88) * affixMods.orbSpeedMult),
          orbDmg,
        );
        e.behavior = 'recover';
        e.behaviorTimer = (p2 ? 0.54 : 0.72) * affixMods.bossCooldownMult;
        e.bossPattern = 'none';
      }
    }
    return;
  }

  if (e.behavior === 'dash') {
    e.behaviorTimer -= dt;

    if (e.bossPattern === 'chain_lunge') {
      // 精钢锁链线段判定（起点锚定在起跳点，闪避穿越锁链可触发完美闪避）
      for (const f of getActiveFighters(state)) {
        const distToChain = pointToSegmentDist(f.x, f.y - 4, e.bossChainEndX, e.bossChainEndY, e.x, e.y - 6);
        if (distToChain <= f.radius + 9 && f.dodgeTimer > 0) {
          tryTriggerPerfectDodge(state, (e.bossChainEndX + e.x) * 0.5, (e.bossChainEndY + e.y) * 0.5, f);
        } else if (e.bossLaserHitCd <= 0 && f.invulnTimer <= 0 && distToChain <= f.radius + 4) {
          damagePlayer(state, Math.max(10, e.damage - 3), e.bossChainEndX, e.bossChainEndY, f);
          e.bossLaserHitCd = 0.48;
        }
      }

      if (e.behaviorTimer <= 0) {
        if (e.bossChainCount > 0) {
          // 二阶段连扑转向：短暂蓄力甩出第二道锁链
          e.behavior = 'windup';
          e.behaviorTimer = 0.34;
          e.telegraphAngle = Math.atan2(dy, dx);
          e.dashDirX = Math.cos(e.telegraphAngle);
          e.dashDirY = Math.sin(e.telegraphAngle);
          e.bossChainEndX = clamp(e.x + e.dashDirX * HOUND_CHAIN_LENGTH, ARENA_BOUNDS.left + 12, ARENA_BOUNDS.right - 12);
          e.bossChainEndY = clamp(e.y + e.dashDirY * HOUND_CHAIN_LENGTH, ARENA_BOUNDS.top + 12, ARENA_BOUNDS.bottom - 12);
          emitAudio(state, 'boss_chain', 1.0);
        } else {
          e.behavior = 'recover';
          e.behaviorTimer = p2 ? 0.5 : 0.66;
          e.bossPattern = 'none';
        }
      }
      return;
    }

    if (e.bossPattern === 'bark_wave') {
      e.vx *= Math.pow(0.05, dt);
      e.vy *= Math.pow(0.05, dt);
      e.bossVolleyTimer -= dt;
      if (e.bossVolleyTimer <= 0) {
        e.bossVolleyTimer = (p2 ? 0.36 : 0.4) * affixMods.bossCooldownMult;
        const aimAng = Math.atan2(dy, dx);
        e.telegraphAngle = aimAng;
        const pellets = (p2 ? 7 : 5) + affixMods.extraOrbs;
        const arcSpan = p2 ? 1.18 : 0.96;
        const orbDmg = computeEnemyWaveStats(e.kind, state.wave).orbDamage;
        const pelletSpeed = Math.round((p2 ? 128 : 112) * affixMods.orbSpeedMult);
        for (let i = 0; i < pellets; i++) {
          const t = i / (pellets - 1) - 0.5;
          const ang = aimAng + t * arcSpan;
          state.enemyOrbs.push({
            id: state.nextEntityId++,
            kind: 'plasma_orb',
            x: e.x + Math.cos(ang) * 20,
            y: e.y - 8 + Math.sin(ang) * 14,
            vx: Math.cos(ang) * pelletSpeed,
            vy: Math.sin(ang) * pelletSpeed,
            radius: 5,
            damage: orbDmg,
            life: 2.3,
            maxLife: 2.3,
          });
        }
        state.particles.push({
          kind: 'sonic_cone',
          x: e.x + Math.cos(aimAng) * 18,
          y: e.y - 10 + Math.sin(aimAng) * 10,
          vx: Math.cos(aimAng) * 95,
          vy: Math.sin(aimAng) * 95,
          size: 38 + e.bossVolleyStep * 8,
          color: '#FF7A2E',
          colorAlt: '#D62832',
          angle: aimAng,
          life: 0.38,
          maxLife: 0.38,
        });
        emitAudio(state, 'boss_bark', 1.05);
        addShake(state, 3.8, 0.16);
        e.bossVolleyStep += 1;
      }
      if (e.behaviorTimer <= 0) {
        e.behavior = 'recover';
        e.behaviorTimer = p2 ? 0.54 : 0.7;
        e.bossPattern = 'none';
      }
      return;
    }

    if (e.behaviorTimer <= 0) {
      e.behavior = 'recover';
      e.behaviorTimer = 0.6;
      e.bossPattern = 'none';
    }
    return;
  }

  if (e.behavior === 'recover') {
    e.behaviorTimer -= dt;
    e.vx *= Math.pow(0.06, dt);
    e.vy *= Math.pow(0.06, dt);
    if (e.behaviorTimer <= 0) {
      e.behavior = 'chase';
      e.attackCooldown = (p2 ? 0.62 : 0.9) * affixMods.bossCooldownMult;
    }
    return;
  }

  // chase 追击与三段轮换起手（扑咬锁链 → 声波咆哮 → 猎犬飞跃重扑）
  const blend = 1 - Math.exp(-6.5 * dt);
  e.vx += (nx * e.speed - e.vx) * blend;
  e.vy += (ny * e.speed - e.vy) * blend;

  if (e.attackCooldown <= 0) {
    const patternIndex = e.bossCycleStep % 3;
    e.bossCycleStep += 1;
    if (patternIndex === 0) {
      e.bossPattern = 'chain_lunge';
      e.behavior = 'windup';
      e.behaviorTimer = scaleBossWindup(p2 ? 0.48 : 0.62, affixMods);
      e.bossChainCount = p2 ? 2 : 1;
      e.telegraphAngle = Math.atan2(dy, dx);
      e.dashDirX = Math.cos(e.telegraphAngle);
      e.dashDirY = Math.sin(e.telegraphAngle);
      e.bossChainEndX = clamp(e.x + e.dashDirX * HOUND_CHAIN_LENGTH, ARENA_BOUNDS.left + 12, ARENA_BOUNDS.right - 12);
      e.bossChainEndY = clamp(e.y + e.dashDirY * HOUND_CHAIN_LENGTH, ARENA_BOUNDS.top + 12, ARENA_BOUNDS.bottom - 12);
      emitAudio(state, 'boss_chain', 0.9);
    } else if (patternIndex === 1) {
      e.bossPattern = 'bark_wave';
      e.behavior = 'windup';
      e.behaviorTimer = scaleBossWindup(p2 ? 0.5 : 0.64, affixMods);
      e.telegraphAngle = Math.atan2(dy, dx);
      emitAudio(state, 'robovac_warn', 1.15);
    } else {
      e.bossPattern = 'hound_leap';
      e.behavior = 'windup';
      e.behaviorTimer = scaleBossWindup(p2 ? 0.64 : 0.78, affixMods);
      e.bossSlamRadius = p2 ? HOUND_LEAP_RADIUS + 8 : HOUND_LEAP_RADIUS;
      e.bossSlamTargetX = clamp(p.x, ARENA_BOUNDS.left + 28, ARENA_BOUNDS.right - 28);
      e.bossSlamTargetY = clamp(p.y, ARENA_BOUNDS.top + 28, ARENA_BOUNDS.bottom - 24);
      emitAudio(state, 'robovac_warn', 1.1);
    }
  }
}

/** 推进星辉夜鹰无人机 O-IV 的三段招牌攻击循环（星羽扇射 → 星陨俯冲 → 穹顶流星阵） */
function updateNighthawkBoss(
  state: GameState,
  e: Enemy,
  dt: number,
  dx: number,
  dy: number,
  nx: number,
  ny: number,
): void {
  const p = getNearestLivingFighter(state, e.x, e.y);
  const p2 = e.bossPhase === 2;
  const affixMods = computeBossAffixMods(state.activeAffixes);

  if (e.stunTimer > 0) {
    e.stunTimer -= dt;
    e.vx *= Math.pow(0.08, dt);
    e.vy *= Math.pow(0.08, dt);
    return;
  }

  if (e.behavior === 'windup') {
    e.behaviorTimer -= dt;
    e.vx *= Math.pow(0.05, dt);
    e.vy *= Math.pow(0.05, dt);

    if (e.bossPattern === 'feather_fan') {
      if (e.behaviorTimer > 0.22) {
        e.telegraphAngle = Math.atan2(dy, dx);
      }
      if (e.behaviorTimer <= 0) {
        e.behavior = 'dash';
        e.behaviorTimer = p2 ? 0.92 : 0.45;
        e.bossVolleyTimer = 0.01;
        e.bossVolleyStep = 0;
      }
    } else if (e.bossPattern === 'star_dive') {
      // 蓄力前段微追踪，后段锁定俯冲航线给足闪避空间
      if (e.behaviorTimer > 0.28) {
        e.telegraphAngle = Math.atan2(dy, dx);
        e.dashDirX = Math.cos(e.telegraphAngle);
        e.dashDirY = Math.sin(e.telegraphAngle);
      }
      if (e.behaviorTimer <= 0) {
        e.behavior = 'dash';
        e.behaviorTimer = p2 ? 0.56 : 0.6;
        e.bossChainCount = Math.max(0, e.bossChainCount - 1);
        const speed = Math.round((p2 ? 286 : 246) * (affixMods.hasFrenzy ? 1.14 : 1));
        e.vx = e.dashDirX * speed;
        e.vy = e.dashDirY * speed;
        emitAudio(state, 'boss_wing', 1.15);
        addShake(state, 3.8, 0.16);
        spawnBurst(state, 'spark', e.x, e.y - 10, 10, '#6CEEFF', '#FFE680', 30, 96);
      }
    } else if (e.bossPattern === 'meteor_sweep') {
      if (e.behaviorTimer <= 0) {
        emitAudio(state, 'boss_meteor', 1.18);
        addShake(state, p2 ? 7.2 : 5.8, 0.28);
        const orbDmg = computeEnemyWaveStats(e.kind, getEffectiveStatsWave(state)).orbDamage;
        for (const t of e.bossStrikeTargets) {
          state.particles.push({
            kind: 'lightning_bolt',
            x: t.x,
            y: t.y,
            vx: 0,
            vy: 0,
            size: t.radius * 1.15,
            color: p2 ? '#FF5CA8' : '#6CEEFF',
            colorAlt: '#FFF5B8',
            angle: 0,
            life: 0.36,
            maxLife: 0.36,
          });
          state.particles.push({
            kind: 'boss_ring',
            x: t.x,
            y: t.y,
            vx: 0,
            vy: 0,
            size: t.radius * 1.4,
            color: p2 ? '#FF5CA8' : '#6CEEFF',
            colorAlt: '#FFE680',
            angle: 0,
            life: 0.4,
            maxLife: 0.4,
          });
          spawnBurst(state, 'spark', t.x, t.y - 4, 8, '#FFE680', p2 ? '#FF5CA8' : '#6CEEFF', 32, 96);
          for (const f of getActiveFighters(state)) {
            if (circlesOverlap(f.x, f.y, f.radius, t.x, t.y, t.radius)) {
              if (!tryTriggerPerfectDodge(state, t.x, t.y, f)) {
                damagePlayer(state, e.damage + (p2 ? 2 : 0), t.x, t.y, f);
              }
            }
          }
          for (const obs of state.obstacles) {
            if (obs.destructible && Math.hypot(obs.x - t.x, obs.y - t.y) <= t.radius + 10) {
              damageObstacle(state, obs, 36);
            }
          }
        }
        spawnBossPlasmaRing(
          state,
          e.x,
          e.y,
          (p2 ? 8 : 6) + affixMods.extraOrbs,
          Math.atan2(p.y - e.y, p.x - e.x),
          Math.round((p2 ? 104 : 90) * affixMods.orbSpeedMult),
          orbDmg,
        );
        e.bossStrikeTargets = [];
        e.behavior = 'recover';
        e.behaviorTimer = (p2 ? 0.56 : 0.74) * affixMods.bossCooldownMult;
        e.bossPattern = 'none';
      }
    }
    return;
  }

  if (e.behavior === 'dash') {
    e.behaviorTimer -= dt;

    if (e.bossPattern === 'feather_fan') {
      e.vx *= Math.pow(0.05, dt);
      e.vy *= Math.pow(0.05, dt);
      e.bossVolleyTimer -= dt;
      if (e.bossVolleyTimer <= 0) {
        e.bossVolleyTimer = (p2 ? 0.42 : 0.5) * affixMods.bossCooldownMult;
        const aimAng = Math.atan2(dy, dx);
        e.telegraphAngle = aimAng;
        const pellets = (p2 ? 7 : 5) + affixMods.extraOrbs;
        const arcSpan = p2 ? 1.24 : 1.02;
        const orbDmg = computeEnemyWaveStats(e.kind, getEffectiveStatsWave(state)).orbDamage;
        const speed = Math.round((p2 ? 132 : 114) * affixMods.orbSpeedMult);
        for (let i = 0; i < pellets; i++) {
          const t = pellets > 1 ? i / (pellets - 1) - 0.5 : 0;
          const ang = aimAng + t * arcSpan;
          state.enemyOrbs.push({
            id: state.nextEntityId++,
            kind: 'static_orb',
            x: e.x + Math.cos(ang) * 20,
            y: e.y - 12 + Math.sin(ang) * 14,
            vx: Math.cos(ang) * speed,
            vy: Math.sin(ang) * speed,
            radius: 5,
            damage: orbDmg,
            life: 2.5,
            maxLife: 2.5,
          });
        }
        emitAudio(state, 'boss_wing', 1.05);
        spawnBurst(state, 'spark', e.x, e.y - 12, 8, '#6CEEFF', '#FFF5B8', 30, 88);
        e.bossVolleyStep += 1;
      }
      if (e.behaviorTimer <= 0) {
        e.behavior = 'recover';
        e.behaviorTimer = (p2 ? 0.52 : 0.68) * affixMods.bossCooldownMult;
        e.bossPattern = 'none';
      }
      return;
    }

    if (e.bossPattern === 'star_dive') {
      // 俯冲过程持续喷洒青金星尘尾迹
      if (Math.floor(e.animTime * 28) !== Math.floor((e.animTime - dt) * 28)) {
        state.particles.push({
          kind: 'spark',
          x: e.x,
          y: e.y - 10,
          vx: -e.dashDirX * 28,
          vy: -e.dashDirY * 28,
          size: 3,
          color: p2 ? '#FF5CA8' : '#6CEEFF',
          colorAlt: '#FFE680',
          angle: 0,
          life: 0.24,
          maxLife: 0.24,
        });
      }
      if (e.behaviorTimer <= 0) {
        if (e.bossChainCount > 0) {
          // 二阶段双连折返俯冲
          e.behavior = 'windup';
          e.behaviorTimer = scaleBossWindup(0.36, affixMods);
          e.telegraphAngle = Math.atan2(dy, dx);
          e.dashDirX = Math.cos(e.telegraphAngle);
          e.dashDirY = Math.sin(e.telegraphAngle);
          emitAudio(state, 'robovac_warn', 1.15);
        } else {
          e.behavior = 'recover';
          e.behaviorTimer = (p2 ? 0.52 : 0.68) * affixMods.bossCooldownMult;
          e.bossPattern = 'none';
        }
      }
      return;
    }

    if (e.behaviorTimer <= 0) {
      e.behavior = 'recover';
      e.behaviorTimer = 0.6 * affixMods.bossCooldownMult;
      e.bossPattern = 'none';
    }
    return;
  }

  if (e.behavior === 'recover') {
    e.behaviorTimer -= dt;
    e.vx *= Math.pow(0.06, dt);
    e.vy *= Math.pow(0.06, dt);
    if (e.behaviorTimer <= 0) {
      e.behavior = 'chase';
      e.attackCooldown = (p2 ? 0.64 : 0.92) * affixMods.bossCooldownMult;
    }
    return;
  }

  // chase 悬停巡弋与三段轮换起手（星羽扇射 → 星陨俯冲 → 穹顶流星阵）
  const blend = 1 - Math.exp(-6.5 * dt);
  e.vx += (nx * e.speed - e.vx) * blend;
  e.vy += (ny * e.speed - e.vy) * blend;

  if (e.attackCooldown <= 0) {
    const patternIndex = e.bossCycleStep % 3;
    e.bossCycleStep += 1;
    if (patternIndex === 0) {
      e.bossPattern = 'feather_fan';
      e.behavior = 'windup';
      e.behaviorTimer = scaleBossWindup(p2 ? 0.46 : 0.6, affixMods);
      e.telegraphAngle = Math.atan2(dy, dx);
      emitAudio(state, 'boss_wing', 0.95);
    } else if (patternIndex === 1) {
      e.bossPattern = 'star_dive';
      e.behavior = 'windup';
      e.behaviorTimer = scaleBossWindup(p2 ? 0.56 : 0.72, affixMods);
      e.bossChainCount = p2 ? 2 : 1;
      e.telegraphAngle = Math.atan2(dy, dx);
      e.dashDirX = Math.cos(e.telegraphAngle);
      e.dashDirY = Math.sin(e.telegraphAngle);
      emitAudio(state, 'robovac_warn', 1.2);
    } else {
      e.bossPattern = 'meteor_sweep';
      e.behavior = 'windup';
      e.behaviorTimer = scaleBossWindup(p2 ? 0.66 : 0.8, affixMods);
      const count = (p2 ? 5 : 4) + affixMods.extraStrikes;
      e.bossStrikeTargets = buildGolemStrikeTargets(state, count).map((t) => ({
        ...t,
        radius: NIGHTHAWK_METEOR_RADIUS,
      }));
      emitAudio(state, 'robovac_warn', 1.1);
    }
  }
}

/** 推进蒸汽浓缩咖啡泰坦 E-X 的三段招牌攻击循环（高压蒸汽柱 → 浓缩沸泉阵 → 意式双臂/三臂旋压） */
function updateEspressoTitanBoss(
  state: GameState,
  e: Enemy,
  dt: number,
  dx: number,
  dy: number,
  nx: number,
  ny: number,
): void {
  const p = getNearestLivingFighter(state, e.x, e.y);
  const p2 = e.bossPhase === 2;
  const affixMods = computeBossAffixMods(state.activeAffixes);
  e.bossLaserHitCd = Math.max(0, e.bossLaserHitCd - dt);

  if (e.stunTimer > 0) {
    e.stunTimer -= dt;
    e.vx *= Math.pow(0.08, dt);
    e.vy *= Math.pow(0.08, dt);
    return;
  }

  if (e.behavior === 'windup') {
    e.behaviorTimer -= dt;
    e.vx *= Math.pow(0.05, dt);
    e.vy *= Math.pow(0.05, dt);

    if (e.bossPattern === 'steam_surge') {
      if (e.behaviorTimer > 0.24) {
        e.telegraphAngle = Math.atan2(dy, dx);
      }
      if (e.behaviorTimer <= 0) {
        e.behavior = 'dash';
        e.behaviorTimer = p2 ? 0.88 : 0.42;
        e.bossVolleyTimer = 0.01;
        e.bossVolleyStep = 0;
        emitAudio(state, 'boss_steam', 1.15);
        addShake(state, 4.0, 0.2);
      }
    } else if (e.bossPattern === 'crema_geyser') {
      if (e.behaviorTimer <= 0) {
        emitAudio(state, 'boss_geyser', 1.2);
        addShake(state, p2 ? 7.0 : 5.4, 0.3);
        const orbDmg = computeEnemyWaveStats(e.kind, getEffectiveStatsWave(state)).orbDamage;
        for (const t of e.bossStrikeTargets) {
          state.particles.push({
            kind: 'boss_ring',
            x: t.x,
            y: t.y,
            vx: 0,
            vy: 0,
            size: t.radius * 1.45,
            color: p2 ? '#FF573B' : '#E8A85C',
            colorAlt: '#FFF5B8',
            angle: 0,
            life: 0.42,
            maxLife: 0.42,
          });
          spawnBurst(state, 'steam_puff', t.x, t.y - 6, 8, '#FFF8EC', '#E8C59B', 18, 66);
          spawnBurst(state, 'spark', t.x, t.y - 4, 6, '#F7D488', p2 ? '#FF573B' : '#C98245', 28, 86);
          for (const f of getActiveFighters(state)) {
            if (circlesOverlap(f.x, f.y, f.radius, t.x, t.y, t.radius)) {
              if (!tryTriggerPerfectDodge(state, t.x, t.y, f)) {
                damagePlayer(state, e.damage + (p2 ? 2 : 0), t.x, t.y, f);
              }
            }
          }
          for (const obs of state.obstacles) {
            if (obs.destructible && Math.hypot(obs.x - t.x, obs.y - t.y) <= t.radius + 10) {
              damageObstacle(state, obs, 36);
            }
          }
        }
        // 沸泉收尾额外迸出浓缩豆弹环，便于触发闪避反击
        spawnBossPlasmaRing(
          state,
          e.x,
          e.y,
          (p2 ? 7 : 5) + affixMods.extraOrbs,
          Math.atan2(p.y - e.y, p.x - e.x),
          Math.round((p2 ? 102 : 88) * affixMods.orbSpeedMult),
          orbDmg,
        );
        e.bossStrikeTargets = [];
        e.behavior = 'recover';
        e.behaviorTimer = (p2 ? 0.56 : 0.74) * affixMods.bossCooldownMult;
        e.bossPattern = 'none';
      }
    } else if (e.bossPattern === 'espresso_whirl') {
      if (e.behaviorTimer <= 0) {
        e.behavior = 'dash';
        e.behaviorTimer = p2 ? 2.2 : 1.9;
        e.bossLaserHitCd = 0;
        e.bossVolleyTimer = 0.7;
        emitAudio(state, 'boss_steam', 1.2);
        addShake(state, 3.8, 0.22);
      }
    }
    return;
  }

  if (e.behavior === 'dash') {
    e.behaviorTimer -= dt;
    e.vx *= Math.pow(0.04, dt);
    e.vy *= Math.pow(0.04, dt);

    if (e.bossPattern === 'steam_surge') {
      e.bossVolleyTimer -= dt;
      if (e.bossVolleyTimer <= 0) {
        e.bossVolleyTimer = (p2 ? 0.44 : 0.5) * affixMods.bossCooldownMult;
        const aimAng = Math.atan2(dy, dx);
        e.telegraphAngle = aimAng;
        const spread = p2 ? 0.56 : 0.44;
        const pellets = (p2 ? 5 : 3) + affixMods.extraOrbs;
        const orbDmg = computeEnemyWaveStats(e.kind, getEffectiveStatsWave(state)).orbDamage;
        const speed = Math.round((p2 ? 124 : 108) * affixMods.orbSpeedMult);
        for (let i = 0; i < pellets; i++) {
          const t = pellets > 1 ? i / (pellets - 1) - 0.5 : 0;
          const ang = aimAng + t * spread * 2;
          state.enemyOrbs.push({
            id: state.nextEntityId++,
            kind: 'plasma_orb',
            x: e.x + Math.cos(ang) * 20,
            y: e.y - 10 + Math.sin(ang) * 14,
            vx: Math.cos(ang) * speed,
            vy: Math.sin(ang) * speed,
            radius: 5,
            damage: orbDmg,
            life: 2.5,
            maxLife: 2.5,
          });
        }
        // 扇形蒸汽柱瞬时灼热冲击判定
        for (const f of getActiveFighters(state)) {
          const fx = f.x - e.x;
          const fy = f.y - (e.y - 10);
          const dist = Math.hypot(fx, fy);
          if (dist <= ESPRESSO_STEAM_LENGTH) {
            const angDiff = Math.abs(Math.atan2(Math.sin(Math.atan2(fy, fx) - aimAng), Math.cos(Math.atan2(fy, fx) - aimAng)));
            if (angDiff <= spread * 0.85) {
              if (!tryTriggerPerfectDodge(state, e.x, e.y, f)) {
                damagePlayer(state, Math.max(10, e.damage - 3), e.x, e.y, f);
              }
            }
          }
        }
        emitAudio(state, 'boss_steam', 1.0);
        spawnBurst(state, 'steam_puff', e.x + Math.cos(aimAng) * 26, e.y - 12 + Math.sin(aimAng) * 16, 10, '#FFF8EC', '#E8A85C', 42, 118);
        e.bossVolleyStep += 1;
      }
      if (e.behaviorTimer <= 0) {
        e.behavior = 'recover';
        e.behaviorTimer = (p2 ? 0.54 : 0.72) * affixMods.bossCooldownMult;
        e.bossPattern = 'none';
      }
      return;
    }

    if (e.bossPattern === 'espresso_whirl') {
      // 意式旋压：一阶段对称 2 束琥珀蒸汽光束，二阶段 3 束 120° 沸汽光束
      const rotSpeed = (p2 ? 1.85 : 1.48) * affixMods.bossLaserSpeedMult;
      e.bossLaserAngle += rotSpeed * dt;
      const beams = p2 ? 3 : 2;
      const stepAng = (Math.PI * 2) / beams;
      const ax = e.x;
      const ay = e.y - 8;
      for (let b = 0; b < beams; b++) {
        const ang = e.bossLaserAngle + b * stepAng;
        const bx = ax + Math.cos(ang) * ESPRESSO_BEAM_LENGTH;
        const by = ay + Math.sin(ang) * ESPRESSO_BEAM_LENGTH;
        for (const f of getActiveFighters(state)) {
          const distToBeam = pointToSegmentDist(f.x, f.y - 4, ax, ay, bx, by);
          if (distToBeam <= f.radius + 9 && f.dodgeTimer > 0) {
            tryTriggerPerfectDodge(state, (ax + bx) * 0.5, (ay + by) * 0.5, f);
          } else if (e.bossLaserHitCd <= 0 && f.invulnTimer <= 0 && distToBeam <= f.radius + 5.5) {
            damagePlayer(state, Math.max(10, e.damage - 3), e.x, e.y, f);
            e.bossLaserHitCd = 0.42;
          }
        }
      }
      // 旋转中途撒出一小轮蒸汽咖啡豆弹，增添闪避节奏
      e.bossVolleyTimer -= dt;
      if (e.bossVolleyTimer <= 0) {
        e.bossVolleyTimer = 0.9;
        const orbDmg = computeEnemyWaveStats(e.kind, getEffectiveStatsWave(state)).orbDamage;
        spawnBossPlasmaRing(
          state,
          e.x,
          e.y,
          beams + 1 + affixMods.extraOrbs,
          e.bossLaserAngle,
          Math.round(82 * affixMods.orbSpeedMult),
          orbDmg,
        );
      }
      if (e.behaviorTimer <= 0) {
        e.behavior = 'recover';
        e.behaviorTimer = (p2 ? 0.62 : 0.84) * affixMods.bossCooldownMult;
        e.bossPattern = 'none';
      }
      return;
    }

    if (e.behaviorTimer <= 0) {
      e.behavior = 'recover';
      e.behaviorTimer = 0.64 * affixMods.bossCooldownMult;
      e.bossPattern = 'none';
    }
    return;
  }

  if (e.behavior === 'recover') {
    e.behaviorTimer -= dt;
    e.vx *= Math.pow(0.06, dt);
    e.vy *= Math.pow(0.06, dt);
    if (e.behaviorTimer <= 0) {
      e.behavior = 'chase';
      e.attackCooldown = (p2 ? 0.66 : 0.94) * affixMods.bossCooldownMult;
    }
    return;
  }

  // chase 稳重压进与三段轮换起手（高压蒸汽柱 → 浓缩沸泉阵 → 意式旋压）
  const blend = 1 - Math.exp(-5.6 * dt);
  e.vx += (nx * e.speed - e.vx) * blend;
  e.vy += (ny * e.speed - e.vy) * blend;

  if (e.attackCooldown <= 0) {
    const patternIndex = e.bossCycleStep % 3;
    e.bossCycleStep += 1;
    if (patternIndex === 0) {
      e.bossPattern = 'steam_surge';
      e.behavior = 'windup';
      e.behaviorTimer = scaleBossWindup(p2 ? 0.5 : 0.64, affixMods);
      e.telegraphAngle = Math.atan2(dy, dx);
      emitAudio(state, 'robovac_warn', 1.08);
    } else if (patternIndex === 1) {
      e.bossPattern = 'crema_geyser';
      e.behavior = 'windup';
      e.behaviorTimer = scaleBossWindup(p2 ? 0.66 : 0.82, affixMods);
      const count = (p2 ? 5 : 3) + affixMods.extraStrikes;
      e.bossStrikeTargets = buildGolemStrikeTargets(state, count).map((t) => ({
        ...t,
        radius: ESPRESSO_GEYSER_RADIUS,
      }));
      emitAudio(state, 'robovac_warn', 1.15);
    } else {
      e.bossPattern = 'espresso_whirl';
      e.behavior = 'windup';
      e.behaviorTimer = scaleBossWindup(p2 ? 0.58 : 0.72, affixMods);
      e.bossLaserAngle = Math.atan2(dy, dx) - 0.55;
      emitAudio(state, 'robovac_warn', 1.18);
    }
  }
}

/**
 * 推进第六位高阶 Boss「晴雪温泉机械狸猫 T-VI」的三段招牌攻击循环：
 * 1. yuzu_bomb（柚子爆弹阵）：3/5 个金柚靶圈轰炸损箱伤人，迸发水雾弧弹环（蓄力重击可打断）；
 * 2. bamboo_cannon（竹筒水炮齐射）：154px 青碧高压水柱扇形预警与高速连射（蓄力重击可打断）；
 * 3. onsen_mist（温泉雾隐冲阵）：半透明岚雾瞬闪位移，二阶段显形瞬间轰出双向螺旋青雾弹。
 */
function updateOnsenTanukiBoss(
  state: GameState,
  e: Enemy,
  dt: number,
  dx: number,
  dy: number,
  nx: number,
  ny: number,
): void {
  const p = getNearestLivingFighter(state, e.x, e.y);
  const p2 = e.bossPhase === 2;
  const affixMods = computeBossAffixMods(state.activeAffixes);
  e.bossLaserHitCd = Math.max(0, e.bossLaserHitCd - dt);

  if (e.stunTimer > 0) {
    e.stunTimer -= dt;
    e.vx *= Math.pow(0.08, dt);
    e.vy *= Math.pow(0.08, dt);
    return;
  }

  if (e.behavior === 'windup') {
    e.behaviorTimer -= dt;
    e.vx *= Math.pow(0.05, dt);
    e.vy *= Math.pow(0.05, dt);

    if (e.bossPattern === 'yuzu_bomb') {
      if (e.behaviorTimer <= 0) {
        emitAudio(state, 'boss_yuzu', 1.2);
        addShake(state, p2 ? 6.8 : 5.2, 0.28);
        const orbDmg = computeEnemyWaveStats(e.kind, getEffectiveStatsWave(state)).orbDamage;
        for (const t of e.bossStrikeTargets) {
          state.particles.push({
            kind: 'boss_ring',
            x: t.x,
            y: t.y,
            vx: 0,
            vy: 0,
            size: t.radius * 1.48,
            color: p2 ? '#FF624F' : '#F5B636',
            colorAlt: '#E0FCFF',
            angle: 0,
            life: 0.42,
            maxLife: 0.42,
          });
          spawnBurst(state, 'steam_puff', t.x, t.y - 6, 7, '#FFFFFF', '#A8E8F5', 16, 62);
          spawnBurst(state, 'spark', t.x, t.y - 4, 7, '#FFF4A8', p2 ? '#FF624F' : '#F5B636', 26, 84);
          for (const f of getActiveFighters(state)) {
            if (circlesOverlap(f.x, f.y, f.radius, t.x, t.y, t.radius)) {
              if (!tryTriggerPerfectDodge(state, t.x, t.y, f)) {
                damagePlayer(state, e.damage + (p2 ? 2 : 0), t.x, t.y, f);
              }
            }
          }
          for (const obs of state.obstacles) {
            if (obs.destructible && Math.hypot(obs.x - t.x, obs.y - t.y) <= t.radius + 10) {
              damageObstacle(state, obs, 34);
            }
          }
        }
        // 爆弹收尾迸发一圈冰青水雾弹环
        spawnBossStaticRing(
          state,
          e.x,
          e.y,
          (p2 ? 8 : 6) + affixMods.extraOrbs,
          Math.atan2(p.y - e.y, p.x - e.x),
          Math.round((p2 ? 104 : 88) * affixMods.orbSpeedMult),
          orbDmg,
        );
        e.bossStrikeTargets = [];
        e.behavior = 'recover';
        e.behaviorTimer = (p2 ? 0.56 : 0.74) * affixMods.bossCooldownMult;
        e.bossPattern = 'none';
      }
    } else if (e.bossPattern === 'bamboo_cannon') {
      if (e.behaviorTimer > 0.24) {
        e.telegraphAngle = Math.atan2(dy, dx);
      }
      if (e.behaviorTimer <= 0) {
        e.behavior = 'dash';
        e.behaviorTimer = p2 ? 0.86 : 0.42;
        e.bossVolleyTimer = 0.01;
        e.bossVolleyStep = 0;
        emitAudio(state, 'boss_water', 1.15);
        addShake(state, 4.0, 0.2);
      }
    } else if (e.bossPattern === 'onsen_mist') {
      if (e.behaviorTimer > 0.2) {
        const ang = Math.atan2(dy, dx);
        e.telegraphAngle = ang;
        e.dashDirX = Math.cos(ang);
        e.dashDirY = Math.sin(ang);
      }
      if (e.behaviorTimer <= 0) {
        e.behavior = 'dash';
        e.behaviorTimer = p2 ? 0.52 : 0.44;
        e.bossVolleyTimer = 0.08;
        emitAudio(state, 'boss_mist', 1.15);
        spawnBurst(state, 'steam_puff', e.x, e.y - 8, 12, '#FFFFFF', '#98E8F5', 22, 86);
        addShake(state, 3.2, 0.16);
      }
    }
    return;
  }

  if (e.behavior === 'dash') {
    e.behaviorTimer -= dt;

    if (e.bossPattern === 'bamboo_cannon') {
      e.vx *= Math.pow(0.04, dt);
      e.vy *= Math.pow(0.04, dt);
      e.bossVolleyTimer -= dt;
      if (e.bossVolleyTimer <= 0) {
        e.bossVolleyTimer = (p2 ? 0.44 : 0.5) * affixMods.bossCooldownMult;
        const aimAng = Math.atan2(dy, dx);
        e.telegraphAngle = aimAng;
        const spread = p2 ? 0.56 : 0.42;
        const pellets = (p2 ? 5 : 3) + affixMods.extraOrbs;
        const orbDmg = computeEnemyWaveStats(e.kind, getEffectiveStatsWave(state)).orbDamage;
        const speed = Math.round((p2 ? 128 : 112) * affixMods.orbSpeedMult);
        for (let i = 0; i < pellets; i++) {
          const t = pellets > 1 ? i / (pellets - 1) - 0.5 : 0;
          const ang = aimAng + t * spread * 2;
          state.enemyOrbs.push({
            id: state.nextEntityId++,
            kind: 'static_orb',
            x: e.x + Math.cos(ang) * 20,
            y: e.y - 10 + Math.sin(ang) * 14,
            vx: Math.cos(ang) * speed,
            vy: Math.sin(ang) * speed,
            radius: 5,
            damage: orbDmg,
            life: 2.5,
            maxLife: 2.5,
          });
        }
        // 高压竹筒水柱扇形瞬时冲击判定
        for (const f of getActiveFighters(state)) {
          const fx = f.x - e.x;
          const fy = f.y - (e.y - 10);
          const dist = Math.hypot(fx, fy);
          if (dist <= ONSEN_CANNON_LENGTH) {
            const angDiff = Math.abs(
              Math.atan2(Math.sin(Math.atan2(fy, fx) - aimAng), Math.cos(Math.atan2(fy, fx) - aimAng)),
            );
            if (angDiff <= spread * 0.85) {
              if (!tryTriggerPerfectDodge(state, e.x, e.y, f)) {
                damagePlayer(state, Math.max(10, e.damage - 3), e.x, e.y, f);
              }
            }
          }
        }
        emitAudio(state, 'boss_water', 1.0);
        spawnBurst(
          state,
          'steam_puff',
          e.x + Math.cos(aimAng) * 26,
          e.y - 12 + Math.sin(aimAng) * 16,
          10,
          '#E0FCFF',
          '#62D4E6',
          42,
          120,
        );
        e.bossVolleyStep += 1;
      }
      if (e.behaviorTimer <= 0) {
        e.behavior = 'recover';
        e.behaviorTimer = (p2 ? 0.54 : 0.72) * affixMods.bossCooldownMult;
        e.bossPattern = 'none';
      }
      return;
    }

    if (e.bossPattern === 'onsen_mist') {
      // 温泉雾隐滑行冲阵：切线侧绕逼近并沿途洒落轻盈雪雾颗粒
      const dashSpd = ONSEN_MIST_DASH_SPEED * (p2 ? 1.15 : 0.94) * affixMods.bossSpeedMult;
      e.vx = e.dashDirX * dashSpd;
      e.vy = e.dashDirY * dashSpd;
      e.bossVolleyTimer -= dt;
      if (e.bossVolleyTimer <= 0) {
        e.bossVolleyTimer = 0.08;
        spawnBurst(state, 'steam_puff', e.x, e.y - 6, 3, '#FFFFFF', '#A8E8F5', 10, 32);
      }
      // 擦身接触亦可触发完美闪避子弹时间
      for (const f of getActiveFighters(state)) {
        if (circlesOverlap(f.x, f.y, f.radius, e.x, e.y, e.radius + 4)) {
          if (!tryTriggerPerfectDodge(state, e.x, e.y, f)) {
            damagePlayer(state, Math.max(10, e.damage - 2), e.x, e.y, f);
          }
        }
      }
      if (e.behaviorTimer <= 0) {
        // 显形瞬间迸发冰青/金柚双环螺旋水雾弹，给予明确反打节点
        const orbDmg = computeEnemyWaveStats(e.kind, getEffectiveStatsWave(state)).orbDamage;
        const baseAng = Math.atan2(p.y - e.y, p.x - e.x);
        spawnBossStaticRing(
          state,
          e.x,
          e.y,
          (p2 ? 10 : 6) + affixMods.extraOrbs,
          baseAng,
          Math.round((p2 ? 102 : 86) * affixMods.orbSpeedMult),
          orbDmg,
        );
        if (p2) {
          spawnBossPlasmaRing(
            state,
            e.x,
            e.y,
            6 + affixMods.extraOrbs,
            baseAng + Math.PI / 6,
            Math.round(78 * affixMods.orbSpeedMult),
            Math.max(8, orbDmg - 1),
          );
        }
        state.particles.push({
          kind: 'boss_ring',
          x: e.x,
          y: e.y,
          vx: 0,
          vy: 0,
          size: 74,
          color: '#62D4E6',
          colorAlt: p2 ? '#FF624F' : '#FFFFFF',
          angle: 0,
          life: 0.36,
          maxLife: 0.36,
        });
        emitAudio(state, 'boss_mist', 1.2);
        spawnBurst(state, 'steam_puff', e.x, e.y - 8, 12, '#FFFFFF', '#62D4E6', 24, 96);
        e.vx *= 0.25;
        e.vy *= 0.25;
        e.behavior = 'recover';
        e.behaviorTimer = (p2 ? 0.62 : 0.84) * affixMods.bossCooldownMult;
        e.bossPattern = 'none';
      }
      return;
    }

    if (e.behaviorTimer <= 0) {
      e.behavior = 'recover';
      e.behaviorTimer = 0.64 * affixMods.bossCooldownMult;
      e.bossPattern = 'none';
    }
    return;
  }

  if (e.behavior === 'recover') {
    e.behaviorTimer -= dt;
    e.vx *= Math.pow(0.06, dt);
    e.vy *= Math.pow(0.06, dt);
    if (e.behaviorTimer <= 0) {
      e.behavior = 'chase';
      e.attackCooldown = (p2 ? 0.64 : 0.92) * affixMods.bossCooldownMult;
    }
    return;
  }

  // chase 踏雪巡游与三段轮换起手（柚子爆弹阵 → 竹筒水炮齐射 → 温泉雾隐冲阵）
  const blend = 1 - Math.exp(-5.8 * dt);
  e.vx += (nx * e.speed - e.vx) * blend;
  e.vy += (ny * e.speed - e.vy) * blend;

  if (e.attackCooldown <= 0) {
    const patternIndex = e.bossCycleStep % 3;
    e.bossCycleStep += 1;
    if (patternIndex === 0) {
      e.bossPattern = 'yuzu_bomb';
      e.behavior = 'windup';
      e.behaviorTimer = scaleBossWindup(p2 ? 0.64 : 0.8, affixMods);
      const count = (p2 ? 5 : 3) + affixMods.extraStrikes;
      e.bossStrikeTargets = buildGolemStrikeTargets(state, count).map((t) => ({
        ...t,
        radius: ONSEN_YUZU_RADIUS,
      }));
      emitAudio(state, 'robovac_warn', 1.12);
    } else if (patternIndex === 1) {
      e.bossPattern = 'bamboo_cannon';
      e.behavior = 'windup';
      e.behaviorTimer = scaleBossWindup(p2 ? 0.48 : 0.62, affixMods);
      e.telegraphAngle = Math.atan2(dy, dx);
      emitAudio(state, 'robovac_warn', 1.1);
    } else {
      e.bossPattern = 'onsen_mist';
      e.behavior = 'windup';
      e.behaviorTimer = scaleBossWindup(p2 ? 0.44 : 0.56, affixMods);
      const ang = Math.atan2(dy, dx);
      e.telegraphAngle = ang;
      e.dashDirX = Math.cos(ang);
      e.dashDirY = Math.sin(ang);
      emitAudio(state, 'robovac_warn', 1.16);
    }
  }
}

/** 推进巨型暴走扫地机 Boss 的三段招牌攻击循环 */
function updateBossEnemy(
  state: GameState,
  e: Enemy,
  dt: number,
  dx: number,
  dy: number,
  nx: number,
  ny: number,
): void {
  if (e.kind === 'boss_vacuum_golem') {
    updateVacuumGolemBoss(state, e, dt, dx, dy, nx, ny);
    return;
  }
  if (e.kind === 'boss_mecha_hound') {
    updateMechaHoundBoss(state, e, dt, dx, dy, nx, ny);
    return;
  }
  if (e.kind === 'boss_nighthawk_drone') {
    updateNighthawkBoss(state, e, dt, dx, dy, nx, ny);
    return;
  }
  if (e.kind === 'boss_espresso_titan') {
    updateEspressoTitanBoss(state, e, dt, dx, dy, nx, ny);
    return;
  }
  if (e.kind === 'boss_onsen_tanuki') {
    updateOnsenTanukiBoss(state, e, dt, dx, dy, nx, ny);
    return;
  }
  const p = getNearestLivingFighter(state, e.x, e.y);
  const p2 = e.bossPhase === 2;
  const affixMods = computeBossAffixMods(state.activeAffixes);
  e.bossLaserHitCd = Math.max(0, e.bossLaserHitCd - dt);

  if (e.stunTimer > 0) {
    e.stunTimer -= dt;
    e.vx *= Math.pow(0.08, dt);
    e.vy *= Math.pow(0.08, dt);
    return;
  }

  if (e.behavior === 'windup') {
    e.behaviorTimer -= dt;
    e.vx *= Math.pow(0.04, dt);
    e.vy *= Math.pow(0.04, dt);
    if (e.bossPattern === 'charge') {
      // 蓄力前段微追踪，后段锁定便于玩家横闪规避
      if (e.behaviorTimer > 0.28) {
        e.telegraphAngle = Math.atan2(dy, dx);
        e.dashDirX = Math.cos(e.telegraphAngle);
        e.dashDirY = Math.sin(e.telegraphAngle);
      }
      if (e.behaviorTimer <= 0) {
        e.behavior = 'dash';
        e.behaviorTimer = p2 ? 0.68 : 0.72;
        const speed = Math.round((p2 ? 248 : 212) * (affixMods.hasFrenzy ? 1.15 : 1));
        e.vx = e.dashDirX * speed;
        e.vy = e.dashDirY * speed;
        emitAudio(state, 'mouse_charge', 1.15);
        spawnBurst(state, 'spark', e.x, e.y + 4, 8, '#FFE58F', '#FF4242', 26, 76);
      }
    } else if (e.bossPattern === 'slam') {
      // 前期跟踪玩家位置，最后 0.34s 锁定落点给足闪避空间
      if (e.behaviorTimer > 0.34) {
        e.bossSlamTargetX = clamp(p.x, ARENA_BOUNDS.left + 26, ARENA_BOUNDS.right - 26);
        e.bossSlamTargetY = clamp(p.y, ARENA_BOUNDS.top + 26, ARENA_BOUNDS.bottom - 24);
      }
      if (e.behaviorTimer <= 0) {
        e.x = e.bossSlamTargetX;
        e.y = e.bossSlamTargetY;
        clampToArena(e);
        emitAudio(state, 'boss_slam', 1.15);
        addShake(state, p2 ? 7.2 : 5.8, 0.28);
        state.particles.push({
          kind: 'boss_ring',
          x: e.x,
          y: e.y + 2,
          vx: 0,
          vy: 0,
          size: e.bossSlamRadius * 1.45,
          color: p2 ? '#FF4242' : '#FF8B2E',
          colorAlt: '#FFE58F',
          angle: 0,
          life: 0.44,
          maxLife: 0.44,
        });
        spawnBurst(state, 'dust', e.x, e.y + 4, 12, '#DFD7C8', '#FF8B2E', 32, 98);
        for (const f of getActiveFighters(state)) {
          if (circlesOverlap(f.x, f.y, f.radius, e.x, e.y, e.bossSlamRadius)) {
            if (!tryTriggerPerfectDodge(state, e.x, e.y, f)) {
              damagePlayer(state, e.damage + (p2 ? 3 : 0), e.x, e.y, f);
            }
          }
        }
        // 砸碎落点附近可破坏纸箱
        for (const obs of state.obstacles) {
          if (obs.destructible && Math.hypot(obs.x - e.x, obs.y - e.y) <= e.bossSlamRadius + 10) {
            damageObstacle(state, obs, 40);
          }
        }
        const slamOrbDmg = computeEnemyWaveStats(e.kind, state.wave).orbDamage;
        const slamTarget = getNearestLivingFighter(state, e.x, e.y);
        spawnBossPlasmaRing(
          state,
          e.x,
          e.y,
          (p2 ? 8 : 6) + affixMods.extraOrbs,
          Math.atan2(slamTarget.y - e.y, slamTarget.x - e.x),
          Math.round((p2 ? 96 : 82) * affixMods.orbSpeedMult),
          slamOrbDmg,
        );
        e.behavior = 'recover';
        e.behaviorTimer = (p2 ? 0.56 : 0.74) * affixMods.bossCooldownMult;
        e.bossPattern = 'none';
      }
    } else if (e.bossPattern === 'spin_laser') {
      if (e.behaviorTimer <= 0) {
        e.behavior = 'dash';
        e.behaviorTimer = p2 ? 2.15 : 1.85;
        e.bossLaserHitCd = 0;
        emitAudio(state, 'boss_laser', 1.1);
        addShake(state, 3.6, 0.2);
      }
    }
    return;
  }

  if (e.behavior === 'dash') {
    e.behaviorTimer -= dt;
    if (e.bossPattern === 'spin_laser') {
      e.vx *= Math.pow(0.03, dt);
      e.vy *= Math.pow(0.03, dt);
      const rotSpeed = (p2 ? 2.15 : 1.65) * affixMods.bossLaserSpeedMult;
      e.bossLaserAngle += rotSpeed * dt;
      // 激光扫射判定（一阶段单束，二阶段双束对称 180°）
      const beams = p2 ? 2 : 1;
      for (let b = 0; b < beams; b++) {
        const ang = e.bossLaserAngle + b * Math.PI;
        const ax = e.x;
        const ay = e.y - 8;
        const bx = ax + Math.cos(ang) * BOSS_LASER_LENGTH;
        const by = ay + Math.sin(ang) * BOSS_LASER_LENGTH;
        for (const f of getActiveFighters(state)) {
          const distToBeam = pointToSegmentDist(f.x, f.y - 4, ax, ay, bx, by);
          if (distToBeam <= f.radius + 9 && f.dodgeTimer > 0) {
            tryTriggerPerfectDodge(state, (ax + bx) * 0.5, (ay + by) * 0.5, f);
          } else if (e.bossLaserHitCd <= 0 && f.invulnTimer <= 0 && distToBeam <= f.radius + 5.5) {
            damagePlayer(state, Math.max(10, e.damage - 3), e.x, e.y, f);
            e.bossLaserHitCd = 0.42;
          }
        }
      }
      if (e.behaviorTimer <= 0) {
        e.behavior = 'recover';
        e.behaviorTimer = p2 ? 0.62 : 0.84;
        e.bossPattern = 'none';
      }
      return;
    }

    // charge 冲刺态收尾
    if (e.behaviorTimer <= 0) {
      e.behavior = 'recover';
      e.behaviorTimer = p2 ? 0.54 : 0.68;
      e.bossPattern = 'none';
    }
    return;
  }

  if (e.behavior === 'recover') {
    e.behaviorTimer -= dt;
    e.vx *= Math.pow(0.06, dt);
    e.vy *= Math.pow(0.06, dt);
    if (e.behaviorTimer <= 0) {
      e.behavior = 'chase';
      e.attackCooldown = (p2 ? 0.68 : 0.96) * affixMods.bossCooldownMult;
    }
    return;
  }

  // chase 追击与轮换起手
  const blend = 1 - Math.exp(-6 * dt);
  e.vx += (nx * e.speed - e.vx) * blend;
  e.vy += (ny * e.speed - e.vy) * blend;

  if (e.attackCooldown <= 0) {
    const patternIndex = e.bossCycleStep % 3;
    e.bossCycleStep += 1;
    if (patternIndex === 0) {
      e.bossPattern = 'charge';
      e.behavior = 'windup';
      e.behaviorTimer = scaleBossWindup(p2 ? 0.6 : 0.78, affixMods);
      e.telegraphAngle = Math.atan2(dy, dx);
      e.dashDirX = Math.cos(e.telegraphAngle);
      e.dashDirY = Math.sin(e.telegraphAngle);
      emitAudio(state, 'robovac_warn', 1.15);
    } else if (patternIndex === 1) {
      e.bossPattern = 'slam';
      e.behavior = 'windup';
      e.behaviorTimer = scaleBossWindup(p2 ? 0.78 : 0.95, affixMods);
      e.bossSlamRadius = p2 ? 60 : 52;
      e.bossSlamTargetX = clamp(p.x, ARENA_BOUNDS.left + 26, ARENA_BOUNDS.right - 26);
      e.bossSlamTargetY = clamp(p.y, ARENA_BOUNDS.top + 26, ARENA_BOUNDS.bottom - 24);
      emitAudio(state, 'robovac_warn', 1.1);
    } else {
      e.bossPattern = 'spin_laser';
      e.behavior = 'windup';
      e.behaviorTimer = scaleBossWindup(p2 ? 0.56 : 0.72, affixMods);
      e.bossLaserAngle = Math.atan2(dy, dx) - 0.5;
      emitAudio(state, 'robovac_warn', 1.2);
    }
  }
}

/** 更新敌人 AI、攻击预警、冲刺与碰撞 */
function updateEnemies(state: GameState, dt: number): void {
  const p = state.player;

  for (const e of state.enemies) {
    if (e.hp <= 0) continue;
    e.animTime += dt;
    e.flashTimer = Math.max(0, e.flashTimer - dt);
    e.attackCooldown = Math.max(0, e.attackCooldown - dt);
    e.frostTimer = Math.max(0, e.frostTimer - dt);
    if (e.frostTimer <= 0) e.frostRatio = 0;
    if ((e.armorBreakTimer ?? 0) > 0) {
      e.armorBreakTimer = Math.max(0, (e.armorBreakTimer ?? 0) - dt);
      if (e.armorBreakTimer <= 0) e.armorBreakRatio = 0;
    }
    e.meltCooldown = Math.max(0, e.meltCooldown - dt);
    e.tandemCooldown = Math.max(0, (e.tandemCooldown ?? 0) - dt);
    if ((e.tandemMarkTimer ?? 0) > 0) {
      e.tandemMarkTimer = Math.max(0, (e.tandemMarkTimer ?? 0) - dt);
      if (e.tandemMarkTimer <= 0) e.tandemMarkCat = undefined;
    }

    // 琥珀火尾持续灼烧跳伤（不叠无脑连击、不打断 Boss 蓄力，保证战斗手感纯净）
    if (e.burnTimer > 0) {
      e.burnTimer = Math.max(0, e.burnTimer - dt);
      e.burnTickTimer -= dt;
      if (e.burnTickTimer <= 0) {
        e.burnTickTimer = 0.5;
        const dotMods = computeUpgradeMods(state.upgrades);
        const dotDmg = Math.max(1, Math.round(e.burnDamage * dotMods.damageMult));
        e.hp -= dotDmg;
        recordCatDamage(state, dotDmg, e.lastHitBy ?? state.player.activeCat, false);
        e.flashTimer = Math.max(e.flashTimer, 0.06);
        addFloatingText(state, `${dotDmg}`, e.x + randRange(state, -4, 4), e.y - 20, '#FF924C', 0.85, 0.48);
        spawnBurst(state, 'spark', e.x, e.y - 8, 3, '#FF8A4C', '#FFE066', 14, 42);
        if (e.hp <= 0) {
          handleEnemyDefeated(state, e, false, false, dotMods);
          continue;
        } else if (e.isBoss && e.bossPhase === 1 && e.hp <= e.maxHp * 0.5) {
          enterBossPhase2(state, e);
        }
      }
    }

    const targetF = getNearestLivingFighter(state, e.x, e.y);
    const dx = targetF.x - e.x;
    const dy = targetF.y - e.y;
    const d = Math.hypot(dx, dy) || 1;
    const nx = dx / d;
    const ny = dy / d;

    if (e.isBoss) {
      updateBossEnemy(state, e, dt, dx, dy, nx, ny);
    } else if (e.stunTimer > 0) {
      e.stunTimer -= dt;
      e.vx *= Math.pow(0.06, dt);
      e.vy *= Math.pow(0.06, dt);
    } else if (e.behavior === 'windup') {
      e.behaviorTimer -= dt;
      e.vx *= Math.pow(0.04, dt);
      e.vy *= Math.pow(0.04, dt);
      if (e.kind !== 'robovac' && e.kind !== 'elite_yarn') {
        e.telegraphAngle = Math.atan2(dy, dx);
        e.dashDirX = Math.cos(e.telegraphAngle);
        e.dashDirY = Math.sin(e.telegraphAngle);
      }
      if (e.behaviorTimer <= 0) {
        if (e.kind === 'elite_yarn') {
          // 静电毛线球释放脉冲环 + 四向慢速可闪避电球
          emitAudio(state, 'elite_zap', 1);
          addShake(state, 3.2, 0.14);
          state.particles.push({
            kind: 'static_arc',
            x: e.x,
            y: e.y - 4,
            vx: 0,
            vy: 0,
            size: 52,
            color: '#6CE5FF',
            colorAlt: '#FFF275',
            angle: 0,
            life: 0.36,
            maxLife: 0.36,
          });
          for (const f of getActiveFighters(state)) {
            if (circlesOverlap(f.x, f.y, f.radius, e.x, e.y, 46)) {
              if (!tryTriggerPerfectDodge(state, e.x, e.y, f)) {
                damagePlayer(state, e.damage, e.x, e.y, f);
              }
            }
          }
          const baseAng = Math.atan2(dy, dx);
          for (let i = 0; i < 4; i++) {
            const ang = baseAng + (i * Math.PI) / 2;
            state.enemyOrbs.push({
              id: state.nextEntityId++,
              kind: 'static_orb',
              x: e.x + Math.cos(ang) * 12,
              y: e.y - 4 + Math.sin(ang) * 10,
              vx: Math.cos(ang) * 92,
              vy: Math.sin(ang) * 92,
              radius: 5,
              damage: Math.min(14, Math.max(8, e.damage - 2)),
              life: 2.1,
              maxLife: 2.1,
            });
          }
          e.behavior = 'recover';
          e.behaviorTimer = 0.78;
        } else {
          e.behavior = 'dash';
          e.behaviorTimer =
            e.kind === 'robovac'
              ? 0.72
              : e.kind === 'elite_mouse'
                ? 0.3
                : e.kind === 'yarn'
                  ? 0.42
                  : 0.28;
          const dashSpeed =
            e.kind === 'robovac'
              ? 196
              : e.kind === 'elite_mouse'
                ? 215
                : e.kind === 'yarn'
                  ? 124
                  : 148;
          if (e.kind === 'elite_mouse') {
            e.eliteDashCount = Math.max(0, e.eliteDashCount - 1);
          }
          e.vx = e.dashDirX * dashSpeed;
          e.vy = e.dashDirY * dashSpeed;
          spawnBurst(
            state,
            e.kind === 'elite_mouse' ? 'spark' : 'dust',
            e.x,
            e.y + 4,
            e.kind === 'elite_mouse' ? 6 : 4,
            e.kind === 'elite_mouse' ? '#FFE066' : '#DFD7C8',
            e.kind === 'elite_mouse' ? '#FF6B4A' : '#A69D8E',
            18,
            56,
          );
        }
      }
    } else if (e.behavior === 'dash') {
      e.behaviorTimer -= dt;
      if (e.behaviorTimer <= 0) {
        if (e.kind === 'elite_mouse' && e.eliteDashCount > 0) {
          // 强化发条鼠二连冲刺：极短转身蓄力再突袭一段
          e.behavior = 'windup';
          e.behaviorTimer = 0.24;
          e.telegraphAngle = Math.atan2(dy, dx);
          e.dashDirX = Math.cos(e.telegraphAngle);
          e.dashDirY = Math.sin(e.telegraphAngle);
          emitAudio(state, 'mouse_charge', 0.95);
        } else {
          e.behavior = 'recover';
          e.behaviorTimer = e.kind === 'robovac' ? 0.85 : e.kind === 'elite_mouse' ? 0.65 : 0.36;
        }
      }
    } else if (e.behavior === 'recover') {
      e.behaviorTimer -= dt;
      e.vx *= Math.pow(0.06, dt);
      e.vy *= Math.pow(0.06, dt);
      if (e.behaviorTimer <= 0) {
        e.behavior = 'chase';
        e.attackCooldown =
          e.kind === 'robovac'
            ? 1.5
            : e.kind === 'elite_yarn'
              ? 2.2
              : e.kind === 'elite_mouse'
                ? 1.65
                : 1.05;
      }
    } else {
      // chase 追击态
      const wobble =
        e.kind === 'yarn' || e.kind === 'elite_yarn' ? Math.sin(e.animTime * 9 + e.id) * 18 : 0;
      const targetVx = nx * e.speed - ny * wobble;
      const targetVy = ny * e.speed + nx * wobble;
      const blend = 1 - Math.exp(-8 * dt);
      e.vx += (targetVx - e.vx) * blend;
      e.vy += (targetVy - e.vy) * blend;

      if (e.attackCooldown <= 0) {
        if (e.kind === 'robovac' && d < 165) {
          e.behavior = 'windup';
          e.behaviorTimer = 0.65;
          e.telegraphAngle = Math.atan2(dy, dx);
          e.dashDirX = Math.cos(e.telegraphAngle);
          e.dashDirY = Math.sin(e.telegraphAngle);
          emitAudio(state, 'robovac_warn', 0.9);
        } else if (e.kind === 'elite_mouse' && d < 132) {
          e.behavior = 'windup';
          e.behaviorTimer = 0.46;
          e.eliteDashCount = 2;
          e.telegraphAngle = Math.atan2(dy, dx);
          e.dashDirX = Math.cos(e.telegraphAngle);
          e.dashDirY = Math.sin(e.telegraphAngle);
          emitAudio(state, 'mouse_charge', 0.9);
        } else if (e.kind === 'elite_yarn' && d < 112) {
          e.behavior = 'windup';
          e.behaviorTimer = 0.62;
          e.telegraphAngle = Math.atan2(dy, dx);
          emitAudio(state, 'robovac_warn', 0.65);
        } else if (e.kind === 'yarn' && d < 82) {
          e.behavior = 'windup';
          e.behaviorTimer = 0.34;
          e.telegraphAngle = Math.atan2(dy, dx);
          e.dashDirX = Math.cos(e.telegraphAngle);
          e.dashDirY = Math.sin(e.telegraphAngle);
        } else if (e.kind === 'mouse' && d < 68) {
          e.behavior = 'windup';
          e.behaviorTimer = 0.22;
          e.telegraphAngle = Math.atan2(dy, dx);
          e.dashDirX = Math.cos(e.telegraphAngle);
          e.dashDirY = Math.sin(e.telegraphAngle);
        }
      }
    }

    if (e.vx < -4) e.facing = -1;
    else if (e.vx > 4) e.facing = 1;

    const speedMult = e.frostTimer > 0 ? Math.max(0.4, 1 - e.frostRatio) : 1;
    e.x += e.vx * dt * speedMult;
    e.y += e.vy * dt * speedMult;

    // 撞到障碍物处理（扫地机器人/精英鼠/Boss 冲刺会撞裂纸箱并反弹）
    for (const obs of state.obstacles) {
      const push = resolveCircleObstacle(e.x, e.y, e.radius, obs);
      if (push) {
        e.x += push.x;
        e.y += push.y;
        const isChargingBoss =
          e.isBoss &&
          (e.bossPattern === 'charge' || e.bossPattern === 'chain_lunge' || e.bossPattern === 'star_dive') &&
          e.behavior === 'dash';
        if ((e.kind === 'robovac' || e.kind === 'elite_mouse' || isChargingBoss) && e.behavior === 'dash') {
          if (obs.destructible) damageObstacle(state, obs, isChargingBoss ? 40 : e.kind === 'robovac' ? 24 : 18);
          e.behavior = 'recover';
          e.behaviorTimer = isChargingBoss ? 0.56 : e.kind === 'robovac' ? 0.72 : 0.56;
          e.eliteDashCount = 0;
          if (isChargingBoss) {
            e.bossPattern = 'none';
            e.bossChainCount = 0;
            const bounceOrbDmg = computeEnemyWaveStats(e.kind, getEffectiveStatsWave(state)).orbDamage;
            spawnBossPlasmaRing(state, e.x, e.y, e.bossPhase === 2 ? 6 : 4, e.telegraphAngle + Math.PI, 82, bounceOrbDmg);
          }
          e.vx *= -0.25;
          e.vy *= -0.25;
          addShake(state, isChargingBoss ? 4.8 : 3.0, isChargingBoss ? 0.2 : 0.12);
          spawnBurst(
            state,
            'spark',
            e.x,
            e.y,
            isChargingBoss ? 10 : 6,
            isChargingBoss ? '#FFE58F' : e.kind === 'elite_mouse' ? '#FFE066' : '#6CE5FF',
            isChargingBoss ? '#FF4242' : '#FFFFFF',
            30,
            88,
          );
        }
      }
    }

    const hitWall = clampToArena(e);
    const isWallChargingBoss =
      e.isBoss &&
      (e.bossPattern === 'charge' || e.bossPattern === 'chain_lunge' || e.bossPattern === 'star_dive') &&
      e.behavior === 'dash';
    if (hitWall && (e.kind === 'robovac' || e.kind === 'elite_mouse' || isWallChargingBoss) && e.behavior === 'dash') {
      e.behavior = 'recover';
      e.behaviorTimer = isWallChargingBoss ? 0.56 : e.kind === 'robovac' ? 0.75 : 0.58;
      e.eliteDashCount = 0;
      if (isWallChargingBoss) {
        e.bossPattern = 'none';
        e.bossChainCount = 0;
        const wallOrbDmg = computeEnemyWaveStats(e.kind, getEffectiveStatsWave(state)).orbDamage;
        spawnBossPlasmaRing(state, e.x, e.y, e.bossPhase === 2 ? 6 : 4, e.telegraphAngle + Math.PI, 82, wallOrbDmg);
      }
      e.vx *= -0.25;
      e.vy *= -0.25;
      addShake(state, isWallChargingBoss ? 4.6 : 2.8, isWallChargingBoss ? 0.18 : 0.12);
      spawnBurst(
        state,
        'spark',
        e.x,
        e.y,
        isWallChargingBoss ? 10 : 7,
        isWallChargingBoss ? '#FFE58F' : e.kind === 'elite_mouse' ? '#FFE066' : '#6CE5FF',
        isWallChargingBoss ? '#FF4242' : '#FFFFFF',
        28,
        92,
      );
    }

    // 冲刺敌方擦身而过 & 接触伤害（支持双人合作 P1/P2 独立闪避与受击判定）
    for (const f of getActiveFighters(state)) {
      if (
        f.dodgeTimer > 0 &&
        e.behavior === 'dash' &&
        circlesOverlap(f.x, f.y, f.radius + 9, e.x, e.y, e.radius + 2)
      ) {
        tryTriggerPerfectDodge(state, e.x, e.y, f);
      }

      if (circlesOverlap(f.x, f.y, f.radius - 1, e.x, e.y, e.radius - 1)) {
        if (f.dodgeTimer > 0) {
          tryTriggerPerfectDodge(state, e.x, e.y, f);
        } else {
          damagePlayer(state, e.damage, e.x, e.y, f);
          separateCircles(f, e, 0.35);
          clampToArena(f);
          clampToArena(e);
        }
      }
    }

    // 与在场 AI 伙伴接触伤害（减伤且无敌帧宽松，不会直接导致游戏失败）
    if (
      state.companion.active &&
      !p.roster[state.companion.catId].fainted &&
      state.companion.dodgeTimer <= 0 &&
      circlesOverlap(state.companion.x, state.companion.y, state.companion.radius - 1, e.x, e.y, e.radius - 1)
    ) {
      damageCompanion(state, e.damage, e.x, e.y);
      separateCircles(state.companion, e, 0.35);
      clampToArena(state.companion);
      clampToArena(e);
    }
  }

  // 敌人之间相互软分离，防止叠成一团
  for (let i = 0; i < state.enemies.length; i++) {
    for (let j = i + 1; j < state.enemies.length; j++) {
      separateCircles(state.enemies[i], state.enemies[j], 0.5);
    }
  }

  // 清理阵亡敌人与破碎障碍物
  state.enemies = state.enemies.filter((e) => e.hp > 0);
  state.obstacles = state.obstacles.filter((o) => !o.destructible || o.hp > 0);
}

/** 更新玩家投射物与碰撞 */
function updateProjectiles(state: GameState, dt: number): void {
  const survivors = [];
  for (const proj of state.projectiles) {
    proj.life -= dt;
    proj.x += proj.vx * dt;
    proj.y += proj.vy * dt;

    // 边界检查（狮吼波、双猫共鸣波与彗星毛球炮可略微飞出边界更气派）
    const isWideWave = proj.kind === 'roarwave' || proj.kind === 'duo_wave' || proj.kind === 'comet';
    const pad = isWideWave ? 32 : 4;
    if (
      proj.life <= 0 ||
      proj.x < ARENA_BOUNDS.left - pad ||
      proj.x > ARENA_BOUNDS.right + pad ||
      proj.y < ARENA_BOUNDS.top - pad ||
      proj.y > ARENA_BOUNDS.bottom + pad
    ) {
      continue;
    }

    let consumed = false;

    // 击中障碍物（狮吼波与双猫共鸣波无视并震碎纸箱）
    for (const obs of state.obstacles) {
      if (proj.hitObstacleIds.includes(obs.id)) continue;
      if (resolveCircleObstacle(proj.x, proj.y, proj.radius * 0.75, obs)) {
        proj.hitObstacleIds.push(obs.id);
        if (obs.destructible) {
          damageObstacle(state, obs, proj.damage);
        }
        if (!isWideWave) {
          spawnBurst(state, 'spark', proj.x, proj.y, 4, '#FAF5EC', '#E6B873', 20, 62);
          consumed = true;
          break;
        }
      }
    }
    if (consumed) continue;

    // 击中训练木桩
    if (state.training.active) {
      for (const dummy of state.trainingDummies) {
        if (proj.hitEnemyIds.includes(dummy.id)) continue;
        if (circlesOverlap(proj.x, proj.y, proj.radius, dummy.x, dummy.y, dummy.radius)) {
          proj.hitEnemyIds.push(dummy.id);
          const tag =
            proj.kind === 'comet'
              ? '彗星'
              : proj.kind === 'starball'
                ? '星弹'
                : proj.kind === 'duo_wave'
                  ? '共鸣'
                  : proj.kind === 'roarwave'
                    ? '狮吼'
                    : undefined;
          const drill = proj.kind === 'starball' ? 'combo3' : proj.kind === 'comet' ? 'charge2' : undefined;
          damageTrainingDummy(
            state,
            dummy,
            proj.damage,
            proj.vx,
            proj.vy,
            proj.kind !== 'spark',
            tag,
            drill,
            proj.ownerCat,
            Boolean(proj.fromCompanion),
          );
          proj.pierceLeft -= 1;
          if (proj.pierceLeft <= 0) {
            consumed = true;
            break;
          }
        }
      }
      if (consumed) continue;
    }

    // 击中敌人
    for (const enemy of state.enemies) {
      if (enemy.hp <= 0 || proj.hitEnemyIds.includes(enemy.id)) continue;
      if (circlesOverlap(proj.x, proj.y, proj.radius, enemy.x, enemy.y, enemy.radius)) {
        proj.hitEnemyIds.push(enemy.id);
        const dirLen = Math.hypot(proj.vx, proj.vy) || 1;
        const kx = (proj.vx / dirLen) * proj.knockback;
        const ky = (proj.vy / dirLen) * proj.knockback;
        damageEnemy(
          state,
          enemy,
          proj.damage,
          kx,
          ky,
          proj.kind === 'duo_wave' ? 0.38 : proj.kind === 'comet' ? 0.42 : proj.kind === 'roarwave' ? 0.34 : 0.14,
          proj.kind !== 'spark',
          true,
          true,
          proj.ownerCat,
          Boolean(proj.sharedDuo),
          Boolean(proj.fromCompanion),
        );
        proj.pierceLeft -= 1;
        if (proj.pierceLeft <= 0) {
          consumed = true;
          break;
        }
      }
    }

    if (!consumed) survivors.push(proj);
  }
  state.projectiles = survivors;
  state.enemies = state.enemies.filter((e) => e.hp > 0);
  state.obstacles = state.obstacles.filter((o) => !o.destructible || o.hp > 0);
}

/** 更新敌方静电电球投射物（闪避无敌帧可安全穿过） */
function updateEnemyOrbs(state: GameState, dt: number): void {
  const p = state.player;
  const orbMoveDt = dt * computeEndlessTrialMods(state.endlessTrial).orbSpeedMult;
  const survivors = [];
  for (const orb of state.enemyOrbs) {
    orb.life -= dt;
    orb.x += orb.vx * orbMoveDt;
    orb.y += orb.vy * orbMoveDt;

    if (
      orb.life <= 0 ||
      orb.x < ARENA_BOUNDS.left ||
      orb.x > ARENA_BOUNDS.right ||
      orb.y < ARENA_BOUNDS.top ||
      orb.y > ARENA_BOUNDS.bottom
    ) {
      spawnBurst(state, 'spark', orb.x, orb.y, 3, '#6CE5FF', '#FFFFFF', 16, 48);
      continue;
    }

    let blocked = false;
    for (const obs of state.obstacles) {
      if (resolveCircleObstacle(orb.x, orb.y, orb.radius * 0.7, obs)) {
        spawnBurst(state, 'spark', orb.x, orb.y, 4, '#6CE5FF', '#C4A8FF', 18, 52);
        blocked = true;
        break;
      }
    }
    if (blocked) continue;

    // 闪避前段擦过电球可触发完美闪避子弹时间并无伤穿球而过（兼容双人 P1/P2）
    let orbConsumed = false;
    let orbDodged = false;
    for (const f of getActiveFighters(state)) {
      if (f.dodgeTimer > 0 && circlesOverlap(orb.x, orb.y, orb.radius + 7, f.x, f.y - 2, f.radius + 2)) {
        tryTriggerPerfectDodge(state, orb.x, orb.y, f);
        orbDodged = true;
        continue;
      }
      if (f.invulnTimer <= 0 && circlesOverlap(orb.x, orb.y, orb.radius, f.x, f.y - 2, f.radius - 1)) {
        damagePlayer(state, orb.damage, orb.x, orb.y, f);
        const isPlasma = orb.kind === 'plasma_orb';
        spawnBurst(
          state,
          'spark',
          orb.x,
          orb.y,
          6,
          isPlasma ? '#FF5A4E' : '#6CE5FF',
          isPlasma ? '#FFE58F' : '#FFF275',
          22,
          74,
        );
        orbConsumed = true;
        break;
      }
    }
    if (orbConsumed) continue;
    if (orbDodged) {
      survivors.push(orb);
      continue;
    }

    // 在场 AI 伙伴未处于闪避/无敌帧时也会承受电球伤害
    const c = state.companion;
    if (
      c.active &&
      !p.roster[c.catId].fainted &&
      c.invulnTimer <= 0 &&
      c.dodgeTimer <= 0 &&
      circlesOverlap(orb.x, orb.y, orb.radius, c.x, c.y - 2, c.radius - 1)
    ) {
      damageCompanion(state, orb.damage, orb.x, orb.y);
      const isPlasma = orb.kind === 'plasma_orb';
      spawnBurst(
        state,
        'spark',
        orb.x,
        orb.y,
        5,
        isPlasma ? '#FF5A4E' : '#6CE5FF',
        isPlasma ? '#FFE58F' : '#FFF275',
        18,
        60,
      );
      continue;
    }

    survivors.push(orb);
  }
  state.enemyOrbs = survivors;
}

/** 更新掉落道具吸附与拾取（双人模式下任意存活猫咪均可拾取并惠及队友） */
function updatePickups(state: GameState, dt: number): void {
  const mods = computeUpgradeMods(state.upgrades);
  const alive = [];

  for (const item of state.pickups) {
    item.life -= dt;
    item.bobPhase += dt * 4.5;
    if (item.life <= 0) continue;

    const p = getNearestLivingFighter(state, item.x, item.y);
    const vital = p.roster[p.activeCat];
    const dx = p.x - item.x;
    const dy = p.y - item.y;
    const d = Math.hypot(dx, dy);

    // 靠近自动轻微磁吸
    if (d < 46 && d > 1) {
      const pull = (1 - d / 46) * 140;
      item.x += (dx / d) * pull * dt;
      item.y += (dy / d) * pull * dt;
    }

    if (d <= p.radius + 10) {
      if (item.kind === 'fish') {
        const heal = Math.round(16 * mods.healMult);
        vital.hp = Math.min(vital.maxHp, vital.hp + heal);
        if (state.companion.active || state.coop.active) {
          const partnerVital = p.roster[getPartnerCat(p.activeCat)];
          if (!partnerVital.fainted) {
            partnerVital.hp = Math.min(partnerVital.maxHp, partnerVital.hp + Math.round(heal * 0.35));
          }
        }
        addEnergy(state, p.activeCat, 10 + mods.pickupBonusEnergy);
        if (mods.pickupBonusSynergy > 0) addSynergy(state, mods.pickupBonusSynergy);
        if (!state.training.active) state.score += 60 + mods.pickupBonusScore;
        emitAudio(state, 'pickup_fish', 0.9);
        addFloatingText(state, `+${heal} HP`, item.x, item.y - 12, '#A8F088', 0.95, 0.7);
      } else if (item.kind === 'catnip') {
        p.catnipTimer = Math.max(p.catnipTimer, CATNIP_DURATION + mods.catnipBonusSec);
        addEnergy(state, p.activeCat, 28);
        if (!state.training.active) state.score += 100;
        emitAudio(state, 'pickup_catnip', 1);
        addFloatingText(state, '猫薄荷狂暴!', item.x, item.y - 14, '#7FF58F', 1.05, 0.95);
        spawnBurst(state, 'spark', p.x, p.y - 8, 10, '#A8F088', '#FFFFFF', 28, 86);
      } else {
        // 金枪鱼罐头：大回血并同时抚慰离场伙伴（叠加罐头幸运星额外收益）
        const mainHeal = Math.round(38 * mods.healMult);
        const benchHeal = Math.round(20 * mods.healMult);
        const canMetaGain = CAN_REWARDS.pickupCan + mods.extraMetaCanBonus;
        vital.hp = Math.min(vital.maxHp, vital.hp + mainHeal);
        const partner = p.roster[getPartnerCat(p.activeCat)];
        if (!partner.fainted) {
          partner.hp = Math.min(partner.maxHp, partner.hp + benchHeal);
        }
        addEnergy(state, p.activeCat, 24 + mods.pickupBonusEnergy);
        addSynergy(state, 14 + mods.pickupBonusSynergy);
        if (!state.training.active) {
          state.score += 150 + mods.pickupBonusScore;
          if (!isSandboxRun(state)) {
            state.meta.stats.totalCansPicked += 1;
            awardMetaCans(state, canMetaGain);
          }
        }
        emitAudio(state, 'pickup_can', 1);
        addFloatingText(
          state,
          isSandboxRun(state) ? `大罐头 +${mainHeal}!` : `大罐头 +${mainHeal}! +${canMetaGain}罐`,
          item.x,
          item.y - 14,
          '#FFD56B',
          1.05,
          0.95,
        );
        state.particles.push({
          kind: 'heart',
          x: p.x + 8,
          y: p.y - 30,
          vx: 6,
          vy: -20,
          size: 7,
          color: '#FF7D9E',
          colorAlt: '#FFD4DF',
          angle: 0,
          life: 0.88,
          maxLife: 0.88,
        });
        state.particles.push({
          kind: 'note',
          x: p.x - 9,
          y: p.y - 28,
          vx: -6,
          vy: -18,
          size: 7,
          color: '#FFD56B',
          colorAlt: '#FFF6C8',
          angle: 0,
          life: 0.88,
          maxLife: 0.88,
        });
        checkAndUnlockAchievements(state, true);
      }
      // 「罐头幸运星」羁绊：拾取任意非 bonus 补给触发幸运星雨
      if (mods.hasCanJackpot && !item.isBonus) {
        const partner = p.roster[getPartnerCat(p.activeCat)];
        if (!partner.fainted) {
          partner.hp = Math.min(partner.maxHp, partner.hp + 12);
        }
        state.score += 100;
        addSynergy(state, 8);
        emitAudio(state, 'synergy_lucky', 0.95);
        addFloatingText(state, '幸运星雨!', p.x, p.y - 30, '#FFE866', 1.05, 0.85);
        for (let i = 0; i < 3; i++) {
          const ang = -Math.PI * 0.8 + i * 0.8;
          state.particles.push({
            kind: 'lucky_star',
            x: p.x + Math.cos(ang) * 10,
            y: p.y - 16,
            vx: Math.cos(ang) * 28,
            vy: -32 - i * 4,
            size: 6,
            color: '#FFE866',
            colorAlt: '#FFFFFF',
            angle: 0,
            life: 0.62,
            maxLife: 0.62,
          });
        }
        if (nextRand(state) < 0.35) {
          const ox = item.x + (nextRand(state) < 0.5 ? -26 : 26);
          const oy = item.y + (nextRand(state) < 0.5 ? -16 : 16);
          spawnPickup(state, 'fish', ox, oy, true);
        }
      }
      continue;
    }

    alive.push(item);
  }
  state.pickups = alive;
}

/** 更新粒子、跳字与障碍物闪白/摇晃冷却 */
function updateEffects(state: GameState, dt: number): void {
  for (const obs of state.obstacles) {
    obs.flashTimer = Math.max(0, obs.flashTimer - dt);
    if (obs.wobbleTimer && obs.wobbleTimer > 0) {
      obs.wobbleTimer = Math.max(0, obs.wobbleTimer - dt);
    }
    if (obs.pushCooldown && obs.pushCooldown > 0) {
      obs.pushCooldown = Math.max(0, obs.pushCooldown - dt);
    }
  }

  state.particles = state.particles.filter((pt) => {
    pt.life -= dt;
    if (pt.kind === 'paw_print') {
      // 雪地小肉垫印静置地面缓慢淡出，不受阻力或速度影响
      return pt.life > 0;
    }
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    if (pt.kind === 'wood_chip' || pt.kind === 'fur_silver' || pt.kind === 'fur_gold') {
      pt.vy += 120 * dt;
    } else if (pt.kind === 'sweat') {
      pt.vy += 110 * dt;
    } else if (pt.kind === 'paper_leaf' || pt.kind === 'petal') {
      // 书页与花瓣飘落：轻柔重力 + 空气阻力 + 水平正弦飘摆
      pt.vy += 58 * dt;
      pt.vx *= Math.pow(0.28, dt);
      pt.x += Math.sin(pt.life * 11 + pt.angle) * (pt.kind === 'paper_leaf' ? 28 : 22) * dt;
    } else if (pt.kind === 'steam_puff') {
      // 咖啡热气团：轻盈上升、微微扩张与左右舒缓摇摆
      pt.vy -= 14 * dt;
      pt.vx *= Math.pow(0.35, dt);
      pt.x += Math.sin(pt.life * 8 + pt.angle) * 14 * dt;
    } else if (pt.kind === 'heart' || pt.kind === 'note') {
      // 爱心与呼噜音符柔和上飘带轻轻左右摇摆
      pt.x += Math.sin(pt.life * 7.5 + pt.maxLife) * 8 * dt;
    } else {
      pt.vx *= Math.pow(0.25, dt);
      pt.vy *= Math.pow(0.25, dt);
    }
    return pt.life > 0;
  });

  state.floatingTexts = state.floatingTexts.filter((ft) => {
    ft.life -= dt;
    ft.y += ft.vy * dt;
    ft.vy *= Math.pow(0.35, dt);
    return ft.life > 0;
  });
}

/** 更新客厅可互动小绿毛线球（猫咪与敌人经过时轻踢滚动、撞墙与障碍反弹） */
function updateDecorBall(state: GameState, dt: number): void {
  const b = state.decorBall;
  const p = state.player;

  // 玩家轻踢毛线球
  const pdx = b.x - p.x;
  const pdy = b.y - p.y;
  const pd = Math.hypot(pdx, pdy);
  const minP = b.radius + p.radius;
  if (pd < minP && pd > 0.01) {
    const nx = pdx / pd;
    const ny = pdy / pd;
    const kick = p.attackTimer > 0 ? 185 : Math.max(95, Math.hypot(p.vx, p.vy) * 1.45);
    b.vx = nx * kick + p.vx * 0.35;
    b.vy = ny * kick + p.vy * 0.35;
    b.x = p.x + nx * minP;
    b.y = p.y + ny * minP;
  }

  // 双人 P2 或 AI 伙伴猫经过时也会开心轻踢毛线球
  const secondCat =
    state.coop.active && state.p2 && !p.roster[state.p2.activeCat].fainted
      ? state.p2
      : state.companion.active && !p.roster[state.companion.catId].fainted
        ? state.companion
        : null;
  if (secondCat) {
    const cdx = b.x - secondCat.x;
    const cdy = b.y - secondCat.y;
    const cd = Math.hypot(cdx, cdy);
    const minC = b.radius + secondCat.radius;
    if (cd < minC && cd > 0.01) {
      const nx = cdx / cd;
      const ny = cdy / cd;
      const kick = Math.max(70, Math.hypot(secondCat.vx, secondCat.vy) * 1.25);
      b.vx = nx * kick + secondCat.vx * 0.3;
      b.vy = ny * kick + secondCat.vy * 0.3;
      b.x = secondCat.x + nx * minC;
      b.y = secondCat.y + ny * minC;
    }
  }

  // 投射物拨动毛线球
  for (const proj of state.projectiles) {
    const dx = b.x - proj.x;
    const dy = b.y - proj.y;
    const d = Math.hypot(dx, dy);
    if (d < b.radius + proj.radius && d > 0.01) {
      b.vx += proj.vx * 0.25;
      b.vy += proj.vy * 0.25;
    }
  }

  // 敌人经过轻蹭毛线球
  for (const e of state.enemies) {
    const dx = b.x - e.x;
    const dy = b.y - e.y;
    const d = Math.hypot(dx, dy);
    if (d < b.radius + e.radius && d > 0.01) {
      const nx = dx / d;
      const ny = dy / d;
      b.vx += nx * 42;
      b.vy += ny * 42;
      b.x = e.x + nx * (b.radius + e.radius);
      b.y = e.y + ny * (b.radius + e.radius);
    }
  }

  // 积分与地毯摩擦减速
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  const damp = Math.pow(0.22, dt);
  b.vx *= damp;
  b.vy *= damp;
  const speed = Math.hypot(b.vx, b.vy);
  if (speed < 2) {
    b.vx = 0;
    b.vy = 0;
  } else {
    b.spin += (speed * (b.vx >= 0 ? 1 : -1) * dt) / b.radius;
  }

  // 障碍物反弹
  for (const obs of state.obstacles) {
    const push = resolveCircleObstacle(b.x, b.y, b.radius, obs);
    if (push) {
      b.x += push.x;
      b.y += push.y;
      if (Math.abs(push.x) >= Math.abs(push.y)) b.vx *= -0.7;
      else b.vy *= -0.7;
    }
  }

  // 竞技场边界反弹
  const minX = ARENA_BOUNDS.left + b.radius;
  const maxX = ARENA_BOUNDS.right - b.radius;
  const minY = ARENA_BOUNDS.top + b.radius;
  const maxY = ARENA_BOUNDS.bottom - b.radius;
  if (b.x < minX) {
    b.x = minX;
    b.vx = Math.abs(b.vx) * 0.72;
  } else if (b.x > maxX) {
    b.x = maxX;
    b.vx = -Math.abs(b.vx) * 0.72;
  }
  if (b.y < minY) {
    b.y = minY;
    b.vy = Math.abs(b.vy) * 0.72;
  } else if (b.y > maxY) {
    b.y = maxY;
    b.vy = -Math.abs(b.vy) * 0.72;
  }
}

/** 正式开始下一波并自动补充护盾、纸箱与检测场景主题切换 */
function beginNextWave(state: GameState, activatedSynergy?: SynergyDef): void {
  state.wave += 1;
  if (state.micro.active && state.micro.kind === 'daily_bounty' && state.micro.bountyContract) {
    const waveIdx = Math.min(state.micro.bountyContract.waves.length - 1, state.wave - 1);
    const mods = computeUpgradeMods(state.upgrades);
    state.player.shieldCharges = mods.maxShields;
    if (state.p2) state.p2.shieldCharges = mods.maxShields;
    state.pendingSpawns = [...state.micro.bountyContract.waves[waveIdx]];
    state.waveState = 'intro';
    state.waveTimer = 0.45;
    state.bannerText = `${state.micro.bountyContract.title} · 2/2 精英来袭!`;
    state.bannerTimer = 1.2;
    emitAudio(state, 'wave_start', 1);
    return;
  }
  if (state.customRoom.active) {
    const cr = state.customRoom;
    if (state.wave % 2 === 1 || cr.totalBossStages > 0) {
      replenishBoxes(state);
    }
    const mods = computeUpgradeMods(state.upgrades);
    state.player.shieldCharges = mods.maxShields;
    if (state.p2) {
      state.p2.shieldCharges = mods.maxShields;
    }
    const nextAffixMods = computeBossAffixMods(state.activeAffixes);
    if (cr.totalBossStages > 0) {
      cr.bossStageIndex = Math.min(cr.totalBossStages - 1, cr.bossStageIndex + 1);
      const nextBoss = cr.config.bosses[cr.bossStageIndex];
      const baseQueue = buildCustomBossQueue(state.wave, nextBoss);
      state.pendingSpawns = applyDoubleEliteToQueue(
        baseQueue,
        state.wave,
        'boss_rush',
        nextAffixMods.hasDoubleElite,
      );
      state.bannerText = activatedSynergy
        ? `羁绊激活! ${activatedSynergy.name} · 自定义 ${cr.bossStageIndex + 1}/${cr.totalBossStages}`
        : `自定义 ${cr.bossStageIndex + 1}/${cr.totalBossStages} · ${BOSS_CODEX_DEFS[nextBoss].codeName} (W${state.wave})`;
    } else {
      const baseQueue = buildWaveQueue(state.wave).filter((k) => !isBossKind(k));
      const safeQueue: EnemyKind[] = baseQueue.length > 0 ? baseQueue : ['mouse', 'yarn'];
      state.pendingSpawns = applyDoubleEliteToQueue(
        safeQueue,
        state.wave,
        'endless',
        nextAffixMods.hasDoubleElite,
      );
      state.bannerText = activatedSynergy
        ? `羁绊激活! ${activatedSynergy.name} · W${state.wave}`
        : `自定义沙盒 · W${state.wave}`;
    }
    state.waveState = 'intro';
    resetArenaEventForWave(state.arenaEvent, 1, state.mode);
    state.waveTimer = 0.85;
    state.bannerTimer = activatedSynergy ? 2.1 : 1.35;
    emitAudio(state, 'wave_start', 1);
    return;
  }
  if (state.wave % 2 === 1 || state.mode === 'boss_rush') {
    replenishBoxes(state);
  }
  // 每波自动补满「静电蓬毛护盾」
  const mods = computeUpgradeMods(state.upgrades);
  state.player.shieldCharges = mods.maxShields;
  if (state.p2) {
    state.p2.shieldCharges = mods.maxShields;
  }

  // Boss 连战按场次固定切场景：W1 客厅 MK-V → W2 阳台 G-IX → W3 书房 K-9 → W4 温室 O-IV → W5 咖啡 E-X → W6 温泉 T-VI
  // 每日挑战从当日预设场景出发，每 5 波按顺序轮换至下一场景
  const baseStartTheme = state.mode === 'daily' ? state.dailyConfig.startTheme : state.selectedStartTheme;
  const nextTheme: ArenaThemeId =
    state.mode === 'boss_rush'
      ? state.wave === 2
        ? 'balcony'
        : state.wave === 3
          ? 'study'
          : state.wave === 4
            ? 'greenhouse'
            : state.wave === 5
              ? 'cafe'
              : state.wave >= 6
                ? 'onsen'
                : 'living'
      : getThemeForWave(state.wave, baseStartTheme);
  const themeChanged = nextTheme !== state.arenaTheme;
  if (themeChanged) {
    state.arenaTheme = nextTheme;
    state.themeTransitionTimer = THEME_TRANSITION_DURATION;
    syncThemeObstacles(state, nextTheme);
    emitAudio(state, 'scene_shift', 1);
  }
  recordVisitedTheme(state.meta, nextTheme);

  // 无尽守护「六主题全巡礼」动态天气切换与集齐六主题一次性庆典彩蛋
  let weatherShiftedTo: import('./weather').WeatherId | null = null;
  let tourCompletedNow = false;
  if (state.mode === 'endless' && !isSandboxRun(state)) {
    state.weather.enabled = true;
    tourCompletedNow = recordTourTheme(state.weather, nextTheme);
    state.weather.waveElapsed += 1;
    state.weather.wavesUntilShift -= 1;
    if (themeChanged || state.weather.wavesUntilShift <= 0) {
      const nextWeather = rollNextWeather(
        nextTheme,
        state.weather.current,
        themeChanged,
        () => nextRand(state),
      );
      if (nextWeather !== state.weather.current) {
        state.weather.current = nextWeather;
        state.weather.shiftTimer = WEATHER_SHIFT_DURATION;
        state.weather.shiftCount += 1;
        weatherShiftedTo = nextWeather;
      }
      state.weather.waveElapsed = 0;
      state.weather.wavesUntilShift = 2;
    }
    if (tourCompletedNow) {
      state.score += TOUR_COMPLETE_REWARDS.score;
      awardMetaCans(state, TOUR_COMPLETE_REWARDS.cans);
      state.meta.stats.totalTourCompletes += 1;
      for (const id of ['haru', 'chuyi'] as const) {
        const v = state.player.roster[id];
        if (!v.fainted) {
          v.hp = Math.min(v.maxHp, v.hp + TOUR_COMPLETE_REWARDS.heal);
          v.energy = Math.min(v.maxEnergy, v.energy + TOUR_COMPLETE_REWARDS.energy);
        }
      }
      addSynergy(state, TOUR_COMPLETE_REWARDS.synergy);
      emitAudio(state, 'tour_complete', 1.15);
      addShake(state, 4.0, 0.22);
      spawnBurst(state, 'spark', state.player.x, state.player.y - 12, 18, '#FFE57F', '#9CE3F2', 32, 110);
      for (let i = 0; i < 4; i++) {
        state.particles.push({
          kind: i % 2 === 0 ? 'heart' : 'lucky_star',
          x: state.player.x + (i - 1.5) * 14,
          y: state.player.y - 34,
          vx: (i - 1.5) * 12,
          vy: -24 - (i % 2) * 8,
          size: 7,
          color: i % 2 === 0 ? '#FF87AB' : '#FFE57F',
          colorAlt: '#FFFFFF',
          angle: 0,
          life: 1.1,
          maxLife: 1.1,
        });
      }
      addFloatingText(
        state,
        `六主题全巡礼! +${TOUR_COMPLETE_REWARDS.score}分 +${TOUR_COMPLETE_REWARDS.cans}罐`,
        state.player.x,
        Math.max(58, state.player.y - 46),
        '#FFE57F',
        1.15,
        1.65,
      );
      checkAndUnlockToybox(state, false);
    } else if (weatherShiftedTo) {
      const wDef = WEATHER_DEFS[weatherShiftedTo];
      emitAudio(state, 'weather_shift', 0.85);
      addFloatingText(
        state,
        `天气 · ${wDef.name} (${wDef.buffTag})`,
        state.player.x,
        Math.max(60, state.player.y - 38),
        wDef.borderColor,
        0.92,
        1.25,
      );
    }
  }

  // 无尽守护「巡礼周目词缀」阶梯晋升与换景词缀轮换
  state.endlessTrial.dualBossWaveActive = false;
  state.endlessTrial.survivorEnraged = false;
  let loopBannerHint = '';
  if (state.mode === 'endless' && !isSandboxRun(state) && state.endlessTrial.activeTourLoop) {
    const loopRes = syncEndlessTrialForWave(state.endlessTrial, state.wave);
    const curAffixId = state.endlessTrial.currentAffix;
    if (curAffixId) {
      const lDef = TOUR_LOOP_AFFIX_DEFS[curAffixId];
      const roman = formatTourLoopRoman(state.endlessTrial.loopLevel);
      if (loopRes.loopLevelUp) {
        loopBannerHint = `巡礼周目 ${roman} · ${lDef.shortName}`;
        addFloatingText(
          state,
          `巡礼周目 ${roman}! (${lDef.name})`,
          state.player.x,
          Math.max(56, state.player.y - 54),
          lDef.accentColor,
          1.12,
          1.55,
        );
      } else if (loopRes.affixChanged && !tourCompletedNow) {
        loopBannerHint = `周目${roman}·${lDef.shortName}`;
        addFloatingText(
          state,
          `周目词缀 · ${lDef.name}`,
          state.player.x,
          Math.max(56, state.player.y - 50),
          lDef.accentColor,
          0.95,
          1.35,
        );
      }
    }
  }

  const baseNextQueue =
    state.mode === 'boss_rush'
      ? buildBossRushQueue(state.wave)
      : state.mode === 'daily'
        ? buildDailyWaveQueue(state.wave, state.dailyConfig)
        : buildWaveQueue(state.wave);
  // 无尽守护高波次「双 Boss 同屏试炼」（W10 起每 5 波插入对角主题搭档 Boss）
  const dualResult = applyDualBossToQueue(
    baseNextQueue,
    state.wave,
    state.mode === 'endless' && !isSandboxRun(state) && state.endlessTrial.activeDualBoss,
  );
  if (dualResult.activated) {
    state.endlessTrial.dualBossWaveActive = true;
  }
  const nextAffixMods = computeBossAffixMods(state.activeAffixes);
  state.pendingSpawns = applyDoubleEliteToQueue(
    dualResult.queue,
    state.wave,
    state.mode,
    nextAffixMods.hasDoubleElite,
  );
  state.waveState = 'intro';
  resetArenaEventForWave(state.arenaEvent, state.wave, state.mode);
  state.waveTimer =
    state.mode === 'boss_rush' ? 0.95 : state.mode === 'sprint10' || state.mode === 'daily' ? 0.85 : 1.05;
  const themeName = ARENA_THEMES[nextTheme].name;
  const rushBossId =
    BOSS_RUSH_ORDER[Math.max(0, Math.min(BOSS_RUSH_ORDER.length - 1, state.wave - 1))];
  const rushLabel = BOSS_CODEX_DEFS[rushBossId].codeName;
  state.bannerText = activatedSynergy
    ? `羁绊激活! ${activatedSynergy.name} · W${state.wave}`
    : tourCompletedNow
      ? `六主题全巡礼达成! +${TOUR_COMPLETE_REWARDS.score}分 +${TOUR_COMPLETE_REWARDS.cans}罐`
      : dualResult.activated
        ? `双 Boss 试炼 · W${state.wave}!`
        : state.mode === 'boss_rush'
      ? `BOSS 连战 ${state.wave}/${BOSS_RUSH_ORDER.length} · ${rushLabel}`
      : state.mode === 'daily'
        ? state.wave % 5 === 0
          ? `每日挑战 ${state.wave}/10 · BOSS!`
          : themeChanged
            ? `${themeName} · 每日 ${state.wave}/10`
            : `每日挑战 ${state.wave}/10`
        : state.mode === 'sprint10'
          ? state.wave % 5 === 0
            ? `极速十波 ${state.wave}/10 · BOSS!`
            : themeChanged
              ? `${themeName} · ${state.wave}/10`
              : `极速十波 ${state.wave}/10`
          : state.wave % 5 === 0
            ? `BOSS WAVE ${state.wave}!`
            : themeChanged
              ? `${themeName} · WAVE ${state.wave}${loopBannerHint ? ` · ${loopBannerHint}` : ''}`
              : `WAVE ${state.wave}${loopBannerHint ? ` · ${loopBannerHint}` : ''}`;
  state.bannerTimer = activatedSynergy ? 2.1 : tourCompletedNow ? 2.8 : themeChanged ? 1.8 : 1.25;
  emitAudio(state, 'wave_start', 1);
  checkAndUnlockAchievements(state, false);
}

/** 玩家在每波强化三选一界面选择词条（同步检测是否激活新羁绊） */
export function chooseUpgrade(state: GameState, upgradeId: UpgradeId): boolean {
  if (state.phase !== 'upgrade') return false;
  if (!state.upgradeChoices.includes(upgradeId)) return false;

  const def = UPGRADE_DEFS[upgradeId];
  const cur = state.upgrades[upgradeId] ?? 0;
  if (cur >= def.maxStacks) return false;

  const prevSyns = new Set(getActiveSynergies(state.upgrades).map((s) => s.id));
  state.upgrades[upgradeId] = cur + 1;
  state.totalUpgradesTaken += 1;
  state.upgradeChoices = [];

  // 即时生效型词条反馈
  if (upgradeId === 'chubby_heart') {
    for (const id of ['haru', 'chuyi'] as const) {
      const vital = state.player.roster[id];
      vital.maxHp += 20;
      if (!vital.fainted) {
        vital.hp = Math.min(vital.maxHp, vital.hp + 25);
      }
    }
  } else if (upgradeId === 'static_fluff') {
    state.player.shieldCharges = Math.max(state.player.shieldCharges, state.upgrades.static_fluff);
    if (state.p2) {
      state.p2.shieldCharges = Math.max(state.p2.shieldCharges, state.upgrades.static_fluff);
    }
  }

  const newlyActivated = getActiveSynergies(state.upgrades).filter((s) => !prevSyns.has(s.id));
  emitAudio(state, 'upgrade_pick', 1);
  addFloatingText(state, `习得 ${def.name}!`, state.player.x, state.player.y - 24, def.accentColor, 1.05, 1.0);
  spawnBurst(state, 'spark', state.player.x, state.player.y - 10, 12, def.accentColor, '#FFFFFF', 30, 96);

  if (newlyActivated.length > 0) {
    const syn = newlyActivated[0];
    emitAudio(state, 'synergy_unlock', 1.1);
    addShake(state, 3.2, 0.16);
    addFloatingText(state, `羁绊激活: ${syn.name}!`, state.player.x, state.player.y - 40, syn.accentColor, 1.25, 1.35);
    state.particles.push({
      kind: 'duo_ring',
      x: state.player.x,
      y: state.player.y + 2,
      vx: 0,
      vy: 0,
      size: 64,
      color: syn.accentColor,
      colorAlt: syn.secondaryColor,
      angle: 0,
      life: 0.45,
      maxLife: 0.45,
    });
    state.particles.push({
      kind: 'heart',
      x: state.player.x + 10,
      y: state.player.y - 34,
      vx: 6,
      vy: -20,
      size: 7,
      color: '#FF7D9E',
      colorAlt: '#FFD4DF',
      angle: 0,
      life: 0.9,
      maxLife: 0.9,
    });
  }

  // 若处于 Boss 连战双连选卡中且仍有剩余次数，继续弹出下一组强化三选一
  if (state.pendingUpgradePicks > 1) {
    state.pendingUpgradePicks -= 1;
    const nextChoices = rollUpgradeChoices(state, 3);
    if (nextChoices.length > 0) {
      state.upgradeChoices = nextChoices;
      emitAudio(state, 'upgrade_open', 0.92);
      return true;
    }
  }

  state.pendingUpgradePicks = 0;
  state.phase = 'playing';
  beginNextWave(state, newlyActivated[0]);
  return true;
}

/** 推进波次状态机 */
function updateWaves(state: GameState, dt: number): void {
  if (state.waveState === 'intro') {
    state.waveTimer -= dt;
    if (state.waveTimer <= 0) {
      state.waveState = 'fighting';
      state.spawnTimer = 0.05;
    }
    return;
  }

  if (state.waveState === 'fighting') {
    if (state.pendingSpawns.length > 0) {
      state.spawnTimer -= dt;
      const pacing = computeWavePacing(state.wave);
      const trialMods = computeEndlessTrialMods(state.endlessTrial);
      const maxActive =
        pacing.maxActive +
        (state.endlessTrial.dualBossWaveActive ? DUAL_BOSS_TRIAL_MODS.maxActiveBonus : 0);
      if (state.spawnTimer <= 0 && state.enemies.length < maxActive) {
        const nextKind = state.pendingSpawns.shift()!;
        spawnEnemy(state, nextKind);
        state.spawnTimer = pacing.spawnInterval * trialMods.spawnIntervalMult;
      }
    } else if (state.enemies.length === 0) {
      const isCustom = state.customRoom.active;
      const isMicro = state.micro.active;
      const modeDef = GAME_MODE_DEFS[state.mode];
      const isFinalWave = isMicro
        ? state.micro.kind === 'boss_echo'
          ? true
          : state.wave >= 2
        : isCustom
          ? state.customRoom.totalBossStages > 0 &&
            state.customRoom.bossStageIndex + 1 >= state.customRoom.totalBossStages
          : modeDef.maxWaves > 0 && state.wave >= modeDef.maxWaves;
      const isBossGauntletStage =
        !isMicro && (state.mode === 'boss_rush' || (isCustom && state.customRoom.totalBossStages > 0));
      state.waveState = 'clear';
      state.waveTimer = isMicro
        ? isFinalWave
          ? 0.65
          : 0.45
        : isFinalWave
          ? 1.05
          : isBossGauntletStage
            ? 0.95
            : state.mode === 'sprint10' || state.mode === 'daily'
              ? 0.9
              : 1.35;
      const waveClearMods = computeBossAffixMods(state.activeAffixes);
      const trialClearMods = computeEndlessTrialMods(state.endlessTrial);
      const dualClearMult = state.endlessTrial.dualBossWaveActive ? DUAL_BOSS_TRIAL_MODS.scoreMult : 1;
      if (state.endlessTrial.dualBossWaveActive) {
        state.endlessTrial.dualBossWavesCleared += 1;
        state.endlessTrial.dualBossWaveActive = false;
        state.endlessTrial.survivorEnraged = false;
      }
      state.score += Math.round(
        state.wave *
          150 *
          waveClearMods.scoreMult *
          getArenaEventScoreMult(state.arenaEvent) *
          getWeatherMods(state.weather).scoreMult *
          trialClearMods.scoreMult *
          dualClearMult,
      );
      if (trialClearMods.waveClearEnergyBonus > 0) {
        for (const id of ['haru', 'chuyi'] as const) {
          const v = state.player.roster[id];
          if (!v.fainted) {
            v.energy = Math.min(v.maxEnergy, v.energy + trialClearMods.waveClearEnergyBonus);
          }
        }
      }
      awardMetaCans(state, CAN_REWARDS.waveClear);
      const vital = state.player.roster[state.player.activeCat];
      if (isBossGauntletStage && !isFinalWave) {
        // Boss 连战过关自动大幅整备并唤醒阵亡伙伴，保障三场强敌决战节奏畅快
        for (const id of ['haru', 'chuyi'] as const) {
          const v = state.player.roster[id];
          if (v.fainted) {
            v.fainted = false;
            v.hp = Math.max(1, Math.round(v.maxHp * 0.55));
          } else {
            v.hp = Math.min(v.maxHp, v.hp + 45);
          }
          v.energy = Math.min(v.maxEnergy, v.energy + 30);
        }
        if (state.companion.active) {
          state.companion.tactic = 'follow';
          state.companion.hurtTimer = 0;
        }
        addSynergy(state, 20);
      } else {
        vital.hp = Math.min(vital.maxHp, vital.hp + 15);
        if (state.coop.active && state.p2) {
          for (const id of ['haru', 'chuyi'] as const) {
            const v = state.player.roster[id];
            if (v.fainted) {
              v.fainted = false;
              v.hp = Math.max(1, Math.round(v.maxHp * COOP_WAVE_REVIVE_HP_RATIO));
            } else if (id !== state.player.activeCat) {
              v.hp = Math.min(v.maxHp, v.hp + 15);
            }
          }
          clearDuoResonance(state.coop);
          state.coop.reviveProgress = 0;
          state.coop.reviveTarget = null;
        } else if (state.companion.active) {
          const pv = state.player.roster[state.companion.catId];
          if (pv.fainted) {
            pv.fainted = false;
            pv.hp = Math.max(1, Math.round(pv.maxHp * 0.4));
            state.companion.tactic = 'follow';
            state.companion.hurtTimer = 0;
          } else {
            pv.hp = Math.min(pv.maxHp, pv.hp + 10);
          }
        }
        addSynergy(state, 12);
      }
      if (isFinalWave) {
        state.bannerText = isMicro
          ? state.micro.kind === 'boss_echo'
            ? '残影击破! 速通达成!'
            : '悬赏达成! 双猫凯旋!'
          : isCustom
            ? '挑战房通关! 准备凯旋!'
            : state.mode === 'boss_rush'
              ? '六冠制霸! 准备凯旋!'
              : state.mode === 'daily'
                ? '每日通关! 准备凯旋!'
                : '十波通关! 准备凯旋!';
        state.bannerTimer = 1.25;
      } else if (state.bannerTimer > 0 && state.bannerText.includes('图鉴解锁')) {
        state.bannerText = `W${state.wave} 通关 · ${state.bannerText}`;
        state.bannerTimer = Math.max(state.bannerTimer, 2.0);
      } else {
        state.bannerText = `WAVE ${state.wave} CLEAR!`;
        state.bannerTimer = 1.2;
      }
      emitAudio(state, 'wave_clear', 1);
    }
    return;
  }

  if (state.waveState === 'clear') {
    state.waveTimer -= dt;
    if (state.waveTimer <= 0) {
      const isCustom = state.customRoom.active;
      const isMicro = state.micro.active;
      const isFinalClear = isMicro
        ? state.micro.kind === 'boss_echo'
          ? true
          : state.wave >= 2
        : isCustom
          ? state.customRoom.totalBossStages > 0 &&
            state.customRoom.bossStageIndex + 1 >= state.customRoom.totalBossStages
          : GAME_MODE_DEFS[state.mode].maxWaves > 0 && state.wave >= GAME_MODE_DEFS[state.mode].maxWaves;
      if (isFinalClear) {
        finishRunVictory(state);
        return;
      }
      if (isMicro) {
        beginNextWave(state);
        return;
      }
      const modeDef = GAME_MODE_DEFS[state.mode];
      const choices = rollUpgradeChoices(state, 3);
      if (choices.length > 0) {
        state.upgradeChoices = choices;
        state.pendingUpgradePicks = modeDef.upgradePicksPerClear;
        state.phase = 'upgrade';
        state.bannerTimer = 0;
        emitAudio(state, 'upgrade_open', 1);
      } else {
        beginNextWave(state);
      }
    }
  }
}

/** 在安全位置投下一枚降落伞空投补给 */
function spawnEventAirdrop(state: GameState, kind: PickupKind): void {
  const pos = pickSafeAirdropPosition(state.obstacles, () => nextRand(state));
  state.arenaEvent.airdrops.push({
    id: state.nextEntityId++,
    kind,
    x: pos.x,
    y: pos.y,
    altitude: EVENT_AIRDROP_ALTITUDE,
    maxAltitude: EVENT_AIRDROP_ALTITUDE,
    fallSpeed: EVENT_AIRDROP_FALL_SPEED,
    swayPhase: randRange(state, 0, Math.PI * 2),
  });
}

/** 为指定事件类型启动对应场内实体与增益效果（供单事件与双倍事件彩蛋共用） */
function applyArenaEventStart(state: GameState, eventId: ArenaEventId, playAudio: boolean): void {
  const ev = state.arenaEvent;
  if (eventId === 'can_airdrop') {
    const queue = buildAirdropKinds(state.wave, () => nextRand(state));
    ev.airdropsRemaining = queue.length;
    // 立即先落下第 1 枚补给，其余按间隔缓缓空投（并在末尾保底必出金枪鱼罐头）
    const firstKind = queue[0] ?? 'can';
    spawnEventAirdrop(state, firstKind);
    ev.airdropsRemaining -= 1;
    ev.airdropTimer = EVENT_AIRDROP_INTERVAL;
    if (playAudio) emitAudio(state, 'event_airdrop', 1);
  } else if (eventId === 'golden_catnip') {
    // 立即赋予全队猫薄荷狂暴、补能量与协同槽，并在场内投放 2 株猫薄荷
    const fighters = getActiveFighters(state);
    for (const f of fighters) {
      f.catnipTimer = Math.max(f.catnipTimer, 2.5);
      addEnergy(state, f.activeCat, 15);
      spawnBurst(state, 'spark', f.x, f.y - 12, 8, '#7FF58F', '#FFF7B8', 24, 78);
    }
    addSynergy(state, 10);
    for (let i = 0; i < 2; i++) {
      const pos = pickSafeAirdropPosition(state.obstacles, () => nextRand(state));
      spawnPickup(state, 'catnip', pos.x, pos.y, true);
    }
    if (playAudio) emitAudio(state, 'event_catnip', 1);
  } else {
    // 突袭发条巡逻队：从左右双侧同步进场发条鼠小队
    const spawns = buildPatrolSpawnList(state.wave);
    for (const item of spawns) {
      const sx = item.side < 0 ? ARENA_BOUNDS.left + 16 : ARENA_BOUNDS.right - 16;
      const sy = clamp(156 + item.yOffset, ARENA_BOUNDS.top + 22, ARENA_BOUNDS.bottom - 22);
      const enemy = spawnEnemy(state, item.kind, { x: sx, y: sy });
      ev.patrolEnemyIds.push(enemy.id);
      spawnBurst(state, 'spark', sx, sy - 8, 6, '#FF8F5A', '#FFE082', 20, 62);
    }
    ev.patrolTotal = ev.patrolEnemyIds.length;
    if (playAudio) emitAudio(state, 'event_patrol', 1);
  }
}

/** 立即激活指定的竞技场随机小事件（沙盒模式下禁止触发） */
export function triggerArenaEvent(state: GameState, eventId: ArenaEventId): boolean {
  if (isSandboxRun(state) || state.phase !== 'playing') return false;
  const ev = state.arenaEvent;
  const def = ARENA_EVENT_DEFS[eventId];

  ev.activeId = eventId;
  ev.timer = def.duration;
  ev.duration = def.duration;
  ev.secondaryActiveId = null;
  ev.secondaryTimer = 0;
  ev.secondaryDuration = 0;
  ev.isDoubleEvent = false;
  ev.doubleBonusPending = false;
  ev.doubleBonusEligible = false;
  ev.rolledThisWave = true;
  ev.pityReady = false;
  ev.triggeredCount += 1;
  ev.lastEventId = eventId;
  ev.airdrops = [];
  ev.airdropsRemaining = 0;
  ev.airdropTimer = 0;
  ev.sparkleTimer = 0;
  ev.patrolEnemyIds = [];
  ev.patrolTotal = 0;

  applyArenaEventStart(state, eventId, true);
  if (eventId === 'can_airdrop') {
    state.bannerText = '随机事件 · 罐头空投雨!';
    state.bannerTimer = 1.6;
  } else if (eventId === 'golden_catnip') {
    state.bannerText = '随机事件 · 黄金猫薄荷狂欢!';
    state.bannerTimer = 1.65;
  } else {
    state.bannerText = `随机事件 · 突袭发条巡逻队 ×${ev.patrolTotal}!`;
    state.bannerTimer = 1.7;
  }
  return true;
}

/** 立即激活「双倍事件彩蛋」（两个互斥事件并发运行，双双圆满完成额外再发彩蛋大奖） */
export function triggerDoubleArenaEvent(
  state: GameState,
  primaryId: ArenaEventId,
  secondaryId: ArenaEventId,
): boolean {
  if (isSandboxRun(state) || state.phase !== 'playing') return false;
  if (primaryId === secondaryId) return triggerArenaEvent(state, primaryId);

  const ev = state.arenaEvent;
  const pDef = ARENA_EVENT_DEFS[primaryId];
  const sDef = ARENA_EVENT_DEFS[secondaryId];

  ev.activeId = primaryId;
  ev.timer = pDef.duration;
  ev.duration = pDef.duration;
  ev.secondaryActiveId = secondaryId;
  ev.secondaryTimer = sDef.duration;
  ev.secondaryDuration = sDef.duration;
  ev.isDoubleEvent = true;
  ev.doubleEventCount += 1;
  if (!isSandboxRun(state)) {
    state.meta.stats.totalDoubleEventsTriggered += 1;
  }
  ev.doubleBonusPending = true;
  ev.doubleBonusEligible = true;
  ev.rolledThisWave = true;
  ev.pityReady = false;
  ev.triggeredCount += 2;
  ev.lastEventId = primaryId;
  ev.airdrops = [];
  ev.airdropsRemaining = 0;
  ev.airdropTimer = 0;
  ev.sparkleTimer = 0;
  ev.patrolEnemyIds = [];
  ev.patrolTotal = 0;

  applyArenaEventStart(state, primaryId, false);
  applyArenaEventStart(state, secondaryId, false);
  addSynergy(state, 12);
  emitAudio(state, 'double_event', 1.08);
  addShake(state, 3.0, 0.16);
  spawnBurst(state, 'spark', state.player.x, state.player.y - 12, 14, '#FFE57F', '#D99EFF', 26, 92);
  state.bannerText = `双倍事件彩蛋! ${pDef.shortName} × ${sDef.shortName}!`;
  state.bannerTimer = 2.2;
  return true;
}

/** 结算单个随机小事件槽的每帧推进与结束判断，返回 true 表示该槽已结束 */
function tickArenaEventSlot(
  state: GameState,
  eventId: ArenaEventId,
  timerRemaining: number,
  dt: number,
): { ended: boolean; failed: boolean } {
  const ev = state.arenaEvent;
  if (eventId === 'can_airdrop') {
    if (ev.airdropsRemaining > 0) {
      ev.airdropTimer -= dt;
      if (ev.airdropTimer <= 0) {
        const r = nextRand(state);
        const kind: PickupKind =
          ev.airdropsRemaining <= 2 ? 'can' : r < 0.32 ? 'can' : r < 0.5 ? 'catnip' : 'fish';
        spawnEventAirdrop(state, kind);
        ev.airdropsRemaining -= 1;
        ev.airdropTimer = EVENT_AIRDROP_INTERVAL;
      }
    }
    if (timerRemaining <= 0 && ev.airdropsRemaining <= 0) {
      ev.completedCount += 1;
      if (!state.training.active) {
        state.meta.stats.totalEventsCompleted += 1;
        checkAndUnlockToybox(state, true);
      }
      return { ended: true, failed: false };
    }
    return { ended: false, failed: false };
  }

  if (eventId === 'golden_catnip') {
    for (const f of getActiveFighters(state)) {
      if (!f.roster[f.activeCat].fainted) {
        f.catnipTimer = Math.max(f.catnipTimer, 1.5);
      }
    }
    ev.sparkleTimer -= dt;
    if (ev.sparkleTimer <= 0) {
      ev.sparkleTimer = 0.28;
      const p = state.player;
      state.particles.push({
        kind: nextRand(state) < 0.5 ? 'lucky_star' : 'petal',
        x: p.x + randRange(state, -14, 14),
        y: p.y + randRange(state, -24, 2),
        vx: randRange(state, -14, 14),
        vy: randRange(state, -26, -12),
        size: 4,
        color: nextRand(state) < 0.5 ? '#7FF58F' : '#FFE866',
        colorAlt: '#1E3B24',
        angle: randRange(state, 0, Math.PI * 2),
        life: 0.65,
        maxLife: 0.65,
      });
    }
    if (timerRemaining <= 0) {
      ev.completedCount += 1;
      if (!state.training.active) {
        state.meta.stats.totalEventsCompleted += 1;
        state.meta.stats.totalCatnipEvents += 1;
        checkAndUnlockToybox(state, true);
      }
      return { ended: true, failed: false };
    }
    return { ended: false, failed: false };
  }

  // clockwork_patrol：统计存活巡逻成员，限时全歼触发截击大奖
  const aliveIds = new Set(state.enemies.map((e) => e.id));
  ev.patrolEnemyIds = ev.patrolEnemyIds.filter((id) => aliveIds.has(id));
  if (ev.patrolEnemyIds.length === 0) {
    const affixMods = computeBossAffixMods(state.activeAffixes);
    const bonusScore = Math.round(EVENT_PATROL_CLEAR_SCORE * affixMods.scoreMult);
    state.score += bonusScore;
    awardMetaCans(state, EVENT_PATROL_CLEAR_CANS);
    addSynergy(state, EVENT_PATROL_CLEAR_SYNERGY);
    const pos = pickSafeAirdropPosition(state.obstacles, () => nextRand(state));
    spawnPickup(state, 'can', pos.x, pos.y);
    emitAudio(state, 'event_clear', 1);
    addFloatingText(
      state,
      `截击成功! +${bonusScore} +${EVENT_PATROL_CLEAR_CANS}罐`,
      state.player.x,
      Math.max(58, state.player.y - 38),
      '#FFE57F',
      1.15,
      1.2,
    );
    spawnBurst(state, 'spark', state.player.x, state.player.y - 12, 12, '#FFE57F', '#FFFFFF', 28, 86);
    state.bannerText = '巡逻队截击成功! 奖励金枪鱼罐头!';
    state.bannerTimer = 1.65;
    ev.completedCount += 1;
    if (!state.training.active) {
      state.meta.stats.totalEventsCompleted += 1;
      state.meta.stats.totalPatrolClears += 1;
      checkAndUnlockToybox(state, false);
    }
    ev.patrolTotal = 0;
    return { ended: true, failed: false };
  }
  if (timerRemaining <= 0) {
    addFloatingText(
      state,
      '巡逻突袭超时',
      state.player.x,
      Math.max(58, state.player.y - 34),
      '#FFB49A',
      0.95,
      0.9,
    );
    ev.patrolEnemyIds = [];
    ev.patrolTotal = 0;
    return { ended: true, failed: true };
  }
  return { ended: false, failed: false };
}

/** 推进竞技场随机小事件（含无尽守护双倍事件彩蛋）的抽取、并发运行与圆满奖金 */
function updateArenaEvent(state: GameState, dt: number): void {
  const ev = state.arenaEvent;

  // 即使事件本体倒计时结束，仍让已在空中飘落的降落伞平稳落地不消失
  if (ev.airdrops.length > 0) {
    const airborne = [];
    for (const drop of ev.airdrops) {
      drop.altitude = Math.max(0, drop.altitude - drop.fallSpeed * dt);
      drop.swayPhase += dt * 4.2;
      if (drop.altitude <= 0) {
        spawnPickup(state, drop.kind, drop.x, drop.y, drop.kind === 'catnip');
        emitAudio(state, drop.kind === 'can' ? 'synergy_lucky' : 'pickup_fish', 0.45);
        state.particles.push({
          kind: 'charge_ring',
          x: drop.x,
          y: drop.y + 3,
          vx: 0,
          vy: 0,
          size: 20,
          color: drop.kind === 'can' ? '#FFE57F' : '#A8F088',
          colorAlt: '#FFFFFF',
          angle: 0,
          life: 0.34,
          maxLife: 0.34,
        });
        for (let i = 0; i < 3; i++) {
          const a = (i * Math.PI * 2) / 3 + drop.swayPhase;
          state.particles.push({
            kind: 'lucky_star',
            x: drop.x + Math.cos(a) * 6,
            y: drop.y - 6,
            vx: Math.cos(a) * 20,
            vy: -24 - i * 4,
            size: 4,
            color: drop.kind === 'can' ? '#FFE57F' : '#B6FFB8',
            colorAlt: '#FFFFFF',
            angle: 0,
            life: 0.45,
            maxLife: 0.45,
          });
        }
      } else {
        airborne.push(drop);
      }
    }
    ev.airdrops = airborne;
  }

  // 若当前无激活事件，则在波次战斗中按确定性伪随机流滚动触发
  if (!ev.activeId && !ev.secondaryActiveId) {
    if (
      state.waveState === 'fighting' &&
      !ev.rolledThisWave &&
      canRollArenaEvent(state.mode, state.wave, isSandboxRun(state)) &&
      state.enemies.length > 0
    ) {
      ev.rollDelayTimer -= dt;
      if (ev.rollDelayTimer <= 0) {
        ev.rolledThisWave = true;
        // 无尽守护巡礼节点优先掷骰「双倍事件彩蛋」
        if (state.mode === 'endless' && isDoubleEventMilestoneWave(state.wave)) {
          const extraDoubleChance = computeEndlessTrialMods(state.endlessTrial).doubleEventChanceBonus;
          const pair = rollDoubleEventPair(
            state.wave,
            ev.lastEventId,
            () => nextRand(state),
            extraDoubleChance,
          );
          if (pair) {
            triggerDoubleArenaEvent(state, pair[0], pair[1]);
            return;
          }
        }
        const picked = rollArenaEventId(state.wave, ev.lastEventId, ev.pityReady, () =>
          nextRand(state),
        );
        if (picked) {
          triggerArenaEvent(state, picked);
        } else {
          ev.pityReady = true;
        }
      }
    }
    return;
  }

  // 推进主槽与副槽计时（双倍彩蛋并发运行，互不阻断）
  if (ev.activeId) {
    ev.timer = Math.max(0, ev.timer - dt);
    const res = tickArenaEventSlot(state, ev.activeId, ev.timer, dt);
    if (res.failed) ev.doubleBonusEligible = false;
    if (res.ended) {
      ev.activeId = null;
      ev.duration = 0;
      ev.timer = 0;
    }
  }

  if (ev.secondaryActiveId) {
    ev.secondaryTimer = Math.max(0, ev.secondaryTimer - dt);
    const res = tickArenaEventSlot(state, ev.secondaryActiveId, ev.secondaryTimer, dt);
    if (res.failed) ev.doubleBonusEligible = false;
    if (res.ended) {
      ev.secondaryActiveId = null;
      ev.secondaryDuration = 0;
      ev.secondaryTimer = 0;
    }
  }

  // 主槽先结束而副槽仍在运行时，平滑提升副槽为主槽保持 HUD 整洁
  if (!ev.activeId && ev.secondaryActiveId) {
    ev.activeId = ev.secondaryActiveId;
    ev.timer = ev.secondaryTimer;
    ev.duration = ev.secondaryDuration;
    ev.secondaryActiveId = null;
    ev.secondaryTimer = 0;
    ev.secondaryDuration = 0;
  }

  // 双倍事件彩蛋全部结束：若双双圆满达成，加发一次额外彩蛋奖金
  if (!ev.activeId && !ev.secondaryActiveId) {
    if (ev.isDoubleEvent && ev.doubleBonusPending && ev.doubleBonusEligible) {
      const affixMods = computeBossAffixMods(state.activeAffixes);
      const bonusScore = Math.round(EVENT_DOUBLE_CLEAR_SCORE * affixMods.scoreMult);
      state.score += bonusScore;
      awardMetaCans(state, EVENT_DOUBLE_CLEAR_CANS);
      addSynergy(state, EVENT_DOUBLE_CLEAR_SYNERGY);
      emitAudio(state, 'tour_complete', 0.95);
      addFloatingText(
        state,
        `双倍彩蛋圆满! +${bonusScore}分 +${EVENT_DOUBLE_CLEAR_CANS}罐`,
        state.player.x,
        Math.max(58, state.player.y - 44),
        '#E8B8FF',
        1.1,
        1.45,
      );
      spawnBurst(state, 'spark', state.player.x, state.player.y - 12, 16, '#D99EFF', '#FFE57F', 28, 96);
      if (!isSandboxRun(state)) {
        state.meta.stats.totalDoubleEventsCompleted += 1;
        checkAndUnlockAchievements(state, false);
        checkAndUnlockToybox(state, false);
      }
    }
    ev.isDoubleEvent = false;
    ev.doubleBonusPending = false;
    ev.doubleBonusEligible = false;
    // 确保即便某路径异常结束也不会遗留无用标记
    if (!hasArenaEventActive(ev, 'clockwork_patrol')) {
      ev.patrolTotal = 0;
    }
  }
}

/**
 * 推进游戏世界一帧（纯函数风格就地更新 state）
 * @param state 游戏状态
 * @param input P1 输入快照
 * @param rawDt 帧间隔（秒），内部钳制到 0.05s 防止切屏爆炸
 * @param p2Input 可选 P2 输入快照（仅本地双人同屏合作模式下生效）
 */
export function tickGame(
  state: GameState,
  input: InputState,
  rawDt: number,
  p2Input?: InputState,
): void {
  const dt = clamp(rawDt, 0, 0.05);
  state.time += dt;

  // 标题与结算界面保留轻微待机动画
  if (state.phase === 'title') {
    state.player.anim = 'idle';
    state.player.animTime += dt;
    return;
  }
  if (state.phase === 'upgrade') {
    // 强化选卡界面让主角（以及在场 AI 伙伴）乖巧踩奶撒娇并周期性轻飘爱心/音符
    if (state.player.anim !== 'victory') {
      state.player.anim = 'victory';
      state.player.animTime = 0;
    }
    const prevAnim = state.player.animTime;
    state.player.animTime += dt;
    if (state.coop.active && state.p2 && !state.player.roster[state.p2.activeCat].fainted) {
      state.p2.anim = 'victory';
      state.p2.animTime += dt;
    } else if (state.companion.active && !state.player.roster[state.companion.catId].fainted) {
      state.companion.anim = 'victory';
      state.companion.animTime += dt;
    }
    if (Math.floor(prevAnim * 1.4) !== Math.floor(state.player.animTime * 1.4)) {
      const isHeart = Math.floor(state.player.animTime * 1.4) % 2 === 0;
      state.particles.push({
        kind: isHeart ? 'heart' : 'note',
        x: state.player.x + (isHeart ? 9 : -9),
        y: state.player.y - 34,
        vx: isHeart ? 4 : -4,
        vy: -16,
        size: 7,
        color: isHeart ? '#FF7D9E' : '#FFD56B',
        colorAlt: isHeart ? '#FFD4DF' : '#FFF6C8',
        angle: 0,
        life: 0.95,
        maxLife: 0.95,
      });
    }
    updateEffects(state, dt * 0.6);
    stepSkit(state.skit, dt, (speaker) =>
      emitAudio(state, speaker === 'haru' ? 'skit_blip_haru' : 'skit_blip_chuyi', 0.9),
    );
    return;
  }
  if (state.phase === 'paused' || state.phase === 'gameover') {
    if (state.phase === 'gameover' && state.victory) {
      // 胜利结算画面保留主角与在场 P2 / AI 伙伴踩奶撒娇动画循环，并推进凯旋小剧场
      state.player.anim = 'victory';
      state.player.animTime += dt;
      if (state.coop.active && state.p2 && !state.player.roster[state.p2.activeCat].fainted) {
        state.p2.anim = 'victory';
        state.p2.animTime += dt;
      } else if (state.companion.active && !state.player.roster[state.companion.catId].fainted) {
        state.companion.anim = 'victory';
        state.companion.animTime += dt;
      }
      stepSkit(state.skit, dt, (speaker) =>
        emitAudio(state, speaker === 'haru' ? 'skit_blip_haru' : 'skit_blip_chuyi', 0.85),
      );
    }
    updateEffects(state, dt * 0.5);
    return;
  }

  // 仅在正式战斗活跃阶段累加纯战斗竞速用时（排除训练道场/暂停/强化选卡/结算停留）
  if (!state.training.active) {
    state.runDuration += dt;
  }

  // 限时微挑战倒计时：仅在未进入 clear 尾声前推进，避免击杀最后一只怪后在庆祝瞬间误判超时
  if (state.micro.active && state.waveState !== 'clear') {
    state.micro.timeRemainingSec = Math.max(0, state.micro.timeRemainingSec - dt);
    if (state.micro.timeRemainingSec <= 0) {
      finishMicroTimeout(state);
      return;
    }
  }

  state.shakeTimer = Math.max(0, state.shakeTimer - dt);
  if (state.shakeTimer <= 0) state.shakeMagnitude = 0;
  state.ultSpotlightTimer = Math.max(0, state.ultSpotlightTimer - dt);
  state.bulletTimeTimer = Math.max(0, state.bulletTimeTimer - dt);
  state.themeTransitionTimer = Math.max(0, state.themeTransitionTimer - dt);
  state.weather.shiftTimer = Math.max(0, state.weather.shiftTimer - dt);
  state.weather.resonancePulseTimer = Math.max(0, state.weather.resonancePulseTimer - dt);
  state.bannerTimer = Math.max(0, state.bannerTimer - dt);
  state.chainZapCooldown = Math.max(0, state.chainZapCooldown - dt);
  tickComboStyleTimers(state.comboStyle, dt);
  stepSkit(state.skit, dt, (speaker) =>
    emitAudio(state, speaker === 'haru' ? 'skit_blip_haru' : 'skit_blip_chuyi', 0.9),
  );

  if (state.comboTimer > 0) {
    state.comboTimer -= dt;
    if (state.comboTimer <= 0) {
      state.combo = 0;
      clearActiveComboRank(state.comboStyle);
      state.player.dashCancelChain = 0;
      if (state.p2) state.p2.dashCancelChain = 0;
    }
  }

  // 命中顿帧（仍缓慢更新震动/粒子让打击更有分量）
  if (state.hitstopTimer > 0) {
    state.hitstopTimer = Math.max(0, state.hitstopTimer - dt);
    return;
  }

  // 双猫合体连携演出期间：双猫同步表演，敌人与电球慢动作受控，共鸣波全速飞散
  if (state.duoUlt.active) {
    state.player.invulnTimer = Math.max(state.player.invulnTimer, dt + 0.05);
    if (state.p2) state.p2.invulnTimer = Math.max(state.p2.invulnTimer, dt + 0.05);
    updateDuoUlt(state, dt);
    updateProjectiles(state, dt);
    updateEnemies(state, dt * 0.25);
    updateEnemyOrbs(state, dt * 0.25);
    updatePickups(state, dt);
    updateDecorBall(state, dt);
    updateEffects(state, dt);
    recomputeLiveDps(state.liveDps, state.time);
    if (state.training.active) {
      updateTrainingDojo(state, dt * 0.5);
    }
    return;
  }

  // 完美闪避子弹时间：敌人与电球进入 0.28× 超慢动作，玩家保持畅快全速
  const enemyDtScale = state.bulletTimeTimer > 0 ? BULLET_TIME_ENEMY_SCALE : 1;
  const effectDtScale = state.bulletTimeTimer > 0 ? 0.62 : 1;

  updatePlayer(state, input, dt, state.player);
  if (state.coop.active && state.p2) {
    updatePlayer(state, p2Input ?? createEmptyP2Input(), dt, state.p2);
    updateCoopSupport(state, dt);
  } else {
    updateCompanion(state, dt);
  }
  updateProjectiles(state, dt);
  updateEnemies(state, dt * enemyDtScale);
  updateEnemyOrbs(state, dt * enemyDtScale);
  updatePickups(state, dt);
  updateDecorBall(state, dt);
  updateEffects(state, dt * effectDtScale);
  recomputeLiveDps(state.liveDps, state.time);
  if (state.training.active) {
    updateTrainingDojo(state, dt);
  } else {
    updateArenaEvent(state, dt);
    updateWaves(state, dt);
  }
}

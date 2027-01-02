import { describe, expect, it } from 'vitest';
import { ARENA_THEME_ORDER } from '../src/game/arena';
import { ACHIEVEMENT_DEFS } from '../src/game/meta';
import { isPolaroidFrameUnlocked } from '../src/game/polaroid';
import {
  EVENT_DOUBLE_CLEAR_CANS,
  EVENT_DOUBLE_CLEAR_SCORE,
  EVENT_PATROL_CLEAR_CANS,
  EVENT_PATROL_CLEAR_SCORE,
  getActiveArenaEventSlots,
  isDoubleEventMilestoneWave,
  isGoldenCatnipActive,
  resetArenaEventForWave,
  rollDoubleEventPair,
} from '../src/game/events';
import {
  chooseUpgrade,
  createEmptyInput,
  createGameState,
  returnToTitle,
  selectStartMode,
  selectStartTheme,
  spawnEnemy,
  startNewGame,
  startTrainingDojo,
  tickGame,
  triggerDoubleArenaEvent,
} from '../src/game/simulation';
import {
  createInitialWeatherState,
  formatTourProgress,
  getWeatherMods,
  recordTourTheme,
  resetWeatherForEndless,
  rollNextWeather,
  THEME_SIGNATURE_WEATHER,
  THEME_WEATHER_POOLS,
  TOUR_COMPLETE_REWARDS,
  WEATHER_DEFS,
  WEATHER_ORDER,
} from '../src/game/weather';

const DT = 1 / 60;

function advance(state: ReturnType<typeof createGameState>, seconds: number): void {
  const steps = Math.round(seconds * 60);
  for (let i = 0; i < steps; i++) {
    tickGame(state, createEmptyInput(), DT);
  }
}

describe('无尽守护动态天气与「六主题全巡礼」纯逻辑（v0.52）', () => {
  it('五种天气定义齐全、各主题天气池有效且禁用时保持完全中性倍率', () => {
    expect(WEATHER_ORDER).toEqual(['clear', 'breeze', 'drizzle', 'snow_flurry', 'golden_hour']);
    for (const id of WEATHER_ORDER) {
      const def = WEATHER_DEFS[id];
      expect(def.name.length).toBeGreaterThan(0);
      expect(def.shortName.length).toBeGreaterThan(0);
      expect(def.speedMult).toBeGreaterThanOrEqual(1);
      expect(def.energyGainMult).toBeGreaterThanOrEqual(1);
      expect(def.dodgeCdMult).toBeLessThanOrEqual(1);
      expect(def.scoreMult).toBeGreaterThanOrEqual(1);
      expect(def.synergyGainMult).toBeGreaterThanOrEqual(1);
    }

    for (const theme of ARENA_THEME_ORDER) {
      expect(THEME_WEATHER_POOLS[theme].length).toBeGreaterThanOrEqual(2);
      expect(THEME_WEATHER_POOLS[theme]).toContain(THEME_SIGNATURE_WEATHER[theme]);
    }

    // 未启用或晴朗时必须严格中性
    const disabled = createInitialWeatherState();
    disabled.current = 'golden_hour';
    expect(getWeatherMods(disabled)).toEqual({
      speedMult: 1,
      energyGainMult: 1,
      dodgeCdMult: 1,
      scoreMult: 1,
      synergyGainMult: 1,
    });
    disabled.enabled = true;
    disabled.current = 'clear';
    expect(getWeatherMods(disabled).scoreMult).toBe(1);
    disabled.current = 'breeze';
    expect(getWeatherMods(disabled).speedMult).toBeCloseTo(1.05, 4);
    disabled.current = 'drizzle';
    expect(getWeatherMods(disabled).energyGainMult).toBeCloseTo(1.12, 4);
    disabled.current = 'snow_flurry';
    expect(getWeatherMods(disabled).dodgeCdMult).toBeCloseTo(0.94, 4);
    disabled.current = 'golden_hour';
    expect(getWeatherMods(disabled).scoreMult).toBeCloseTo(1.12, 4);
    expect(getWeatherMods(disabled).synergyGainMult).toBeCloseTo(1.1, 4);
  });

  it('换景切换代表天气、平时每轮切换不连重复，且集齐 6 主题仅触发一次全巡礼', () => {
    expect(rollNextWeather('balcony', 'clear', true, () => 0.1)).toBe('golden_hour');
    expect(rollNextWeather('onsen', 'golden_hour', true, () => 0.1)).toBe('snow_flurry');
    // 若代表天气与当前相同，应从池中挑出不同天气
    expect(rollNextWeather('cafe', 'drizzle', true, () => 0.0)).not.toBe('drizzle');
    expect(rollNextWeather('living', 'clear', false, () => 0.2)).not.toBe('clear');

    const w = createInitialWeatherState();
    resetWeatherForEndless(w, 'study');
    expect(formatTourProgress(w)).toBe('1/6');
    expect(recordTourTheme(w, 'study')).toBe(false);
    expect(recordTourTheme(w, 'greenhouse')).toBe(false);
    expect(recordTourTheme(w, 'cafe')).toBe(false);
    expect(recordTourTheme(w, 'onsen')).toBe(false);
    expect(recordTourTheme(w, 'living')).toBe(false);
    expect(recordTourTheme(w, 'balcony')).toBe(true);
    expect(formatTourProgress(w)).toBe('6/6★');
    // 再次造访不重复发奖
    expect(recordTourTheme(w, 'study')).toBe(false);
  });
});

describe('无尽守护动态天气模拟层与双倍事件彩蛋（v0.52）', () => {
  it('仅无尽守护启用动态天气与巡礼，非无尽模式与返回标题保持静默', () => {
    const daily = createGameState(undefined, 41);
    selectStartMode(daily, 'daily');
    startNewGame(daily, 'haru');
    expect(daily.weather.enabled).toBe(false);

    const endless = createGameState(undefined, 42);
    selectStartMode(endless, 'endless');
    selectStartTheme(endless, 'living');
    startNewGame(endless, 'chuyi');
    expect(endless.weather.enabled).toBe(true);
    expect(endless.weather.tourVisitedThemes).toEqual(['living']);

    returnToTitle(endless);
    expect(endless.weather.enabled).toBe(false);
    expect(endless.weather.current).toBe('clear');
  });

  it('无尽守护凑齐第 6 套主题触发「六主题全巡礼达成!」彩蛋奖励与音效，且天气增益实时生效', () => {
    const state = createGameState(undefined, 55);
    selectStartMode(state, 'endless');
    selectStartTheme(state, 'living');
    startNewGame(state, 'haru');
    // 预设已巡礼 5 套主题，准备于 W26 切入第 6 套晴雪温泉
    state.weather.tourVisitedThemes = ['living', 'balcony', 'study', 'greenhouse', 'cafe'];
    state.wave = 25;
    state.arenaTheme = 'cafe';
    state.weather.current = 'drizzle';
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.enemies = [];
    state.player.roster.haru.hp = 40;
    const scoreBefore = state.score;
    const cansBefore = state.meta.cans;

    advance(state, 1.5);
    expect(state.phase).toBe('upgrade');
    state.audioEvents = [];
    expect(chooseUpgrade(state, state.upgradeChoices[0])).toBe(true);

    expect(state.arenaTheme).toBe('onsen');
    expect(state.weather.current).toBe('snow_flurry');
    expect(state.weather.tourCompleted).toBe(true);
    expect(state.bannerText).toContain('六主题全巡礼达成');
    expect(state.audioEvents.some((e) => e.type === 'tour_complete')).toBe(true);
    // 波次通关奖金（+3750 * 细雨1.0）+ 全巡礼大奖（+1500）
    expect(state.score).toBeGreaterThanOrEqual(scoreBefore + TOUR_COMPLETE_REWARDS.score);
    expect(state.meta.cans - cansBefore).toBeGreaterThanOrEqual(TOUR_COMPLETE_REWARDS.cans);
    expect(state.player.roster.haru.hp).toBeGreaterThanOrEqual(40 + TOUR_COMPLETE_REWARDS.heal);
    expect(state.meta.stats.totalTourCompletes).toBe(1);
    expect(state.meta.achievements.tour_six_realms).toBe(true);
    expect(state.meta.unlockedToybox).toContain('tour_compass');
    expect(isPolaroidFrameUnlocked(state.meta, 'tour_six')).toBe(true);
  });

  it('双倍事件彩蛋纯逻辑：节点波判定、Boss 波纯支援限制与副槽猫薄荷兼容', () => {
    expect(isDoubleEventMilestoneWave(1)).toBe(false);
    expect(isDoubleEventMilestoneWave(5)).toBe(false);
    expect(isDoubleEventMilestoneWave(6)).toBe(true);
    expect(isDoubleEventMilestoneWave(10)).toBe(true);
    expect(isDoubleEventMilestoneWave(11)).toBe(true);
    expect(isDoubleEventMilestoneWave(15)).toBe(false);
    expect(isDoubleEventMilestoneWave(26)).toBe(true);
    expect(isDoubleEventMilestoneWave(30)).toBe(true);

    // Boss 节点波只出支援型组合（绝不刷巡逻队）
    const bossPair = rollDoubleEventPair(10, null, () => 0.1);
    expect(bossPair).toEqual(['can_airdrop', 'golden_catnip']);

    // 换景首波随机结果互斥
    const shiftPair = rollDoubleEventPair(6, 'can_airdrop', () => 0.1);
    expect(shiftPair).not.toBeNull();
    expect(shiftPair![0]).not.toBe(shiftPair![1]);
    expect(shiftPair![0]).not.toBe('can_airdrop');

    // 副槽包含黄金猫薄荷时 isGoldenCatnipActive 依然为 true
    const s = createGameState(undefined, 77);
    startNewGame(s, 'haru');
    s.wave = 6;
    s.waveState = 'fighting';
    s.enemies = [spawnEnemy(s, 'yarn', { x: 420, y: 80 })];
    expect(triggerDoubleArenaEvent(s, 'can_airdrop', 'golden_catnip')).toBe(true);
    expect(isGoldenCatnipActive(s.arenaEvent)).toBe(true);
    expect(getActiveArenaEventSlots(s.arenaEvent).length).toBe(2);
  });

  it('双倍事件彩蛋并发执行、主槽先结束自动提升副槽并额外发放双倍圆满奖金', () => {
    // 沙盒道场严禁触发双倍事件
    const dojo = createGameState(undefined, 12);
    startTrainingDojo(dojo, 'haru');
    expect(triggerDoubleArenaEvent(dojo, 'can_airdrop', 'golden_catnip')).toBe(false);

    const state = createGameState(undefined, 88);
    selectStartMode(state, 'endless');
    startNewGame(state, 'haru');
    state.wave = 6;
    state.waveState = 'fighting';
    // 保留远处敌人防止提前清波
    state.enemies = [spawnEnemy(state, 'yarn', { x: 430, y: 85 })];

    const scoreBefore = state.score;
    const cansBefore = state.meta.cans;
    expect(triggerDoubleArenaEvent(state, 'can_airdrop', 'clockwork_patrol')).toBe(true);
    expect(state.arenaEvent.isDoubleEvent).toBe(true);
    expect(state.arenaEvent.doubleEventCount).toBe(1);
    expect(state.arenaEvent.patrolTotal).toBeGreaterThanOrEqual(4);
    expect(state.bannerText).toContain('双倍事件彩蛋');
    expect(state.audioEvents.some((e) => e.type === 'double_event')).toBe(true);

    // 玩家提前全歼巡逻队 → 副槽仍应独立领取截击奖并清空，但主槽空投雨仍继续
    state.enemies = state.enemies.filter((e) => !state.arenaEvent.patrolEnemyIds.includes(e.id));
    tickGame(state, createEmptyInput(), DT);
    expect(state.arenaEvent.activeId).toBe('can_airdrop');
    expect(state.arenaEvent.secondaryActiveId).toBeNull();
    expect(state.score - scoreBefore).toBe(EVENT_PATROL_CLEAR_SCORE);
    expect(state.meta.cans - cansBefore).toBe(EVENT_PATROL_CLEAR_CANS);

    // 推进 9 秒直到空投雨也全部完成，触发「双倍彩蛋圆满!」额外奖励
    const scoreMid = state.score;
    const cansMid = state.meta.cans;
    for (let i = 0; i < 540; i++) {
      state.player.x = 42;
      state.player.y = 225;
      state.enemies[0].x = 430;
      state.enemies[0].y = 85;
      state.enemies[0].behavior = 'chase';
      tickGame(state, createEmptyInput(), DT);
    }
    expect(state.arenaEvent.activeId).toBeNull();
    expect(state.arenaEvent.secondaryActiveId).toBeNull();
    expect(state.arenaEvent.isDoubleEvent).toBe(false);
    expect(state.score - scoreMid).toBe(EVENT_DOUBLE_CLEAR_SCORE);
    expect(state.meta.cans - cansMid).toBe(
      EVENT_DOUBLE_CLEAR_CANS +
        ACHIEVEMENT_DEFS.wave_3_guard.rewardCans +
        ACHIEVEMENT_DEFS.double_event_lucky.rewardCans,
    );
    expect(state.meta.stats.totalDoubleEventsTriggered).toBe(1);
    expect(state.meta.stats.totalDoubleEventsCompleted).toBe(1);
    expect(state.meta.achievements.double_event_lucky).toBe(true);
    expect(state.meta.unlockedToybox).toContain('double_egg_capsule');
    expect(isPolaroidFrameUnlocked(state.meta, 'double_egg')).toBe(true);

    // 巡逻队若超时，仅使额外双倍奖金失格，不影响主槽空投雨正常结束
    const failState = createGameState(undefined, 91);
    selectStartMode(failState, 'endless');
    startNewGame(failState, 'chuyi');
    failState.wave = 6;
    failState.waveState = 'fighting';
    failState.enemies = [spawnEnemy(failState, 'yarn', { x: 430, y: 85 })];
    resetArenaEventForWave(failState.arenaEvent, 6, 'endless');
    expect(triggerDoubleArenaEvent(failState, 'clockwork_patrol', 'golden_catnip')).toBe(true);
    // 让巡逻队直接超时（把主槽计时拉至极短，副槽仍剩 1s 验证副槽提升至主槽！）
    failState.arenaEvent.timer = 0.01;
    failState.arenaEvent.secondaryTimer = 1.0;
    tickGame(failState, createEmptyInput(), DT);
    expect(failState.arenaEvent.activeId).toBe('golden_catnip');
    expect(failState.arenaEvent.secondaryActiveId).toBeNull();
    expect(failState.arenaEvent.doubleBonusEligible).toBe(false);
    expect(failState.meta.stats.totalDoubleEventsTriggered).toBe(1);
    expect(failState.meta.stats.totalDoubleEventsCompleted).toBe(0);
    expect(failState.meta.achievements.double_event_lucky).toBe(false);
    expect(failState.meta.unlockedToybox).not.toContain('double_egg_capsule');
  });
});

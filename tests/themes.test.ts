import { describe, expect, it } from 'vitest';
import {
  ARENA_THEME_ORDER,
  ARENA_THEMES,
  getThemeForWave,
  THEME_TRANSITION_DURATION,
} from '../src/game/arena';
import {
  chooseUpgrade,
  createEmptyInput,
  createGameState,
  returnToTitle,
  selectStartTheme,
  startNewGame,
  tickGame,
} from '../src/game/simulation';

/** 推进游戏世界指定秒数 */
function advance(state: ReturnType<typeof createGameState>, seconds: number): void {
  const steps = Math.round(seconds * 60);
  for (let i = 0; i < steps; i++) {
    tickGame(state, createEmptyInput(), 1 / 60);
  }
}

describe('场景主题切换（午后客厅 → 暮光阳台 → 深夜书房 → 暖阳温室 → 雨夜咖啡 → 晴雪温泉）', () => {
  it('六套场景主题元数据齐全且无空字段', () => {
    expect(ARENA_THEME_ORDER).toEqual(['living', 'balcony', 'study', 'greenhouse', 'cafe', 'onsen']);
    for (const id of ARENA_THEME_ORDER) {
      const def = ARENA_THEMES[id];
      expect(def.id).toBe(id);
      expect(def.name.length).toBeGreaterThan(0);
      expect(def.shortName.length).toBeGreaterThan(0);
      expect(def.frameBg).toMatch(/^#/);
      expect(def.transitionRgb.length).toBeGreaterThan(0);
    }
  });

  it('每 5 波按顺序切换并支持从任意开局场景循环', () => {
    expect(getThemeForWave(1, 'living')).toBe('living');
    expect(getThemeForWave(5, 'living')).toBe('living');
    expect(getThemeForWave(6, 'living')).toBe('balcony');
    expect(getThemeForWave(10, 'living')).toBe('balcony');
    expect(getThemeForWave(11, 'living')).toBe('study');
    expect(getThemeForWave(15, 'living')).toBe('study');
    expect(getThemeForWave(16, 'living')).toBe('greenhouse');
    expect(getThemeForWave(20, 'living')).toBe('greenhouse');
    expect(getThemeForWave(21, 'living')).toBe('cafe');
    expect(getThemeForWave(25, 'living')).toBe('cafe');
    expect(getThemeForWave(26, 'living')).toBe('onsen');
    expect(getThemeForWave(30, 'living')).toBe('onsen');
    expect(getThemeForWave(31, 'living')).toBe('living');

    // 从深夜书房开局也会正确循环至暖阳温室 → 雨夜咖啡 → 晴雪温泉 → 午后客厅 → 暮光阳台
    expect(getThemeForWave(1, 'study')).toBe('study');
    expect(getThemeForWave(6, 'study')).toBe('greenhouse');
    expect(getThemeForWave(11, 'study')).toBe('cafe');
    expect(getThemeForWave(16, 'study')).toBe('onsen');
    expect(getThemeForWave(21, 'study')).toBe('living');
    expect(getThemeForWave(26, 'study')).toBe('balcony');
    expect(getThemeForWave(0, 'balcony')).toBe('balcony');
  });

  it('标题界面切换开局场景会实时同步并在开局/返回时保留', () => {
    const state = createGameState(undefined, 77);
    selectStartTheme(state, 'study');
    expect(state.selectedStartTheme).toBe('study');
    expect(state.arenaTheme).toBe('study');
    expect(state.themeTransitionTimer).toBe(0);
    expect(state.audioEvents.some((e) => e.type === 'select')).toBe(true);

    startNewGame(state, 'chuyi');
    expect(state.arenaTheme).toBe('study');
    expect(state.bannerText).toContain('深夜书房');

    state.arenaTheme = 'living';
    state.themeTransitionTimer = 0.4;
    returnToTitle(state);
    expect(state.arenaTheme).toBe('study');
    expect(state.themeTransitionTimer).toBe(0);
  });

  it('第 5 波清怪选卡后进入第 6 波自动切换至暮光阳台并播放过渡幕布与音效', () => {
    const state = createGameState(undefined, 88);
    startNewGame(state, 'haru');
    state.wave = 5;
    state.arenaTheme = 'living';
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.enemies = [];
    state.audioEvents = [];

    // 推进结算并弹出三选一强化卡片
    advance(state, 1.5);
    expect(state.phase).toBe('upgrade');
    expect(state.upgradeChoices.length).toBeGreaterThan(0);

    const picked = chooseUpgrade(state, state.upgradeChoices[0]);
    expect(picked).toBe(true);
    expect(state.wave).toBe(6);
    expect(state.arenaTheme).toBe('balcony');
    expect(state.themeTransitionTimer).toBeCloseTo(THEME_TRANSITION_DURATION, 4);
    expect(state.bannerText).toBe('暮光阳台 · WAVE 6');
    expect(state.audioEvents.some((e) => e.type === 'scene_shift')).toBe(true);

    // 幕布计时器随 tick 平滑衰减至 0 且不会变为负数
    advance(state, 1.0);
    expect(state.themeTransitionTimer).toBe(0);
  });

  it('第 10 波清怪选卡后进入第 11 波自动切换至深夜书房', () => {
    const state = createGameState(undefined, 99);
    startNewGame(state, 'chuyi');
    state.wave = 10;
    state.arenaTheme = 'balcony';
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.enemies = [];
    state.audioEvents = [];

    advance(state, 1.5);
    expect(state.phase).toBe('upgrade');
    expect(chooseUpgrade(state, state.upgradeChoices[0])).toBe(true);
    expect(state.wave).toBe(11);
    expect(state.arenaTheme).toBe('study');
    expect(state.bannerText).toBe('深夜书房 · WAVE 11');
    expect(state.audioEvents.some((e) => e.type === 'scene_shift')).toBe(true);
  });

  it('第 15 波清怪选卡后进入第 16 波自动切换至暖阳温室并播放过渡幕布与音效', () => {
    const state = createGameState(undefined, 108);
    startNewGame(state, 'haru');
    state.wave = 15;
    state.arenaTheme = 'study';
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.enemies = [];
    state.audioEvents = [];

    advance(state, 1.5);
    expect(state.phase).toBe('upgrade');
    expect(chooseUpgrade(state, state.upgradeChoices[0])).toBe(true);
    expect(state.wave).toBe(16);
    expect(state.arenaTheme).toBe('greenhouse');
    expect(state.themeTransitionTimer).toBeCloseTo(THEME_TRANSITION_DURATION, 4);
    expect(state.bannerText).toBe('暖阳温室 · WAVE 16');
    expect(state.audioEvents.some((e) => e.type === 'scene_shift')).toBe(true);
    expect(state.meta.stats.visitedThemes).toContain('greenhouse');
  });

  it('第 20 波清怪选卡后进入第 21 波自动切换至雨夜咖啡并播放过渡幕布与音效', () => {
    const state = createGameState(undefined, 121);
    startNewGame(state, 'chuyi');
    state.wave = 20;
    state.arenaTheme = 'greenhouse';
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.enemies = [];
    state.audioEvents = [];

    advance(state, 1.5);
    expect(state.phase).toBe('upgrade');
    expect(chooseUpgrade(state, state.upgradeChoices[0])).toBe(true);
    expect(state.wave).toBe(21);
    expect(state.arenaTheme).toBe('cafe');
    expect(state.themeTransitionTimer).toBeCloseTo(THEME_TRANSITION_DURATION, 4);
    expect(state.bannerText).toBe('雨夜咖啡 · WAVE 21');
    expect(state.audioEvents.some((e) => e.type === 'scene_shift')).toBe(true);
    expect(state.meta.stats.visitedThemes).toContain('cafe');
  });

  it('第 25 波清怪选卡后进入第 26 波自动切换至晴雪温泉并播放过渡幕布与音效', () => {
    const state = createGameState(undefined, 136);
    startNewGame(state, 'haru');
    state.wave = 25;
    state.arenaTheme = 'cafe';
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.enemies = [];
    state.audioEvents = [];

    advance(state, 1.5);
    expect(state.phase).toBe('upgrade');
    expect(chooseUpgrade(state, state.upgradeChoices[0])).toBe(true);
    expect(state.wave).toBe(26);
    expect(state.arenaTheme).toBe('onsen');
    expect(state.themeTransitionTimer).toBeCloseTo(THEME_TRANSITION_DURATION, 4);
    expect(state.bannerText).toBe('晴雪温泉 · WAVE 26');
    expect(state.audioEvents.some((e) => e.type === 'scene_shift')).toBe(true);
    expect(state.meta.stats.visitedThemes).toContain('onsen');
  });
});

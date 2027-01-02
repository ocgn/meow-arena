import { describe, expect, it } from 'vitest';
import {
  createDefaultAccessibilitySettings,
  getAccessibilitySignature,
  normalizeAccessibilitySettings,
} from '../src/game/settings';
import {
  advanceSkitState,
  createInitialSkitState,
  getSkitCurrentLine,
  getSkitDomSignature,
  getSkitHitZone,
  getSkitVisibleText,
  selectBossKoSkitScript,
  selectIntroSkitScript,
  selectVictorySkitScript,
  SKIT_BOX_RECT,
  SKIT_SCRIPTS,
  SKIT_SKIP_RECT,
  skipSkitState,
  startSkit,
  stepSkit,
} from '../src/game/skit';
import {
  advanceSkit,
  createEmptyInput,
  createGameState,
  replayVictorySkit,
  returnToTitle,
  selectStartMode,
  selectStartTheme,
  setCoopEnabled,
  setSkitsEnabled,
  skipSkit,
  spawnEnemy,
  startNewGame,
  startTrainingDojo,
  tickGame,
} from '../src/game/simulation';

describe('双猫像素对话气泡小剧场（v0.33）', () => {
  it('全部剧本均不超过 18 字且包含 Haru / Chuyi 完整对白与正确触发标签', () => {
    const scripts = Object.values(SKIT_SCRIPTS);
    expect(scripts.length).toBeGreaterThanOrEqual(16);
    for (const script of scripts) {
      expect(script.lines.length).toBeGreaterThanOrEqual(2);
      for (const line of script.lines) {
        expect(line.text.length).toBeGreaterThanOrEqual(6);
        expect(line.text.length).toBeLessThanOrEqual(18);
        expect(['haru', 'chuyi']).toContain(line.speaker);
      }
    }

    expect(selectIntroSkitScript('endless', 'living', false, 'haru').id).toBe('intro_living_1');
    expect(selectIntroSkitScript('endless', 'living', false, 'chuyi').id).toBe('intro_living_2');
    expect(selectIntroSkitScript('endless', 'balcony', false, 'haru').id).toBe('intro_balcony');
    expect(selectIntroSkitScript('endless', 'study', false, 'haru').id).toBe('intro_study');
    expect(selectIntroSkitScript('endless', 'greenhouse', false, 'haru').id).toBe('intro_greenhouse');
    expect(selectIntroSkitScript('endless', 'cafe', false, 'haru').id).toBe('intro_cafe');
    expect(selectIntroSkitScript('endless', 'onsen', false, 'haru').id).toBe('intro_onsen');
    expect(selectIntroSkitScript('boss_rush', 'living', false, 'haru').id).toBe('intro_boss_rush');
    expect(selectIntroSkitScript('endless', 'living', true, 'haru').id).toBe('intro_coop');

    expect(selectBossKoSkitScript('boss_robovac').id).toBe('boss_ko_robovac');
    expect(selectBossKoSkitScript('boss_vacuum_golem').id).toBe('boss_ko_golem');
    expect(selectBossKoSkitScript('boss_mecha_hound').id).toBe('boss_ko_hound');
    expect(selectBossKoSkitScript('boss_nighthawk_drone').id).toBe('boss_ko_nighthawk');

    expect(selectVictorySkitScript('sprint10', { flawless: true, balancedDuo: false }).id).toBe('victory_flawless');
    expect(selectVictorySkitScript('boss_rush', { flawless: false, balancedDuo: false }).id).toBe('victory_boss_rush');
    expect(selectVictorySkitScript('daily', { flawless: false, balancedDuo: false }).id).toBe('victory_daily');
    expect(selectVictorySkitScript('sprint10', { flawless: false, balancedDuo: true }).id).toBe('victory_balanced');
    expect(selectVictorySkitScript('sprint10', { flawless: false, balancedDuo: false }).id).toBe('victory_sprint10');
  });

  it('打字机推进、语音气泡回调、手动补全/翻页、跳过与命中热区准确无误', () => {
    const skit = createInitialSkitState(true);
    expect(startSkit(skit, SKIT_SCRIPTS.intro_living_1)).toBe(true);
    const blips: string[] = [];
    for (let i = 0; i < 40; i++) {
      stepSkit(skit, 1 / 30, (speaker) => blips.push(speaker));
    }
    const line1 = getSkitCurrentLine(skit)!;
    expect(getSkitVisibleText(skit)).toBe(line1.text);
    expect(blips.length).toBeGreaterThan(0);
    expect(blips.every((s) => s === 'haru')).toBe(true);

    // 停留在第一句期间推进足够时间后自动翻至第二句
    stepSkit(skit, 3.0);
    expect(skit.lineIndex).toBe(1);
    expect(getSkitCurrentLine(skit)?.speaker).toBe('chuyi');

    // 手动推进在打字中优先补全整句，再推一次关闭剧场
    const sigBefore = getSkitDomSignature(skit);
    expect(advanceSkitState(skit)).toBe('revealed');
    expect(getSkitDomSignature(skit)).not.toBe(sigBefore);
    expect(advanceSkitState(skit)).toBe('closed');
    expect(skit.active).toBe(false);

    // 关闭开关时不自动弹出，强制重播仍可开启
    skit.enabled = false;
    expect(startSkit(skit, SKIT_SCRIPTS.victory_boss_rush)).toBe(false);
    expect(startSkit(skit, SKIT_SCRIPTS.victory_boss_rush, true)).toBe(true);
    expect(skit.lastVictoryScriptId).toBe('victory_boss_rush');
    expect(skipSkitState(skit)).toBe(true);
    expect(skit.active).toBe(false);

    // 热区检测：跳过按钮优先于整框推进，框外返回 null
    expect(getSkitHitZone(SKIT_SKIP_RECT.x + 5, SKIT_SKIP_RECT.y + 4)).toBe('skip');
    expect(getSkitHitZone(SKIT_BOX_RECT.x + 20, SKIT_BOX_RECT.y + 10)).toBe('advance');
    expect(getSkitHitZone(10, 10)).toBeNull();
  });

  it('无障碍设置 showSkits 默认开启、兼容旧档归一化并纳入配置变更签名', () => {
    const def = createDefaultAccessibilitySettings();
    expect(def.showSkits).toBe(true);
    const legacy = normalizeAccessibilitySettings({ reduceFlash: true });
    expect(legacy.showSkits).toBe(true);
    const disabled = normalizeAccessibilitySettings({ ...def, showSkits: false });
    expect(disabled.showSkits).toBe(false);
    expect(getAccessibilitySignature(disabled)).not.toBe(getAccessibilitySignature(def));
  });

  it('模拟层开局、不阻塞波次、不耗随机流、道场静默及 Boss 击破/跳过全链路打通', () => {
    const state = createGameState(undefined, 33001);
    selectStartTheme(state, 'greenhouse');
    startNewGame(state, 'haru');
    const rngAfterStart = state.rngState;
    expect(state.skit.active).toBe(true);
    expect(state.skit.scriptId).toBe('intro_greenhouse');

    // 小剧场不阻塞开场进入 fighting，且与关闭小剧场的同种子对局 rngState 逐位一致
    const stateOff = createGameState(undefined, 33001);
    selectStartTheme(stateOff, 'greenhouse');
    setSkitsEnabled(stateOff, false);
    startNewGame(stateOff, 'haru');
    expect(state.rngState).toBe(rngAfterStart);
    expect(stateOff.rngState).toBe(rngAfterStart);

    for (let i = 0; i < 80; i++) {
      tickGame(state, createEmptyInput(), 1 / 60);
      tickGame(stateOff, createEmptyInput(), 1 / 60);
    }
    expect(state.waveState).toBe('fighting');
    expect(state.rngState).toBe(stateOff.rngState);
    expect(state.audioEvents.some((e) => e.type === 'skit_blip_haru' || e.type === 'skit_blip_chuyi')).toBe(true);

    // 跳过与推进接口
    expect(skipSkit(state)).toBe(true);
    expect(state.skit.active).toBe(false);

    // 击破 Boss 触发专属吐槽剧本，并在升级界面持续可推进
    state.pendingSpawns = [];
    state.enemies = [];
    const boss = spawnEnemy(state, 'boss_nighthawk_drone', { x: state.player.x + 26, y: state.player.y });
    boss.hp = 1;
    state.player.roster.haru.energy = state.player.roster.haru.maxEnergy;
    tickGame(state, { ...createEmptyInput(), ultPressed: true }, 1 / 60);
    for (let i = 0; i < 16; i++) {
      tickGame(state, createEmptyInput(), 1 / 60);
    }
    expect(state.skit.active).toBe(true);
    expect(state.skit.scriptId).toBe('boss_ko_nighthawk');
    expect(advanceSkit(state)).toBe('revealed');

    // 双人开局触发 coop 剧本
    setCoopEnabled(state, true);
    selectStartMode(state, 'endless');
    startNewGame(state);
    expect(state.skit.scriptId).toBe('intro_coop');

    // 全局关闭后不再触发，道场与返回标题均清空当前气泡
    setSkitsEnabled(state, false);
    expect(state.skit.active).toBe(false);
    startNewGame(state);
    expect(state.skit.active).toBe(false);

    setSkitsEnabled(state, true);
    startTrainingDojo(state, 'haru');
    expect(state.skit.active).toBe(false);
    returnToTitle(state);
    expect(state.skit.active).toBe(false);
  });

  it('Boss 连战五冠凯旋触发专属 victory 小剧场并支持重播', () => {
    const state = createGameState(undefined, 33009);
    selectStartMode(state, 'boss_rush');
    startNewGame(state, 'haru');
    // 推进至终局第 5 波击破 E-X
    state.wave = 5;
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.enemies = [];
    const boss = spawnEnemy(state, 'boss_espresso_titan', { x: state.player.x + 24, y: state.player.y });
    boss.hp = 1;
    state.player.roster.haru.energy = state.player.roster.haru.maxEnergy;
    tickGame(state, { ...createEmptyInput(), ultPressed: true }, 1 / 60);
    for (let i = 0; i < 140; i++) {
      tickGame(state, createEmptyInput(), 1 / 60);
    }
    expect(state.phase).toBe('gameover');
    expect(state.victory).toBe(true);
    expect(state.skit.active).toBe(true);
    expect(state.skit.trigger).toBe('victory');
    const victoryId = state.skit.lastVictoryScriptId;
    expect(victoryId).toBeTruthy();

    // 跳过后即便关闭开关也可通过重看按钮再次观看
    skipSkit(state);
    expect(state.skit.active).toBe(false);
    setSkitsEnabled(state, false);
    expect(replayVictorySkit(state)).toBe(true);
    expect(state.skit.active).toBe(true);
    expect(state.skit.scriptId).toBe(victoryId);
  });
});

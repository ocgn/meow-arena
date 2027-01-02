import { describe, expect, it } from 'vitest';
import { createEmptyBossCodex } from '../src/game/codex';
import { SKIT_SCRIPTS } from '../src/game/skit';
import {
  buildSkitPlaylist,
  countSeenSkits,
  createEmptySkitCodex,
  filterSkitCodexIds,
  formatSkitCodexSummary,
  getSkitCodexSignature,
  getSkitDialogueStats,
  getSkitMoodBadge,
  isSkitSeen,
  normalizeSkitCodex,
  recordSkitSeen,
  SKIT_CODEX_DEFS,
  SKIT_CODEX_ORDER,
  syncSkitCodexFromProgress,
} from '../src/game/skit-codex';
import {
  createEmptyInput,
  createGameState,
  selectStartMode,
  selectStartTheme,
  setSkitsEnabled,
  spawnEnemy,
  startCustomRoom,
  startNewGame,
  startTrainingDojo,
  syncGameSkitCodex,
  tickGame,
} from '../src/game/simulation';
import { createDefaultCustomRoomConfig } from '../src/game/custom-room';

describe('双猫羁绊剧情图鉴（v0.48）', () => {
  it('元数据清单与 SKIT_SCRIPTS 严格 1:1 对齐（开场 10 / Boss 5 / 凯旋 5）', () => {
    const scriptKeys = Object.keys(SKIT_SCRIPTS).sort();
    const orderSorted = [...SKIT_CODEX_ORDER].sort();
    expect(SKIT_CODEX_ORDER.length).toBe(20);
    expect(orderSorted).toEqual(scriptKeys);
    expect(filterSkitCodexIds('intro').length).toBe(10);
    expect(filterSkitCodexIds('boss_ko').length).toBe(5);
    expect(filterSkitCodexIds('victory').length).toBe(5);
    expect(filterSkitCodexIds('all').length).toBe(20);

    for (const id of SKIT_CODEX_ORDER) {
      const def = SKIT_CODEX_DEFS[id];
      expect(def).toBeDefined();
      expect(def.id).toBe(id);
      expect(def.trigger).toBe(SKIT_SCRIPTS[id].trigger);
      expect(def.title.length).toBeGreaterThanOrEqual(4);
      expect(def.tagLabel.length).toBeGreaterThanOrEqual(2);
      expect(def.unlockHint.length).toBeGreaterThanOrEqual(4);
    }

    const stats = getSkitDialogueStats();
    expect(stats.totalLines).toBe(stats.haruLines + stats.chuyiLines);
    expect(stats.haruLines).toBeGreaterThan(0);
    expect(stats.chuyiLines).toBeGreaterThan(0);

    expect(getSkitMoodBadge('roar').symbol).toBe('吼!');
    expect(getSkitMoodBadge('happy').symbol).toBe('♥');
    expect(getSkitMoodBadge('calm').label).toBe('沉稳');
  });

  it('规范化去重、非法过滤、幂等收录与分类连播列表正确无误', () => {
    const codex = normalizeSkitCodex({
      seenIds: ['victory_sprint10', 'bad_id', 'intro_living_1', 'intro_living_1', 'boss_ko_espresso'],
    });
    expect(codex.seenIds).toEqual(['intro_living_1', 'boss_ko_espresso', 'victory_sprint10']);

    expect(recordSkitSeen(codex, 'unknown_script')).toBe(false);
    expect(recordSkitSeen(codex, 'intro_living_1')).toBe(false);
    expect(recordSkitSeen(codex, 'intro_cafe')).toBe(true);
    expect(isSkitSeen(codex, 'intro_cafe')).toBe(true);
    expect(countSeenSkits(codex, 'all')).toBe(4);
    expect(countSeenSkits(codex, 'intro')).toBe(2);
    expect(countSeenSkits(codex, 'boss_ko')).toBe(1);
    expect(countSeenSkits(codex, 'victory')).toBe(1);
    expect(buildSkitPlaylist(codex, 'intro')).toEqual(['intro_living_1', 'intro_cafe']);
    expect(getSkitCodexSignature(codex)).toBe(codex.seenIds.join(','));

    const summary = formatSkitCodexSummary(codex);
    expect(summary.seen).toBe(4);
    expect(summary.total).toBe(20);
    expect(summary.pct).toBe(20);
    expect(summary.isComplete).toBe(false);

    // 坏数据回退为空对象
    expect(normalizeSkitCodex(null).seenIds).toEqual([]);
  });

  it('老存档静默补发仅解锁已达成过的主题/Boss/胜利剧目，绝不剧透未体验条目', () => {
    const codex = createEmptySkitCodex();
    const bossCodex = createEmptyBossCodex();
    bossCodex.boss_robovac.defeated = true;
    bossCodex.boss_espresso_titan.defeated = true;

    const added = syncSkitCodexFromProgress(codex, {
      visitedThemes: ['living', 'balcony', 'cafe'],
      bossCodex,
      sprint10Clears: 1,
      bossRushClears: 0,
      dailyClears: 2,
      totalFlawlessClears: 0,
      totalBalancedDuoRuns: 1,
    });

    expect(added).toContain('intro_balcony');
    expect(added).toContain('intro_cafe');
    expect(added).toContain('boss_ko_robovac');
    expect(added).toContain('boss_ko_espresso');
    expect(added).toContain('victory_sprint10');
    expect(added).toContain('intro_daily');
    expect(added).toContain('victory_daily');
    expect(added).toContain('victory_balanced');

    // 未达成条目严格保持未解锁
    expect(isSkitSeen(codex, 'intro_study')).toBe(false);
    expect(isSkitSeen(codex, 'boss_ko_golem')).toBe(false);
    expect(isSkitSeen(codex, 'victory_boss_rush')).toBe(false);
    expect(isSkitSeen(codex, 'victory_flawless')).toBe(false);

    // 再次同步幂等无重复
    expect(
      syncSkitCodexFromProgress(codex, {
        visitedThemes: ['living', 'balcony', 'cafe'],
        bossCodex,
        sprint10Clears: 1,
        bossRushClears: 0,
        dailyClears: 2,
        totalFlawlessClears: 0,
        totalBalancedDuoRuns: 1,
      }),
    ).toEqual([]);
  });

  it('模拟层真实流程自动收录（含关闭气泡静默收录），沙盒模式严格零污染隔离', () => {
    const state = createGameState(undefined, 46001);
    expect(state.skitCodex.seenIds).toEqual([]);

    // 即使全局关闭气泡弹窗，开局仍静默收录对应开场剧目
    setSkitsEnabled(state, false);
    selectStartTheme(state, 'cafe');
    startNewGame(state, 'chuyi');
    expect(state.skit.active).toBe(false);
    expect(isSkitSeen(state.skitCodex, 'intro_cafe')).toBe(true);

    // 击破 Boss 自动收录对应吐槽剧场
    setSkitsEnabled(state, true);
    state.pendingSpawns = [];
    state.enemies = [];
    const boss = spawnEnemy(state, 'boss_espresso_titan', {
      x: state.player.x + 24,
      y: state.player.y,
    });
    boss.hp = 1;
    state.player.roster.chuyi.energy = state.player.roster.chuyi.maxEnergy;
    tickGame(state, { ...createEmptyInput(), ultPressed: true }, 1 / 60);
    for (let i = 0; i < 16; i++) {
      tickGame(state, createEmptyInput(), 1 / 60);
    }
    expect(isSkitSeen(state.skitCodex, 'boss_ko_espresso')).toBe(true);

    // Boss 连战通关自动收录凯旋剧场
    selectStartMode(state, 'boss_rush');
    startNewGame(state, 'haru');
    expect(isSkitSeen(state.skitCodex, 'intro_boss_rush')).toBe(true);
    state.wave = 5;
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.enemies = [];
    const finalBoss = spawnEnemy(state, 'boss_espresso_titan', {
      x: state.player.x + 24,
      y: state.player.y,
    });
    finalBoss.hp = 1;
    state.player.roster.haru.energy = state.player.roster.haru.maxEnergy;
    tickGame(state, { ...createEmptyInput(), ultPressed: true }, 1 / 60);
    for (let i = 0; i < 140; i++) {
      tickGame(state, createEmptyInput(), 1 / 60);
    }
    expect(state.victory).toBe(true);
    expect(countSeenSkits(state.skitCodex, 'victory')).toBeGreaterThanOrEqual(1);

    // 沙盒隔离：自定义挑战房与训练道场绝不新增任何剧情图鉴记录
    const countBeforeSandbox = state.skitCodex.seenIds.length;
    const customCfg = createDefaultCustomRoomConfig();
    customCfg.theme = 'study';
    customCfg.startWave = 1;
    customCfg.bosses = ['boss_mecha_hound'];
    startCustomRoom(state, customCfg, 'haru');
    expect(state.skitCodex.seenIds.length).toBe(countBeforeSandbox);
    expect(isSkitSeen(state.skitCodex, 'intro_study')).toBe(false);

    startTrainingDojo(state, 'chuyi');
    expect(state.skitCodex.seenIds.length).toBe(countBeforeSandbox);

    // 通过 syncGameSkitCodex 验证状态便捷包装函数
    state.meta.stats.visitedThemes.push('study');
    expect(syncGameSkitCodex(state)).toContain('intro_study');
  });
});

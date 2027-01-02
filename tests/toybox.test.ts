import { describe, expect, it } from 'vitest';
import {
  createEmptyMetaProgress,
  getMetaSignature,
  normalizeMetaProgress,
} from '../src/game/meta';
import {
  buildBattleReport,
  createBattleHistoryEntry,
  normalizeBattleHistory,
} from '../src/game/modes';
import {
  buildPolaroidFromHistory,
  buildPolaroidFromState,
} from '../src/game/polaroid';
import {
  autoFillToyboxDisplay,
  clearToyboxDisplay,
  createGameState,
  startNewGame,
  startTrainingDojo,
  syncToyboxFromProgress,
  tickGame,
  toggleToyboxDisplay,
  triggerArenaEvent,
} from '../src/game/simulation';
import {
  countUnlockedToybox,
  evaluateToyboxUnlocks,
  formatToyboxSummary,
  MAX_DISPLAYED_TOYBOX,
  normalizeDisplayedToybox,
  normalizeToyboxList,
  pickAutoDisplayToybox,
  TOYBOX_DEFS,
  TOYBOX_ORDER,
  toggleToyboxDisplayList,
} from '../src/game/toybox';
import { createEmptyInput } from '../src/game/simulation';

describe('喵星玩具箱纯逻辑与存档兼容', () => {
  it('14 件纪念品定义完整且旧档/脏数据安全归一化', () => {
    expect(TOYBOX_ORDER).toHaveLength(14);
    const seenIdx = new Set<number>();
    for (const id of TOYBOX_ORDER) {
      const def = TOYBOX_DEFS[id];
      expect(def.id).toBe(id);
      expect(def.name.length).toBeGreaterThan(0);
      expect(seenIdx.has(def.iconIndex)).toBe(false);
      seenIdx.add(def.iconIndex);
    }
    expect(TOYBOX_DEFS.steam_pitcher.iconIndex).toBe(8);
    expect(TOYBOX_DEFS.five_crown_cup.iconIndex).toBe(9);
    expect(TOYBOX_DEFS.yuzu_onsen_bucket.iconIndex).toBe(10);
    expect(TOYBOX_DEFS.legend_paw_bell.iconIndex).toBe(11);
    expect(TOYBOX_DEFS.tour_compass.iconIndex).toBe(12);
    expect(TOYBOX_DEFS.double_egg_capsule.iconIndex).toBe(13);

    expect(normalizeToyboxList(['five_crown_cup', 'star_feather', 'invalid', 'yarn_wand', 'star_feather'])).toEqual([
      'yarn_wand',
      'star_feather',
      'five_crown_cup',
    ]);
    expect(
      normalizeDisplayedToybox(
        ['yarn_wand', 'turbo_wheel', 'star_feather', 'catnip_jar', 'bad_id'],
        ['yarn_wand', 'star_feather', 'catnip_jar'],
      ),
    ).toEqual(['yarn_wand', 'star_feather', 'catnip_jar']);

    const empty = createEmptyMetaProgress();
    const migrated = normalizeMetaProgress({ cans: 12, stats: { totalKills: 5 } as typeof empty.stats });
    expect(migrated.unlockedToybox).toEqual([]);
    expect(migrated.displayedToybox).toEqual([]);
    expect(migrated.stats.totalEventsCompleted).toBe(0);
    expect(migrated.stats.totalPatrolClears).toBe(0);
    expect(migrated.stats.totalCatnipEvents).toBe(0);
    expect(migrated.stats.totalTourCompletes).toBe(0);
    expect(migrated.stats.totalDoubleEventsTriggered).toBe(0);
    expect(migrated.stats.totalDoubleEventsCompleted).toBe(0);
    expect(migrated.polaroidFrame).toBe('classic');
    expect(migrated.polaroidStickers).toBe(true);
  });

  it('陈列架支持最多 3 件叠放、摘下、顶替与按稀有度自动陈列', () => {
    const unlocked = ['yarn_wand', 'windup_fish', 'turbo_wheel', 'star_feather', 'dawn_music_box'] as const;
    // 未解锁项直接忽略
    expect(toggleToyboxDisplayList([], unlocked, 'tesla_bell')).toEqual({ next: [], action: 'ignored' });

    const r1 = toggleToyboxDisplayList([], unlocked, 'yarn_wand');
    const r2 = toggleToyboxDisplayList(r1.next, unlocked, 'windup_fish');
    const r3 = toggleToyboxDisplayList(r2.next, unlocked, 'turbo_wheel');
    expect(r3.next).toEqual(['yarn_wand', 'windup_fish', 'turbo_wheel']);
    expect(r3.next).toHaveLength(MAX_DISPLAYED_TOYBOX);

    // 第 4 件平滑顶替最早放置的 yarn_wand
    const r4 = toggleToyboxDisplayList(r3.next, unlocked, 'star_feather');
    expect(r4.next).toEqual(['windup_fish', 'turbo_wheel', 'star_feather']);

    // 再点一次已陈列项可摘下
    const r5 = toggleToyboxDisplayList(r4.next, unlocked, 'turbo_wheel');
    expect(r5.next).toEqual(['windup_fish', 'star_feather']);

    // 自动陈列优先挑选金色稀有度
    expect(pickAutoDisplayToybox(unlocked)).toEqual(['star_feather', 'dawn_music_box', 'windup_fish']);
    expect(formatToyboxSummary(['star_feather', 'yarn_wand'])).toBe('星辉羽毛 / 毛线逗猫棒');
    expect(formatToyboxSummary([])).toBe('尚未陈列');
  });

  it('评估解锁幂等、老存档可静默补发并纳入存档签名', () => {
    const meta = createEmptyMetaProgress();
    const sig0 = getMetaSignature(meta);
    meta.enemyCodex.boss_robovac.defeated = true;
    meta.enemyCodex.boss_nighthawk_drone.defeated = true;

    const first = evaluateToyboxUnlocks(meta, { dailyClears: 2, dailyBestStreak: 2 });
    expect(first).toEqual(['turbo_wheel', 'star_feather', 'catnip_jar', 'dawn_music_box']);
    expect(countUnlockedToybox(meta)).toBe(4);
    expect(meta.displayedToybox).toEqual(['turbo_wheel', 'star_feather', 'catnip_jar']);
    expect(getMetaSignature(meta)).not.toBe(sig0);

    // 二次调用幂等不重复写入
    expect(evaluateToyboxUnlocks(meta, { dailyClears: 2, dailyBestStreak: 2 })).toEqual([]);
  });

  it('单独击破 E-X 仅解锁蒸汽拉花小铜壶，六位全破解锁五冠喵星杯并自动陈列置顶', () => {
    const soloMeta = createEmptyMetaProgress();
    soloMeta.enemyCodex.boss_espresso_titan.defeated = true;
    const soloUnlocked = evaluateToyboxUnlocks(soloMeta, { dailyClears: 0, dailyBestStreak: 0 });
    expect(soloUnlocked).toEqual(['steam_pitcher']);
    expect(soloMeta.unlockedToybox).not.toContain('five_crown_cup');

    // 集齐其余 5 位 Boss 后同时解锁其余纪念品与压轴五冠喵星杯
    soloMeta.enemyCodex.boss_robovac.defeated = true;
    soloMeta.enemyCodex.boss_vacuum_golem.defeated = true;
    soloMeta.enemyCodex.boss_mecha_hound.defeated = true;
    soloMeta.enemyCodex.boss_nighthawk_drone.defeated = true;
    soloMeta.enemyCodex.boss_onsen_tanuki.defeated = true;
    const restUnlocked = evaluateToyboxUnlocks(soloMeta, { dailyClears: 0, dailyBestStreak: 0 });
    expect(restUnlocked).toEqual([
      'turbo_wheel',
      'tesla_bell',
      'bone_whistle',
      'star_feather',
      'yuzu_onsen_bucket',
      'five_crown_cup',
    ]);
    expect(countUnlockedToybox(soloMeta)).toBe(7);

    // 高连击/取消拍达成解锁「传说节拍金铃」
    const comboUnlock = evaluateToyboxUnlocks(soloMeta, { dailyClears: 0, dailyBestStreak: 0, bestCombo: 40 });
    expect(comboUnlock).toEqual(['legend_paw_bell']);
    expect(countUnlockedToybox(soloMeta)).toBe(8);

    // 自动陈列最高稀有度时，六冠喵星杯优先置顶第 1 槽
    expect(pickAutoDisplayToybox(soloMeta.unlockedToybox)).toEqual([
      'five_crown_cup',
      'tesla_bell',
      'bone_whistle',
    ]);

    // 老存档静默补发六冠进度不写入 newToyboxUnlocks
    const legacyFiveMeta = createEmptyMetaProgress();
    legacyFiveMeta.enemyCodex.boss_robovac.defeated = true;
    legacyFiveMeta.enemyCodex.boss_vacuum_golem.defeated = true;
    legacyFiveMeta.enemyCodex.boss_mecha_hound.defeated = true;
    legacyFiveMeta.enemyCodex.boss_nighthawk_drone.defeated = true;
    legacyFiveMeta.enemyCodex.boss_espresso_titan.defeated = true;
    legacyFiveMeta.enemyCodex.boss_onsen_tanuki.defeated = true;
    const legacyState = createGameState(undefined, 777, undefined, legacyFiveMeta);
    const backfilled = syncToyboxFromProgress(legacyState);
    expect(backfilled).toContain('steam_pitcher');
    expect(backfilled).toContain('yuzu_onsen_bucket');
    expect(backfilled).toContain('five_crown_cup');
    expect(legacyState.newToyboxUnlocks).toEqual([]);

    // 巡礼与双倍彩蛋统计达标解锁两件新金色纪念品
    soloMeta.stats.totalTourCompletes = 1;
    soloMeta.stats.totalDoubleEventsCompleted = 1;
    const tourAndEgg = evaluateToyboxUnlocks(soloMeta, { dailyClears: 0, dailyBestStreak: 0 });
    expect(tourAndEgg).toEqual(['tour_compass', 'double_egg_capsule']);
    expect(countUnlockedToybox(soloMeta)).toBe(10);
  });
});

describe('模拟层玩具箱解锁触发、道场隔离与拍立得快照', () => {
  it('随机事件完成与巡逻队全歼解锁对应纪念品，且道场严禁解锁', () => {
    const state = createGameState(undefined, 2027);
    startNewGame(state, 'haru');
    state.wave = 3;
    state.waveState = 'fighting';

    // 黄金猫薄荷狂欢结束 -> 解锁毛线逗猫棒 + 黄金猫薄荷罐
    expect(triggerArenaEvent(state, 'golden_catnip')).toBe(true);
    state.arenaEvent.timer = 0.01;
    tickGame(state, createEmptyInput(), 0.05);
    expect(state.meta.stats.totalEventsCompleted).toBe(1);
    expect(state.meta.stats.totalCatnipEvents).toBe(1);
    expect(state.meta.unlockedToybox).toContain('yarn_wand');
    expect(state.meta.unlockedToybox).toContain('catnip_jar');
    expect(state.newToyboxUnlocks).toContain('yarn_wand');

    // 突袭发条巡逻队全部歼灭 -> 解锁发条小鱼
    expect(triggerArenaEvent(state, 'clockwork_patrol')).toBe(true);
    const patrolIds = new Set(state.arenaEvent.patrolEnemyIds);
    state.enemies = state.enemies.filter((e) => !patrolIds.has(e.id));
    tickGame(state, createEmptyInput(), 0.05);
    expect(state.meta.stats.totalPatrolClears).toBe(1);
    expect(state.meta.unlockedToybox).toContain('windup_fish');

    // 陈列切换 / 清空 / 自动陈列接口可用（上述 3 件已自动填满 3 槽）
    const before = [...state.meta.displayedToybox];
    expect(before).toHaveLength(3);
    expect(toggleToyboxDisplay(state, before[0])).toBe(true);
    expect(state.meta.displayedToybox).toHaveLength(2);
    expect(toggleToyboxDisplay(state, 'tesla_bell')).toBe(false); // 未解锁不可陈列
    clearToyboxDisplay(state);
    expect(state.meta.displayedToybox).toEqual([]);
    expect(autoFillToyboxDisplay(state)).toBe(true);
    expect(state.meta.displayedToybox).toHaveLength(3);

    // 招式训练道场严禁写入统计或解锁
    const dojoState = createGameState(undefined, 99);
    startTrainingDojo(dojoState, 'chuyi');
    expect(triggerArenaEvent(dojoState, 'golden_catnip')).toBe(false);
    expect(dojoState.meta.unlockedToybox).toEqual([]);
    expect(dojoState.meta.stats.totalEventsCompleted).toBe(0);
  });

  it('老存档静默补发不触发本局新解锁横幅，且战报与拍立得完整往返 displayedToybox', () => {
    const legacyMeta = createEmptyMetaProgress();
    legacyMeta.enemyCodex.boss_mecha_hound.defeated = true;
    const state = createGameState(undefined, 42, undefined, legacyMeta);
    const backfilled = syncToyboxFromProgress(state);
    expect(backfilled).toEqual(['bone_whistle']);
    expect(state.newToyboxUnlocks).toEqual([]);
    expect(state.meta.displayedToybox).toEqual(['bone_whistle']);

    startNewGame(state, 'chuyi');
    expect(state.newToyboxUnlocks).toEqual([]);

    const report = buildBattleReport(state);
    const entry = createBattleHistoryEntry(state, report, 7, 1735747200000);
    expect(entry.displayedToybox).toEqual(['bone_whistle']);

    const restored = normalizeBattleHistory([entry]);
    expect(restored[0].displayedToybox).toEqual(['bone_whistle']);

    const polaroidFromHistory = buildPolaroidFromHistory(restored[0], {
      nestDecor: 'default',
      equippedTitle: 'newcomer',
      displayedToybox: [],
    });
    expect(polaroidFromHistory.displayedToybox).toEqual(['bone_whistle']);

    // 旧版战报缺失 displayedToybox 时安全回退当前陈列架
    const legacyEntry = { ...restored[0] };
    delete legacyEntry.displayedToybox;
    const polaroidFallback = buildPolaroidFromHistory(legacyEntry, {
      nestDecor: 'default',
      equippedTitle: 'newcomer',
      displayedToybox: ['bone_whistle'],
    });
    expect(polaroidFallback.displayedToybox).toEqual(['bone_whistle']);

    const studioPolaroid = buildPolaroidFromState(state, 1735747200000);
    expect(studioPolaroid.displayedToybox).toEqual(['bone_whistle']);
  });
});

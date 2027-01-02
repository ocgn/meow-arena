import { describe, expect, it } from 'vitest';
import {
  buildPolaroidFromHistory,
  buildPolaroidFromState,
  formatAccessorySummary,
  formatFilmDateStamp,
  formatPolaroidDate,
  formatPolaroidFilename,
  getPolaroidStamp,
  isPolaroidFrameUnlocked,
  normalizePolaroidFrame,
  POLAROID_FRAME_ORDER,
  POLAROID_HEIGHT,
  POLAROID_WIDTH,
} from '../src/game/polaroid';
import {
  buildBattleReport,
  createBattleHistoryEntry,
  normalizeBattleHistory,
} from '../src/game/modes';
import {
  createGameState,
  equipCatSkin,
  equipNestDecor,
  equipTitle,
  purchaseAccessory,
  purchaseCatSkin,
  purchaseNestDecor,
  selectStartTheme,
  setPolaroidFrame,
  toggleCatAccessory,
  togglePolaroidStickers,
} from '../src/game/simulation';
import type { BattleHistoryEntry } from '../src/game/types';

describe('双猫凯旋像素拍立得合照（v0.32）', () => {
  it('画布尺寸、胶片日期戳、配饰摘要与印章逻辑准确', () => {
    expect(POLAROID_WIDTH).toBe(800);
    expect(POLAROID_HEIGHT).toBe(960);

    const ts = new Date(2027, 0, 2, 12, 30, 0).getTime();
    expect(formatFilmDateStamp(ts)).toBe("'27 01 02");
    expect(formatPolaroidDate(ts)).toBe('2027/01/02');
    expect(formatFilmDateStamp(0)).toBe('MEOW CAM');
    expect(formatPolaroidDate(0)).toBe('');

    expect(formatAccessorySummary(null)).toBe('素颜萌猫');
    expect(
      formatAccessorySummary({ head: null, neck: null, face: null }),
    ).toBe('素颜萌猫');
    expect(
      formatAccessorySummary({
        head: 'reindeer_antlers',
        neck: 'zongzi_bell',
        face: 'lantern_charm',
      }),
    ).toBe('圣诞小鹿角/端午粽子铃/新春红灯笼');
    expect(
      formatAccessorySummary({
        head: 'yuzu_hat',
        neck: 'onsen_yukata',
        face: null,
      }),
    ).toBe('柚子头饰/温泉浴衣领');
  });

  it('晴雪温泉拍立得快照同步桧木暖汤窝与柚子/浴衣限定配饰', () => {
    const state = createGameState();
    state.meta.cans = 500;
    selectStartTheme(state, 'onsen');
    purchaseNestDecor(state, 'onsen_nook');
    purchaseAccessory(state, 'yuzu_hat', 'haru');
    purchaseAccessory(state, 'onsen_yukata', 'chuyi');
    const snap = buildPolaroidFromState(state, new Date(2027, 0, 2, 19, 0, 0).getTime());
    expect(snap.arenaTheme).toBe('onsen');
    expect(snap.nestDecor).toBe('onsen_nook');
    expect(snap.haruAccessories.head).toBe('yuzu_hat');
    expect(snap.chuyiAccessories.neck).toBe('onsen_yukata');
    expect(formatPolaroidFilename(snap)).toContain('onsen');
  });

  it('从实时游戏状态构建衣橱拍立得快照，完整同步皮肤、三槽配饰、小窝与胜场称号', () => {
    const state = createGameState();
    state.meta.cans = 999;
    selectStartTheme(state, 'greenhouse');
    state.modeRecords.sprint10Clears = 2;
    state.modeRecords.bossRushClears = 1;
    state.dailyRecord.totalDailyClears = 1;

    purchaseCatSkin(state, 'haru', 'blue_frost');
    equipCatSkin(state, 'haru', 'blue_frost');
    purchaseCatSkin(state, 'chuyi', 'crimson_lion');
    equipCatSkin(state, 'chuyi', 'crimson_lion');
    purchaseNestDecor(state, 'fish_crown');
    equipNestDecor(state, 'fish_crown');

    toggleCatAccessory(state, 'haru', 'red_bow');
    purchaseAccessory(state, 'zongzi_bell', 'haru');
    purchaseAccessory(state, 'lantern_charm', 'chuyi');
    purchaseAccessory(state, 'reindeer_antlers', 'chuyi');
    equipTitle(state, 'triple_crown');

    const ts = new Date(2027, 0, 2, 1, 0, 0).getTime();
    const snap = buildPolaroidFromState(state, ts);

    expect(snap.kind).toBe('portrait');
    expect(snap.pose).toBe('victory');
    expect(snap.arenaTheme).toBe('greenhouse');
    expect(snap.nestDecor).toBe('fish_crown');
    expect(snap.equippedTitle).toBe('triple_crown');
    expect(snap.haruSkin).toBe('blue_frost');
    expect(snap.chuyiSkin).toBe('crimson_lion');
    expect(snap.haruAccessories).toEqual({
      head: 'red_bow',
      neck: 'zongzi_bell',
      face: null,
    });
    expect(snap.chuyiAccessories).toEqual({
      head: 'reindeer_antlers',
      neck: null,
      face: 'lantern_charm',
    });
    expect(snap.totalWins).toBe(4);
    expect(getPolaroidStamp(snap)).toEqual({
      top: 'STUDIO',
      bottom: 'PHOTO',
      color: '#FFE082',
    });
    expect(formatPolaroidFilename(snap)).toBe(
      'meow-arena-polaroid-greenhouse-triple_crown-20270102.png',
    );
  });

  it('战报历史快照保留 nestDecor 并支持旧档安全回退', () => {
    const state = createGameState();
    state.meta.cans = 500;
    purchaseNestDecor(state, 'star_rug');
    equipNestDecor(state, 'star_rug');
    state.mode = 'boss_rush';
    state.victory = true;
    state.wave = 4;
    state.score = 6880;
    state.arenaTheme = 'study';
    state.meta.equippedTitle = 'triple_crown';

    const report = buildBattleReport(state);
    const ts = new Date(2027, 0, 2, 2, 15, 0).getTime();
    const entry = createBattleHistoryEntry(state, report, 7, ts);

    expect(entry.nestDecor).toBe('star_rug');

    // 经过 localStorage 归一化清洗后仍保留 nestDecor
    const [restored] = normalizeBattleHistory([entry]);
    expect(restored.nestDecor).toBe('star_rug');

    const snap = buildPolaroidFromHistory(restored, {
      nestDecor: 'default',
      equippedTitle: 'newcomer',
      totalWins: 3,
    });
    expect(snap.kind).toBe('battle');
    expect(snap.pose).toBe('victory');
    expect(snap.nestDecor).toBe('star_rug');
    expect(snap.equippedTitle).toBe('triple_crown');
    expect(snap.score).toBe(6880);
    expect(getPolaroidStamp(snap).top).toBe('VICTORY');
    expect(formatPolaroidFilename(snap)).toBe(
      'meow-arena-polaroid-boss_rush-victory-6880-20270102.png',
    );

    // 模拟旧版无 nestDecor/配饰/称号字段且未获胜的历史条目，安全回退至当前默认装饰与待机姿
    const legacyRaw: BattleHistoryEntry = {
      ...restored,
      victory: false,
      nestDecor: undefined,
      equippedTitle: undefined,
      haruAccessories: undefined,
      chuyiAccessories: undefined,
    };
    const [legacyNormalized] = normalizeBattleHistory([legacyRaw]);
    expect(legacyNormalized.nestDecor).toBeUndefined();
    const legacySnap = buildPolaroidFromHistory(legacyNormalized, {
      nestDecor: 'ribbon_cushion',
      equippedTitle: 'living_guard',
    });
    expect(legacySnap.pose).toBe('idle');
    expect(legacySnap.nestDecor).toBe('ribbon_cushion');
    expect(legacySnap.equippedTitle).toBe('living_guard');
    expect(getPolaroidStamp(legacySnap).top).toBe('MEMO');
    expect(formatPolaroidFilename(legacySnap)).toBe(
      'meow-arena-polaroid-boss_rush-memo-6880-20270102.png',
    );
  });

  it('巡礼与双倍彩蛋拍立得相纸边框按成就/纪念品解锁、支持贴纸开关与旧档回退', () => {
    const state = createGameState();
    expect(POLAROID_FRAME_ORDER).toEqual(['classic', 'tour_six', 'double_egg', 'tour_deluxe']);
    expect(isPolaroidFrameUnlocked(state.meta, 'classic')).toBe(true);
    expect(isPolaroidFrameUnlocked(state.meta, 'tour_six')).toBe(false);
    expect(isPolaroidFrameUnlocked(state.meta, 'double_egg')).toBe(false);
    expect(isPolaroidFrameUnlocked(state.meta, 'tour_deluxe')).toBe(false);
    expect(setPolaroidFrame(state, 'tour_six')).toBe(false);
    expect(state.meta.polaroidFrame).toBe('classic');

    // 仅解锁巡礼成就时可切换 tour_six，仍不可切换 tour_deluxe
    state.meta.achievements.tour_six_realms = true;
    expect(setPolaroidFrame(state, 'tour_six')).toBe(true);
    expect(state.meta.polaroidFrame).toBe('tour_six');
    expect(setPolaroidFrame(state, 'tour_deluxe')).toBe(false);

    // 双双解锁后可切换至星辉典藏框，并支持贴纸开关往返
    state.meta.unlockedToybox.push('double_egg_capsule');
    expect(setPolaroidFrame(state, 'tour_deluxe')).toBe(true);
    expect(state.meta.polaroidStickers).toBe(true);
    togglePolaroidStickers(state);
    expect(state.meta.polaroidStickers).toBe(false);

    const snap = buildPolaroidFromState(state, new Date(2027, 0, 2, 21, 50, 0).getTime());
    expect(snap.polaroidFrame).toBe('tour_deluxe');
    expect(snap.polaroidStickers).toBe(false);

    const report = buildBattleReport(state);
    const entry = createBattleHistoryEntry(state, report, 9, 1735747200000);
    const [restored] = normalizeBattleHistory([entry]);
    expect(restored.polaroidFrame).toBe('tour_deluxe');
    expect(restored.polaroidStickers).toBe(false);

    // 非法或未解锁边框归一化回退 classic
    expect(normalizePolaroidFrame('invalid_frame')).toBe('classic');
    const fresh = createGameState();
    expect(normalizePolaroidFrame('tour_deluxe', fresh.meta)).toBe('classic');
  });
});

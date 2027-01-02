import { describe, expect, it } from 'vitest';
import {
  ACCESSORY_DEFS,
  ACCESSORY_ORDER,
  computeTotalWins,
  countEquippedAccessories,
  countUnlockedTitles,
  createEmptyMetaProgress,
  ENEMY_CODEX_ORDER,
  getMetaSignature,
  isTitleUnlocked,
  normalizeEquippedAccessories,
  normalizeMetaProgress,
  TITLE_ORDER,
} from '../src/game/meta';
import { createBattleHistoryEntry, buildBattleReport, normalizeBattleHistory } from '../src/game/modes';
import {
  buildTitleSnapshot,
  clearCatAccessories,
  createEmptyInput,
  createGameState,
  equipTitle,
  getTotalWins,
  purchaseAccessory,
  spawnEnemy,
  startNewGame,
  tickGame,
  toggleCatAccessory,
} from '../src/game/simulation';
import { getSpriteAccessoryPlacements } from '../src/render/accessory-anchors';

describe('双猫像素外观配饰槽（三槽叠戴）与胜场称号系统', () => {
  it('默认档案赠予绯红蝴蝶结并保留纯净外观，旧档归一化安全剔除越权与错槽配饰', () => {
    const empty = createEmptyMetaProgress();
    expect(empty.unlockedAccessories).toEqual(['red_bow']);
    expect(empty.equippedHaruAccessories).toEqual({ head: null, neck: null, face: null });
    expect(empty.equippedChuyiAccessories).toEqual({ head: null, neck: null, face: null });
    expect(empty.equippedTitle).toBe('newcomer');

    // 旧档缺失字段时应平滑补齐并保持零丢档
    const migrated = normalizeMetaProgress({
      cans: 88,
      unlockedHaruSkins: ['blue_frost'],
      equippedHaruSkin: 'blue_frost',
    });
    expect(migrated.unlockedAccessories).toEqual(['red_bow']);
    expect(migrated.equippedHaruAccessories).toEqual({ head: null, neck: null, face: null });
    expect(migrated.equippedTitle).toBe('newcomer');

    // 未解锁配饰、错槽位与非法称号均应安全回退
    const sanitized = normalizeMetaProgress({
      unlockedAccessories: ['red_bow', 'bell_collar', 'invalid_id' as never],
      equippedHaruAccessories: {
        head: 'mini_crown', // 未解锁
        neck: 'bell_collar', // 合法已解锁
        face: 'red_bow', // 错槽位（head 放进 face）
      },
      equippedTitle: 'god_mode' as never,
    });
    expect(sanitized.unlockedAccessories).toEqual(['red_bow', 'bell_collar']);
    expect(sanitized.equippedHaruAccessories).toEqual({
      head: null,
      neck: 'bell_collar',
      face: null,
    });
    expect(sanitized.equippedTitle).toBe('newcomer');
    expect(
      normalizeEquippedAccessories({ head: 'red_bow', neck: 'round_glasses' as never, face: 'blush_flower' }),
    ).toEqual({ head: 'red_bow', neck: null, face: 'blush_flower' });
  });

  it('支持购买配饰、双猫独立三槽同时叠戴、同槽替换、摘下与一键清空且更新签名', () => {
    const state = createGameState(undefined, 27001);
    const sig0 = getMetaSignature(state.meta);

    // 余额不足时不能解锁收费配饰，也无法直接穿戴未解锁配饰
    expect(purchaseAccessory(state, 'mini_crown', 'haru')).toBe(false);
    expect(toggleCatAccessory(state, 'haru', 'mini_crown')).toBe(false);

    // 初始赠礼绯红蝴蝶结可直接给 Chuyi 戴上，且不影响 Haru
    expect(toggleCatAccessory(state, 'chuyi', 'red_bow')).toBe(true);
    expect(state.meta.equippedChuyiAccessories.head).toBe('red_bow');
    expect(state.meta.equippedHaruAccessories.head).toBeNull();
    expect(getMetaSignature(state.meta)).not.toBe(sig0);

    // 充入猫罐头购买其余 11 款配饰（含 6 款季节/主题限定）并验证防重复扣款
    const needCans = ACCESSORY_ORDER.reduce((sum, id) => sum + ACCESSORY_DEFS[id].cost, 0);
    state.meta.cans = needCans;
    expect(ACCESSORY_ORDER).toHaveLength(12);
    expect(purchaseAccessory(state, 'mini_crown', 'haru')).toBe(true);
    expect(purchaseAccessory(state, 'mini_crown', 'haru')).toBe(false);
    expect(purchaseAccessory(state, 'star_scarf', 'haru')).toBe(true);
    expect(purchaseAccessory(state, 'round_glasses', 'haru')).toBe(true);
    expect(purchaseAccessory(state, 'bell_collar', 'chuyi')).toBe(true);
    expect(purchaseAccessory(state, 'blush_flower', 'chuyi')).toBe(true);
    // 季节/温泉限定六款配饰应带有专属角标并支持购买与三槽叠戴
    expect(ACCESSORY_DEFS.reindeer_antlers.seasonLabel).toBe('圣诞限定');
    expect(ACCESSORY_DEFS.zongzi_bell.seasonLabel).toBe('端午限定');
    expect(ACCESSORY_DEFS.lantern_charm.seasonLabel).toBe('新春限定');
    expect(ACCESSORY_DEFS.winter_scarf.seasonLabel).toBe('冬季限定');
    expect(ACCESSORY_DEFS.yuzu_hat.seasonLabel).toBe('温泉限定');
    expect(ACCESSORY_DEFS.onsen_yukata.seasonLabel).toBe('温泉限定');
    expect(purchaseAccessory(state, 'reindeer_antlers', 'chuyi')).toBe(true);
    expect(purchaseAccessory(state, 'zongzi_bell', 'chuyi')).toBe(true);
    expect(purchaseAccessory(state, 'lantern_charm', 'chuyi')).toBe(true);
    expect(purchaseAccessory(state, 'winter_scarf', 'haru')).toBe(true);
    expect(purchaseAccessory(state, 'yuzu_hat', 'haru')).toBe(true);
    expect(purchaseAccessory(state, 'onsen_yukata', 'chuyi')).toBe(true);
    expect(state.meta.cans).toBe(0);

    // Haru 保持 3 槽满叠戴（头饰已替换为柚子头饰，颈饰已替换为冬季围巾），Chuyi 颈饰已换为温泉浴衣领
    expect(countEquippedAccessories(state.meta.equippedHaruAccessories)).toBe(3);
    expect(state.meta.equippedHaruAccessories).toEqual({
      head: 'yuzu_hat',
      neck: 'winter_scarf',
      face: 'round_glasses',
    });
    expect(countEquippedAccessories(state.meta.equippedChuyiAccessories)).toBe(3);
    expect(state.meta.equippedChuyiAccessories).toEqual({
      head: 'reindeer_antlers',
      neck: 'onsen_yukata',
      face: 'lantern_charm',
    });

    // 同槽替换只改对应槽位，保留其余两槽
    expect(toggleCatAccessory(state, 'haru', 'bell_collar')).toBe(true);
    expect(state.meta.equippedHaruAccessories).toEqual({
      head: 'yuzu_hat',
      neck: 'bell_collar',
      face: 'round_glasses',
    });

    // 再次点击已戴配饰则摘下；一键清空归零
    expect(toggleCatAccessory(state, 'haru', 'bell_collar')).toBe(true);
    expect(state.meta.equippedHaruAccessories.neck).toBeNull();
    expect(clearCatAccessories(state, 'chuyi')).toBe(true);
    expect(clearCatAccessories(state, 'chuyi')).toBe(false);
    expect(countEquippedAccessories(state.meta.equippedChuyiAccessories)).toBe(0);
    expect(state.audioEvents.some((e) => e.type === 'shop_buy')).toBe(true);
    expect(state.audioEvents.some((e) => e.type === 'skin_equip')).toBe(true);
  });

  it('胜场称号按总胜场/模式/连签/双猫/无伤/图鉴动态解锁，支持佩戴并在战报历史中快照留存', () => {
    const state = createGameState(undefined, 27002);
    expect(TITLE_ORDER).toHaveLength(8);
    expect(getTotalWins(state)).toBe(0);
    expect(countUnlockedTitles(state.meta, buildTitleSnapshot(state))).toBe(1);
    expect(equipTitle(state, 'triple_crown')).toBe(false);
    expect(equipTitle(state, 'living_guard')).toBe(false);

    // 达成极速十波 1 胜 + Boss 连战 1 胜 + 每日 3 胜 = 累计 5 胜，并集齐辅助成就条件
    state.modeRecords.sprint10Clears = 1;
    state.modeRecords.bossRushClears = 1;
    state.dailyRecord.totalDailyClears = 3;
    state.dailyRecord.bestStreak = 3;
    state.meta.stats.totalBalancedDuoRuns = 1;
    state.meta.stats.totalFlawlessClears = 1;
    expect(computeTotalWins(buildTitleSnapshot(state))).toBe(5);
    expect(getTotalWins(state)).toBe(5);

    const snap = buildTitleSnapshot(state);
    for (const tid of TITLE_ORDER) {
      expect(isTitleUnlocked(state.meta, tid, snap)).toBe(true);
    }
    expect(equipTitle(state, 'meow_emperor')).toBe(true);
    expect(state.meta.equippedTitle).toBe('meow_emperor');

    // 验证敌人图鉴集齐也可独立解锁 meow_emperor
    const scholar = createEmptyMetaProgress();
    for (const kind of ENEMY_CODEX_ORDER) {
      scholar.enemyCodex[kind].defeated = true;
    }
    expect(
      isTitleUnlocked(scholar, 'meow_emperor', {
        bestWave: 1,
        sprint10Clears: 0,
        bossRushClears: 0,
        dailyClears: 0,
        dailyBestStreak: 0,
      }),
    ).toBe(true);

    // 验证历史战报快照与归一化完整保留称号与双猫配饰
    toggleCatAccessory(state, 'haru', 'red_bow');
    const report = buildBattleReport(state);
    const entry = createBattleHistoryEntry(state, report, 7, 1735732800000);
    expect(entry.equippedTitle).toBe('meow_emperor');
    expect(entry.haruAccessories?.head).toBe('red_bow');
    const restored = normalizeBattleHistory([entry]);
    expect(restored[0].equippedTitle).toBe('meow_emperor');
    expect(restored[0].haruAccessories).toEqual({ head: 'red_bow', neck: null, face: null });
  });

  it('通关 Boss 连战新解锁胜场称号时写入 state.newTitles，且新开局自动清空提示', () => {
    const state = createGameState(undefined, 27003);
    state.selectedStartMode = 'boss_rush';
    startNewGame(state, 'haru');
    state.wave = 6;
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.runStats.damageTaken = 0;

    // 放置 1 血晴雪温泉机械狸猫直接秒杀以触发六冠 Boss 连战通关凯旋
    const boss = spawnEnemy(state, 'boss_onsen_tanuki', { x: state.player.x + 28, y: state.player.y });
    boss.hp = 1;
    state.player.roster.haru.energy = state.player.roster.haru.maxEnergy;
    tickGame(state, { ...createEmptyInput(), ultPressed: true }, 1 / 60);
    for (let i = 0; i < 120; i++) {
      tickGame(state, createEmptyInput(), 1 / 60);
    }

    expect(state.victory).toBe(true);
    // Boss 连战五冠通关触发 triple_crown / flawless_legend（living_guard 于进入 W5 前或胜场 ≥ 1 即已达成）
    expect(state.newTitles).toContain('triple_crown');
    expect(state.newTitles).toContain('flawless_legend');
    expect(state.battleHistory[0].equippedTitle).toBe('newcomer');

    // 再开新局时应清空本局新解锁提示
    startNewGame(state, 'chuyi');
    expect(state.newTitles).toEqual([]);
  });

  it('精灵配饰锚点全动作覆盖为整数坐标、层级为 neck→face→head 且 Chuyi 狮吼帧自动下移颈饰避嘴', () => {
    const full = { head: 'mini_crown' as const, neck: 'bell_collar' as const, face: 'round_glasses' as const };
    for (const catId of ['haru', 'chuyi'] as const) {
      for (let row = 0; row <= 6; row++) {
        const cols = row === 0 || row === 3 || row === 4 || row === 6 ? 4 : 6;
        for (let col = 0; col < cols; col++) {
          const list = getSpriteAccessoryPlacements(catId, row, col, full);
          expect(list.map((a) => a.id)).toEqual(['bell_collar', 'round_glasses', 'mini_crown']);
          for (const item of list) {
            expect(Number.isInteger(item.dx)).toBe(true);
            expect(Number.isInteger(item.dy)).toBe(true);
            expect(item.dx).toBeGreaterThanOrEqual(-5);
            expect(item.dx).toBeLessThanOrEqual(36);
            expect(item.dy).toBeGreaterThanOrEqual(-12);
            expect(item.dy).toBeLessThanOrEqual(34);
          }
        }
      }
    }

    // Chuyi 狮吼帧（row=4, col=2, head_oy=-2）的颈饰相对同偏移常态帧应再下移 4px，避开大哈欠口腔
    const chuyiRoar = getSpriteAccessoryPlacements('chuyi', 4, 2, {
      head: null,
      neck: 'bell_collar',
      face: null,
    });
    const chuyiIdle = getSpriteAccessoryPlacements('chuyi', 0, 0, {
      head: null,
      neck: 'bell_collar',
      face: null,
    });
    // head_oy 从 0 变为 -2 且加 roarDy=+4，因此总位移为 +2
    expect(chuyiRoar[0].dy - chuyiIdle[0].dy).toBe(2);

    // 验证 3 款季节限定配饰在全 7 行动作帧下均为合法整数坐标，且端午粽子铃在狮吼帧同样避嘴下移
    const seasonal = {
      head: 'reindeer_antlers' as const,
      neck: 'zongzi_bell' as const,
      face: 'lantern_charm' as const,
    };
    for (const catId of ['haru', 'chuyi'] as const) {
      for (let row = 0; row <= 6; row++) {
        const cols = row === 0 || row === 3 || row === 4 || row === 6 ? 4 : 6;
        for (let col = 0; col < cols; col++) {
          const list = getSpriteAccessoryPlacements(catId, row, col, seasonal);
          expect(list.map((a) => a.id)).toEqual(['zongzi_bell', 'lantern_charm', 'reindeer_antlers']);
          for (const item of list) {
            expect(Number.isInteger(item.dx)).toBe(true);
            expect(Number.isInteger(item.dy)).toBe(true);
            expect(item.dx).toBeGreaterThanOrEqual(-5);
            expect(item.dx).toBeLessThanOrEqual(36);
            expect(item.dy).toBeGreaterThanOrEqual(-13);
            expect(item.dy).toBeLessThanOrEqual(34);
          }
        }
      }
    }
    const zongziRoar = getSpriteAccessoryPlacements('chuyi', 4, 2, {
      head: null,
      neck: 'zongzi_bell',
      face: null,
    });
    const zongziIdle = getSpriteAccessoryPlacements('chuyi', 0, 0, {
      head: null,
      neck: 'zongzi_bell',
      face: null,
    });
    expect(zongziRoar[0].dy - zongziIdle[0].dy).toBe(2);
    // 冬日红白围巾同样在 Chuyi 狮吼帧下移避嘴
    const scarfRoar = getSpriteAccessoryPlacements('chuyi', 4, 2, {
      head: null,
      neck: 'winter_scarf',
      face: null,
    });
    const scarfIdle = getSpriteAccessoryPlacements('chuyi', 0, 0, {
      head: null,
      neck: 'winter_scarf',
      face: null,
    });
    expect(scarfRoar[0].dy - scarfIdle[0].dy).toBe(2);
    expect(scarfIdle[0].iconIndex).toBe(9);

    // 晴雪温泉限定配饰：柚子头饰（iconIndex=10）与温泉浴衣领（iconIndex=11，狮吼帧避嘴下移）
    const onsenSet = {
      head: 'yuzu_hat' as const,
      neck: 'onsen_yukata' as const,
      face: null,
    };
    for (const catId of ['haru', 'chuyi'] as const) {
      for (let row = 0; row <= 6; row++) {
        const cols = row === 0 || row === 3 || row === 4 || row === 6 ? 4 : 6;
        for (let col = 0; col < cols; col++) {
          const list = getSpriteAccessoryPlacements(catId, row, col, onsenSet);
          expect(list.map((a) => a.id)).toEqual(['onsen_yukata', 'yuzu_hat']);
          for (const item of list) {
            expect(Number.isInteger(item.dx)).toBe(true);
            expect(Number.isInteger(item.dy)).toBe(true);
          }
        }
      }
    }
    const yukataRoar = getSpriteAccessoryPlacements('chuyi', 4, 2, {
      head: null,
      neck: 'onsen_yukata',
      face: null,
    });
    const yukataIdle = getSpriteAccessoryPlacements('chuyi', 0, 0, {
      head: null,
      neck: 'onsen_yukata',
      face: null,
    });
    expect(yukataRoar[0].dy - yukataIdle[0].dy).toBe(2);
    expect(yukataIdle[0].iconIndex).toBe(11);
    const yuzuIdle = getSpriteAccessoryPlacements('haru', 0, 0, {
      head: 'yuzu_hat',
      neck: null,
      face: null,
    });
    expect(yuzuIdle[0].iconIndex).toBe(10);
  });
});

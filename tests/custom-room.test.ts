import { describe, expect, it } from 'vitest';
import {
  buildCustomBossQueue,
  buildDefaultBookmarkName,
  countUnlockedCustomRoomBadges,
  createDefaultCustomRoomConfig,
  createEmptyCustomRoomBadges,
  CUSTOM_ROOM_PRESETS,
  type CustomRoomConfig,
  cycleCustomRoomUpgrade,
  decodeCustomRoomCode,
  encodeCustomRoomCode,
  evaluateCustomRoomBadges,
  formatBookmarkMeta,
  formatCustomRoomSummary,
  getCustomRoomBadgesSignature,
  getHighestCustomRoomBadge,
  MAX_BOOKMARK_NAME_LENGTH,
  MAX_CUSTOM_ROOM_BOOKMARKS,
  normalizeCustomRoomBadges,
  normalizeCustomRoomBookmarks,
  normalizeCustomRoomConfig,
  removeCustomRoomBookmark,
  renameCustomRoomBookmark,
  sanitizeBookmarkName,
  saveCustomRoomBookmark,
  toggleCustomRoomAffix,
  toggleCustomRoomBoss,
} from '../src/game/custom-room';
import {
  chooseUpgrade,
  createEmptyInput,
  createGameState,
  returnToTitle,
  spawnEnemy,
  spawnPickup,
  startCustomRoom,
  startNewGame,
  startTrainingDojo,
  tickGame,
  triggerArenaEvent,
} from '../src/game/simulation';
import { getDailyChallengeConfig } from '../src/game/daily';
import { isBossKind } from '../src/game/codex';

describe('自定义挑战房配置规范化与短码编解码', () => {
  it('能正确清洗越界波次、非法主题、重复 Boss 与超上限强化词条', () => {
    const normalized = normalizeCustomRoomConfig({
      startWave: 99,
      theme: 'invalid_theme' as CustomRoomConfig['theme'],
      bosses: ['boss_nighthawk_drone', 'boss_robovac', 'boss_nighthawk_drone'],
      affixes: ['double_elite', 'frenzy', 'frenzy'],
      upgrades: {
        sharp_claws: 99,
        frost_paw: 5,
        lucky_can: -2,
      },
      fullEnergy: false,
    });

    expect(normalized.startWave).toBe(30);
    expect(normalized.theme).toBe('living');
    expect(normalized.bosses).toEqual(['boss_nighthawk_drone', 'boss_robovac']);
    expect(normalized.affixes).toEqual(['frenzy', 'double_elite']);
    expect(normalized.upgrades).toEqual({ sharp_claws: 4, frost_paw: 2 });
    expect(normalized.fullEnergy).toBe(false);

    const low = normalizeCustomRoomConfig({ startWave: -5, bosses: [] });
    expect(low.startWave).toBe(1);
    expect(low.bosses).toEqual([]);
  });

  it('短码支持多场景无损往返、大小写/空格容错与损坏校验拦截', () => {
    const cases: CustomRoomConfig[] = [
      createDefaultCustomRoomConfig(),
      ...CUSTOM_ROOM_PRESETS.map((p) => p.config),
      {
        startWave: 1,
        theme: 'balcony',
        bosses: [],
        affixes: ['bullet_storm'],
        upgrades: { duo_bond: 3, static_fluff: 3, chubby_heart: 4 },
        fullEnergy: false,
      },
      {
        startWave: 30,
        theme: 'study',
        bosses: ['boss_onsen_tanuki', 'boss_espresso_titan', 'boss_nighthawk_drone', 'boss_mecha_hound', 'boss_vacuum_golem', 'boss_robovac'],
        affixes: ['frenzy', 'bullet_storm', 'double_elite'],
        upgrades: {
          sharp_claws: 4,
          crit_pounce: 3,
          static_fluff: 3,
          catnip_frenzy: 3,
          chubby_heart: 4,
          double_fish: 3,
          black_paw_force: 3,
          zoomies_dash: 3,
          duo_bond: 3,
          frost_paw: 2,
          ember_spark: 3,
          lucky_can: 2,
        },
        fullEnergy: true,
      },
    ];

    for (const rawCfg of cases) {
      const expected = normalizeCustomRoomConfig(rawCfg);
      const code = encodeCustomRoomCode(expected);
      expect(code).toMatch(/^MC3-[0-9A-Z]{6}-[0-9A-Z]{6}-[0-9A-Z]{6}$/);

      const decoded = decodeCustomRoomCode(code);
      expect(decoded.ok).toBe(true);
      if (decoded.ok) {
        expect(decoded.config).toEqual(expected);
      }

      // 忽略大小写、空白与横杠仍可正确解析
      const relaxed = decodeCustomRoomCode(`  ${code.toLowerCase().replace(/-/g, ' ')} `);
      expect(relaxed.ok).toBe(true);
      if (relaxed.ok) {
        expect(relaxed.config).toEqual(expected);
      }
    }

    // 向后兼容历史 MC1 短码无损解码（v0.36 发布的真实「四王极难」短码）
    const legacyDecoded = decodeCustomRoomCode('MC1-377R6-T8G00-G90PG');
    expect(legacyDecoded.ok).toBe(true);
    if (legacyDecoded.ok) {
      expect(legacyDecoded.config.startWave).toBe(20);
      expect(legacyDecoded.config.theme).toBe('cafe');
      expect(legacyDecoded.config.bosses).toEqual([
        'boss_robovac',
        'boss_vacuum_golem',
        'boss_mecha_hound',
        'boss_nighthawk_drone',
      ]);
      expect(legacyDecoded.config.affixes).toEqual(['frenzy', 'bullet_storm', 'double_elite']);
    }

    // 篡改单字符应被 8 位校验码拦截
    const valid = encodeCustomRoomCode(createDefaultCustomRoomConfig());
    const lastChar = valid[valid.length - 1];
    const tampered = `${valid.slice(0, -1)}${lastChar === '0' ? '1' : '0'}`;
    expect(decodeCustomRoomCode(tampered).ok).toBe(false);
    expect(decodeCustomRoomCode('MA-270101-ABCD').ok).toBe(false);
    expect(decodeCustomRoomCode('MC2-SHORT').ok).toBe(false);
    expect(decodeCustomRoomCode('MC2-IIII-OOOO-LLLL-UUUU').ok).toBe(false);
  });

  it('快捷切换工具函数保持不可变并正确维护顺序与摘要', () => {
    let cfg = createDefaultCustomRoomConfig();
    cfg = toggleCustomRoomBoss(cfg, 'boss_nighthawk_drone');
    expect(cfg.bosses).toEqual(['boss_robovac', 'boss_nighthawk_drone']);
    cfg = toggleCustomRoomBoss(cfg, 'boss_robovac');
    expect(cfg.bosses).toEqual(['boss_nighthawk_drone']);

    cfg = toggleCustomRoomAffix(cfg, 'bullet_storm');
    expect(cfg.affixes).toEqual(['bullet_storm']);

    cfg = cycleCustomRoomUpgrade(cfg, 'frost_paw', 1);
    cfg = cycleCustomRoomUpgrade(cfg, 'frost_paw', 1);
    expect(cfg.upgrades.frost_paw).toBe(2);
    // 满级后再 +1 归零
    cfg = cycleCustomRoomUpgrade(cfg, 'frost_paw', 1);
    expect(cfg.upgrades.frost_paw).toBeUndefined();

    expect(formatCustomRoomSummary(cfg)).toContain('W5');
    expect(formatCustomRoomSummary(cfg)).toContain('1场Boss');
    expect(buildCustomBossQueue(20, 'boss_nighthawk_drone')).toContain('boss_nighthawk_drone');
  });
});

describe('自定义挑战房模拟引擎与严格零存档污染', () => {
  it('正确初始化起始波次、固定场景、有序 Boss、词缀、强化词条与满能开关', () => {
    const state = createGameState(
      { bestScore: 100, bestWave: 2, bestCombo: 5 },
      12345,
      undefined,
      undefined,
      undefined,
      undefined,
      getDailyChallengeConfig('2027-01-02'),
    );
    state.selectedAffixes = ['frenzy'];

    const cfg: CustomRoomConfig = {
      startWave: 15,
      theme: 'cafe',
      bosses: ['boss_mecha_hound', 'boss_nighthawk_drone'],
      affixes: ['bullet_storm', 'double_elite'],
      upgrades: { chubby_heart: 2, static_fluff: 2, frost_paw: 1 },
      fullEnergy: true,
    };

    const baseHaruMaxHp = state.player.roster.haru.maxHp;
    startCustomRoom(state, cfg, 'haru');

    expect(state.customRoom.active).toBe(true);
    expect(state.customRoom.totalBossStages).toBe(2);
    expect(state.wave).toBe(15);
    expect(state.arenaTheme).toBe('cafe');
    expect(state.activeAffixes).toEqual(['bullet_storm', 'double_elite']);
    // 普通模式预选词缀不受自定义房影响
    expect(state.selectedAffixes).toEqual(['frenzy']);
    expect(state.player.roster.haru.maxHp).toBe(baseHaruMaxHp + 40);
    expect(state.player.shieldCharges).toBe(2);
    expect(state.player.synergy).toBe(state.player.maxSynergy);
    expect(state.player.roster.haru.energy).toBe(state.player.roster.haru.maxEnergy);
    expect(state.pendingSpawns).toContain('boss_mecha_hound');
    expect(state.customRoom.shareCode).toBe(encodeCustomRoomCode(cfg));
    // 沙盒内严禁触发随机小事件
    expect(triggerArenaEvent(state, 'can_airdrop')).toBe(false);

    // 切回普通模式、道场或标题页时必须完整关闭 customRoom
    startTrainingDojo(state, 'chuyi');
    expect(state.customRoom.active).toBe(false);
    startCustomRoom(state, cfg, 'haru');
    startNewGame(state, 'haru');
    expect(state.customRoom.active).toBe(false);
    startCustomRoom(state, cfg, 'haru');
    returnToTitle(state);
    expect(state.customRoom.active).toBe(false);
  });

  it('0 个 Boss 纯波次沙盒在 W5/W10 自动剔除 Boss', () => {
    const state = createGameState();
    startCustomRoom(
      state,
      {
        startWave: 10,
        theme: 'greenhouse',
        bosses: [],
        affixes: [],
        upgrades: {},
        fullEnergy: false,
      },
      'chuyi',
    );

    expect(state.customRoom.totalBossStages).toBe(0);
    expect(state.pendingSpawns.length).toBeGreaterThan(0);
    expect(state.pendingSpawns.some((k) => isBossKind(k))).toBe(false);
    expect(state.player.synergy).toBe(25);
  });

  it('Boss 组合可逐场推进并在击破全部 Boss 后凯旋，且全程零污染局外存档', () => {
    const state = createGameState(
      { bestScore: 200, bestWave: 3, bestCombo: 8 },
      54321,
    );
    const snapshotBefore = {
      cans: state.meta.cans,
      totalRuns: state.meta.stats.totalRuns,
      totalKills: state.meta.stats.totalKills,
      totalBossKills: state.meta.stats.totalBossKills,
      totalCansPicked: state.meta.stats.totalCansPicked,
      highScore: { ...state.highScore },
      historyLen: state.battleHistory.length,
      achievements: { ...state.meta.achievements },
      toybox: [...state.meta.unlockedToybox],
      bossRobovacDefeated: state.bossCodex.boss_robovac.defeated,
      bossHawkDefeated: state.bossCodex.boss_nighthawk_drone.defeated,
    };

    startCustomRoom(
      state,
      {
        startWave: 5,
        theme: 'study',
        bosses: ['boss_robovac', 'boss_nighthawk_drone'],
        affixes: ['frenzy'],
        upgrades: { sharp_claws: 2 },
        fullEnergy: true,
      },
      'haru',
    );

    // 跳过开场 intro 直接模拟击破第一场 Boss 并捡取罐头
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    const boss1 = spawnEnemy(state, 'boss_robovac', { x: state.player.x + 24, y: state.player.y });
    boss1.hp = 1;
    spawnPickup(state, 'can', state.player.x, state.player.y);

    // 发动近战挥爪击杀第 1 场 Boss
    const atkInput = createEmptyInput();
    atkInput.attackPressed = true;
    atkInput.attackHeld = true;
    atkInput.aimX = boss1.x;
    atkInput.aimY = boss1.y;
    atkInput.hasAim = true;
    tickGame(state, atkInput, 1 / 60);
    for (let i = 0; i < 40; i++) {
      tickGame(state, createEmptyInput(), 1 / 60);
      if (state.phase === 'upgrade') break;
    }
    // 若第 1 次挥击未覆盖命中帧则直接推进至 clear/upgrade
    if (state.enemies.length > 0) {
      boss1.hp = 1;
      const retry = createEmptyInput();
      retry.attackPressed = true;
      retry.aimX = boss1.x;
      retry.aimY = boss1.y;
      retry.hasAim = true;
      for (let i = 0; i < 10; i++) tickGame(state, retry, 1 / 60);
    }
    for (let i = 0; i < 120 && state.phase === 'playing'; i++) {
      tickGame(state, createEmptyInput(), 1 / 60);
    }

    expect(state.phase).toBe('upgrade');
    expect(chooseUpgrade(state, state.upgradeChoices[0])).toBe(true);
    expect(state.customRoom.bossStageIndex).toBe(1);
    expect(state.pendingSpawns).toContain('boss_nighthawk_drone');
    // 主题固定为房间所选 study，不随波次自动偏移
    expect(state.arenaTheme).toBe('study');

    // 清空第 2 场 Boss 并推进至沙盒凯旋
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.enemies = [];
    for (let i = 0; i < 100 && state.phase === 'playing'; i++) {
      tickGame(state, createEmptyInput(), 1 / 60);
    }
    expect(state.phase).toBe('gameover');
    expect(state.victory).toBe(true);

    // 严格核验：所有局外存档、榜单、图鉴、成就、玩具箱与罐头分毫未变！
    expect(state.meta.cans).toBe(snapshotBefore.cans);
    expect(state.meta.stats.totalRuns).toBe(snapshotBefore.totalRuns);
    expect(state.meta.stats.totalKills).toBe(snapshotBefore.totalKills);
    expect(state.meta.stats.totalBossKills).toBe(snapshotBefore.totalBossKills);
    expect(state.meta.stats.totalCansPicked).toBe(snapshotBefore.totalCansPicked);
    expect(state.highScore).toEqual(snapshotBefore.highScore);
    expect(state.battleHistory.length).toBe(snapshotBefore.historyLen);
    expect(state.meta.achievements).toEqual(snapshotBefore.achievements);
    expect(state.meta.unlockedToybox).toEqual(snapshotBefore.toybox);
    expect(state.bossCodex.boss_robovac.defeated).toBe(snapshotBefore.bossRobovacDefeated);
    expect(state.bossCodex.boss_nighthawk_drone.defeated).toBe(snapshotBefore.bossHawkDefeated);
    expect(state.newBossUnlocks).toEqual([]);
    expect(state.newAchievements).toEqual([]);
    expect(state.newToyboxUnlocks).toEqual([]);
    expect(state.runCansEarned).toBe(0);
    // 仅记录纯外观纪念角标（沙盒初探 + 自定破局），与常规成就/罐头完全隔离
    expect(state.customRoom.badges.sandbox_visitor).toBe(true);
    expect(state.customRoom.badges.sandbox_clear).toBe(true);
    expect(state.customRoom.badges.sandbox_four_kings).toBe(false);
    expect(state.customRoom.badges.sandbox_affix_master).toBe(false);
    expect(state.customRoom.newBadges).toEqual(['sandbox_visitor', 'sandbox_clear']);

    // 返回标题或重开常规局后仍保留已获纯外观纪念角标
    returnToTitle(state);
    expect(state.customRoom.badges.sandbox_visitor).toBe(true);
    expect(state.customRoom.badges.sandbox_clear).toBe(true);
    expect(state.customRoom.newBadges).toEqual([]);
  });
});

describe('好友短码收藏夹与纯外观纪念角标', () => {
  it('支持最多 6 条收藏、重码原位更新置顶、内联重命名、删除与损坏条目清洗', () => {
    expect(sanitizeBookmarkName('  猫王\n考场\t12345678901234567890  ')).toHaveLength(
      MAX_BOOKMARK_NAME_LENGTH,
    );
    expect(sanitizeBookmarkName('   ', '默认名')).toBe('默认名');

    let list = normalizeCustomRoomBookmarks([
      null,
      { name: '无效', code: 'BAD-CODE' },
      { name: '预设1', code: encodeCustomRoomCode(CUSTOM_ROOM_PRESETS[0].config), savedAt: 10 },
    ]);
    expect(list).toHaveLength(1);
    expect(formatBookmarkMeta(list[0])).toContain('客厅');

    // 连续存入 6 条不同短码
    for (let i = 1; i <= MAX_CUSTOM_ROOM_BOOKMARKS; i++) {
      const cfg = normalizeCustomRoomConfig({
        startWave: i * 3,
        theme: i % 2 === 0 ? 'cafe' : 'greenhouse',
        bosses: i === 1 ? [] : ['boss_robovac'],
        affixes: [],
        upgrades: {},
        fullEnergy: true,
      });
      const res = saveCustomRoomBookmark(list, `好友房${i}`, cfg, 100 + i, `bm_${i}`);
      if (i === 6) {
        // 第 1 条预设 + 5 条新房 = 6 条满额，第 7 条应拒绝并提示
        expect(res.ok).toBe(false);
        if (!res.ok) {
          expect(res.error).toContain('最多 6 条');
        }
      } else {
        expect(res.ok).toBe(true);
        if (res.ok) list = res.list;
      }
    }
    expect(list).toHaveLength(MAX_CUSTOM_ROOM_BOOKMARKS);

    // 对已存在短码再次收藏应原位更新备注名并置顶，不占新槽位
    const dupCfg = CUSTOM_ROOM_PRESETS[0].config;
    const dupRes = saveCustomRoomBookmark(list, '置顶重命名', dupCfg, 999);
    expect(dupRes.ok).toBe(true);
    if (dupRes.ok) {
      expect(dupRes.status).toBe('updated');
      expect(dupRes.list).toHaveLength(MAX_CUSTOM_ROOM_BOOKMARKS);
      expect(dupRes.list[0].name).toBe('置顶重命名');
      list = dupRes.list;
    }

    // 重命名与删除
    const targetId = list[1].id;
    list = renameCustomRoomBookmark(list, targetId, '阿猫四王练手');
    expect(list.find((b) => b.id === targetId)?.name).toBe('阿猫四王练手');
    list = removeCustomRoomBookmark(list, targetId);
    expect(list).toHaveLength(MAX_CUSTOM_ROOM_BOOKMARKS - 1);
    expect(buildDefaultBookmarkName(CUSTOM_ROOM_PRESETS[1].config)).toContain('温泉');
  });

  it('外观纪念角标评估幂等、最高优先级选择准确且与常规存档隔离', () => {
    const empty = createEmptyCustomRoomBadges();
    expect(countUnlockedCustomRoomBadges(empty)).toBe(0);
    expect(getHighestCustomRoomBadge(empty)).toBeNull();
    expect(getCustomRoomBadgesSignature(empty)).toBe('0000');

    // 失败演练仅解锁「沙盒初探」
    const r1 = evaluateCustomRoomBadges(empty, { victory: false, bossCount: 5, affixCount: 3 });
    expect(r1.newlyUnlocked).toEqual(['sandbox_visitor']);
    expect(getHighestCustomRoomBadge(r1.updated)).toBe('sandbox_visitor');

    // 六王三词缀全开凯旋一次性解锁剩余 3 枚，最高优先级为「六王制霸」
    const r2 = evaluateCustomRoomBadges(r1.updated, { victory: true, bossCount: 6, affixCount: 3 });
    expect(r2.newlyUnlocked).toEqual(['sandbox_clear', 'sandbox_four_kings', 'sandbox_affix_master']);
    expect(countUnlockedCustomRoomBadges(r2.updated)).toBe(4);
    expect(getHighestCustomRoomBadge(r2.updated)).toBe('sandbox_four_kings');
    expect(getCustomRoomBadgesSignature(r2.updated)).toBe('1111');

    // 再次通关幂等不重复提示
    const r3 = evaluateCustomRoomBadges(r2.updated, { victory: true, bossCount: 6, affixCount: 3 });
    expect(r3.newlyUnlocked).toEqual([]);
    expect(normalizeCustomRoomBadges({ sandbox_clear: 1, bad: true }).sandbox_clear).toBe(true);
    expect(normalizeCustomRoomBadges(null).sandbox_visitor).toBe(false);
  });
});

import { describe, expect, it } from 'vitest';
import { createEmptyBossCodex } from '../src/game/codex';
import {
  ACHIEVEMENT_DEFS,
  ACHIEVEMENT_ORDER,
  CAN_REWARDS,
  CHUYI_SKIN_ORDER,
  CHUYI_SKINS,
  countDefeatedEnemies,
  countUnlockedAchievements,
  createEmptyMetaProgress,
  ENEMY_CODEX_ORDER,
  evaluateAchievements,
  getMetaSignature,
  HARU_SKIN_ORDER,
  HARU_SKINS,
  NEST_DECOR_ORDER,
  NEST_DECORS,
  normalizeMetaProgress,
  recordEnemyDefeat,
} from '../src/game/meta';
import {
  castDuoUlt,
  createEmptyInput,
  createGameState,
  equipCatSkin,
  equipNestDecor,
  purchaseCatSkin,
  purchaseNestDecor,
  spawnEnemy,
  spawnPickup,
  startNewGame,
  tickGame,
} from '../src/game/simulation';
import type { GameState } from '../src/game/types';

/** 按 60fps 推进指定秒数 */
function advance(state: GameState, seconds: number): void {
  const steps = Math.round(seconds * 60);
  for (let i = 0; i < steps; i++) {
    tickGame(state, createEmptyInput(), 1 / 60);
  }
}

describe('喵星档案：敌人图鉴、成就徽章、猫罐头与双猫小窝/皮肤', () => {
  it('存档归一化兼容旧版 Boss 图鉴与最高波次并保留默认原版皮肤/小窝', () => {
    const legacyBoss = createEmptyBossCodex();
    legacyBoss.boss_robovac = { defeated: true, kills: 2, firstWave: 5 };
    const meta = normalizeMetaProgress(
      { cans: 42, unlockedHaruSkins: ['blue_frost'], equippedHaruSkin: 'blue_frost' },
      legacyBoss,
      { bestScore: 5000, bestWave: 11, bestCombo: 18 },
    );

    expect(meta.cans).toBe(42);
    expect(meta.enemyCodex.boss_robovac.defeated).toBe(true);
    expect(meta.enemyCodex.boss_robovac.kills).toBe(2);
    expect(meta.enemyCodex.boss_robovac.firstWave).toBe(5);
    expect(meta.stats.totalBossKills).toBe(2);
    expect(meta.stats.visitedThemes).toEqual(['living', 'balcony', 'study']);
    expect(meta.unlockedHaruSkins).toEqual(['classic', 'blue_frost']);
    expect(meta.equippedHaruSkin).toBe('blue_frost');
    expect(meta.equippedChuyiSkin).toBe('classic');
    expect(meta.equippedNest).toBe('default');

    // 非法/未解锁皮肤值应自动回退 classic
    const safe = normalizeMetaProgress({
      cans: -10,
      equippedHaruSkin: 'sakura_snow',
      equippedNest: 'fish_crown',
    });
    expect(safe.cans).toBe(0);
    expect(safe.equippedHaruSkin).toBe('classic');
    expect(safe.equippedNest).toBe('default');
  });

  it('全 11 种敌人图鉴记录与成就一次性猫罐头奖励（防重复领奖）', () => {
    const meta = createEmptyMetaProgress();
    expect(countDefeatedEnemies(meta)).toBe(0);
    expect(countUnlockedAchievements(meta)).toBe(0);
    expect(ACHIEVEMENT_ORDER.length).toBe(26);
    expect(ENEMY_CODEX_ORDER.length).toBe(11);

    // 录入全部 11 种敌人并累加统计
    for (const kind of ENEMY_CODEX_ORDER) {
      expect(recordEnemyDefeat(meta, kind, 4)).toBe(true);
      expect(recordEnemyDefeat(meta, kind, 8)).toBe(false);
    }
    expect(countDefeatedEnemies(meta)).toBe(11);
    expect(meta.enemyCodex.mouse.kills).toBe(2);
    expect(meta.enemyCodex.mouse.firstWave).toBe(4);

    meta.stats.totalKills = 10;
    meta.stats.totalEliteKills = 3;
    meta.stats.totalBossKills = 1;
    meta.stats.totalBoxesBroken = 10;
    meta.stats.totalCansPicked = 15;
    meta.stats.totalPerfectDodges = 5;
    meta.stats.totalDuoUlts = 1;
    meta.stats.totalBalancedDuoRuns = 1;
    meta.stats.totalFlawlessClears = 1;
    meta.stats.totalDashCancels = 10;
    meta.stats.totalComboSRanks = 3;
    meta.stats.totalComboSSRanks = 1;
    meta.stats.totalComboLegendRanks = 1;
    meta.stats.totalTourCompletes = 1;
    meta.stats.totalDoubleEventsCompleted = 1;
    meta.stats.visitedThemes.push('balcony', 'study', 'onsen');

    const unlocked = evaluateAchievements(meta, {
      wave: 12,
      maxCombo: 60,
      bestWave: 12,
      bestCombo: 60,
      sprint10Clears: 1,
      bossRushClears: 1,
      dailyClears: 3,
      dailyBestStreak: 3,
      dailyUniqueBiases: 3,
    });
    expect(unlocked.length).toBe(26);
    const expectedCans = ACHIEVEMENT_ORDER.reduce((sum, id) => sum + ACHIEVEMENT_DEFS[id].rewardCans, 0);
    expect(meta.cans).toBe(expectedCans);
    expect(meta.totalCansEarned).toBe(expectedCans);

    // 重复评估不应再次发奖
    const again = evaluateAchievements(meta, {
      wave: 15,
      maxCombo: 40,
      bestWave: 15,
      bestCombo: 40,
      sprint10Clears: 3,
      bossRushClears: 2,
    });
    expect(again).toEqual([]);
    expect(meta.cans).toBe(expectedCans);
  });

  it('局内拾取罐头、破箱、击破精英/Boss、合体技与波次通关准确写入统计与猫罐头', () => {
    const state = createGameState(undefined, 10101);
    startNewGame(state, 'haru');
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    state.player.invulnTimer = 10;

    expect(state.meta.stats.totalRuns).toBe(1);
    expect(state.meta.stats.visitedThemes).toContain('living');

    // 先放置一只在场小怪，避免测试拾取罐头时立即触发清波奖励
    const dummy = spawnEnemy(state, 'mouse', { x: 400, y: 200 });
    dummy.hp = 999;

    // 拾取金枪鱼罐头 -> +3 罐头 & totalCansPicked +1
    spawnPickup(state, 'can', state.player.x, state.player.y);
    advance(state, 0.05);
    expect(state.meta.stats.totalCansPicked).toBe(1);
    expect(state.meta.cans).toBe(CAN_REWARDS.pickupCan);
    expect(state.runCansEarned).toBe(CAN_REWARDS.pickupCan);

    // 击杀一只精英发条鼠 -> 图鉴收录、+4 罐头、首次击杀成就(+10 罐)
    const elite = spawnEnemy(state, 'elite_mouse', { x: state.player.x + 28, y: state.player.y });
    elite.hp = 1;
    tickGame(state, { ...createEmptyInput(), attackPressed: true, aimX: elite.x, aimY: elite.y, hasAim: true }, 1 / 60);
    advance(state, 0.25);
    expect(state.meta.enemyCodex.elite_mouse.defeated).toBe(true);
    expect(state.meta.stats.totalEliteKills).toBe(1);
    expect(state.meta.achievements.first_paw).toBe(true);
    expect(state.newAchievements).toContain('first_paw');
    // 精英怪击破后可能当场掉落金枪鱼罐头并被磁吸拾取，按实际拾取数精确核对罐头总账
    expect(state.meta.cans).toBe(
      CAN_REWARDS.pickupCan * state.meta.stats.totalCansPicked +
        CAN_REWARDS.eliteKill +
        ACHIEVEMENT_DEFS.first_paw.rewardCans,
    );

    // 释放合体连携技 -> totalDuoUlts +1 并解锁 duo_symphony 成就
    state.player.synergy = state.player.maxSynergy;
    expect(castDuoUlt(state)).toBe(true);
    expect(state.meta.stats.totalDuoUlts).toBe(1);
    expect(state.meta.achievements.duo_symphony).toBe(true);

    // 击杀场上最后一只小怪等待清波奖励 +5 罐头
    const cansBeforeClear = state.meta.cans;
    dummy.hp = 0;
    state.enemies = [];
    advance(state, 1.4);
    expect(state.waveState).toBe('clear');
    expect(state.meta.cans).toBe(cansBeforeClear + CAN_REWARDS.waveClear);

    // 击破 Boss -> +25 罐头 & boss_slayer 成就 & 清波 +5 罐头
    state.wave = 5;
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    const boss = spawnEnemy(state, 'boss_robovac', { x: state.player.x + 48, y: state.player.y });
    boss.hp = 1;
    const cansBeforeBoss = state.meta.cans;
    state.player.roster.haru.energy = state.player.roster.haru.maxEnergy;
    tickGame(state, { ...createEmptyInput(), ultPressed: true }, 1 / 60);
    advance(state, 0.35);
    expect(state.meta.enemyCodex.boss_robovac.defeated).toBe(true);
    expect(state.meta.stats.totalBossKills).toBe(1);
    expect(state.meta.achievements.boss_slayer).toBe(true);
    expect(state.meta.achievements.wave_3_guard).toBe(true);
    expect(state.meta.cans).toBe(
      cansBeforeBoss +
        CAN_REWARDS.bossKill +
        ACHIEVEMENT_DEFS.boss_slayer.rewardCans +
        ACHIEVEMENT_DEFS.wave_3_guard.rewardCans +
        CAN_REWARDS.waveClear,
    );
  });

  it('双猫皮肤与小窝装扮购买、余额校验、防重复扣款、换装与签名变化', () => {
    const state = createGameState(undefined, 20202);
    const sig0 = getMetaSignature(state.meta);

    // 余额 0 时无法购买收费皮肤或小窝
    expect(HARU_SKIN_ORDER).toHaveLength(4);
    expect(CHUYI_SKIN_ORDER).toHaveLength(4);
    expect(NEST_DECOR_ORDER).toHaveLength(6);
    expect(purchaseCatSkin(state, 'haru', 'blue_frost')).toBe(false);
    expect(purchaseNestDecor(state, 'ribbon_cushion')).toBe(false);
    expect(equipCatSkin(state, 'chuyi', 'moon_lynx')).toBe(false);
    expect(equipNestDecor(state, 'fish_crown')).toBe(false);
    expect(equipCatSkin(state, 'haru', 'latte_cream')).toBe(false);
    expect(equipCatSkin(state, 'chuyi', 'winter_cocoa')).toBe(false);
    expect(equipNestDecor(state, 'cafe_nook')).toBe(false);
    expect(equipNestDecor(state, 'onsen_nook')).toBe(false);

    // 给予足够猫罐头购买 Haru 蓝霜、Chuyi 夕阳赤狮与星月小夜灯
    state.meta.cans = HARU_SKINS.blue_frost.cost + CHUYI_SKINS.crimson_lion.cost + NEST_DECORS.star_rug.cost;
    expect(purchaseCatSkin(state, 'haru', 'blue_frost')).toBe(true);
    expect(state.meta.equippedHaruSkin).toBe('blue_frost');
    // 已拥有皮肤不可重复扣款
    expect(purchaseCatSkin(state, 'haru', 'blue_frost')).toBe(false);

    expect(purchaseCatSkin(state, 'chuyi', 'crimson_lion')).toBe(true);
    expect(state.meta.equippedChuyiSkin).toBe('crimson_lion');

    expect(purchaseNestDecor(state, 'star_rug')).toBe(true);
    expect(state.meta.equippedNest).toBe('star_rug');
    expect(state.meta.cans).toBe(0);

    // 第 4 款限定皮肤、雨夜咖啡窝与晴雪温泉「桧木暖汤窝」购买、规范化与切换
    expect(HARU_SKINS.latte_cream.seasonLabel).toBe('咖啡限定');
    expect(CHUYI_SKINS.winter_cocoa.seasonLabel).toBe('冬季限定');
    expect(NEST_DECORS.cafe_nook.seasonLabel).toBe('咖啡限定');
    expect(NEST_DECORS.onsen_nook.seasonLabel).toBe('温泉限定');
    expect(NEST_DECORS.onsen_nook.frameIndex).toBe(5);
    state.meta.cans =
      HARU_SKINS.latte_cream.cost +
      CHUYI_SKINS.winter_cocoa.cost +
      NEST_DECORS.cafe_nook.cost +
      NEST_DECORS.onsen_nook.cost;
    expect(purchaseCatSkin(state, 'haru', 'latte_cream')).toBe(true);
    expect(purchaseCatSkin(state, 'chuyi', 'winter_cocoa')).toBe(true);
    expect(purchaseNestDecor(state, 'cafe_nook')).toBe(true);
    expect(purchaseNestDecor(state, 'onsen_nook')).toBe(true);
    expect(purchaseNestDecor(state, 'onsen_nook')).toBe(false);
    expect(state.meta.equippedHaruSkin).toBe('latte_cream');
    expect(state.meta.equippedChuyiSkin).toBe('winter_cocoa');
    expect(state.meta.equippedNest).toBe('onsen_nook');
    expect(state.meta.cans).toBe(0);
    const normalizedNew = normalizeMetaProgress({
      unlockedHaruSkins: ['classic', 'latte_cream'],
      unlockedChuyiSkins: ['classic', 'winter_cocoa'],
      unlockedNests: ['default', 'cafe_nook', 'onsen_nook'],
      equippedHaruSkin: 'latte_cream',
      equippedChuyiSkin: 'winter_cocoa',
      equippedNest: 'onsen_nook',
    });
    expect(normalizedNew.equippedHaruSkin).toBe('latte_cream');
    expect(normalizedNew.equippedChuyiSkin).toBe('winter_cocoa');
    expect(normalizedNew.equippedNest).toBe('onsen_nook');

    // 支持自由切回原版与再装备
    expect(equipCatSkin(state, 'haru', 'classic')).toBe(true);
    expect(state.meta.equippedHaruSkin).toBe('classic');
    expect(equipCatSkin(state, 'haru', 'blue_frost')).toBe(true);
    expect(equipNestDecor(state, 'default')).toBe(true);
    expect(equipNestDecor(state, 'star_rug')).toBe(true);
    expect(state.audioEvents.some((e) => e.type === 'shop_buy')).toBe(true);
    expect(state.audioEvents.some((e) => e.type === 'skin_equip')).toBe(true);

    // 签名必须发生变化以触发主循环自动落盘
    expect(getMetaSignature(state.meta)).not.toBe(sig0);
  });
});

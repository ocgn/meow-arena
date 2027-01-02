import { describe, expect, it } from 'vitest';
import { createEmptyMetaProgress } from '../src/game/meta';
import {
  buildPreloadSummary,
  computeBootFadeDelayMs,
  computePreloadProgress,
  formatPreloadBytes,
  getPreloadStageText,
} from '../src/game/preload';
import {
  ACHIEVEMENT_MILESTONES,
  createMilestoneToastState,
  dismissActiveMilestoneToast,
  enqueueAchievementMilestones,
  enqueueMilestonePreview,
  getMilestoneForCount,
  getMilestoneToastSignature,
  getMilestoneToastVisual,
  getNextMilestone,
  MILESTONE_TIMING,
  tickMilestoneToasts,
} from '../src/game/milestone-toast';
import {
  advanceMilestoneToasts,
  createEmptyInput,
  createGameState,
  dismissMilestoneToast,
  spawnEnemy,
  startCustomRoom,
  startNewGame,
  tickGame,
  triggerMilestoneToastPreview,
} from '../src/game/simulation';
import { createDefaultCustomRoomConfig } from '../src/game/custom-room';
import { SPRITE_ASSET_MANIFEST } from '../src/render/assets';

describe('离线静态资源预加载进度纯逻辑', () => {
  it('按数量(35%)与字节(65%)加权计算，严格单调不回退且未完成封顶 99%', () => {
    const p1 = computePreloadProgress({
      loadedCount: 2,
      totalCount: 38,
      loadedBytes: 44000,
      totalBytes: 116846,
      currentAssetLabel: 'Chuyi 长毛狮鬃精灵表',
      elapsedMs: 120,
    });
    expect(p1.complete).toBe(false);
    // 大精灵表权重更高，进度显著大于 2/38 ≈ 5.3%
    expect(p1.percent).toBeGreaterThan(20);
    expect(p1.percent).toBeLessThan(100);

    // 即使传入更小数值，previousRatio 仍确保不倒退
    const p2 = computePreloadProgress({
      loadedCount: 1,
      totalCount: 38,
      loadedBytes: 1000,
      totalBytes: 116846,
      previousRatio: p1.ratio,
    });
    expect(p2.ratio).toBe(p1.ratio);

    // 全部完成但有失败文件时不能标记为 complete
    const pFail = computePreloadProgress({
      loadedCount: 38,
      totalCount: 38,
      loadedBytes: 116846,
      totalBytes: 116846,
      failedFiles: ['haru_sheet.png'],
    });
    expect(pFail.complete).toBe(false);
    expect(pFail.percent).toBeLessThan(100);
    expect(pFail.stageText).toContain('重试');

    const pDone = computePreloadProgress({
      loadedCount: 38,
      totalCount: 38,
      loadedBytes: 116846,
      totalBytes: 116846,
      elapsedMs: 320,
    });
    expect(pDone.complete).toBe(true);
    expect(pDone.percent).toBe(100);
    expect(pDone.ratio).toBe(1);
    expect(buildPreloadSummary(pDone)).toContain('38/38');
    expect(buildPreloadSummary(pDone)).toContain('114 KB');
  });

  it('阶段文案、字节格式化与淡出延迟覆盖全部边界区间', () => {
    expect(formatPreloadBytes(0)).toBe('0 B');
    expect(formatPreloadBytes(512)).toBe('512 B');
    expect(formatPreloadBytes(2048)).toBe('2 KB');
    expect(getPreloadStageText(0.05)).toContain('唤醒');
    expect(getPreloadStageText(0.2)).toContain('Haru');
    expect(getPreloadStageText(0.45)).toContain('Chuyi');
    expect(getPreloadStageText(0.7)).toContain('纸箱');
    expect(getPreloadStageText(0.9)).toContain('音轨');
    expect(getPreloadStageText(1)).toContain('就绪');
    expect(computeBootFadeDelayMs(50)).toBeGreaterThan(computeBootFadeDelayMs(500));
  });

  it('SPRITE_ASSET_MANIFEST 清单唯一、权重合法且均为 PNG 静态资产', () => {
    const manifestFiles = SPRITE_ASSET_MANIFEST.map((e) => e.file);
    const uniqueFiles = new Set(manifestFiles);
    const uniqueKeys = new Set(SPRITE_ASSET_MANIFEST.map((e) => e.key));
    expect(SPRITE_ASSET_MANIFEST).toHaveLength(40);
    expect(uniqueKeys.size).toBe(SPRITE_ASSET_MANIFEST.length);
    expect(uniqueFiles.size).toBe(SPRITE_ASSET_MANIFEST.length);
    for (const entry of SPRITE_ASSET_MANIFEST) {
      expect(entry.file.endsWith('.png')).toBe(true);
      expect(entry.label.length).toBeGreaterThan(0);
      expect(entry.estimatedBytes).toBeGreaterThan(0);
    }
  });
});

describe('游戏内成就里程碑弹窗队列与模拟联动', () => {
  it('精准命中 5/10/15/20/24 里程碑节点并支持同批解锁反推与去重', () => {
    expect(ACHIEVEMENT_MILESTONES).toEqual([5, 10, 15, 20, 24]);
    expect(getMilestoneForCount(4)).toBeNull();
    expect(getMilestoneForCount(5)?.label).toBe('铜爪里程碑');
    expect(getMilestoneForCount(10)?.label).toBe('银霜里程碑');
    expect(getMilestoneForCount(15)?.label).toBe('金鬃里程碑');
    expect(getMilestoneForCount(20)?.label).toBe('星辉里程碑');
    expect(getMilestoneForCount(24)?.label).toBe('喵星大满贯');
    expect(getNextMilestone(0)?.count).toBe(5);
    expect(getNextMilestone(24)).toBeNull();

    const ts = createMilestoneToastState();
    // 从 3 项一口气解锁 2 项至 5 项，第 2 项应准确触发铜爪里程碑
    const added = enqueueAchievementMilestones(ts, ['first_paw', 'wave_3_guard'], 5);
    expect(added).toBe(2);
    expect(ts.active?.achievementId).toBe('first_paw');
    expect(ts.active?.unlockedCount).toBe(4);
    expect(ts.active?.milestone).toBeNull();
    expect(ts.queue[0]?.achievementId).toBe('wave_3_guard');
    expect(ts.queue[0]?.unlockedCount).toBe(5);
    expect(ts.queue[0]?.milestone?.id).toBe('bronze_paw');
    expect(ts.queue[0]?.rarity).toBe('gold');

    // 重复 ID 自动去重
    expect(enqueueAchievementMilestones(ts, ['first_paw'], 5)).toBe(0);
    expect(ts.queue).toHaveLength(1);
  });

  it('完整推进滑入 → 停留 → 滑出时间轴、点击提前关闭与积压加速', () => {
    const ts = createMilestoneToastState();
    enqueueAchievementMilestones(ts, ['first_paw', 'wave_3_guard', 'box_breaker', 'combo_25'], 4);
    expect(ts.active?.achievementId).toBe('first_paw');
    expect(getMilestoneToastVisual(ts).phase).toBe('entering');
    expect(ts.queue).toHaveLength(3);
    // 队列积压 ≥ 2 时压缩停留时间快速轮播
    expect(getMilestoneToastVisual(ts).holdDuration).toBe(MILESTONE_TIMING.holdQueueFast);

    tickMilestoneToasts(ts, 0.25);
    expect(getMilestoneToastVisual(ts).phase).toBe('entering');
    tickMilestoneToasts(ts, 0.15);
    expect(getMilestoneToastVisual(ts).phase).toBe('holding');
    const ratioA = getMilestoneToastVisual(ts).remainingRatio;
    tickMilestoneToasts(ts, 0.2);
    const ratioB = getMilestoneToastVisual(ts).remainingRatio;
    expect(ratioB).toBeLessThan(ratioA);

    // 点击提前关闭并切换至下一条
    const prevSig = getMilestoneToastSignature(ts);
    expect(dismissActiveMilestoneToast(ts)).toBe(true);
    expect(ts.active?.achievementId).toBe('wave_3_guard');
    expect(getMilestoneToastSignature(ts)).not.toBe(prevSig);

    // 逐条推进到完全清空
    for (let i = 0; i < 60; i++) {
      tickMilestoneToasts(ts, 0.25);
    }
    expect(ts.active).toBeNull();
    expect(ts.queue).toHaveLength(0);
    expect(ts.totalShown).toBe(4);
  });

  it('试播弹窗严格零污染 seenIds、totalShown 与真实存档', () => {
    const ts = createMilestoneToastState();
    const meta = createEmptyMetaProgress();
    const preview = enqueueMilestonePreview(ts, meta);
    expect(preview.isPreview).toBe(true);
    expect(ts.active?.isPreview).toBe(true);
    expect(ts.seenIds).toHaveLength(0);
    expect(ts.totalShown).toBe(0);

    // 再次试播原地替换不堆积
    enqueueMilestonePreview(ts, meta);
    expect(ts.queue).toHaveLength(0);
    expect(dismissActiveMilestoneToast(ts)).toBe(true);
    expect(ts.active).toBeNull();
  });

  it('模拟层实时解锁成就自动入队弹窗，且沙盒挑战房零触发、暂停态照常消散', () => {
    const state = createGameState(undefined, 4401);
    startNewGame(state, 'haru');
    state.waveState = 'fighting';
    state.pendingSpawns = [];
    const foe = spawnEnemy(state, 'mouse', { x: state.player.x + 24, y: state.player.y });
    foe.hp = 1;
    // 明确朝敌人瞄准并持续挥爪击退首敌触发 first_paw 成就
    for (let i = 0; i < 30; i++) {
      tickGame(
        state,
        {
          ...createEmptyInput(),
          aimX: foe.x,
          aimY: foe.y,
          hasAim: true,
          attackPressed: i === 0,
          attackHeld: true,
        },
        1 / 60,
      );
    }
    expect(state.kills).toBeGreaterThanOrEqual(1);
    expect(state.meta.achievements.first_paw).toBe(true);
    expect(state.milestoneToasts.active?.achievementId).toBe('first_paw');

    // 模拟处于暂停状态仍可正常推进消散
    state.phase = 'paused';
    for (let i = 0; i < 20; i++) {
      advanceMilestoneToasts(state, 0.25);
    }
    expect(state.milestoneToasts.active).toBeNull();

    // 预览不污染猫罐头与成就
    const cansBefore = state.meta.cans;
    triggerMilestoneToastPreview(state);
    expect(state.milestoneToasts.active?.isPreview).toBe(true);
    expect(state.meta.cans).toBe(cansBefore);
    expect(dismissMilestoneToast(state)).toBe(true);

    // 自定义挑战房严格零触发真实成就弹窗（确实击杀但绝不解锁）
    const sandbox = createGameState(undefined, 4402);
    startCustomRoom(sandbox, createDefaultCustomRoomConfig(), 'chuyi');
    sandbox.waveState = 'fighting';
    sandbox.pendingSpawns = [];
    const sFoe = spawnEnemy(sandbox, 'mouse', { x: sandbox.player.x + 64, y: sandbox.player.y });
    sFoe.hp = 1;
    for (let i = 0; i < 40; i++) {
      tickGame(
        sandbox,
        {
          ...createEmptyInput(),
          aimX: sFoe.x,
          aimY: sFoe.y,
          hasAim: true,
          attackPressed: i === 0,
          attackHeld: true,
        },
        1 / 60,
      );
    }
    expect(sandbox.kills).toBeGreaterThanOrEqual(1);
    expect(sandbox.meta.achievements.first_paw).toBe(false);
    expect(sandbox.milestoneToasts.active).toBeNull();
  });
});

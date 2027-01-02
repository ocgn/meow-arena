/**
 * 《喵星竞技场（Meow Arena）》浏览器入口
 * 负责：
 * - 加载精细像素精灵表与头像
 * - 管理 localStorage 最高分存档
 * - 捕获键鼠输入（支持固定步长 60fps 模拟）
 * - 驱动渲染器、程序化音效与 UI 覆盖层
 */

import './styles.css';
import { RetroAudio } from './audio/sfx';
import {
  AFFIX_STORAGE_KEY,
  normalizeBossAffixes,
} from './game/affixes';
import {
  ENDLESS_TRIAL_STORAGE_KEY,
  type EndlessTrialConfig,
  normalizeEndlessTrialConfig,
} from './game/endless-trial';
import {
  BOSS_CODEX_ORDER,
  createEmptyBossCodex,
  normalizeBossCodex,
} from './game/codex';
import {
  getMetaSignature,
  META_STORAGE_KEY,
  normalizeMetaProgress,
} from './game/meta';
import {
  createEmptyDailyRecord,
  DAILY_STORAGE_KEY,
  getBeijingDateKey,
  getDailyChallengeConfig,
  getDailyRecordSignature,
  normalizeDailyRecord,
} from './game/daily';
import {
  createEmptyModeRecords,
  filterBattleHistory,
  getBattleHistorySignature,
  getModeRecordsSignature,
  HISTORY_STORAGE_KEY,
  MODE_STORAGE_KEY,
  normalizeBattleHistory,
  normalizeModeRecords,
  type HistoryFilterMode,
} from './game/modes';
import {
  getMicroRecordsSignature,
  MICRO_CHALLENGE_STORAGE_KEY,
  normalizeMicroRecords,
  type MicroChallengeId,
  type MicroChallengeRecords,
} from './game/micro-challenges';
import {
  ACCESSIBILITY_STORAGE_KEY,
  type AccessibilitySettings,
  bindActionKey,
  type BindableAction,
  clampShakeIntensity,
  codeMatchesAction,
  createDefaultAccessibilitySettings,
  isAnyActionKeyHeld,
  normalizeAccessibilitySettings,
} from './game/settings';
import {
  COMPANION_CMD_STORAGE_KEY,
  COMPANION_STORAGE_KEY,
  normalizeCompanionCommand,
  normalizeCompanionEnabled,
} from './game/companion-ai';
import {
  COOP_STORAGE_KEY,
  createEmptyP2Input,
  isP2ControlCode,
  normalizeCoopEnabled,
  P2_KEY_MAP,
} from './game/coop';
import {
  createDefaultCustomRoomConfig,
  createEmptyCustomRoomBadges,
  CUSTOM_ROOM_BADGES_STORAGE_KEY,
  CUSTOM_ROOM_BOOKMARKS_STORAGE_KEY,
  CUSTOM_ROOM_STORAGE_KEY,
  type CustomRoomBadgesData,
  type CustomRoomBookmark,
  type CustomRoomConfig,
  decodeCustomRoomCode,
  getCustomRoomBadgesSignature,
  normalizeCustomRoomBadges,
  normalizeCustomRoomBookmarks,
  normalizeCustomRoomConfig,
} from './game/custom-room';
import { PwaController } from './ui/pwa-controller';
import { getSkitHitZone } from './game/skit';
import {
  createEmptySkitCodex,
  getSkitCodexSignature,
  normalizeSkitCodex,
  SKIT_CODEX_STORAGE_KEY,
} from './game/skit-codex';
import type { ToyboxItemId } from './game/toybox';
import {
  advanceMilestoneToasts,
  advanceSkit,
  autoFillToyboxDisplay,
  setPolaroidFrame,
  togglePolaroidStickers,
  chooseUpgrade,
  clearCatAccessories,
  clearToyboxDisplay,
  createEmptyInput,
  createGameState,
  cycleCompanionCommand,
  dismissMilestoneToast,
  equipCatSkin,
  equipNestDecor,
  equipTitle,
  purchaseAccessory,
  purchaseCatSkin,
  purchaseNestDecor,
  replayVictorySkit,
  resetTrainingDojo,
  returnToTitle,
  selectStartCat,
  selectStartMode,
  selectStartTheme,
  setCompanionAiEnabled,
  setCompanionCommand,
  setCoopEnabled,
  setCustomRoomBadges,
  setDailyChallenge,
  setEndlessTrialConfig,
  setMicroRecords,
  setSelectedAffixes,
  setSkitCodex,
  setSkitsEnabled,
  skipSkit,
  startCustomRoom,
  startMicroChallenge,
  startNewGame,
  startTrainingDojo,
  syncGameSkitCodex,
  syncToyboxFromProgress,
  tickGame,
  toggleCatAccessory,
  toggleCompanionAi,
  toggleCoopMode,
  toggleEndlessDualBoss,
  toggleEndlessTourLoop,
  togglePause,
  toggleToyboxDisplay,
  toggleSelectedAffix,
  toggleTrainingAutoRefill,
  toggleTrainingSparring,
  triggerMilestoneToastPreview,
} from './game/simulation';
import {
  cycleTouchMode,
  detectTouchDeviceHint,
  normalizeTouchMode,
  shouldShowTouchControls,
  TOUCH_STORAGE_KEY,
  type TouchControlMode,
} from './game/touch';
import {
  type AccessoryId,
  type ArenaThemeId,
  type BattleHistoryEntry,
  type BossAffixId,
  type BossCodexData,
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  type CatId,
  type CompanionCommand,
  type DailyRecord,
  type EquippedAccessories,
  type GameMode,
  type HighScoreData,
  type InputState,
  type MetaProgressData,
  type ModeRecords,
  type NestDecorId,
  type PolaroidFrameId,
  type SkitCodexData,
  type TitleId,
  type UpgradeId,
} from './game/types';
import { loadSpriteAssets } from './render/assets';
import {
  buildPreloadSummary,
  computeBootFadeDelayMs,
  formatPreloadBytes,
  type SpriteLoadProgress,
} from './game/preload';
import { GameRenderer } from './render/renderer';
import { downloadComparisonChartPng } from './render/compare-chart';
import { downloadPolaroidPng } from './render/polaroid-card';
import { downloadShareCardPng } from './render/share-card';
import type { PolaroidSnapshot } from './game/polaroid';
import { UiOverlay } from './ui/overlay';
import { TouchControls } from './ui/touch-controls';

const STORAGE_KEY = 'meow-arena-highscore-v1';
const CODEX_STORAGE_KEY = 'meow-arena-boss-codex-v1';
const FIXED_DT = 1 / 60;

/** 读取本地 Boss 图鉴记录 */
function loadBossCodex(): BossCodexData {
  try {
    const raw = window.localStorage.getItem(CODEX_STORAGE_KEY);
    if (!raw) return createEmptyBossCodex();
    return normalizeBossCodex(JSON.parse(raw) as Partial<BossCodexData>);
  } catch {
    return createEmptyBossCodex();
  }
}

/** 写入本地 Boss 图鉴记录 */
function saveBossCodex(codex: BossCodexData): void {
  try {
    window.localStorage.setItem(CODEX_STORAGE_KEY, JSON.stringify(codex));
  } catch {
    // 忽略存储限制异常
  }
}

/** 计算图鉴击破总次数（用于检测变更触发落盘） */
function getCodexTotalKills(codex: BossCodexData): number {
  return BOSS_CODEX_ORDER.reduce((sum, id) => sum + (codex[id]?.kills ?? 0), 0);
}

/** 读取本地最高分记录 */
function loadHighScore(): HighScoreData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { bestScore: 0, bestWave: 0, bestCombo: 0 };
    const parsed = JSON.parse(raw) as Partial<HighScoreData>;
    return {
      bestScore: typeof parsed.bestScore === 'number' ? parsed.bestScore : 0,
      bestWave: typeof parsed.bestWave === 'number' ? parsed.bestWave : 0,
      bestCombo: typeof parsed.bestCombo === 'number' ? parsed.bestCombo : 0,
    };
  } catch {
    return { bestScore: 0, bestWave: 0, bestCombo: 0 };
  }
}

/** 写入本地最高分记录 */
function saveHighScore(data: HighScoreData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // 忽略存储限制异常
  }
}

/** 读取本地局外档案（自动合并旧版最高分与 Boss 图鉴） */
function loadMetaProgress(bossCodex: BossCodexData, highScore: HighScoreData): MetaProgressData {
  try {
    const raw = window.localStorage.getItem(META_STORAGE_KEY);
    if (!raw) return normalizeMetaProgress(null, bossCodex, highScore);
    return normalizeMetaProgress(JSON.parse(raw) as Partial<MetaProgressData>, bossCodex, highScore);
  } catch {
    return normalizeMetaProgress(null, bossCodex, highScore);
  }
}

/** 写入本地局外档案 */
function saveMetaProgress(meta: MetaProgressData): void {
  try {
    window.localStorage.setItem(META_STORAGE_KEY, JSON.stringify(meta));
  } catch {
    // 忽略存储限制异常
  }
}

/** 读取本地挑战模式通关纪录 */
function loadModeRecords(): ModeRecords {
  try {
    const raw = window.localStorage.getItem(MODE_STORAGE_KEY);
    if (!raw) return createEmptyModeRecords();
    return normalizeModeRecords(JSON.parse(raw) as Partial<ModeRecords>);
  } catch {
    return createEmptyModeRecords();
  }
}

/** 写入本地挑战模式通关纪录 */
function saveModeRecords(records: ModeRecords): void {
  try {
    window.localStorage.setItem(MODE_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // 忽略存储限制异常
  }
}

/** 读取本地最近 5 局历史战斗简报 */
function loadBattleHistory(): BattleHistoryEntry[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    return normalizeBattleHistory(JSON.parse(raw));
  } catch {
    return [];
  }
}

/** 写入本地最近 5 局历史战斗简报 */
function saveBattleHistory(history: BattleHistoryEntry[]): void {
  try {
    window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history));
  } catch {
    // 忽略存储限制异常
  }
}

/** 读取本地限时微挑战纪录（独立键 meow-arena-micro-v1） */
function loadMicroRecords(dateKey: string): MicroChallengeRecords {
  try {
    const raw = window.localStorage.getItem(MICRO_CHALLENGE_STORAGE_KEY);
    if (!raw) return normalizeMicroRecords(null, dateKey);
    return normalizeMicroRecords(JSON.parse(raw) as Partial<MicroChallengeRecords>, dateKey);
  } catch {
    return normalizeMicroRecords(null, dateKey);
  }
}

/** 写入本地限时微挑战纪录 */
function saveMicroRecords(records: MicroChallengeRecords): void {
  try {
    window.localStorage.setItem(MICRO_CHALLENGE_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // 忽略存储限制异常
  }
}

/** 读取本地每日随机种子挑战纪录 */
function loadDailyRecord(dateKey: string): DailyRecord {
  try {
    const raw = window.localStorage.getItem(DAILY_STORAGE_KEY);
    if (!raw) return { ...createEmptyDailyRecord(), todayDateKey: dateKey };
    return normalizeDailyRecord(JSON.parse(raw) as Partial<DailyRecord>, dateKey);
  } catch {
    return { ...createEmptyDailyRecord(), todayDateKey: dateKey };
  }
}

/** 写入本地每日随机种子挑战纪录 */
function saveDailyRecord(record: DailyRecord): void {
  try {
    window.localStorage.setItem(DAILY_STORAGE_KEY, JSON.stringify(record));
  } catch {
    // 忽略存储限制异常
  }
}

/** 读取本地触控手柄显示偏好 */
function loadTouchMode(): TouchControlMode {
  try {
    return normalizeTouchMode(window.localStorage.getItem(TOUCH_STORAGE_KEY));
  } catch {
    return 'auto';
  }
}

/** 写入本地触控手柄显示偏好 */
function saveTouchMode(mode: TouchControlMode): void {
  try {
    window.localStorage.setItem(TOUCH_STORAGE_KEY, mode);
  } catch {
    // 忽略存储限制异常
  }
}

/** 读取本地无障碍与自定义键位设置 */
function loadAccessibilitySettings(): AccessibilitySettings {
  try {
    const raw = window.localStorage.getItem(ACCESSIBILITY_STORAGE_KEY);
    if (!raw) return createDefaultAccessibilitySettings();
    return normalizeAccessibilitySettings(JSON.parse(raw) as Partial<AccessibilitySettings>);
  } catch {
    return createDefaultAccessibilitySettings();
  }
}

/** 写入本地无障碍与自定义键位设置 */
function saveAccessibilitySettings(settings: AccessibilitySettings): void {
  try {
    window.localStorage.setItem(ACCESSIBILITY_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // 忽略存储限制异常
  }
}

/** 读取本地智能 AI 伙伴实验开关偏好 */
function loadCompanionEnabled(): boolean {
  try {
    return normalizeCompanionEnabled(window.localStorage.getItem(COMPANION_STORAGE_KEY));
  } catch {
    return false;
  }
}

/** 写入本地智能 AI 伙伴实验开关偏好 */
function saveCompanionEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(COMPANION_STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // 忽略存储限制异常
  }
}

/** 读取本地 AI 伙伴战术指令偏好 */
function loadCompanionCommand(): CompanionCommand {
  try {
    return normalizeCompanionCommand(window.localStorage.getItem(COMPANION_CMD_STORAGE_KEY));
  } catch {
    return 'guard';
  }
}

/** 写入本地 AI 伙伴战术指令偏好 */
function saveCompanionCommand(cmd: CompanionCommand): void {
  try {
    window.localStorage.setItem(COMPANION_CMD_STORAGE_KEY, cmd);
  } catch {
    // 忽略存储限制异常
  }
}

/** 读取本地双人同屏合作模式开关偏好 */
function loadCoopEnabled(): boolean {
  try {
    return normalizeCoopEnabled(window.localStorage.getItem(COOP_STORAGE_KEY));
  } catch {
    return false;
  }
}

/** 读取进阶 Boss 挑战词缀勾选偏好 */
function loadSelectedAffixes(): BossAffixId[] {
  try {
    return normalizeBossAffixes(window.localStorage.getItem(AFFIX_STORAGE_KEY));
  } catch {
    return [];
  }
}

/** 写入进阶 Boss 挑战词缀勾选偏好 */
function saveSelectedAffixes(affixes: readonly BossAffixId[]): void {
  try {
    window.localStorage.setItem(AFFIX_STORAGE_KEY, JSON.stringify(normalizeBossAffixes(affixes)));
  } catch {
    // 忽略存储限制异常
  }
}

/** 读取无尽守护试炼开关偏好（巡礼周目词缀 / 高波次双 Boss 同屏试炼） */
function loadEndlessTrialConfig(): EndlessTrialConfig {
  try {
    const raw = window.localStorage.getItem(ENDLESS_TRIAL_STORAGE_KEY);
    if (!raw) return { tourLoopAffix: false, dualBossTrial: false };
    return normalizeEndlessTrialConfig(JSON.parse(raw));
  } catch {
    return { tourLoopAffix: false, dualBossTrial: false };
  }
}

/** 写入无尽守护试炼开关偏好（独立键存储，零污染其他存档） */
function saveEndlessTrialConfig(config: EndlessTrialConfig): void {
  try {
    window.localStorage.setItem(
      ENDLESS_TRIAL_STORAGE_KEY,
      JSON.stringify(normalizeEndlessTrialConfig(config)),
    );
  } catch {
    // 忽略存储限制异常
  }
}

/** 读取双猫羁绊剧情图鉴收录记录（独立键 meow-arena-skit-codex-v1） */
function loadSkitCodex(): SkitCodexData {
  try {
    const raw = window.localStorage.getItem(SKIT_CODEX_STORAGE_KEY);
    if (!raw) return createEmptySkitCodex();
    return normalizeSkitCodex(JSON.parse(raw) as Partial<SkitCodexData>);
  } catch {
    return createEmptySkitCodex();
  }
}

/** 写入双猫羁绊剧情图鉴收录记录 */
function saveSkitCodex(codex: SkitCodexData): void {
  try {
    window.localStorage.setItem(
      SKIT_CODEX_STORAGE_KEY,
      JSON.stringify(normalizeSkitCodex(codex)),
    );
  } catch {
    // 忽略存储限制异常
  }
}

/** 写入本地双人同屏合作模式开关偏好 */
function saveCoopEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(COOP_STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // 忽略存储限制异常
  }
}

/** 读取本地自定义挑战房草稿配置 */
function loadCustomRoomDraft(): CustomRoomConfig {
  try {
    const raw = window.localStorage.getItem(CUSTOM_ROOM_STORAGE_KEY);
    if (!raw) return createDefaultCustomRoomConfig();
    return normalizeCustomRoomConfig(JSON.parse(raw) as Partial<CustomRoomConfig>);
  } catch {
    return createDefaultCustomRoomConfig();
  }
}

/** 写入本地自定义挑战房草稿配置 */
function saveCustomRoomDraft(config: CustomRoomConfig): void {
  try {
    window.localStorage.setItem(
      CUSTOM_ROOM_STORAGE_KEY,
      JSON.stringify(normalizeCustomRoomConfig(config)),
    );
  } catch {
    // 忽略存储限制异常
  }
}

/** 读取本地好友短码收藏夹（独立键存储，最多 6 条） */
function loadCustomRoomBookmarks(): CustomRoomBookmark[] {
  try {
    const raw = window.localStorage.getItem(CUSTOM_ROOM_BOOKMARKS_STORAGE_KEY);
    if (!raw) return [];
    return normalizeCustomRoomBookmarks(JSON.parse(raw));
  } catch {
    return [];
  }
}

/** 写入本地好友短码收藏夹（独立键存储） */
function saveCustomRoomBookmarks(list: readonly CustomRoomBookmark[]): void {
  try {
    window.localStorage.setItem(
      CUSTOM_ROOM_BOOKMARKS_STORAGE_KEY,
      JSON.stringify(normalizeCustomRoomBookmarks(list)),
    );
  } catch {
    // 忽略存储限制异常
  }
}

/** 读取自定义挑战房纯外观纪念角标（独立键存储，不计入常规成就与猫罐头） */
function loadCustomRoomBadges(): CustomRoomBadgesData {
  try {
    const raw = window.localStorage.getItem(CUSTOM_ROOM_BADGES_STORAGE_KEY);
    if (!raw) return createEmptyCustomRoomBadges();
    return normalizeCustomRoomBadges(JSON.parse(raw));
  } catch {
    return createEmptyCustomRoomBadges();
  }
}

/** 写入自定义挑战房纯外观纪念角标（独立键存储） */
function saveCustomRoomBadges(badges: CustomRoomBadgesData): void {
  try {
    window.localStorage.setItem(
      CUSTOM_ROOM_BADGES_STORAGE_KEY,
      JSON.stringify(normalizeCustomRoomBadges(badges)),
    );
  } catch {
    // 忽略存储限制异常
  }
}

/** 探测当前设备是否具备触控/窄屏特征 */
function probeTouchDevice(): boolean {
  const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const maxTouchPoints = typeof navigator !== 'undefined' ? navigator.maxTouchPoints || 0 : 0;
  return detectTouchDeviceHint({
    hasCoarsePointer: coarse,
    maxTouchPoints,
    viewportWidth: window.innerWidth,
  });
}

/** 更新离线静态资源预加载进度屏 UI */
function updateBootLoader(progress: SpriteLoadProgress): void {
  const loader = document.getElementById('boot-loader');
  if (!loader) return;
  const stageEl = document.getElementById('boot-stage');
  const barEl = document.getElementById('boot-bar-fill');
  const runnerEl = document.getElementById('boot-runner');
  const assetEl = document.getElementById('boot-asset');
  const pctEl = document.getElementById('boot-pct');
  const statsEl = document.getElementById('boot-stats');
  const errorBox = document.getElementById('boot-error');
  const pct = Math.max(0, Math.min(100, progress.percent));
  if (stageEl) stageEl.textContent = progress.stageText;
  if (barEl) barEl.style.width = `${Math.max(4, pct)}%`;
  if (runnerEl) runnerEl.style.left = `${Math.max(4, Math.min(98, pct))}%`;
  if (assetEl) {
    assetEl.textContent = progress.complete
      ? '全部精灵表解码完成'
      : `载入：${progress.currentAssetLabel}`;
  }
  if (pctEl) pctEl.textContent = `${pct}%`;
  if (statsEl) {
    statsEl.textContent = progress.complete
      ? buildPreloadSummary(progress)
      : `${progress.loadedCount} / ${progress.totalCount} 项 · ${formatPreloadBytes(progress.loadedBytes)} / ${formatPreloadBytes(progress.totalBytes)}`;
  }
  if (errorBox) errorBox.hidden = progress.failedFiles.length === 0;
  loader.dataset.complete = progress.complete ? 'true' : 'false';
}

/** 在加载异常时切换为友好重试态 */
function showBootError(error: unknown, onRetry: () => void): void {
  const loader = document.getElementById('boot-loader');
  const stageEl = document.getElementById('boot-stage');
  const errorBox = document.getElementById('boot-error');
  const errorText = document.getElementById('boot-error-text');
  const retryBtn = document.getElementById('boot-retry-btn') as HTMLButtonElement | null;
  if (loader) {
    loader.classList.remove('is-leaving');
    loader.dataset.error = 'true';
  }
  if (stageEl) stageEl.textContent = '像素素材未能完整载入';
  if (errorText) {
    errorText.textContent = error instanceof Error ? error.message : '请检查本地服务或网络状态后重试。';
  }
  if (errorBox) errorBox.hidden = false;
  if (retryBtn) {
    retryBtn.onclick = () => {
      if (loader) delete loader.dataset.error;
      if (errorBox) errorBox.hidden = true;
      onRetry();
    };
  }
}

/** 加载完成后平滑淡出并移除离线预加载屏 */
function dismissBootLoader(elapsedMs: number): void {
  const loader = document.getElementById('boot-loader');
  if (!loader) return;
  const delayMs = computeBootFadeDelayMs(elapsedMs);
  window.setTimeout(() => {
    loader.classList.add('is-leaving');
    window.setTimeout(() => {
      loader.remove();
    }, 300);
  }, delayMs);
}

async function bootstrap(): Promise<void> {
  const appEl = document.getElementById('app') as HTMLElement;
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
  const overlayEl = document.getElementById('ui-overlay') as HTMLElement;
  canvas.width = CANVAS_WIDTH;
  canvas.height = CANVAS_HEIGHT;

  // 并发加载全部 38 项精细像素精灵表，并实时驱动离线进度动画
  const bootStartTs = performance.now();
  let lastProgress: SpriteLoadProgress | null = null;
  let assets: Awaited<ReturnType<typeof loadSpriteAssets>>;
  try {
    assets = await loadSpriteAssets({
      onProgress: (progress) => {
        lastProgress = progress;
        updateBootLoader(progress);
      },
    });
  } catch (err) {
    showBootError(err, () => {
      void bootstrap();
    });
    return;
  }
  if (lastProgress) {
    updateBootLoader(lastProgress);
  }
  dismissBootLoader(performance.now() - bootStartTs);
  document.body.dataset.bootReady = 'true';
  const audio = new RetroAudio();
  const renderer = new GameRenderer(canvas, assets);
  const initialHigh = loadHighScore();
  const initialCodex = loadBossCodex();
  const initialMeta = loadMetaProgress(initialCodex, initialHigh);
  const initialModes = loadModeRecords();
  const initialHistory = loadBattleHistory();
  const initialDateKey = getBeijingDateKey(Date.now());
  const initialDailyConfig = getDailyChallengeConfig(initialDateKey);
  const initialDailyRecord = loadDailyRecord(initialDateKey);
  const state = createGameState(
    initialHigh,
    (Date.now() & 0xffffffff) | 1,
    initialCodex,
    initialMeta,
    initialModes,
    initialHistory,
    initialDailyConfig,
    initialDailyRecord,
  );

  let touchMode: TouchControlMode = loadTouchMode();
  let touchDeviceHint = probeTouchDevice();
  let accessibility: AccessibilitySettings = loadAccessibilitySettings();
  // 应用持久化的智能 AI 伙伴实验开关与战术指令偏好（默认关闭 / 护主）
  setCompanionAiEnabled(state, loadCompanionEnabled());
  setCompanionCommand(state, loadCompanionCommand(), false);
  // 若玩家上次启用了双人同屏合作模式，则优先生效并关闭 AI 协战
  if (loadCoopEnabled()) {
    setCoopEnabled(state, true);
  }
  // 恢复进阶 Boss 挑战词缀偏好（默认全部关闭）
  setSelectedAffixes(state, loadSelectedAffixes());
  // 恢复无尽守护试炼开关偏好（巡礼周目词缀 / 高波次双 Boss，默认全部关闭）
  setEndlessTrialConfig(state, loadEndlessTrialConfig());
  // 恢复自定义挑战房草稿、好友短码收藏夹与纯外观纪念角标（均使用独立键，零常规存档污染）
  let initialCustomRoom = loadCustomRoomDraft();
  const initialCustomBookmarks = loadCustomRoomBookmarks();
  setCustomRoomBadges(state, loadCustomRoomBadges());
  setMicroRecords(state, loadMicroRecords(initialDateKey));
  let openedFromShareUrl = false;
  try {
    const roomParam = new URLSearchParams(window.location.search).get('room');
    if (roomParam) {
      const decoded = decodeCustomRoomCode(roomParam);
      if (decoded.ok) {
        initialCustomRoom = decoded.config;
        saveCustomRoomDraft(initialCustomRoom);
        openedFromShareUrl = true;
      }
    }
  } catch {
    // 忽略非法 URL 查询参数
  }
  // 静默补发老存档已达成的「喵星玩具箱」纪念品（兼容既有 Boss 击破与每日通关记录）
  syncToyboxFromProgress(state);
  // 载入独立剧情图鉴记录，并静默补发老存档已达成过的开场/Boss/凯旋剧目
  setSkitCodex(state, loadSkitCodex());
  syncGameSkitCodex(state);

  const applyAccessibility = (next: AccessibilitySettings): AccessibilitySettings => {
    accessibility = normalizeAccessibilitySettings(next);
    saveAccessibilitySettings(accessibility);
    renderer.setAccessibilitySettings(accessibility);
    setSkitsEnabled(state, accessibility.showSkits);
    document.body.dataset.reduceFlash = accessibility.reduceFlash ? 'true' : 'false';
    return accessibility;
  };
  applyAccessibility(accessibility);

  const updateTouchDeviceHint = (): void => {
    touchDeviceHint = probeTouchDevice();
  };
  window.addEventListener('resize', updateTouchDeviceHint);
  window.addEventListener('orientationchange', updateTouchDeviceHint);
  if (typeof window.matchMedia === 'function') {
    const mq = window.matchMedia('(pointer: coarse)');
    mq.addEventListener?.('change', updateTouchDeviceHint);
  }

  let lastSavedBest = state.highScore.bestScore;
  let lastSavedWave = state.highScore.bestWave;
  let lastSavedCombo = state.highScore.bestCombo;
  let lastSavedCodexKills = getCodexTotalKills(state.bossCodex);
  let lastSavedMetaSig = getMetaSignature(state.meta);
  let lastSavedModeSig = getModeRecordsSignature(state.modeRecords);
  let lastSavedHistorySig = getBattleHistorySignature(state.battleHistory);
  let lastSavedDailySig = getDailyRecordSignature(state.dailyRecord);
  let lastSavedCustomBadgeSig = getCustomRoomBadgesSignature(state.customRoom.badges);
  let lastSavedMicroSig = getMicroRecordsSignature(state.micro.records);
  let lastSavedSkitCodexSig = getSkitCodexSignature(state.skitCodex);
  let lastDateCheckTs = performance.now();

  const ui = new UiOverlay(
    overlayEl,
    {
      onSelectCat: (catId: CatId) => {
        audio.unlock();
        selectStartCat(state, catId);
      },
      onSelectTheme: (themeId: ArenaThemeId) => {
        audio.unlock();
        selectStartTheme(state, themeId);
      },
      onSelectMode: (mode: GameMode) => {
        audio.unlock();
        selectStartMode(state, mode);
      },
      onToggleAffix: (affixId: BossAffixId) => {
        audio.unlock();
        const next = toggleSelectedAffix(state, affixId);
        saveSelectedAffixes(next);
        return next;
      },
      onToggleEndlessTourLoop: () => {
        audio.unlock();
        const next = toggleEndlessTourLoop(state);
        saveEndlessTrialConfig({
          tourLoopAffix: next,
          dualBossTrial: state.endlessTrial.dualBossEnabled,
        });
        return next;
      },
      onToggleEndlessDualBoss: () => {
        audio.unlock();
        const next = toggleEndlessDualBoss(state);
        saveEndlessTrialConfig({
          tourLoopAffix: state.endlessTrial.tourLoopEnabled,
          dualBossTrial: next,
        });
        return next;
      },
      onStart: (catId: CatId) => {
        audio.unlock();
        startNewGame(state, catId);
      },
      onStartTraining: (catId: CatId) => {
        audio.unlock();
        startTrainingDojo(state, catId);
      },
      onStartCustomRoom: (config: CustomRoomConfig, catId: CatId) => {
        audio.unlock();
        saveCustomRoomDraft(config);
        startCustomRoom(state, config, catId);
      },
      onStartMicroChallenge: (
        kind: MicroChallengeId,
        bossKind?: import('./game/types').BossKind,
      ) => {
        audio.unlock();
        startMicroChallenge(state, kind, { bossKind, catId: state.selectedStartCat });
      },
      onSaveCustomRoomDraft: (config: CustomRoomConfig) => {
        saveCustomRoomDraft(config);
      },
      onSaveCustomRoomBookmarks: (list: CustomRoomBookmark[]) => {
        saveCustomRoomBookmarks(list);
      },
      onToggleTrainingSparring: () => {
        audio.unlock();
        return toggleTrainingSparring(state);
      },
      onToggleTrainingAutoRefill: () => {
        audio.unlock();
        return toggleTrainingAutoRefill(state);
      },
      onResetTraining: () => {
        audio.unlock();
        resetTrainingDojo(state);
      },
      onChooseUpgrade: (upgradeId: UpgradeId) => {
        audio.unlock();
        chooseUpgrade(state, upgradeId);
      },
      onResume: () => {
        audio.unlock();
        togglePause(state);
      },
      onRestart: () => {
        audio.unlock();
        if (state.micro.active && state.micro.kind) {
          startMicroChallenge(state, state.micro.kind, {
            bossKind: state.micro.bossKind ?? undefined,
            catId: state.selectedStartCat,
          });
        } else if (state.customRoom.active) {
          startCustomRoom(state, state.customRoom.config, state.selectedStartCat);
        } else {
          startNewGame(state, state.selectedStartCat);
        }
      },
      onReturnTitle: () => {
        audio.unlock();
        returnToTitle(state);
      },
      onToggleMute: () => {
        const muted = audio.toggleMute();
        if (!muted) audio.unlock();
        return muted;
      },
      onToggleBgm: () => {
        audio.unlock();
        return audio.toggleBgm();
      },
      onToggleSfx: () => {
        audio.unlock();
        return audio.toggleSfx();
      },
      onSetBgmVolume: (volume: number) => {
        audio.unlock();
        return audio.setBgmVolume(volume);
      },
      onSetSfxVolume: (volume: number) => {
        audio.unlock();
        return audio.setSfxVolume(volume);
      },
      onPreviewSfx: () => {
        audio.previewSfx();
      },
      onBuyOrEquipSkin: (catId: CatId, skinId: string) => {
        audio.unlock();
        if (!equipCatSkin(state, catId, skinId)) {
          purchaseCatSkin(state, catId, skinId);
        }
      },
      onBuyOrEquipNest: (nestId: NestDecorId) => {
        audio.unlock();
        if (!equipNestDecor(state, nestId)) {
          purchaseNestDecor(state, nestId);
        }
      },
      onBuyOrToggleAccessory: (catId: CatId, accessoryId: AccessoryId) => {
        audio.unlock();
        if (!toggleCatAccessory(state, catId, accessoryId)) {
          purchaseAccessory(state, accessoryId, catId);
        }
      },
      onClearAccessories: (catId: CatId) => {
        audio.unlock();
        clearCatAccessories(state, catId);
      },
      onEquipTitle: (titleId: TitleId) => {
        audio.unlock();
        equipTitle(state, titleId);
      },
      onToggleToyboxDisplay: (itemId: ToyboxItemId) => {
        audio.unlock();
        toggleToyboxDisplay(state, itemId);
      },
      onClearToyboxDisplay: () => {
        audio.unlock();
        clearToyboxDisplay(state);
      },
      onAutoFillToyboxDisplay: () => {
        audio.unlock();
        autoFillToyboxDisplay(state);
      },
      onSetPolaroidFrame: (frameId: PolaroidFrameId) => {
        audio.unlock();
        setPolaroidFrame(state, frameId);
      },
      onTogglePolaroidStickers: () => {
        audio.unlock();
        togglePolaroidStickers(state);
      },
      onCycleTouchMode: () => {
        audio.unlock();
        touchMode = cycleTouchMode(touchMode);
        saveTouchMode(touchMode);
        return touchMode;
      },
      onToggleCompanionAi: () => {
        audio.unlock();
        const next = toggleCompanionAi(state);
        saveCompanionEnabled(next);
        saveCoopEnabled(state.coop.enabled);
        return next;
      },
      onSetCompanionCommand: (cmd: CompanionCommand) => {
        audio.unlock();
        const next = setCompanionCommand(state, cmd, true);
        saveCompanionCommand(next);
        return next;
      },
      onToggleCoopMode: () => {
        audio.unlock();
        const next = toggleCoopMode(state);
        saveCoopEnabled(next);
        saveCompanionEnabled(state.companion.enabled);
        return next;
      },
      onSetShakeIntensity: (value: number) =>
        applyAccessibility({ ...accessibility, shakeIntensity: clampShakeIntensity(value, 1) }),
      onToggleReduceFlash: () =>
        applyAccessibility({ ...accessibility, reduceFlash: !accessibility.reduceFlash }),
      onToggleHighContrastTelegraph: () =>
        applyAccessibility({
          ...accessibility,
          highContrastTelegraph: !accessibility.highContrastTelegraph,
        }),
      onToggleDpsOverlay: () =>
        applyAccessibility({
          ...accessibility,
          showDpsOverlay: !accessibility.showDpsOverlay,
        }),
      onToggleShowSkits: () =>
        applyAccessibility({
          ...accessibility,
          showSkits: !accessibility.showSkits,
        }),
      onAdvanceSkit: () => {
        audio.unlock();
        advanceSkit(state);
      },
      onSkipSkit: () => {
        audio.unlock();
        skipSkit(state);
      },
      onReplayVictorySkit: () => {
        audio.unlock();
        replayVictorySkit(state);
      },
      onPlaySkitBlip: (speaker: CatId) => {
        audio.playSkitBlip(speaker);
      },
      onDismissMilestoneToast: () => {
        dismissMilestoneToast(state);
      },
      onPreviewMilestoneToast: () => {
        audio.unlock();
        triggerMilestoneToastPreview(state);
      },
      onInstallPwa: () => pwa.promptInstall(),
      onCheckPwaUpdate: () => pwa.checkForUpdate(),
      onApplyPwaUpdate: () => pwa.applyUpdate(),
      onBindKey: (action: BindableAction, code: string) => {
        const res = bindActionKey(accessibility.keyBindings, action, code);
        if (res.changed) {
          applyAccessibility({ ...accessibility, keyBindings: res.bindings });
        }
        return { ...res, settings: accessibility };
      },
      onResetAccessibility: () => applyAccessibility(createDefaultAccessibilitySettings()),
      onTestShake: () => {
        state.shakeTimer = 0.28;
        state.shakeMagnitude = 5;
      },
      onOpenSettingsAutoPause: () => {
        // 战斗中点击右下角设置时自动暂停，防止调整按键或滑块时被敌人偷袭
        if (state.phase === 'playing') {
          togglePause(state);
        }
      },
      onExportShareCard: async (entry: BattleHistoryEntry) => {
        const cardCanvas = renderer.createShareCardCanvas(entry);
        return downloadShareCardPng(cardCanvas, entry);
      },
      onExportCompareChart: async (
        history: readonly BattleHistoryEntry[],
        filterMode: HistoryFilterMode = 'all',
      ) => {
        const filtered = filterBattleHistory(history, filterMode);
        const chartCanvas = renderer.createComparisonChartCanvas(filtered, filterMode);
        return downloadComparisonChartPng(
          chartCanvas,
          filtered.length,
          getBeijingDateKey(Date.now()),
          filterMode,
        );
      },
      onExportPolaroid: async (snapshot: PolaroidSnapshot) => {
        const polaroidCanvas = renderer.createPolaroidCanvas(snapshot);
        return downloadPolaroidPng(polaroidCanvas, snapshot);
      },
      getPortraitPreviewUrl: (
        catId: CatId,
        skinId: string,
        accessories?: EquippedAccessories | null,
      ) => renderer.getPortraitUrlForSkin(catId, skinId, accessories),
      renderMovePreview: (canvas, opts) => {
        renderer.renderMovePreview(canvas, opts);
      },
    },
    audio.getSettings(),
    accessibility,
    touchMode,
    initialCustomRoom,
    initialCustomBookmarks,
  );
  const pwa = new PwaController((snapshot) => {
    ui.syncPwaState(snapshot);
  });
  pwa.init();

  if (openedFromShareUrl) {
    ui.openCustomRoom(initialCustomRoom, '已从分享链接导入挑战房短码！');
  }

  // 初始化移动端虚拟摇杆与像素风技能按钮（挂载于 #app，竖屏时自动置于画布下方零遮挡）
  const touchControls = new TouchControls(appEl, {
    onUnlockAudio: () => audio.unlock(),
    onPause: () => togglePause(state),
    getPortraitPreviewUrl: (catId: CatId, skinId: string) => renderer.getPortraitUrlForSkin(catId, skinId),
  });

  const syncTouchVisibility = (): boolean => {
    const show = shouldShowTouchControls(touchMode, touchDeviceHint, state.phase);
    renderer.setTouchMode(show);
    document.body.dataset.touchActive = show ? 'true' : 'false';
    touchControls.sync(state, show);
    ui.syncTouchState(touchMode, show);
    return show;
  };

  // -------------------- 输入监听 --------------------
  const keys = new Set<string>();
  const pendingInput: InputState = createEmptyInput();
  const pendingP2Input: InputState = createEmptyP2Input();
  let mouseLeftDown = false;
  let mouseMiddleDown = false;
  let mouseLogicPos: { x: number; y: number } | null = null;

  const updateMousePos = (ev: MouseEvent): void => {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = ((ev.clientX - rect.left) / rect.width) * CANVAS_WIDTH;
    const y = ((ev.clientY - rect.top) / rect.height) * CANVAS_HEIGHT;
    mouseLogicPos = { x, y };
    pendingInput.aimX = x;
    pendingInput.aimY = y;
    pendingInput.hasAim = true;
    renderer.setMousePos(mouseLogicPos);
  };

  canvas.addEventListener('mousemove', updateMousePos);
  canvas.addEventListener('mouseleave', () => {
    mouseLogicPos = null;
    renderer.setMousePos(null);
  });
  canvas.addEventListener('mousedown', (ev) => {
    audio.unlock();
    updateMousePos(ev);
    if (state.phase !== 'playing') return;
    // 命中正在播出的像素小剧场热区时优先执行跳过或推进，避免误触发挥爪攻击
    if (ev.button === 0 && state.skit.active) {
      const rect = canvas.getBoundingClientRect();
      const cx = ((ev.clientX - rect.left) / rect.width) * CANVAS_WIDTH;
      const cy = ((ev.clientY - rect.top) / rect.height) * CANVAS_HEIGHT;
      const hit = getSkitHitZone(cx, cy);
      if (hit === 'skip') {
        skipSkit(state);
        return;
      }
      if (hit === 'advance') {
        advanceSkit(state);
        return;
      }
    }
    if (ev.button === 0) {
      mouseLeftDown = true;
      pendingInput.attackPressed = true;
    } else if (ev.button === 1) {
      // 阻止鼠标中键默认自动滚屏，用于独立蓄力重击
      ev.preventDefault();
      mouseMiddleDown = true;
    } else if (ev.button === 2) {
      pendingInput.dodgePressed = true;
    }
  });
  window.addEventListener('mouseup', (ev) => {
    if (ev.button === 0) mouseLeftDown = false;
    else if (ev.button === 1) mouseMiddleDown = false;
  });
  canvas.addEventListener('contextmenu', (ev) => ev.preventDefault());
  // 首次检测到触屏点按画布时自动更新设备提示（兼容二合一设备）
  canvas.addEventListener(
    'pointerdown',
    (ev) => {
      if (ev.pointerType === 'touch') {
        touchDeviceHint = true;
      }
    },
    { passive: true },
  );

  window.addEventListener('keydown', (ev) => {
    audio.unlock();
    const code = ev.code;

    // 设置弹窗或键位监听优先捕获输入，彻底杜绝改键误触战斗或快捷键
    if (ui.isSettingsOpen()) {
      ev.preventDefault();
      if (ev.repeat) return;
      ui.handleSettingsKeyDown(code);
      return;
    }

    // 自定义挑战房配置弹窗优先拦截键位（输入框内允许正常打字/粘贴短码）
    if (ui.isCustomRoomOpen()) {
      const targetTag = (ev.target as HTMLElement | null)?.tagName;
      const inInput = targetTag === 'INPUT' || targetTag === 'TEXTAREA';
      if (code === 'Escape') {
        ev.preventDefault();
        ui.handleCustomRoomEscape();
        return;
      }
      if (!inInput && code === 'Enter' && !ev.repeat) {
        ev.preventDefault();
        ui.launchCustomRoom(state.selectedStartCat);
      }
      return;
    }

    // 限时微挑战选单弹窗优先处理 ESC 关闭
    if (ui.isMicroOpen()) {
      if (code === 'Escape') {
        ev.preventDefault();
        ui.closeMicro();
      }
      return;
    }

    const kb = accessibility.keyBindings;
    // 阻止方向键、空格、Tab 及自定义移动/闪避/切换键触发页面滚动或焦点漂移
    if (
      code === 'Space' ||
      code === 'Tab' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Slash' ||
      codeMatchesAction(kb, code, 'dodge') ||
      codeMatchesAction(kb, code, 'swap') ||
      (state.coop.active && isP2ControlCode(code))
    ) {
      ev.preventDefault();
    }

    if (ev.repeat) return;
    keys.add(code);

    if (codeMatchesAction(kb, code, 'toggleMute')) {
      audio.toggleMute();
      ui.syncAudioState(audio.getSettings(), audio.getCurrentTrack());
      return;
    }

    if (codeMatchesAction(kb, code, 'toggleBgm')) {
      audio.toggleBgm();
      ui.syncAudioState(audio.getSettings(), audio.getCurrentTrack());
      return;
    }

    if (state.phase === 'title') {
      if (ui.isAudioPanelOpen() && code === 'Escape') {
        ui.closeAudioPanel();
        return;
      }
      if (ui.isCodexOpen()) {
        if (code === 'Escape' || code === 'Enter' || code === 'Space') ui.closeCodex();
        return;
      }
      if (codeMatchesAction(kb, code, 'moveLeft')) selectStartCat(state, 'haru');
      else if (codeMatchesAction(kb, code, 'moveRight')) selectStartCat(state, 'chuyi');
      else if (code === 'Enter' || code === 'Space') startNewGame(state, state.selectedStartCat);
      return;
    }

    if (state.phase === 'upgrade') {
      if (code === 'KeyX' && state.skit.active) {
        skipSkit(state);
        return;
      }
      const idx = code === 'Digit1' ? 0 : code === 'Digit2' ? 1 : code === 'Digit3' ? 2 : -1;
      if (idx >= 0 && state.upgradeChoices[idx]) {
        chooseUpgrade(state, state.upgradeChoices[idx]);
      }
      return;
    }

    if (state.phase === 'gameover') {
      if (code === 'KeyX' && state.skit.active) {
        skipSkit(state);
        return;
      }
      if (code === 'Enter' || code === 'Space' || code === 'KeyR') {
        if (state.customRoom.active) {
          startCustomRoom(state, state.customRoom.config, state.selectedStartCat);
        } else {
          startNewGame(state, state.selectedStartCat);
        }
      }
      return;
    }

    if (codeMatchesAction(kb, code, 'pause') || code === 'Escape') {
      if (code === 'Escape' && ui.isAudioPanelOpen()) {
        ui.closeAudioPanel();
        return;
      }
      togglePause(state);
      return;
    }

    if (state.phase !== 'playing') return;

    // 快捷跳过当前正在播出的双猫对话气泡小剧场（KeyX 不冲突任何 P1/P2 按键）
    if (code === 'KeyX' && state.skit.active && !Object.values(kb).includes('KeyX')) {
      skipSkit(state);
      return;
    }

    // 双人同屏合作模式：P2 专用键位严格独立分发给 Chuyi，与 P1 Haru 零冲突
    if (state.coop.active) {
      if ((P2_KEY_MAP.attack as readonly string[]).includes(code)) {
        pendingP2Input.attackPressed = true;
        return;
      }
      if ((P2_KEY_MAP.dodge as readonly string[]).includes(code)) {
        pendingP2Input.dodgePressed = true;
        return;
      }
      if ((P2_KEY_MAP.ult as readonly string[]).includes(code)) {
        pendingP2Input.ultPressed = true;
        return;
      }
      if ((P2_KEY_MAP.duoUlt as readonly string[]).includes(code)) {
        pendingP2Input.duoUltPressed = true;
        return;
      }
      if ((P2_KEY_MAP.charge as readonly string[]).includes(code)) {
        return;
      }
    }

    if (codeMatchesAction(kb, code, 'attack')) pendingInput.attackPressed = true;
    if (codeMatchesAction(kb, code, 'dodge')) pendingInput.dodgePressed = true;
    if (codeMatchesAction(kb, code, 'ult')) pendingInput.ultPressed = true;
    if (codeMatchesAction(kb, code, 'swap')) pendingInput.swapPressed = true;
    if (codeMatchesAction(kb, code, 'duoUlt')) pendingInput.duoUltPressed = true;
    if (codeMatchesAction(kb, code, 'companionCmd')) {
      const nextCmd = cycleCompanionCommand(state);
      saveCompanionCommand(nextCmd);
    }
  });

  window.addEventListener('keyup', (ev) => {
    keys.delete(ev.code);
  });

  window.addEventListener('blur', () => {
    keys.clear();
    mouseLeftDown = false;
    mouseMiddleDown = false;
  });

  // -------------------- 固定步长主循环 --------------------
  let lastTs = performance.now();
  let accumulator = 0;

  const frame = (ts: number): void => {
    const elapsed = Math.min(0.1, (ts - lastTs) / 1000);
    lastTs = ts;
    accumulator += elapsed;

    while (accumulator >= FIXED_DT) {
      const kb = accessibility.keyBindings;
      const touchSnap = touchControls.consumeInput();
      const coopOn = state.coop.active;
      let mx = touchSnap.moveX;
      let my = touchSnap.moveY;
      // 双人模式下 P1 仅使用主键（默认 WASD），将方向键完整留给 P2 Chuyi
      if (coopOn) {
        if (keys.has(kb.moveLeft)) mx -= 1;
        if (keys.has(kb.moveRight)) mx += 1;
        if (keys.has(kb.moveUp)) my -= 1;
        if (keys.has(kb.moveDown)) my += 1;
      } else {
        if (isAnyActionKeyHeld(kb, keys, 'moveLeft')) mx -= 1;
        if (isAnyActionKeyHeld(kb, keys, 'moveRight')) mx += 1;
        if (isAnyActionKeyHeld(kb, keys, 'moveUp')) my -= 1;
        if (isAnyActionKeyHeld(kb, keys, 'moveDown')) my += 1;
      }
      const clampedLen = Math.hypot(mx, my);
      if (clampedLen > 1) {
        mx /= clampedLen;
        my /= clampedLen;
      }

      // 触控输入活跃或双人同屏键盘共斗时禁用旧鼠标覆盖，确保键鼠与纯键盘都顺手
      const useTouchAutoAim = touchSnap.anyActive;
      const stepInput: InputState = {
        moveX: mx,
        moveY: my,
        aimX: pendingInput.aimX,
        aimY: pendingInput.aimY,
        hasAim: useTouchAutoAim || coopOn ? false : pendingInput.hasAim,
        attackPressed: pendingInput.attackPressed || touchSnap.attackPressed,
        attackHeld: mouseLeftDown || isAnyActionKeyHeld(kb, keys, 'attack') || touchSnap.attackHeld,
        chargeHeld: mouseMiddleDown || isAnyActionKeyHeld(kb, keys, 'charge') || touchSnap.chargeHeld,
        dodgePressed: pendingInput.dodgePressed || touchSnap.dodgePressed,
        ultPressed: pendingInput.ultPressed || touchSnap.ultPressed,
        swapPressed: pendingInput.swapPressed || touchSnap.swapPressed,
        duoUltPressed: pendingInput.duoUltPressed || touchSnap.duoUltPressed,
        autoAim: useTouchAutoAim || coopOn,
      };
      // 消耗 P1 边沿触发位
      pendingInput.attackPressed = false;
      pendingInput.dodgePressed = false;
      pendingInput.ultPressed = false;
      pendingInput.swapPressed = false;
      pendingInput.duoUltPressed = false;

      let p2StepInput: InputState | undefined;
      if (coopOn) {
        let p2mx = 0;
        let p2my = 0;
        if (P2_KEY_MAP.moveLeft.some((c) => keys.has(c))) p2mx -= 1;
        if (P2_KEY_MAP.moveRight.some((c) => keys.has(c))) p2mx += 1;
        if (P2_KEY_MAP.moveUp.some((c) => keys.has(c))) p2my -= 1;
        if (P2_KEY_MAP.moveDown.some((c) => keys.has(c))) p2my += 1;
        const p2Len = Math.hypot(p2mx, p2my);
        if (p2Len > 1) {
          p2mx /= p2Len;
          p2my /= p2Len;
        }
        p2StepInput = {
          moveX: p2mx,
          moveY: p2my,
          aimX: 0,
          aimY: 0,
          hasAim: false,
          attackPressed: pendingP2Input.attackPressed,
          attackHeld: P2_KEY_MAP.attack.some((c) => keys.has(c)),
          chargeHeld: P2_KEY_MAP.charge.some((c) => keys.has(c)),
          dodgePressed: pendingP2Input.dodgePressed,
          ultPressed: pendingP2Input.ultPressed,
          swapPressed: false,
          duoUltPressed: pendingP2Input.duoUltPressed,
          autoAim: true,
        };
        pendingP2Input.attackPressed = false;
        pendingP2Input.dodgePressed = false;
        pendingP2Input.ultPressed = false;
        pendingP2Input.duoUltPressed = false;
      }

      tickGame(state, stepInput, FIXED_DT, p2StepInput);
      accumulator -= FIXED_DT;
    }

    // 若产生新纪录则持久化
    if (
      state.highScore.bestScore > lastSavedBest ||
      state.highScore.bestWave > lastSavedWave ||
      state.highScore.bestCombo > lastSavedCombo
    ) {
      lastSavedBest = state.highScore.bestScore;
      lastSavedWave = state.highScore.bestWave;
      lastSavedCombo = state.highScore.bestCombo;
      saveHighScore(state.highScore);
    }

    // 若产生新 Boss 图鉴击破或解锁则立即持久化
    const currentCodexKills = getCodexTotalKills(state.bossCodex);
    if (currentCodexKills > lastSavedCodexKills) {
      lastSavedCodexKills = currentCodexKills;
      saveBossCodex(state.bossCodex);
    }

    // 若局外档案（罐头、全敌人图鉴、成就、皮肤、小窝）发生变化则持久化
    const currentMetaSig = getMetaSignature(state.meta);
    if (currentMetaSig !== lastSavedMetaSig) {
      lastSavedMetaSig = currentMetaSig;
      saveMetaProgress(state.meta);
    }

    // 若挑战模式通关/最佳时间/得分纪录发生变化则持久化
    const currentModeSig = getModeRecordsSignature(state.modeRecords);
    if (currentModeSig !== lastSavedModeSig) {
      lastSavedModeSig = currentModeSig;
      saveModeRecords(state.modeRecords);
    }

    // 若最近 5 局战斗简报历史发生变化则补齐时间戳并持久化
    const currentHistorySig = getBattleHistorySignature(state.battleHistory);
    if (currentHistorySig !== lastSavedHistorySig) {
      const nowMs = Date.now();
      for (const entry of state.battleHistory) {
        if (entry.endedAt <= 0) {
          entry.endedAt = nowMs;
        }
      }
      lastSavedHistorySig = currentHistorySig;
      saveBattleHistory(state.battleHistory);
    }

    // 若每日挑战纪录发生变化则持久化
    const currentDailySig = getDailyRecordSignature(state.dailyRecord);
    if (currentDailySig !== lastSavedDailySig) {
      lastSavedDailySig = currentDailySig;
      saveDailyRecord(state.dailyRecord);
    }

    // 若自定义挑战房纯外观纪念角标发生变化则写入独立键（绝不触碰常规存档）
    const currentCustomBadgeSig = getCustomRoomBadgesSignature(state.customRoom.badges);
    if (currentCustomBadgeSig !== lastSavedCustomBadgeSig) {
      lastSavedCustomBadgeSig = currentCustomBadgeSig;
      saveCustomRoomBadges(state.customRoom.badges);
    }

    // 若限时微挑战纪录发生变化则持久化至独立键
    const currentMicroSig = getMicroRecordsSignature(state.micro.records);
    if (currentMicroSig !== lastSavedMicroSig) {
      lastSavedMicroSig = currentMicroSig;
      saveMicroRecords(state.micro.records);
    }

    // 若双猫羁绊剧情图鉴收录记录发生变化则持久化至独立键
    const currentSkitCodexSig = getSkitCodexSignature(state.skitCodex);
    if (currentSkitCodexSig !== lastSavedSkitCodexSig) {
      lastSavedSkitCodexSig = currentSkitCodexSig;
      saveSkitCodex(state.skitCodex);
    }

    // 标题页每 30 秒检查一次北京时间是否跨天，自动轮换今日种子挑战
    if (state.phase === 'title' && ts - lastDateCheckTs > 30000) {
      lastDateCheckTs = ts;
      const nowKey = getBeijingDateKey(Date.now());
      if (nowKey !== state.dailyConfig.dateKey) {
        setDailyChallenge(state, getDailyChallengeConfig(nowKey), state.dailyRecord);
      }
    }

    // 按真实帧间隔推进成就里程碑弹窗（不受暂停/选卡/结算阻塞）
    advanceMilestoneToasts(state, elapsed);
    audio.updateBgm(state);
    audio.playEvents(state.audioEvents);
    syncTouchVisibility();
    renderer.render(state);
    ui.syncAudioState(audio.getSettings(), audio.getCurrentTrack());
    ui.sync(state);
    requestAnimationFrame(frame);
  };

  audio.updateBgm(state);
  syncTouchVisibility();
  ui.syncAudioState(audio.getSettings(), audio.getCurrentTrack());
  ui.sync(state);
  renderer.render(state);
  requestAnimationFrame(frame);
}

void bootstrap();

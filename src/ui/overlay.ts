/**
 * 标题/选角、喵星档案（Boss/敌人图鉴、成就徽章、双猫小窝与皮肤）、暂停、结算与音频混音悬浮 UI 管理层
 * 仅在宏观状态变化时更新 DOM，避免每帧重绘抖动。
 */

import { BGM_TRACKS, type BgmTrackId } from '../audio/bgm-patterns';
import type { AudioSettings } from '../audio/preferences';
import { ARENA_THEME_ORDER, ARENA_THEMES } from '../game/arena';
import {
  BOSS_AFFIX_DEFS,
  BOSS_AFFIX_ORDER,
  computeBossAffixMods,
  getBossAffixSignature,
} from '../game/affixes';
import { CAT_CONFIGS } from '../game/characters';
import { getDuoUltVariantDef, resolveDuoUltVariant } from '../game/duo-ult';
import {
  BOSS_WEAKNESS_DEFS,
  BOSS_WEAKNESS_ORDER,
  formatCatQuickStats,
  getCatMoves,
  getMoveById,
  type MoveEntryId,
  type MoveFrameSpec,
  resolveMoveFrameAtTime,
} from '../game/move-encyclopedia';
import {
  getMilestoneToastSignature,
  getMilestoneToastVisual,
  getNextMilestone,
  MILESTONE_TIER_DEFS,
} from '../game/milestone-toast';
import {
  createInitialPwaStatus,
  formatPwaStatusBadge,
  getPwaStatusHint,
  type PwaStatusSnapshot,
} from '../game/pwa';
import {
  getSkitCurrentLine,
  getSkitDomSignature,
  getSkitVisibleText,
  SKIT_BLIP_STEP,
  SKIT_SCRIPTS,
  SKIT_TYPE_SPEED,
} from '../game/skit';
import {
  buildSkitPlaylist,
  countSeenSkits,
  filterSkitCodexIds,
  formatSkitCodexSummary,
  getSkitCodexSignature,
  getSkitDialogueStats,
  getSkitMoodBadge,
  isSkitSeen,
  SKIT_CODEX_DEFS,
  SKIT_CODEX_FILTER_LABELS,
  SKIT_CODEX_FILTER_ORDER,
  SKIT_CODEX_ORDER,
  type SkitCodexFilter,
} from '../game/skit-codex';
import { getComboRankDef } from '../game/combo-style';
import {
  BOSS_CODEX_DEFS,
  BOSS_CODEX_ORDER,
  computeCodexBonuses,
  countDefeatedBosses,
  DUAL_BOSS_REWARD_DESC,
  DUAL_BOSS_REWARD_NAME,
} from '../game/codex';
import {
  ACCESSORY_DEFS,
  ACCESSORY_ORDER,
  ACCESSORY_SLOT_LABELS,
  ACHIEVEMENT_DEFS,
  ACHIEVEMENT_ORDER,
  CHUYI_SKIN_ORDER,
  CHUYI_SKINS,
  computeTotalWins,
  countDefeatedEnemies,
  countEquippedAccessories,
  countUnlockedAchievements,
  countUnlockedTitles,
  ENEMY_CODEX_DEFS,
  ENEMY_CODEX_ORDER,
  getMetaSignature,
  HARU_SKIN_ORDER,
  HARU_SKINS,
  isTitleUnlocked,
  NEST_DECOR_ORDER,
  NEST_DECORS,
  TITLE_DEFS,
  TITLE_ORDER,
  type TitleProgressSnapshot,
} from '../game/meta';
import {
  BOSS_RUSH_ORDER,
  buildBattleReport,
  countHistoryByFilter,
  createBattleHistoryEntry,
  filterBattleHistory,
  formatDuration,
  formatHistoryTime,
  GAME_MODE_DEFS,
  GAME_MODE_ORDER,
  getBattleHistorySignature,
  getModeRecordsSignature,
  HISTORY_FILTER_LABELS,
  HISTORY_FILTER_ORDER,
  MAX_BATTLE_HISTORY,
  type HistoryFilterMode,
} from '../game/modes';
import {
  BOSS_ECHO_STAR_THRESHOLDS,
  BOSS_ECHO_THEME_MAP,
  BOUNTY_STAR_THRESHOLDS,
  getDailyBountyContract,
  getDailyEchoBoss,
  getMicroProgressSummary,
  getMicroRecordsSignature,
  MICRO_CHALLENGE_DEFS,
  type MicroChallengeId,
} from '../game/micro-challenges';
import {
  buildPolaroidFromHistory,
  buildPolaroidFromState,
  isPolaroidFrameUnlocked,
  POLAROID_FRAME_DEFS,
  POLAROID_FRAME_ORDER,
  type PolaroidSnapshot,
} from '../game/polaroid';
import {
  COMPANION_COMMAND_DEFS,
  COMPANION_COMMAND_ORDER,
} from '../game/companion-ai';
import { COOP_TITLE_CONTROLS_HINT } from '../game/coop';
import {
  buildDefaultBookmarkName,
  cloneCustomRoomConfig,
  countCustomRoomUpgradeStacks,
  countUnlockedCustomRoomBadges,
  createDefaultCustomRoomConfig,
  CUSTOM_ROOM_BADGE_DEFS,
  CUSTOM_ROOM_BADGE_ORDER,
  CUSTOM_ROOM_BOSS_ORDER,
  CUSTOM_ROOM_MAX_WAVE,
  CUSTOM_ROOM_MIN_WAVE,
  CUSTOM_ROOM_PRESETS,
  CUSTOM_ROOM_WAVE_PRESETS,
  type CustomRoomBadgeId,
  type CustomRoomBookmark,
  type CustomRoomConfig,
  cycleCustomRoomUpgrade,
  decodeCustomRoomCode,
  encodeCustomRoomCode,
  formatBookmarkMeta,
  formatCustomRoomSummary,
  getCustomRoomBadgesSignature,
  getHighestCustomRoomBadge,
  MAX_BOOKMARK_NAME_LENGTH,
  MAX_CUSTOM_ROOM_BOOKMARKS,
  normalizeCustomRoomBookmarks,
  normalizeCustomRoomConfig,
  removeCustomRoomBookmark,
  renameCustomRoomBookmark,
  saveCustomRoomBookmark,
  toggleCustomRoomAffix,
  toggleCustomRoomBoss,
} from '../game/custom-room';
import {
  DAILY_BIAS_PRESETS,
  getBossShortCode,
  getDailyRecordSignature,
  getEffectiveDailyStreak,
  isDailyStreakExpiring,
} from '../game/daily';
import type {
  AccessoryId,
  ArenaThemeId,
  BattleHistoryEntry,
  BossAffixId,
  BossKind,
  CatId,
  CompanionCommand,
  EquippedAccessories,
  GameMode,
  GamePhase,
  GameState,
  NestDecorId,
  PolaroidFrameId,
  TitleId,
  UpgradeId,
} from '../game/types';
import {
  type AccessibilitySettings,
  BINDABLE_ACTION_DEFS,
  BINDABLE_ACTION_ORDER,
  type BindableAction,
  type BindKeyResult,
  formatKeyCode,
  formatTitleControlsHint,
  getAccessibilitySignature,
} from '../game/settings';
import type { TouchControlMode } from '../game/touch';
import {
  getCandidateSynergyTriggers,
  SYNERGY_LIST,
  UPGRADE_DEFS,
  UPGRADE_LIST,
} from '../game/upgrades';
import {
  formatEndlessTrialSummary,
  getEndlessTrialSignature,
} from '../game/endless-trial';
import { getTrainingSignature } from '../game/training';
import {
  countUnlockedToybox,
  MAX_DISPLAYED_TOYBOX,
  TOYBOX_DEFS,
  TOYBOX_ORDER,
  type ToyboxItemId,
} from '../game/toybox';
import {
  getAccessoriesSheetUrl,
  getAchievementsSheetUrl,
  getAffixesSheetUrl,
  getBossIconUrl,
  getCustomBadgesSheetUrl,
  getMicroIconsSheetUrl,
  getModeIconsSheetUrl,
  getNestDecorSheetUrl,
  getSpriteUrl,
  getToyboxSheetUrl,
  getUpgradesSheetUrl,
} from '../render/assets';

export type ArchiveTab = 'boss' | 'enemy' | 'moves' | 'ach' | 'history' | 'nest' | 'wardrobe' | 'toybox' | 'skit';

export interface OverlayCallbacks {
  onSelectCat: (catId: CatId) => void;
  onSelectTheme: (themeId: ArenaThemeId) => void;
  onSelectMode: (mode: GameMode) => void;
  onToggleAffix: (affixId: BossAffixId) => BossAffixId[];
  onToggleEndlessTourLoop: () => boolean;
  onToggleEndlessDualBoss: () => boolean;
  onStart: (catId: CatId) => void;
  onStartTraining: (catId: CatId) => void;
  onStartCustomRoom: (config: CustomRoomConfig, catId: CatId) => void;
  onStartMicroChallenge: (kind: MicroChallengeId, bossKind?: BossKind) => void;
  onSaveCustomRoomDraft: (config: CustomRoomConfig) => void;
  onSaveCustomRoomBookmarks: (list: CustomRoomBookmark[]) => void;
  onToggleTrainingSparring: () => boolean;
  onToggleTrainingAutoRefill: () => boolean;
  onResetTraining: () => void;
  onChooseUpgrade: (upgradeId: UpgradeId) => void;
  onResume: () => void;
  onRestart: () => void;
  onReturnTitle: () => void;
  onToggleMute: () => boolean;
  onToggleBgm: () => boolean;
  onToggleSfx: () => boolean;
  onSetBgmVolume: (volume: number) => number;
  onSetSfxVolume: (volume: number) => number;
  onPreviewSfx: () => void;
  onBuyOrEquipSkin: (catId: CatId, skinId: string) => void;
  onBuyOrEquipNest: (nestId: NestDecorId) => void;
  onBuyOrToggleAccessory: (catId: CatId, accessoryId: AccessoryId) => void;
  onClearAccessories: (catId: CatId) => void;
  onEquipTitle: (titleId: TitleId) => void;
  onToggleToyboxDisplay: (itemId: ToyboxItemId) => void;
  onClearToyboxDisplay: () => void;
  onAutoFillToyboxDisplay: () => void;
  onSetPolaroidFrame: (frameId: PolaroidFrameId) => void;
  onTogglePolaroidStickers: () => void;
  onCycleTouchMode: () => TouchControlMode;
  onToggleCompanionAi: () => boolean;
  onSetCompanionCommand: (cmd: CompanionCommand) => CompanionCommand;
  onToggleCoopMode: () => boolean;
  onSetShakeIntensity: (value: number) => AccessibilitySettings;
  onToggleReduceFlash: () => AccessibilitySettings;
  onToggleHighContrastTelegraph: () => AccessibilitySettings;
  onToggleDpsOverlay: () => AccessibilitySettings;
  onToggleShowSkits: () => AccessibilitySettings;
  onAdvanceSkit: () => void;
  onSkipSkit: () => void;
  onReplayVictorySkit: () => void;
  onPlaySkitBlip: (speaker: CatId) => void;
  onDismissMilestoneToast: () => void;
  onPreviewMilestoneToast: () => void;
  onInstallPwa: () => Promise<'accepted' | 'dismissed' | 'unavailable'>;
  onCheckPwaUpdate: () => Promise<'updated' | 'latest' | 'unsupported'>;
  onApplyPwaUpdate: () => void;
  onBindKey: (action: BindableAction, code: string) => BindKeyResult & { settings: AccessibilitySettings };
  onResetAccessibility: () => AccessibilitySettings;
  onTestShake: () => void;
  onOpenSettingsAutoPause: () => void;
  onExportShareCard: (entry: BattleHistoryEntry) => Promise<{ ok: boolean; filename: string }>;
  onExportCompareChart: (
    history: readonly BattleHistoryEntry[],
    filterMode?: HistoryFilterMode,
  ) => Promise<{ ok: boolean; filename: string }>;
  onExportPolaroid: (snapshot: PolaroidSnapshot) => Promise<{ ok: boolean; filename: string }>;
  getPortraitPreviewUrl: (
    catId: CatId,
    skinId: string,
    accessories?: EquippedAccessories | null,
  ) => string;
  renderMovePreview: (
    canvas: HTMLCanvasElement,
    opts: {
      catId: CatId;
      frame: MoveFrameSpec;
      isDuo?: boolean;
      haruSkin: string;
      chuyiSkin: string;
      haruAcc?: EquippedAccessories | null;
      chuyiAcc?: EquippedAccessories | null;
    },
  ) => void;
}

/** 渲染 5 格像素属性条 */
function renderStatBar(label: string, value: number, accentClass: string): string {
  let pips = '';
  for (let i = 1; i <= 5; i++) {
    pips += `<span class="stat-pip ${i <= value ? `filled ${accentClass}` : ''}"></span>`;
  }
  return `<div class="stat-row"><span class="stat-label">${label}</span><span class="stat-pips">${pips}</span></div>`;
}

/** 转义 HTML 特殊字符，防止好友短码备注名注入标签 */
function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** 渲染内联纯像素自定义挑战房外观纪念角标图标（复用 custom_badges_sheet.png 64×16） */
function renderCustomBadgeIconHtml(
  badgeId: CustomRoomBadgeId,
  size = 16,
  unlocked = true,
): string {
  const def = CUSTOM_ROOM_BADGE_DEFS[badgeId];
  const sheetUrl = getCustomBadgesSheetUrl();
  const scale = size / 16;
  const bgW = Math.round(64 * scale);
  const bgH = Math.round(16 * scale);
  const posX = Math.round(-def.iconIndex * 16 * scale);
  return `<span class="cr-badge-sprite ${unlocked ? '' : 'locked'}" style="width:${size}px;height:${size}px;background-image:url('${sheetUrl}');background-size:${bgW}px ${bgH}px;background-position:${posX}px 0;" aria-hidden="true"></span>`;
}

/** 渲染内联纯像素金枪鱼罐头货币图标（复用 items_sheet.png 切片，避免系统 emoji） */
function renderCanIconHtml(size = 16): string {
  const sheetUrl = getSpriteUrl('items_sheet.png');
  const scale = size / 16;
  const bgW = Math.round(48 * scale);
  const bgH = Math.round(16 * scale);
  const posX = Math.round(-32 * scale);
  return `<span class="pixel-can-icon" style="width:${size}px;height:${size}px;background-image:url('${sheetUrl}');background-size:${bgW}px ${bgH}px;background-position:${posX}px 0;" aria-hidden="true"></span>`;
}

/** 渲染单张主角选角卡片 */
function renderCatCard(catId: CatId, selected: boolean, portUrl: string, skinName: string): string {
  const cfg = CAT_CONFIGS[catId];
  return `
    <button
      type="button"
      class="cat-card cat-${catId} ${selected ? 'selected' : ''}"
      data-select-cat="${catId}"
      aria-pressed="${selected ? 'true' : 'false'}"
    >
      <div class="cat-portrait-frame">
        <img src="${portUrl}" width="64" height="64" alt="${cfg.name} 像素头像" class="pixel-portrait" />
        ${selected ? '<span class="pick-tag">出战</span>' : ''}
      </div>
      <div class="cat-info">
        <div class="cat-name-row">
          <span class="cat-name">${cfg.name}</span>
          <span class="cat-title">${cfg.title}</span>
        </div>
        <div class="cat-sub">${cfg.subtitle} · ${skinName}</div>
        <div class="stat-grid">
          ${renderStatBar('生命', cfg.stats.hp, catId)}
          ${renderStatBar('攻击', cfg.stats.atk, catId)}
          ${renderStatBar('速度', cfg.stats.spd, catId)}
          ${renderStatBar('射程', cfg.stats.rng, catId)}
        </div>
        <div class="skill-desc"><strong>连招：</strong>${cfg.basicDesc}</div>
        <div class="skill-desc"><strong>大招：</strong>${cfg.ultName} · 合体：${getDuoUltVariantDef(resolveDuoUltVariant(catId)).shortLabel}</div>
        <div class="skill-desc"><strong>援护：</strong>${cfg.assistDesc}</div>
      </div>
    </button>
  `;
}

/** 渲染每波结算肉鸽强化卡片（高亮可直接触发羁绊的候选词条） */
function renderUpgradeCard(
  upgradeId: UpgradeId,
  index: number,
  currentUpgrades: Record<UpgradeId, number>,
  sheetUrl: string,
): string {
  const def = UPGRADE_DEFS[upgradeId];
  const currentStacks = currentUpgrades[upgradeId] ?? 0;
  const offsetX = -def.iconIndex * 48;
  const triggers = getCandidateSynergyTriggers(currentUpgrades, upgradeId);
  const synReady = triggers.length > 0;
  const synBadge = synReady
    ? `<div class="upgrade-synergy-badge" style="border-color:${triggers[0].accentColor};color:${triggers[0].accentColor}">★ 激活羁绊：${triggers[0].name}</div>`
    : '';
  return `
    <button
      type="button"
      class="upgrade-card rarity-${def.rarity} ${synReady ? 'synergy-ready' : ''}"
      data-choose-upgrade="${def.id}"
    >
      <div class="upgrade-top-row">
        <span class="upgrade-key">[${index + 1}]</span>
        <span class="upgrade-cat">${def.category}</span>
        ${def.rarity === 'rare' ? '<span class="upgrade-rare">稀有</span>' : ''}
      </div>
      <div class="upgrade-icon-frame" style="border-color: ${synReady ? triggers[0].accentColor : def.accentColor}">
        <span
          class="upgrade-icon-sprite"
          style="background-image: url('${sheetUrl}'); background-position: ${offsetX}px 0;"
          aria-hidden="true"
        ></span>
      </div>
      <div class="upgrade-name" style="color: ${def.accentColor}">${def.name}</div>
      ${synBadge}
      <div class="upgrade-desc">${def.desc}</div>
      <div class="upgrade-stack">层数 ${currentStacks}/${def.maxStacks} → <strong>${currentStacks + 1}/${def.maxStacks}</strong></div>
    </button>
  `;
}

/** 渲染三张词条协同羁绊进度条（位于强化三选一底部） */
function renderSynergyStrip(currentUpgrades: Record<UpgradeId, number>): string {
  const chips = SYNERGY_LIST.map((syn) => {
    const ownedCount = syn.requires.filter((id) => (currentUpgrades[id] ?? 0) >= 1).length;
    const active = ownedCount === syn.requires.length;
    const reqText = syn.requires.map((id) => UPGRADE_DEFS[id].name).join(' + ');
    return `
      <div class="synergy-chip ${active ? 'active' : ownedCount > 0 ? 'progress' : ''}" style="border-color:${active ? syn.accentColor : ownedCount > 0 ? '#9C7B52' : '#4A3A30'}" title="${syn.desc}">
        <strong style="color:${active ? syn.accentColor : '#D6C8B6'}">${syn.name}</strong>
        <span>${active ? '已激活' : `${ownedCount}/2`}</span>
        <small>${reqText}</small>
      </div>
    `;
  }).join('');
  return `<div class="synergy-strip" aria-label="词条协同羁绊进度">${chips}</div>`;
}

export class UiOverlay {
  private readonly root: HTMLElement;
  private readonly phaseSlot: HTMLElement;
  private readonly settingsSlot: HTMLElement;
  private readonly customRoomSlot: HTMLElement;
  private readonly microSlot: HTMLElement;
  private readonly milestoneSlot: HTMLElement;
  private readonly dojoBar: HTMLElement;
  private readonly audioDock: HTMLElement;
  private readonly callbacks: OverlayCallbacks;
  private lastKey = '';
  private audioSettings: AudioSettings;
  private accessibilitySettings: AccessibilitySettings;
  private touchMode: TouchControlMode = 'auto';
  private touchActive = false;
  private companionEnabled = false;
  private companionCommand: CompanionCommand = 'guard';
  private coopEnabled = false;
  private currentTrack: BgmTrackId = 'title';
  private audioPanelOpen = false;
  private settingsOpen = false;
  private customRoomOpen = false;
  private microOpen = false;
  private selectedEchoBoss: BossKind | null = null;
  private historyFilter: HistoryFilterMode = 'all';
  private customRoomDraft: CustomRoomConfig;
  private customRoomBookmarks: CustomRoomBookmark[] = [];
  private customRoomCodeInput = '';
  private customRoomNameInput = '';
  private renamingBookmarkId: string | null = null;
  private renamingBookmarkDraft = '';
  private customRoomNotice = '自由配置并生成短码分享给好友（零存档污染）';
  private customRoomNoticeKind: 'info' | 'warn' | 'ok' = 'info';
  private rebindingAction: BindableAction | null = null;
  private settingsNotice = '点击任意键帽即可重绑，冲突按键自动互换；ESC 取消';
  private settingsNoticeKind: 'info' | 'warn' | 'ok' = 'info';
  private archiveOpen = false;
  private archiveTab: ArchiveTab = 'boss';
  private movesCat: CatId = 'haru';
  private movesSelectedId: MoveEntryId = 'combo_1_2';
  private movesPlaying = true;
  private movesElapsedMs = 0;
  private movesLastTickTs = 0;
  private movesFrameIndex = 0;
  private movesTimerId: number | null = null;
  private skitFilter: SkitCodexFilter = 'all';
  private skitSelectedId: string | null = null;
  private skitLineIndex = 0;
  private skitVisibleChars = 0;
  private skitTypeTimer = 0;
  private skitHoldTimer = 0;
  private skitLastBlipChar = 0;
  private skitPlaying = false;
  private skitPlaylistActive = false;
  private skitPreviewSound = true;
  private skitLastTickTs = 0;
  private skitTimerId: number | null = null;
  private wardrobeCat: CatId = 'haru';
  private exportNotice = '';
  private exportNoticeKind: 'ok' | 'warn' | '' = '';
  private latestHistoryRef: readonly BattleHistoryEntry[] = [];
  private latestReportEntry: BattleHistoryEntry | null = null;
  private latestStateRef: GameState | null = null;
  private lastSkitDomSig = '';
  private lastMilestoneSig = '';
  private pwaStatus: PwaStatusSnapshot = createInitialPwaStatus();

  // 持久音频控制节点引用（避免拖动滑块时重建失焦）
  private readonly audioPanelEl: HTMLElement;
  private readonly trackLabelEl: HTMLElement;
  private readonly bgmToggleBtn: HTMLButtonElement;
  private readonly sfxToggleBtn: HTMLButtonElement;
  private readonly bgmSlider: HTMLInputElement;
  private readonly sfxSlider: HTMLInputElement;
  private readonly bgmPctEl: HTMLElement;
  private readonly sfxPctEl: HTMLElement;
  private readonly touchModeBtn: HTMLButtonElement;
  private readonly settingsDockBtn: HTMLButtonElement;
  private readonly mixerBtn: HTMLButtonElement;
  private readonly muteBtn: HTMLButtonElement;
  private readonly pwaUpdateBtn: HTMLButtonElement;

  constructor(
    root: HTMLElement,
    callbacks: OverlayCallbacks,
    initialAudio: AudioSettings,
    initialAccessibility: AccessibilitySettings,
    initialTouchMode: TouchControlMode = 'auto',
    initialCustomRoom?: CustomRoomConfig,
    initialCustomRoomBookmarks?: readonly CustomRoomBookmark[],
  ) {
    this.root = root;
    this.callbacks = callbacks;
    this.audioSettings = { ...initialAudio };
    this.accessibilitySettings = {
      ...initialAccessibility,
      keyBindings: { ...initialAccessibility.keyBindings },
    };
    this.touchMode = initialTouchMode;
    this.customRoomDraft = normalizeCustomRoomConfig(
      initialCustomRoom ?? createDefaultCustomRoomConfig(),
    );
    this.customRoomBookmarks = normalizeCustomRoomBookmarks(initialCustomRoomBookmarks);
    this.customRoomCodeInput = encodeCustomRoomCode(this.customRoomDraft);

    // 分离主阶段覆盖层、无障碍设置弹窗与右下角持久音频混音坞，保证拖动滑块与切屏互不干扰
    this.root.innerHTML = '';
    this.phaseSlot = document.createElement('div');
    this.phaseSlot.className = 'phase-slot';
    this.settingsSlot = document.createElement('div');
    this.settingsSlot.className = 'settings-modal-wrap';
    this.settingsSlot.hidden = true;
    this.customRoomSlot = document.createElement('div');
    this.customRoomSlot.className = 'custom-room-modal-wrap';
    this.customRoomSlot.hidden = true;
    this.microSlot = document.createElement('div');
    this.microSlot.className = 'micro-modal-wrap';
    this.microSlot.hidden = true;
    this.milestoneSlot = document.createElement('div');
    this.milestoneSlot.className = 'milestone-toast-slot';
    this.milestoneSlot.setAttribute('aria-live', 'polite');
    this.milestoneSlot.setAttribute('aria-atomic', 'true');
    this.dojoBar = document.createElement('div');
    this.dojoBar.className = 'dojo-bar';
    this.dojoBar.hidden = true;
    this.dojoBar.innerHTML = `
      <button type="button" class="dojo-btn" data-dojo-action="toggle-sparring" title="开关右侧演武木桩发射慢速预警弹球">演武弹球 开</button>
      <button type="button" class="dojo-btn" data-dojo-action="toggle-refill" title="开关大招能量与双猫协同槽自动回满">满能 开</button>
      <button type="button" class="dojo-btn" data-dojo-action="reset" title="清空 DPS 统计与招式进度">重置</button>
      <button type="button" class="dojo-btn dojo-exit" data-dojo-action="exit" title="退出道场返回选角">退出</button>
    `;
    this.audioDock = document.createElement('div');
    this.audioDock.className = 'audio-dock';
    this.audioDock.innerHTML = `
      <div class="audio-panel" hidden>
        <div class="audio-panel-header">
          <span class="audio-now-label">♪ 正在播放</span>
          <strong class="audio-track-name"></strong>
        </div>
        <div class="audio-row">
          <button type="button" class="audio-chip-btn" data-audio-action="toggle-bgm" title="开关背景音乐 (B)">BGM</button>
          <input type="range" min="0" max="100" step="5" class="pixel-slider" data-audio-slider="bgm" aria-label="背景音乐音量" />
          <span class="audio-pct" data-audio-pct="bgm"></span>
        </div>
        <div class="audio-row">
          <button type="button" class="audio-chip-btn" data-audio-action="toggle-sfx" title="开关离散音效">SFX</button>
          <input type="range" min="0" max="100" step="5" class="pixel-slider" data-audio-slider="sfx" aria-label="音效音量" />
          <span class="audio-pct" data-audio-pct="sfx"></span>
        </div>
        <div class="audio-row audio-row-touch">
          <span class="audio-now-label">触控手柄</span>
          <button type="button" class="audio-chip-btn touch-mode-btn" data-audio-action="cycle-touch" title="切换移动端虚拟摇杆显示模式"></button>
        </div>
        <div class="audio-panel-hint">M 总静音 · B 开关BGM · ⚙ 无障碍/键位</div>
      </div>
      <div class="audio-bar">
        <button type="button" class="audio-bar-btn pwa-update-btn" data-audio-action="apply-pwa-update" title="已后台下载新版，点击刷新切换" hidden>
          ↻ 新版就绪
        </button>
        <button type="button" class="audio-bar-btn settings-dock-btn" data-audio-action="toggle-settings" title="无障碍与自定义键位设置">
          ⚙ 设置
        </button>
        <button type="button" class="audio-bar-btn mixer-btn" data-audio-action="toggle-panel" title="音量与音轨设置">
          ♫ 音轨
        </button>
        <button type="button" class="audio-bar-btn mute-btn" data-audio-action="toggle-mute" title="静音/开启全部声音 (M)"></button>
      </div>
    `;
    this.root.appendChild(this.phaseSlot);
    this.root.appendChild(this.dojoBar);
    this.root.appendChild(this.settingsSlot);
    this.root.appendChild(this.customRoomSlot);
    this.root.appendChild(this.microSlot);
    this.root.appendChild(this.milestoneSlot);
    this.root.appendChild(this.audioDock);

    // 成就里程碑弹窗点击立即收起切换下一条（阻止冒泡避免误触发画布挥爪）
    this.milestoneSlot.addEventListener('mousedown', (ev) => ev.stopPropagation());
    this.milestoneSlot.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const card = (ev.target as HTMLElement | null)?.closest('.milestone-toast');
      if (card) {
        this.callbacks.onDismissMilestoneToast();
      }
    });

    // 招式训练道场左下角快捷操作栏（与右下角音频坞对称对齐，不遮挡战斗地板）
    this.dojoBar.addEventListener('mousedown', (ev) => ev.stopPropagation());
    this.dojoBar.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const target = ev.target as HTMLElement | null;
      const btn = target?.closest<HTMLElement>('[data-dojo-action]');
      if (!btn) return;
      const action = btn.dataset.dojoAction;
      if (action === 'toggle-sparring') {
        this.callbacks.onToggleTrainingSparring();
      } else if (action === 'toggle-refill') {
        this.callbacks.onToggleTrainingAutoRefill();
      } else if (action === 'reset') {
        this.callbacks.onResetTraining();
      } else if (action === 'exit') {
        this.callbacks.onReturnTitle();
      }
      this.lastKey = '';
    });

    this.audioPanelEl = this.audioDock.querySelector('.audio-panel') as HTMLElement;
    this.trackLabelEl = this.audioDock.querySelector('.audio-track-name') as HTMLElement;
    this.bgmToggleBtn = this.audioDock.querySelector('[data-audio-action="toggle-bgm"]') as HTMLButtonElement;
    this.sfxToggleBtn = this.audioDock.querySelector('[data-audio-action="toggle-sfx"]') as HTMLButtonElement;
    this.bgmSlider = this.audioDock.querySelector('[data-audio-slider="bgm"]') as HTMLInputElement;
    this.sfxSlider = this.audioDock.querySelector('[data-audio-slider="sfx"]') as HTMLInputElement;
    this.bgmPctEl = this.audioDock.querySelector('[data-audio-pct="bgm"]') as HTMLElement;
    this.sfxPctEl = this.audioDock.querySelector('[data-audio-pct="sfx"]') as HTMLElement;
    this.touchModeBtn = this.audioDock.querySelector('[data-audio-action="cycle-touch"]') as HTMLButtonElement;
    this.settingsDockBtn = this.audioDock.querySelector('[data-audio-action="toggle-settings"]') as HTMLButtonElement;
    this.mixerBtn = this.audioDock.querySelector('[data-audio-action="toggle-panel"]') as HTMLButtonElement;
    this.muteBtn = this.audioDock.querySelector('[data-audio-action="toggle-mute"]') as HTMLButtonElement;
    this.pwaUpdateBtn = this.audioDock.querySelector('[data-audio-action="apply-pwa-update"]') as HTMLButtonElement;

    this.refreshAudioDock();
    this.bindSettingsEvents();
    this.bindCustomRoomEvents();
    this.bindMicroEvents();

    // 音频混音坞独立事件监听（避免冒泡触发 canvas 或其他按钮）
    this.audioDock.addEventListener('mousedown', (ev) => ev.stopPropagation());
    this.audioDock.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const target = ev.target as HTMLElement | null;
      const btn = target?.closest<HTMLElement>('[data-audio-action]');
      if (!btn) return;
      const action = btn.dataset.audioAction;
      if (action === 'toggle-settings') {
        if (this.settingsOpen) this.closeSettings();
        else this.openSettings();
      } else if (action === 'apply-pwa-update') {
        this.callbacks.onApplyPwaUpdate();
      } else if (action === 'toggle-panel') {
        this.audioPanelOpen = !this.audioPanelOpen;
        this.refreshAudioDock();
      } else if (action === 'toggle-mute') {
        this.audioSettings.muted = this.callbacks.onToggleMute();
        this.refreshAudioDock();
      } else if (action === 'toggle-bgm') {
        this.audioSettings.bgmEnabled = this.callbacks.onToggleBgm();
        this.refreshAudioDock();
      } else if (action === 'toggle-sfx') {
        this.audioSettings.sfxEnabled = this.callbacks.onToggleSfx();
        this.refreshAudioDock();
      } else if (action === 'cycle-touch') {
        this.touchMode = this.callbacks.onCycleTouchMode();
        this.refreshAudioDock();
        if (this.settingsOpen) this.renderSettingsModal();
      }
    });

    this.bgmSlider.addEventListener('input', () => {
      const vol = this.callbacks.onSetBgmVolume(Number(this.bgmSlider.value) / 100);
      this.audioSettings.bgmVolume = vol;
      if (vol > 0) this.audioSettings.bgmEnabled = true;
      this.refreshAudioDock();
    });

    this.sfxSlider.addEventListener('input', () => {
      const vol = this.callbacks.onSetSfxVolume(Number(this.sfxSlider.value) / 100);
      this.audioSettings.sfxVolume = vol;
      if (vol > 0) this.audioSettings.sfxEnabled = true;
      this.refreshAudioDock();
    });
    // 松开音效滑块时试听一声，便于直观确认响度
    this.sfxSlider.addEventListener('change', () => {
      this.callbacks.onPreviewSfx();
    });

    // 阶段覆盖层统一事件委托
    this.phaseSlot.addEventListener('click', (ev) => {
      const target = ev.target as HTMLElement | null;
      if (!target) return;

      const selectBtn = target.closest<HTMLElement>('[data-select-cat]');
      if (selectBtn) {
        const catId = selectBtn.dataset.selectCat as CatId;
        this.callbacks.onSelectCat(catId);
        return;
      }

      const themeBtn = target.closest<HTMLElement>('[data-select-theme]');
      if (themeBtn) {
        const themeId = themeBtn.dataset.selectTheme as ArenaThemeId;
        this.callbacks.onSelectTheme(themeId);
        return;
      }

      const modeBtn = target.closest<HTMLElement>('[data-select-mode]');
      if (modeBtn) {
        const modeId = modeBtn.dataset.selectMode as GameMode;
        this.callbacks.onSelectMode(modeId);
        return;
      }

      const affixBtn = target.closest<HTMLElement>('[data-toggle-affix]');
      if (affixBtn) {
        const affixId = affixBtn.dataset.toggleAffix as BossAffixId;
        this.callbacks.onToggleAffix(affixId);
        this.lastKey = '';
        return;
      }

      const trialBtn = target.closest<HTMLElement>('[data-toggle-trial]');
      if (trialBtn) {
        const kind = trialBtn.dataset.toggleTrial;
        if (kind === 'tour') {
          this.callbacks.onToggleEndlessTourLoop();
        } else if (kind === 'dual') {
          this.callbacks.onToggleEndlessDualBoss();
        }
        this.lastKey = '';
        return;
      }

      const upgradeBtn = target.closest<HTMLElement>('[data-choose-upgrade]');
      if (upgradeBtn) {
        const upgradeId = upgradeBtn.dataset.chooseUpgrade as UpgradeId;
        this.callbacks.onChooseUpgrade(upgradeId);
        return;
      }

      const skitActionBtn = target.closest<HTMLElement>('[data-skit-action]');
      if (skitActionBtn) {
        const sAct = skitActionBtn.dataset.skitAction;
        if (sAct === 'skip') {
          this.callbacks.onSkipSkit();
        } else if (sAct === 'replay') {
          this.callbacks.onReplayVictorySkit();
        } else {
          this.callbacks.onAdvanceSkit();
        }
        return;
      }

      const tabBtn = target.closest<HTMLElement>('[data-archive-tab]');
      if (tabBtn) {
        const tab = tabBtn.dataset.archiveTab as ArchiveTab;
        if (tab !== this.archiveTab) {
          this.archiveTab = tab;
          this.exportNotice = '';
          this.exportNoticeKind = '';
          if (tab !== 'moves') {
            this.stopMovesTimer();
          } else {
            this.movesElapsedMs = 0;
            this.movesFrameIndex = 0;
            this.movesPlaying = true;
          }
          if (tab !== 'skit') {
            this.stopSkitCodexTimer();
            this.skitPlaylistActive = false;
          } else if (this.latestStateRef) {
            this.ensureValidSkitSelection(this.latestStateRef, true);
          }
          this.lastKey = '';
        }
        return;
      }

      const skitFilterBtn = target.closest<HTMLElement>('[data-skit-codex-filter]');
      if (skitFilterBtn) {
        const nextFilter = skitFilterBtn.dataset.skitCodexFilter as SkitCodexFilter;
        if (SKIT_CODEX_FILTER_ORDER.includes(nextFilter) && nextFilter !== this.skitFilter) {
          this.skitFilter = nextFilter;
          this.skitPlaylistActive = false;
          if (this.latestStateRef) {
            this.ensureValidSkitSelection(this.latestStateRef, false);
          }
          this.lastKey = '';
        }
        return;
      }

      const skitSelectBtn = target.closest<HTMLElement>('[data-skit-codex-select]');
      if (skitSelectBtn && this.latestStateRef) {
        const scriptId = skitSelectBtn.dataset.skitCodexSelect ?? '';
        if (scriptId && isSkitSeen(this.latestStateRef.skitCodex, scriptId)) {
          this.skitPlaylistActive = false;
          this.startSkitCodexPlayback(scriptId);
          this.lastKey = '';
        }
        return;
      }

      const skitCodexActBtn = target.closest<HTMLElement>('[data-skit-codex-action]');
      if (skitCodexActBtn && this.latestStateRef) {
        const act = skitCodexActBtn.dataset.skitCodexAction;
        const state = this.latestStateRef;
        const playlist = buildSkitPlaylist(state.skitCodex, this.skitFilter);
        if (act === 'toggle-sound') {
          this.skitPreviewSound = !this.skitPreviewSound;
          this.refreshSkitCodexStageDom(state);
        } else if (act === 'playlist') {
          if (this.skitPlaylistActive) {
            this.skitPlaylistActive = false;
            this.refreshSkitCodexStageDom(state);
          } else if (playlist.length > 0) {
            this.skitPlaylistActive = true;
            const targetId =
              this.skitSelectedId && playlist.includes(this.skitSelectedId)
                ? this.skitSelectedId
                : playlist[0];
            this.startSkitCodexPlayback(targetId);
            this.lastKey = '';
          }
        } else if (act === 'replay' && this.skitSelectedId) {
          this.startSkitCodexPlayback(this.skitSelectedId);
          this.refreshSkitCodexStageDom(state);
        } else if (act === 'prev-line' && this.skitSelectedId) {
          const script = SKIT_SCRIPTS[this.skitSelectedId];
          if (script) {
            this.skitLineIndex = Math.max(0, this.skitLineIndex - 1);
            this.resetSkitLinePlayback();
            this.refreshSkitCodexStageDom(state);
          }
        } else if (act === 'next-line' && this.skitSelectedId) {
          const script = SKIT_SCRIPTS[this.skitSelectedId];
          if (script) {
            const line = script.lines[this.skitLineIndex];
            if (line && this.skitVisibleChars < line.text.length) {
              this.skitVisibleChars = line.text.length;
              this.skitTypeTimer = 0;
              this.skitHoldTimer = line.duration ?? 2.1;
              this.refreshSkitCodexStageDom(state);
            } else if (this.skitLineIndex + 1 < script.lines.length) {
              this.skitLineIndex += 1;
              this.resetSkitLinePlayback();
              this.refreshSkitCodexStageDom(state);
            } else if (playlist.length > 1) {
              this.jumpToNextSkitInPlaylist(playlist);
              this.lastKey = '';
            } else {
              this.startSkitCodexPlayback(this.skitSelectedId);
              this.refreshSkitCodexStageDom(state);
            }
          }
        } else if (act === 'next-script' && playlist.length > 0) {
          this.jumpToNextSkitInPlaylist(playlist);
          this.lastKey = '';
        }
        return;
      }

      const jumpBtn = target.closest<HTMLElement>('[data-archive-jump]');
      if (jumpBtn) {
        const targetTab = jumpBtn.dataset.archiveJump as ArchiveTab;
        if (targetTab) {
          this.archiveTab = targetTab;
          if (targetTab === 'moves') {
            this.movesElapsedMs = 0;
            this.movesFrameIndex = 0;
            this.movesPlaying = true;
          }
          this.lastKey = '';
        }
        return;
      }

      const movesCatBtn = target.closest<HTMLElement>('[data-moves-cat]');
      if (movesCatBtn) {
        const nextCat = movesCatBtn.dataset.movesCat as CatId;
        if ((nextCat === 'haru' || nextCat === 'chuyi') && nextCat !== this.movesCat) {
          this.movesCat = nextCat;
          this.movesElapsedMs = 0;
          this.movesFrameIndex = 0;
          this.movesPlaying = true;
          this.lastKey = '';
        }
        return;
      }

      const moveItemBtn = target.closest<HTMLElement>('[data-moves-id]');
      if (moveItemBtn) {
        const nextId = moveItemBtn.dataset.movesId as MoveEntryId;
        if (nextId && nextId !== this.movesSelectedId) {
          this.movesSelectedId = nextId;
          this.movesElapsedMs = 0;
          this.movesFrameIndex = 0;
          this.movesPlaying = true;
          this.lastKey = '';
        }
        return;
      }

      const moveFrameBtn = target.closest<HTMLElement>('[data-moves-frame]');
      if (moveFrameBtn) {
        const idx = Number(moveFrameBtn.dataset.movesFrame);
        const move = getMoveById(this.movesCat, this.movesSelectedId);
        if (Number.isFinite(idx) && idx >= 0 && idx < move.frames.length) {
          this.movesPlaying = false;
          this.movesFrameIndex = idx;
          let sum = 0;
          for (let i = 0; i < idx; i++) sum += move.frames[i].durationMs;
          this.movesElapsedMs = sum;
          this.refreshMovesFrameDom(this.latestStateRef);
        }
        return;
      }

      const movesActionBtn = target.closest<HTMLElement>('[data-moves-action]');
      if (movesActionBtn) {
        const act = movesActionBtn.dataset.movesAction;
        const move = getMoveById(this.movesCat, this.movesSelectedId);
        if (act === 'toggle-play') {
          this.movesPlaying = !this.movesPlaying;
          this.movesLastTickTs = performance.now();
          this.refreshMovesFrameDom(this.latestStateRef);
        } else if (act === 'prev-frame' || act === 'next-frame') {
          this.movesPlaying = false;
          const total = move.frames.length;
          const delta = act === 'prev-frame' ? -1 : 1;
          this.movesFrameIndex = (this.movesFrameIndex + delta + total) % total;
          let sum = 0;
          for (let i = 0; i < this.movesFrameIndex; i++) sum += move.frames[i].durationMs;
          this.movesElapsedMs = sum;
          this.refreshMovesFrameDom(this.latestStateRef);
        }
        return;
      }

      const skinBtn = target.closest<HTMLElement>('[data-skin-cat]');
      if (skinBtn) {
        const catId = skinBtn.dataset.skinCat as CatId;
        const skinId = skinBtn.dataset.skinId ?? 'classic';
        this.callbacks.onBuyOrEquipSkin(catId, skinId);
        this.lastKey = '';
        return;
      }

      const nestBtn = target.closest<HTMLElement>('[data-nest-id]');
      if (nestBtn) {
        const nestId = nestBtn.dataset.nestId as NestDecorId;
        this.callbacks.onBuyOrEquipNest(nestId);
        this.lastKey = '';
        return;
      }

      const wardrobeCatBtn = target.closest<HTMLElement>('[data-wardrobe-cat]');
      if (wardrobeCatBtn) {
        const catId = wardrobeCatBtn.dataset.wardrobeCat as CatId;
        if (catId !== this.wardrobeCat) {
          this.wardrobeCat = catId;
          this.lastKey = '';
        }
        return;
      }

      const accBtn = target.closest<HTMLElement>('[data-accessory-id]');
      if (accBtn) {
        const accId = accBtn.dataset.accessoryId as AccessoryId;
        this.callbacks.onBuyOrToggleAccessory(this.wardrobeCat, accId);
        this.lastKey = '';
        return;
      }

      const titleBtn = target.closest<HTMLElement>('[data-equip-title]');
      if (titleBtn) {
        const titleId = titleBtn.dataset.equipTitle as TitleId;
        this.callbacks.onEquipTitle(titleId);
        this.lastKey = '';
        return;
      }

      const toyBtn = target.closest<HTMLElement>('[data-toybox-id]');
      if (toyBtn) {
        const itemId = toyBtn.dataset.toyboxId as ToyboxItemId;
        this.callbacks.onToggleToyboxDisplay(itemId);
        this.lastKey = '';
        return;
      }

      const frameBtn = target.closest<HTMLElement>('[data-polaroid-frame]');
      if (frameBtn) {
        const frameId = frameBtn.dataset.polaroidFrame as PolaroidFrameId;
        this.callbacks.onSetPolaroidFrame(frameId);
        this.lastKey = '';
        return;
      }

      const filterBtn = target.closest<HTMLElement>('[data-history-filter]');
      if (filterBtn) {
        const nextFilter = filterBtn.dataset.historyFilter as HistoryFilterMode;
        if (HISTORY_FILTER_ORDER.includes(nextFilter) && nextFilter !== this.historyFilter) {
          this.historyFilter = nextFilter;
          this.lastKey = '';
        }
        return;
      }

      const exportHistoryBtn = target.closest<HTMLElement>('[data-export-history]');
      if (exportHistoryBtn) {
        const targetId = Number(exportHistoryBtn.dataset.exportHistory);
        const found = this.latestHistoryRef.find((item) => item.id === targetId);
        if (found) {
          this.triggerShareExport(found);
        }
        return;
      }

      const polaroidHistoryBtn = target.closest<HTMLElement>('[data-polaroid-history]');
      if (polaroidHistoryBtn) {
        const targetId = Number(polaroidHistoryBtn.dataset.polaroidHistory);
        const found = this.latestHistoryRef.find((item) => item.id === targetId);
        if (found && this.latestStateRef) {
          const snap = buildPolaroidFromHistory(
            found,
            {
              nestDecor: this.latestStateRef.meta.equippedNest,
              equippedTitle: this.latestStateRef.meta.equippedTitle,
              totalWins: computeTotalWins(this.buildTitleSnapshot(this.latestStateRef)),
              displayedToybox: this.latestStateRef.meta.displayedToybox,
              polaroidFrame: this.latestStateRef.meta.polaroidFrame,
              polaroidStickers: this.latestStateRef.meta.polaroidStickers,
            },
            Date.now(),
          );
          this.triggerPolaroidExport(snap);
        }
        return;
      }

      const actionBtn = target.closest<HTMLElement>('[data-action]');
      if (!actionBtn) return;
      const action = actionBtn.dataset.action;
      if (action === 'start') {
        const active = this.phaseSlot.querySelector<HTMLElement>('.cat-card.selected')?.dataset.selectCat as CatId | undefined;
        this.callbacks.onStart(active ?? 'haru');
      } else if (action === 'training') {
        const active = this.phaseSlot.querySelector<HTMLElement>('.cat-card.selected')?.dataset.selectCat as CatId | undefined;
        this.callbacks.onStartTraining(active ?? 'haru');
      } else if (action === 'toggle-companion') {
        this.companionEnabled = this.callbacks.onToggleCompanionAi();
        if (this.companionEnabled) this.coopEnabled = false;
        this.lastKey = '';
      } else if (action === 'toggle-coop') {
        this.coopEnabled = this.callbacks.onToggleCoopMode();
        if (this.coopEnabled) this.companionEnabled = false;
        this.lastKey = '';
      } else if (action === 'set-companion-cmd') {
        const cmd = actionBtn.dataset.cmd as CompanionCommand | undefined;
        if (cmd === 'guard' || cmd === 'assault' || cmd === 'kite') {
          this.companionCommand = this.callbacks.onSetCompanionCommand(cmd);
          this.lastKey = '';
        }
      } else if (action === 'dojo-sparring') {
        this.callbacks.onToggleTrainingSparring();
        this.lastKey = '';
      } else if (action === 'dojo-refill') {
        this.callbacks.onToggleTrainingAutoRefill();
        this.lastKey = '';
      } else if (action === 'dojo-reset') {
        this.callbacks.onResetTraining();
        this.callbacks.onResume();
      } else if (action === 'resume') {
        this.callbacks.onResume();
      } else if (action === 'restart') {
        this.callbacks.onRestart();
      } else if (action === 'title') {
        this.callbacks.onReturnTitle();
      } else if (action === 'codex-open') {
        this.archiveOpen = true;
        this.archiveTab = 'boss';
        this.lastKey = '';
      } else if (action === 'nest-open') {
        this.archiveOpen = true;
        this.archiveTab = 'nest';
        this.lastKey = '';
      } else if (action === 'wardrobe-open') {
        this.archiveOpen = true;
        this.archiveTab = 'wardrobe';
        this.lastKey = '';
      } else if (action === 'wardrobe-clear') {
        this.callbacks.onClearAccessories(this.wardrobeCat);
        this.lastKey = '';
      } else if (action === 'toybox-clear') {
        this.callbacks.onClearToyboxDisplay();
        this.lastKey = '';
      } else if (action === 'toybox-auto') {
        this.callbacks.onAutoFillToyboxDisplay();
        this.lastKey = '';
      } else if (action === 'polaroid-toggle-stickers') {
        this.callbacks.onTogglePolaroidStickers();
        this.lastKey = '';
      } else if (action === 'codex-close') {
        this.archiveOpen = false;
        this.stopMovesTimer();
        this.stopSkitCodexTimer();
        this.skitPlaylistActive = false;
        this.lastKey = '';
      } else if (action === 'cycle-touch-modal') {
        this.touchMode = this.callbacks.onCycleTouchMode();
        this.refreshAudioDock();
        this.lastKey = '';
      } else if (action === 'settings-open') {
        this.openSettings();
      } else if (action === 'custom-open') {
        this.openCustomRoom(
          this.latestStateRef?.customRoom.active
            ? this.latestStateRef.customRoom.config
            : undefined,
        );
      } else if (action === 'micro-open') {
        this.openMicro();
      } else if (action === 'milestone-preview') {
        this.callbacks.onPreviewMilestoneToast();
      } else if (action === 'copy-active-room-code' && this.latestStateRef?.customRoom.active) {
        const code = this.latestStateRef.customRoom.shareCode;
        void this.copyTextToClipboard(code).then((ok) => {
          this.exportNotice = ok
            ? `已复制房间短码：${code}`
            : `请手动复制短码：${code}`;
          this.exportNoticeKind = ok ? 'ok' : 'warn';
          this.lastKey = '';
        });
      } else if (action === 'bookmark-active-room' && this.latestStateRef?.customRoom.active) {
        const cfg = this.latestStateRef.customRoom.config;
        const res = saveCustomRoomBookmark(
          this.customRoomBookmarks,
          buildDefaultBookmarkName(cfg),
          cfg,
          Date.now(),
        );
        if (res.ok) {
          this.customRoomBookmarks = res.list;
          this.callbacks.onSaveCustomRoomBookmarks(this.customRoomBookmarks);
          this.exportNotice =
            res.status === 'updated'
              ? `已更新收藏夹：「${res.bookmark.name}」`
              : `已加入好友短码收藏夹：「${res.bookmark.name}」（${this.customRoomBookmarks.length}/${MAX_CUSTOM_ROOM_BOOKMARKS}）`;
          this.exportNoticeKind = 'ok';
        } else {
          this.exportNotice = res.error;
          this.exportNoticeKind = 'warn';
        }
        this.lastKey = '';
      } else if (action === 'export-report' && this.latestReportEntry) {
        this.triggerShareExport(this.latestReportEntry);
      } else if (action === 'export-compare' && this.latestHistoryRef.length > 0) {
        this.triggerCompareExport(this.latestHistoryRef, this.historyFilter);
      } else if (action === 'export-polaroid-report' && this.latestReportEntry && this.latestStateRef) {
        const snap = buildPolaroidFromHistory(
          this.latestReportEntry,
          {
            nestDecor: this.latestStateRef.meta.equippedNest,
            equippedTitle: this.latestStateRef.meta.equippedTitle,
            totalWins: computeTotalWins(this.buildTitleSnapshot(this.latestStateRef)),
            displayedToybox: this.latestStateRef.meta.displayedToybox,
            polaroidFrame: this.latestStateRef.meta.polaroidFrame,
            polaroidStickers: this.latestStateRef.meta.polaroidStickers,
          },
          Date.now(),
        );
        this.triggerPolaroidExport(snap);
      } else if (action === 'export-polaroid-studio' && this.latestStateRef) {
        const snap = buildPolaroidFromState(this.latestStateRef, Date.now());
        this.triggerPolaroidExport(snap);
      }
    });
  }

  /** 执行分享战报卡片 PNG 导出并显示非阻塞反馈 */
  private triggerShareExport(entry: BattleHistoryEntry): void {
    this.exportNotice = '正在生成 960×540 像素战报卡...';
    this.exportNoticeKind = 'ok';
    this.lastKey = '';
    void this.callbacks.onExportShareCard(entry).then((res) => {
      if (res.ok) {
        this.exportNotice = `已导出战报卡：${res.filename}`;
        this.exportNoticeKind = 'ok';
      } else {
        this.exportNotice = '导出失败，请重试或更换现代浏览器';
        this.exportNoticeKind = 'warn';
      }
      this.lastKey = '';
    });
  }

  /** 执行最近战绩对比曲线图 PNG 导出并显示非阻塞反馈（支持按当前模式筛选导出） */
  private triggerCompareExport(
    history: readonly BattleHistoryEntry[],
    filterMode: HistoryFilterMode = 'all',
  ): void {
    const filtered = filterBattleHistory(history, filterMode);
    if (filtered.length === 0) {
      this.exportNotice = '当前筛选下暂无战报，请先切换至「全部」';
      this.exportNoticeKind = 'warn';
      this.lastKey = '';
      return;
    }
    const label = filterMode === 'all' ? '' : `「${HISTORY_FILTER_LABELS[filterMode]}」`;
    this.exportNotice = `正在生成 960×540 ${label}战绩对比曲线图...`;
    this.exportNoticeKind = 'ok';
    this.lastKey = '';
    void this.callbacks.onExportCompareChart(history, filterMode).then((res) => {
      if (res.ok) {
        this.exportNotice = `已导出对比曲线：${res.filename}`;
        this.exportNoticeKind = 'ok';
      } else {
        this.exportNotice = '导出对比曲线失败，请重试或更换现代浏览器';
        this.exportNoticeKind = 'warn';
      }
      this.lastKey = '';
    });
  }

  /** 判断限时微挑战选单是否打开 */
  public isMicroOpen(): boolean {
    return this.microOpen;
  }

  /** 打开限时微挑战选单弹窗（Boss 残影速通 / 每日精英悬赏） */
  public openMicro(): void {
    if (this.settingsOpen) this.closeSettings();
    if (this.customRoomOpen) this.closeCustomRoom();
    this.microOpen = true;
    this.microSlot.hidden = false;
    if (this.latestStateRef && !this.selectedEchoBoss) {
      this.selectedEchoBoss = getDailyEchoBoss(this.latestStateRef.dailyConfig.dateKey);
    }
    this.renderMicroModal();
  }

  /** 关闭限时微挑战选单弹窗 */
  public closeMicro(): void {
    this.microOpen = false;
    this.microSlot.hidden = true;
  }

  /** 绑定限时微挑战弹窗交互事件 */
  private bindMicroEvents(): void {
    this.microSlot.addEventListener('mousedown', (ev) => ev.stopPropagation());
    this.microSlot.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const target = ev.target as HTMLElement | null;
      if (!target) return;
      if (target === this.microSlot) {
        this.closeMicro();
        return;
      }
      const actionBtn = target.closest<HTMLElement>('[data-micro-action]');
      if (actionBtn) {
        const act = actionBtn.dataset.microAction;
        if (act === 'close') {
          this.closeMicro();
        } else if (act === 'start-echo') {
          const dateKey = this.latestStateRef?.dailyConfig.dateKey ?? '2027-01-01';
          const boss = this.selectedEchoBoss ?? getDailyEchoBoss(dateKey);
          this.closeMicro();
          this.callbacks.onStartMicroChallenge('boss_echo', boss);
        } else if (act === 'start-bounty') {
          this.closeMicro();
          this.callbacks.onStartMicroChallenge('daily_bounty');
        }
        return;
      }
      const bossBtn = target.closest<HTMLElement>('[data-echo-boss]');
      if (bossBtn) {
        const boss = bossBtn.dataset.echoBoss as BossKind;
        if (BOSS_CODEX_ORDER.includes(boss)) {
          this.selectedEchoBoss = boss;
          this.renderMicroModal();
        }
      }
    });
  }

  /** 渲染「限时微挑战（Boss 残影速通 / 每日精英悬赏）」独立弹窗 */
  private renderMicroModal(): void {
    if (!this.microOpen || !this.latestStateRef) return;
    const state = this.latestStateRef;
    const dateKey = state.dailyConfig.dateKey;
    const dailyEcho = getDailyEchoBoss(dateKey);
    const chosenBoss = this.selectedEchoBoss ?? dailyEcho;
    this.selectedEchoBoss = chosenBoss;
    const contract = getDailyBountyContract(dateKey);
    const rec = state.micro.records;
    const summary = getMicroProgressSummary(rec, dateKey);
    const microIconsUrl = getMicroIconsSheetUrl();

    const renderStars = (stars: number) =>
      `<span class="micro-stars" aria-label="${stars}/3星">${[1, 2, 3]
        .map((n) => `<i class="${n <= stars ? 'on' : ''}">★</i>`)
        .join('')}</span>`;

    const bossCardsHtml = BOSS_CODEX_ORDER.map((bk) => {
      const def = BOSS_CODEX_DEFS[bk];
      const theme = ARENA_THEMES[BOSS_ECHO_THEME_MAP[bk]];
      const bestTime = rec.bestEchoTimes[bk] ?? 0;
      const stars = rec.echoStars[bk] ?? 0;
      const selected = bk === chosenBoss;
      const isToday = bk === dailyEcho;
      return `
        <button
          type="button"
          class="micro-boss-card ${selected ? 'selected' : ''}"
          data-echo-boss="${bk}"
          aria-pressed="${selected ? 'true' : 'false'}"
          style="--boss-accent:${def.accentColor}"
        >
          <img src="${getBossIconUrl(def.iconFile)}" width="20" height="20" alt="${def.codeName}" class="micro-boss-icon" />
          <div class="micro-boss-meta">
            <div class="micro-boss-top">
              <strong>${def.codeName}</strong>
              ${isToday ? '<span class="micro-today-tag">今日推荐</span>' : ''}
              <span class="micro-theme-mini">${theme.shortName}</span>
            </div>
            <div class="micro-boss-bottom">
              ${renderStars(stars)}
              <span class="micro-time-mini">${bestTime > 0 ? `${bestTime.toFixed(1)}s` : '未破'}</span>
            </div>
          </div>
        </button>
      `;
    }).join('');

    const renderWaveTags = (wave: readonly string[]) => {
      const counts = new Map<string, number>();
      for (const k of wave) {
        counts.set(k, (counts.get(k) ?? 0) + 1);
      }
      const names: Record<string, string> = {
        mouse: '发条鼠',
        yarn: '毛线怪',
        robovac: '扫地先锋',
        elite_mouse: '强化鼠',
        elite_yarn: '静电球',
      };
      return [...counts.entries()]
        .map(
          ([k, cnt]) =>
            `<span class="micro-enemy-tag ${k.startsWith('elite_') ? 'elite' : ''}">${names[k] ?? k}×${cnt}</span>`,
        )
        .join('');
    };

    const echoDef = MICRO_CHALLENGE_DEFS.boss_echo;
    const bountyDef = MICRO_CHALLENGE_DEFS.daily_bounty;
    const chosenDef = BOSS_CODEX_DEFS[chosenBoss];
    const bonusUpgDef = UPGRADE_DEFS[contract.bonusUpgrade];

    this.microSlot.innerHTML = `
      <div class="panel micro-panel" role="dialog" aria-modal="true" aria-label="限时微挑战">
        <div class="settings-header micro-header">
          <div class="micro-title-wrap">
            <span class="title-badge micro-head-badge">TIMED MICRO CHALLENGES · 60–90s</span>
            <h2 class="modal-title micro-modal-title">限时微挑战 · 残影速通 & 每日精英悬赏</h2>
          </div>
          <button type="button" class="modal-close-btn" data-micro-action="close" aria-label="关闭">✕</button>
        </div>
        <div class="micro-grid">
          <section class="micro-card micro-echo-card">
            <div class="micro-card-head">
              <span class="micro-icon-sprite" style="background-image:url('${microIconsUrl}');background-position:0 0;" aria-hidden="true"></span>
              <div class="micro-card-head-text">
                <h3>${echoDef.name}</h3>
                <span>${echoDef.timeLimitSec}s 极限单挑 · 已获 ${summary.totalStars}/${summary.maxStars}★</span>
              </div>
            </div>
            <div class="micro-boss-list">${bossCardsHtml}</div>
            <div class="micro-rule-strip">
              <span>开局：满能量 + 60% 协同 + 磨爪利刃×2</span>
              <span>★≤${BOSS_ECHO_STAR_THRESHOLDS.star1}s · ★★≤${BOSS_ECHO_STAR_THRESHOLDS.star2}s · ★★★≤${BOSS_ECHO_STAR_THRESHOLDS.star3}s</span>
            </div>
            <button type="button" class="primary-btn micro-launch-btn echo" data-micro-action="start-echo">
              速通 ${chosenDef.codeName} 残影 (${echoDef.timeLimitSec}s)
            </button>
          </section>
          <section class="micro-card micro-bounty-card">
            <div class="micro-card-head">
              <span class="micro-icon-sprite" style="background-image:url('${microIconsUrl}');background-position:-32px 0;" aria-hidden="true"></span>
              <div class="micro-card-head-text">
                <h3>${bountyDef.name}</h3>
                <span>${bountyDef.timeLimitSec}s 双波全歼 · ${rec.todayBountyCleared ? '今日已领赏 ✓' : '今日待接取'}</span>
              </div>
            </div>
            <div class="micro-bounty-ticket" style="--bounty-accent:${contract.accentColor}">
              <div class="micro-ticket-top">
                <strong style="color:${contract.accentColor}">${contract.title}</strong>
                <span class="micro-ticket-code">${contract.code}</span>
              </div>
              <p class="micro-ticket-desc">${contract.desc}</p>
              <div class="micro-ticket-tags">
                <span class="micro-enemy-tag theme">场景 · ${ARENA_THEMES[contract.theme].name}</span>
                <span class="micro-enemy-tag buff" style="border-color:${bonusUpgDef.accentColor};color:${bonusUpgDef.accentColor}">赠 · ${bonusUpgDef.name}</span>
              </div>
              <div class="micro-wave-row">
                <span class="micro-wave-lbl">第1波</span>
                <div class="micro-wave-tags">${renderWaveTags(contract.waves[0])}</div>
              </div>
              <div class="micro-wave-row">
                <span class="micro-wave-lbl">第2波</span>
                <div class="micro-wave-tags">${renderWaveTags(contract.waves[1])}</div>
              </div>
            </div>
            <div class="micro-bounty-stats">
              <span>今日最佳 <strong>${rec.todayBountyBestTime > 0 ? `${rec.todayBountyBestTime.toFixed(1)}s` : '--'}</strong></span>
              <span>悬赏连签 <strong>${rec.bountyStreak}天</strong></span>
              <span>历史通关 <strong>${rec.totalBountyClears}次</strong></span>
            </div>
            <div class="micro-rule-strip warm">
              <span>首通 +22罐（3星再+6罐）· 独立连签不干扰每日十波</span>
              <span>★≤${BOUNTY_STAR_THRESHOLDS.star1}s · ★★≤${BOUNTY_STAR_THRESHOLDS.star2}s · ★★★≤${BOUNTY_STAR_THRESHOLDS.star3}s</span>
            </div>
            <button type="button" class="primary-btn micro-launch-btn bounty" data-micro-action="start-bounty">
              ${rec.todayBountyCleared ? '重刷今日悬赏' : '接取今日悬赏'} (${bountyDef.timeLimitSec}s)
            </button>
          </section>
        </div>
        <div class="micro-foot-note">说明：限时微挑战不污染主线最高波次、Boss 首破图鉴与成就徽章，战报自动标注「微挑战」可供曲线图筛选复盘。</div>
      </div>
    `;
  }

  /** 执行双猫凯旋/日常像素拍立得合照 PNG 导出并显示非阻塞反馈 */
  private triggerPolaroidExport(snapshot: PolaroidSnapshot): void {
    this.exportNotice = '正在冲洗 800×960 像素拍立得合照...';
    this.exportNoticeKind = 'ok';
    this.lastKey = '';
    void this.callbacks.onExportPolaroid(snapshot).then((res) => {
      if (res.ok) {
        this.exportNotice = `已导出拍立得合照：${res.filename}`;
        this.exportNoticeKind = 'ok';
      } else {
        this.exportNotice = '导出拍立得合照失败，请重试或更换现代浏览器';
        this.exportNoticeKind = 'warn';
      }
      this.lastKey = '';
    });
  }

  /** 绑定无障碍与键位设置弹窗事件（支持滑块实时更新且不失焦） */
  private bindSettingsEvents(): void {
    this.settingsSlot.addEventListener('mousedown', (ev) => ev.stopPropagation());
    this.settingsSlot.addEventListener('input', (ev) => {
      const target = ev.target as HTMLInputElement | null;
      if (!target || target.dataset.settingsSlider !== 'shake') return;
      const next = this.callbacks.onSetShakeIntensity(Number(target.value) / 100);
      this.accessibilitySettings = { ...next, keyBindings: { ...next.keyBindings } };
      const pctEl = this.settingsSlot.querySelector<HTMLElement>('[data-settings-pct="shake"]');
      if (pctEl) {
        const pct = Math.round(next.shakeIntensity * 100);
        pctEl.textContent = pct === 0 ? '关闭' : `${pct}%`;
      }
    });
    this.settingsSlot.addEventListener('click', (ev) => {
      const target = ev.target as HTMLElement | null;
      if (!target) return;
      if (target === this.settingsSlot) {
        this.closeSettings();
        return;
      }
      const bindBtn = target.closest<HTMLElement>('[data-bind-action]');
      if (bindBtn) {
        const action = bindBtn.dataset.bindAction as BindableAction;
        if (this.rebindingAction === action) {
          this.rebindingAction = null;
          this.settingsNotice = '已取消改键';
          this.settingsNoticeKind = 'info';
        } else {
          this.rebindingAction = action;
          this.settingsNotice = `正在绑定「${BINDABLE_ACTION_DEFS[action].label}」，请按下新按键（ESC 取消）`;
          this.settingsNoticeKind = 'warn';
        }
        this.renderSettingsModal();
        return;
      }
      const btn = target.closest<HTMLElement>('[data-settings-action]');
      if (!btn) return;
      const action = btn.dataset.settingsAction;
      if (action === 'close') {
        this.closeSettings();
      } else if (action === 'toggle-flash') {
        const next = this.callbacks.onToggleReduceFlash();
        this.accessibilitySettings = { ...next, keyBindings: { ...next.keyBindings } };
        this.settingsNotice = next.reduceFlash
          ? '已开启「减少闪烁」：关闭高频闪白、隐身闪动与强闪烁预警'
          : '已关闭「减少闪烁」，恢复经典闪烁反馈';
        this.settingsNoticeKind = 'ok';
        this.renderSettingsModal();
      } else if (action === 'toggle-contrast') {
        const next = this.callbacks.onToggleHighContrastTelegraph();
        this.accessibilitySettings = { ...next, keyBindings: { ...next.keyBindings } };
        this.settingsNotice = next.highContrastTelegraph
          ? '已开启「高对比度预警描边」：强化轨道/红圈/弹幕深黑明黄双框'
          : '已恢复标准预警描边';
        this.settingsNoticeKind = 'ok';
        this.renderSettingsModal();
      } else if (action === 'toggle-dps') {
        const next = this.callbacks.onToggleDpsOverlay();
        this.accessibilitySettings = { ...next, keyBindings: { ...next.keyBindings } };
        this.settingsNotice = next.showDpsOverlay
          ? '已开启「实时 DPS 小浮窗」：局内右下角将显示滚动秒伤与双猫分项'
          : '已关闭「实时 DPS 小浮窗」';
        this.settingsNoticeKind = 'ok';
        this.renderSettingsModal();
      } else if (action === 'toggle-skits') {
        const next = this.callbacks.onToggleShowSkits();
        this.accessibilitySettings = { ...next, keyBindings: { ...next.keyBindings } };
        this.settingsNotice = next.showSkits
          ? '已开启「双猫剧情小剧场」：开场/Boss 击败/凯旋弹出可跳过对话气泡'
          : '已关闭「双猫剧情小剧场」（凯旋页仍可主动重看）';
        this.settingsNoticeKind = 'ok';
        this.renderSettingsModal();
      } else if (action === 'cycle-touch') {
        this.touchMode = this.callbacks.onCycleTouchMode();
        this.refreshAudioDock();
        this.lastKey = '';
        this.renderSettingsModal();
      } else if (action === 'toggle-companion') {
        this.companionEnabled = this.callbacks.onToggleCompanionAi();
        if (this.companionEnabled) this.coopEnabled = false;
        this.settingsNotice = this.companionEnabled
          ? '已开启「AI 伙伴协战（实验）」：另一只猫咪将实时伴飞作战，按 [G] 切换护主/突袭/风筝！'
          : '已关闭「AI 伙伴协战」，恢复经典单猫控场与援护切换玩法';
        this.settingsNoticeKind = 'ok';
        this.lastKey = '';
        this.renderSettingsModal();
      } else if (action === 'toggle-coop') {
        this.coopEnabled = this.callbacks.onToggleCoopMode();
        if (this.coopEnabled) this.companionEnabled = false;
        this.settingsNotice = this.coopEnabled
          ? '已开启「本地双人合作」：P1 操控 Haru（WASD），P2 操控 Chuyi（↑↓←→），与 AI 协战互斥！'
          : '已关闭「本地双人合作」，恢复单人操控模式';
        this.settingsNoticeKind = 'ok';
        this.lastKey = '';
        this.renderSettingsModal();
      } else if (action === 'set-companion-cmd') {
        const cmd = btn.dataset.cmd as CompanionCommand | undefined;
        if (cmd === 'guard' || cmd === 'assault' || cmd === 'kite') {
          this.companionCommand = this.callbacks.onSetCompanionCommand(cmd);
          const def = COMPANION_COMMAND_DEFS[this.companionCommand];
          this.settingsNotice = `已切换 AI 伙伴战术为「${def.name}」：${def.desc}`;
          this.settingsNoticeKind = 'ok';
          this.lastKey = '';
          this.renderSettingsModal();
        }
      } else if (action === 'test-shake') {
        this.callbacks.onTestShake();
        this.settingsNotice =
          this.accessibilitySettings.shakeIntensity <= 0
            ? '当前屏震已关闭（0%），拖动滑块可调高强度'
            : `已触发试震（强度 ${Math.round(this.accessibilitySettings.shakeIntensity * 100)}%）`;
        this.settingsNoticeKind = 'info';
        this.renderSettingsModal();
      } else if (action === 'reset') {
        const next = this.callbacks.onResetAccessibility();
        this.accessibilitySettings = { ...next, keyBindings: { ...next.keyBindings } };
        this.rebindingAction = null;
        this.settingsNotice = '已恢复全部无障碍选项与默认键位映射';
        this.settingsNoticeKind = 'ok';
        this.lastKey = '';
        this.renderSettingsModal();
      } else if (action === 'pwa-install') {
        void this.callbacks.onInstallPwa().then((outcome) => {
          this.settingsNotice =
            outcome === 'accepted'
              ? '正在将《喵星竞技场》安装到桌面/主屏幕！'
              : outcome === 'dismissed'
                ? '已取消本次安装提示，稍后仍可重新点击安装'
                : '当前浏览器暂未提供一键安装提示，可通过地址栏/菜单添加主屏幕';
          this.settingsNoticeKind = outcome === 'accepted' ? 'ok' : 'info';
          if (this.settingsOpen) this.renderSettingsModal();
        });
      } else if (action === 'pwa-check') {
        this.settingsNotice = '正在向远端检查新版本与离线缓存…';
        this.settingsNoticeKind = 'info';
        this.renderSettingsModal();
        void this.callbacks.onCheckPwaUpdate().then((res) => {
          this.settingsNotice =
            res === 'updated'
              ? '发现新版本并已完成预缓存！点击「立即更新」即可刷新'
              : res === 'latest'
                ? '当前已是最新版本，离线缓存完好'
                : '当前环境未启用 Service Worker 缓存（如本地 dev 模式）';
          this.settingsNoticeKind = res === 'updated' ? 'ok' : 'info';
          if (this.settingsOpen) this.renderSettingsModal();
        });
      } else if (action === 'pwa-update') {
        this.callbacks.onApplyPwaUpdate();
      }
    });
  }

  /** 打开无障碍与自定义键位设置弹窗（战斗中自动触发暂停） */
  public openSettings(): void {
    this.audioPanelOpen = false;
    if (this.microOpen) this.closeMicro();
    this.callbacks.onOpenSettingsAutoPause();
    this.settingsOpen = true;
    this.rebindingAction = null;
    this.settingsNotice = '点击任意键帽即可重绑，冲突按键自动互换；ESC 取消';
    this.settingsNoticeKind = 'info';
    this.settingsSlot.hidden = false;
    this.renderSettingsModal();
    this.refreshAudioDock();
  }

  /** 关闭无障碍与自定义键位设置弹窗 */
  public closeSettings(): void {
    if (!this.settingsOpen) return;
    this.settingsOpen = false;
    this.rebindingAction = null;
    this.settingsSlot.hidden = true;
    this.lastKey = '';
    this.refreshAudioDock();
  }

  /** 设置弹窗是否正处于打开状态 */
  public isSettingsOpen(): boolean {
    return this.settingsOpen;
  }

  /** 同步外部无障碍配置（供初始化或测试更新） */
  public syncAccessibilityState(settings: AccessibilitySettings): void {
    if (getAccessibilitySignature(this.accessibilitySettings) === getAccessibilitySignature(settings)) {
      return;
    }
    this.accessibilitySettings = {
      ...settings,
      keyBindings: { ...settings.keyBindings },
    };
    this.lastKey = '';
    if (this.settingsOpen) this.renderSettingsModal();
  }

  /** 优先拦截设置弹窗与键位监听状态下的键盘事件；返回 true 表示事件已消费 */
  public handleSettingsKeyDown(code: string): boolean {
    if (!this.settingsOpen) return false;
    if (this.rebindingAction) {
      if (code === 'Escape') {
        this.rebindingAction = null;
        this.settingsNotice = '已取消改键';
        this.settingsNoticeKind = 'info';
        this.renderSettingsModal();
        return true;
      }
      const action = this.rebindingAction;
      const result = this.callbacks.onBindKey(action, code);
      this.accessibilitySettings = {
        ...result.settings,
        keyBindings: { ...result.settings.keyBindings },
      };
      if (result.error) {
        this.settingsNotice = result.error;
        this.settingsNoticeKind = 'warn';
      } else {
        this.rebindingAction = null;
        const label = BINDABLE_ACTION_DEFS[action].label;
        const keyText = formatKeyCode(code);
        if (result.swappedWith) {
          this.settingsNotice = `已将「${label}」设为 [${keyText}]，并与「${BINDABLE_ACTION_DEFS[result.swappedWith].label}」互换`;
        } else {
          this.settingsNotice = `已将「${label}」绑定为 [${keyText}]`;
        }
        this.settingsNoticeKind = 'ok';
        this.lastKey = '';
      }
      this.renderSettingsModal();
      return true;
    }
    if (code === 'Escape') {
      this.closeSettings();
      return true;
    }
    return true;
  }

  /** 渲染独立无障碍与自定义键位设置弹窗 */
  private renderSettingsModal(): void {
    const s = this.accessibilitySettings;
    const shakePct = Math.round(s.shakeIntensity * 100);
    const touchText =
      this.touchMode === 'on'
        ? '强制开启'
        : this.touchMode === 'off'
          ? '已关闭'
          : this.touchActive
            ? '自动(开)'
            : '自动识别';

    const renderGroup = (group: 'move' | 'combat' | 'system', title: string) => {
      const items = BINDABLE_ACTION_ORDER.filter((id) => BINDABLE_ACTION_DEFS[id].group === group)
        .map((id) => {
          const def = BINDABLE_ACTION_DEFS[id];
          const isListening = this.rebindingAction === id;
          const keyLabel = isListening ? '请按键...' : formatKeyCode(s.keyBindings[id]);
          return `
            <div class="keybind-row">
              <span class="keybind-label">${def.label}</span>
              <button
                type="button"
                class="keybind-btn ${isListening ? 'listening' : ''}"
                data-bind-action="${id}"
                aria-pressed="${isListening ? 'true' : 'false'}"
              >${keyLabel}</button>
            </div>
          `;
        })
        .join('');
      return `
        <div class="keybind-group">
          <div class="keybind-group-title">${title}</div>
          <div class="keybind-list">${items}</div>
        </div>
      `;
    };

    this.settingsSlot.innerHTML = `
      <div class="panel settings-panel" role="dialog" aria-modal="true" aria-label="无障碍与操作设置">
        <div class="archive-top-header">
          <div class="archive-heading">
            <div class="title-badge">ACCESSIBILITY · 无障碍与操作设置</div>
            <h2 class="modal-title archive-title">视觉舒适 · 屏震手感 · 键位映射</h2>
          </div>
          <span class="settings-save-pill">自动保存</span>
        </div>

        <div class="a11y-grid">
          <div class="a11y-card">
            <div class="a11y-card-head">
              <strong>屏震强度</strong>
              <span class="a11y-val" data-settings-pct="shake">${shakePct === 0 ? '关闭' : `${shakePct}%`}</span>
            </div>
            <div class="a11y-slider-row">
              <input
                type="range"
                min="0"
                max="100"
                step="5"
                value="${shakePct}"
                class="pixel-slider"
                data-settings-slider="shake"
                aria-label="屏幕震动强度"
              />
              <button type="button" class="mini-action-btn" data-settings-action="test-shake">试震</button>
            </div>
            <div class="a11y-desc">调低至 0% 可完全关闭受击、重砸与大招震屏</div>
          </div>

          <div class="a11y-card">
            <div class="a11y-card-head">
              <strong>减少闪烁模式</strong>
              <button
                type="button"
                class="toggle-chip ${s.reduceFlash ? 'on' : ''}"
                data-settings-action="toggle-flash"
                aria-pressed="${s.reduceFlash ? 'true' : 'false'}"
              >${s.reduceFlash ? '已开启' : '已关闭'}</button>
            </div>
            <div class="a11y-desc">抑制受击纯白爆闪、无敌隐身闪烁、满能频闪与切场强闪</div>
          </div>

          <div class="a11y-card">
            <div class="a11y-card-head">
              <strong>高对比预警描边</strong>
              <button
                type="button"
                class="toggle-chip contrast ${s.highContrastTelegraph ? 'on' : ''}"
                data-settings-action="toggle-contrast"
                aria-pressed="${s.highContrastTelegraph ? 'true' : 'false'}"
              >${s.highContrastTelegraph ? '已开启' : '已关闭'}</button>
            </div>
            <div class="a11y-desc">为敌方轨道/红圈/扇形/弹幕叠加深黑明黄双框与黄底标识</div>
          </div>

          <div class="a11y-card">
            <div class="a11y-card-head">
              <strong>移动端触控手柄</strong>
              <button
                type="button"
                class="toggle-chip touch ${this.touchMode === 'on' ? 'on' : ''}"
                data-settings-action="cycle-touch"
              >${touchText}</button>
            </div>
            <div class="a11y-desc">支持自动识别触屏设备、强制常显或桌面完全关闭</div>
          </div>

          <div class="a11y-card">
            <div class="a11y-card-head">
              <strong>实时 DPS 小浮窗</strong>
              <button
                type="button"
                class="toggle-chip dps ${s.showDpsOverlay ? 'on' : ''}"
                data-settings-action="toggle-dps"
                aria-pressed="${s.showDpsOverlay ? 'true' : 'false'}"
              >${s.showDpsOverlay ? '已开启' : '已关闭'}</button>
            </div>
            <div class="a11y-desc">3s 滚动总秒伤、双猫分项与峰值单击</div>
          </div>

          <div class="a11y-card">
            <div class="a11y-card-head">
              <strong>双猫剧情小剧场</strong>
              <button
                type="button"
                class="toggle-chip skit ${s.showSkits ? 'on' : ''}"
                data-settings-action="toggle-skits"
                aria-pressed="${s.showSkits ? 'true' : 'false'}"
              >${s.showSkits ? '已开启' : '已关闭'}</button>
            </div>
            <div class="a11y-desc">开场/Boss/凯旋可跳过像素对话气泡</div>
          </div>
        </div>

        <div class="companion-settings-bar">
          <div class="companion-settings-copy">
            <strong>双猫协同模式 <span class="exp-badge">实验</span></strong>
            <span>2P合作与 AI 协战互斥；交替命中触发「默契连携」与满层心意相通</span>
          </div>
          <div class="companion-settings-controls">
            <div class="tactic-chip-row" role="group" aria-label="AI 伙伴战术指令">
              ${COMPANION_COMMAND_ORDER.map((cid) => {
                const def = COMPANION_COMMAND_DEFS[cid];
                const sheetUrl = getSpriteUrl('companion_tactics_sheet.png');
                const selected = this.companionCommand === cid;
                return `<button
                  type="button"
                  class="tactic-chip tactic-${cid} ${selected ? 'selected' : ''}"
                  data-settings-action="set-companion-cmd"
                  data-cmd="${cid}"
                  aria-pressed="${selected ? 'true' : 'false'}"
                  title="${def.name}：${def.desc}"
                ><span class="tactic-pixel-icon" style="background-image:url('${sheetUrl}');background-position:${-def.iconIndex * 16}px 0;" aria-hidden="true"></span><span>${def.shortName}</span></button>`;
              }).join('')}
            </div>
            <button
              type="button"
              class="toggle-chip coop ${this.coopEnabled ? 'on' : ''}"
              data-settings-action="toggle-coop"
              aria-pressed="${this.coopEnabled ? 'true' : 'false'}"
              title="本地双人同屏合作：P1 Haru（WASD）与 P2 Chuyi（↑↓←→），开启时自动关闭 AI 协战"
            >${this.coopEnabled ? '2P:开' : '2P:关'}</button>
            <button
              type="button"
              class="toggle-chip companion ${this.companionEnabled ? 'on' : ''}"
              data-settings-action="toggle-companion"
              aria-pressed="${this.companionEnabled ? 'true' : 'false'}"
              title="智能 AI 伙伴协战：由 AI 托管另一只猫咪同屏并肩作战"
            >${this.companionEnabled ? 'AI:开' : 'AI:关'}</button>
          </div>
        </div>

        <div class="settings-notice kind-${this.settingsNoticeKind}">${this.settingsNotice}</div>

        <div class="keybind-groups-grid">
          ${renderGroup('move', '移动（兼容方向键）')}
          ${renderGroup('combat', '战斗（兼容鼠标/Shift/Tab）')}
          ${renderGroup('system', '系统快捷键')}
        </div>

        ${(() => {
          const pwaBadge = formatPwaStatusBadge(this.pwaStatus);
          const pwaHint = getPwaStatusHint(this.pwaStatus);
          const pwaMeta = this.pwaStatus.cachedAssetCount > 0
            ? `v${this.pwaStatus.cacheVersion || '0.48.0'} · ${this.pwaStatus.cachedAssetCount}项`
            : '离线直玩 · PWA';
          return `
            <div class="pwa-settings-bar">
              <div class="pwa-settings-copy">
                <div class="pwa-settings-title-row">
                  <strong>离线缓存与桌面安装</strong>
                  <span class="pwa-badge tone-${pwaBadge.tone}">${pwaBadge.label}</span>
                  <span class="pwa-meta-tag">${pwaMeta}</span>
                </div>
                <span class="pwa-hint">${pwaHint}</span>
              </div>
              <div class="pwa-settings-actions">
                ${this.pwaStatus.updateAvailable
                  ? '<button type="button" class="mini-action-btn pwa-btn-accent" data-settings-action="pwa-update">立即更新</button>'
                  : '<button type="button" class="mini-action-btn" data-settings-action="pwa-check">检查更新</button>'}
                ${this.pwaStatus.canInstall
                  ? '<button type="button" class="mini-action-btn pwa-btn-install" data-settings-action="pwa-install">安装到桌面</button>'
                  : ''}
              </div>
            </div>
          `;
        })()}

        <div class="settings-footer">
          <button type="button" class="secondary-btn compact-btn" data-settings-action="reset">恢复默认设置</button>
          <button type="button" class="primary-btn compact-btn" data-settings-action="close">完成并关闭 [ESC]</button>
        </div>
      </div>
    `;
  }

  /** 是否正打开自定义挑战房弹窗 */
  public isCustomRoomOpen(): boolean {
    return this.customRoomOpen;
  }

  /** 打开自定义挑战房配置弹窗（可选载入指定配置与提示语） */
  public openCustomRoom(config?: CustomRoomConfig, notice?: string): void {
    if (this.settingsOpen) {
      this.closeSettings();
    }
    if (this.microOpen) {
      this.closeMicro();
    }
    this.archiveOpen = false;
    this.stopMovesTimer();
    this.stopSkitCodexTimer();
    this.skitPlaylistActive = false;
    this.renamingBookmarkId = null;
    this.renamingBookmarkDraft = '';
    if (config) {
      this.customRoomDraft = normalizeCustomRoomConfig(config);
      this.customRoomCodeInput = encodeCustomRoomCode(this.customRoomDraft);
    }
    if (notice) {
      this.customRoomNotice = notice;
      this.customRoomNoticeKind = 'ok';
    }
    this.customRoomOpen = true;
    this.customRoomSlot.hidden = false;
    this.lastKey = '';
    this.renderCustomRoomModal();
  }

  /** 处理自定义挑战房弹窗内的 Escape 按键（内联重命名时优先取消编辑） */
  public handleCustomRoomEscape(): void {
    if (this.renamingBookmarkId) {
      this.renamingBookmarkId = null;
      this.renamingBookmarkDraft = '';
      this.customRoomNotice = '已取消重命名';
      this.customRoomNoticeKind = 'info';
      this.renderCustomRoomModal();
      return;
    }
    this.closeCustomRoom();
  }

  /** 关闭自定义挑战房配置弹窗 */
  public closeCustomRoom(): void {
    if (!this.customRoomOpen) return;
    this.customRoomOpen = false;
    this.renamingBookmarkId = null;
    this.renamingBookmarkDraft = '';
    this.customRoomSlot.hidden = true;
    this.customRoomSlot.innerHTML = '';
    this.lastKey = '';
  }

  /** 使用当前草稿立即开战进入自定义挑战房 */
  public launchCustomRoom(catId?: CatId): void {
    const chosen = catId ?? this.latestStateRef?.selectedStartCat ?? 'haru';
    const cfg = normalizeCustomRoomConfig(this.customRoomDraft);
    this.customRoomDraft = cfg;
    this.customRoomCodeInput = encodeCustomRoomCode(cfg);
    this.closeCustomRoom();
    this.callbacks.onStartCustomRoom(cfg, chosen);
  }

  /** 尝试复制文本至剪贴板 */
  private async copyTextToClipboard(text: string): Promise<boolean> {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // 回退至临时 textarea 复制
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', 'true');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }

  /** 绑定自定义挑战房弹窗交互事件 */
  private bindCustomRoomEvents(): void {
    this.customRoomSlot.addEventListener('mousedown', (ev) => ev.stopPropagation());
    this.customRoomSlot.addEventListener('contextmenu', (ev) => {
      const upgBtn = (ev.target as HTMLElement | null)?.closest<HTMLElement>('[data-custom-upgrade]');
      if (!upgBtn) return;
      ev.preventDefault();
      const uid = upgBtn.dataset.customUpgrade as UpgradeId;
      this.updateCustomRoomDraft(cycleCustomRoomUpgrade(this.customRoomDraft, uid, -1));
    });
    this.customRoomSlot.addEventListener('input', (ev) => {
      const target = ev.target as HTMLInputElement | null;
      if (!target) return;
      if (target.dataset.customInput === 'code') {
        this.customRoomCodeInput = target.value;
      } else if (target.dataset.customInput === 'bm-name') {
        this.customRoomNameInput = target.value;
      } else if (target.dataset.customInput === 'bm-rename') {
        this.renamingBookmarkDraft = target.value;
      } else if (target.dataset.customInput === 'wave') {
        const val = Number(target.value);
        if (Number.isFinite(val)) {
          this.updateCustomRoomDraft({ ...this.customRoomDraft, startWave: val }, false);
        }
      }
    });
    this.customRoomSlot.addEventListener('keydown', (ev) => {
      const target = ev.target as HTMLInputElement | null;
      if (!target || ev.key !== 'Enter') return;
      if (target.dataset.customInput === 'bm-name') {
        ev.preventDefault();
        this.commitSaveCurrentBookmark();
      } else if (target.dataset.customInput === 'bm-rename' && this.renamingBookmarkId) {
        ev.preventDefault();
        this.commitRenameBookmark(this.renamingBookmarkId);
      }
    });
    this.customRoomSlot.addEventListener('change', (ev) => {
      const target = ev.target as HTMLInputElement | null;
      if (target?.dataset.customInput === 'wave') {
        this.renderCustomRoomModal();
      }
    });
    this.customRoomSlot.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const target = ev.target as HTMLElement | null;
      if (!target) return;
      if (target === this.customRoomSlot) {
        this.closeCustomRoom();
        return;
      }
      const presetBtn = target.closest<HTMLElement>('[data-custom-preset]');
      if (presetBtn) {
        const pid = presetBtn.dataset.customPreset;
        const found = CUSTOM_ROOM_PRESETS.find((p) => p.id === pid);
        if (found) {
          this.updateCustomRoomDraft(cloneCustomRoomConfig(found.config));
          this.customRoomNotice = `已载入预设「${found.name}」`;
          this.customRoomNoticeKind = 'info';
          this.renderCustomRoomModal();
        }
        return;
      }
      const waveChip = target.closest<HTMLElement>('[data-custom-wave]');
      if (waveChip) {
        const w = Number(waveChip.dataset.customWave);
        this.updateCustomRoomDraft({ ...this.customRoomDraft, startWave: w });
        return;
      }
      const themeBtn = target.closest<HTMLElement>('[data-custom-theme]');
      if (themeBtn) {
        const t = themeBtn.dataset.customTheme as ArenaThemeId;
        this.updateCustomRoomDraft({ ...this.customRoomDraft, theme: t });
        return;
      }
      const bossBtn = target.closest<HTMLElement>('[data-custom-boss]');
      if (bossBtn) {
        const b = bossBtn.dataset.customBoss as import('../game/types').BossKind;
        this.updateCustomRoomDraft(toggleCustomRoomBoss(this.customRoomDraft, b));
        return;
      }
      const affixBtn = target.closest<HTMLElement>('[data-custom-affix]');
      if (affixBtn) {
        const a = affixBtn.dataset.customAffix as BossAffixId;
        this.updateCustomRoomDraft(toggleCustomRoomAffix(this.customRoomDraft, a));
        return;
      }
      const upgBtn = target.closest<HTMLElement>('[data-custom-upgrade]');
      if (upgBtn) {
        const u = upgBtn.dataset.customUpgrade as UpgradeId;
        this.updateCustomRoomDraft(cycleCustomRoomUpgrade(this.customRoomDraft, u, 1));
        return;
      }
      const bmLoadBtn = target.closest<HTMLElement>('[data-bm-load]');
      if (bmLoadBtn) {
        const bm = this.customRoomBookmarks.find((item) => item.id === bmLoadBtn.dataset.bmLoad);
        if (bm) {
          this.renamingBookmarkId = null;
          this.renamingBookmarkDraft = '';
          this.customRoomNameInput = bm.name;
          this.updateCustomRoomDraft(cloneCustomRoomConfig(bm.config), false);
          this.customRoomNotice = `已载入收藏「${bm.name}」：${formatCustomRoomSummary(bm.config)}`;
          this.customRoomNoticeKind = 'ok';
          this.renderCustomRoomModal();
        }
        return;
      }
      const bmLaunchBtn = target.closest<HTMLElement>('[data-bm-launch]');
      if (bmLaunchBtn) {
        const bm = this.customRoomBookmarks.find((item) => item.id === bmLaunchBtn.dataset.bmLaunch);
        if (bm) {
          this.customRoomDraft = normalizeCustomRoomConfig(bm.config);
          this.customRoomCodeInput = encodeCustomRoomCode(this.customRoomDraft);
          this.callbacks.onSaveCustomRoomDraft(this.customRoomDraft);
          this.launchCustomRoom();
        }
        return;
      }
      const bmRenameStartBtn = target.closest<HTMLElement>('[data-bm-rename-start]');
      if (bmRenameStartBtn) {
        const bm = this.customRoomBookmarks.find(
          (item) => item.id === bmRenameStartBtn.dataset.bmRenameStart,
        );
        if (bm) {
          this.renamingBookmarkId = bm.id;
          this.renamingBookmarkDraft = bm.name;
          this.renderCustomRoomModal();
          const input = this.customRoomSlot.querySelector<HTMLInputElement>(
            '[data-custom-input="bm-rename"]',
          );
          input?.focus();
          input?.select();
        }
        return;
      }
      const bmRenameConfirmBtn = target.closest<HTMLElement>('[data-bm-rename-confirm]');
      if (bmRenameConfirmBtn) {
        const id = bmRenameConfirmBtn.dataset.bmRenameConfirm;
        if (id) this.commitRenameBookmark(id);
        return;
      }
      const bmRenameCancelBtn = target.closest<HTMLElement>('[data-bm-rename-cancel]');
      if (bmRenameCancelBtn) {
        this.renamingBookmarkId = null;
        this.renamingBookmarkDraft = '';
        this.renderCustomRoomModal();
        return;
      }
      const bmDeleteBtn = target.closest<HTMLElement>('[data-bm-delete]');
      if (bmDeleteBtn) {
        const id = bmDeleteBtn.dataset.bmDelete;
        const targetItem = this.customRoomBookmarks.find((item) => item.id === id);
        if (id && targetItem) {
          this.customRoomBookmarks = removeCustomRoomBookmark(this.customRoomBookmarks, id);
          if (this.renamingBookmarkId === id) {
            this.renamingBookmarkId = null;
            this.renamingBookmarkDraft = '';
          }
          this.callbacks.onSaveCustomRoomBookmarks(this.customRoomBookmarks);
          this.customRoomNotice = `已移除收藏「${targetItem.name}」`;
          this.customRoomNoticeKind = 'info';
          this.lastKey = '';
          this.renderCustomRoomModal();
        }
        return;
      }
      const actBtn = target.closest<HTMLElement>('[data-custom-action]');
      if (!actBtn) return;
      const action = actBtn.dataset.customAction;
      if (action === 'close') {
        this.closeCustomRoom();
      } else if (action === 'bookmark-save') {
        this.commitSaveCurrentBookmark();
      } else if (action === 'launch') {
        this.launchCustomRoom();
      } else if (action === 'wave-dec') {
        this.updateCustomRoomDraft({
          ...this.customRoomDraft,
          startWave: Math.max(CUSTOM_ROOM_MIN_WAVE, this.customRoomDraft.startWave - 1),
        });
      } else if (action === 'wave-inc') {
        this.updateCustomRoomDraft({
          ...this.customRoomDraft,
          startWave: Math.min(CUSTOM_ROOM_MAX_WAVE, this.customRoomDraft.startWave + 1),
        });
      } else if (action === 'toggle-energy') {
        this.updateCustomRoomDraft({
          ...this.customRoomDraft,
          fullEnergy: !this.customRoomDraft.fullEnergy,
        });
      } else if (action === 'clear-bosses') {
        this.updateCustomRoomDraft({ ...this.customRoomDraft, bosses: [] });
      } else if (action === 'clear-upgrades') {
        this.updateCustomRoomDraft({ ...this.customRoomDraft, upgrades: {} });
      } else if (action === 'copy-code') {
        const code = encodeCustomRoomCode(this.customRoomDraft);
        this.customRoomCodeInput = code;
        void this.copyTextToClipboard(code).then((ok) => {
          this.customRoomNotice = ok
            ? `已复制房间短码：${code}（可附 ?room=${code} 分享）`
            : `请手动复制短码：${code}`;
          this.customRoomNoticeKind = ok ? 'ok' : 'warn';
          if (this.customRoomOpen) this.renderCustomRoomModal();
        });
      } else if (action === 'import-code') {
        const decoded = decodeCustomRoomCode(this.customRoomCodeInput);
        if (decoded.ok) {
          this.updateCustomRoomDraft(decoded.config, false);
          this.customRoomNotice = `短码导入成功：${formatCustomRoomSummary(decoded.config)}`;
          this.customRoomNoticeKind = 'ok';
          this.renderCustomRoomModal();
        } else {
          this.customRoomNotice = decoded.error;
          this.customRoomNoticeKind = 'warn';
          this.renderCustomRoomModal();
        }
      }
    });
  }

  /** 保存当前配置到好友短码收藏夹（重码原位改名置顶，满 6 条提示清理） */
  private commitSaveCurrentBookmark(): void {
    const res = saveCustomRoomBookmark(
      this.customRoomBookmarks,
      this.customRoomNameInput,
      this.customRoomDraft,
      Date.now(),
    );
    if (res.ok) {
      this.customRoomBookmarks = res.list;
      this.customRoomNameInput = res.bookmark.name;
      this.callbacks.onSaveCustomRoomBookmarks(this.customRoomBookmarks);
      this.customRoomNotice =
        res.status === 'updated'
          ? `已更新收藏「${res.bookmark.name}」并置顶`
          : `已收藏「${res.bookmark.name}」（${this.customRoomBookmarks.length}/${MAX_CUSTOM_ROOM_BOOKMARKS}）`;
      this.customRoomNoticeKind = 'ok';
      this.lastKey = '';
    } else {
      this.customRoomNotice = res.error;
      this.customRoomNoticeKind = 'warn';
    }
    if (this.customRoomOpen) this.renderCustomRoomModal();
  }

  /** 提交收藏夹内联重命名 */
  private commitRenameBookmark(bookmarkId: string): void {
    this.customRoomBookmarks = renameCustomRoomBookmark(
      this.customRoomBookmarks,
      bookmarkId,
      this.renamingBookmarkDraft,
    );
    const updated = this.customRoomBookmarks.find((item) => item.id === bookmarkId);
    this.renamingBookmarkId = null;
    this.renamingBookmarkDraft = '';
    this.callbacks.onSaveCustomRoomBookmarks(this.customRoomBookmarks);
    this.customRoomNotice = updated ? `已重命名为「${updated.name}」` : '已更新备注名';
    this.customRoomNoticeKind = 'ok';
    this.lastKey = '';
    if (this.customRoomOpen) this.renderCustomRoomModal();
  }

  /** 更新自定义挑战房草稿并同步短码与持久化 */
  private updateCustomRoomDraft(next: CustomRoomConfig, rerender = true): void {
    this.customRoomDraft = normalizeCustomRoomConfig(next);
    this.customRoomCodeInput = encodeCustomRoomCode(this.customRoomDraft);
    this.callbacks.onSaveCustomRoomDraft(this.customRoomDraft);
    if (rerender && this.customRoomOpen) {
      this.renderCustomRoomModal();
    } else if (this.customRoomOpen) {
      const codeInput = this.customRoomSlot.querySelector<HTMLInputElement>('[data-custom-input="code"]');
      const waveTag = this.customRoomSlot.querySelector<HTMLElement>('[data-custom-wave-label]');
      const summaryEl = this.customRoomSlot.querySelector<HTMLElement>('[data-custom-summary]');
      if (codeInput) codeInput.value = this.customRoomCodeInput;
      if (waveTag) waveTag.textContent = `W${this.customRoomDraft.startWave}`;
      if (summaryEl) summaryEl.textContent = formatCustomRoomSummary(this.customRoomDraft);
    }
  }

  /** 渲染自定义挑战房沙盒配置弹窗（1280×720 零溢出紧凑网格） */
  private renderCustomRoomModal(): void {
    const cfg = this.customRoomDraft;
    const shareCode = encodeCustomRoomCode(cfg);
    const upgradesUrl = getUpgradesSheetUrl();
    const affixesUrl = getAffixesSheetUrl();
    const selectedCat = this.latestStateRef?.selectedStartCat ?? 'haru';
    const catLabel = selectedCat === 'haru' ? 'Haru' : 'Chuyi';

    const presetHtml = CUSTOM_ROOM_PRESETS.map(
      (p) =>
        `<button type="button" class="cr-preset-btn" data-custom-preset="${p.id}" title="${p.desc}">${p.name}</button>`,
    ).join('');

    const waveChips = CUSTOM_ROOM_WAVE_PRESETS.map(
      (w) =>
        `<button type="button" class="cr-chip ${cfg.startWave === w ? 'active' : ''}" data-custom-wave="${w}">W${w}</button>`,
    ).join('');

    const themeChips = ARENA_THEME_ORDER.map((id) => {
      const t = ARENA_THEMES[id];
      return `<button type="button" class="cr-chip cr-theme-chip ${cfg.theme === id ? 'active' : ''}" data-custom-theme="${id}" style="${cfg.theme === id ? `border-color:${t.accentColor};color:${t.accentColor};` : ''}"><span class="theme-dot" style="background:${t.accentColor};"></span>${t.shortName}</button>`;
    }).join('');

    const bossCards = CUSTOM_ROOM_BOSS_ORDER.map((bid) => {
      const def = BOSS_CODEX_DEFS[bid];
      const orderIdx = cfg.bosses.indexOf(bid);
      const selected = orderIdx >= 0;
      return `<button type="button" class="cr-boss-card ${selected ? 'selected' : ''}" data-custom-boss="${bid}" style="${selected ? `border-color:${def.accentColor};` : ''}" title="${def.name}：点击加入/移出连战顺序">
        <img src="${getBossIconUrl(def.iconFile)}" width="20" height="20" alt="${def.codeName}" class="cr-boss-icon" />
        <span class="cr-boss-name">${def.codeName}</span>
        <span class="cr-boss-order">${selected ? `#${orderIdx + 1}` : '+'}</span>
      </button>`;
    }).join('');

    const affixCards = BOSS_AFFIX_ORDER.map((aid) => {
      const def = BOSS_AFFIX_DEFS[aid];
      const on = cfg.affixes.includes(aid);
      return `<button type="button" class="cr-affix-chip ${on ? 'selected' : ''}" data-custom-affix="${aid}" style="${on ? `border-color:${def.accentColor};color:${def.accentColor};` : ''}" title="${def.desc}">
        <span class="affix-sprite" style="background-image:url('${affixesUrl}');background-position:-${def.iconIndex * 14}px 0;" aria-hidden="true"></span>
        ${def.shortName}
      </button>`;
    }).join('');

    const upgradeGrid = UPGRADE_LIST.map((def) => {
      const stacks = cfg.upgrades[def.id] ?? 0;
      const offsetX = -def.iconIndex * 24;
      return `<button type="button" class="cr-upg-cell ${stacks > 0 ? 'selected' : ''}" data-custom-upgrade="${def.id}" style="${stacks > 0 ? `border-color:${def.accentColor};` : ''}" title="${def.name}（${def.desc}）· 左键+1 / 右键-1">
        <span class="cr-upg-sprite" style="background-image:url('${upgradesUrl}');background-position:${offsetX}px 0;" aria-hidden="true"></span>
        <span class="cr-upg-name">${def.name}</span>
        <strong class="cr-upg-stack" style="color:${stacks > 0 ? def.accentColor : '#8F7F72'}">${stacks}/${def.maxStacks}</strong>
      </button>`;
    }).join('');

    const activeSyns = SYNERGY_LIST.filter((s) =>
      s.requires.every((r) => (cfg.upgrades[r] ?? 0) >= 1),
    );
    const synHtml =
      activeSyns.length > 0
        ? activeSyns
            .map(
              (s) =>
                `<span class="cr-syn-pill" style="border-color:${s.accentColor};color:${s.accentColor}">★ ${s.name}</span>`,
            )
            .join('')
        : '<span class="cr-syn-none">点选词条可凑羁绊</span>';

    const upgCount = countCustomRoomUpgradeStacks(cfg);
    const customBadges = this.latestStateRef?.customRoom.badges;
    const badgeUnlockedCount = customBadges ? countUnlockedCustomRoomBadges(customBadges) : 0;
    const miniBadgesHtml = CUSTOM_ROOM_BADGE_ORDER.map((bid) => {
      const def = CUSTOM_ROOM_BADGE_DEFS[bid];
      const unlocked = Boolean(customBadges?.[bid]);
      return `<span class="cr-head-badge ${unlocked ? 'unlocked' : 'locked'}" title="${def.name}（${unlocked ? '已获纪念' : '未获得'}）· ${def.desc}（纯外观不计罐头）">${renderCustomBadgeIconHtml(bid, 16, unlocked)}</span>`;
    }).join('');

    const bookmarkSlotsHtml = Array.from({ length: MAX_CUSTOM_ROOM_BOOKMARKS }, (_, idx) => {
      const bm = this.customRoomBookmarks[idx];
      if (!bm) {
        return `<div class="cr-bm-slot empty"><span>槽位 ${idx + 1} · 可在上方收藏短码</span></div>`;
      }
      const isActiveCode = bm.code === shareCode;
      if (this.renamingBookmarkId === bm.id) {
        return `<div class="cr-bm-slot renaming">
          <input type="text" class="cr-bm-rename-input" data-custom-input="bm-rename" maxlength="${MAX_BOOKMARK_NAME_LENGTH}" value="${escapeHtml(this.renamingBookmarkDraft)}" aria-label="重命名收藏房间" />
          <div class="cr-bm-rename-btns">
            <button type="button" class="cr-bm-btn ok" data-bm-rename-confirm="${escapeHtml(bm.id)}" title="保存名称">✓</button>
            <button type="button" class="cr-bm-btn" data-bm-rename-cancel="1" title="取消">×</button>
          </div>
        </div>`;
      }
      return `<div class="cr-bm-slot filled ${isActiveCode ? 'active-code' : ''}" title="${escapeHtml(bm.name)} · ${bm.code}">
        <div class="cr-bm-meta">
          <strong class="cr-bm-name">${escapeHtml(bm.name)}</strong>
          <span class="cr-bm-desc">${escapeHtml(formatBookmarkMeta(bm))}</span>
        </div>
        <div class="cr-bm-actions">
          <button type="button" class="cr-bm-btn" data-bm-load="${escapeHtml(bm.id)}" title="载入此房间配置">载</button>
          <button type="button" class="cr-bm-btn go" data-bm-launch="${escapeHtml(bm.id)}" title="一键直接复战">战</button>
          <button type="button" class="cr-bm-btn" data-bm-rename-start="${escapeHtml(bm.id)}" title="重命名">名</button>
          <button type="button" class="cr-bm-btn del" data-bm-delete="${escapeHtml(bm.id)}" title="删除">×</button>
        </div>
      </div>`;
    }).join('');

    this.customRoomSlot.innerHTML = `
      <div class="panel custom-room-panel" role="dialog" aria-modal="true" aria-label="自定义挑战房沙盒">
        <div class="cr-head">
          <div class="cr-head-left">
            <span class="cr-badge">SANDBOX · 自定义房</span>
            <strong class="cr-title">挑战房配置</strong>
            <span class="cr-safe-note">零存档污染</span>
            <div class="cr-head-badges" title="沙盒纯外观纪念角标（${badgeUnlockedCount}/${CUSTOM_ROOM_BADGE_ORDER.length} · 0 罐头不计入常规成就）">
              ${miniBadgesHtml}
              <span class="cr-head-badge-cnt">${badgeUnlockedCount}/${CUSTOM_ROOM_BADGE_ORDER.length}</span>
            </div>
          </div>
          <div class="cr-presets">
            ${presetHtml}
            <button type="button" class="modal-close-btn" data-custom-action="close" aria-label="关闭">×</button>
          </div>
        </div>

        <div class="cr-top-grid">
          <div class="cr-box">
            <div class="cr-box-head">
              <span>起始波次</span>
              <strong data-custom-wave-label>W${cfg.startWave}</strong>
              <button type="button" class="cr-energy-toggle ${cfg.fullEnergy ? 'on' : ''}" data-custom-action="toggle-energy">${cfg.fullEnergy ? '满能开局 开' : '常规能量'}</button>
            </div>
            <div class="cr-wave-slider-row">
              <button type="button" class="cr-step-btn" data-custom-action="wave-dec">-</button>
              <input type="range" min="${CUSTOM_ROOM_MIN_WAVE}" max="${CUSTOM_ROOM_MAX_WAVE}" step="1" value="${cfg.startWave}" class="pixel-slider" data-custom-input="wave" aria-label="起始波次" />
              <button type="button" class="cr-step-btn" data-custom-action="wave-inc">+</button>
            </div>
            <div class="cr-chip-row">${waveChips}</div>
          </div>

          <div class="cr-box">
            <div class="cr-box-head">
              <span>场景主题</span>
              <span class="cr-dim-note">局内固定场景</span>
            </div>
            <div class="cr-chip-row cr-theme-row">${themeChips}</div>
          </div>
        </div>

        <div class="cr-mid-grid">
          <div class="cr-box">
            <div class="cr-box-head">
              <span>Boss 组合（${cfg.bosses.length > 0 ? `${cfg.bosses.length}场按序连战` : '0个=纯波次'}）</span>
              <button type="button" class="cr-link-btn" data-custom-action="clear-bosses">清空</button>
            </div>
            <div class="cr-boss-grid">${bossCards}</div>
          </div>

          <div class="cr-box">
            <div class="cr-box-head">
              <span>挑战词缀</span>
              <span class="cr-dim-note">独立于普通模式</span>
            </div>
            <div class="cr-affix-row">${affixCards}</div>
          </div>
        </div>

        <div class="cr-box cr-upg-box">
          <div class="cr-box-head">
            <span>开局强化词条（已选 ${upgCount} 层 · 左键+1 / 右键-1）</span>
            <div class="cr-syn-row">${synHtml}<button type="button" class="cr-link-btn" data-custom-action="clear-upgrades">清空词条</button></div>
          </div>
          <div class="cr-upg-grid">${upgradeGrid}</div>
        </div>

        <div class="cr-code-bar">
          <span class="cr-code-label">短码</span>
          <input type="text" class="cr-code-input" data-custom-input="code" value="${escapeHtml(this.customRoomCodeInput || shareCode)}" maxlength="28" spellcheck="false" aria-label="挑战房分享短码" />
          <button type="button" class="secondary-btn cr-sm-btn" data-custom-action="copy-code">复制</button>
          <button type="button" class="secondary-btn cr-sm-btn" data-custom-action="import-code">导入</button>
          <span class="cr-code-sep" aria-hidden="true"></span>
          <span class="cr-code-label">备注</span>
          <input type="text" class="cr-bm-name-input" data-custom-input="bm-name" value="${escapeHtml(this.customRoomNameInput)}" maxlength="${MAX_BOOKMARK_NAME_LENGTH}" placeholder="${escapeHtml(buildDefaultBookmarkName(cfg))}" aria-label="收藏夹备注名" />
          <button type="button" class="cr-save-bm-btn" data-custom-action="bookmark-save">收藏短码</button>
        </div>

        <div class="cr-box cr-bm-box">
          <div class="cr-box-head">
            <span>好友短码收藏夹（${this.customRoomBookmarks.length}/${MAX_CUSTOM_ROOM_BOOKMARKS} · 本地保存 · 载/战/名/删）</span>
            <span class="cr-notice kind-${this.customRoomNoticeKind}">${escapeHtml(this.customRoomNotice)}</span>
          </div>
          <div class="cr-bm-grid">${bookmarkSlotsHtml}</div>
        </div>

        <div class="cr-foot">
          <span class="cr-summary" data-custom-summary>${formatCustomRoomSummary(cfg)} · 当前出战 ${this.latestStateRef?.coop.enabled ? '2P双猫' : catLabel}</span>
          <div class="cr-foot-actions">
            <button type="button" class="secondary-btn compact-btn" data-custom-action="close">取消</button>
            <button type="button" class="primary-btn compact-btn" data-custom-action="launch">进入挑战房 [ENTER]</button>
          </div>
        </div>
      </div>
    `;
  }

  /** 是否正打开喵星档案/小窝弹窗 */
  public isCodexOpen(): boolean {
    return this.archiveOpen;
  }

  /** 关闭喵星档案/小窝弹窗 */
  public closeCodex(): void {
    if (this.archiveOpen) {
      this.archiveOpen = false;
      this.stopMovesTimer();
      this.stopSkitCodexTimer();
      this.skitPlaylistActive = false;
      this.lastKey = '';
    }
  }

  /** 是否正展开音频混音浮窗 */
  public isAudioPanelOpen(): boolean {
    return this.audioPanelOpen;
  }

  /** 关闭音频混音浮窗 */
  public closeAudioPanel(): void {
    if (this.audioPanelOpen) {
      this.audioPanelOpen = false;
      this.refreshAudioDock();
    }
  }

  /** 同步最新音频设置与当前曲目名 */
  public syncAudioState(settings: AudioSettings, trackId: BgmTrackId): void {
    const changed =
      this.currentTrack !== trackId ||
      this.audioSettings.muted !== settings.muted ||
      this.audioSettings.bgmEnabled !== settings.bgmEnabled ||
      this.audioSettings.sfxEnabled !== settings.sfxEnabled ||
      this.audioSettings.bgmVolume !== settings.bgmVolume ||
      this.audioSettings.sfxVolume !== settings.sfxVolume;
    if (!changed) return;
    this.audioSettings = { ...settings };
    this.currentTrack = trackId;
    this.refreshAudioDock();
  }

  /** 同步 PWA 离线缓存与桌面安装状态 */
  public syncPwaState(status: PwaStatusSnapshot): void {
    const prev = this.pwaStatus;
    const changed =
      prev.kind !== status.kind ||
      prev.updateAvailable !== status.updateAvailable ||
      prev.canInstall !== status.canInstall ||
      prev.isStandalone !== status.isStandalone ||
      prev.isOnline !== status.isOnline ||
      prev.cachedAssetCount !== status.cachedAssetCount ||
      prev.cacheVersion !== status.cacheVersion;
    if (!changed) return;
    this.pwaStatus = { ...status };
    this.pwaUpdateBtn.hidden = !status.updateAvailable;
    if (this.settingsOpen) {
      this.renderSettingsModal();
    }
  }

  /** 同步触控手柄显示模式与当前激活态 */
  public syncTouchState(mode: TouchControlMode, active: boolean): void {
    if (this.touchMode === mode && this.touchActive === active) return;
    this.touchMode = mode;
    this.touchActive = active;
    this.refreshAudioDock();
  }

  /** 局部刷新右下角持久音频混音坞 DOM */
  private refreshAudioDock(): void {
    const s = this.audioSettings;
    this.audioPanelEl.hidden = !this.audioPanelOpen;
    this.settingsDockBtn.classList.toggle('active', this.settingsOpen);
    this.mixerBtn.classList.toggle('active', this.audioPanelOpen);

    const trackTitle = BGM_TRACKS[this.currentTrack]?.title ?? '喵星序曲';
    this.trackLabelEl.textContent =
      s.muted || !s.bgmEnabled || s.bgmVolume <= 0 ? `${trackTitle}（已静音）` : trackTitle;
    this.trackLabelEl.classList.toggle('paused', s.muted || !s.bgmEnabled || s.bgmVolume <= 0);

    const bgmActive = !s.muted && s.bgmEnabled && s.bgmVolume > 0;
    const sfxActive = !s.muted && s.sfxEnabled && s.sfxVolume > 0;
    this.bgmToggleBtn.textContent = s.bgmEnabled ? 'BGM 开' : 'BGM 关';
    this.bgmToggleBtn.classList.toggle('off', !bgmActive);
    this.sfxToggleBtn.textContent = s.sfxEnabled ? 'SFX 开' : 'SFX 关';
    this.sfxToggleBtn.classList.toggle('off', !sfxActive);

    const bgmPct = Math.round(s.bgmVolume * 100);
    const sfxPct = Math.round(s.sfxVolume * 100);
    if (document.activeElement !== this.bgmSlider) {
      this.bgmSlider.value = String(bgmPct);
    }
    if (document.activeElement !== this.sfxSlider) {
      this.sfxSlider.value = String(sfxPct);
    }
    this.bgmPctEl.textContent = `${bgmPct}%`;
    this.sfxPctEl.textContent = `${sfxPct}%`;

    this.muteBtn.textContent = s.muted ? '🔇' : '🔊';
    this.muteBtn.setAttribute('aria-label', s.muted ? '取消静音' : '总静音');
    this.muteBtn.classList.toggle('muted', s.muted);
    this.mixerBtn.textContent = s.bgmEnabled && !s.muted ? '♫ 音轨' : '♫ 关乐';
    const touchText =
      this.touchMode === 'on'
        ? '强制开'
        : this.touchMode === 'off'
          ? '已关闭'
          : this.touchActive
            ? '自动(开)'
            : '自动';
    this.touchModeBtn.textContent = touchText;
    this.touchModeBtn.classList.toggle('off', this.touchMode === 'off');
  }

  /** 渲染「Boss 图鉴」标签内容 */
  private renderBossTab(state: GameState): string {
    const unlockedCount = countDefeatedBosses(state.bossCodex);
    const codexBonus = computeCodexBonuses(state.bossCodex);
    const cardsHtml = BOSS_CODEX_ORDER.map((id) => {
      const def = BOSS_CODEX_DEFS[id];
      const entry = state.bossCodex[id];
      const iconUrl = getBossIconUrl(def.iconFile);
      return `
        <div class="codex-card ${entry.defeated ? 'unlocked' : 'locked'}" style="border-color: ${entry.defeated ? def.accentColor : '#4D3B31'}">
          <div class="codex-icon-box">
            <img src="${iconUrl}" width="20" height="20" alt="${def.name}" class="codex-icon ${entry.defeated ? '' : 'silhouette'}" />
            ${entry.defeated ? '<span class="codex-crown">已击破</span>' : '<span class="codex-q">?</span>'}
          </div>
          <div class="codex-body">
            <div class="codex-name-row">
              <strong style="color: ${entry.defeated ? def.accentColor : '#A59582'}">${entry.defeated ? def.name : `未知强敌 · ${def.codeName}`}</strong>
              <span class="codex-meta">${entry.defeated ? `击破 ${entry.kills} 次 · 首次 W${entry.firstWave}` : def.firstWaveLabel}</span>
            </div>
            <div class="codex-desc">${entry.defeated ? `招式：${def.patternSummary}` : '击败该 Boss 后解锁完整招式档案与永久开局徽章奖励'}</div>
            <div class="codex-desc">${entry.defeated ? `二阶段：<strong>${def.phase2Label}</strong>` : `出没波次：${def.firstWaveLabel}`}</div>
            <div class="codex-reward ${entry.defeated ? 'active' : ''}">
              <span>奖励 · ${def.rewardName}</span>：${def.rewardDesc}
              <em>${entry.defeated ? '已生效' : '未解锁'}</em>
            </div>
          </div>
        </div>
      `;
    }).join('');
    return `
      <div class="codex-list">${cardsHtml}</div>
      <div class="codex-mastery ${codexBonus.dualMastered ? 'active' : ''}">
        <span class="codex-mastery-text"><strong>${DUAL_BOSS_REWARD_NAME}（${unlockedCount}/${BOSS_CODEX_ORDER.length}）</strong>：${DUAL_BOSS_REWARD_DESC}</span>
        <span class="codex-mastery-right">
          <button type="button" class="codex-jump-moves-btn" data-archive-jump="moves">招式与弱点 →</button>
          <em>${codexBonus.dualMastered ? '已生效' : '待达成'}</em>
        </span>
      </div>
    `;
  }

  /** 确保剧情图鉴选中有效的已收录剧目 */
  private ensureValidSkitSelection(state: GameState, resetPlayback: boolean): void {
    const playlist = buildSkitPlaylist(state.skitCodex, this.skitFilter);
    if (playlist.length === 0) {
      this.skitSelectedId = null;
      this.skitPlaying = false;
      this.skitPlaylistActive = false;
      return;
    }
    if (!this.skitSelectedId || !playlist.includes(this.skitSelectedId)) {
      this.startSkitCodexPlayback(playlist[0]);
    } else if (resetPlayback) {
      this.startSkitCodexPlayback(this.skitSelectedId);
    }
  }

  /** 启动指定剧目的第 1 句打字机重温 */
  private startSkitCodexPlayback(scriptId: string): void {
    this.skitSelectedId = scriptId;
    this.skitLineIndex = 0;
    this.resetSkitLinePlayback();
  }

  /** 重置当前剧目当前句子的打字机进度 */
  private resetSkitLinePlayback(): void {
    const script = this.skitSelectedId ? SKIT_SCRIPTS[this.skitSelectedId] : null;
    const line = script?.lines[this.skitLineIndex];
    this.skitVisibleChars = 0;
    this.skitTypeTimer = 0;
    this.skitLastBlipChar = 0;
    this.skitHoldTimer = Math.min(1.9, line?.duration ?? 1.9);
    this.skitPlaying = Boolean(line);
  }

  /** 跳转至当前分类播放列表的下一段已收录剧目 */
  private jumpToNextSkitInPlaylist(playlist: readonly string[]): void {
    if (playlist.length === 0) return;
    const curIdx = this.skitSelectedId ? playlist.indexOf(this.skitSelectedId) : -1;
    const nextIdx = (curIdx + 1) % playlist.length;
    this.startSkitCodexPlayback(playlist[nextIdx]);
  }

  /** 启动剧情图鉴轻量打字机定时器（40ms 步进，仅刷新上方舞台） */
  private ensureSkitCodexTimer(): void {
    if (this.skitTimerId !== null) return;
    this.skitLastTickTs = performance.now();
    this.skitTimerId = window.setInterval(() => {
      const state = this.latestStateRef;
      if (!this.archiveOpen || this.archiveTab !== 'skit' || !state || state.phase !== 'title') {
        this.stopSkitCodexTimer();
        return;
      }
      const now = performance.now();
      const dt = Math.min(0.12, Math.max(0, (now - this.skitLastTickTs) / 1000));
      this.skitLastTickTs = now;
      if (!this.skitPlaying || !this.skitSelectedId) return;
      const script = SKIT_SCRIPTS[this.skitSelectedId];
      const line = script?.lines[this.skitLineIndex];
      if (!script || !line) {
        this.skitPlaying = false;
        return;
      }
      let dirty = false;
      if (this.skitVisibleChars < line.text.length) {
        this.skitTypeTimer += dt;
        const step = 1 / SKIT_TYPE_SPEED;
        while (this.skitTypeTimer >= step && this.skitVisibleChars < line.text.length) {
          this.skitTypeTimer -= step;
          this.skitVisibleChars += 1;
          dirty = true;
          const ch = line.text[this.skitVisibleChars - 1];
          if (
            this.skitPreviewSound &&
            ch &&
            !/[\s，。！？—…·、]/.test(ch) &&
            this.skitVisibleChars - this.skitLastBlipChar >= SKIT_BLIP_STEP
          ) {
            this.skitLastBlipChar = this.skitVisibleChars;
            this.callbacks.onPlaySkitBlip(line.speaker);
          }
        }
      } else {
        this.skitHoldTimer -= dt;
        if (this.skitHoldTimer <= 0) {
          if (this.skitLineIndex + 1 < script.lines.length) {
            this.skitLineIndex += 1;
            this.resetSkitLinePlayback();
            dirty = true;
          } else if (this.skitPlaylistActive) {
            const playlist = buildSkitPlaylist(state.skitCodex, this.skitFilter);
            if (playlist.length > 0) {
              this.jumpToNextSkitInPlaylist(playlist);
              this.lastKey = '';
            } else {
              this.skitPlaylistActive = false;
              this.skitPlaying = false;
              dirty = true;
            }
          } else {
            this.skitPlaying = false;
            dirty = true;
          }
        }
      }
      if (dirty) {
        this.refreshSkitCodexStageDom(state);
      }
    }, 40);
  }

  /** 停止剧情图鉴打字机定时器，保证非当前页签零后台开销 */
  private stopSkitCodexTimer(): void {
    if (this.skitTimerId !== null) {
      window.clearInterval(this.skitTimerId);
      this.skitTimerId = null;
    }
  }

  /** 增量刷新剧情图鉴上方「双猫羁绊剧场舞台」节点（避免整页重建闪烁） */
  private refreshSkitCodexStageDom(state: GameState): void {
    const host = this.phaseSlot.querySelector<HTMLElement>('[data-skit-codex-stage]');
    if (!host) return;
    const haruUrl = this.callbacks.getPortraitPreviewUrl(
      'haru',
      state.meta.equippedHaruSkin,
      state.meta.equippedHaruAccessories,
    );
    const chuyiUrl = this.callbacks.getPortraitPreviewUrl(
      'chuyi',
      state.meta.equippedChuyiSkin,
      state.meta.equippedChuyiAccessories,
    );
    const playlist = buildSkitPlaylist(state.skitCodex, this.skitFilter);
    const scriptId = this.skitSelectedId;
    const script = scriptId ? SKIT_SCRIPTS[scriptId] : null;
    const def = scriptId ? SKIT_CODEX_DEFS[scriptId] : null;

    if (!script || !def || !isSkitSeen(state.skitCodex, def.id)) {
      host.innerHTML = `
        <div class="skit-codex-empty-stage">
          <div class="skit-portrait skit-codex-portrait listening cat-haru"><img src="${haruUrl}" width="64" height="64" alt="Haru" /></div>
          <div class="skit-empty-msg">
            <strong>暂未收录该分类的双猫小剧场</strong>
            <span>开局出战、击破 Boss 或挑战凯旋即可自动收录并随时重温（不剧透未解锁台词）。</span>
          </div>
          <div class="skit-portrait skit-codex-portrait listening cat-chuyi"><img src="${chuyiUrl}" width="64" height="64" alt="Chuyi" /></div>
        </div>
      `;
      return;
    }

    const safeLineIdx = Math.min(script.lines.length - 1, Math.max(0, this.skitLineIndex));
    const line = script.lines[safeLineIdx];
    const isHaru = line.speaker === 'haru';
    const moodInfo = getSkitMoodBadge(line.mood);
    const typing = this.skitVisibleChars < line.text.length;
    const visibleText = line.text.slice(0, Math.min(line.text.length, Math.max(0, this.skitVisibleChars)));
    const dots = script.lines
      .map((_, i) => `<span class="skit-dot ${i === safeLineIdx ? 'active' : ''}"></span>`)
      .join('');
    const playlistPos = playlist.indexOf(def.id);
    const playlistHint = this.skitPlaylistActive && playlist.length > 0
      ? `连播 ${playlistPos + 1}/${playlist.length}`
      : def.tagLabel;

    host.innerHTML = `
      <div class="skit-strip skit-codex-strip speaker-${line.speaker}">
        <div class="skit-portrait skit-codex-portrait ${isHaru ? 'speaking' : 'listening'} cat-haru">
          <img src="${haruUrl}" width="64" height="64" alt="Haru" />
          ${isHaru ? `<span class="skit-mood-chip" title="${moodInfo.label}">${moodInfo.symbol}</span>` : ''}
        </div>
        <div class="skit-bubble skit-codex-bubble">
          <span class="skit-tail ${isHaru ? 'left' : 'right'}" aria-hidden="true"></span>
          <div class="skit-bubble-top">
            <div class="skit-codex-head-left">
              <span class="skit-name-pill">${isHaru ? 'HARU · 银霜' : 'CHUYI · 金鬃'}</span>
              <strong class="skit-codex-now-title" style="color:${isHaru ? '#234263' : '#633B16'}">${def.title}</strong>
            </div>
            <span class="skit-meta-tip">${playlistHint} · ${moodInfo.label}</span>
          </div>
          <div class="skit-line-text skit-codex-text">${visibleText}<span class="skit-caret">${typing ? '▌' : ''}</span></div>
          <div class="skit-bubble-foot skit-codex-foot">
            <span class="skit-dots">${dots}</span>
            <div class="skit-codex-ctrls">
              <button type="button" class="skit-mini-btn" data-skit-codex-action="prev-line" ${safeLineIdx === 0 ? 'disabled' : ''}>◀ 上句</button>
              <button type="button" class="skit-mini-btn" data-skit-codex-action="next-line">${typing ? '补全' : safeLineIdx + 1 < script.lines.length ? '下句 ▶' : '下段 ⏭'}</button>
              <button type="button" class="skit-mini-btn" data-skit-codex-action="replay">↻ 重播</button>
              <button type="button" class="skit-mini-btn" data-skit-codex-action="next-script" ${playlist.length <= 1 ? 'disabled' : ''}>⏭ 换段</button>
              <button type="button" class="skit-mini-btn ${this.skitPreviewSound ? 'sound-on' : ''}" data-skit-codex-action="toggle-sound" title="切换剧场打字机滴答音">${this.skitPreviewSound ? '♪ 滴答' : '× 静音'}</button>
            </div>
          </div>
        </div>
        <div class="skit-portrait skit-codex-portrait ${!isHaru ? 'speaking' : 'listening'} cat-chuyi">
          <img src="${chuyiUrl}" width="64" height="64" alt="Chuyi" />
          ${!isHaru ? `<span class="skit-mood-chip" title="${moodInfo.label}">${moodInfo.symbol}</span>` : ''}
        </div>
      </div>
    `;
  }

  /** 渲染「双猫羁绊剧情图鉴」分页内容（顶部实时剧场 + 4×5 满版 19 剧目矩阵） */
  private renderSkitCodexTab(state: GameState): string {
    const summary = formatSkitCodexSummary(state.skitCodex);
    const ids = filterSkitCodexIds(this.skitFilter);
    const playlist = buildSkitPlaylist(state.skitCodex, this.skitFilter);
    const dialogueStats = getSkitDialogueStats();

    const filterBtns = SKIT_CODEX_FILTER_ORDER.map((fid) => {
      const total = filterSkitCodexIds(fid).length;
      const seen = countSeenSkits(state.skitCodex, fid);
      const active = this.skitFilter === fid;
      return `<button
        type="button"
        class="skit-filter-chip ${active ? 'active' : ''}"
        data-skit-codex-filter="${fid}"
        aria-pressed="${active ? 'true' : 'false'}"
      >${SKIT_CODEX_FILTER_LABELS[fid]}<em>${seen}/${total}</em></button>`;
    }).join('');

    const cardsHtml = ids
      .map((id) => {
        const def = SKIT_CODEX_DEFS[id];
        const unlocked = isSkitSeen(state.skitCodex, id);
        const active = unlocked && this.skitSelectedId === id;
        const firstSpeaker = SKIT_SCRIPTS[id].lines[0].speaker;
        const catDots = unlocked
          ? `<span class="skit-card-dots"><i class="dot-h ${firstSpeaker === 'haru' ? 'lead' : ''}"></i><i class="dot-c ${firstSpeaker === 'chuyi' ? 'lead' : ''}"></i></span>`
          : '';
        return `
          <button
            type="button"
            class="skit-card trigger-${def.trigger} ${unlocked ? 'unlocked' : 'locked'} ${active ? 'active' : ''}"
            data-skit-codex-select="${id}"
            style="${active ? `border-color:${def.accentColor};box-shadow:0 0 0 1px ${def.accentColor}55;` : unlocked ? `border-color:${def.accentColor}66;` : ''}"
            ${unlocked ? '' : 'disabled'}
            title="${unlocked ? `点击重温《${def.title}》（${def.tagLabel}）` : `解锁条件：${def.unlockHint}`}"
          >
            <div class="skit-card-head">
              <span class="skit-card-tag" style="color:${unlocked ? def.accentColor : '#8e7f72'}">${def.tagLabel}</span>
              ${unlocked ? catDots : '<span class="skit-card-lock">?</span>'}
            </div>
            <div class="skit-card-title">${unlocked ? def.title : '？？？未收录剧目'}</div>
            <div class="skit-card-hint">${unlocked ? (active ? '正在重温 · 点击重播' : '点击重温对白') : def.unlockHint}</div>
          </button>
        `;
      })
      .join('');

    const progressTip = summary.isComplete
      ? `★ ${summary.total} 段满收录 · ${dialogueStats.totalLines}句（Haru ${dialogueStats.haruLines} · Chuyi ${dialogueStats.chuyiLines}）`
      : `开场 ${summary.introSeen}/${summary.introTotal} · Boss ${summary.bossSeen}/${summary.bossTotal} · 凯旋 ${summary.victorySeen}/${summary.victoryTotal} · ${dialogueStats.totalLines}句`;

    return `
      <div class="skit-codex-topbar">
        <div class="skit-codex-progress">
          <strong>收录 ${summary.seen}/${summary.total}</strong>
          <div class="skit-codex-bar ${summary.isComplete ? 'complete' : ''}"><span style="width:${summary.pct}%"></span></div>
          <span class="skit-codex-subtip">${progressTip}</span>
        </div>
        <div class="skit-codex-filters" role="group" aria-label="按类别筛选双猫小剧场">
          ${filterBtns}
          <button
            type="button"
            class="skit-playlist-btn ${this.skitPlaylistActive ? 'active' : ''}"
            data-skit-codex-action="playlist"
            ${playlist.length === 0 ? 'disabled' : ''}
            title="连续自动播放当前分类下已收录的双猫小剧场"
          >${this.skitPlaylistActive ? '■ 停止连播' : '▶ 连播已收录'}</button>
        </div>
      </div>
      <div class="skit-codex-stage" data-skit-codex-stage></div>
      <div class="skit-codex-grid filter-${this.skitFilter}">${cardsHtml}</div>
    `;
  }

  /** 启动招式百科轻量帧预览定时器（每 60ms 步进，仅刷新预览画布与帧指示器） */
  private ensureMovesTimer(): void {
    if (this.movesTimerId !== null) return;
    this.movesLastTickTs = performance.now();
    this.movesTimerId = window.setInterval(() => {
      if (!this.archiveOpen || this.archiveTab !== 'moves' || !this.latestStateRef || this.latestStateRef.phase !== 'title') {
        this.stopMovesTimer();
        return;
      }
      if (!this.movesPlaying) {
        this.movesLastTickTs = performance.now();
        return;
      }
      const now = performance.now();
      const dt = Math.min(180, Math.max(0, now - this.movesLastTickTs));
      this.movesLastTickTs = now;
      this.movesElapsedMs += dt;
      const move = getMoveById(this.movesCat, this.movesSelectedId);
      const { index } = resolveMoveFrameAtTime(move, this.movesElapsedMs);
      if (index !== this.movesFrameIndex) {
        this.movesFrameIndex = index;
        this.refreshMovesFrameDom(this.latestStateRef);
      }
    }, 60);
  }

  /** 停止招式百科预览定时器，确保非当前页签零后台开销 */
  private stopMovesTimer(): void {
    if (this.movesTimerId !== null) {
      window.clearInterval(this.movesTimerId);
      this.movesTimerId = null;
    }
  }

  /** 增量刷新招式百科画布当前帧、胶片条高亮与播放控制文案（不重绘整页 DOM） */
  private refreshMovesFrameDom(state: GameState | null): void {
    if (!state) return;
    const move = getMoveById(this.movesCat, this.movesSelectedId);
    const frameIdx = Math.min(move.frames.length - 1, Math.max(0, this.movesFrameIndex));
    const frame = move.frames[frameIdx];

    const canvas = this.phaseSlot.querySelector<HTMLCanvasElement>('.moves-preview-canvas');
    if (canvas) {
      this.callbacks.renderMovePreview(canvas, {
        catId: this.movesCat,
        frame,
        isDuo: move.isDuo,
        haruSkin: state.meta.equippedHaruSkin,
        chuyiSkin: state.meta.equippedChuyiSkin,
        haruAcc: state.meta.equippedHaruAccessories,
        chuyiAcc: state.meta.equippedChuyiAccessories,
      });
    }

    const labelEl = this.phaseSlot.querySelector<HTMLElement>('[data-moves-frame-label]');
    if (labelEl) {
      labelEl.textContent = `帧 ${frameIdx + 1}/${move.frames.length} · ${frame.label}${frame.keyFrame ? ' ★' : ''}`;
    }

    const playBtn = this.phaseSlot.querySelector<HTMLButtonElement>('[data-moves-action="toggle-play"]');
    if (playBtn) {
      playBtn.textContent = this.movesPlaying ? '⏸ 暂停' : '▶ 播放';
      playBtn.classList.toggle('paused', !this.movesPlaying);
    }

    this.phaseSlot.querySelectorAll<HTMLElement>('[data-moves-frame]').forEach((el) => {
      const i = Number(el.dataset.movesFrame);
      el.classList.toggle('active', i === frameIdx);
    });
  }

  /** 渲染「招式百科」分页内容（双猫实时帧预览 + 六大 Boss 弱点速查） */
  private renderMovesTab(state: GameState): string {
    const haruPortUrl = this.callbacks.getPortraitPreviewUrl(
      'haru',
      state.meta.equippedHaruSkin,
      state.meta.equippedHaruAccessories,
    );
    const chuyiPortUrl = this.callbacks.getPortraitPreviewUrl(
      'chuyi',
      state.meta.equippedChuyiSkin,
      state.meta.equippedChuyiAccessories,
    );
    const catCfg = CAT_CONFIGS[this.movesCat];
    const moves = getCatMoves(this.movesCat);
    const activeMove = getMoveById(this.movesCat, this.movesSelectedId);
    const safeIdx = Math.min(activeMove.frames.length - 1, Math.max(0, this.movesFrameIndex));
    const curFrame = activeMove.frames[safeIdx];

    const moveListHtml = moves
      .map((m) => {
        const active = m.id === activeMove.id;
        return `
          <button
            type="button"
            class="moves-list-item ${active ? 'active' : ''}"
            data-moves-id="${m.id}"
            style="${active ? `border-color:${m.accentColor};` : ''}"
          >
            <div class="moves-item-top">
              <strong style="color:${active ? m.accentColor : '#EFE4D2'}">${m.name}</strong>
              <span class="moves-item-tag">${m.tag}</span>
            </div>
            <div class="moves-item-sub">
              <span>${m.keyHint}</span>
              <em>${m.damageText}</em>
            </div>
          </button>
        `;
      })
      .join('');

    const chipsHtml = activeMove.chips
      .map((c) => `<span class="moves-stat-chip">${c}</span>`)
      .join('');

    const frameStripHtml = activeMove.frames
      .map(
        (f, idx) => `
          <button
            type="button"
            class="moves-frame-chip ${idx === safeIdx ? 'active' : ''} ${f.keyFrame ? 'key' : ''}"
            data-moves-frame="${idx}"
            title="跳至帧 ${idx + 1}：${f.label}（${f.durationMs}ms）"
          >
            <span class="moves-frame-num">#${idx + 1}</span>
            <span class="moves-frame-txt">${f.label}${f.keyFrame ? '★' : ''}</span>
          </button>
        `,
      )
      .join('');

    const tacticNames: Record<'guard' | 'assault' | 'kite', string> = {
      guard: '护主',
      assault: '突袭',
      kite: '风筝',
    };

    const bossCardsHtml = BOSS_WEAKNESS_ORDER.map((bid) => {
      const def = BOSS_CODEX_DEFS[bid];
      const wk = BOSS_WEAKNESS_DEFS[bid];
      const entry = state.bossCodex[bid];
      const unlocked = entry.defeated;
      const catTag = wk.recommendedCat === 'haru' ? 'Haru' : 'Chuyi';
      const duoTag = wk.recommendedDuo === 'haru_comet' ? '破甲阵' : '狮吼潮';
      const tipBody = unlocked
        ? `<div class="moves-wk-line">${wk.weaknessTips[0]}</div>
           <div class="moves-wk-punish"><b>破绽：</b>${wk.punishWindow}</div>`
        : `<div class="moves-wk-line">${wk.basicTip}</div>
           <div class="moves-wk-punish locked">击败 ${def.codeName} 解锁完整弱点解析</div>`;
      return `
        <div class="moves-boss-card ${unlocked ? 'unlocked' : 'locked'}" style="border-color:${unlocked ? def.accentColor : '#534137'}">
          <div class="moves-boss-head">
            <img src="${getBossIconUrl(def.iconFile)}" width="20" height="20" alt="${def.codeName}" class="moves-boss-icon ${unlocked ? '' : 'silhouette'}" />
            <div class="moves-boss-titles">
              <strong style="color:${unlocked ? def.accentColor : '#B4A290'}">${def.codeName} · ${wk.firstWaveTag}</strong>
              <span class="moves-boss-rec">${catTag} · ${duoTag} · ${tacticNames[wk.recommendedTactic]}</span>
            </div>
          </div>
          <div class="moves-wk-headline">${unlocked ? wk.headline : `警戒：${wk.dangerMove}`}</div>
          ${tipBody}
          <div class="moves-wk-p2">${wk.phase2Tip}</div>
        </div>
      `;
    }).join('');

    return `
      <div class="moves-topbar">
        <div class="moves-cat-switch">
          <button type="button" class="moves-cat-btn cat-haru ${this.movesCat === 'haru' ? 'active' : ''}" data-moves-cat="haru">
            <img src="${haruPortUrl}" width="20" height="20" alt="Haru" class="moves-cat-port" />
            <span>Haru · 银霜重爪</span>
          </button>
          <button type="button" class="moves-cat-btn cat-chuyi ${this.movesCat === 'chuyi' ? 'active' : ''}" data-moves-cat="chuyi">
            <img src="${chuyiPortUrl}" width="20" height="20" alt="Chuyi" class="moves-cat-port" />
            <span>Chuyi · 金鬃迅影</span>
          </button>
        </div>
        <div class="moves-quick-stats">${catCfg.subtitle} · ${formatCatQuickStats(this.movesCat)} · 后摇闪避=取消拍</div>
      </div>

      <div class="moves-main-grid">
        <div class="moves-list-col" role="listbox" aria-label="招式列表">${moveListHtml}</div>
        <div class="moves-stage-card" style="border-color:${activeMove.accentColor}">
          <div class="moves-stage-head">
            <div class="moves-stage-title">
              <strong style="color:${activeMove.accentColor}">${activeMove.name}</strong>
              <span class="moves-key-badge">${activeMove.keyHint}</span>
              <span class="moves-dmg-pill">${activeMove.damageText}</span>
            </div>
            <div class="moves-ctrl-group">
              <button type="button" class="moves-ctrl-btn" data-moves-action="prev-frame" title="上一帧">◀</button>
              <button type="button" class="moves-ctrl-btn play ${this.movesPlaying ? '' : 'paused'}" data-moves-action="toggle-play">${this.movesPlaying ? '⏸ 暂停' : '▶ 播放'}</button>
              <button type="button" class="moves-ctrl-btn" data-moves-action="next-frame" title="下一帧">▶</button>
            </div>
          </div>

          <div class="moves-stage-body">
            <div class="moves-canvas-wrap">
              <canvas class="moves-preview-canvas" width="112" height="64" aria-label="${activeMove.name} 像素动作帧预览"></canvas>
              <div class="moves-frame-label" data-moves-frame-label>帧 ${safeIdx + 1}/${activeMove.frames.length} · ${curFrame.label}${curFrame.keyFrame ? ' ★' : ''}</div>
            </div>
            <div class="moves-detail-col">
              <div class="moves-summary-text">${activeMove.summary}</div>
              <div class="moves-rhythm-text"><b>节奏：</b>${activeMove.rhythmTip}</div>
              <div class="moves-chips-row">${chipsHtml}</div>
              <div class="moves-skin-note">已实时同步当前换肤与三槽配饰（带 ★ 为关键爆发帧）</div>
            </div>
          </div>

          <div class="moves-frame-strip">${frameStripHtml}</div>
        </div>
      </div>

      <div class="moves-boss-section">
        <div class="moves-boss-sec-title">
          <strong>六大 Boss 弱点与克制速查</strong>
          <span>推荐主控猫 / 合体变体 / AI 战术（击败对应 Boss 解锁完整破绽解析）</span>
        </div>
        <div class="moves-boss-grid">${bossCardsHtml}</div>
      </div>
    `;
  }

  /** 渲染「全敌人图鉴（11 种）」标签内容 */
  private renderEnemyTab(state: GameState): string {
    const cards = ENEMY_CODEX_ORDER.map((kind) => {
      const def = ENEMY_CODEX_DEFS[kind];
      const entry = state.meta.enemyCodex[kind];
      const spriteUrl = def.iconFile ? getBossIconUrl(def.iconFile) : getSpriteUrl(def.sheetFile);
      const previewHtml = def.iconFile
        ? `<img src="${spriteUrl}" width="20" height="20" alt="${def.name}" class="enemy-sprite-img ${entry.defeated ? '' : 'silhouette'}" />`
        : `<span class="enemy-sprite-slice ${entry.defeated ? '' : 'silhouette'}" style="width:${def.frameW}px;height:${def.frameH}px;background-image:url('${spriteUrl}');background-position:-${def.previewFrame * def.frameW}px 0;" aria-hidden="true"></span>`;
      return `
        <div class="enemy-card tier-${def.tier} ${entry.defeated ? 'unlocked' : 'locked'}">
          <div class="enemy-thumb">
            ${previewHtml}
            ${entry.defeated ? '' : '<span class="codex-q small">?</span>'}
          </div>
          <div class="enemy-info">
            <div class="enemy-title-row">
              <strong style="color:${entry.defeated ? def.accentColor : '#9E9084'}">${entry.defeated ? def.name : '未记录目标'}</strong>
              <span class="enemy-tier-tag">${def.tierLabel}</span>
            </div>
            <div class="enemy-desc">${entry.defeated ? def.desc : `出没波次：${def.firstWaveLabel} · 击败后收录档案`}</div>
            <div class="enemy-meta">${entry.defeated ? `击破 ${entry.kills} 次 · 首次 W${entry.firstWave}` : '尚未击破'}</div>
          </div>
        </div>
      `;
    }).join('');
    return `<div class="enemy-grid">${cards}</div>`;
  }

  /** 渲染「成就徽章（26 枚）」标签内容（5×6 满版对称陈列，末行嵌入每日连签与巡礼/彩蛋两张双宽档案卡） */
  private renderAchievementsTab(state: GameState): string {
    const s = state.meta.stats;
    const dr = state.dailyRecord;
    const dateKey = state.dailyConfig.dateKey;
    const effStreak = getEffectiveDailyStreak(dr, dateKey);
    const expiring = isDailyStreakExpiring(dr, dateKey);
    const biasCount = dr.clearedBiases.length;
    const biasTotal = DAILY_BIAS_PRESETS.length;
    const sheetUrl = getAchievementsSheetUrl();
    const cards = ACHIEVEMENT_ORDER.map((id) => {
      const def = ACHIEVEMENT_DEFS[id];
      const unlocked = Boolean(state.meta.achievements[id]);
      const offsetX = -def.iconIndex * 32;
      return `
        <div class="ach-card rarity-${def.rarity} ${unlocked ? 'unlocked' : 'locked'}">
          <div class="ach-icon-box" style="border-color:${unlocked ? def.accentColor : '#443731'}">
            <span
              class="ach-sprite ${unlocked ? '' : 'silhouette'}"
              style="background-image:url('${sheetUrl}');background-position:${offsetX}px 0;"
              aria-hidden="true"
            ></span>
          </div>
          <div class="ach-body">
            <div class="ach-head">
              <strong style="color:${unlocked ? def.accentColor : '#A59582'}">${def.name}</strong>
              <span class="ach-reward">${unlocked ? '已达成' : `+${def.rewardCans}罐`}</span>
            </div>
            <div class="ach-desc">${def.desc}</div>
          </div>
        </div>
      `;
    }).join('');
    const streakStatusText = dr.todayCleared
      ? '今日已通关'
      : expiring
        ? '昨日已通 · 今日待续'
        : effStreak > 0
          ? '守护进行中'
          : '待开启首日';
    const streakCard = `
      <div class="ach-card ach-streak-card ach-span-2 ${effStreak > 0 ? 'active' : ''}" title="每日北京时间零点刷新挑战种子">
        <div class="ach-streak-badge">
          <strong>${effStreak}</strong>
          <span>连签天</span>
        </div>
        <div class="ach-body">
          <div class="ach-head">
            <strong class="ach-streak-title">每日守护档案</strong>
            <span class="ach-reward ${expiring ? 'expiring' : ''}">${dr.todayCleared ? '已打卡' : expiring ? '待续签' : `${biasCount}/${biasTotal}偏置`}</span>
          </div>
          <div class="ach-desc">最高连签 <b>${dr.bestStreak}</b> 天 · 偏置 <b>${biasCount}/${biasTotal}</b> · ${streakStatusText}</div>
        </div>
      </div>
    `;
    const tourThemeColors = ['#FFE066', '#FF8FA3', '#7FB8FF', '#75E68B', '#E8A65C', '#68E2F2'];
    const tourThemeKeys: readonly ('living' | 'balcony' | 'study' | 'greenhouse' | 'cafe' | 'onsen')[] = [
      'living',
      'balcony',
      'study',
      'greenhouse',
      'cafe',
      'onsen',
    ];
    const tourDots = tourThemeKeys
      .map((tk, idx) => {
        const lit = s.visitedThemes.includes(tk);
        return `<span class="ach-tour-pip ${lit ? 'lit' : ''}" style="${lit ? `background:${tourThemeColors[idx]};border-color:#fff6d6;` : ''}"></span>`;
      })
      .join('');
    const tourCard = `
      <div class="ach-card ach-tour-card ach-span-2 ${s.totalTourCompletes > 0 || s.totalDoubleEventsCompleted > 0 ? 'active' : ''}" title="无尽守护「六主题全巡礼」与「双倍事件彩蛋」累计统计">
        <div class="ach-tour-badge">
          <strong>${s.visitedThemes.length}/6</strong>
          <span>巡礼</span>
        </div>
        <div class="ach-body">
          <div class="ach-head">
            <strong class="ach-tour-title">巡礼与彩蛋档案</strong>
            <span class="ach-reward ach-tour-pips">${tourDots}</span>
          </div>
          <div class="ach-desc">全巡礼 <b>${s.totalTourCompletes}</b> 次 · 双倍彩蛋 <b>${s.totalDoubleEventsCompleted}</b>/${s.totalDoubleEventsTriggered} 次</div>
        </div>
      </div>
    `;
    const customBadges = state.customRoom.badges;
    const customBadgeCount = countUnlockedCustomRoomBadges(customBadges);
    const unlockedAchCount = countUnlockedAchievements(state.meta);
    const totalAchCount = ACHIEVEMENT_ORDER.length;
    const nextMilestone = getNextMilestone(unlockedAchCount);
    const milestonePct = Math.min(100, Math.round((unlockedAchCount / totalAchCount) * 100));
    const milestoneNodes = MILESTONE_TIER_DEFS.map((tier) => {
      const done = unlockedAchCount >= tier.count;
      return `<span class="ach-ms-node ${done ? 'done' : ''}" style="left:${Math.round((tier.count / totalAchCount) * 100)}%;border-color:${done ? tier.accentColor : '#5e4b3d'};color:${done ? tier.accentColor : '#9b8b7b'}" title="${tier.label}（${tier.count}/${totalAchCount}）">${tier.count}</span>`;
    }).join('');
    const milestoneLabel = nextMilestone
      ? `距「${nextMilestone.label}」还差 ${nextMilestone.count - unlockedAchCount} 项`
      : '★ 喵星大满贯全部达成！';
    const customBadgeItems = CUSTOM_ROOM_BADGE_ORDER.map((bid) => {
      const def = CUSTOM_ROOM_BADGE_DEFS[bid];
      const unlocked = Boolean(customBadges[bid]);
      return `
        <div class="ach-custom-chip ${unlocked ? 'unlocked' : 'locked'}" style="${unlocked ? `border-color:${def.accentColor};` : ''}" title="${def.desc}（纯外观纪念角标，0 罐头不计入成就）">
          ${renderCustomBadgeIconHtml(bid, 16, unlocked)}
          <span style="color:${unlocked ? def.accentColor : '#9E8D9B'}">${def.name}</span>
        </div>
      `;
    }).join('');
    return `
      <div class="stats-strip">
        <span>局数 <strong>${s.totalRuns}</strong></span>
        <span>总击杀 <strong>${s.totalKills}</strong></span>
        <span>完美闪避 <strong>${s.totalPerfectDodges}</strong></span>
        <span>每日通关 <strong>${dr.totalDailyClears}</strong></span>
        <span>最高连签 <strong>${dr.bestStreak}天</strong></span>
        <span>无伤通关 <strong>${s.totalFlawlessClears}</strong></span>
        <span>取消拍 <strong>${s.totalDashCancels}</strong></span>
        <span>累计罐头 <strong>${state.meta.totalCansEarned}</strong></span>
      </div>
      <div class="ach-milestone-strip" aria-label="成就里程碑进度">
        <div class="ach-ms-info">
          <strong>里程碑 ${unlockedAchCount}/${totalAchCount}</strong>
          <span>${milestoneLabel}</span>
        </div>
        <div class="ach-ms-track-wrap">
          <div class="ach-ms-track"><span class="ach-ms-fill" style="width:${milestonePct}%"></span></div>
          ${milestoneNodes}
        </div>
        <button type="button" class="mini-auto-btn ach-ms-preview-btn" data-action="milestone-preview" title="预览游戏内右上角成就里程碑弹窗动画（不影响存档）">试播弹窗</button>
      </div>
      <div class="ach-grid">${cards}${streakCard}${tourCard}</div>
      <div class="ach-custom-strip" aria-label="自定义挑战房纯外观纪念角标">
        <div class="ach-custom-label">
          <strong>沙盒纪念角标</strong>
          <span>纯外观 · 不计罐头/成就 (${customBadgeCount}/${CUSTOM_ROOM_BADGE_ORDER.length})</span>
        </div>
        <div class="ach-custom-list">${customBadgeItems}</div>
        <button type="button" class="mini-auto-btn ach-custom-go-btn" data-action="custom-open">挑战房</button>
      </div>
    `;
  }

  /** 渲染「最近 5 局战绩回顾」标签内容（支持多模式筛选与按筛选条件导出对比曲线图） */
  private renderHistoryTab(state: GameState): string {
    const history = state.battleHistory;
    if (history.length === 0) {
      return `
        <div class="history-empty">
          <strong>暂无历史战斗简报</strong>
          <span>完成任意一局「无尽守护 / 极速十波 / Boss 连战 / 每日挑战 / 限时微挑战」后，将自动收录最近 ${MAX_BATTLE_HISTORY} 局完整战报。</span>
        </div>
      `;
    }

    const filterCounts = countHistoryByFilter(history);
    const filteredHistory = filterBattleHistory(history, this.historyFilter);
    const activeFilterLabel = HISTORY_FILTER_LABELS[this.historyFilter];
    const modeIconsUrl = getModeIconsSheetUrl();
    const microIconsUrl = getMicroIconsSheetUrl();
    const upgradesUrl = getUpgradesSheetUrl();
    const affixesUrl = getAffixesSheetUrl();

    const filterBarHtml = HISTORY_FILTER_ORDER.map((fid) => {
      const cnt = filterCounts[fid];
      const active = this.historyFilter === fid;
      return `<button
        type="button"
        class="history-filter-chip ${active ? 'active' : ''} ${cnt === 0 ? 'empty' : ''} filter-${fid}"
        data-history-filter="${fid}"
        aria-pressed="${active ? 'true' : 'false'}"
      >${HISTORY_FILTER_LABELS[fid]}<em>${cnt}</em></button>`;
    }).join('');

    const cards = filteredHistory.length === 0
      ? `
        <div class="history-empty history-filter-empty">
          <strong>「${activeFilterLabel}」下暂无近期战报</strong>
          <span>完成对应模式后即可在此按模式对比得分、双猫输出与闪避率。</span>
          <button type="button" class="mini-action-btn" data-history-filter="all">查看全部 (${history.length})</button>
        </div>
      `
      : filteredHistory
      .map((entry, idx) => {
        const modeDef = GAME_MODE_DEFS[entry.mode];
        const themeName = ARENA_THEMES[entry.arenaTheme]?.name ?? '午后客厅';
        const timeStr = formatHistoryTime(entry.endedAt);
        const waveText = entry.microKind === 'boss_echo'
          ? (entry.microLabel ?? '残影速通')
          : entry.microKind === 'daily_bounty'
            ? `${Math.min(entry.wave, 2)}/2 波`
            : entry.maxWaves > 0
              ? `${Math.min(entry.wave, entry.maxWaves)}/${entry.maxWaves}`
              : `W${entry.wave}`;
        const outcomeBadge = entry.victory
          ? '<span class="history-outcome win">凯旋</span>'
          : '<span class="history-outcome loss">歇业</span>';
        const modeIconHtml = entry.microKind
          ? `<span class="micro-icon-sm" style="background-image:url('${microIconsUrl}');background-position:-${entry.microKind === 'daily_bounty' ? 16 : 0}px 0;" aria-hidden="true"></span>`
          : `<span class="mode-icon-sprite" style="background-image:url('${modeIconsUrl}');background-position:-${modeDef.iconIndex * 16}px 0;" aria-hidden="true"></span>`;
        const modeTitleColor = entry.microKind
          ? entry.microKind === 'boss_echo' ? '#7CEEFF' : '#FF9A66'
          : modeDef.accentColor;
        const microStarsHtml =
          entry.microKind && entry.victory && (entry.microStars ?? 0) > 0
            ? `<span class="history-micro-stars">${'★'.repeat(entry.microStars ?? 0)}</span>`
            : '';
        const haruW = entry.totalDamage > 0 ? entry.haruSharePct : 50;
        const chuyiW = entry.totalDamage > 0 ? entry.chuyiSharePct : 50;
        const haruPort = this.callbacks.getPortraitPreviewUrl('haru', entry.haruSkin, entry.haruAccessories);
        const chuyiPort = this.callbacks.getPortraitPreviewUrl('chuyi', entry.chuyiSkin, entry.chuyiAccessories);

        const upgChips =
          entry.topUpgrades.length > 0
            ? entry.topUpgrades
                .map(
                  (u) => `
                    <span class="history-upg-chip" title="${u.name} ×${u.stacks}">
                      <span class="history-upg-sprite" style="background-image:url('${upgradesUrl}');background-position:-${u.iconIndex * 16}px 0;" aria-hidden="true"></span>
                      <span style="color:${u.accentColor}">${u.name}</span>
                      <strong>×${u.stacks}</strong>
                    </span>
                  `,
                )
                .join('')
            : '<span class="history-no-upg">无强化词条</span>';

        const synChips =
          entry.activeSynergies.length > 0
            ? entry.activeSynergies
                .map((s) => `<span class="history-syn-pill" style="border-color:${s.accentColor};color:${s.accentColor}">${s.name}</span>`)
                .join('')
            : '';

        return `
          <article class="history-card ${entry.victory ? 'is-win' : ''}">
            <div class="history-rank" style="border-color:${entry.rankColor}">
              <span class="history-seq">#${idx + 1}</span>
              <strong style="color:${entry.rankColor}">${entry.rank}</strong>
            </div>
            <div class="history-main">
              <div class="history-top-row">
                <div class="history-title-group">
                  ${modeIconHtml}
                  <strong style="color:${modeTitleColor}">${entry.modeName}</strong>
                  ${microStarsHtml}
                  ${outcomeBadge}
                  <span class="history-meta-tag">${waveText} · ${themeName}</span>
                  ${timeStr ? `<span class="history-time">${timeStr}</span>` : ''}
                </div>
                <div class="history-kpi-inline">
                  <span>分 <strong>${entry.score}</strong></span>
                  <span>时 <strong>${entry.formattedDuration}</strong></span>
                  <span>连 <strong>${entry.maxCombo}</strong></span>
                  <span>击 <strong>${entry.kills}</strong></span>
                  <span class="history-can-inline">${renderCanIconHtml(12)} +${entry.cansEarned}</span>
                  <button
                    type="button"
                    class="history-export-btn"
                    data-export-history="${entry.id}"
                    title="导出 960×540 像素战报卡片 PNG"
                  >导出PNG</button>
                  <button
                    type="button"
                    class="history-polaroid-btn"
                    data-polaroid-history="${entry.id}"
                    title="导出 800×960 双猫像素拍立得合照 PNG（含皮肤、配饰、小窝与称号）"
                  >合照</button>
                </div>
              </div>
              <div class="history-share-row">
                <img src="${haruPort}" width="24" height="24" alt="Haru" class="history-mini-port" />
                <span class="history-cat-pct">H ${entry.haruSharePct}%${entry.mvpCat === 'haru' ? ' <em>MVP</em>' : ''}</span>
                <div class="history-share-bar" aria-label="双猫伤害占比">
                  <span class="share-haru" style="width:${haruW}%"></span>
                  <span class="share-chuyi" style="width:${chuyiW}%"></span>
                </div>
                <span class="history-cat-pct right">${entry.mvpCat === 'chuyi' ? '<em>MVP</em> ' : ''}${entry.chuyiSharePct}% C</span>
                <img src="${chuyiPort}" width="24" height="24" alt="Chuyi" class="history-mini-port" />
                <div class="history-substats">
                  <span>闪避率 <strong>${entry.perfectDodgeRatePct}%</strong></span>
                  <span>暴击 <strong>${entry.crits}</strong></span>
                  <span>承伤 <strong>${entry.damageTaken}</strong></span>
                  <span>最高 <strong>${entry.maxSingleHit}</strong></span>
                </div>
              </div>
              <div class="history-build-row">
                ${upgChips}
                ${synChips}
                ${entry.equippedTitle ? `<span class="history-title-pill" style="border-color:${TITLE_DEFS[entry.equippedTitle].accentColor};color:${TITLE_DEFS[entry.equippedTitle].accentColor}">${TITLE_DEFS[entry.equippedTitle].name}</span>` : ''}
                ${(entry.affixes ?? []).map((aid) => {
                  const ad = BOSS_AFFIX_DEFS[aid];
                  return `<span class="history-affix-pill" style="border-color:${ad.accentColor};color:${ad.accentColor}" title="${ad.desc}"><span class="affix-sprite-sm" style="background-image:url('${affixesUrl}');background-position:-${ad.iconIndex * 12}px 0;" aria-hidden="true"></span>${ad.shortName}</span>`;
                }).join('')}
                ${entry.dailySeedCode ? `<span class="history-seed-pill" title="每日偏置：${entry.dailyBiasName ?? ''}">${entry.dailySeedCode}</span>` : ''}
              </div>
            </div>
          </article>
        `;
      })
      .join('');

    const noticeHtml = this.exportNotice
      ? `<div class="export-status-pill kind-${this.exportNoticeKind || 'ok'}">${this.exportNotice}</div>`
      : '';
    return `
      <div class="history-toolbar">
        <div class="history-filter-bar" role="group" aria-label="按模式筛选战绩与对比曲线">
          ${filterBarHtml}
        </div>
        <button
          type="button"
          class="history-compare-btn"
          data-action="export-compare"
          ${filteredHistory.length === 0 ? 'disabled' : ''}
          title="按当前筛选导出 960×540 像素战绩对比曲线图 PNG"
        >${this.historyFilter === 'all' ? '导出对比曲线 PNG' : `导出${activeFilterLabel}曲线 (${filteredHistory.length}局)`}</button>
      </div>
      ${noticeHtml}
      <div class="history-list">${cards}</div>
    `;
  }

  /** 渲染「双猫小窝与配色皮肤」标签内容 */
  private renderNestTab(state: GameState): string {
    const nestUrl = getNestDecorSheetUrl();
    const cans = state.meta.cans;

    const renderSkinCol = (catId: CatId) => {
      const order = catId === 'haru' ? HARU_SKIN_ORDER : CHUYI_SKIN_ORDER;
      const defs = catId === 'haru' ? HARU_SKINS : CHUYI_SKINS;
      const unlockedList = catId === 'haru' ? state.meta.unlockedHaruSkins : state.meta.unlockedChuyiSkins;
      const equipped = catId === 'haru' ? state.meta.equippedHaruSkin : state.meta.equippedChuyiSkin;

      const items = order
        .map((id) => {
          const def = defs[id as keyof typeof defs];
          const unlocked = unlockedList.includes(id as never);
          const isEquipped = equipped === id;
          const canAfford = cans >= def.cost;
          const previewUrl = this.callbacks.getPortraitPreviewUrl(catId, id);
          const btnText = isEquipped ? '使用中' : unlocked ? '穿戴' : `${def.cost} 罐`;
          const seasonTag = def.seasonLabel
            ? `<span class="season-corner-tag" style="border-color:${def.seasonAccent ?? '#ffe07a'};color:${def.seasonAccent ?? '#ffe07a'}">${def.seasonLabel}</span>`
            : '';
          return `
            <button
              type="button"
              class="shop-skin-card ${isEquipped ? 'equipped' : unlocked ? 'owned' : canAfford ? 'affordable' : 'cant-afford'}"
              data-skin-cat="${catId}"
              data-skin-id="${id}"
              ${isEquipped || (!unlocked && !canAfford) ? 'disabled' : ''}
              title="${def.desc}"
            >
              ${seasonTag}
              <img src="${previewUrl}" width="64" height="64" alt="${def.name}" class="shop-skin-img" />
              <div class="shop-skin-info">
                <strong>${def.name}</strong>
                <div class="swatch-row">
                  <span style="background:${def.swatchMain}"></span>
                  <span style="background:${def.swatchAccent}"></span>
                  <span style="background:${def.swatchEye}"></span>
                </div>
                <span class="shop-btn-pill">${unlocked ? btnText : `${renderCanIconHtml(12)} ${btnText}`}</span>
              </div>
            </button>
          `;
        })
        .join('');

      return `
        <div class="skin-col">
          <div class="section-label">${CAT_CONFIGS[catId].name} · 配色皮肤</div>
          <div class="skin-list">${items}</div>
        </div>
      `;
    };

    const nestCards = NEST_DECOR_ORDER.map((id) => {
      const def = NEST_DECORS[id];
      const unlocked = state.meta.unlockedNests.includes(id);
      const isEquipped = state.meta.equippedNest === id;
      const canAfford = cans >= def.cost;
      const offsetX = -def.frameIndex * 72;
      const btnText = isEquipped ? '已布置' : unlocked ? '布置' : `${def.cost} 罐`;
      const seasonTag = def.seasonLabel
        ? `<span class="season-corner-tag" style="border-color:${def.seasonAccent ?? def.accentColor};color:${def.seasonAccent ?? def.accentColor}">${def.seasonLabel}</span>`
        : '';
      return `
        <button
          type="button"
          class="nest-card ${isEquipped ? 'equipped' : unlocked ? 'owned' : canAfford ? 'affordable' : 'cant-afford'}"
          data-nest-id="${id}"
          ${isEquipped || (!unlocked && !canAfford) ? 'disabled' : ''}
          title="${def.desc}"
        >
          ${seasonTag}
          <div class="nest-thumb-box" style="border-color:${isEquipped ? def.accentColor : '#544034'}">
            <span
              class="nest-sprite"
              style="background-image:url('${nestUrl}');background-position:${offsetX}px 0;"
              aria-hidden="true"
            ></span>
          </div>
          <strong style="color:${def.accentColor}">${def.name}</strong>
          <span class="nest-desc">${def.desc}</span>
          <span class="shop-btn-pill">${unlocked ? btnText : `${renderCanIconHtml(12)} ${btnText}`}</span>
        </button>
      `;
    }).join('');

    return `
      <div class="nest-tip">局内拾取罐头 (+3)、击破精英 (+4)、通关波次 (+5)、击败 Boss (+25) 与解锁成就均可获得猫罐头！</div>
      <div class="skins-two-col">
        ${renderSkinCol('haru')}
        ${renderSkinCol('chuyi')}
      </div>
      <div class="section-label">双猫小窝装扮（实时显示于竞技场左上角）</div>
      <div class="nest-grid">${nestCards}</div>
    `;
  }

  /** 构造当前称号解锁判定快照 */
  private buildTitleSnapshot(state: GameState): TitleProgressSnapshot {
    return {
      bestWave: Math.max(state.highScore.bestWave, state.wave),
      sprint10Clears: state.modeRecords.sprint10Clears,
      bossRushClears: state.modeRecords.bossRushClears,
      dailyClears: state.dailyRecord.totalDailyClears,
      dailyBestStreak: state.dailyRecord.bestStreak,
    };
  }

  /** 渲染「配饰叠戴与胜场称号」标签内容 */
  private renderWardrobeTab(state: GameState): string {
    const accUrl = getAccessoriesSheetUrl();
    const cans = state.meta.cans;
    const activeCat = this.wardrobeCat;
    const activeAcc =
      activeCat === 'haru' ? state.meta.equippedHaruAccessories : state.meta.equippedChuyiAccessories;
    const titleSnap = this.buildTitleSnapshot(state);
    const totalWins = computeTotalWins(titleSnap);
    const unlockedTitleCount = countUnlockedTitles(state.meta, titleSnap);
    const curTitleDef = TITLE_DEFS[state.meta.equippedTitle];

    const previewCards = (['haru', 'chuyi'] as const)
      .map((catId) => {
        const skinId = catId === 'haru' ? state.meta.equippedHaruSkin : state.meta.equippedChuyiSkin;
        const acc =
          catId === 'haru' ? state.meta.equippedHaruAccessories : state.meta.equippedChuyiAccessories;
        const portUrl = this.callbacks.getPortraitPreviewUrl(catId, skinId, acc);
        const wornCount = countEquippedAccessories(acc);
        const selected = activeCat === catId;
        const slotSummary = (['head', 'neck', 'face'] as const)
          .map((slot) => {
            const id = acc[slot];
            return `<span class="wardrobe-slot-chip ${id ? 'filled' : ''}">${ACCESSORY_SLOT_LABELS[slot]}：${id ? ACCESSORY_DEFS[id].name : '空'}</span>`;
          })
          .join('');
        return `
          <button
            type="button"
            class="wardrobe-cat-card cat-${catId} ${selected ? 'selected' : ''}"
            data-wardrobe-cat="${catId}"
            aria-pressed="${selected ? 'true' : 'false'}"
          >
            <img src="${portUrl}" width="64" height="64" alt="${CAT_CONFIGS[catId].name} 配饰预览" class="wardrobe-preview-img" />
            <div class="wardrobe-cat-meta">
              <div class="wardrobe-cat-head">
                <strong>${CAT_CONFIGS[catId].name}</strong>
                <span class="wardrobe-pick-badge">${selected ? `装扮中 · ${wornCount}/3` : `${wornCount}/3 槽`}</span>
              </div>
              <div class="wardrobe-slot-row">${slotSummary}</div>
            </div>
          </button>
        `;
      })
      .join('');

    const accCards = ACCESSORY_ORDER.map((id) => {
      const def = ACCESSORY_DEFS[id];
      const unlocked = state.meta.unlockedAccessories.includes(id);
      const equippedOnActive = activeAcc[def.slot] === id;
      const canAfford = cans >= def.cost;
      const offsetX = -def.iconIndex * 32;
      const pill = equippedOnActive ? '摘下' : unlocked ? '叠戴' : `${renderCanIconHtml(12)} ${def.cost} 罐`;
      return `
        <button
          type="button"
          class="acc-card slot-${def.slot} ${equippedOnActive ? 'equipped' : unlocked ? 'owned' : canAfford ? 'affordable' : 'cant-afford'}"
          data-accessory-id="${id}"
          ${!unlocked && !canAfford ? 'disabled' : ''}
          title="${def.desc}"
        >
          <div class="acc-icon-box" style="border-color:${equippedOnActive ? '#82f09a' : def.accentColor}">
            <span
              class="acc-sprite"
              style="background-image:url('${accUrl}');background-position:${offsetX}px 0;"
              aria-hidden="true"
            ></span>
          </div>
          <div class="acc-info">
            <div class="acc-head">
              <strong style="color:${def.accentColor}">${def.name}</strong>
              <span class="acc-tags-inline">
                ${def.seasonLabel ? `<span class="acc-season-tag" style="border-color:${def.seasonAccent ?? def.accentColor};color:${def.seasonAccent ?? def.accentColor}">${def.seasonLabel}</span>` : ''}
                <span class="acc-slot-tag">${ACCESSORY_SLOT_LABELS[def.slot]}</span>
              </span>
            </div>
            <div class="acc-desc">${def.desc}</div>
            <span class="shop-btn-pill">${pill}</span>
          </div>
        </button>
      `;
    }).join('');

    const titleCards = TITLE_ORDER.map((id) => {
      const def = TITLE_DEFS[id];
      const unlocked = isTitleUnlocked(state.meta, id, titleSnap);
      const equipped = state.meta.equippedTitle === id;
      return `
        <button
          type="button"
          class="title-wall-card rarity-${def.rarity} ${equipped ? 'equipped' : unlocked ? 'unlocked' : 'locked'}"
          data-equip-title="${id}"
          ${!unlocked || equipped ? 'disabled' : ''}
          title="${def.desc}（${def.unlockText}）"
        >
          <div class="title-wall-head">
            <strong style="color:${unlocked ? def.accentColor : '#9B8D80'}">${def.name}</strong>
            <span class="title-wall-state">${equipped ? '佩戴中' : unlocked ? '佩戴' : '未解锁'}</span>
          </div>
          <div class="title-wall-cond">${def.unlockText}</div>
        </button>
      `;
    }).join('');

    const activeHasAcc = countEquippedAccessories(activeAcc) > 0;
    const noticeHtml = this.exportNotice
      ? `<div class="export-status-pill wardrobe-export-notice kind-${this.exportNoticeKind || 'ok'}">${this.exportNotice}</div>`
      : '';
    return `
      <div class="wardrobe-preview-row">${previewCards}</div>
      ${noticeHtml}
      <div class="section-label wardrobe-sec-head">
        <span>三槽叠戴配饰（正为 ${CAT_CONFIGS[activeCat].name} 换装 · 含 6 款限定配饰）</span>
        <span class="wardrobe-head-actions">
          <button type="button" class="wardrobe-polaroid-btn" data-action="export-polaroid-studio" title="导出 800×960 像素拍立得合照 PNG（同步皮肤、三槽配饰、小窝装扮与胜场称号）">拍立得合照</button>
          <button type="button" class="mini-clear-btn" data-action="wardrobe-clear" ${activeHasAcc ? '' : 'disabled'}>清空配饰</button>
        </span>
      </div>
      <div class="acc-grid">${accCards}</div>
      <div class="section-label wardrobe-sec-head">
        <span>胜场称号墙（已解锁 ${unlockedTitleCount}/${TITLE_ORDER.length} · 累计胜场 ${totalWins}）</span>
        <span class="cur-title-inline" style="border-color:${curTitleDef.accentColor};color:${curTitleDef.accentColor}">当前：${curTitleDef.name}</span>
      </div>
      <div class="title-wall-grid">${titleCards}</div>
    `;
  }

  /** 渲染「喵星玩具箱」7×2 胡桃木展示柜与拍立得巡礼边框/贴纸栏 */
  private renderToyboxTab(state: GameState): string {
    const toyUrl = getToyboxSheetUrl();
    const unlockedSet = new Set<ToyboxItemId>(state.meta.unlockedToybox);
    const displayed = state.meta.displayedToybox;
    const unlockedCount = countUnlockedToybox(state.meta);

    const slotPills = Array.from({ length: MAX_DISPLAYED_TOYBOX }, (_, idx) => {
      const id = displayed[idx];
      if (!id || !TOYBOX_DEFS[id]) {
        return `
          <div class="toybox-pedestal empty">
            <span class="toybox-slot-num">${idx + 1}</span>
            <span class="toybox-slot-empty">空陈列位</span>
          </div>
        `;
      }
      const def = TOYBOX_DEFS[id];
      const offsetX = -def.iconIndex * 64;
      return `
        <button
          type="button"
          class="toybox-pedestal filled rarity-${def.rarity}"
          data-toybox-id="${id}"
          title="点击撤下「${def.name}」"
        >
          <span class="toybox-slot-num">${idx + 1}</span>
          <span
            class="toybox-mini-preview"
            style="background-image:url('${toyUrl}');background-position:${Math.round(offsetX / 2)}px 0;"
            aria-hidden="true"
          ></span>
          <strong style="color:${def.accentColor}">${def.name}</strong>
        </button>
      `;
    }).join('');

    const cards = TOYBOX_ORDER.map((id) => {
      const def = TOYBOX_DEFS[id];
      const unlocked = unlockedSet.has(id);
      const displayIdx = displayed.indexOf(id);
      const isDisplayed = displayIdx >= 0;
      const offsetX = -def.iconIndex * 64;
      const pill = isDisplayed
        ? `陈列中 #${displayIdx + 1}`
        : unlocked
          ? displayed.length >= MAX_DISPLAYED_TOYBOX
            ? '替换陈列'
            : '摆上展示'
          : '未收藏';
      return `
        <button
          type="button"
          class="toybox-card rarity-${def.rarity} ${isDisplayed ? 'displayed' : unlocked ? 'unlocked' : 'locked'}"
          data-toybox-id="${id}"
          ${unlocked ? '' : 'disabled'}
          title="${unlocked ? `${def.name}：${def.story}` : `解锁条件：${def.unlockText}`}"
        >
          <div class="toybox-card-top">
            <span class="toybox-cat-tag">${def.categoryLabel}</span>
            ${isDisplayed ? `<span class="toybox-pin-badge">★ ${displayIdx + 1}</span>` : ''}
          </div>
          <div class="toybox-cubby">
            <span
              class="toybox-sprite ${unlocked ? '' : 'silhouette'}"
              style="background-image:url('${toyUrl}');background-position:${offsetX}px 0;"
              aria-hidden="true"
            ></span>
            <span class="toybox-shelf-plank" aria-hidden="true"></span>
          </div>
          <div class="toybox-nameplate">
            <strong style="color:${unlocked ? def.accentColor : '#8A7B6D'}">${unlocked ? def.name : '？？？'}</strong>
          </div>
          <div class="toybox-cond">${unlocked ? def.story : def.unlockText}</div>
          <span class="shop-btn-pill toybox-pill">${pill}</span>
        </button>
      `;
    }).join('');

    const framePills = POLAROID_FRAME_ORDER.map((fid) => {
      const fdef = POLAROID_FRAME_DEFS[fid];
      const fUnlocked = isPolaroidFrameUnlocked(state.meta, fid);
      const selected = state.meta.polaroidFrame === fid;
      return `
        <button
          type="button"
          class="polaroid-frame-pill ${selected ? 'active' : ''} ${fUnlocked ? '' : 'locked'}"
          data-polaroid-frame="${fid}"
          ${fUnlocked ? '' : 'disabled'}
          style="${selected ? `border-color:${fdef.accentColor};color:${fdef.accentColor};` : ''}"
          title="${fUnlocked ? `${fdef.name}（点击设为拍立得默认相纸框）` : `解锁条件：${fdef.unlockText}`}"
        >
          <span class="pf-swatch" style="background:${fdef.borderColor};border-color:${fdef.accentColor}"></span>
          <span>${fdef.shortName}</span>
        </button>
      `;
    }).join('');
    const stickerOn = Boolean(state.meta.polaroidStickers);

    return `
      <div class="toybox-header-bar">
        <div class="toybox-pedestal-row">${slotPills}</div>
        <div class="toybox-header-actions">
          <button type="button" class="mini-auto-btn" data-action="toybox-auto" ${unlockedCount > 0 ? '' : 'disabled'}>自动陈列</button>
          <button type="button" class="mini-clear-btn" data-action="toybox-clear" ${displayed.length > 0 ? '' : 'disabled'}>清空</button>
        </div>
      </div>
      <div class="polaroid-frame-strip" aria-label="拍立得相纸边框与贴纸">
        <span class="pf-label">拍立得边框</span>
        <div class="pf-pills">${framePills}</div>
        <button
          type="button"
          class="pf-sticker-toggle ${stickerOn ? 'on' : ''}"
          data-action="polaroid-toggle-stickers"
          title="开启或隐藏巡礼/双倍彩蛋像素相纸贴纸"
        >${stickerOn ? '贴纸 开' : '贴纸 关'}</button>
        <button
          type="button"
          class="wardrobe-polaroid-btn pf-export-btn"
          data-action="export-polaroid-studio"
          title="导出 800×960 像素拍立得合照 PNG（实时应用边框、贴纸与桌面陈列）"
        >拍立得合照</button>
      </div>
      <div class="section-label toybox-sec-note">
        <span>纪念品陈列柜（已收藏 ${unlockedCount}/${TOYBOX_ORDER.length} · 最多同时陈列 ${MAX_DISPLAYED_TOYBOX} 件至猫窝旁与拍立得木架）</span>
      </div>
      <div class="toybox-shelf-grid">${cards}</div>
    `;
  }

  /** 根据游戏状态按需更新覆盖层 */
  public sync(state: GameState): void {
    this.latestStateRef = state;
    this.latestHistoryRef = state.battleHistory;
    this.companionEnabled = state.companion.enabled;
    this.companionCommand = state.companion.command;
    this.coopEnabled = state.coop.enabled;
    // 实时同步招式训练道场左下角快捷操作栏
    const showDojoBar = state.training.active && state.phase === 'playing';
    this.dojoBar.hidden = !showDojoBar;
    if (showDojoBar) {
      const spBtn = this.dojoBar.querySelector<HTMLButtonElement>('[data-dojo-action="toggle-sparring"]');
      const rfBtn = this.dojoBar.querySelector<HTMLButtonElement>('[data-dojo-action="toggle-refill"]');
      if (spBtn) {
        spBtn.textContent = state.training.sparringEnabled ? '演武弹球 开' : '演武弹球 关';
        spBtn.classList.toggle('off', !state.training.sparringEnabled);
      }
      if (rfBtn) {
        rfBtn.textContent = state.training.autoRefill ? '满能 开' : '满能 关';
        rfBtn.classList.toggle('off', !state.training.autoRefill);
      }
    }
    // 每帧独立增量同步成就里程碑弹窗，不受主 UI key 早退阻断
    this.syncMilestoneToast(state);
    const codexSig = BOSS_CODEX_ORDER.map((id) => {
      const e = state.bossCodex[id];
      return `${e.defeated ? 1 : 0}:${e.kills}:${e.firstWave}`;
    }).join(',');
    const metaSig = getMetaSignature(state.meta);
    const modeSig = getModeRecordsSignature(state.modeRecords);
    const historySig = getBattleHistorySignature(state.battleHistory);
    const dailySig = `${state.dailyConfig.dateKey}:${getDailyRecordSignature(state.dailyRecord)}`;
    const trainingSig = getTrainingSignature(state.training);
    const key =
      state.phase === 'playing'
        ? `playing|${trainingSig}`
        : [
            state.phase,
            trainingSig,
            state.customRoom.active ? 1 : 0,
            state.customRoom.shareCode,
            state.customRoom.bossStageIndex,
            getCustomRoomBadgesSignature(state.customRoom.badges),
            state.customRoom.newBadges.join(','),
            state.micro.active ? 1 : 0,
            state.micro.kind ?? '',
            state.micro.timedOut ? 1 : 0,
            state.micro.earnedStars,
            getMicroRecordsSignature(state.micro.records),
            this.historyFilter,
            this.customRoomBookmarks.length,
            state.selectedStartCat,
            state.selectedStartTheme,
            state.selectedStartMode,
            getBossAffixSignature(state.selectedAffixes),
            getBossAffixSignature(state.activeAffixes),
            getEndlessTrialSignature(state.endlessTrial),
            state.mode,
            state.victory ? 1 : 0,
            state.pendingUpgradePicks,
            state.arenaTheme,
            this.archiveOpen ? 1 : 0,
            this.archiveTab,
            this.skitFilter,
            this.skitSelectedId ?? '',
            getSkitCodexSignature(state.skitCodex),
            this.movesCat,
            this.movesSelectedId,
            this.wardrobeCat,
            this.exportNotice,
            this.touchMode,
            state.companion.enabled ? 1 : 0,
            state.companion.command,
            state.coop.enabled ? 1 : 0,
            getAccessibilitySignature(this.accessibilitySettings),
            codexSig,
            metaSig,
            modeSig,
            historySig,
            dailySig,
            state.newBossUnlocks.join(','),
            state.newAchievements.join(','),
            state.newTitles.join(','),
            state.newToyboxUnlocks.join(','),
            state.newModeRecord ? 1 : 0,
            state.runCansEarned,
            state.score,
            state.wave,
            state.kills,
            state.perfectDodges,
            state.runStats.dodgeAttempts,
            state.maxCombo,
            state.highScore.bestScore,
            state.highScore.bestWave,
            state.newBestScore ? 1 : 0,
            state.upgradeChoices.join(','),
            state.totalUpgradesTaken,
            Object.values(state.upgrades).join(','),
          ].join('|');

    if (key === this.lastKey) {
      this.syncSkitDom(state);
      return;
    }
    const prevPhase = this.root.dataset.phase;
    if (prevPhase !== state.phase && state.phase !== 'gameover' && state.phase !== 'title') {
      this.exportNotice = '';
      this.exportNoticeKind = '';
    }
    this.lastKey = key;
    this.lastSkitDomSig = '';

    if (state.phase !== 'title') {
      this.stopMovesTimer();
      this.stopSkitCodexTimer();
      this.skitPlaylistActive = false;
    }
    if (state.phase === 'title') {
      this.root.dataset.phase = 'title';
      const bossCount = countDefeatedBosses(state.bossCodex);
      const enemyCount = countDefeatedEnemies(state.meta);
      const achCount = countUnlockedAchievements(state.meta);
      const toyCount = countUnlockedToybox(state.meta);
      const skitCount = countSeenSkits(state.skitCodex, 'all');
      const codexBonus = computeCodexBonuses(state.bossCodex);

      if (this.archiveOpen) {
        if (this.archiveTab === 'skit') {
          this.ensureValidSkitSelection(state, false);
        }
        const bodyHtml =
          this.archiveTab === 'boss'
            ? this.renderBossTab(state)
            : this.archiveTab === 'enemy'
              ? this.renderEnemyTab(state)
              : this.archiveTab === 'moves'
                ? this.renderMovesTab(state)
                : this.archiveTab === 'ach'
                  ? this.renderAchievementsTab(state)
                  : this.archiveTab === 'history'
                    ? this.renderHistoryTab(state)
                    : this.archiveTab === 'wardrobe'
                      ? this.renderWardrobeTab(state)
                      : this.archiveTab === 'toybox'
                        ? this.renderToyboxTab(state)
                        : this.archiveTab === 'skit'
                          ? this.renderSkitCodexTab(state)
                          : this.renderNestTab(state);

        this.phaseSlot.innerHTML = `
          <div class="panel archive-panel">
            <div class="archive-top-header">
              <div class="archive-heading">
                <div class="title-badge">MEOW ARCHIVE · 喵星档案</div>
                <h2 class="modal-title archive-title">图鉴 · 招式 · 成就 · 战绩 · 小窝 · 配饰 · 玩具箱 · 剧情</h2>
              </div>
              <div class="can-wallet" title="累计可用局外猫罐头">
                ${renderCanIconHtml(18)}
                <strong>${state.meta.cans}</strong>
                <span>罐</span>
              </div>
            </div>
            <div class="archive-tabs" role="tablist">
              <button type="button" class="archive-tab ${this.archiveTab === 'boss' ? 'active' : ''}" data-archive-tab="boss">
                Boss (${bossCount}/${BOSS_CODEX_ORDER.length})
              </button>
              <button type="button" class="archive-tab ${this.archiveTab === 'enemy' ? 'active' : ''}" data-archive-tab="enemy">
                敌人 (${enemyCount}/${ENEMY_CODEX_ORDER.length})
              </button>
              <button type="button" class="archive-tab ${this.archiveTab === 'moves' ? 'active' : ''}" data-archive-tab="moves">
                招式百科
              </button>
              <button type="button" class="archive-tab ${this.archiveTab === 'ach' ? 'active' : ''}" data-archive-tab="ach">
                成就 (${achCount}/${ACHIEVEMENT_ORDER.length})
              </button>
              <button type="button" class="archive-tab ${this.archiveTab === 'history' ? 'active' : ''}" data-archive-tab="history">
                战绩 (${state.battleHistory.length}/${MAX_BATTLE_HISTORY})
              </button>
              <button type="button" class="archive-tab ${this.archiveTab === 'nest' ? 'active' : ''}" data-archive-tab="nest">
                小窝皮肤
              </button>
              <button type="button" class="archive-tab ${this.archiveTab === 'wardrobe' ? 'active' : ''}" data-archive-tab="wardrobe">
                配饰称号
              </button>
              <button type="button" class="archive-tab ${this.archiveTab === 'toybox' ? 'active' : ''}" data-archive-tab="toybox">
                玩具箱 (${toyCount}/${TOYBOX_ORDER.length})
              </button>
              <button type="button" class="archive-tab ${this.archiveTab === 'skit' ? 'active' : ''}" data-archive-tab="skit">
                剧情 (${skitCount}/${SKIT_CODEX_ORDER.length})
              </button>
            </div>
            <div class="archive-scroll-body">${bodyHtml}</div>
            <div class="archive-footer">
              <button type="button" class="primary-btn compact-btn" data-action="codex-close">返回选角 [ESC]</button>
            </div>
          </div>
        `;
        if (this.archiveTab === 'moves') {
          this.refreshMovesFrameDom(state);
          this.ensureMovesTimer();
        } else {
          this.stopMovesTimer();
        }
        if (this.archiveTab === 'skit') {
          this.refreshSkitCodexStageDom(state);
          this.ensureSkitCodexTimer();
        } else {
          this.stopSkitCodexTimer();
        }
        return;
      }
      this.stopMovesTimer();
      this.stopSkitCodexTimer();

      const haruPortUrl = this.callbacks.getPortraitPreviewUrl(
        'haru',
        state.meta.equippedHaruSkin,
        state.meta.equippedHaruAccessories,
      );
      const chuyiPortUrl = this.callbacks.getPortraitPreviewUrl(
        'chuyi',
        state.meta.equippedChuyiSkin,
        state.meta.equippedChuyiAccessories,
      );
      const haruSkinName = HARU_SKINS[state.meta.equippedHaruSkin].name;
      const chuyiSkinName = CHUYI_SKINS[state.meta.equippedChuyiSkin].name;
      const titleSnap = this.buildTitleSnapshot(state);
      const totalWins = computeTotalWins(titleSnap);
      const equippedTitleDef = TITLE_DEFS[state.meta.equippedTitle];

      const modeIconsUrl = getModeIconsSheetUrl();
      const modePills = `${GAME_MODE_ORDER.map((id) => {
        const def = GAME_MODE_DEFS[id];
        const active = state.selectedStartMode === id;
        const offsetX = -def.iconIndex * 16;
        return `
          <button
            type="button"
            class="mode-pill mode-${id} ${active ? 'selected' : ''}"
            data-select-mode="${id}"
            aria-pressed="${active ? 'true' : 'false'}"
            title="${def.desc}"
          >
            <span class="mode-icon-sprite" style="background-image:url('${modeIconsUrl}');background-position:${offsetX}px 0;" aria-hidden="true"></span>
            ${def.name}
          </button>
        `;
      }).join('')}
      <button
        type="button"
        class="mode-pill mode-custom-btn"
        data-action="custom-open"
        title="自定义挑战房沙盒：自由勾选起始波次、Boss 组合、词缀与强化词条，支持短码收藏与分享${countUnlockedCustomRoomBadges(state.customRoom.badges) > 0 ? `（已获纪念角标 ${countUnlockedCustomRoomBadges(state.customRoom.badges)}/${CUSTOM_ROOM_BADGE_ORDER.length}）` : ''}"
      >自定义房${(() => {
        const bestBadge = getHighestCustomRoomBadge(state.customRoom.badges);
        return bestBadge
          ? `<span class="cr-mode-badge-wrap">${renderCustomBadgeIconHtml(bestBadge, 14, true)}</span>`
          : '';
      })()}</button>`;
      const selectedModeDef = GAME_MODE_DEFS[state.selectedStartMode];
      const dc = state.dailyConfig;
      const dr = state.dailyRecord;
      const modeRecordText =
        state.selectedStartMode === 'sprint10'
          ? state.modeRecords.bestSprintTime > 0
            ? `最佳 ${formatDuration(state.modeRecords.bestSprintTime)} · ${state.modeRecords.sprint10Clears}次`
            : '10波竞速 · +30罐'
          : state.selectedStartMode === 'boss_rush'
            ? state.modeRecords.bestBossRushTime > 0
              ? `最佳 ${formatDuration(state.modeRecords.bestBossRushTime)} · ${state.modeRecords.bossRushClears}次`
              : '六冠连战 · +75罐'
            : state.selectedStartMode === 'daily'
              ? dr.todayCleared
                ? `今日已通 ${formatDuration(dr.todayBestTime)} · ${dr.todayBestScore}分`
                : dr.todayBestScore > 0
                  ? `今日最高 ${dr.todayBestScore}分 · +35罐`
                  : '固定种子 · +35罐'
              : '无限波次 · 六大Boss';

      const dailyBiasNames = dc.favoredUpgrades.map((uid) => UPGRADE_DEFS[uid].name).join(' / ');
      const dailyEffStreak = getEffectiveDailyStreak(dr, dc.dateKey);
      const dailyExpiring = isDailyStreakExpiring(dr, dc.dateKey);
      const dailyStreakLabel = dailyExpiring
        ? `连签 ${dailyEffStreak} 天 · 待续签`
        : dailyEffStreak > 0
          ? `连签 ${dailyEffStreak} 天 · 最高 ${dr.bestStreak}`
          : dr.bestStreak > 0
            ? `最高连签 ${dr.bestStreak} 天`
            : `偏置 ${dr.clearedBiases.length}/${DAILY_BIAS_PRESETS.length}`;
      const dailyInfoStrip =
        state.selectedStartMode === 'daily'
          ? `
            <div class="daily-info-strip" title="${dc.biasDesc}（加权词条：${dailyBiasNames}；累计每日通关 ${dr.totalDailyClears} 次）">
              <span class="daily-seed-tag">${dc.dateKey} · <strong>${dc.seedCode}</strong></span>
              <span class="daily-bias-pill" style="border-color:${dc.biasAccentColor};color:${dc.biasAccentColor}">偏置：${dc.biasName}</span>
              <span class="daily-boss-tag">场景 ${ARENA_THEMES[dc.startTheme].shortName} · Boss ${getBossShortCode(dc.bossW5)}→${getBossShortCode(dc.bossW10)}</span>
              <span class="daily-streak-pill ${dailyExpiring ? 'expiring' : dailyEffStreak > 0 ? 'active' : ''}">${dailyStreakLabel}</span>
            </div>
          `
          : '';

      const lockTheme = state.selectedStartMode === 'boss_rush' || state.selectedStartMode === 'daily';
      const themePills = ARENA_THEME_ORDER.map((id) => {
        const t = ARENA_THEMES[id];
        const active =
          state.selectedStartMode === 'daily'
            ? dc.startTheme === id
            : state.selectedStartMode === 'boss_rush'
              ? id === 'living'
              : state.selectedStartTheme === id;
        return `
          <button
            type="button"
            class="theme-pill theme-${id} ${active ? 'selected' : ''}"
            data-select-theme="${id}"
            aria-pressed="${active ? 'true' : 'false'}"
            title="${lockTheme ? '当前模式由系统预设场景轮换' : t.desc}"
            ${lockTheme ? 'disabled' : ''}
          >
            <span class="theme-dot" style="background: ${t.accentColor};"></span>
            ${t.name}
          </button>
        `;
      }).join('');
      const codexBtnLabel = codexBonus.dualMastered
        ? `★ 档案 ${enemyCount}/${ENEMY_CODEX_ORDER.length}`
        : `档案图鉴 ${achCount}/${ACHIEVEMENT_ORDER.length}`;

      const affixesUrl = getAffixesSheetUrl();
      const affixMods = computeBossAffixMods(state.selectedAffixes);
      const affixPills = BOSS_AFFIX_ORDER.map((id) => {
        const def = BOSS_AFFIX_DEFS[id];
        const on = state.selectedAffixes.includes(id);
        return `
          <button
            type="button"
            class="affix-pill affix-${id} ${on ? 'selected' : ''}"
            data-toggle-affix="${id}"
            aria-pressed="${on ? 'true' : 'false'}"
            title="${def.desc}"
          >
            <span class="affix-sprite" style="background-image:url('${affixesUrl}');background-position:-${def.iconIndex * 14}px 0;" aria-hidden="true"></span>
            ${def.name}
          </button>
        `;
      }).join('');
      const affixBonusText =
        affixMods.count > 0
          ? `已启 ${affixMods.count}/3 · 分 +${Math.round((affixMods.scoreMult - 1) * 100)}% · Boss +${affixMods.bossCanBonus}罐`
          : '默认标准 · 可叠选增罐加分';

      const et = state.endlessTrial;
      const endlessTrialNote =
        et.tourLoopEnabled && et.dualBossEnabled
          ? '周目I起轮换词缀 · W10+双Boss(×1.35)'
          : et.tourLoopEnabled
            ? 'W1起周目I(疾潮/铁甲/沸腾/鎏金) · W31升II'
            : et.dualBossEnabled
              ? 'W10+每5波双王同屏(72%血·×1.35分)'
              : '满构筑可选 · 零污染独立存档';
      const endlessTrialBar =
        state.selectedStartMode === 'endless'
          ? `
            <div class="endless-trial-bar" role="group" aria-label="无尽守护高难试炼开关">
              <span class="theme-bar-label">试炼</span>
              <div class="trial-pills">
                <button
                  type="button"
                  class="trial-pill trial-tour ${et.tourLoopEnabled ? 'selected' : ''}"
                  data-toggle-trial="tour"
                  aria-pressed="${et.tourLoopEnabled ? 'true' : 'false'}"
                  title="开启后 W1 起激活周目 I，每完成 1 轮 6 主题(30波)升阶至最高周目 V；每 5 波轮换疾潮/铁甲/沸腾/鎏金词缀，享额外积分/罐头/连击维持"
                >巡礼周目</button>
                <button
                  type="button"
                  class="trial-pill trial-dual ${et.dualBossEnabled ? 'selected' : ''}"
                  data-toggle-trial="dual"
                  aria-pressed="${et.dualBossEnabled ? 'true' : 'false'}"
                  title="开启后自 W10 起每 5 波 Boss 战同屏登场两位对角主题 Boss（各自 72% 血 / 88% 伤），先破其一触发孤王怒吼并清弹，整波享 ×1.35 积分"
                >双Boss试炼</button>
              </div>
              <span class="trial-bonus-note ${et.tourLoopEnabled || et.dualBossEnabled ? 'active' : ''}">${endlessTrialNote}</span>
            </div>
          `
          : '';

      const microSummary = getMicroProgressSummary(state.micro.records, state.dailyConfig.dateKey);
      const microIconsUrl = getMicroIconsSheetUrl();
      const microPillText = microSummary.bountyClearedToday
        ? `限时微挑战 · ★${microSummary.totalStars}/${microSummary.maxStars}`
        : `今日悬赏待领 · ★${microSummary.totalStars}/${microSummary.maxStars}`;

      this.phaseSlot.innerHTML = `
        <div class="panel title-panel">
          <div class="title-header">
            <div class="title-badge-row">
              <div class="title-badge">PIXEL CAT BRAWLER · v0.55</div>
              <button
                type="button"
                class="title-rank-pill"
                data-action="wardrobe-open"
                style="border-color:${equippedTitleDef.accentColor};color:${equippedTitleDef.accentColor}"
                title="点击打开双猫配饰叠戴与胜场称号墙"
              >「${equippedTitleDef.name}」· 胜场 ${totalWins}</button>
              <button
                type="button"
                class="title-micro-pill ${microSummary.bountyClearedToday ? 'cleared' : 'pending'}"
                data-action="micro-open"
                title="打开 60–90 秒限时微挑战：Boss 残影速通 & 每日精英悬赏"
              ><span class="micro-icon-sm" style="background-image:url('${microIconsUrl}');background-position:-${microSummary.bountyClearedToday ? 0 : 16}px 0;" aria-hidden="true"></span>${microPillText}</button>
            </div>
            <h1 class="game-title">喵星竞技场</h1>
            <div class="game-subtitle">MEOW ARENA · Haru 与 Chuyi 的昼夜守护战</div>
          </div>
          <div class="cat-select-grid">
            ${renderCatCard('haru', state.selectedStartCat === 'haru', haruPortUrl, haruSkinName)}
            ${renderCatCard('chuyi', state.selectedStartCat === 'chuyi', chuyiPortUrl, chuyiSkinName)}
          </div>
          <div class="mode-select-bar" role="group" aria-label="选择游戏挑战模式">
            <span class="theme-bar-label">模式</span>
            <div class="mode-pills">${modePills}</div>
            <span class="mode-record-note" style="color:${selectedModeDef.accentColor}">${modeRecordText}</span>
          </div>
          <div class="affix-select-bar" role="group" aria-label="选择进阶 Boss 挑战词缀">
            <span class="theme-bar-label">词缀</span>
            <div class="affix-pills">${affixPills}</div>
            <span class="affix-bonus-note ${affixMods.count > 0 ? 'active' : ''}">${affixBonusText}</span>
          </div>
          ${endlessTrialBar}
          ${dailyInfoStrip}
          <div class="theme-select-bar" role="group" aria-label="选择开局场景与档案入口">
            <span class="theme-bar-label">场景</span>
            <div class="theme-pills">${themePills}</div>
            <span class="title-can-pill" title="局外猫罐头">${renderCanIconHtml(14)} <strong>${state.meta.cans}</strong></span>
            <button type="button" class="codex-btn ${codexBonus.dualMastered ? 'mastered' : ''}" data-action="codex-open">
              ${codexBtnLabel}
            </button>
            <button type="button" class="nest-btn" data-action="nest-open">
              小窝换装
            </button>
          </div>
          <div class="title-footer">
            <div class="record-bar">
              <span>最佳得分 <strong>${state.highScore.bestScore}</strong></span>
              <span>最高波次 <strong>${state.highScore.bestWave}</strong></span>
              <span>最高连击 <strong>${state.highScore.bestCombo}</strong></span>
            </div>
            <div class="title-start-actions">
              <button
                type="button"
                class="secondary-btn coop-entry-btn ${state.coop.enabled ? 'on' : ''}"
                data-action="toggle-coop"
                aria-pressed="${state.coop.enabled ? 'true' : 'false'}"
                title="本地双人同屏合作：P1 Haru（WASD/J/L/空格/Q/F）与 P2 Chuyi（↑↓←→/,/./RShift/;//）；满协同槽双按共鸣释放强化合体技"
              >${state.coop.enabled ? '2P合作 开' : '2P 关'}</button>
              <button
                type="button"
                class="secondary-btn companion-entry-btn ${state.companion.enabled ? `on cmd-${state.companion.command}` : ''}"
                data-action="toggle-companion"
                aria-pressed="${state.companion.enabled ? 'true' : 'false'}"
                title="实验开关：让另一只猫咪由智能 AI 实时托管同屏协同作战（局内按 ${formatKeyCode(this.accessibilitySettings.keyBindings.companionCmd)} 切换护主/突袭/风筝）"
              >${state.companion.enabled ? `AI·${COMPANION_COMMAND_DEFS[state.companion.command].shortName}` : 'AI协战 关'}</button>
              <button type="button" class="secondary-btn dojo-entry-btn" data-action="training" title="无伤自由练习三段连招、蓄力重击、完美闪避与双猫合体">招式道场</button>
              <button type="button" class="primary-btn" data-action="start">开始战斗 [ENTER]</button>
            </div>
          </div>
          <div class="controls-hint">
            ${state.coop.enabled ? COOP_TITLE_CONTROLS_HINT : `${formatTitleControlsHint(this.accessibilitySettings.keyBindings)} · 移动端自动启用虚拟摇杆`}
          </div>
        </div>
      `;
      return;
    }

    if (state.phase === 'upgrade') {
      this.root.dataset.phase = 'upgrade';
      const sheetUrl = getUpgradesSheetUrl();
      const picksLeft = Math.max(1, state.pendingUpgradePicks);
      const isRushDouble = state.mode === 'boss_rush' && picksLeft > 1;
      const badgeLabel = isRushDouble
        ? `BOSS ${state.wave} CLEAR · 连战双连强化 (余 ${picksLeft} 项)`
        : state.mode === 'boss_rush'
          ? `BOSS ${state.wave} CLEAR · 战利品三选一`
          : `WAVE ${state.wave} CLEAR · 战利品三选一`;
      const nextWaveDesc = isRushDouble
        ? `先选 1 项，之后再选 1 项迎接第 ${state.wave + 1} 场 Boss`
        : state.mode === 'boss_rush'
          ? `点击卡片或按数字键 1 / 2 / 3 迎接第 ${state.wave + 1}/${BOSS_RUSH_ORDER.length} 场 Boss`
          : `点击卡片或按数字键 1 / 2 / 3 立即前往第 ${state.wave + 1} 波`;
      this.phaseSlot.innerHTML = `
        <div class="panel upgrade-panel">
          <div class="title-header">
            <div class="title-badge">${badgeLabel}</div>
            <h2 class="modal-title">${isRushDouble ? '挑选双连强化词条' : '选择一项猫猫强化'}</h2>
            <p class="modal-desc">${nextWaveDesc}</p>
          </div>
          <div class="upgrade-grid">
            ${state.upgradeChoices
              .map((id, i) => renderUpgradeCard(id, i, state.upgrades, sheetUrl))
              .join('')}
          </div>
          ${renderSynergyStrip(state.upgrades)}
          <div class="skit-strip-host" data-skit-host="upgrade"></div>
        </div>
      `;
      this.syncSkitDom(state);
      return;
    }

    if (state.phase === 'paused') {
      this.root.dataset.phase = 'paused';
      const inDojo = state.training.active;
      const inCustom = state.customRoom.active;
      const pauseTrialText =
        !inDojo && !inCustom && state.mode === 'endless'
          ? formatEndlessTrialSummary(state.endlessTrial)
          : '';
      this.phaseSlot.innerHTML = `
        <div class="panel modal-panel">
          <h2 class="modal-title">${inDojo ? '道场已暂停' : inCustom ? '挑战房已暂停' : '已暂停'}</h2>
          <p class="modal-desc">${
            inDojo
              ? '招式演练不影响最高分、图鉴与成就存档'
              : inCustom
                ? `沙盒短码：${state.customRoom.shareCode} · 零存档污染`
                : pauseTrialText
                  ? `无尽守护 · ${pauseTrialText}`
                  : '休息一下，给两只小猫顺顺毛吧'
          }</p>
          <div class="modal-actions">
            <button type="button" class="primary-btn" data-action="resume">${inDojo ? '继续练习' : '继续战斗'} [${formatKeyCode(this.accessibilitySettings.keyBindings.pause)}]</button>
            ${
              inDojo
                ? `
                  <button type="button" class="secondary-btn" data-action="dojo-sparring">演武弹球：${state.training.sparringEnabled ? '开启中' : '已关闭'}</button>
                  <button type="button" class="secondary-btn" data-action="dojo-refill">自动满能：${state.training.autoRefill ? '开启中' : '已关闭'}</button>
                  <button type="button" class="secondary-btn" data-action="dojo-reset">重置统计与招式</button>
                `
                : ''
            }
            <button type="button" class="secondary-btn" data-action="toggle-coop">双人同屏合作：${state.coop.enabled ? '开启中' : '已关闭'}</button>
            <button type="button" class="secondary-btn" data-action="toggle-companion">AI 伙伴协战：${state.companion.enabled ? '开启中' : '已关闭'}</button>
            ${
              state.companion.enabled
                ? `<div class="pause-tactic-row" role="group" aria-label="切换 AI 伙伴战术">
                    ${COMPANION_COMMAND_ORDER.map((cid) => {
                      const def = COMPANION_COMMAND_DEFS[cid];
                      const sheetUrl = getSpriteUrl('companion_tactics_sheet.png');
                      const selected = state.companion.command === cid;
                      return `<button
                        type="button"
                        class="tactic-chip tactic-${cid} ${selected ? 'selected' : ''}"
                        data-action="set-companion-cmd"
                        data-cmd="${cid}"
                        aria-pressed="${selected ? 'true' : 'false'}"
                        title="${def.name}：${def.desc}"
                      ><span class="tactic-pixel-icon" style="background-image:url('${sheetUrl}');background-position:${-def.iconIndex * 16}px 0;" aria-hidden="true"></span><span>${def.shortName}</span></button>`;
                    }).join('')}
                  </div>`
                : ''
            }
            <button type="button" class="secondary-btn" data-action="settings-open">无障碍与键位设置</button>
            <button type="button" class="secondary-btn" data-action="cycle-touch-modal">触控手柄：${this.touchMode === 'on' ? '强制开启' : this.touchMode === 'off' ? '已关闭' : '自动识别'}</button>
            ${inCustom ? '<button type="button" class="secondary-btn" data-action="custom-open">编辑挑战房配置</button>' : ''}
            ${state.micro.active ? '<button type="button" class="secondary-btn" data-action="micro-open">切换微挑战</button>' : ''}
            ${inDojo ? '' : '<button type="button" class="secondary-btn" data-action="restart">重新开局</button>'}
            <button type="button" class="secondary-btn" data-action="title">${inDojo ? '退出道场' : inCustom ? '退出挑战房' : state.micro.active ? '退出微挑战' : '返回选角'}</button>
          </div>
        </div>
      `;
      return;
    }

    if (state.phase === 'gameover') {
      this.root.dataset.phase = 'gameover';
      const report = buildBattleReport(state);
      const modeDef = GAME_MODE_DEFS[state.mode];
      const upgradesUrl = getUpgradesSheetUrl();
      const haruPortUrl = this.callbacks.getPortraitPreviewUrl(
        'haru',
        state.meta.equippedHaruSkin,
        state.meta.equippedHaruAccessories,
      );
      const chuyiPortUrl = this.callbacks.getPortraitPreviewUrl(
        'chuyi',
        state.meta.equippedChuyiSkin,
        state.meta.equippedChuyiAccessories,
      );
      // 复用历史列表最新条目（若时间戳已填充）或实时构造一份完整快照用于一键导出 PNG
      this.latestReportEntry =
        state.battleHistory.length > 0 &&
        state.battleHistory[0].mode === state.mode &&
        state.battleHistory[0].score === Math.max(0, Math.round(state.score))
          ? state.battleHistory[0]
          : createBattleHistoryEntry(state, report, 0, Date.now());

      const unlockNote =
        state.newBossUnlocks.length > 0
          ? `<div class="unlock-banner">★ 新解锁 Boss 图鉴：${state.newBossUnlocks
              .map((id) => `${BOSS_CODEX_DEFS[id].codeName}（${BOSS_CODEX_DEFS[id].rewardName}）`)
              .join('、')}</div>`
          : '';
      const achNote =
        state.newAchievements.length > 0
          ? `<div class="unlock-banner ach-banner">★ 新达成成就：${state.newAchievements
              .map((id) => `${ACHIEVEMENT_DEFS[id].name} (+${ACHIEVEMENT_DEFS[id].rewardCans}罐)`)
              .join('、')}</div>`
          : '';
      const titleNote =
        state.newTitles.length > 0
          ? `<div class="unlock-banner title-banner">★ 新解锁称号：${state.newTitles
              .map((id) => `「${TITLE_DEFS[id].name}」`)
              .join('、')}（前往配饰称号墙佩戴）</div>`
          : '';
      const toyboxNote =
        state.newToyboxUnlocks.length > 0
          ? `<div class="unlock-banner toybox-banner">★ 新收藏纪念品：${state.newToyboxUnlocks
              .map((id) => `「${TOYBOX_DEFS[id].name}」`)
              .join('、')}（前往玩具箱陈列）</div>`
          : '';
      const recordNote = state.newModeRecord
        ? `<div class="unlock-banner mode-record-banner">★ 刷新「${modeDef.name}」最佳纪录${report.victory ? ` · 用时 ${report.formattedDuration}` : ''}</div>`
        : '';

      const inCustom = state.customRoom.active;
      const inMicro = state.micro.active && state.micro.kind !== null;
      const microDefEnd = inMicro && state.micro.kind ? MICRO_CHALLENGE_DEFS[state.micro.kind] : null;
      const waveProgress = inCustom
        ? state.customRoom.totalBossStages > 0
          ? `${state.customRoom.bossStageIndex + 1}/${state.customRoom.totalBossStages} (W${state.wave})`
          : `W${state.wave}`
        : inMicro
          ? state.micro.kind === 'boss_echo'
            ? state.micro.bossKind ? `${BOSS_CODEX_DEFS[state.micro.bossKind].codeName} 残影` : '残影速通'
            : `${Math.min(state.wave, 2)}/2 波`
          : modeDef.maxWaves > 0
            ? `${Math.min(state.wave, modeDef.maxWaves)}/${modeDef.maxWaves}`
            : `W${state.wave}`;
      const haruBarW = report.totalDamage > 0 ? report.haruSharePct : 50;
      const chuyiBarW = report.totalDamage > 0 ? report.chuyiSharePct : 50;

      const topUpgradeHtml =
        report.topUpgrades.length > 0
          ? report.topUpgrades
              .map(
                (u) => `
                  <div class="report-upg-chip rarity-${u.rarity}" title="${u.name} ×${u.stacks}">
                    <span class="report-upg-sprite" style="background-image:url('${upgradesUrl}');background-position:-${u.iconIndex * 24}px 0;" aria-hidden="true"></span>
                    <span style="color:${u.accentColor}">${u.name}</span>
                    <strong>×${u.stacks}</strong>
                  </div>
                `,
              )
              .join('')
          : '<span class="report-empty-tip">本局尚未习得强化词条</span>';

      const synSummary =
        report.activeSynergies.length > 0
          ? `<div class="summary-synergy-row">羁绊：${report.activeSynergies
              .map((s) => `<span class="summary-syn-pill" style="border-color:${s.accentColor};color:${s.accentColor}">${s.name}</span>`)
              .join('')}</div>`
          : '';

      const headBadge = inCustom
        ? report.victory
          ? '★ SANDBOX CLEAR · 自定义挑战房通关 ★'
          : 'SANDBOX · 自定义挑战房演练'
        : inMicro && microDefEnd
          ? report.victory
            ? `★ MICRO CLEAR · ${microDefEnd.name}达成 ★`
            : state.micro.timedOut
              ? `TIME UP · ${microDefEnd.name}超时`
              : `CHALLENGE OVER · ${microDefEnd.name}`
          : report.victory
            ? `★ VICTORY · ${modeDef.name}通关 ★`
            : state.newBestScore
              ? `★ 新纪录诞生 · ${modeDef.name} ★`
              : `BATTLE OVER · ${modeDef.name}`;
      const headTitle = inCustom
        ? report.victory
          ? '自定义挑战房通关!'
          : '挑战房演练结束'
        : inMicro
          ? report.victory
            ? state.micro.kind === 'boss_echo'
              ? '残影速通达成!'
              : '今日悬赏达成!'
            : state.micro.timedOut
              ? '时限已到 · 差一点!'
              : '微挑战歇业中'
          : report.victory
            ? state.mode === 'boss_rush'
              ? '六冠制霸大凯旋!'
              : state.mode === 'daily'
                ? '每日种子挑战凯旋!'
                : '十波守护大胜利!'
            : '双猫歇业中';
      const microEndBanner =
        inMicro && report.victory
          ? `<div class="unlock-banner micro-end-banner">★ 获评 ${'★'.repeat(state.micro.earnedStars)}${'☆'.repeat(Math.max(0, 3 - state.micro.earnedStars))} · 用时 <strong>${state.runDuration.toFixed(1)}s</strong>${state.micro.microCansEarned > 0 ? ` · 赏罐 <strong>+${state.micro.microCansEarned}</strong>` : ''}${state.micro.newMicroRecord ? ' · 刷新最佳速通!' : ''}</div>`
          : inMicro && state.micro.timedOut
            ? `<div class="unlock-banner micro-timeout-banner">倒计时已归零（时限 ${state.micro.timeLimitSec}s）· 战报已归档至「微挑战」筛选栏</div>`
            : '';
      const customCodeBanner = inCustom
        ? `<div class="unlock-banner custom-room-end-banner">沙盒短码：<strong>${state.customRoom.shareCode}</strong> · ${formatCustomRoomSummary(state.customRoom.config)}（零存档污染） <button type="button" class="mini-action-btn" data-action="copy-active-room-code">复制短码</button> <button type="button" class="mini-action-btn cr-bm-end-btn" data-action="bookmark-active-room">收藏短码</button></div>`
        : '';
      const customNewBadgeBanner =
        inCustom && state.customRoom.newBadges.length > 0
          ? `<div class="unlock-banner cr-new-badge-banner">★ 新获沙盒纪念角标（纯外观 · 0 罐头）：${state.customRoom.newBadges
              .map((bid) => `${renderCustomBadgeIconHtml(bid, 16, true)}<span>${CUSTOM_ROOM_BADGE_DEFS[bid].name}</span>`)
              .join(' ')}</div>`
          : '';
      const endEffStreak = getEffectiveDailyStreak(state.dailyRecord, state.dailyConfig.dateKey);
      const dailyBannerNote = report.dailySeedCode
        ? `<div class="unlock-banner daily-seed-banner">每日种子 <strong>${report.dailySeedCode}</strong> · ${report.dailyBiasName ?? ''} · 连签 <strong>${endEffStreak}</strong> 天（最高 ${state.dailyRecord.bestStreak}）· 偏置 ${state.dailyRecord.clearedBiases.length}/${DAILY_BIAS_PRESETS.length}</div>`
        : '';
      const endAffixes = report.affixes ?? [];
      const endTrialSummary =
        !inCustom && !inMicro && state.mode === 'endless'
          ? formatEndlessTrialSummary(state.endlessTrial)
          : '';
      const affixSummaryHtml =
        endAffixes.length > 0 || endTrialSummary
          ? `<div class="report-affix-row">${
              endAffixes.length > 0
                ? `词缀：${endAffixes
                    .map((aid) => {
                      const ad = BOSS_AFFIX_DEFS[aid];
                      return `<span class="summary-syn-pill" style="border-color:${ad.accentColor};color:${ad.accentColor}">${ad.name}</span>`;
                    })
                    .join('')}`
                : ''
            }${
              endTrialSummary
                ? `<span class="summary-syn-pill" style="border-color:#d99eff;color:#f0d8ff">${endTrialSummary}</span>`
                : ''
            }</div>`
          : '';
      const exportStatusHtml = this.exportNotice
        ? `<div class="export-status-pill kind-${this.exportNoticeKind || 'ok'}">${this.exportNotice}</div>`
        : '';

      this.phaseSlot.innerHTML = `
        <div class="panel report-panel ${report.victory ? 'victory-panel' : ''}">
          <div class="report-header">
            <div class="report-head-left">
              <div class="title-badge ${report.victory ? 'victory-badge' : ''}">${headBadge}</div>
              <h2 class="modal-title report-title">${headTitle}</h2>
            </div>
            <div class="report-rank-box" style="border-color:${report.rankColor}" title="综合战斗评级">
              <span>评级</span>
              <strong style="color:${report.rankColor}">${report.rank}</strong>
            </div>
          </div>
          ${customCodeBanner}
          ${customNewBadgeBanner}
          ${microEndBanner}
          ${inCustom || inMicro ? '' : dailyBannerNote}
          ${inCustom || inMicro ? '' : recordNote}
          ${inCustom || inMicro ? '' : unlockNote}
          ${inCustom || inMicro ? '' : achNote}
          ${inCustom || inMicro ? '' : titleNote}
          ${inCustom || inMicro ? '' : toyboxNote}
          <div class="summary-grid report-kpi-grid">
            <div class="summary-item"><span>本局得分</span><strong>${state.score}</strong></div>
            <div class="summary-item"><span>波次进度</span><strong>${waveProgress}</strong></div>
            <div class="summary-item"><span>战斗用时</span><strong>${report.formattedDuration}</strong></div>
            <div class="summary-item"><span>最高连击</span><strong>${state.maxCombo}${(() => {
              const rDef = getComboRankDef(state.comboStyle.peakRank);
              return rDef ? ` <em style="font-style:normal;font-size:0.78em;color:${rDef.textColor}">${rDef.shortBadge}</em>` : '';
            })()}</strong></div>
          </div>
          <div class="report-share-card">
            <div class="report-cat-side left">
              <img src="${haruPortUrl}" width="64" height="64" alt="Haru" class="report-mini-port" />
              <div class="report-cat-meta">
                <strong>Haru ${report.mvpCat === 'haru' ? '<em class="mvp-tag">MVP</em>' : ''}</strong>
                <span>${report.haruDamage} · ${report.haruSharePct}%</span>
              </div>
            </div>
            <div class="report-share-bar-wrap">
              <div class="report-share-bar" aria-label="双猫伤害占比">
                <span class="share-haru" style="width:${haruBarW}%"></span>
                <span class="share-chuyi" style="width:${chuyiBarW}%"></span>
              </div>
              <small>总输出 ${report.totalDamage}</small>
            </div>
            <div class="report-cat-side right">
              <div class="report-cat-meta">
                <strong>${report.mvpCat === 'chuyi' ? '<em class="mvp-tag">MVP</em> ' : ''}Chuyi</strong>
                <span>${report.chuyiSharePct}% · ${report.chuyiDamage}</span>
              </div>
              <img src="${chuyiPortUrl}" width="64" height="64" alt="Chuyi" class="report-mini-port" />
            </div>
          </div>
          <div class="report-metrics-strip">
            <span>击退 <strong>${state.kills}</strong></span>
            <span>完美闪避率 <strong>${report.perfectDodges}/${report.dodgeAttempts} (${report.perfectDodgeRatePct}%)</strong></span>
            <span>暴击 <strong>${report.crits}</strong></span>
            <span>取消拍 <strong>${state.comboStyle.dashCancelCount}</strong></span>
            <span>最高单击 <strong>${report.maxSingleHit}</strong></span>
            <span>护盾挡伤 <strong>${report.shieldBlocks}</strong></span>
            <span>承伤 <strong>${report.damageTaken}</strong></span>
          </div>
          <div class="report-build-section">
            <div class="report-upg-row">${topUpgradeHtml}</div>
            ${synSummary}
            ${affixSummaryHtml}
          </div>
          <div class="modal-desc summary-cans-row">
            ${
              inCustom
                ? `沙盒演练不计罐头与榜单 · ${ARENA_THEMES[state.arenaTheme].name} · 蓄力 ${report.chargeAttacks} · 合体 ${report.duoUlts}`
                : `${renderCanIconHtml(14)} 本局获得 <strong>+${state.runCansEarned}</strong> 罐头（结余 ${state.meta.cans}）· ${ARENA_THEMES[state.arenaTheme].name} · 蓄力 ${report.chargeAttacks} · 合体 ${report.duoUlts}`
            }
          </div>
          ${exportStatusHtml}
          ${report.victory && !inCustom ? '<div class="skit-strip-host" data-skit-host="victory"></div>' : ''}
          <div class="report-actions">
            <button type="button" class="primary-btn" data-action="restart">${inCustom ? '再次挑战 [ENTER]' : '再来一局 [ENTER]'}</button>
            ${
              inCustom
                ? '<button type="button" class="secondary-btn" data-action="custom-open">调整配置</button>'
                : `<button type="button" class="secondary-btn share-export-btn" data-action="export-report">导出战报 PNG</button>
                   <button type="button" class="secondary-btn polaroid-export-btn" data-action="export-polaroid-report" title="导出 800×960 双猫像素拍立得合照 PNG（同步皮肤、三槽配饰、小窝装扮与胜场称号）">${report.victory ? '凯旋拍立得' : '拍立得合照'}</button>`
            }
            <button type="button" class="secondary-btn" data-action="title">返回选角 / 模式</button>
          </div>
        </div>
      `;
      this.syncSkitDom(state);
      return;
    }

    // playing 态清空主覆盖层，右下角持久音频混音坞独立悬浮不挡视野
    this.root.dataset.phase = 'playing' as GamePhase;
    this.phaseSlot.innerHTML = '';
  }

  /** 增量刷新升级/凯旋面板内的双猫像素对话气泡小剧场（避免打字机重绘整块弹窗） */
  private syncSkitDom(state: GameState): void {
    const host = this.phaseSlot.querySelector<HTMLElement>('.skit-strip-host');
    if (!host) return;
    const hostMode = host.dataset.skitHost ?? '';
    const sig = `${hostMode}|${getSkitDomSignature(state.skit)}`;
    if (sig === this.lastSkitDomSig) return;
    this.lastSkitDomSig = sig;

    const line = getSkitCurrentLine(state.skit);
    if (!line) {
      if (hostMode === 'victory') {
        host.innerHTML = `
          <div class="skit-replay-row">
            <button type="button" class="skit-replay-btn" data-skit-action="replay">重看凯旋双猫小剧场</button>
          </div>
        `;
      } else {
        host.innerHTML = '';
      }
      return;
    }

    const isHaru = line.speaker === 'haru';
    const haruUrl = this.callbacks.getPortraitPreviewUrl(
      'haru',
      state.meta.equippedHaruSkin,
      state.meta.equippedHaruAccessories,
    );
    const chuyiUrl = this.callbacks.getPortraitPreviewUrl(
      'chuyi',
      state.meta.equippedChuyiSkin,
      state.meta.equippedChuyiAccessories,
    );
    const moodTag = getSkitMoodBadge(line.mood).symbol;
    const visibleText = getSkitVisibleText(state.skit);
    const dots = state.skit.lines
      .map((_, i) => `<span class="skit-dot ${i === state.skit.lineIndex ? 'active' : ''}"></span>`)
      .join('');
    const tip = state.skit.visibleChars < line.text.length ? '点击补全' : '点击继续';

    host.innerHTML = `
      <div class="skit-strip speaker-${line.speaker} mode-${hostMode}" data-skit-action="advance" title="点击推进对话或按 X 跳过">
        <div class="skit-portrait ${isHaru ? 'speaking' : 'listening'} cat-haru">
          <img src="${haruUrl}" width="64" height="64" alt="Haru" />
          ${isHaru ? `<span class="skit-mood-chip">${moodTag}</span>` : ''}
        </div>
        <div class="skit-bubble">
          <span class="skit-tail ${isHaru ? 'left' : 'right'}" aria-hidden="true"></span>
          <div class="skit-bubble-top">
            <span class="skit-name-pill">${isHaru ? 'HARU · 银霜' : 'CHUYI · 金鬃'}</span>
            <span class="skit-meta-tip">${tip} · [X]跳过</span>
          </div>
          <div class="skit-line-text">${visibleText}<span class="skit-caret">${state.skit.visibleChars < line.text.length ? '▌' : ''}</span></div>
          <div class="skit-bubble-foot">
            <span class="skit-dots">${dots}</span>
            <button type="button" class="skit-skip-btn" data-skit-action="skip">跳过 ×</button>
          </div>
        </div>
        <div class="skit-portrait ${!isHaru ? 'speaking' : 'listening'} cat-chuyi">
          <img src="${chuyiUrl}" width="64" height="64" alt="Chuyi" />
          ${!isHaru ? `<span class="skit-mood-chip">${moodTag}</span>` : ''}
        </div>
      </div>
    `;
  }

  /**
   * 增量刷新右上角「成就里程碑弹窗」：
   * - 仅在切换条目、动画阶段或排队数改变时重建节点
   * - 停留期间仅就地更新底部倒计时条宽度，零抖动高帧率
   */
  private syncMilestoneToast(state: GameState): void {
    const ms = state.milestoneToasts;
    const item = ms.active;
    const inPlay = state.phase === 'playing';
    this.milestoneSlot.classList.toggle('in-play', inPlay);

    if (!item) {
      if (this.lastMilestoneSig !== 'none') {
        this.lastMilestoneSig = 'none';
        this.milestoneSlot.innerHTML = '';
      }
      return;
    }

    const visual = getMilestoneToastVisual(ms);
    const sig = `${getMilestoneToastSignature(ms)}|${inPlay ? 'p' : 'u'}`;
    if (sig !== this.lastMilestoneSig) {
      this.lastMilestoneSig = sig;
      const sheetUrl = getAchievementsSheetUrl();
      const offsetX = -item.iconIndex * 32;
      const pendingCount = ms.queue.length;
      const headTag = item.milestone
        ? `★ ${item.milestone.label}`
        : item.isPreview
          ? '预览 · 成就达成'
          : '成就达成';
      const rewardHtml = item.isPreview
        ? `<span class="ms-toast-preview">示例 · 点击收起</span>`
        : `<span class="ms-toast-reward">${renderCanIconHtml(12)} +${item.rewardCans}罐</span>`;
      const queueHtml = pendingCount > 0 ? `<span class="ms-toast-queue">+${pendingCount} 待播</span>` : '';
      this.milestoneSlot.innerHTML = `
        <div
          class="milestone-toast rarity-${item.rarity} phase-${visual.phase} ${item.milestone ? 'is-milestone' : ''}"
          role="button"
          tabindex="0"
          style="--ms-accent:${item.accentColor}"
          title="点击立即收起弹窗"
        >
          <div class="ms-toast-icon-box" style="border-color:${item.accentColor}">
            <span
              class="ach-sprite"
              style="background-image:url('${sheetUrl}');background-position:${offsetX}px 0;"
              aria-hidden="true"
            ></span>
          </div>
          <div class="ms-toast-body">
            <div class="ms-toast-top">
              <span class="ms-toast-tag" style="color:${item.accentColor}">${headTag}</span>
              <span class="ms-toast-count">${item.unlockedCount}/${item.totalCount}</span>
            </div>
            <div class="ms-toast-name">${escapeHtml(item.name)}</div>
            <div class="ms-toast-foot">
              ${rewardHtml}
              ${queueHtml}
            </div>
          </div>
          <div class="ms-toast-timer"><span class="ms-toast-timer-fill" style="width:${Math.round(visual.remainingRatio * 100)}%"></span></div>
        </div>
      `;
      return;
    }

    // 同一阶段仅更新底部倒计时条宽度，避免每帧重建 DOM
    const fill = this.milestoneSlot.querySelector<HTMLElement>('.ms-toast-timer-fill');
    if (fill) {
      fill.style.width = `${(visual.remainingRatio * 100).toFixed(1)}%`;
    }
  }
}

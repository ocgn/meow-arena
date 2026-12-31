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
  chooseUpgrade,
  createEmptyInput,
  createGameState,
  equipCatSkin,
  equipNestDecor,
  purchaseCatSkin,
  purchaseNestDecor,
  returnToTitle,
  selectStartCat,
  selectStartTheme,
  startNewGame,
  tickGame,
  togglePause,
} from './game/simulation';
import {
  type ArenaThemeId,
  type BossCodexData,
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  type CatId,
  type HighScoreData,
  type InputState,
  type MetaProgressData,
  type NestDecorId,
  type UpgradeId,
} from './game/types';
import { loadSpriteAssets } from './render/assets';
import { GameRenderer } from './render/renderer';
import { UiOverlay } from './ui/overlay';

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

async function bootstrap(): Promise<void> {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
  const overlayEl = document.getElementById('ui-overlay') as HTMLElement;
  canvas.width = CANVAS_WIDTH;
  canvas.height = CANVAS_HEIGHT;

  // 等待精灵资产全部加载完成
  const assets = await loadSpriteAssets();
  const audio = new RetroAudio();
  const renderer = new GameRenderer(canvas, assets);
  const initialHigh = loadHighScore();
  const initialCodex = loadBossCodex();
  const initialMeta = loadMetaProgress(initialCodex, initialHigh);
  const state = createGameState(initialHigh, (Date.now() & 0xffffffff) | 1, initialCodex, initialMeta);

  let lastSavedBest = state.highScore.bestScore;
  let lastSavedWave = state.highScore.bestWave;
  let lastSavedCombo = state.highScore.bestCombo;
  let lastSavedCodexKills = getCodexTotalKills(state.bossCodex);
  let lastSavedMetaSig = getMetaSignature(state.meta);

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
      onStart: (catId: CatId) => {
        audio.unlock();
        startNewGame(state, catId);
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
        startNewGame(state, state.selectedStartCat);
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
      getPortraitPreviewUrl: (catId: CatId, skinId: string) => renderer.getPortraitUrlForSkin(catId, skinId),
    },
    audio.getSettings(),
  );

  // -------------------- 输入监听 --------------------
  const keys = new Set<string>();
  const pendingInput: InputState = createEmptyInput();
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

  window.addEventListener('keydown', (ev) => {
    audio.unlock();
    const code = ev.code;

    // 阻止方向键、空格、Tab 默认滚动或切换焦点
    if (
      code === 'Space' ||
      code === 'Tab' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      ev.preventDefault();
    }

    if (ev.repeat) return;
    keys.add(code);

    if (code === 'KeyM') {
      audio.toggleMute();
      ui.syncAudioState(audio.getSettings(), audio.getCurrentTrack());
      return;
    }

    if (code === 'KeyB') {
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
      if (code === 'ArrowLeft' || code === 'KeyA') selectStartCat(state, 'haru');
      else if (code === 'ArrowRight' || code === 'KeyD') selectStartCat(state, 'chuyi');
      else if (code === 'Enter' || code === 'Space') startNewGame(state, state.selectedStartCat);
      return;
    }

    if (state.phase === 'upgrade') {
      const idx = code === 'Digit1' ? 0 : code === 'Digit2' ? 1 : code === 'Digit3' ? 2 : -1;
      if (idx >= 0 && state.upgradeChoices[idx]) {
        chooseUpgrade(state, state.upgradeChoices[idx]);
      }
      return;
    }

    if (state.phase === 'gameover') {
      if (code === 'Enter' || code === 'Space' || code === 'KeyR') {
        startNewGame(state, state.selectedStartCat);
      }
      return;
    }

    if (code === 'KeyP' || code === 'Escape') {
      if (code === 'Escape' && ui.isAudioPanelOpen()) {
        ui.closeAudioPanel();
        return;
      }
      togglePause(state);
      return;
    }

    if (state.phase !== 'playing') return;

    if (code === 'KeyJ') pendingInput.attackPressed = true;
    if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyK') {
      pendingInput.dodgePressed = true;
    }
    if (code === 'KeyQ') pendingInput.ultPressed = true;
    if (code === 'KeyE' || code === 'Tab') pendingInput.swapPressed = true;
    if (code === 'KeyF') pendingInput.duoUltPressed = true;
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
      let mx = 0;
      let my = 0;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) mx -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) mx += 1;
      if (keys.has('KeyW') || keys.has('ArrowUp')) my -= 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) my += 1;

      const stepInput: InputState = {
        moveX: mx,
        moveY: my,
        aimX: pendingInput.aimX,
        aimY: pendingInput.aimY,
        hasAim: pendingInput.hasAim,
        attackPressed: pendingInput.attackPressed,
        attackHeld: mouseLeftDown || keys.has('KeyJ'),
        chargeHeld: mouseMiddleDown || keys.has('KeyL') || keys.has('KeyC'),
        dodgePressed: pendingInput.dodgePressed,
        ultPressed: pendingInput.ultPressed,
        swapPressed: pendingInput.swapPressed,
        duoUltPressed: pendingInput.duoUltPressed,
      };
      // 消耗边沿触发位
      pendingInput.attackPressed = false;
      pendingInput.dodgePressed = false;
      pendingInput.ultPressed = false;
      pendingInput.swapPressed = false;
      pendingInput.duoUltPressed = false;

      tickGame(state, stepInput, FIXED_DT);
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

    audio.updateBgm(state);
    audio.playEvents(state.audioEvents);
    renderer.render(state);
    ui.syncAudioState(audio.getSettings(), audio.getCurrentTrack());
    ui.sync(state);
    requestAnimationFrame(frame);
  };

  audio.updateBgm(state);
  ui.syncAudioState(audio.getSettings(), audio.getCurrentTrack());
  ui.sync(state);
  renderer.render(state);
  requestAnimationFrame(frame);
}

void bootstrap();

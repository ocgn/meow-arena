/**
 * 标题/选角、暂停、结算与静音悬浮 UI 管理层
 * 仅在宏观 phase 或选中角色变化时更新 DOM，避免每帧重绘抖动。
 */

import { BGM_TRACKS, type BgmTrackId } from '../audio/bgm-patterns';
import type { AudioSettings } from '../audio/preferences';
import { ARENA_THEME_ORDER, ARENA_THEMES } from '../game/arena';
import { CAT_CONFIGS } from '../game/characters';
import {
  BOSS_CODEX_DEFS,
  BOSS_CODEX_ORDER,
  computeCodexBonuses,
  countDefeatedBosses,
  DUAL_BOSS_REWARD_DESC,
  DUAL_BOSS_REWARD_NAME,
} from '../game/codex';
import type { ArenaThemeId, CatId, GamePhase, GameState, UpgradeId } from '../game/types';
import { UPGRADE_DEFS } from '../game/upgrades';
import { getBossIconUrl, getPortraitUrl, getUpgradesSheetUrl } from '../render/assets';

export interface OverlayCallbacks {
  onSelectCat: (catId: CatId) => void;
  onSelectTheme: (themeId: ArenaThemeId) => void;
  onStart: (catId: CatId) => void;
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
}

/** 渲染 5 格像素属性条 */
function renderStatBar(label: string, value: number, accentClass: string): string {
  let pips = '';
  for (let i = 1; i <= 5; i++) {
    pips += `<span class="stat-pip ${i <= value ? `filled ${accentClass}` : ''}"></span>`;
  }
  return `<div class="stat-row"><span class="stat-label">${label}</span><span class="stat-pips">${pips}</span></div>`;
}

/** 渲染单张主角选角卡片 */
function renderCatCard(catId: CatId, selected: boolean): string {
  const cfg = CAT_CONFIGS[catId];
  const portUrl = getPortraitUrl(catId);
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
        <div class="cat-sub">${cfg.subtitle}</div>
        <div class="stat-grid">
          ${renderStatBar('生命', cfg.stats.hp, catId)}
          ${renderStatBar('攻击', cfg.stats.atk, catId)}
          ${renderStatBar('速度', cfg.stats.spd, catId)}
          ${renderStatBar('射程', cfg.stats.rng, catId)}
        </div>
        <div class="skill-desc"><strong>连招：</strong>${cfg.basicDesc}</div>
        <div class="skill-desc"><strong>大招：</strong>${cfg.ultName}</div>
        <div class="skill-desc"><strong>援护：</strong>${cfg.assistDesc}</div>
      </div>
    </button>
  `;
}

/** 渲染每波结算肉鸽强化卡片 */
function renderUpgradeCard(
  upgradeId: UpgradeId,
  index: number,
  currentStacks: number,
  sheetUrl: string,
): string {
  const def = UPGRADE_DEFS[upgradeId];
  const offsetX = -def.iconIndex * 48;
  return `
    <button
      type="button"
      class="upgrade-card rarity-${def.rarity}"
      data-choose-upgrade="${def.id}"
    >
      <div class="upgrade-top-row">
        <span class="upgrade-key">[${index + 1}]</span>
        <span class="upgrade-cat">${def.category}</span>
        ${def.rarity === 'rare' ? '<span class="upgrade-rare">稀有</span>' : ''}
      </div>
      <div class="upgrade-icon-frame" style="border-color: ${def.accentColor}">
        <span
          class="upgrade-icon-sprite"
          style="background-image: url('${sheetUrl}'); background-position: ${offsetX}px 0;"
          aria-hidden="true"
        ></span>
      </div>
      <div class="upgrade-name" style="color: ${def.accentColor}">${def.name}</div>
      <div class="upgrade-desc">${def.desc}</div>
      <div class="upgrade-stack">层数 ${currentStacks}/${def.maxStacks} → <strong>${currentStacks + 1}/${def.maxStacks}</strong></div>
    </button>
  `;
}

export class UiOverlay {
  private readonly root: HTMLElement;
  private readonly phaseSlot: HTMLElement;
  private readonly audioDock: HTMLElement;
  private readonly callbacks: OverlayCallbacks;
  private lastKey = '';
  private audioSettings: AudioSettings;
  private currentTrack: BgmTrackId = 'title';
  private audioPanelOpen = false;
  private codexOpen = false;

  // 持久音频控制节点引用（避免拖动滑块时重建失焦）
  private readonly audioPanelEl: HTMLElement;
  private readonly trackLabelEl: HTMLElement;
  private readonly bgmToggleBtn: HTMLButtonElement;
  private readonly sfxToggleBtn: HTMLButtonElement;
  private readonly bgmSlider: HTMLInputElement;
  private readonly sfxSlider: HTMLInputElement;
  private readonly bgmPctEl: HTMLElement;
  private readonly sfxPctEl: HTMLElement;
  private readonly mixerBtn: HTMLButtonElement;
  private readonly muteBtn: HTMLButtonElement;

  constructor(
    root: HTMLElement,
    callbacks: OverlayCallbacks,
    initialAudio: AudioSettings,
  ) {
    this.root = root;
    this.callbacks = callbacks;
    this.audioSettings = { ...initialAudio };

    // 分离主阶段覆盖层与右下角持久音频混音坞，保证拖动滑块与切屏互不干扰
    this.root.innerHTML = '';
    this.phaseSlot = document.createElement('div');
    this.phaseSlot.className = 'phase-slot';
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
        <div class="audio-panel-hint">M 总静音 · B 开关BGM</div>
      </div>
      <div class="audio-bar">
        <button type="button" class="audio-bar-btn mixer-btn" data-audio-action="toggle-panel" title="音量与音轨设置">
          ♫ 音轨
        </button>
        <button type="button" class="audio-bar-btn mute-btn" data-audio-action="toggle-mute" title="静音/开启全部声音 (M)"></button>
      </div>
    `;
    this.root.appendChild(this.phaseSlot);
    this.root.appendChild(this.audioDock);

    this.audioPanelEl = this.audioDock.querySelector('.audio-panel') as HTMLElement;
    this.trackLabelEl = this.audioDock.querySelector('.audio-track-name') as HTMLElement;
    this.bgmToggleBtn = this.audioDock.querySelector('[data-audio-action="toggle-bgm"]') as HTMLButtonElement;
    this.sfxToggleBtn = this.audioDock.querySelector('[data-audio-action="toggle-sfx"]') as HTMLButtonElement;
    this.bgmSlider = this.audioDock.querySelector('[data-audio-slider="bgm"]') as HTMLInputElement;
    this.sfxSlider = this.audioDock.querySelector('[data-audio-slider="sfx"]') as HTMLInputElement;
    this.bgmPctEl = this.audioDock.querySelector('[data-audio-pct="bgm"]') as HTMLElement;
    this.sfxPctEl = this.audioDock.querySelector('[data-audio-pct="sfx"]') as HTMLElement;
    this.mixerBtn = this.audioDock.querySelector('[data-audio-action="toggle-panel"]') as HTMLButtonElement;
    this.muteBtn = this.audioDock.querySelector('[data-audio-action="toggle-mute"]') as HTMLButtonElement;

    this.refreshAudioDock();

    // 音频混音坞独立事件监听（避免冒泡触发 canvas 或其他按钮）
    this.audioDock.addEventListener('mousedown', (ev) => ev.stopPropagation());
    this.audioDock.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const target = ev.target as HTMLElement | null;
      const btn = target?.closest<HTMLElement>('[data-audio-action]');
      if (!btn) return;
      const action = btn.dataset.audioAction;
      if (action === 'toggle-panel') {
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

      const upgradeBtn = target.closest<HTMLElement>('[data-choose-upgrade]');
      if (upgradeBtn) {
        const upgradeId = upgradeBtn.dataset.chooseUpgrade as UpgradeId;
        this.callbacks.onChooseUpgrade(upgradeId);
        return;
      }

      const actionBtn = target.closest<HTMLElement>('[data-action]');
      if (!actionBtn) return;
      const action = actionBtn.dataset.action;
      if (action === 'start') {
        const active = this.phaseSlot.querySelector<HTMLElement>('.cat-card.selected')?.dataset.selectCat as CatId | undefined;
        this.callbacks.onStart(active ?? 'haru');
      } else if (action === 'resume') {
        this.callbacks.onResume();
      } else if (action === 'restart') {
        this.callbacks.onRestart();
      } else if (action === 'title') {
        this.callbacks.onReturnTitle();
      } else if (action === 'codex-open') {
        this.codexOpen = true;
        this.lastKey = '';
      } else if (action === 'codex-close') {
        this.codexOpen = false;
        this.lastKey = '';
      }
    });
  }

  /** 是否正打开 Boss 图鉴弹窗 */
  public isCodexOpen(): boolean {
    return this.codexOpen;
  }

  /** 关闭 Boss 图鉴弹窗 */
  public closeCodex(): void {
    if (this.codexOpen) {
      this.codexOpen = false;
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

  /** 局部刷新右下角持久音频混音坞 DOM */
  private refreshAudioDock(): void {
    const s = this.audioSettings;
    this.audioPanelEl.hidden = !this.audioPanelOpen;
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
  }

  /** 根据游戏状态按需更新覆盖层 */
  public sync(state: GameState): void {
    const codexSig = BOSS_CODEX_ORDER.map((id) => {
      const e = state.bossCodex[id];
      return `${e.defeated ? 1 : 0}:${e.kills}:${e.firstWave}`;
    }).join(',');
    const key =
      state.phase === 'playing'
        ? 'playing'
        : [
            state.phase,
            state.selectedStartCat,
            state.selectedStartTheme,
            state.arenaTheme,
            this.codexOpen ? 1 : 0,
            codexSig,
            state.newBossUnlocks.join(','),
            state.score,
            state.wave,
            state.kills,
            state.perfectDodges,
            state.maxCombo,
            state.highScore.bestScore,
            state.highScore.bestWave,
            state.newBestScore ? 1 : 0,
            state.upgradeChoices.join(','),
            state.totalUpgradesTaken,
          ].join('|');

    if (key === this.lastKey) return;
    this.lastKey = key;

    if (state.phase === 'title') {
      this.root.dataset.phase = 'title';
      const unlockedCount = countDefeatedBosses(state.bossCodex);
      const codexBonus = computeCodexBonuses(state.bossCodex);
      if (this.codexOpen) {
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
        this.phaseSlot.innerHTML = `
          <div class="panel codex-panel">
            <div class="title-header">
              <div class="title-badge">BOSS CODEX · ${unlockedCount}/${BOSS_CODEX_ORDER.length}</div>
              <h2 class="modal-title">强敌图鉴与永久奖励</h2>
              <p class="modal-desc">击败每 5 波交替登场的强敌 Boss，永久解锁双猫开局徽章增益</p>
            </div>
            <div class="codex-list">${cardsHtml}</div>
            <div class="codex-mastery ${codexBonus.dualMastered ? 'active' : ''}">
              <strong>${DUAL_BOSS_REWARD_NAME}（${unlockedCount}/${BOSS_CODEX_ORDER.length}）</strong>：${DUAL_BOSS_REWARD_DESC}
              <em>${codexBonus.dualMastered ? '已生效' : '待达成'}</em>
            </div>
            <div class="modal-actions">
              <button type="button" class="primary-btn" data-action="codex-close">返回选角 [ESC]</button>
            </div>
          </div>
        `;
        return;
      }
      const themePills = ARENA_THEME_ORDER.map((id) => {
        const t = ARENA_THEMES[id];
        const active = state.selectedStartTheme === id;
        return `
          <button
            type="button"
            class="theme-pill theme-${id} ${active ? 'selected' : ''}"
            data-select-theme="${id}"
            aria-pressed="${active ? 'true' : 'false'}"
            title="${t.desc}"
          >
            <span class="theme-dot" style="background: ${t.accentColor};"></span>
            ${t.name}
          </button>
        `;
      }).join('');
      const codexBtnLabel = codexBonus.dualMastered
        ? `★ Boss 图鉴 ${unlockedCount}/${BOSS_CODEX_ORDER.length}`
        : `Boss 图鉴 ${unlockedCount}/${BOSS_CODEX_ORDER.length}`;
      this.phaseSlot.innerHTML = `
        <div class="panel title-panel">
          <div class="title-header">
            <div class="title-badge">PIXEL CAT BRAWLER · v0.9</div>
            <h1 class="game-title">喵星竞技场</h1>
            <div class="game-subtitle">MEOW ARENA · Haru 与 Chuyi 的昼夜守护战</div>
          </div>
          <div class="cat-select-grid">
            ${renderCatCard('haru', state.selectedStartCat === 'haru')}
            ${renderCatCard('chuyi', state.selectedStartCat === 'chuyi')}
          </div>
          <div class="theme-select-bar" role="group" aria-label="选择开局场景">
            <span class="theme-bar-label">开局场景</span>
            <div class="theme-pills">${themePills}</div>
            <button type="button" class="codex-btn ${codexBonus.dualMastered ? 'mastered' : ''}" data-action="codex-open">
              ${codexBtnLabel}
            </button>
          </div>
          <div class="title-footer">
            <div class="record-bar">
              <span>最佳得分 <strong>${state.highScore.bestScore}</strong></span>
              <span>最高波次 <strong>${state.highScore.bestWave}</strong></span>
              <span>最高连击 <strong>${state.highScore.bestCombo}</strong></span>
            </div>
            <button type="button" class="primary-btn" data-action="start">开始战斗 [ENTER]</button>
          </div>
          <div class="controls-hint">
            WASD/方向键 移动 · 左键/J 连招 · L/C/中键 蓄力 · 空格/右键 闪避 · Q 大招 · E/Tab 切换 · F 合体 · B 开关BGM · M 总静音
          </div>
        </div>
      `;
      return;
    }

    if (state.phase === 'upgrade') {
      this.root.dataset.phase = 'upgrade';
      const sheetUrl = getUpgradesSheetUrl();
      this.phaseSlot.innerHTML = `
        <div class="panel upgrade-panel">
          <div class="title-header">
            <div class="title-badge">WAVE ${state.wave} CLEAR · 战利品三选一</div>
            <h2 class="modal-title">选择一项猫猫强化</h2>
            <p class="modal-desc">点击卡片或按数字键 1 / 2 / 3 立即前往第 ${state.wave + 1} 波</p>
          </div>
          <div class="upgrade-grid">
            ${state.upgradeChoices
              .map((id, i) => renderUpgradeCard(id, i, state.upgrades[id] ?? 0, sheetUrl))
              .join('')}
          </div>
        </div>
      `;
      return;
    }

    if (state.phase === 'paused') {
      this.root.dataset.phase = 'paused';
      this.phaseSlot.innerHTML = `
        <div class="panel modal-panel">
          <h2 class="modal-title">已暂停</h2>
          <p class="modal-desc">休息一下，给两只小猫顺顺毛吧</p>
          <div class="modal-actions">
            <button type="button" class="primary-btn" data-action="resume">继续战斗 [P]</button>
            <button type="button" class="secondary-btn" data-action="restart">重新开局</button>
            <button type="button" class="secondary-btn" data-action="title">返回选角</button>
          </div>
        </div>
      `;
      return;
    }

    if (state.phase === 'gameover') {
      this.root.dataset.phase = 'gameover';
      const unlockNote =
        state.newBossUnlocks.length > 0
          ? `<div class="unlock-banner">★ 新解锁 Boss 图鉴：${state.newBossUnlocks
              .map((id) => `${BOSS_CODEX_DEFS[id].codeName}（${BOSS_CODEX_DEFS[id].rewardName}）`)
              .join('、')}</div>`
          : '';
      this.phaseSlot.innerHTML = `
        <div class="panel modal-panel">
          <div class="title-badge">${state.newBestScore ? '★ 新纪录诞生 ★' : 'BATTLE OVER'}</div>
          <h2 class="modal-title">双猫歇业中</h2>
          ${unlockNote}
          <div class="summary-grid">
            <div class="summary-item"><span>本局得分</span><strong>${state.score}</strong></div>
            <div class="summary-item"><span>抵达波次</span><strong>${state.wave}</strong></div>
            <div class="summary-item"><span>击退敌人</span><strong>${state.kills}</strong></div>
            <div class="summary-item"><span>最高连击</span><strong>${state.maxCombo}</strong></div>
          </div>
          <div class="modal-desc">完美闪避 ${state.perfectDodges} 次 · 抵达${ARENA_THEMES[state.arenaTheme].name}</div>
          <div class="modal-actions">
            <button type="button" class="primary-btn" data-action="restart">再来一局 [ENTER]</button>
            <button type="button" class="secondary-btn" data-action="title">切换主角</button>
          </div>
        </div>
      `;
      return;
    }

    // playing 态清空主覆盖层，右下角持久音频混音坞独立悬浮不挡视野
    this.root.dataset.phase = 'playing' as GamePhase;
    this.phaseSlot.innerHTML = '';
  }
}

/**
 * 标题/选角、暂停、结算与静音悬浮 UI 管理层
 * 仅在宏观 phase 或选中角色变化时更新 DOM，避免每帧重绘抖动。
 */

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
  private readonly callbacks: OverlayCallbacks;
  private lastKey = '';
  private muted: boolean;
  private codexOpen = false;

  constructor(root: HTMLElement, callbacks: OverlayCallbacks, initialMuted: boolean) {
    this.root = root;
    this.callbacks = callbacks;
    this.muted = initialMuted;

    // 统一事件委托
    this.root.addEventListener('click', (ev) => {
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
        const active = this.root.querySelector<HTMLElement>('.cat-card.selected')?.dataset.selectCat as CatId | undefined;
        this.callbacks.onStart(active ?? 'haru');
      } else if (action === 'resume') {
        this.callbacks.onResume();
      } else if (action === 'restart') {
        this.callbacks.onRestart();
      } else if (action === 'title') {
        this.callbacks.onReturnTitle();
      } else if (action === 'mute') {
        this.muted = this.callbacks.onToggleMute();
        this.lastKey = '';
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

  /** 同步静音图标状态 */
  public setMuted(muted: boolean): void {
    if (this.muted !== muted) {
      this.muted = muted;
      this.lastKey = '';
    }
  }

  /** 根据游戏状态按需更新覆盖层 */
  public sync(state: GameState): void {
    const codexSig = BOSS_CODEX_ORDER.map((id) => {
      const e = state.bossCodex[id];
      return `${e.defeated ? 1 : 0}:${e.kills}:${e.firstWave}`;
    }).join(',');
    const key =
      state.phase === 'playing'
        ? `playing|${this.muted ? 1 : 0}`
        : [
            state.phase,
            state.selectedStartCat,
            state.selectedStartTheme,
            state.arenaTheme,
            this.muted ? 1 : 0,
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

    const muteBtn = `
      <button type="button" class="mute-btn" data-action="mute" title="静音/开启音效 (M)">
        ${this.muted ? '🔇 静音' : '🔊 音效'}
      </button>
    `;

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
        this.root.innerHTML = `
          ${muteBtn}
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
      this.root.innerHTML = `
        ${muteBtn}
        <div class="panel title-panel">
          <div class="title-header">
            <div class="title-badge">PIXEL CAT BRAWLER · v0.8</div>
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
            WASD/方向键 移动 · 左键/J 连招 · L/C/中键 蓄力 · 空格/右键 闪避(完美闪避) · Q 大招 · E/Tab 切换 · F 合体 · 每 5 波双 Boss 轮战
          </div>
        </div>
      `;
      return;
    }

    if (state.phase === 'upgrade') {
      this.root.dataset.phase = 'upgrade';
      const sheetUrl = getUpgradesSheetUrl();
      this.root.innerHTML = `
        ${muteBtn}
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
      this.root.innerHTML = `
        ${muteBtn}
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
      this.root.innerHTML = `
        ${muteBtn}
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

    // playing 态仅保留极轻量静音按钮，完全不挡战斗视线
    this.root.dataset.phase = 'playing' as GamePhase;
    this.root.innerHTML = muteBtn;
  }
}

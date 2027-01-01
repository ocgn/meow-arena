/**
 * 移动端触控虚拟摇杆与像素风技能按钮控制器
 * - 支持多指独立 PointerId 追踪（左拇指摇杆移动 + 右拇指同时按住蓄力/普攻/闪避/大招）
 * - 自动处理 pointercancel / lostpointercapture / blur / 切屏，杜绝粘键卡输入
 * - 复用像素图标精灵表 touch_icons_sheet.png、duo_emblem.png 与实时换色伙伴头像
 */

import {
  CHARGE_MAX_TIME,
  CHARGE_TIER1_TIME,
  getPartnerCat,
} from '../game/characters';
import { computeVirtualStickVector } from '../game/touch';
import type { CatId, GameState } from '../game/types';
import { getSpriteUrl, getTouchIconsSheetUrl } from '../render/assets';

/** 触控输入实时快照 */
export interface TouchInputSnapshot {
  moveX: number;
  moveY: number;
  attackHeld: boolean;
  chargeHeld: boolean;
  attackPressed: boolean;
  dodgePressed: boolean;
  ultPressed: boolean;
  swapPressed: boolean;
  duoUltPressed: boolean;
  /** 本帧是否存在任何有效触控操作（用于启用自动瞄准） */
  anyActive: boolean;
}

export interface TouchControlsCallbacks {
  onUnlockAudio: () => void;
  onPause: () => void;
  getPortraitPreviewUrl: (
    catId: CatId,
    skinId: string,
    accessories?: import('../game/types').EquippedAccessories | null,
  ) => string;
}

type HoldOrTapAction = 'attack' | 'charge' | 'dodge' | 'ult' | 'swap' | 'duo' | 'pause';

/** 可选轻触震动反馈（不支持设备静默忽略） */
function triggerHaptic(ms: number): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(ms);
    }
  } catch {
    // 忽略浏览器权限或环境限制
  }
}

export class TouchControls {
  private readonly root: HTMLElement;
  private readonly stickZone: HTMLElement;
  private readonly stickBase: HTMLElement;
  private readonly stickKnob: HTMLElement;
  private readonly pauseBtn: HTMLButtonElement;
  private readonly attackBtn: HTMLButtonElement;
  private readonly chargeBtn: HTMLButtonElement;
  private readonly dodgeBtn: HTMLButtonElement;
  private readonly ultBtn: HTMLButtonElement;
  private readonly swapBtn: HTMLButtonElement;
  private readonly duoBtn: HTMLButtonElement;

  private readonly attackLabelEl: HTMLElement;
  private readonly chargeLabelEl: HTMLElement;
  private readonly dodgeCdEl: HTMLElement;
  private readonly ultFillEl: HTMLElement;
  private readonly swapPortraitEl: HTMLImageElement;
  private readonly swapCdEl: HTMLElement;
  private readonly duoFillEl: HTMLElement;
  private readonly duoLabelEl: HTMLElement;

  private readonly callbacks: TouchControlsCallbacks;

  private visible = false;
  private stickPointerId: number | null = null;
  private stickMoveX = 0;
  private stickMoveY = 0;

  private readonly activePointers: Record<HoldOrTapAction, Set<number>> = {
    attack: new Set(),
    charge: new Set(),
    dodge: new Set(),
    ult: new Set(),
    swap: new Set(),
    duo: new Set(),
    pause: new Set(),
  };

  private pendingAttackPressed = false;
  private pendingDodgePressed = false;
  private pendingUltPressed = false;
  private pendingSwapPressed = false;
  private pendingDuoPressed = false;
  private lastTouchSig = '';
  private lastSwapPortKey = '';

  constructor(container: HTMLElement, callbacks: TouchControlsCallbacks) {
    this.callbacks = callbacks;
    const iconUrl = getTouchIconsSheetUrl();
    const duoUrl = getSpriteUrl('duo_emblem.png');

    this.root = document.createElement('div');
    this.root.className = 'touch-deck';
    this.root.hidden = true;
    this.root.setAttribute('aria-label', '移动端虚拟触控手柄');
    this.root.innerHTML = `
      <div class="touch-left">
        <div class="touch-stick-zone" role="application" aria-label="移动虚拟摇杆">
          <div class="touch-stick-base">
            <span class="stick-arrow arrow-up" aria-hidden="true"></span>
            <span class="stick-arrow arrow-down" aria-hidden="true"></span>
            <span class="stick-arrow arrow-left" aria-hidden="true"></span>
            <span class="stick-arrow arrow-right" aria-hidden="true"></span>
            <div class="touch-stick-knob"></div>
          </div>
        </div>
      </div>

      <div class="touch-portrait-tip" aria-hidden="true">左摇杆移动 · 右侧出招 · 横屏视野更佳</div>

      <div class="touch-right">
        <div class="touch-utility-row">
          <button type="button" class="touch-btn touch-btn-duo" data-touch-btn="duo" aria-label="双猫合体连携技">
            <span class="touch-fill" data-role="duo-fill"></span>
            <img src="${duoUrl}" width="24" height="24" alt="" class="touch-duo-img" />
            <span class="touch-btn-label" data-role="duo-label">合体</span>
          </button>
          <button type="button" class="touch-btn touch-btn-swap" data-touch-btn="swap" aria-label="切换援护猫咪">
            <img src="" width="64" height="64" alt="" class="touch-swap-img" data-role="swap-img" />
            <span class="touch-cd-badge" data-role="swap-cd">换猫</span>
          </button>
          <button type="button" class="touch-btn touch-btn-pause" data-touch-btn="pause" aria-label="暂停游戏">
            <span class="touch-sprite touch-sprite-sm" style="background-image:url('${iconUrl}');background-position:-64px 0;" aria-hidden="true"></span>
            <span class="touch-btn-label">暂停</span>
          </button>
        </div>

        <div class="touch-action-cluster">
          <button type="button" class="touch-btn touch-btn-ult" data-touch-btn="ult" aria-label="释放专属大招">
            <span class="touch-fill" data-role="ult-fill"></span>
            <span class="touch-sprite" style="background-image:url('${iconUrl}');background-position:-96px 0;" aria-hidden="true"></span>
            <span class="touch-btn-label">大招</span>
          </button>
          <button type="button" class="touch-btn touch-btn-charge" data-touch-btn="charge" aria-label="按住蓄力重击">
            <span class="touch-sprite" style="background-image:url('${iconUrl}');background-position:-32px 0;" aria-hidden="true"></span>
            <span class="touch-btn-label" data-role="charge-label">蓄力</span>
          </button>
          <button type="button" class="touch-btn touch-btn-dodge" data-touch-btn="dodge" aria-label="闪避冲刺">
            <span class="touch-sprite" style="background-image:url('${iconUrl}');background-position:-64px 0;" aria-hidden="true"></span>
            <span class="touch-btn-label" data-role="dodge-cd">闪避</span>
          </button>
          <button type="button" class="touch-btn touch-btn-attack" data-touch-btn="attack" aria-label="连招挥爪攻击">
            <span class="touch-sprite touch-sprite-xl" style="background-image:url('${iconUrl}');background-position:0 0;" aria-hidden="true"></span>
            <span class="touch-btn-label" data-role="attack-label">攻击</span>
          </button>
        </div>
      </div>
    `;

    container.appendChild(this.root);

    this.stickZone = this.root.querySelector('.touch-stick-zone') as HTMLElement;
    this.stickBase = this.root.querySelector('.touch-stick-base') as HTMLElement;
    this.stickKnob = this.root.querySelector('.touch-stick-knob') as HTMLElement;
    this.pauseBtn = this.root.querySelector('[data-touch-btn="pause"]') as HTMLButtonElement;
    this.attackBtn = this.root.querySelector('[data-touch-btn="attack"]') as HTMLButtonElement;
    this.chargeBtn = this.root.querySelector('[data-touch-btn="charge"]') as HTMLButtonElement;
    this.dodgeBtn = this.root.querySelector('[data-touch-btn="dodge"]') as HTMLButtonElement;
    this.ultBtn = this.root.querySelector('[data-touch-btn="ult"]') as HTMLButtonElement;
    this.swapBtn = this.root.querySelector('[data-touch-btn="swap"]') as HTMLButtonElement;
    this.duoBtn = this.root.querySelector('[data-touch-btn="duo"]') as HTMLButtonElement;

    this.attackLabelEl = this.root.querySelector('[data-role="attack-label"]') as HTMLElement;
    this.chargeLabelEl = this.root.querySelector('[data-role="charge-label"]') as HTMLElement;
    this.dodgeCdEl = this.root.querySelector('[data-role="dodge-cd"]') as HTMLElement;
    this.ultFillEl = this.root.querySelector('[data-role="ult-fill"]') as HTMLElement;
    this.swapPortraitEl = this.root.querySelector('[data-role="swap-img"]') as HTMLImageElement;
    this.swapCdEl = this.root.querySelector('[data-role="swap-cd"]') as HTMLElement;
    this.duoFillEl = this.root.querySelector('[data-role="duo-fill"]') as HTMLElement;
    this.duoLabelEl = this.root.querySelector('[data-role="duo-label"]') as HTMLElement;

    // 阻止长按菜单与点击冒泡影响画布鼠标瞄准
    this.root.addEventListener('contextmenu', (ev) => ev.preventDefault());
    this.root.addEventListener('mousedown', (ev) => ev.stopPropagation());

    this.bindStickEvents();
    this.bindActionButton(this.attackBtn, 'attack', 8);
    this.bindActionButton(this.chargeBtn, 'charge', 10);
    this.bindActionButton(this.dodgeBtn, 'dodge', 12);
    this.bindActionButton(this.ultBtn, 'ult', 18);
    this.bindActionButton(this.swapBtn, 'swap', 12);
    this.bindActionButton(this.duoBtn, 'duo', 22);
    this.bindActionButton(this.pauseBtn, 'pause', 8);

    window.addEventListener('blur', () => this.releaseAll());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.releaseAll();
    });
  }

  /** 绑定左摇杆多指指针事件 */
  private bindStickEvents(): void {
    const updateStick = (ev: PointerEvent): void => {
      const rect = this.stickBase.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const maxRadius = Math.max(24, rect.width * 0.36);
      const res = computeVirtualStickVector(cx, cy, ev.clientX, ev.clientY, maxRadius, 0.16);
      this.stickMoveX = res.moveX;
      this.stickMoveY = res.moveY;
      this.stickKnob.style.transform = `translate(${res.knobX.toFixed(1)}px, ${res.knobY.toFixed(1)}px)`;
      this.stickBase.classList.toggle('active', res.active);
    };

    const endStick = (ev: PointerEvent): void => {
      if (this.stickPointerId !== ev.pointerId) return;
      this.stickPointerId = null;
      this.stickMoveX = 0;
      this.stickMoveY = 0;
      this.stickKnob.style.transform = 'translate(0px, 0px)';
      this.stickBase.classList.remove('active');
    };

    this.stickZone.addEventListener('pointerdown', (ev) => {
      if (!this.visible) return;
      if (this.stickPointerId !== null) return;
      ev.preventDefault();
      ev.stopPropagation();
      this.callbacks.onUnlockAudio();
      this.stickPointerId = ev.pointerId;
      try {
        this.stickZone.setPointerCapture(ev.pointerId);
      } catch {
        // 忽略合成事件不支持 capture 的情况
      }
      updateStick(ev);
    });

    this.stickZone.addEventListener('pointermove', (ev) => {
      if (this.stickPointerId !== ev.pointerId) return;
      ev.preventDefault();
      ev.stopPropagation();
      updateStick(ev);
    });

    this.stickZone.addEventListener('pointerup', endStick);
    this.stickZone.addEventListener('pointercancel', endStick);
    this.stickZone.addEventListener('lostpointercapture', endStick);
  }

  /** 绑定单个触控技能按钮（独立 PointerId 追踪支持多指连按） */
  private bindActionButton(btn: HTMLButtonElement, action: HoldOrTapAction, hapticMs: number): void {
    const pointers = this.activePointers[action];

    const releasePointer = (ev: PointerEvent): void => {
      if (!pointers.delete(ev.pointerId)) return;
      btn.classList.toggle('pressed', pointers.size > 0);
    };

    btn.addEventListener('pointerdown', (ev) => {
      if (!this.visible) return;
      ev.preventDefault();
      ev.stopPropagation();
      this.callbacks.onUnlockAudio();

      const wasEmpty = pointers.size === 0;
      pointers.add(ev.pointerId);
      btn.classList.add('pressed');
      try {
        btn.setPointerCapture(ev.pointerId);
      } catch {
        // 忽略合成事件不支持 capture 的情况
      }

      if (!wasEmpty) return;
      if (action === 'attack') {
        this.pendingAttackPressed = true;
        triggerHaptic(hapticMs);
      } else if (action === 'dodge') {
        this.pendingDodgePressed = true;
        triggerHaptic(hapticMs);
      } else if (action === 'ult') {
        this.pendingUltPressed = true;
        triggerHaptic(hapticMs);
      } else if (action === 'swap') {
        this.pendingSwapPressed = true;
        triggerHaptic(hapticMs);
      } else if (action === 'duo') {
        this.pendingDuoPressed = true;
        triggerHaptic(hapticMs);
      } else if (action === 'pause') {
        triggerHaptic(hapticMs);
        this.releaseAll();
        this.callbacks.onPause();
      }
    });

    btn.addEventListener('pointerup', releasePointer);
    btn.addEventListener('pointercancel', releasePointer);
    btn.addEventListener('lostpointercapture', releasePointer);
  }

  /** 清空全部触控状态，防止暂停或切屏时出现粘键 */
  public releaseAll(): void {
    this.stickPointerId = null;
    this.stickMoveX = 0;
    this.stickMoveY = 0;
    this.stickKnob.style.transform = 'translate(0px, 0px)';
    this.stickBase.classList.remove('active');

    (Object.keys(this.activePointers) as HoldOrTapAction[]).forEach((key) => {
      this.activePointers[key].clear();
    });
    this.attackBtn.classList.remove('pressed');
    this.chargeBtn.classList.remove('pressed');
    this.dodgeBtn.classList.remove('pressed');
    this.ultBtn.classList.remove('pressed');
    this.swapBtn.classList.remove('pressed');
    this.duoBtn.classList.remove('pressed');
    this.pauseBtn.classList.remove('pressed');

    this.pendingAttackPressed = false;
    this.pendingDodgePressed = false;
    this.pendingUltPressed = false;
    this.pendingSwapPressed = false;
    this.pendingDuoPressed = false;
  }

  /** 消费并读取当前模拟步的触控输入快照 */
  public consumeInput(): TouchInputSnapshot {
    const attackHeld = this.activePointers.attack.size > 0;
    const chargeHeld = this.activePointers.charge.size > 0;
    const snap: TouchInputSnapshot = {
      moveX: this.stickMoveX,
      moveY: this.stickMoveY,
      attackHeld,
      chargeHeld,
      attackPressed: this.pendingAttackPressed,
      dodgePressed: this.pendingDodgePressed,
      ultPressed: this.pendingUltPressed,
      swapPressed: this.pendingSwapPressed,
      duoUltPressed: this.pendingDuoPressed,
      anyActive:
        Math.abs(this.stickMoveX) > 0.01 ||
        Math.abs(this.stickMoveY) > 0.01 ||
        attackHeld ||
        chargeHeld ||
        this.pendingAttackPressed ||
        this.pendingDodgePressed ||
        this.pendingUltPressed ||
        this.pendingSwapPressed ||
        this.pendingDuoPressed,
    };
    this.pendingAttackPressed = false;
    this.pendingDodgePressed = false;
    this.pendingUltPressed = false;
    this.pendingSwapPressed = false;
    this.pendingDuoPressed = false;
    return snap;
  }

  /** 根据游戏状态同步触控显隐与各技能按钮实时充能/冷却状态 */
  public sync(state: GameState, shouldShow: boolean): void {
    if (this.visible !== shouldShow) {
      this.visible = shouldShow;
      this.root.hidden = !shouldShow;
      if (!shouldShow) {
        this.releaseAll();
        return;
      }
      this.lastTouchSig = '';
    }
    if (!shouldShow) return;

    const p = state.player;
    const activeVital = p.roster[p.activeCat];
    const partnerCat = getPartnerCat(p.activeCat);
    const partnerVital = p.roster[partnerCat];
    const partnerSkin = partnerCat === 'haru' ? state.meta.equippedHaruSkin : state.meta.equippedChuyiSkin;

    const ultPct = Math.round(Math.max(0, Math.min(1, activeVital.energy / activeVital.maxEnergy)) * 100);
    const ultReady = ultPct >= 100;
    const duoPct = Math.round(Math.max(0, Math.min(1, p.synergy / p.maxSynergy)) * 100);
    const duoReady = duoPct >= 100;
    const duoRevive = partnerVital.fainted;
    const dodgeReady = p.dodgeCooldown <= 0.01;
    const dodgeCdText = dodgeReady ? '闪避' : `${p.dodgeCooldown.toFixed(1)}s`;
    const swapReady = !partnerVital.fainted && p.swapCooldown <= 0.01;
    const swapText = partnerVital.fainted ? 'KO' : p.swapCooldown > 0.01 ? `${Math.ceil(p.swapCooldown)}s` : '换猫';
    const chargeTier = p.chargeActive
      ? p.chargeTimer >= CHARGE_MAX_TIME
        ? 2
        : p.chargeTimer >= CHARGE_TIER1_TIME
          ? 1
          : 0
      : 0;
    const counterReady = p.counterChargeTimer > 0;

    const partnerAcc =
      partnerCat === 'haru' ? state.meta.equippedHaruAccessories : state.meta.equippedChuyiAccessories;
    const portKey = `${partnerCat}:${partnerSkin}:${partnerAcc.head ?? '-'}:${partnerAcc.neck ?? '-'}:${partnerAcc.face ?? '-'}`;
    if (portKey !== this.lastSwapPortKey) {
      this.lastSwapPortKey = portKey;
      this.swapPortraitEl.src = this.callbacks.getPortraitPreviewUrl(partnerCat, partnerSkin, partnerAcc);
    }

    const sig = [
      p.activeCat,
      partnerCat,
      ultPct,
      ultReady ? 1 : 0,
      duoPct,
      duoReady ? 1 : 0,
      duoRevive ? 1 : 0,
      dodgeCdText,
      swapText,
      swapReady ? 1 : 0,
      p.chargeActive ? 1 : 0,
      chargeTier,
      counterReady ? 1 : 0,
    ].join('|');

    if (sig === this.lastTouchSig) return;
    this.lastTouchSig = sig;

    this.root.dataset.cat = p.activeCat;

    // 攻击按钮（完美闪避反击窗口高亮提示）
    this.attackBtn.classList.toggle('counter-ready', counterReady);
    this.attackLabelEl.textContent = counterReady ? '反击!' : '攻击';

    // 蓄力按钮（按住显示聚气档位）
    this.chargeBtn.classList.toggle('charging', p.chargeActive);
    this.chargeBtn.classList.toggle('tier-1', chargeTier === 1);
    this.chargeBtn.classList.toggle('tier-2', chargeTier === 2);
    this.chargeLabelEl.textContent = !p.chargeActive
      ? '蓄力'
      : chargeTier === 2
        ? '满阶!'
        : chargeTier === 1
          ? '一阶'
          : '聚气';

    // 闪避按钮冷却状态
    this.dodgeBtn.classList.toggle('cooldown', !dodgeReady);
    this.dodgeCdEl.textContent = dodgeCdText;

    // 大招能量条与就绪闪烁
    this.ultBtn.classList.toggle('ready', ultReady);
    this.ultFillEl.style.height = `${ultPct}%`;

    // 换猫按钮冷却与倒下态
    this.swapBtn.classList.toggle('cooldown', !swapReady);
    this.swapBtn.classList.toggle('fainted', partnerVital.fainted);
    this.swapCdEl.textContent = swapText;

    // 合体/唤醒按钮协同条与就绪闪烁
    this.duoBtn.classList.toggle('ready', duoReady);
    this.duoBtn.classList.toggle('revive-mode', duoReady && duoRevive);
    this.duoFillEl.style.height = `${duoPct}%`;
    this.duoLabelEl.textContent = duoRevive ? '唤醒' : '合体';
  }
}

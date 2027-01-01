/**
 * 《喵星竞技场（Meow Arena）》本地双人同屏合作模式纯逻辑模块（v0.26）
 *
 * 严格保持零 DOM / Canvas 依赖，供模拟层、渲染层、入口层与 Vitest 测试共用：
 * - P1 固定操控银渐层英短 Haru（WASD + J/L/Space/Q/F）
 * - P2 固定操控金棕虎斑长毛 Chuyi（方向键 + ,/./RShift/;/ / 及小键盘 1/2/3/4/0）
 * - 支持双人「合体共鸣双按判定」（满协同槽时双猫在窗口期内各自按下合体键，按收尾猫触发强化版破甲阵/狮吼潮）
 * - 支持倒下队友靠近读条拉起（1.5s 贴身唤醒至 40% HP）与波次过关自动归队
 */

import type { CatId, CoopState, InputState } from './types';

/** localStorage 本地双人合作模式偏好键名 */
export const COOP_STORAGE_KEY = 'meow-arena-coop-v1';

/** 双人合体共鸣双按判定时间窗（秒） */
export const COOP_RESONANCE_WINDOW = 0.65;

/** 双人共鸣成功触发时的额外伤害倍率奖励 */
export const COOP_DUO_DAMAGE_MULT = 1.18;

/** 双人模式敌人生命值轻量协同缩放（不改单人平衡曲线） */
export const COOP_ENEMY_HP_MULT = 1.28;

/** 倒下队友靠近拉起所需半径（像素）与持续时间（秒） */
export const COOP_REVIVE_RADIUS = 26;
export const COOP_REVIVE_TIME = 1.5;

/** 靠近拉起与波次结束归队的生命值比例 */
export const COOP_REVIVE_HP_RATIO = 0.4;
export const COOP_WAVE_REVIVE_HP_RATIO = 0.45;

/** 归一化 localStorage 中读取的双人模式开关 */
export function normalizeCoopEnabled(raw: unknown): boolean {
  return raw === true || raw === '1' || raw === 'true';
}

/** 创建初始双人合作模式状态（默认关闭，确保单人/AI 模式零漂移） */
export function createInitialCoopState(enabled = false): CoopState {
  return {
    enabled,
    active: false,
    p1PressTimer: 0,
    p2PressTimer: 0,
    reviveProgress: 0,
    reviveTarget: null,
  };
}

/** P2（Chuyi）专用按键映射表（同时兼容笔记本主键盘与台式机小键盘） */
export const P2_KEY_MAP = {
  moveUp: ['ArrowUp'],
  moveDown: ['ArrowDown'],
  moveLeft: ['ArrowLeft'],
  moveRight: ['ArrowRight'],
  attack: ['Comma', 'Numpad1'],
  charge: ['Period', 'Numpad2'],
  dodge: ['ShiftRight', 'Numpad3', 'NumpadEnter'],
  ult: ['Semicolon', 'Numpad4', 'Enter'],
  duoUlt: ['Slash', 'Numpad0', 'Quote'],
} as const;

/** 创建空 P2 输入快照 */
export function createEmptyP2Input(): InputState {
  return {
    moveX: 0,
    moveY: 0,
    aimX: 0,
    aimY: 0,
    hasAim: false,
    attackPressed: false,
    attackHeld: false,
    chargeHeld: false,
    dodgePressed: false,
    ultPressed: false,
    swapPressed: false,
    duoUltPressed: false,
  };
}

/** P1（Haru）双人模式紧凑操作提示文本 */
export const COOP_HUD_CONTROLS_LINE =
  'P1 Haru: WASD移动 J连招 L蓄力 空格闪避 Q大招 F合体 | P2 Chuyi: ↑↓←→移动 ,连招 .蓄力 RShift闪避 ;大招 /合体';

/** 双人模式标题页操作提示文本 */
export const COOP_TITLE_CONTROLS_HINT =
  'P1 Haru: WASD / J连招 / L蓄力 / 空格 / Q / F合体 · P2 Chuyi: ↑↓←→ / ,连招 / .蓄力 / RShift / ; / /合体（兼容小键盘）';

/** 判断按键码是否属于 P2 的任意动作键（用于阻止默认行为与事件分发） */
export function isP2ControlCode(code: string): boolean {
  for (const list of Object.values(P2_KEY_MAP)) {
    if ((list as readonly string[]).includes(code)) return true;
  }
  return false;
}

/** 推进双按共鸣判定计时器（窗口到期自动复位） */
export function tickDuoResonance(coop: CoopState, dt: number): void {
  if (coop.p1PressTimer > 0) coop.p1PressTimer = Math.max(0, coop.p1PressTimer - dt);
  if (coop.p2PressTimer > 0) coop.p2PressTimer = Math.max(0, coop.p2PressTimer - dt);
}

/** 清空双按共鸣待命状态 */
export function clearDuoResonance(coop: CoopState): void {
  coop.p1PressTimer = 0;
  coop.p2PressTimer = 0;
}

export type DuoResonanceResult = 'triggered' | 'waiting_p2' | 'waiting_p1' | 'revive_single' | 'blocked';

/**
 * 提交单侧合体共鸣按键判定：
 * - 若有任意一方倒下（绝境唤醒模式），存活方单按即可直接触发「羁绊唤醒」
 * - 若双方均存活，则一方先按开启 0.65s 待命窗口，另一方在窗口内按下即触发强化双人合体技
 */
export function submitDuoResonancePress(
  coop: CoopState,
  who: 'p1' | 'p2',
  synergyReady: boolean,
  anyFainted: boolean,
): DuoResonanceResult {
  if (!synergyReady) return 'blocked';
  if (anyFainted) {
    clearDuoResonance(coop);
    return 'revive_single';
  }
  if (who === 'p1') {
    if (coop.p2PressTimer > 0) {
      clearDuoResonance(coop);
      return 'triggered';
    }
    coop.p1PressTimer = COOP_RESONANCE_WINDOW;
    return 'waiting_p2';
  }
  if (coop.p1PressTimer > 0) {
    clearDuoResonance(coop);
    return 'triggered';
  }
  coop.p2PressTimer = COOP_RESONANCE_WINDOW;
  return 'waiting_p1';
}

/** 计算靠近倒下队友时的读条拉起进度 */
export function stepCoopProximityRevive(
  coop: CoopState,
  targetCat: CatId | null,
  distToDowned: number,
  dt: number,
): boolean {
  if (!targetCat || distToDowned > COOP_REVIVE_RADIUS) {
    coop.reviveTarget = null;
    coop.reviveProgress = Math.max(0, coop.reviveProgress - dt * 1.4);
    return false;
  }
  if (coop.reviveTarget !== targetCat) {
    coop.reviveTarget = targetCat;
    coop.reviveProgress = 0;
  }
  coop.reviveProgress = Math.min(1, coop.reviveProgress + dt / COOP_REVIVE_TIME);
  if (coop.reviveProgress >= 1) {
    coop.reviveProgress = 0;
    coop.reviveTarget = null;
    return true;
  }
  return false;
}

/**
 * 无障碍与操作手感设置模块（屏震强度、减少闪烁、高对比度预警描边与可自定义键位映射）
 * 严格保持零 DOM / Canvas 依赖，便于 Vitest 单元测试直接验证边界与冲突互换逻辑。
 */

/** 无障碍与键位设置 localStorage 持久化键名 */
export const ACCESSIBILITY_STORAGE_KEY = 'meow-arena-accessibility-v1';

/** 支持自定义主绑定键的游戏动作枚举 */
export type BindableAction =
  | 'moveUp'
  | 'moveDown'
  | 'moveLeft'
  | 'moveRight'
  | 'attack'
  | 'charge'
  | 'dodge'
  | 'ult'
  | 'swap'
  | 'duoUlt'
  | 'companionCmd'
  | 'pause'
  | 'toggleBgm'
  | 'toggleMute';

/** 键位分组 */
export type ActionGroup = 'move' | 'combat' | 'system';

/** 单个动作主绑定键映射表 */
export type KeyBindings = Record<BindableAction, string>;

/** 动作元数据定义 */
export interface BindableActionDef {
  id: BindableAction;
  label: string;
  shortLabel: string;
  group: ActionGroup;
  defaultCode: string;
  /** 未被其他动作设为主键时可共存的内置辅助键 */
  fallbackCodes: readonly string[];
}

/** 持久化无障碍与键位配置结构 */
export interface AccessibilitySettings {
  /** 屏幕震动强度（0..1，0 表示完全关闭屏震） */
  shakeIntensity: number;
  /** 减少闪烁模式（关闭高频闪白、隐身频闪、强脉冲与高反差幕布闪光） */
  reduceFlash: boolean;
  /** 高对比度预警描边模式（为敌方预警轨/圈/扇形与弹幕叠加深黑明黄双描边） */
  highContrastTelegraph: boolean;
  /** 可选实时 DPS 小浮窗（默认关闭；开启后在画布右下角显示滚动秒伤与双猫分项） */
  showDpsOverlay: boolean;
  /** 双猫像素对话气泡小剧场（默认开启；开场/Boss 击败/凯旋弹出可跳过对话气泡） */
  showSkits: boolean;
  /** 自定义主键位映射 */
  keyBindings: KeyBindings;
}

/** 屏震偏移结果 */
export interface ShakeOffset {
  x: number;
  y: number;
}

/** 绑定按键返回结果 */
export interface BindKeyResult {
  bindings: KeyBindings;
  /** 若目标键已被另一动作占为主键，则记录被互换的动作 ID */
  swappedWith: BindableAction | null;
  /** 是否实际发生了变更 */
  changed: boolean;
  /** 若被系统拒绝绑定，则给出原因 */
  error?: string;
}

/** 界面展示顺序 */
export const BINDABLE_ACTION_ORDER: readonly BindableAction[] = [
  'moveUp',
  'moveDown',
  'moveLeft',
  'moveRight',
  'attack',
  'charge',
  'dodge',
  'ult',
  'swap',
  'duoUlt',
  'companionCmd',
  'pause',
  'toggleBgm',
  'toggleMute',
] as const;

/** 各动作中文名称、分组、默认主键与兼容辅助键 */
export const BINDABLE_ACTION_DEFS: Record<BindableAction, BindableActionDef> = {
  moveUp: {
    id: 'moveUp',
    label: '向上移动',
    shortLabel: '上',
    group: 'move',
    defaultCode: 'KeyW',
    fallbackCodes: ['ArrowUp'],
  },
  moveDown: {
    id: 'moveDown',
    label: '向下移动',
    shortLabel: '下',
    group: 'move',
    defaultCode: 'KeyS',
    fallbackCodes: ['ArrowDown'],
  },
  moveLeft: {
    id: 'moveLeft',
    label: '向左移动',
    shortLabel: '左',
    group: 'move',
    defaultCode: 'KeyA',
    fallbackCodes: ['ArrowLeft'],
  },
  moveRight: {
    id: 'moveRight',
    label: '向右移动',
    shortLabel: '右',
    group: 'move',
    defaultCode: 'KeyD',
    fallbackCodes: ['ArrowRight'],
  },
  attack: {
    id: 'attack',
    label: '连招挥爪',
    shortLabel: '连招',
    group: 'combat',
    defaultCode: 'KeyJ',
    fallbackCodes: [],
  },
  charge: {
    id: 'charge',
    label: '蓄力重击',
    shortLabel: '蓄力',
    group: 'combat',
    defaultCode: 'KeyL',
    fallbackCodes: ['KeyC'],
  },
  dodge: {
    id: 'dodge',
    label: '闪避冲刺',
    shortLabel: '闪避',
    group: 'combat',
    defaultCode: 'Space',
    fallbackCodes: ['ShiftLeft', 'ShiftRight', 'KeyK'],
  },
  ult: {
    id: 'ult',
    label: '专属大招',
    shortLabel: '大招',
    group: 'combat',
    defaultCode: 'KeyQ',
    fallbackCodes: [],
  },
  swap: {
    id: 'swap',
    label: '切换援护',
    shortLabel: '切换',
    group: 'combat',
    defaultCode: 'KeyE',
    fallbackCodes: ['Tab'],
  },
  duoUlt: {
    id: 'duoUlt',
    label: '双猫合体',
    shortLabel: '合体',
    group: 'combat',
    defaultCode: 'KeyF',
    fallbackCodes: [],
  },
  companionCmd: {
    id: 'companionCmd',
    label: '伙伴战术',
    shortLabel: '战术',
    group: 'combat',
    defaultCode: 'KeyG',
    fallbackCodes: ['Digit4'],
  },
  pause: {
    id: 'pause',
    label: '暂停游戏',
    shortLabel: '暂停',
    group: 'system',
    defaultCode: 'KeyP',
    fallbackCodes: [],
  },
  toggleBgm: {
    id: 'toggleBgm',
    label: '开关音乐',
    shortLabel: '关乐',
    group: 'system',
    defaultCode: 'KeyB',
    fallbackCodes: [],
  },
  toggleMute: {
    id: 'toggleMute',
    label: '总静音',
    shortLabel: '静音',
    group: 'system',
    defaultCode: 'KeyM',
    fallbackCodes: [],
  },
};

/** 禁止重绑为游戏动作的系统保留键 */
const RESERVED_CODES = new Set<string>([
  'Escape',
  'MetaLeft',
  'MetaRight',
  'OSLeft',
  'OSRight',
  'F1',
  'F2',
  'F3',
  'F4',
  'F5',
  'F6',
  'F7',
  'F8',
  'F9',
  'F10',
  'F11',
  'F12',
  'ContextMenu',
  'CapsLock',
  'NumLock',
  'ScrollLock',
]);

/** 特殊键位可读短名称映射 */
const SPECIAL_KEY_LABELS: Record<string, string> = {
  Space: '空格',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
  ShiftLeft: 'LShift',
  ShiftRight: 'RShift',
  ControlLeft: 'LCtrl',
  ControlRight: 'RCtrl',
  AltLeft: 'LAlt',
  AltRight: 'RAlt',
  Tab: 'Tab',
  Enter: '回车',
  Backspace: '退格',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Slash: '/',
  Backquote: '`',
};

/** 默认主键位表 */
export const DEFAULT_KEY_BINDINGS: KeyBindings = {
  moveUp: BINDABLE_ACTION_DEFS.moveUp.defaultCode,
  moveDown: BINDABLE_ACTION_DEFS.moveDown.defaultCode,
  moveLeft: BINDABLE_ACTION_DEFS.moveLeft.defaultCode,
  moveRight: BINDABLE_ACTION_DEFS.moveRight.defaultCode,
  attack: BINDABLE_ACTION_DEFS.attack.defaultCode,
  charge: BINDABLE_ACTION_DEFS.charge.defaultCode,
  dodge: BINDABLE_ACTION_DEFS.dodge.defaultCode,
  ult: BINDABLE_ACTION_DEFS.ult.defaultCode,
  swap: BINDABLE_ACTION_DEFS.swap.defaultCode,
  duoUlt: BINDABLE_ACTION_DEFS.duoUlt.defaultCode,
  companionCmd: BINDABLE_ACTION_DEFS.companionCmd.defaultCode,
  pause: BINDABLE_ACTION_DEFS.pause.defaultCode,
  toggleBgm: BINDABLE_ACTION_DEFS.toggleBgm.defaultCode,
  toggleMute: BINDABLE_ACTION_DEFS.toggleMute.defaultCode,
};

/** 默认无障碍与手感配置 */
export const DEFAULT_ACCESSIBILITY_SETTINGS: AccessibilitySettings = {
  shakeIntensity: 1,
  reduceFlash: false,
  highContrastTelegraph: false,
  showDpsOverlay: false,
  showSkits: true,
  keyBindings: { ...DEFAULT_KEY_BINDINGS },
};

/** 创建默认配置深拷贝 */
export function createDefaultAccessibilitySettings(): AccessibilitySettings {
  return {
    shakeIntensity: DEFAULT_ACCESSIBILITY_SETTINGS.shakeIntensity,
    reduceFlash: DEFAULT_ACCESSIBILITY_SETTINGS.reduceFlash,
    highContrastTelegraph: DEFAULT_ACCESSIBILITY_SETTINGS.highContrastTelegraph,
    showDpsOverlay: DEFAULT_ACCESSIBILITY_SETTINGS.showDpsOverlay,
    showSkits: DEFAULT_ACCESSIBILITY_SETTINGS.showSkits,
    keyBindings: { ...DEFAULT_KEY_BINDINGS },
  };
}

/** 钳制屏震强度至 [0, 1] 并按 5% 精度对齐 */
export function clampShakeIntensity(value: unknown, fallback = 1): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  const clamped = Math.max(0, Math.min(1, value));
  return Math.round(clamped * 20) / 20;
}

/** 校验某个 KeyboardEvent.code 字符串是否允许作为绑定主键 */
export function isValidKeyCode(code: unknown): code is string {
  if (typeof code !== 'string') return false;
  const trimmed = code.trim();
  if (!trimmed || trimmed.length > 24) return false;
  if (RESERVED_CODES.has(trimmed)) return false;
  return /^[A-Za-z0-9]+$/.test(trimmed);
}

/** 归一化键位映射，剔除非法值并修复重复主键冲突 */
export function normalizeKeyBindings(raw: Partial<KeyBindings> | null | undefined): KeyBindings {
  const result: KeyBindings = { ...DEFAULT_KEY_BINDINGS };
  const used = new Set<string>();

  // 第一轮：优先采用合法且未冲突的存档主键
  for (const action of BINDABLE_ACTION_ORDER) {
    const candidate = raw?.[action];
    if (isValidKeyCode(candidate) && !used.has(candidate)) {
      result[action] = candidate;
      used.add(candidate);
    } else {
      result[action] = '';
    }
  }

  // 第二轮：缺失或冲突的动作优先回退自身默认主键
  for (const action of BINDABLE_ACTION_ORDER) {
    if (result[action]) continue;
    const defCode = DEFAULT_KEY_BINDINGS[action];
    if (!used.has(defCode)) {
      result[action] = defCode;
      used.add(defCode);
    }
  }

  // 第三轮：极端冲突场景（如玩家把某默认键挪走后旧存档损坏）按默认键池顺序补齐空槽
  if (BINDABLE_ACTION_ORDER.some((action) => !result[action])) {
    const fallbackPool = BINDABLE_ACTION_ORDER.map((action) => DEFAULT_KEY_BINDINGS[action]);
    for (const action of BINDABLE_ACTION_ORDER) {
      if (result[action]) continue;
      const freeCode = fallbackPool.find((code) => !used.has(code));
      if (freeCode) {
        result[action] = freeCode;
        used.add(freeCode);
      } else {
        result[action] = DEFAULT_KEY_BINDINGS[action];
      }
    }
  }

  return result;
}

/** 归一化完整无障碍配置（兼容缺失字段与异常数据） */
export function normalizeAccessibilitySettings(
  raw: Partial<AccessibilitySettings> | null | undefined,
): AccessibilitySettings {
  if (!raw || typeof raw !== 'object') {
    return createDefaultAccessibilitySettings();
  }
  return {
    shakeIntensity: clampShakeIntensity(raw.shakeIntensity, DEFAULT_ACCESSIBILITY_SETTINGS.shakeIntensity),
    reduceFlash: typeof raw.reduceFlash === 'boolean' ? raw.reduceFlash : false,
    highContrastTelegraph:
      typeof raw.highContrastTelegraph === 'boolean' ? raw.highContrastTelegraph : false,
    showDpsOverlay: typeof raw.showDpsOverlay === 'boolean' ? raw.showDpsOverlay : false,
    showSkits: typeof raw.showSkits === 'boolean' ? raw.showSkits : true,
    keyBindings: normalizeKeyBindings(raw.keyBindings),
  };
}

/** 为指定动作重绑主键；若新键已被另一动作占用则自动互换 */
export function bindActionKey(
  current: KeyBindings,
  action: BindableAction,
  newCode: string,
): BindKeyResult {
  if (!isValidKeyCode(newCode)) {
    return {
      bindings: { ...current },
      swappedWith: null,
      changed: false,
      error: RESERVED_CODES.has(newCode)
        ? '该按键为系统保留键，请换一个按键'
        : '暂不支持绑定该按键',
    };
  }

  const next: KeyBindings = { ...current };
  const oldCode = next[action];
  if (oldCode === newCode) {
    return { bindings: next, swappedWith: null, changed: false };
  }

  // 检查是否与其它动作的主键冲突，冲突则自动互换保证零死锁
  let swappedWith: BindableAction | null = null;
  for (const other of BINDABLE_ACTION_ORDER) {
    if (other !== action && next[other] === newCode) {
      swappedWith = other;
      next[other] = oldCode;
      break;
    }
  }
  next[action] = newCode;

  return {
    bindings: next,
    swappedWith,
    changed: true,
  };
}

/** 返回某动作当前生效的全部按键码（主键 + 未被其他动作占为主键的辅助键） */
export function getEffectiveKeyCodes(bindings: KeyBindings, action: BindableAction): string[] {
  const claimedPrimaries = new Set<string>(
    BINDABLE_ACTION_ORDER.filter((id) => id !== action).map((id) => bindings[id]),
  );
  const codes = [bindings[action]];
  for (const fb of BINDABLE_ACTION_DEFS[action].fallbackCodes) {
    if (!claimedPrimaries.has(fb) && !codes.includes(fb)) {
      codes.push(fb);
    }
  }
  return codes;
}

/** 判断单次按下的按键码是否匹配指定动作 */
export function codeMatchesAction(
  bindings: KeyBindings,
  code: string,
  action: BindableAction,
): boolean {
  return getEffectiveKeyCodes(bindings, action).includes(code);
}

/** 判断当前按住键集合中是否命中指定动作 */
export function isAnyActionKeyHeld(
  bindings: KeyBindings,
  heldCodes: ReadonlySet<string>,
  action: BindableAction,
): boolean {
  for (const code of getEffectiveKeyCodes(bindings, action)) {
    if (heldCodes.has(code)) return true;
  }
  return false;
}

/** 将 KeyboardEvent.code 格式化为紧凑中文/英文键帽名 */
export function formatKeyCode(code: string): string {
  if (SPECIAL_KEY_LABELS[code]) return SPECIAL_KEY_LABELS[code];
  if (code.startsWith('Key') && code.length === 4) return code.slice(3).toUpperCase();
  if (code.startsWith('Digit') && code.length === 6) return code.slice(5);
  if (code.startsWith('Numpad')) return `N${code.slice(6)}`;
  return code;
}

/** 计算应用屏震强度倍率后的整数像素震动偏移 */
export function computeShakeOffset(
  time: number,
  shakeTimer: number,
  shakeMagnitude: number,
  shakeIntensity: number,
): ShakeOffset {
  const factor = clampShakeIntensity(shakeIntensity, 1);
  if (shakeTimer <= 0 || shakeMagnitude <= 0 || factor <= 0) {
    return { x: 0, y: 0 };
  }
  const m = shakeMagnitude * factor;
  return {
    x: Math.round((Math.sin(time * 95) * 0.7 + Math.cos(time * 130) * 0.3) * m) || 0,
    y: Math.round((Math.cos(time * 110) * 0.7 + Math.sin(time * 80) * 0.3) * m) || 0,
  };
}

/** 判断按键码是否为游戏默认键位（用于保持干净紧凑的键帽提示） */
export function isDefaultKeyBindings(bindings: KeyBindings): boolean {
  return BINDABLE_ACTION_ORDER.every((action) => bindings[action] === DEFAULT_KEY_BINDINGS[action]);
}

/** 动态生成画布底部紧凑键位提示文本 */
export function formatHudControlsLine(bindings: KeyBindings): string {
  const move = `${formatKeyCode(bindings.moveUp)}${formatKeyCode(bindings.moveLeft)}${formatKeyCode(bindings.moveDown)}${formatKeyCode(bindings.moveRight)}`;
  const atk = formatKeyCode(bindings.attack);
  const charge = formatKeyCode(bindings.charge);
  const dodge = formatKeyCode(bindings.dodge);
  const ult = formatKeyCode(bindings.ult);
  const swap = formatKeyCode(bindings.swap);
  const duo = formatKeyCode(bindings.duoUlt);
  const cmd = formatKeyCode(bindings.companionCmd);
  const pause = formatKeyCode(bindings.pause);
  const bgm = formatKeyCode(bindings.toggleBgm);
  const mute = formatKeyCode(bindings.toggleMute);
  return `${move}移动 ${atk}/左键连招 ${charge}蓄力 ${dodge}闪避 ${ult}大招 ${swap}切换 ${duo}合体 ${cmd}战术 ${pause}暂停 ${bgm}关乐 ${mute}静音`;
}

/** 动态生成标题页操作提示行 */
export function formatTitleControlsHint(bindings: KeyBindings): string {
  const move = `${formatKeyCode(bindings.moveUp)}/${formatKeyCode(bindings.moveLeft)}/${formatKeyCode(bindings.moveDown)}/${formatKeyCode(bindings.moveRight)}`;
  const atk = formatKeyCode(bindings.attack);
  const charge = formatKeyCode(bindings.charge);
  const dodge = formatKeyCode(bindings.dodge);
  const ult = formatKeyCode(bindings.ult);
  const swap = formatKeyCode(bindings.swap);
  const duo = formatKeyCode(bindings.duoUlt);
  const cmd = formatKeyCode(bindings.companionCmd);
  const bgm = formatKeyCode(bindings.toggleBgm);
  return `${move} 移动 · 左键/${atk} 连招 · ${charge}/中键 蓄力 · ${dodge}/右键 闪避 · ${ult} 大招 · ${swap} 切换 · ${duo} 合体 · ${cmd} 战术 · ${bgm} 开关BGM`;
}

/** 生成用于 UI 变更检测的轻量签名 */
export function getAccessibilitySignature(settings: AccessibilitySettings): string {
  const keySig = BINDABLE_ACTION_ORDER.map((action) => settings.keyBindings[action]).join(',');
  return `${settings.shakeIntensity}|${settings.reduceFlash ? 1 : 0}|${settings.highContrastTelegraph ? 1 : 0}|${settings.showDpsOverlay ? 1 : 0}|${settings.showSkits ? 1 : 0}|${keySig}`;
}

import { describe, expect, it } from 'vitest';
import {
  BINDABLE_ACTION_ORDER,
  bindActionKey,
  clampShakeIntensity,
  codeMatchesAction,
  computeShakeOffset,
  createDefaultAccessibilitySettings,
  DEFAULT_KEY_BINDINGS,
  formatHudControlsLine,
  formatKeyCode,
  formatTitleControlsHint,
  getAccessibilitySignature,
  getEffectiveKeyCodes,
  isAnyActionKeyHeld,
  isDefaultKeyBindings,
  normalizeAccessibilitySettings,
  normalizeKeyBindings,
} from '../src/game/settings';

describe('无障碍与自定义键位设置（v0.18）', () => {
  it('默认配置独立拷贝且屏震强度边界严格钳制', () => {
    const a = createDefaultAccessibilitySettings();
    const b = createDefaultAccessibilitySettings();
    a.keyBindings.ult = 'KeyU';
    expect(b.keyBindings.ult).toBe('KeyQ');
    expect(isDefaultKeyBindings(b.keyBindings)).toBe(true);
    expect(isDefaultKeyBindings(a.keyBindings)).toBe(false);

    expect(clampShakeIntensity(-0.5, 1)).toBe(0);
    expect(clampShakeIntensity(1.8, 0.5)).toBe(1);
    expect(clampShakeIntensity(0.33, 1)).toBe(0.35);
    expect(clampShakeIntensity(Number.NaN, 0.7)).toBe(0.7);
    expect(clampShakeIntensity(undefined, 0.6)).toBe(0.6);
  });

  it('归一化逻辑可修复缺字段、保留键与重复主键冲突', () => {
    const normalized = normalizeAccessibilitySettings({
      shakeIntensity: 0.42,
      reduceFlash: true,
      highContrastTelegraph: true,
      keyBindings: {
        ...DEFAULT_KEY_BINDINGS,
        moveUp: 'Escape', // 系统保留键 -> 回退
        attack: 'KeyQ', // 与 ult 重复 -> 修复为唯一键
        ult: 'KeyQ',
      },
    });
    expect(normalized.shakeIntensity).toBe(0.4);
    expect(normalized.reduceFlash).toBe(true);
    expect(normalized.highContrastTelegraph).toBe(true);
    const values = BINDABLE_ACTION_ORDER.map((id) => normalized.keyBindings[id]);
    expect(new Set(values).size).toBe(BINDABLE_ACTION_ORDER.length);
    expect(normalized.keyBindings.moveUp).toBe('KeyW');

    // 脏数据完全回退默认值
    const fallback = normalizeAccessibilitySettings(null);
    expect(fallback.shakeIntensity).toBe(1);
    expect(fallback.reduceFlash).toBe(false);
    expect(fallback.highContrastTelegraph).toBe(false);
    expect(normalizeKeyBindings(undefined)).toEqual(DEFAULT_KEY_BINDINGS);
  });

  it('重绑按键支持冲突自动互换并拒绝系统保留键', () => {
    const same = bindActionKey(DEFAULT_KEY_BINDINGS, 'ult', 'KeyQ');
    expect(same.changed).toBe(false);
    expect(same.swappedWith).toBeNull();

    const reserved = bindActionKey(DEFAULT_KEY_BINDINGS, 'dodge', 'F5');
    expect(reserved.changed).toBe(false);
    expect(reserved.error).toBeTruthy();

    const esc = bindActionKey(DEFAULT_KEY_BINDINGS, 'pause', 'Escape');
    expect(esc.changed).toBe(false);
    expect(esc.error).toContain('保留');

    const swapped = bindActionKey(DEFAULT_KEY_BINDINGS, 'attack', 'KeyQ');
    expect(swapped.changed).toBe(true);
    expect(swapped.swappedWith).toBe('ult');
    expect(swapped.bindings.attack).toBe('KeyQ');
    expect(swapped.bindings.ult).toBe('KeyJ');

    const free = bindActionKey(DEFAULT_KEY_BINDINGS, 'duoUlt', 'KeyX');
    expect(free.changed).toBe(true);
    expect(free.swappedWith).toBeNull();
    expect(free.bindings.duoUlt).toBe('KeyX');
  });

  it('辅助键在未被占用时生效，被其他动作设为主键后自动让位避免双触发', () => {
    expect(codeMatchesAction(DEFAULT_KEY_BINDINGS, 'ArrowUp', 'moveUp')).toBe(true);
    expect(codeMatchesAction(DEFAULT_KEY_BINDINGS, 'KeyC', 'charge')).toBe(true);
    expect(codeMatchesAction(DEFAULT_KEY_BINDINGS, 'ShiftLeft', 'dodge')).toBe(true);
    expect(codeMatchesAction(DEFAULT_KEY_BINDINGS, 'Tab', 'swap')).toBe(true);

    const moved = bindActionKey(DEFAULT_KEY_BINDINGS, 'ult', 'KeyC');
    expect(codeMatchesAction(moved.bindings, 'KeyC', 'ult')).toBe(true);
    // KeyC 已被 ult 占为主键，charge 不再同时响应 KeyC，避免一次按键同时蓄力+开大
    expect(getEffectiveKeyCodes(moved.bindings, 'charge')).toEqual(['KeyL']);
    expect(codeMatchesAction(moved.bindings, 'KeyC', 'charge')).toBe(false);

    const held = new Set(['ArrowLeft', 'KeyL']);
    expect(isAnyActionKeyHeld(moved.bindings, held, 'moveLeft')).toBe(true);
    expect(isAnyActionKeyHeld(moved.bindings, held, 'charge')).toBe(true);
    expect(isAnyActionKeyHeld(moved.bindings, held, 'ult')).toBe(false);
  });

  it('屏震偏移严格遵循强度倍率，且 0% 与倒计时结束时完全归零', () => {
    expect(computeShakeOffset(1.23, 0.2, 6, 0)).toEqual({ x: 0, y: 0 });
    expect(computeShakeOffset(1.23, 0, 6, 1)).toEqual({ x: 0, y: 0 });
    expect(computeShakeOffset(1.23, 0.2, 0, 1)).toEqual({ x: 0, y: 0 });

    const full = computeShakeOffset(0.5, 0.2, 6, 1);
    const half = computeShakeOffset(0.5, 0.2, 6, 0.5);
    expect(Math.hypot(full.x, full.y)).toBeGreaterThan(0);
    expect(Math.hypot(half.x, half.y)).toBeLessThanOrEqual(Math.hypot(full.x, full.y));
  });

  it('键帽格式化、底部提示行与配置变更签名动态反映自定义键位', () => {
    expect(formatKeyCode('Space')).toBe('空格');
    expect(formatKeyCode('KeyJ')).toBe('J');
    expect(formatKeyCode('ArrowRight')).toBe('→');
    expect(formatKeyCode('ShiftLeft')).toBe('LShift');
    expect(formatKeyCode('Digit3')).toBe('3');

    const base = createDefaultAccessibilitySettings();
    const custom = createDefaultAccessibilitySettings();
    custom.keyBindings.attack = 'KeyZ';
    custom.keyBindings.dodge = 'ShiftLeft';
    custom.highContrastTelegraph = true;

    expect(getAccessibilitySignature(base)).not.toBe(getAccessibilitySignature(custom));
    expect(formatHudControlsLine(custom.keyBindings)).toContain('Z/左键连招');
    expect(formatHudControlsLine(custom.keyBindings)).toContain('LShift闪避');
    expect(formatTitleControlsHint(custom.keyBindings)).toContain('左键/Z 连招');
    expect(formatTitleControlsHint(custom.keyBindings)).toContain('LShift/右键 闪避');
  });
});

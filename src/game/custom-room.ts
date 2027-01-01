/**
 * 《喵星竞技场（Meow Arena）》「自定义挑战房」沙盒纯逻辑模块
 *
 * 严格保持零 DOM / Canvas 依赖，供模拟层、渲染层、UI 覆盖层与 Vitest 测试共用：
 * - 自由勾选起始波次（W1–W30）、场景主题、Boss 组合顺序、挑战词缀与 12 张开局强化词条；
 * - 支持将完整房间配置编码为可校验的紧凑短码 `MC1-XXXXX-XXXXX-XXXXX` 便于复制分享；
 * - 沙盒模式严格隔离所有局外存档（最高分、模式纪录、每日连签、图鉴、成就、玩具箱、猫罐头与战报历史）。
 */

import { ARENA_THEME_ORDER } from './arena';
import { normalizeBossAffixes, toggleBossAffix } from './affixes';
import type {
  ArenaThemeId,
  BossAffixId,
  BossKind,
  EnemyKind,
  UpgradeId,
} from './types';
import { UPGRADE_DEFS, UPGRADE_LIST } from './upgrades';

/** 自定义挑战房配置本地持久化键名 */
export const CUSTOM_ROOM_STORAGE_KEY = 'meow-arena-custom-room-v1';

/** 起始波次合法范围 */
export const CUSTOM_ROOM_MIN_WAVE = 1;
export const CUSTOM_ROOM_MAX_WAVE = 30;

/** 快捷起始波次按钮预设 */
export const CUSTOM_ROOM_WAVE_PRESETS: readonly number[] = [1, 5, 10, 15, 20, 25] as const;

/** 固定 4 位 Boss 顺序（严格决定短码 bit 索引与 UI 顺序） */
export const CUSTOM_ROOM_BOSS_ORDER: readonly BossKind[] = [
  'boss_robovac',
  'boss_vacuum_golem',
  'boss_mecha_hound',
  'boss_nighthawk_drone',
] as const;

/** 自定义挑战房静态预设方案（一键切换体验典型沙盒） */
export interface CustomRoomPreset {
  id: string;
  name: string;
  desc: string;
  config: CustomRoomConfig;
}

/** 可序列化 / 可分享的自定义挑战房配置 */
export interface CustomRoomConfig {
  /** 起始波次（1..30），决定敌方数值缩放阶数 */
  startWave: number;
  /** 竞技场固定场景主题（不随波次自动跳变） */
  theme: ArenaThemeId;
  /** 有序 Boss 组合列表（0 个表示纯波次无尽混战；1..4 个按顺序逐场连战直至凯旋） */
  bosses: BossKind[];
  /** 进阶 Boss 挑战词缀组合 */
  affixes: BossAffixId[];
  /** 开局自带强化词条叠层（仅记录 > 0 的词条，范围 1..maxStacks） */
  upgrades: Partial<Record<UpgradeId, number>>;
  /** 开局是否直接满大招能量与满双猫协同槽 */
  fullEnergy: boolean;
}

/** 运行时自定义挑战房状态（挂载于 GameState） */
export interface CustomRoomState {
  /** 当前对局是否处于自定义挑战房沙盒（为 true 时严禁写入任何局外持久化统计） */
  active: boolean;
  /** 开局锁定的配置快照 */
  config: CustomRoomConfig;
  /** 本局开局短码（供暂停/结算页直接展示与复制） */
  shareCode: string;
  /** Boss 连战当前推进下标（0..totalBossStages-1） */
  bossStageIndex: number;
  /** Boss 总场次（0 表示无 Boss 纯波次沙盒） */
  totalBossStages: number;
}

/** 短码编码字母表（去除易混淆字符 I / L / O / U，共 32 个安全字符） */
const CODE_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const CODE_PREFIX = 'MC1';
const CODE_VERSION = 1;
/** 总位数：4(ver)+5(wave)+3(theme)+1(fullEnergy)+3(affix)+3(bossCount)+8(4×2)+36(12×3)+8(checksum) = 71 bits */
const CODE_TOTAL_CHARS = 15; // 15 × 5 = 75 bits（前 71 位有效，末 4 位补 0）

/** 短码解码结果 */
export type DecodeCustomRoomResult =
  | { ok: true; config: CustomRoomConfig }
  | { ok: false; error: string };

/** 创建默认自定义挑战房配置（W5 午后客厅 · MK-V 单挑 · 满能） */
export function createDefaultCustomRoomConfig(): CustomRoomConfig {
  return {
    startWave: 5,
    theme: 'living',
    bosses: ['boss_robovac'],
    affixes: [],
    upgrades: {},
    fullEnergy: true,
  };
}

/** 克隆配置对象，防止引用串联污染草稿或已锁定快照 */
export function cloneCustomRoomConfig(cfg: CustomRoomConfig): CustomRoomConfig {
  return {
    startWave: cfg.startWave,
    theme: cfg.theme,
    bosses: [...cfg.bosses],
    affixes: [...cfg.affixes],
    upgrades: { ...cfg.upgrades },
    fullEnergy: Boolean(cfg.fullEnergy),
  };
}

/** 创建未激活的自定义挑战房运行态 */
export function createEmptyCustomRoomState(): CustomRoomState {
  const cfg = createDefaultCustomRoomConfig();
  return {
    active: false,
    config: cfg,
    shareCode: encodeCustomRoomCode(cfg),
    bossStageIndex: 0,
    totalBossStages: 0,
  };
}

/** 规范化并清洗外部或草稿配置（边界夹紧、去重保序、清理非法项） */
export function normalizeCustomRoomConfig(raw?: Partial<CustomRoomConfig> | null): CustomRoomConfig {
  const base = createDefaultCustomRoomConfig();
  if (!raw || typeof raw !== 'object') return base;

  const startWave =
    typeof raw.startWave === 'number' && Number.isFinite(raw.startWave)
      ? Math.max(CUSTOM_ROOM_MIN_WAVE, Math.min(CUSTOM_ROOM_MAX_WAVE, Math.floor(raw.startWave)))
      : base.startWave;

  const theme: ArenaThemeId = ARENA_THEME_ORDER.includes(raw.theme as ArenaThemeId)
    ? (raw.theme as ArenaThemeId)
    : base.theme;

  // Boss 组合按传入顺序保留且去重（最多 4 位）
  const bosses: BossKind[] = [];
  if (Array.isArray(raw.bosses)) {
    const seen = new Set<BossKind>();
    for (const item of raw.bosses) {
      if (
        typeof item === 'string' &&
        CUSTOM_ROOM_BOSS_ORDER.includes(item as BossKind) &&
        !seen.has(item as BossKind)
      ) {
        seen.add(item as BossKind);
        bosses.push(item as BossKind);
        if (bosses.length >= CUSTOM_ROOM_BOSS_ORDER.length) break;
      }
    }
  } else {
    bosses.push(...base.bosses);
  }

  const affixes = normalizeBossAffixes(raw.affixes);

  const upgrades: Partial<Record<UpgradeId, number>> = {};
  if (raw.upgrades && typeof raw.upgrades === 'object') {
    for (const def of UPGRADE_LIST) {
      const val = (raw.upgrades as Record<string, unknown>)[def.id];
      if (typeof val === 'number' && Number.isFinite(val)) {
        const clamped = Math.max(0, Math.min(def.maxStacks, Math.floor(val)));
        if (clamped > 0) {
          upgrades[def.id] = clamped;
        }
      }
    }
  }

  const fullEnergy = typeof raw.fullEnergy === 'boolean' ? raw.fullEnergy : true;

  return {
    startWave,
    theme,
    bosses,
    affixes,
    upgrades,
    fullEnergy,
  };
}

/** 切换 Boss 组合中的指定 Boss（勾选追加到末尾保持顺序，取消则移除） */
export function toggleCustomRoomBoss(
  cfg: CustomRoomConfig,
  bossKind: BossKind,
): CustomRoomConfig {
  const next = cloneCustomRoomConfig(cfg);
  const idx = next.bosses.indexOf(bossKind);
  if (idx >= 0) {
    next.bosses.splice(idx, 1);
  } else if (CUSTOM_ROOM_BOSS_ORDER.includes(bossKind)) {
    next.bosses.push(bossKind);
  }
  return normalizeCustomRoomConfig(next);
}

/** 切换自定义挑战房词缀（不修改普通模式 selectedAffixes） */
export function toggleCustomRoomAffix(
  cfg: CustomRoomConfig,
  affixId: BossAffixId,
): CustomRoomConfig {
  const next = cloneCustomRoomConfig(cfg);
  next.affixes = toggleBossAffix(next.affixes, affixId);
  return normalizeCustomRoomConfig(next);
}

/** 调整指定开局强化词条叠层（默认 +1，满级后再加自动归零循环） */
export function cycleCustomRoomUpgrade(
  cfg: CustomRoomConfig,
  upgradeId: UpgradeId,
  delta: 1 | -1 = 1,
): CustomRoomConfig {
  const def = UPGRADE_DEFS[upgradeId];
  const next = cloneCustomRoomConfig(cfg);
  const cur = next.upgrades[upgradeId] ?? 0;
  let updated = cur + delta;
  if (updated > def.maxStacks) updated = 0;
  if (updated < 0) updated = def.maxStacks;
  if (updated === 0) {
    delete next.upgrades[upgradeId];
  } else {
    next.upgrades[upgradeId] = updated;
  }
  return normalizeCustomRoomConfig(next);
}

/** 统计已选强化词条总层数 */
export function countCustomRoomUpgradeStacks(cfg: CustomRoomConfig): number {
  let total = 0;
  for (const def of UPGRADE_LIST) {
    total += cfg.upgrades[def.id] ?? 0;
  }
  return total;
}

/** 生成简洁可读的房间配置摘要 */
export function formatCustomRoomSummary(cfg: CustomRoomConfig): string {
  const bossText = cfg.bosses.length > 0 ? `${cfg.bosses.length}场Boss` : '纯波次混战';
  const affixText = cfg.affixes.length > 0 ? `${cfg.affixes.length}词缀` : '无词缀';
  const upgStacks = countCustomRoomUpgradeStacks(cfg);
  return `W${cfg.startWave} · ${bossText} · ${affixText} · ${upgStacks}层词条`;
}

/** 生成指定 Boss 场次的自定义沙盒敌人队列（随波次适度配置护卫随从） */
export function buildCustomBossQueue(wave: number, bossKind: BossKind): EnemyKind[] {
  if (wave >= 20) {
    return ['yarn', bossKind, 'elite_mouse', 'elite_yarn'];
  }
  if (wave >= 12) {
    return ['mouse', bossKind, 'yarn', 'elite_mouse'];
  }
  if (wave >= 6) {
    return ['mouse', bossKind, 'yarn', 'mouse'];
  }
  return ['mouse', bossKind, 'yarn'];
}

/** 3 套精选开局沙盒预设 */
export const CUSTOM_ROOM_PRESETS: readonly CustomRoomPreset[] = [
  {
    id: 'balanced',
    name: '均衡试炼',
    desc: 'W5 午后客厅单挑 MK-V，适合测招与练手感',
    config: createDefaultCustomRoomConfig(),
  },
  {
    id: 'four_kings',
    name: '四王极难',
    desc: 'W20 雨夜咖啡连续迎战四大 Boss，三词缀全开并附冰火+静电羁绊',
    config: normalizeCustomRoomConfig({
      startWave: 20,
      theme: 'cafe',
      bosses: [
        'boss_robovac',
        'boss_vacuum_golem',
        'boss_mecha_hound',
        'boss_nighthawk_drone',
      ],
      affixes: ['frenzy', 'bullet_storm', 'double_elite'],
      upgrades: {
        sharp_claws: 2,
        crit_pounce: 2,
        static_fluff: 1,
        zoomies_dash: 1,
        frost_paw: 1,
        ember_spark: 1,
      },
      fullEnergy: true,
    }),
  },
  {
    id: 'swarm_party',
    name: '清波割草',
    desc: 'W10 暖阳温室无 Boss 纯精英混战，高火力爽快清场',
    config: normalizeCustomRoomConfig({
      startWave: 10,
      theme: 'greenhouse',
      bosses: [],
      affixes: ['double_elite'],
      upgrades: {
        sharp_claws: 4,
        crit_pounce: 3,
        catnip_frenzy: 3,
        ember_spark: 3,
        frost_paw: 2,
        chubby_heart: 2,
      },
      fullEnergy: true,
    }),
  },
] as const;

/** 计算 63 位有效载荷的 8 位校验码（确定性多项式混合） */
function computePayloadChecksum(bits: readonly number[]): number {
  let hash = 0x5a;
  for (let i = 0; i < bits.length; i++) {
    hash = ((hash * 31) + bits[i] + (i & 7)) & 0xff;
  }
  return hash;
}

/** 将无符号整数按高位到低位写入比特流 */
function pushBits(bits: number[], value: number, width: number): void {
  for (let i = width - 1; i >= 0; i--) {
    bits.push((value >>> i) & 1);
  }
}

/** 从比特流指定偏移按高位到低位读取无符号整数 */
function readBits(bits: readonly number[], offset: number, width: number): number {
  let out = 0;
  for (let i = 0; i < width; i++) {
    out = (out << 1) | (bits[offset + i] & 1);
  }
  return out;
}

/**
 * 将自定义挑战房配置编码为可校验的紧凑短码
 * 格式：`MC1-XXXXX-XXXXX-XXXXX`（纯大写安全 Base32，共 21 位含分隔符）
 */
export function encodeCustomRoomCode(rawConfig: CustomRoomConfig): string {
  const cfg = normalizeCustomRoomConfig(rawConfig);
  const bits: number[] = [];

  // 4 位协议版本号
  pushBits(bits, CODE_VERSION, 4);
  // 5 位起始波次（1..30 -> 0..29）
  pushBits(bits, cfg.startWave - 1, 5);
  // 3 位场景主题下标（0..4）
  const themeIdx = Math.max(0, ARENA_THEME_ORDER.indexOf(cfg.theme));
  pushBits(bits, themeIdx, 3);
  // 1 位满能量开关
  pushBits(bits, cfg.fullEnergy ? 1 : 0, 1);
  // 3 位进阶词缀掩码
  const affixMask =
    (cfg.affixes.includes('frenzy') ? 1 : 0) |
    (cfg.affixes.includes('bullet_storm') ? 2 : 0) |
    (cfg.affixes.includes('double_elite') ? 4 : 0);
  pushBits(bits, affixMask, 3);
  // 3 位 Boss 数量 + 4 个 2 位有序 Boss 槽位
  pushBits(bits, cfg.bosses.length, 3);
  for (let i = 0; i < 4; i++) {
    const boss = cfg.bosses[i];
    const bIdx = boss ? Math.max(0, CUSTOM_ROOM_BOSS_ORDER.indexOf(boss)) : 0;
    pushBits(bits, bIdx, 2);
  }
  // 12 张强化词条 × 3 位叠层（0..4）
  for (const def of UPGRADE_LIST) {
    const stacks = Math.max(0, Math.min(def.maxStacks, cfg.upgrades[def.id] ?? 0));
    pushBits(bits, stacks, 3);
  }
  // 8 位校验码（覆盖前 63 位）
  const checksum = computePayloadChecksum(bits);
  pushBits(bits, checksum, 8);
  // 末尾补零凑满 75 位（15 个 Base32 字符）
  while (bits.length < CODE_TOTAL_CHARS * 5) {
    bits.push(0);
  }

  let body = '';
  for (let i = 0; i < CODE_TOTAL_CHARS; i++) {
    body += CODE_ALPHABET[readBits(bits, i * 5, 5)];
  }
  return `${CODE_PREFIX}-${body.slice(0, 5)}-${body.slice(5, 10)}-${body.slice(10, 15)}`;
}

/**
 * 解析并校验自定义挑战房短码
 * - 自动忽略首尾空白、大小写与横杠位置；
 * - 校验前缀、长度、字符集、版本号与 8 位校验码，防止误输入导致异常配置。
 */
export function decodeCustomRoomCode(raw: string): DecodeCustomRoomResult {
  if (typeof raw !== 'string') {
    return { ok: false, error: '请输入有效的房间短码' };
  }
  const cleaned = raw.trim().toUpperCase().replace(/[\s-]+/g, '');
  if (!cleaned.startsWith(CODE_PREFIX)) {
    return { ok: false, error: `短码须以 ${CODE_PREFIX}- 开头` };
  }
  const body = cleaned.slice(CODE_PREFIX.length);
  if (body.length !== CODE_TOTAL_CHARS) {
    return { ok: false, error: `短码长度应为 ${CODE_TOTAL_CHARS} 位字符（不含前缀与横杠）` };
  }

  const bits: number[] = [];
  for (let i = 0; i < body.length; i++) {
    const idx = CODE_ALPHABET.indexOf(body[i]);
    if (idx < 0) {
      return { ok: false, error: `包含非法字符「${body[i]}」` };
    }
    pushBits(bits, idx, 5);
  }

  const version = readBits(bits, 0, 4);
  if (version !== CODE_VERSION) {
    return { ok: false, error: `不支持的短码版本（v${version}）` };
  }

  const payload = bits.slice(0, 63);
  const expectedChecksum = computePayloadChecksum(payload);
  const actualChecksum = readBits(bits, 63, 8);
  if (expectedChecksum !== actualChecksum) {
    return { ok: false, error: '短码校验失败，请检查是否漏复制或输错字符' };
  }

  let cursor = 4;
  const startWaveRaw = readBits(bits, cursor, 5) + 1;
  cursor += 5;
  const themeIdx = readBits(bits, cursor, 3);
  cursor += 3;
  const fullEnergy = readBits(bits, cursor, 1) === 1;
  cursor += 1;
  const affixMask = readBits(bits, cursor, 3);
  cursor += 3;
  const bossCount = readBits(bits, cursor, 3);
  cursor += 3;

  const bosses: BossKind[] = [];
  const maxBossSlots = Math.min(4, bossCount);
  for (let i = 0; i < 4; i++) {
    const bIdx = readBits(bits, cursor, 2);
    cursor += 2;
    if (i < maxBossSlots && bIdx < CUSTOM_ROOM_BOSS_ORDER.length) {
      const kind = CUSTOM_ROOM_BOSS_ORDER[bIdx];
      if (!bosses.includes(kind)) {
        bosses.push(kind);
      }
    }
  }

  const upgrades: Partial<Record<UpgradeId, number>> = {};
  for (const def of UPGRADE_LIST) {
    const stacks = readBits(bits, cursor, 3);
    cursor += 3;
    if (stacks > 0) {
      upgrades[def.id] = Math.min(def.maxStacks, stacks);
    }
  }

  const affixes: BossAffixId[] = [];
  if (affixMask & 1) affixes.push('frenzy');
  if (affixMask & 2) affixes.push('bullet_storm');
  if (affixMask & 4) affixes.push('double_elite');

  const theme: ArenaThemeId =
    themeIdx >= 0 && themeIdx < ARENA_THEME_ORDER.length
      ? ARENA_THEME_ORDER[themeIdx]
      : 'living';

  return {
    ok: true,
    config: normalizeCustomRoomConfig({
      startWave: startWaveRaw,
      theme,
      bosses,
      affixes,
      upgrades,
      fullEnergy,
    }),
  };
}

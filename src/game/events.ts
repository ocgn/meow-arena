/**
 * 《喵星竞技场（Meow Arena）》竞技场随机小事件纯逻辑模块
 *
 * 严格保持零 DOM / Canvas 依赖，供模拟层、渲染层与 Vitest 单元测试共用。
 * 三大高感知趣味小事件（完全驱动自确定性伪随机流，兼容每日种子）：
 * - `can_airdrop`（罐头空投雨）：降落伞缓缓空投金枪鱼罐头与小鱼干，带地面靶心落点圈
 * - `golden_catnip`（黄金猫薄荷狂欢）：双猫持续猫薄荷狂暴 + 额外移速与 +25% 得分加成 + 双株薄荷空降
 * - `clockwork_patrol`（突袭发条巡逻队）：左右双侧突袭发条鼠小队，倒计时内全歼触发截击大奖
 */

import {
  ARENA_BOUNDS,
  type ArenaEventId,
  type ArenaEventState,
  type GameMode,
  type Obstacle,
  type PickupKind,
} from './types';

/** 三大随机小事件固定顺序 */
export const ARENA_EVENT_ORDER: readonly ArenaEventId[] = [
  'can_airdrop',
  'golden_catnip',
  'clockwork_patrol',
] as const;

/** 单个随机事件静态定义（iconIndex 对应 events_sheet.png 64×16 前三枚 16×16 徽章） */
export interface ArenaEventDef {
  id: ArenaEventId;
  name: string;
  shortName: string;
  desc: string;
  iconIndex: number;
  accentColor: string;
  borderColor: string;
  bgColor: string;
  duration: number;
}

export const ARENA_EVENT_DEFS: Record<ArenaEventId, ArenaEventDef> = {
  can_airdrop: {
    id: 'can_airdrop',
    name: '罐头空投雨',
    shortName: '空投雨',
    desc: '降落伞空投金枪鱼罐头与小鱼干',
    iconIndex: 0,
    accentColor: '#FFD56B',
    borderColor: '#FFE9A3',
    bgColor: 'rgba(18, 36, 58, 0.92)',
    duration: 7.5,
  },
  golden_catnip: {
    id: 'golden_catnip',
    name: '黄金猫薄荷狂欢',
    shortName: '薄荷狂欢',
    desc: '全猫狂暴加速并享 +25% 得分加成',
    iconIndex: 1,
    accentColor: '#7FF58F',
    borderColor: '#D4FFE0',
    bgColor: 'rgba(14, 42, 30, 0.92)',
    duration: 9.0,
  },
  clockwork_patrol: {
    id: 'clockwork_patrol',
    name: '突袭发条巡逻队',
    shortName: '发条突袭',
    desc: '限时截击发条鼠小队赢取罐头大奖',
    iconIndex: 2,
    accentColor: '#FF8F5A',
    borderColor: '#FFD0A6',
    bgColor: 'rgba(48, 18, 26, 0.92)',
    duration: 12.0,
  },
};

/** 随机小事件关键平衡常量 */
export const EVENT_AIRDROP_INTERVAL = 1.15;
export const EVENT_AIRDROP_ALTITUDE = 96;
export const EVENT_AIRDROP_FALL_SPEED = 74;
export const EVENT_GOLDEN_CATNIP_SCORE_MULT = 1.25;
export const EVENT_GOLDEN_CATNIP_SPEED_MULT = 1.18;
export const EVENT_PATROL_CLEAR_SCORE = 260;
export const EVENT_PATROL_CLEAR_CANS = 8;
export const EVENT_PATROL_CLEAR_SYNERGY = 16;
/** 双倍事件彩蛋双双圆满完成时的额外彩蛋奖金 */
export const EVENT_DOUBLE_CLEAR_SCORE = 300;
export const EVENT_DOUBLE_CLEAR_CANS = 10;
export const EVENT_DOUBLE_CLEAR_SYNERGY = 18;
/** 双倍事件彩蛋三组互斥黄金组合（Boss 节点波仅允许前排纯支援型组合） */
export const DOUBLE_EVENT_PAIRS: readonly (readonly [ArenaEventId, ArenaEventId])[] = [
  ['can_airdrop', 'golden_catnip'],
  ['golden_catnip', 'clockwork_patrol'],
  ['can_airdrop', 'clockwork_patrol'],
] as const;

/** 创建空事件运行态（默认不激活，W1/道场/Boss 连战保持静默） */
export function createInitialArenaEventState(): ArenaEventState {
  return {
    activeId: null,
    timer: 0,
    duration: 0,
    rolledThisWave: false,
    rollDelayTimer: 0,
    pityReady: false,
    triggeredCount: 0,
    completedCount: 0,
    lastEventId: null,
    airdropTimer: 0,
    airdropsRemaining: 0,
    airdrops: [],
    sparkleTimer: 0,
    patrolEnemyIds: [],
    patrolTotal: 0,
    secondaryActiveId: null,
    secondaryTimer: 0,
    secondaryDuration: 0,
    isDoubleEvent: false,
    doubleEventCount: 0,
    doubleBonusPending: false,
    doubleBonusEligible: false,
  };
}

/** 为新波次重置单波事件抽取状态（保留 pityReady、lastEventId 与累计计数） */
export function resetArenaEventForWave(event: ArenaEventState, wave: number, mode: GameMode): void {
  event.activeId = null;
  event.timer = 0;
  event.duration = 0;
  event.rolledThisWave = false;
  event.airdropTimer = 0;
  event.airdropsRemaining = 0;
  event.airdrops = [];
  event.sparkleTimer = 0;
  event.patrolEnemyIds = [];
  event.patrolTotal = 0;
  event.secondaryActiveId = null;
  event.secondaryTimer = 0;
  event.secondaryDuration = 0;
  event.isDoubleEvent = false;
  event.doubleBonusPending = false;
  event.doubleBonusEligible = false;

  if (mode === 'boss_rush' || wave < 2) {
    // 第 1 波新手节奏与 Boss 连战专注强敌，不自动排期随机小事件
    event.rollDelayTimer = 0;
    event.rolledThisWave = true;
    return;
  }
  event.rollDelayTimer = wave % 5 === 0 ? 4.8 : 2.8;
}

/** 判断指定波次与模式是否允许自动触发随机事件 */
export function canRollArenaEvent(mode: GameMode, wave: number, trainingActive: boolean): boolean {
  if (trainingActive) return false;
  if (mode === 'boss_rush') return false;
  return wave >= 2;
}

/** 按波次与保底规则抽取随机事件 ID（Boss 波仅抽取支援型事件，并避免连续两波完全同款） */
export function rollArenaEventId(
  wave: number,
  lastEventId: ArenaEventId | null,
  pityReady: boolean,
  rand: () => number,
): ArenaEventId | null {
  const isBossWave = wave % 5 === 0;
  const triggerChance = isBossWave ? 0.45 : pityReady ? 1 : 0.55;
  if (rand() >= triggerChance) {
    return null;
  }

  const basePool: readonly ArenaEventId[] = isBossWave
    ? ['can_airdrop', 'golden_catnip']
    : ARENA_EVENT_ORDER;
  const candidates =
    basePool.length > 1 && lastEventId ? basePool.filter((id) => id !== lastEventId) : basePool;
  const idx = Math.floor(rand() * candidates.length) % candidates.length;
  return candidates[idx];
}

/** 为空投补给挑选安全可落地坐标（远离四周边缘与障碍物碰撞框） */
export function pickSafeAirdropPosition(
  obstacles: readonly Obstacle[],
  rand: () => number,
): { x: number; y: number } {
  const minX = ARENA_BOUNDS.left + 28;
  const maxX = ARENA_BOUNDS.right - 28;
  const minY = ARENA_BOUNDS.top + 42;
  const maxY = ARENA_BOUNDS.bottom - 24;

  for (let attempt = 0; attempt < 16; attempt++) {
    const x = Math.round(minX + rand() * (maxX - minX));
    const y = Math.round(minY + rand() * (maxY - minY));
    let blocked = false;
    for (const obs of obstacles) {
      if (Math.abs(x - obs.x) < obs.halfW + 18 && Math.abs(y - obs.y) < obs.halfH + 16) {
        blocked = true;
        break;
      }
    }
    if (!blocked) return { x, y };
  }
  return { x: 240, y: 158 };
}

/** 生成「罐头空投雨」掉落补给序列（保底至少 2 个金枪鱼罐头） */
export function buildAirdropKinds(wave: number, rand: () => number): PickupKind[] {
  const count = wave >= 6 ? 6 : 5;
  const list: PickupKind[] = ['can', 'can'];
  while (list.length < count) {
    const r = rand();
    list.push(r < 0.25 ? 'can' : r < 0.42 ? 'catnip' : 'fish');
  }
  // Fisher-Yates 洗牌让罐头与小鱼干自然穿插掉落
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1)) % (i + 1);
    const tmp = list[i];
    list[i] = list[j];
    list[j] = tmp;
  }
  return list;
}

/** 判断指定波次是否为无尽守护「双倍事件彩蛋」节点波（每次换景首波 W6/11/16/21/26/31… 或每十波节点 W10/20/30…） */
export function isDoubleEventMilestoneWave(wave: number): boolean {
  const safeWave = Math.floor(wave);
  if (safeWave < 6) return false;
  return (safeWave - 1) % 5 === 0 || safeWave % 10 === 0;
}

/** 按无尽守护节点规则抽取双倍事件彩蛋组合（Boss 节点波仅允许纯支援型组合，绝不刷巡逻队干扰 Boss） */
export function rollDoubleEventPair(
  wave: number,
  lastEventId: ArenaEventId | null,
  rand: () => number,
  extraChance = 0,
): [ArenaEventId, ArenaEventId] | null {
  if (!isDoubleEventMilestoneWave(wave)) return null;
  const isBossWave = wave % 5 === 0;
  const baseChance = isBossWave ? 0.5 : wave >= 26 ? 0.6 : 0.45;
  const chance = Math.min(0.9, baseChance + Math.max(0, extraChance));
  if (rand() >= chance) return null;
  if (isBossWave) {
    return ['can_airdrop', 'golden_catnip'];
  }
  const filtered = lastEventId
    ? DOUBLE_EVENT_PAIRS.filter(([a]) => a !== lastEventId)
    : DOUBLE_EVENT_PAIRS;
  const pool = filtered.length > 0 ? filtered : DOUBLE_EVENT_PAIRS;
  const picked = pool[Math.floor(rand() * pool.length) % pool.length];
  return [picked[0], picked[1]];
}

/** 查询指定事件当前是否在主槽或副槽处于激活状态 */
export function hasArenaEventActive(event: ArenaEventState, id: ArenaEventId): boolean {
  return (
    (event.activeId === id && event.timer > 0) ||
    (event.secondaryActiveId === id && event.secondaryTimer > 0)
  );
}

/** 返回当前所有正在激活中的事件胶囊列表（主槽在前，副槽在后） */
export function getActiveArenaEventSlots(
  event: ArenaEventState,
): { id: ArenaEventId; timer: number; duration: number; isSecondary: boolean }[] {
  const slots: { id: ArenaEventId; timer: number; duration: number; isSecondary: boolean }[] = [];
  if (event.activeId && event.duration > 0) {
    slots.push({
      id: event.activeId,
      timer: event.timer,
      duration: event.duration,
      isSecondary: false,
    });
  }
  if (event.secondaryActiveId && event.secondaryDuration > 0) {
    slots.push({
      id: event.secondaryActiveId,
      timer: event.secondaryTimer,
      duration: event.secondaryDuration,
      isSecondary: true,
    });
  }
  return slots;
}

/** 判断当前是否正处于「黄金猫薄荷狂欢」期间（兼容双倍事件彩蛋主/副槽） */
export function isGoldenCatnipActive(event: ArenaEventState): boolean {
  return hasArenaEventActive(event, 'golden_catnip');
}

/** 计算当前事件叠加的全局得分倍率 */
export function getArenaEventScoreMult(event: ArenaEventState): number {
  return isGoldenCatnipActive(event) ? EVENT_GOLDEN_CATNIP_SCORE_MULT : 1;
}

/** 计算当前事件叠加的全局移速倍率 */
export function getArenaEventSpeedMult(event: ArenaEventState): number {
  return isGoldenCatnipActive(event) ? EVENT_GOLDEN_CATNIP_SPEED_MULT : 1;
}

/** 构造巡逻队生成方案（左右双侧同步进场；W4+ 含 1 名强化发条鼠队长） */
export function buildPatrolSpawnList(wave: number): { kind: 'mouse' | 'elite_mouse'; side: -1 | 1; yOffset: number }[] {
  const isHighWave = wave >= 4;
  if (isHighWave) {
    return [
      { kind: 'elite_mouse', side: -1, yOffset: -18 },
      { kind: 'mouse', side: -1, yOffset: 24 },
      { kind: 'mouse', side: 1, yOffset: -24 },
      { kind: 'mouse', side: 1, yOffset: 0 },
      { kind: 'mouse', side: 1, yOffset: 26 },
    ];
  }
  return [
    { kind: 'mouse', side: -1, yOffset: -20 },
    { kind: 'mouse', side: -1, yOffset: 20 },
    { kind: 'mouse', side: 1, yOffset: -20 },
    { kind: 'mouse', side: 1, yOffset: 20 },
  ];
}

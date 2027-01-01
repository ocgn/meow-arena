/**
 * 《喵星竞技场（Meow Arena）》招式训练木桩房（Training Dojo）纯逻辑配置与辅助函数
 * 严格零 DOM / Canvas 依赖，保证训练逻辑完全可测且与主线存档/榜单隔离。
 */

import type { TrainingDrillId, TrainingDummy, TrainingState } from './types';

/** 招式训练清单静态定义 */
export interface TrainingDrillDef {
  id: TrainingDrillId;
  shortLabel: string;
  desc: string;
  accentColor: string;
}

/** 训练道场 5 项核心招式检核顺序 */
export const TRAINING_DRILL_ORDER: readonly TrainingDrillId[] = [
  'combo3',
  'charge2',
  'perfect_dodge',
  'swap_assist',
  'duo_ult',
] as const;

export const TRAINING_DRILL_DEFS: Record<TrainingDrillId, TrainingDrillDef> = {
  combo3: {
    id: 'combo3',
    shortLabel: '三段连招',
    desc: '连续攻击打出第 3 段重爪蹬踢或金色星弹',
    accentColor: '#FFE082',
  },
  charge2: {
    id: 'charge2',
    shortLabel: '二阶蓄力',
    desc: '按住蓄力键至满阶后释放破甲踢或彗星炮（含反击重击）',
    accentColor: '#9CEBFF',
  },
  perfect_dodge: {
    id: 'perfect_dodge',
    shortLabel: '完美闪避',
    desc: '闪避起步前段擦过演武木桩弹球触发子弹时间',
    accentColor: '#6CEEFF',
  },
  swap_assist: {
    id: 'swap_assist',
    shortLabel: '双猫援护',
    desc: '切换伙伴触发 Haru 援护重砸或 Chuyi 援护疾驰',
    accentColor: '#A8F088',
  },
  duo_ult: {
    id: 'duo_ult',
    shortLabel: '合体连携',
    desc: '协同槽满时释放「银霜彗星破甲阵 / 金鬃万象狮吼潮」',
    accentColor: '#FF9BB8',
  },
};

/** 实时 DPS 滚动统计窗口（秒） */
export const TRAINING_DPS_WINDOW = 3.0;

/** 演武木桩慢速弹球前摇预警时间（秒） */
export const SPARRING_WINDUP_TIME = 0.78;

/** 演武木桩发射间隔冷却（秒） */
export const SPARRING_COOLDOWN = 2.6;

/** 训练木桩固定对称点位 */
export const TRAINING_DUMMY_LAYOUT = {
  straw: { x: 152, y: 162, label: '稻草桩' },
  sparring: { x: 332, y: 162, label: '演武桩' },
} as const;

/** 创建空训练道场状态 */
export function createEmptyTrainingState(): TrainingState {
  return {
    active: false,
    sparringEnabled: true,
    autoRefill: true,
    damageLog: [],
    currentDps: 0,
    peakHit: 0,
    lastHit: 0,
    recentHitTimer: 0,
    sessionHits: 0,
    perfectDodgeCount: 0,
    completedDrills: [],
    lastActionTag: '',
  };
}

/** 创建训练道场两座木桩实体（左静止稻草猫耳桩 + 右发条演武弹球桩） */
export function createTrainingDummies(nextId: () => number): TrainingDummy[] {
  return [
    {
      id: nextId(),
      kind: 'straw',
      label: TRAINING_DUMMY_LAYOUT.straw.label,
      x: TRAINING_DUMMY_LAYOUT.straw.x,
      y: TRAINING_DUMMY_LAYOUT.straw.y,
      homeX: TRAINING_DUMMY_LAYOUT.straw.x,
      homeY: TRAINING_DUMMY_LAYOUT.straw.y,
      radius: 15,
      hp: 9999,
      maxHp: 9999,
      flashTimer: 0,
      wobbleTimer: 0,
      wobbleDir: 1,
      attackCooldown: 999,
      windupTimer: 0,
      orbAngle: Math.PI,
      totalDamage: 0,
    },
    {
      id: nextId(),
      kind: 'sparring',
      label: TRAINING_DUMMY_LAYOUT.sparring.label,
      x: TRAINING_DUMMY_LAYOUT.sparring.x,
      y: TRAINING_DUMMY_LAYOUT.sparring.y,
      homeX: TRAINING_DUMMY_LAYOUT.sparring.x,
      homeY: TRAINING_DUMMY_LAYOUT.sparring.y,
      radius: 15,
      hp: 9999,
      maxHp: 9999,
      flashTimer: 0,
      wobbleTimer: 0,
      wobbleDir: -1,
      attackCooldown: 1.4,
      windupTimer: 0,
      orbAngle: Math.PI,
      totalDamage: 0,
    },
  ];
}

/** 记录一次训练木桩伤害并按滚动窗口更新实时 DPS 与峰值 */
export function recordTrainingDamage(training: TrainingState, amount: number, timeSec: number): void {
  const safe = Math.max(0, Math.round(amount));
  if (safe <= 0) return;
  training.damageLog.push({ time: timeSec, amount: safe });
  training.lastHit = safe;
  training.recentHitTimer = 1.6;
  training.sessionHits += 1;
  if (safe > training.peakHit) {
    training.peakHit = safe;
  }
  recomputeTrainingDps(training, timeSec);
}

/** 清理超窗伤害记录并重算每秒伤害 DPS */
export function recomputeTrainingDps(training: TrainingState, timeSec: number): number {
  const cutoff = timeSec - TRAINING_DPS_WINDOW;
  if (training.damageLog.length > 0) {
    let keepIdx = 0;
    while (keepIdx < training.damageLog.length && training.damageLog[keepIdx].time < cutoff) {
      keepIdx++;
    }
    if (keepIdx > 0) {
      training.damageLog.splice(0, keepIdx);
    }
  }
  if (training.damageLog.length === 0) {
    training.currentDps = 0;
    return 0;
  }
  const sum = training.damageLog.reduce((acc, item) => acc + item.amount, 0);
  const span = Math.max(0.85, Math.min(TRAINING_DPS_WINDOW, timeSec - training.damageLog[0].time + 0.35));
  training.currentDps = Math.round(sum / span);
  return training.currentDps;
}

/** 标记单项训练招式已掌握，返回是否首次点亮 */
export function markTrainingDrill(training: TrainingState, drillId: TrainingDrillId): boolean {
  if (!training.active || training.completedDrills.includes(drillId)) return false;
  training.completedDrills.push(drillId);
  return true;
}

/** 获取训练状态轻量签名（供 UI 覆盖层按需刷新） */
export function getTrainingSignature(training: TrainingState): string {
  return [
    training.active ? 1 : 0,
    training.sparringEnabled ? 1 : 0,
    training.autoRefill ? 1 : 0,
    training.completedDrills.join('.'),
  ].join(':');
}

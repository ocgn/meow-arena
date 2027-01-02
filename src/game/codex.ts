/**
 * 《喵星竞技场（Meow Arena）》Boss 图鉴与永久解锁奖励定义
 *
 * 严格保持纯数据与纯函数实现（无 DOM/Canvas 依赖），持久化由入口层写入 localStorage。
 */

import type { BossCodexData, BossKind } from './types';

/** Boss 图鉴静态条目 */
export interface BossCodexDef {
  id: BossKind;
  name: string;
  codeName: string;
  firstWaveLabel: string;
  accentColor: string;
  patternSummary: string;
  phase2Label: string;
  rewardName: string;
  rewardDesc: string;
  iconFile: string;
}

/** 固定展示顺序（MK-V -> G-IX -> K-9 -> O-IV -> E-X -> T-VI） */
export const BOSS_CODEX_ORDER: readonly BossKind[] = [
  'boss_robovac',
  'boss_vacuum_golem',
  'boss_mecha_hound',
  'boss_nighthawk_drone',
  'boss_espresso_titan',
  'boss_onsen_tanuki',
] as const;

export const BOSS_CODEX_DEFS: Record<BossKind, BossCodexDef> = {
  boss_robovac: {
    id: 'boss_robovac',
    name: '巨型暴走扫地机 MK-V',
    codeName: 'MK-V',
    firstWaveLabel: '第 5 / 25…波 · 第一轮',
    accentColor: '#FF8B2E',
    patternSummary: '重装冲刺轨 · 红圈重砸 · 旋转吸尘激光',
    phase2Label: '过载暴走态!',
    rewardName: '扫地机克星',
    rewardDesc: '开局合体协同槽 +15%（25% → 40%）',
    iconFile: 'boss_icon.png',
  },
  boss_vacuum_golem: {
    id: 'boss_vacuum_golem',
    name: '雷霆吸尘器魔像 G-IX',
    codeName: 'G-IX',
    firstWaveLabel: '第 10 / 30…波 · 第二轮',
    accentColor: '#6CE5FF',
    patternSummary: '强力旋风吸尘 · 雷霆落雷阵 · 电弧螺旋弹',
    phase2Label: '雷暴超频态!',
    rewardName: '绝缘蓬毛徽章',
    rewardDesc: '每局开局自带 +1 层静电蓬毛护盾',
    iconFile: 'boss_golem_icon.png',
  },
  boss_mecha_hound: {
    id: 'boss_mecha_hound',
    name: '机械狗王 K-9',
    codeName: 'K-9',
    firstWaveLabel: '第 15 / 35…波 · 第三轮',
    accentColor: '#FF6B4A',
    patternSummary: '扑咬锁链 · 声波咆哮 · 猎犬飞跃重扑',
    phase2Label: '狂吠猎杀态!',
    rewardName: '铁骨护心牌',
    rewardDesc: '每局双猫最大生命值额外 +16',
    iconFile: 'boss_hound_icon.png',
  },
  boss_nighthawk_drone: {
    id: 'boss_nighthawk_drone',
    name: '星辉夜鹰无人机 O-IV',
    codeName: 'O-IV',
    firstWaveLabel: '第 20 / 45…波 · 第四轮',
    accentColor: '#8CF2FF',
    patternSummary: '星羽扇射 · 星陨俯冲 · 穹顶流星阵',
    phase2Label: '星陨俯冲态!',
    rewardName: '星辉翎羽徽章',
    rewardDesc: '每局双猫基础移动速度额外 +8%',
    iconFile: 'boss_nighthawk_icon.png',
  },
  boss_espresso_titan: {
    id: 'boss_espresso_titan',
    name: '蒸汽浓缩咖啡泰坦 E-X',
    codeName: 'E-X',
    firstWaveLabel: '第 25 / 55…波 · 第五轮',
    accentColor: '#E8A85C',
    patternSummary: '高压蒸汽柱 · 浓缩沸泉阵 · 意式双臂旋压',
    phase2Label: '高压萃沸态!',
    rewardName: '浓缩鎏金徽章',
    rewardDesc: '每局双猫基础攻击伤害额外 +8%',
    iconFile: 'boss_espresso_icon.png',
  },
  boss_onsen_tanuki: {
    id: 'boss_onsen_tanuki',
    name: '晴雪温泉机械狸猫 T-VI',
    codeName: 'T-VI',
    firstWaveLabel: '第 30 / 60…波 · 第六轮',
    accentColor: '#62D4E6',
    patternSummary: '柚子爆弹阵 · 竹筒水炮齐射 · 温泉雾隐冲阵',
    phase2Label: '温泉雾隐态!',
    rewardName: '柚子暖汤徽章',
    rewardDesc: '每局双猫闪避冷却额外 -8%',
    iconFile: 'boss_onsen_icon.png',
  },
};

/** 全 Boss 制霸奖励说明 */
export const DUAL_BOSS_REWARD_NAME = '六冠至尊徽章';
export const DUAL_BOSS_REWARD_DESC = '击败全部六位 Boss 后，开局双猫能量额外 +15 且暴击率 +5%';

/** 创建空 Boss 图鉴记录 */
export function createEmptyBossCodex(): BossCodexData {
  return {
    boss_robovac: { defeated: false, kills: 0, firstWave: 0 },
    boss_vacuum_golem: { defeated: false, kills: 0, firstWave: 0 },
    boss_mecha_hound: { defeated: false, kills: 0, firstWave: 0 },
    boss_nighthawk_drone: { defeated: false, kills: 0, firstWave: 0 },
    boss_espresso_titan: { defeated: false, kills: 0, firstWave: 0 },
    boss_onsen_tanuki: { defeated: false, kills: 0, firstWave: 0 },
  };
}

/** 深拷贝/规范化 Boss 图鉴存档（容错旧版缺失字段） */
export function normalizeBossCodex(raw?: Partial<BossCodexData> | null): BossCodexData {
  const empty = createEmptyBossCodex();
  if (!raw) return empty;
  for (const id of BOSS_CODEX_ORDER) {
    const entry = raw[id];
    if (entry && typeof entry === 'object') {
      const kills = typeof entry.kills === 'number' && entry.kills >= 0 ? Math.floor(entry.kills) : 0;
      const defeated = Boolean(entry.defeated || kills > 0);
      const firstWave = typeof entry.firstWave === 'number' && entry.firstWave > 0 ? Math.floor(entry.firstWave) : 0;
      empty[id] = { defeated, kills, firstWave };
    }
  }
  return empty;
}

/** 判断指定敌人类型是否为 Boss */
export function isBossKind(kind: string): kind is BossKind {
  return (
    kind === 'boss_robovac' ||
    kind === 'boss_vacuum_golem' ||
    kind === 'boss_mecha_hound' ||
    kind === 'boss_nighthawk_drone' ||
    kind === 'boss_espresso_titan' ||
    kind === 'boss_onsen_tanuki'
  );
}

/** 统计已解锁 Boss 数量 */
export function countDefeatedBosses(codex: BossCodexData): number {
  return BOSS_CODEX_ORDER.reduce((sum, id) => sum + (codex[id]?.defeated ? 1 : 0), 0);
}

/** 根据图鉴解锁状态计算开局永久奖励加成 */
export function computeCodexBonuses(codex: BossCodexData): {
  startSynergyBonus: number;
  startShieldBonus: number;
  startMaxHpBonus: number;
  startMoveSpeedBonus: number;
  startAttackBonus: number;
  startDodgeCooldownBonus: number;
  startEnergyBonus: number;
  startCritBonus: number;
  dualMastered: boolean;
} {
  const mkv = Boolean(codex.boss_robovac?.defeated);
  const gix = Boolean(codex.boss_vacuum_golem?.defeated);
  const k9 = Boolean(codex.boss_mecha_hound?.defeated);
  const oiv = Boolean(codex.boss_nighthawk_drone?.defeated);
  const ex = Boolean(codex.boss_espresso_titan?.defeated);
  const tvi = Boolean(codex.boss_onsen_tanuki?.defeated);
  const dualMastered = mkv && gix && k9 && oiv && ex && tvi;
  return {
    startSynergyBonus: mkv ? 15 : 0,
    startShieldBonus: gix ? 1 : 0,
    startMaxHpBonus: k9 ? 16 : 0,
    startMoveSpeedBonus: oiv ? 0.08 : 0,
    startAttackBonus: ex ? 0.08 : 0,
    startDodgeCooldownBonus: tvi ? 0.08 : 0,
    startEnergyBonus: dualMastered ? 15 : 0,
    startCritBonus: dualMastered ? 0.05 : 0,
    dualMastered,
  };
}

/**
 * 记录一次 Boss 击破并返回是否首次解锁图鉴
 */
export function recordBossDefeat(
  codex: BossCodexData,
  bossKind: BossKind,
  wave: number,
): boolean {
  const entry = codex[bossKind];
  const wasDefeated = entry.defeated;
  entry.defeated = true;
  entry.kills += 1;
  if (!wasDefeated || entry.firstWave <= 0) {
    entry.firstWave = Math.max(1, Math.floor(wave));
  }
  return !wasDefeated;
}

/**
 * 双主角数值、色板与战斗特征配置
 * - Haru：银渐层英短，厚血稳重、三段银光重爪连击、招牌双黑后爪蹬踢击飞与震地重拍
 * - Chuyi：金棕虎斑长毛猫，高移速灵动、甩尾金色毛球/星弹连射与狮鬃咆哮波
 */

import type { CatConfig, CatId } from './types';

export const CAT_CONFIGS: Record<CatId, CatConfig> = {
  haru: {
    id: 'haru',
    name: 'Haru',
    title: '银霜重爪',
    subtitle: '银渐层英短 · 近战战士',
    maxHp: 130,
    moveSpeed: 84,
    radius: 10,
    dodgeSpeed: 225,
    dodgeDuration: 0.21,
    dodgeIFrames: 0.25,
    dodgeCooldown: 0.65,
    knockbackResist: 0.55,
    maxEnergy: 100,
    ultDuration: 0.58,
    comboDamage: [18, 22, 38],
    comboRange: [34, 38, 46],
    comboDuration: [0.22, 0.24, 0.34],
    stats: {
      hp: 5,
      atk: 5,
      spd: 3,
      rng: 2,
    },
    accentColor: '#6E7782',
    accentLight: '#DCE2EA',
    basicDesc: '银爪二连接「双黑后爪蹬踢」强力击飞',
    ultName: '银霜震地重拍',
    ultDesc: '跃起以标志性黑爪垫重踏，释放大范围震荡波',
    assistDesc: '重落震波击退周围敌人并造成 24 伤害',
  },
  chuyi: {
    id: 'chuyi',
    name: 'Chuyi',
    title: '金鬃迅影',
    subtitle: '金棕虎斑长毛 · 灵动法战',
    maxHp: 96,
    moveSpeed: 108,
    radius: 9,
    dodgeSpeed: 255,
    dodgeDuration: 0.22,
    dodgeIFrames: 0.29,
    dodgeCooldown: 0.52,
    knockbackResist: 0.2,
    maxEnergy: 100,
    ultDuration: 0.68,
    comboDamage: [14, 15, 29],
    comboRange: [30, 32, 36],
    comboDuration: [0.19, 0.21, 0.28],
    stats: {
      hp: 3,
      atk: 4,
      spd: 5,
      rng: 5,
    },
    accentColor: '#C6833E',
    accentLight: '#F4ECE0',
    basicDesc: '迅捷金爪连射星火，三段甩尾「金色毛球弹」',
    ultName: '狮鬃咆哮波',
    ultDesc: '霸气大张嘴炸鬃咆哮，释放多段扇形金色声波',
    assistDesc: '散射 3 枚金色星火并赋予短时加速',
  },
};

/** 切换援护冷却（秒） */
export const SWAP_COOLDOWN = 5.5;

/** 离场猫每秒缓慢休息恢复生命值 */
export const BENCH_REGEN_PER_SEC = 2.0;

/** 猫薄荷狂暴增益时长（秒） */
export const CATNIP_DURATION = 7.5;

/** 蓄力重击一阶门槛（秒） */
export const CHARGE_TIER1_TIME = 0.38;

/** 蓄力重击二阶满蓄门槛（秒） */
export const CHARGE_MAX_TIME = 0.85;

/** 蓄满后自动释放保护时间（秒） */
export const CHARGE_AUTO_RELEASE_TIME = 2.4;

/** 完美闪避判定窗口（闪避起步前多少秒内） */
export const PERFECT_DODGE_WINDOW = 0.16;

/** 完美闪避触发子弹时间持续时长（秒） */
export const BULLET_TIME_DURATION = 1.6;

/** 子弹时间下敌人与敌方电球时间流速倍率 */
export const BULLET_TIME_ENEMY_SCALE = 0.28;

/** 完美闪避后的瞬时满蓄力反击窗口（秒） */
export const COUNTER_CHARGE_WINDOW = 1.6;

/**
 * 双猫蓄力重击基础伤害常量（单源真理，供模拟层与平衡性回归测试共用）
 * - Haru 二阶（84）略高于三段连招总和（78），突出破甲重踢爆发定位；
 * - Chuyi 二阶主彗星（60）+ 左右双伴星（26×2）兼顾穿透清场与中远距轰击。
 */
export const CHARGE_BASE_DAMAGE = {
  haru: { tier1: 50, tier2: 84 },
  chuyi: { tier1: 42, tier2Comet: 60, tier2Wing: 26 },
} as const;

/**
 * 双猫专属大招基础伤害常量
 * - Haru 单段近战重踏震地（96），弥补近战贴身风险并匹配 Chuyi 狮吼波威慑力；
 * - Chuyi 三波三向扇形声波单发（22），远距三波 66、贴脸 Boss 最高 198。
 */
export const ULT_BASE_DAMAGE = {
  haruSlam: 96,
  chuyiRoarWave: 22,
} as const;

/** 获取另一只猫的 ID */
export function getPartnerCat(id: CatId): CatId {
  return id === 'haru' ? 'chuyi' : 'haru';
}

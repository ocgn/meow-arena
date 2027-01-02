/**
 * 《喵星竞技场（Meow Arena）》局外档案、成就徽章、全敌人图鉴、猫罐头与双猫小窝/皮肤系统
 *
 * 严格保持纯数据与纯函数实现（无 DOM / Canvas 依赖），持久化由入口层写入 localStorage。
 */

import { ARENA_THEME_ORDER } from './arena';
import { BOSS_CODEX_ORDER, createEmptyBossCodex } from './codex';
import {
  normalizeDisplayedToybox,
  normalizeToyboxList,
} from './toybox';
import type {
  AccessoryId,
  AccessorySlot,
  AchievementId,
  ArenaThemeId,
  BossCodexData,
  CatId,
  ChuyiSkinId,
  EnemyKind,
  EquippedAccessories,
  HaruSkinId,
  HighScoreData,
  MetaProgressData,
  NestDecorId,
  PolaroidFrameId,
  TitleId,
} from './types';

/** 拍立得相纸边框顺序（复用在此处避免 meta.ts 与 polaroid.ts 循环依赖） */
const VALID_POLAROID_FRAMES: readonly PolaroidFrameId[] = [
  'classic',
  'tour_six',
  'double_egg',
  'tour_deluxe',
] as const;

/** 局外档案持久化键名 */
export const META_STORAGE_KEY = 'meow-arena-meta-v1';

/** 各类行为对应的局外猫罐头奖励常量 */
export const CAN_REWARDS = {
  pickupCan: 3,
  eliteKill: 4,
  bossKill: 25,
  waveClear: 5,
} as const;

/** 全 11 种敌人图鉴静态定义（普通 3 + 精英 2 + Boss 6） */
export interface EnemyCodexDef {
  id: EnemyKind;
  name: string;
  tier: 'common' | 'elite' | 'boss';
  tierLabel: string;
  firstWaveLabel: string;
  accentColor: string;
  desc: string;
  sheetFile: string;
  frameW: number;
  frameH: number;
  /** 图鉴展示取第几帧 */
  previewFrame: number;
  /** 是否为 Boss 图鉴图标（若是则可直接复用 20×20 徽章） */
  iconFile?: string;
}

export const ENEMY_CODEX_ORDER: readonly EnemyKind[] = [
  'mouse',
  'yarn',
  'robovac',
  'elite_mouse',
  'elite_yarn',
  'boss_robovac',
  'boss_vacuum_golem',
  'boss_mecha_hound',
  'boss_nighthawk_drone',
  'boss_espresso_titan',
  'boss_onsen_tanuki',
] as const;

export const ENEMY_CODEX_DEFS: Record<EnemyKind, EnemyCodexDef> = {
  mouse: {
    id: 'mouse',
    name: '发条机械鼠',
    tier: 'common',
    tierLabel: '普通',
    firstWaveLabel: '第 1 波起',
    accentColor: '#C8D4E3',
    desc: '背后黄铜发条咔哒作响的小突袭手，靠近会短暂蓄力直线扑撞。',
    sheetFile: 'mouse_sheet.png',
    frameW: 24,
    frameH: 24,
    previewFrame: 0,
  },
  yarn: {
    id: 'yarn',
    name: '失控毛线怪',
    tier: 'common',
    tierLabel: '普通',
    firstWaveLabel: '第 1 波起',
    accentColor: '#FF7A6E',
    desc: '摇摆滚跳的暴躁绯红毛线团，血量更厚，喜欢蛇形走位逼近双猫。',
    sheetFile: 'yarn_sheet.png',
    frameW: 28,
    frameH: 28,
    previewFrame: 0,
  },
  robovac: {
    id: 'robovac',
    name: '扫地机器人先锋',
    tier: 'common',
    tierLabel: '普通',
    firstWaveLabel: '第 3 波起',
    accentColor: '#6CE5FF',
    desc: '开启红色激光预警线后高速直线冲刺，撞裂纸箱会短暂晕眩反弹。',
    sheetFile: 'robovac_sheet.png',
    frameW: 36,
    frameH: 36,
    previewFrame: 0,
  },
  elite_mouse: {
    id: 'elite_mouse',
    name: '强化发条鼠',
    tier: 'elite',
    tierLabel: '精英',
    firstWaveLabel: '第 3 波起',
    accentColor: '#FFE066',
    desc: '披着紫铁铆钉甲与亮银钻头的冠徽精英，锁定后发动高速二连冲刺。',
    sheetFile: 'elite_mouse_sheet.png',
    frameW: 28,
    frameH: 28,
    previewFrame: 0,
  },
  elite_yarn: {
    id: 'elite_yarn',
    name: '静电毛线球',
    tier: 'elite',
    tierLabel: '精英',
    firstWaveLabel: '第 4 波起',
    accentColor: '#8CF2FF',
    desc: '缠绕跳跃电弧的高危精英，释放贴地静电脉冲环并散射四向电球。',
    sheetFile: 'elite_yarn_sheet.png',
    frameW: 32,
    frameH: 32,
    previewFrame: 0,
  },
  boss_robovac: {
    id: 'boss_robovac',
    name: '巨型暴走扫地机 MK-V',
    tier: 'boss',
    tierLabel: 'Boss',
    firstWaveLabel: '第 5/15…波',
    accentColor: '#FF8B2E',
    desc: '重装冲刺轨、红圈重砸与旋转吸尘激光；半血进入「过载暴走态!」。',
    sheetFile: 'boss_robovac_sheet.png',
    frameW: 64,
    frameH: 64,
    previewFrame: 0,
    iconFile: 'boss_icon.png',
  },
  boss_vacuum_golem: {
    id: 'boss_vacuum_golem',
    name: '雷霆吸尘器魔像 G-IX',
    tier: 'boss',
    tierLabel: 'Boss',
    firstWaveLabel: '第 10/20…波',
    accentColor: '#9B8BFF',
    desc: '旋风吸尘牵引、垂直落雷阵与电弧螺旋弹；半血进入「雷暴超频态!」。',
    sheetFile: 'boss_vacuum_golem_sheet.png',
    frameW: 64,
    frameH: 64,
    previewFrame: 0,
    iconFile: 'boss_golem_icon.png',
  },
  boss_mecha_hound: {
    id: 'boss_mecha_hound',
    name: '机械狗王 K-9',
    tier: 'boss',
    tierLabel: 'Boss',
    firstWaveLabel: '第 15/35…波',
    accentColor: '#FF6B4A',
    desc: '扑咬锁链直突、扇形声波咆哮与飞跃重扑；半血进入「狂吠猎杀态!」。',
    sheetFile: 'boss_mecha_hound_sheet.png',
    frameW: 64,
    frameH: 64,
    previewFrame: 0,
    iconFile: 'boss_hound_icon.png',
  },
  boss_nighthawk_drone: {
    id: 'boss_nighthawk_drone',
    name: '星辉夜鹰无人机 O-IV',
    tier: 'boss',
    tierLabel: 'Boss',
    firstWaveLabel: '第 20/45…波',
    accentColor: '#8CF2FF',
    desc: '星羽扇射、高速星陨俯冲与穹顶流星阵；半血进入「星陨俯冲态!」。',
    sheetFile: 'boss_nighthawk_sheet.png',
    frameW: 64,
    frameH: 64,
    previewFrame: 0,
    iconFile: 'boss_nighthawk_icon.png',
  },
  boss_espresso_titan: {
    id: 'boss_espresso_titan',
    name: '蒸汽浓缩咖啡泰坦 E-X',
    tier: 'boss',
    tierLabel: 'Boss',
    firstWaveLabel: '第 25/55…波',
    accentColor: '#E8A85C',
    desc: '高压蒸汽柱喷射、浓缩沸泉涌爆与意式双臂旋压；半血进入「高压萃沸态!」。',
    sheetFile: 'boss_espresso_titan_sheet.png',
    frameW: 64,
    frameH: 64,
    previewFrame: 0,
    iconFile: 'boss_espresso_icon.png',
  },
  boss_onsen_tanuki: {
    id: 'boss_onsen_tanuki',
    name: '晴雪温泉机械狸猫 T-VI',
    tier: 'boss',
    tierLabel: 'Boss',
    firstWaveLabel: '第 30/60…波',
    accentColor: '#62D4E6',
    desc: '柚子爆弹阵、竹筒水炮齐射与雾隐瞬闪冲阵；半血进入「温泉雾隐态!」。',
    sheetFile: 'boss_onsen_tanuki_sheet.png',
    frameW: 64,
    frameH: 64,
    previewFrame: 0,
    iconFile: 'boss_onsen_icon.png',
  },
};

/** 成就徽章静态定义（26 枚，iconIndex 对应 achievements_sheet.png） */
export interface AchievementDef {
  id: AchievementId;
  name: string;
  desc: string;
  rewardCans: number;
  iconIndex: number;
  accentColor: string;
  rarity: 'common' | 'rare' | 'gold';
}

export const ACHIEVEMENT_ORDER: readonly AchievementId[] = [
  'first_paw',
  'wave_3_guard',
  'balcony_sunset',
  'study_night',
  'combo_25',
  'perfect_dodge_5',
  'duo_symphony',
  'box_breaker',
  'elite_hunter',
  'boss_slayer',
  'enemy_scholar',
  'can_collector',
  'sprint10_clear',
  'boss_rush_clear',
  'balanced_duo_mvp',
  'flawless_clear',
  'daily_dawn',
  'daily_streak_3',
  'daily_seed_hunter',
  'combo_rank_s',
  'combo_rank_ss',
  'combo_legend',
  'dash_cancel_master',
  'onsen_pilgrim',
  'tour_six_realms',
  'double_event_lucky',
] as const;

export const ACHIEVEMENT_DEFS: Record<AchievementId, AchievementDef> = {
  first_paw: {
    id: 'first_paw',
    name: '初展猫爪',
    desc: '首次击退任意敌人',
    rewardCans: 10,
    iconIndex: 0,
    accentColor: '#DCE2EA',
    rarity: 'common',
  },
  wave_3_guard: {
    id: 'wave_3_guard',
    name: '客厅小卫士',
    desc: '单局抵达第 3 波',
    rewardCans: 15,
    iconIndex: 1,
    accentColor: '#A8F088',
    rarity: 'common',
  },
  balcony_sunset: {
    id: 'balcony_sunset',
    name: '暮光漫步者',
    desc: '抵达「暮光阳台」场景',
    rewardCans: 20,
    iconIndex: 2,
    accentColor: '#F29379',
    rarity: 'common',
  },
  study_night: {
    id: 'study_night',
    name: '深夜跑酷王',
    desc: '抵达「深夜书房」场景',
    rewardCans: 30,
    iconIndex: 3,
    accentColor: '#8FB8FF',
    rarity: 'rare',
  },
  combo_25: {
    id: 'combo_25',
    name: '疾风连爪',
    desc: '单局达成 25 连击',
    rewardCans: 20,
    iconIndex: 4,
    accentColor: '#FFE066',
    rarity: 'rare',
  },
  perfect_dodge_5: {
    id: 'perfect_dodge_5',
    name: '残影大师',
    desc: '累计触发 5 次完美闪避子弹时间',
    rewardCans: 20,
    iconIndex: 5,
    accentColor: '#8CF2FF',
    rarity: 'rare',
  },
  duo_symphony: {
    id: 'duo_symphony',
    name: '双猫合鸣',
    desc: '释放 1 次合体连携技或羁绊唤醒',
    rewardCans: 20,
    iconIndex: 6,
    accentColor: '#F7C4D0',
    rarity: 'rare',
  },
  box_breaker: {
    id: 'box_breaker',
    name: '拆箱狂魔',
    desc: '累计拆毁 10 个纸箱',
    rewardCans: 15,
    iconIndex: 7,
    accentColor: '#E6B778',
    rarity: 'common',
  },
  elite_hunter: {
    id: 'elite_hunter',
    name: '皇冠猎手',
    desc: '累计击破 3 只精英怪',
    rewardCans: 25,
    iconIndex: 8,
    accentColor: '#FFD56B',
    rarity: 'rare',
  },
  boss_slayer: {
    id: 'boss_slayer',
    name: '吸尘器克星',
    desc: '击败任意一位大体型 Boss',
    rewardCans: 40,
    iconIndex: 9,
    accentColor: '#FF8B2E',
    rarity: 'gold',
  },
  enemy_scholar: {
    id: 'enemy_scholar',
    name: '全敌档案员',
    desc: '收集全部 11 种敌人图鉴',
    rewardCans: 50,
    iconIndex: 10,
    accentColor: '#C4A0FF',
    rarity: 'gold',
  },
  can_collector: {
    id: 'can_collector',
    name: '罐头富翁',
    desc: '累计拾取 15 个金枪鱼罐头',
    rewardCans: 30,
    iconIndex: 11,
    accentColor: '#FFE88A',
    rarity: 'gold',
  },
  sprint10_clear: {
    id: 'sprint10_clear',
    name: '极速十波通关者',
    desc: '通关「极速十波」竞速挑战模式',
    rewardCans: 35,
    iconIndex: 12,
    accentColor: '#6CEEFF',
    rarity: 'rare',
  },
  boss_rush_clear: {
    id: 'boss_rush_clear',
    name: '六冠连战制霸者',
    desc: '通关「Boss 连战」六连决战模式',
    rewardCans: 50,
    iconIndex: 13,
    accentColor: '#FF8B6B',
    rarity: 'gold',
  },
  balanced_duo_mvp: {
    id: 'balanced_duo_mvp',
    name: '双猫平分秋色',
    desc: '总输出 ≥ 300 且双猫各自占比达 40%–60%',
    rewardCans: 25,
    iconIndex: 14,
    accentColor: '#F7D774',
    rarity: 'rare',
  },
  flawless_clear: {
    id: 'flawless_clear',
    name: '无伤通关大师',
    desc: '在任意挑战模式中零承伤通关胜利',
    rewardCans: 60,
    iconIndex: 15,
    accentColor: '#98F2DB',
    rarity: 'gold',
  },
  daily_dawn: {
    id: 'daily_dawn',
    name: '每日破晓者',
    desc: '首次通关「每日挑战」固定种子',
    rewardCans: 30,
    iconIndex: 16,
    accentColor: '#FFD27A',
    rarity: 'rare',
  },
  daily_streak_3: {
    id: 'daily_streak_3',
    name: '连续三日守护',
    desc: '连续 3 天通关每日随机种子挑战',
    rewardCans: 55,
    iconIndex: 17,
    accentColor: '#FF9852',
    rarity: 'gold',
  },
  daily_seed_hunter: {
    id: 'daily_seed_hunter',
    name: '种子猎人',
    desc: '通关 3 种不同词条偏置的每日种子',
    rewardCans: 65,
    iconIndex: 18,
    accentColor: '#6CEEFF',
    rarity: 'gold',
  },
  combo_rank_s: {
    id: 'combo_rank_s',
    name: '锋芒毕露',
    desc: '累计 3 局达成 S 级连击挑战',
    rewardCans: 25,
    iconIndex: 19,
    accentColor: '#FFE066',
    rarity: 'rare',
  },
  combo_rank_ss: {
    id: 'combo_rank_ss',
    name: '双猫无双',
    desc: '单局达成 SS 级（40 连击）挑战',
    rewardCans: 35,
    iconIndex: 20,
    accentColor: '#FF9A5C',
    rarity: 'rare',
  },
  combo_legend: {
    id: 'combo_legend',
    name: '喵星传说',
    desc: '单局达成「喵星传说」（60 连击）',
    rewardCans: 60,
    iconIndex: 21,
    accentColor: '#FF94C6',
    rarity: 'gold',
  },
  dash_cancel_master: {
    id: 'dash_cancel_master',
    name: '取消拍大师',
    desc: '累计触发 10 次冲刺取消拍',
    rewardCans: 30,
    iconIndex: 22,
    accentColor: '#8CF2FF',
    rarity: 'rare',
  },
  onsen_pilgrim: {
    id: 'onsen_pilgrim',
    name: '晴雪温泉巡礼',
    desc: '抵达「晴雪露台温泉角」场景',
    rewardCans: 40,
    iconIndex: 23,
    accentColor: '#62D4E6',
    rarity: 'gold',
  },
  tour_six_realms: {
    id: 'tour_six_realms',
    name: '六界巡礼猫',
    desc: '无尽单局集齐全部 6 套主题',
    rewardCans: 60,
    iconIndex: 24,
    accentColor: '#7CEEFF',
    rarity: 'gold',
  },
  double_event_lucky: {
    id: 'double_event_lucky',
    name: '双倍欧皇喵',
    desc: '圆满完成 1 次无尽双倍事件彩蛋',
    rewardCans: 50,
    iconIndex: 25,
    accentColor: '#D99EFF',
    rarity: 'gold',
  },
};

/** 皮肤静态定义 */
export interface CatSkinDef<T extends string = string> {
  id: T;
  catId: CatId;
  name: string;
  desc: string;
  cost: number;
  swatchMain: string;
  swatchAccent: string;
  swatchEye: string;
  /** 可选：主题/季节限定角标文案（如「咖啡限定」「冬季限定」） */
  seasonLabel?: string;
  /** 可选：限定角标主题色 */
  seasonAccent?: string;
}

export const HARU_SKIN_ORDER: readonly HaruSkinId[] = [
  'classic',
  'blue_frost',
  'sakura_snow',
  'latte_cream',
] as const;
export const CHUYI_SKIN_ORDER: readonly ChuyiSkinId[] = [
  'classic',
  'crimson_lion',
  'moon_lynx',
  'winter_cocoa',
] as const;

export const HARU_SKINS: Record<HaruSkinId, CatSkinDef<HaruSkinId>> = {
  classic: {
    id: 'classic',
    catId: 'haru',
    name: '原版银渐层',
    desc: '经典洁净银白与炭灰毛尖，配深炭黑后爪垫',
    cost: 0,
    swatchMain: '#DCE2EA',
    swatchAccent: '#6E7782',
    swatchEye: '#8FA96B',
  },
  blue_frost: {
    id: 'blue_frost',
    catId: 'haru',
    name: '星夜蓝霜',
    desc: '冷调冰雾银蓝毛色与午夜钢蓝毛尖，保留标志黑爪垫',
    cost: 35,
    swatchMain: '#D8ECFF',
    swatchAccent: '#486C96',
    swatchEye: '#5ED6C6',
  },
  sakura_snow: {
    id: 'sakura_snow',
    catId: 'haru',
    name: '樱雪奶灰',
    desc: '微暖樱雾雪白配灰粉玫瑰毛尖，反差感满满',
    cost: 60,
    swatchMain: '#F8E3E8',
    swatchAccent: '#9F7482',
    swatchEye: '#C9AD6B',
  },
  latte_cream: {
    id: 'latte_cream',
    catId: 'haru',
    name: '拿铁奶霜',
    desc: '燕麦奶沫胸腹与烘烤摩卡渐变毛尖，配晴空冰蓝圆眼与黑爪垫',
    cost: 70,
    swatchMain: '#EDE0CE',
    swatchAccent: '#77583E',
    swatchEye: '#6CC0EE',
    seasonLabel: '咖啡限定',
    seasonAccent: '#E8A85C',
  },
};

export const CHUYI_SKINS: Record<ChuyiSkinId, CatSkinDef<ChuyiSkinId>> = {
  classic: {
    id: 'classic',
    catId: 'chuyi',
    name: '原版金棕虎斑',
    desc: '暖金琥珀虎斑配奶油狮鬃与黑色耳尖毛簇',
    cost: 0,
    swatchMain: '#C6833E',
    swatchAccent: '#F4ECE0',
    swatchEye: '#9AC66C',
  },
  crimson_lion: {
    id: 'crimson_lion',
    catId: 'chuyi',
    name: '夕阳赤狮',
    desc: '炽热晚霞赤橙被毛配暖桃香槟狮鬃，气场拉满',
    cost: 35,
    swatchMain: '#D15B38',
    swatchAccent: '#FFE4CE',
    swatchEye: '#D9E063',
  },
  moon_lynx: {
    id: 'moon_lynx',
    catId: 'chuyi',
    name: '月影金猞',
    desc: '月下香槟沙金毛色配象牙冷白狮鬃与碧蓝眼瞳',
    cost: 60,
    swatchMain: '#C2B086',
    swatchAccent: '#F0F4FA',
    swatchEye: '#67CFE3',
  },
  winter_cocoa: {
    id: 'winter_cocoa',
    catId: 'chuyi',
    name: '冬雪可可',
    desc: '醇厚热可可虎斑配雪白棉花糖狮鬃、金蜜眼与黑色耳尖毛簇',
    cost: 70,
    swatchMain: '#9A6D55',
    swatchAccent: '#F0F4FA',
    swatchEye: '#F0BC4D',
    seasonLabel: '冬季限定',
    seasonAccent: '#9CEBFF',
  },
};

/** 双猫小窝装扮静态定义（index 对应 nest_decor_sheet.png 帧序） */
export interface NestDecorDef {
  id: NestDecorId;
  name: string;
  desc: string;
  cost: number;
  frameIndex: number;
  accentColor: string;
  /** 可选：主题/季节限定角标文案 */
  seasonLabel?: string;
  /** 可选：限定角标主题色 */
  seasonAccent?: string;
}

export const NEST_DECOR_ORDER: readonly NestDecorId[] = [
  'default',
  'ribbon_cushion',
  'star_rug',
  'fish_crown',
  'cafe_nook',
  'onsen_nook',
] as const;

export const NEST_DECORS: Record<NestDecorId, NestDecorDef> = {
  default: {
    id: 'default',
    name: '素雅棉窝',
    desc: '柔软暖米色基础棉垫，双猫午睡的老地方',
    cost: 0,
    frameIndex: 0,
    accentColor: '#DFCBB0',
  },
  ribbon_cushion: {
    id: 'ribbon_cushion',
    name: '绯红蝴蝶结',
    desc: '绯红绒布枕边镶蕾丝花边，配一枚迷你金铃铛',
    cost: 25,
    frameIndex: 1,
    accentColor: '#F06A6A',
  },
  star_rug: {
    id: 'star_rug',
    name: '星月小夜灯',
    desc: '铺设靛蓝鎏金星月小圆毯，窝旁点亮暖黄小夜灯',
    cost: 45,
    frameIndex: 2,
    accentColor: '#8FB8FF',
  },
  fish_crown: {
    id: 'fish_crown',
    name: '黄金鱼干宝座',
    desc: '紫金天鹅绒皇家小窝，竖起闪亮小鱼干冠军小旗',
    cost: 75,
    frameIndex: 3,
    accentColor: '#FFE066',
  },
  cafe_nook: {
    id: 'cafe_nook',
    name: '雨夜咖啡窝',
    desc: '格子桌布焦糖拿铁爱心窝，配热拿铁杯与暖光铜灯',
    cost: 65,
    frameIndex: 4,
    accentColor: '#E8A85C',
    seasonLabel: '咖啡限定',
    seasonAccent: '#E8A85C',
  },
  onsen_nook: {
    id: 'onsen_nook',
    name: '桧木暖汤窝',
    desc: '青海波竹席桧木软窝，配金柚汤碟与雪见暖灯',
    cost: 70,
    frameIndex: 5,
    accentColor: '#75D9E6',
    seasonLabel: '温泉限定',
    seasonAccent: '#6CE0EB',
  },
};

/** 配饰槽位顺序与显示名称 */
export const ACCESSORY_SLOT_ORDER: readonly AccessorySlot[] = ['head', 'neck', 'face'] as const;

export const ACCESSORY_SLOT_LABELS: Record<AccessorySlot, string> = {
  head: '头饰',
  neck: '颈饰',
  face: '眼颊',
};

/** 双猫可叠戴像素配饰静态定义（iconIndex 对应 accessories_sheet.png / accessories_portrait_sheet.png） */
export interface AccessoryDef {
  id: AccessoryId;
  slot: AccessorySlot;
  name: string;
  desc: string;
  cost: number;
  iconIndex: number;
  accentColor: string;
  starter?: boolean;
  /** 可选：季节限定短角标（如「圣诞限定」「端午限定」「新春限定」） */
  seasonLabel?: string;
  /** 可选：季节限定角标主题色 */
  seasonAccent?: string;
}

export const ACCESSORY_ORDER: readonly AccessoryId[] = [
  'red_bow',
  'mini_crown',
  'reindeer_antlers',
  'yuzu_hat',
  'bell_collar',
  'star_scarf',
  'zongzi_bell',
  'winter_scarf',
  'onsen_yukata',
  'round_glasses',
  'blush_flower',
  'lantern_charm',
] as const;

export const ACCESSORY_DEFS: Record<AccessoryId, AccessoryDef> = {
  red_bow: {
    id: 'red_bow',
    slot: 'head',
    name: '绯红蝴蝶结',
    desc: '初始赠礼 · 丝绒双翼蝴蝶结配金芯',
    cost: 0,
    iconIndex: 0,
    accentColor: '#FF7886',
    starter: true,
  },
  mini_crown: {
    id: 'mini_crown',
    slot: 'head',
    name: '迷你金皇冠',
    desc: '鎏金三尖王冠镶红蓝双色宝石',
    cost: 45,
    iconIndex: 1,
    accentColor: '#FFE58F',
  },
  bell_collar: {
    id: 'bell_collar',
    slot: 'neck',
    name: '金铃铛领巾',
    desc: '珊瑚红三角领巾配亮金圆铃铛',
    cost: 22,
    iconIndex: 2,
    accentColor: '#FF9E8A',
  },
  star_scarf: {
    id: 'star_scarf',
    slot: 'neck',
    name: '星月小围巾',
    desc: '靛蓝针织围脖配弯月与奶油流苏',
    cost: 32,
    iconIndex: 3,
    accentColor: '#8FB8FF',
  },
  round_glasses: {
    id: 'round_glasses',
    slot: 'face',
    name: '学霸圆框镜',
    desc: '复古黄铜圆框配淡青透亮镜片',
    cost: 28,
    iconIndex: 4,
    accentColor: '#9CEBFF',
  },
  blush_flower: {
    id: 'blush_flower',
    slot: 'face',
    name: '樱花腮边贴',
    desc: '粉白五瓣小樱花配暖金小花蕊',
    cost: 18,
    iconIndex: 5,
    accentColor: '#FFB8D2',
  },
  reindeer_antlers: {
    id: 'reindeer_antlers',
    slot: 'head',
    name: '圣诞小鹿角',
    desc: '暖棕分叉鹿角配冬青叶与双红莓',
    cost: 38,
    iconIndex: 6,
    accentColor: '#E8AE70',
    seasonLabel: '圣诞限定',
    seasonAccent: '#FF7C8A',
  },
  zongzi_bell: {
    id: 'zongzi_bell',
    slot: 'neck',
    name: '端午粽子铃',
    desc: '五彩长命缕吊箬叶粽与小金铃',
    cost: 30,
    iconIndex: 7,
    accentColor: '#7CE08A',
    seasonLabel: '端午限定',
    seasonAccent: '#6CE08A',
  },
  lantern_charm: {
    id: 'lantern_charm',
    slot: 'face',
    name: '新春红灯笼',
    desc: '朱红金骨小宫灯配暖黄灯芯流苏',
    cost: 36,
    iconIndex: 8,
    accentColor: '#FF7B6B',
    seasonLabel: '新春限定',
    seasonAccent: '#FFAD5C',
  },
  winter_scarf: {
    id: 'winter_scarf',
    slot: 'neck',
    name: '冬日红白围巾',
    desc: '红白斜条针织围脖配白流苏',
    cost: 34,
    iconIndex: 9,
    accentColor: '#FF8A94',
    seasonLabel: '冬季限定',
    seasonAccent: '#9CEBFF',
  },
  yuzu_hat: {
    id: 'yuzu_hat',
    slot: 'head',
    name: '柚子头饰',
    desc: '粉边白手巾顶圆亮金柚与叶',
    cost: 36,
    iconIndex: 10,
    accentColor: '#FFE066',
    seasonLabel: '温泉限定',
    seasonAccent: '#FFE066',
  },
  onsen_yukata: {
    id: 'onsen_yukata',
    slot: 'neck',
    name: '温泉浴衣领',
    desc: '靛青青海波交领配绯红腰带',
    cost: 42,
    iconIndex: 11,
    accentColor: '#75C6E8',
    seasonLabel: '温泉限定',
    seasonAccent: '#6CE0EB',
  },
};

/** 胜场称号进度判定快照 */
export interface TitleProgressSnapshot {
  bestWave: number;
  sprint10Clears: number;
  bossRushClears: number;
  dailyClears: number;
  dailyBestStreak: number;
}

/** 胜场称号静态定义 */
export interface TitleDef {
  id: TitleId;
  name: string;
  desc: string;
  unlockText: string;
  accentColor: string;
  rarity: 'common' | 'rare' | 'gold';
}

export const TITLE_ORDER: readonly TitleId[] = [
  'newcomer',
  'living_guard',
  'sprint_runner',
  'triple_crown',
  'daily_keeper',
  'duo_maestro',
  'flawless_legend',
  'meow_emperor',
] as const;

export const TITLE_DEFS: Record<TitleId, TitleDef> = {
  newcomer: {
    id: 'newcomer',
    name: '见习铲屎官',
    desc: '初入喵星竞技场的新手领队',
    unlockText: '默认解锁',
    accentColor: '#DCE2EA',
    rarity: 'common',
  },
  living_guard: {
    id: 'living_guard',
    name: '客厅守护者',
    desc: '守护阳光客厅与扫地机展开正面对决',
    unlockText: '胜场 ≥ 1 或抵达第 5 波',
    accentColor: '#A8F088',
    rarity: 'common',
  },
  sprint_runner: {
    id: 'sprint_runner',
    name: '极速十波王',
    desc: '势如破竹闯过极速十波竞速试炼',
    unlockText: '通关「极速十波」≥ 1 次',
    accentColor: '#6CEEFF',
    rarity: 'rare',
  },
  triple_crown: {
    id: 'triple_crown',
    name: '六冠制霸者',
    desc: '连破 MK-V / G-IX / K-9 / O-IV / E-X / T-VI 六位强敌',
    unlockText: '通关「Boss 连战」≥ 1 次',
    accentColor: '#FF9A76',
    rarity: 'gold',
  },
  daily_keeper: {
    id: 'daily_keeper',
    name: '破晓守望猫',
    desc: '在每日固定种子挑战中凯旋归来',
    unlockText: '通关「每日挑战」≥ 1 次或连签 ≥ 3 天',
    accentColor: '#FFD27A',
    rarity: 'rare',
  },
  duo_maestro: {
    id: 'duo_maestro',
    name: '双猫合鸣大师',
    desc: '银霜与金鬃心意相通、默契齐鸣',
    unlockText: '达成「双猫平分秋色」或释放 ≥ 3 次合体技',
    accentColor: '#F7C4D0',
    rarity: 'rare',
  },
  flawless_legend: {
    id: 'flawless_legend',
    name: '无伤传说',
    desc: '以零承伤的华丽身法斩获挑战胜利',
    unlockText: '挑战模式无伤通关 ≥ 1 次',
    accentColor: '#98F2DB',
    rarity: 'gold',
  },
  meow_emperor: {
    id: 'meow_emperor',
    name: '喵星至高皇',
    desc: '历战六冠或收齐全敌图鉴的至高荣耀',
    unlockText: '累计胜场 ≥ 5 或全 11 种敌人图鉴集齐',
    accentColor: '#FFE066',
    rarity: 'gold',
  },
};

/** 创建空的双猫三槽配饰对象 */
export function createEmptyEquippedAccessories(): EquippedAccessories {
  return { head: null, neck: null, face: null };
}

/** 规范化单只猫咪的三槽配饰（剔除未解锁或错槽位的脏数据） */
export function normalizeEquippedAccessories(
  raw: Partial<EquippedAccessories> | null | undefined,
  unlocked?: readonly AccessoryId[],
): EquippedAccessories {
  const out = createEmptyEquippedAccessories();
  if (!raw || typeof raw !== 'object') return out;
  const allowSet = unlocked ? new Set<AccessoryId>(unlocked) : null;
  for (const slot of ACCESSORY_SLOT_ORDER) {
    const val = raw[slot];
    if (typeof val !== 'string' || !ACCESSORY_ORDER.includes(val as AccessoryId)) continue;
    const id = val as AccessoryId;
    if (ACCESSORY_DEFS[id].slot !== slot) continue;
    if (allowSet && !allowSet.has(id)) continue;
    out[slot] = id;
  }
  return out;
}

/** 统计累计挑战模式总胜场（极速十波 + Boss 连战 + 每日挑战） */
export function computeTotalWins(snapshot: Pick<TitleProgressSnapshot, 'sprint10Clears' | 'bossRushClears' | 'dailyClears'>): number {
  return Math.max(0, Math.floor(snapshot.sprint10Clears)) +
    Math.max(0, Math.floor(snapshot.bossRushClears)) +
    Math.max(0, Math.floor(snapshot.dailyClears));
}

/** 判断指定胜场称号是否已解锁 */
export function isTitleUnlocked(
  meta: MetaProgressData,
  titleId: TitleId,
  snapshot: TitleProgressSnapshot,
): boolean {
  const totalWins = computeTotalWins(snapshot);
  const s = meta.stats;
  switch (titleId) {
    case 'newcomer':
      return true;
    case 'living_guard':
      return totalWins >= 1 || snapshot.bestWave >= 5;
    case 'sprint_runner':
      return snapshot.sprint10Clears >= 1;
    case 'triple_crown':
      return snapshot.bossRushClears >= 1;
    case 'daily_keeper':
      return snapshot.dailyClears >= 1 || snapshot.dailyBestStreak >= 3;
    case 'duo_maestro':
      return s.totalBalancedDuoRuns >= 1 || s.totalDuoUlts >= 3;
    case 'flawless_legend':
      return s.totalFlawlessClears >= 1;
    case 'meow_emperor':
      return totalWins >= 5 || countDefeatedEnemies(meta) >= ENEMY_CODEX_ORDER.length;
  }
}

/** 获取当前已解锁的全部胜场称号列表 */
export function getUnlockedTitles(meta: MetaProgressData, snapshot: TitleProgressSnapshot): TitleId[] {
  return TITLE_ORDER.filter((id) => isTitleUnlocked(meta, id, snapshot));
}

/** 统计已解锁胜场称号数量 */
export function countUnlockedTitles(meta: MetaProgressData, snapshot: TitleProgressSnapshot): number {
  return getUnlockedTitles(meta, snapshot).length;
}

/** 统计指定猫咪当前已叠戴的配饰数量（0..3） */
export function countEquippedAccessories(acc: EquippedAccessories): number {
  return ACCESSORY_SLOT_ORDER.reduce((sum, slot) => sum + (acc[slot] ? 1 : 0), 0);
}

/** 创建空局外档案 */
export function createEmptyMetaProgress(): MetaProgressData {
  const enemyCodex = {} as MetaProgressData['enemyCodex'];
  for (const kind of ENEMY_CODEX_ORDER) {
    enemyCodex[kind] = { defeated: false, kills: 0, firstWave: 0 };
  }
  const achievements = {} as MetaProgressData['achievements'];
  for (const id of ACHIEVEMENT_ORDER) {
    achievements[id] = false;
  }
  return {
    cans: 0,
    totalCansEarned: 0,
    stats: {
      totalRuns: 0,
      totalKills: 0,
      totalEliteKills: 0,
      totalBossKills: 0,
      totalBoxesBroken: 0,
      totalCansPicked: 0,
      totalPerfectDodges: 0,
      totalDuoUlts: 0,
      totalChargeAttacks: 0,
      visitedThemes: ['living'],
      totalBalancedDuoRuns: 0,
      totalFlawlessClears: 0,
      totalEventsCompleted: 0,
      totalPatrolClears: 0,
      totalCatnipEvents: 0,
      totalDashCancels: 0,
      totalComboSRanks: 0,
      totalComboSSRanks: 0,
      totalComboLegendRanks: 0,
      totalTourCompletes: 0,
      totalDoubleEventsTriggered: 0,
      totalDoubleEventsCompleted: 0,
    },
    enemyCodex,
    achievements,
    unlockedHaruSkins: ['classic'],
    unlockedChuyiSkins: ['classic'],
    equippedHaruSkin: 'classic',
    equippedChuyiSkin: 'classic',
    unlockedNests: ['default'],
    equippedNest: 'default',
    unlockedAccessories: ['red_bow'],
    equippedHaruAccessories: createEmptyEquippedAccessories(),
    equippedChuyiAccessories: createEmptyEquippedAccessories(),
    equippedTitle: 'newcomer',
    unlockedToybox: [],
    displayedToybox: [],
    polaroidFrame: 'classic',
    polaroidStickers: true,
  };
}

/** 规范化并合并旧版最高分与 Boss 图鉴记录（向下兼容零丢档） */
export function normalizeMetaProgress(
  raw?: Partial<MetaProgressData> | null,
  legacyBossCodex?: Partial<BossCodexData> | null,
  legacyHighScore?: Partial<HighScoreData> | null,
): MetaProgressData {
  const out = createEmptyMetaProgress();

  if (raw && typeof raw === 'object') {
    if (typeof raw.cans === 'number' && Number.isFinite(raw.cans) && raw.cans >= 0) {
      out.cans = Math.floor(raw.cans);
    }
    if (typeof raw.totalCansEarned === 'number' && Number.isFinite(raw.totalCansEarned) && raw.totalCansEarned >= 0) {
      out.totalCansEarned = Math.floor(raw.totalCansEarned);
    }
    if (raw.stats && typeof raw.stats === 'object') {
      const s = raw.stats;
      const nonNeg = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
      out.stats.totalRuns = nonNeg(s.totalRuns);
      out.stats.totalKills = nonNeg(s.totalKills);
      out.stats.totalEliteKills = nonNeg(s.totalEliteKills);
      out.stats.totalBossKills = nonNeg(s.totalBossKills);
      out.stats.totalBoxesBroken = nonNeg(s.totalBoxesBroken);
      out.stats.totalCansPicked = nonNeg(s.totalCansPicked);
      out.stats.totalPerfectDodges = nonNeg(s.totalPerfectDodges);
      out.stats.totalDuoUlts = nonNeg(s.totalDuoUlts);
      out.stats.totalChargeAttacks = nonNeg(s.totalChargeAttacks);
      out.stats.totalBalancedDuoRuns = nonNeg(s.totalBalancedDuoRuns);
      out.stats.totalFlawlessClears = nonNeg(s.totalFlawlessClears);
      out.stats.totalEventsCompleted = nonNeg(s.totalEventsCompleted);
      out.stats.totalPatrolClears = nonNeg(s.totalPatrolClears);
      out.stats.totalCatnipEvents = nonNeg(s.totalCatnipEvents);
      out.stats.totalDashCancels = nonNeg(s.totalDashCancels);
      out.stats.totalComboSRanks = nonNeg(s.totalComboSRanks);
      out.stats.totalComboSSRanks = nonNeg(s.totalComboSSRanks);
      out.stats.totalComboLegendRanks = nonNeg(s.totalComboLegendRanks);
      out.stats.totalTourCompletes = nonNeg(s.totalTourCompletes);
      out.stats.totalDoubleEventsTriggered = nonNeg(s.totalDoubleEventsTriggered);
      out.stats.totalDoubleEventsCompleted = nonNeg(s.totalDoubleEventsCompleted);
      if (Array.isArray(s.visitedThemes)) {
        const validThemes = new Set<ArenaThemeId>();
        for (const t of s.visitedThemes) {
          if (ARENA_THEME_ORDER.includes(t as ArenaThemeId)) {
            validThemes.add(t as ArenaThemeId);
          }
        }
        if (validThemes.size > 0) {
          out.stats.visitedThemes = [...validThemes];
        }
      }
    }
    if (raw.enemyCodex && typeof raw.enemyCodex === 'object') {
      for (const kind of ENEMY_CODEX_ORDER) {
        const entry = raw.enemyCodex[kind];
        if (entry && typeof entry === 'object') {
          const kills = typeof entry.kills === 'number' && entry.kills >= 0 ? Math.floor(entry.kills) : 0;
          const defeated = Boolean(entry.defeated || kills > 0);
          const firstWave = typeof entry.firstWave === 'number' && entry.firstWave > 0 ? Math.floor(entry.firstWave) : 0;
          out.enemyCodex[kind] = { defeated, kills, firstWave };
        }
      }
    }
    if (raw.achievements && typeof raw.achievements === 'object') {
      for (const id of ACHIEVEMENT_ORDER) {
        out.achievements[id] = Boolean(raw.achievements[id]);
      }
    }
    if (Array.isArray(raw.unlockedHaruSkins)) {
      const valid = raw.unlockedHaruSkins.filter((s): s is HaruSkinId => HARU_SKIN_ORDER.includes(s as HaruSkinId));
      out.unlockedHaruSkins = [...new Set<HaruSkinId>(['classic', ...valid])];
    }
    if (Array.isArray(raw.unlockedChuyiSkins)) {
      const valid = raw.unlockedChuyiSkins.filter((s): s is ChuyiSkinId => CHUYI_SKIN_ORDER.includes(s as ChuyiSkinId));
      out.unlockedChuyiSkins = [...new Set<ChuyiSkinId>(['classic', ...valid])];
    }
    if (raw.equippedHaruSkin && out.unlockedHaruSkins.includes(raw.equippedHaruSkin)) {
      out.equippedHaruSkin = raw.equippedHaruSkin;
    }
    if (raw.equippedChuyiSkin && out.unlockedChuyiSkins.includes(raw.equippedChuyiSkin)) {
      out.equippedChuyiSkin = raw.equippedChuyiSkin;
    }
    if (Array.isArray(raw.unlockedNests)) {
      const valid = raw.unlockedNests.filter((n): n is NestDecorId => NEST_DECOR_ORDER.includes(n as NestDecorId));
      out.unlockedNests = [...new Set<NestDecorId>(['default', ...valid])];
    }
    if (raw.equippedNest && out.unlockedNests.includes(raw.equippedNest)) {
      out.equippedNest = raw.equippedNest;
    }
    if (Array.isArray(raw.unlockedAccessories)) {
      const valid = raw.unlockedAccessories.filter((a): a is AccessoryId =>
        ACCESSORY_ORDER.includes(a as AccessoryId),
      );
      out.unlockedAccessories = [...new Set<AccessoryId>(['red_bow', ...valid])];
    }
    out.equippedHaruAccessories = normalizeEquippedAccessories(
      raw.equippedHaruAccessories,
      out.unlockedAccessories,
    );
    out.equippedChuyiAccessories = normalizeEquippedAccessories(
      raw.equippedChuyiAccessories,
      out.unlockedAccessories,
    );
    if (raw.equippedTitle && TITLE_ORDER.includes(raw.equippedTitle)) {
      out.equippedTitle = raw.equippedTitle;
    }
    out.unlockedToybox = normalizeToyboxList(raw.unlockedToybox);
    out.displayedToybox = normalizeDisplayedToybox(raw.displayedToybox, out.unlockedToybox);
    if (
      raw.polaroidFrame &&
      VALID_POLAROID_FRAMES.includes(raw.polaroidFrame as PolaroidFrameId)
    ) {
      out.polaroidFrame = raw.polaroidFrame as PolaroidFrameId;
    }
    if (typeof raw.polaroidStickers === 'boolean') {
      out.polaroidStickers = raw.polaroidStickers;
    }
  }

  // 与旧版 Boss 图鉴同步，老玩家升级不丢失已击败的 MK-V / G-IX 记录
  const bossSource = legacyBossCodex ?? createEmptyBossCodex();
  let bossSynced = 0;
  for (const bossId of BOSS_CODEX_ORDER) {
    const legacy = bossSource[bossId];
    if (legacy && (legacy.defeated || legacy.kills > 0)) {
      const target = out.enemyCodex[bossId];
      target.defeated = true;
      target.kills = Math.max(target.kills, Math.floor(legacy.kills || 1));
      if (target.firstWave <= 0 && legacy.firstWave > 0) {
        target.firstWave = Math.floor(legacy.firstWave);
      }
      bossSynced += target.kills;
    }
  }
  out.stats.totalBossKills = Math.max(out.stats.totalBossKills, bossSynced);

  // 若旧存档已有高波次或高连击，温和标记已访问场景（不强行发奖，等玩家开局或打开核验）
  if (legacyHighScore && typeof legacyHighScore.bestWave === 'number') {
    if (legacyHighScore.bestWave >= 6 && !out.stats.visitedThemes.includes('balcony')) {
      out.stats.visitedThemes.push('balcony');
    }
    if (legacyHighScore.bestWave >= 11 && !out.stats.visitedThemes.includes('study')) {
      out.stats.visitedThemes.push('study');
    }
    if (legacyHighScore.bestWave >= 16 && !out.stats.visitedThemes.includes('greenhouse')) {
      out.stats.visitedThemes.push('greenhouse');
    }
    if (legacyHighScore.bestWave >= 21 && !out.stats.visitedThemes.includes('cafe')) {
      out.stats.visitedThemes.push('cafe');
    }
    if (legacyHighScore.bestWave >= 26 && !out.stats.visitedThemes.includes('onsen')) {
      out.stats.visitedThemes.push('onsen');
    }
  }

  return out;
}

/** 统计已解锁敌人图鉴数量 */
export function countDefeatedEnemies(meta: MetaProgressData): number {
  return ENEMY_CODEX_ORDER.reduce((sum, kind) => sum + (meta.enemyCodex[kind]?.defeated ? 1 : 0), 0);
}

/** 统计已解锁成就数量 */
export function countUnlockedAchievements(meta: MetaProgressData): number {
  return ACHIEVEMENT_ORDER.reduce((sum, id) => sum + (meta.achievements[id] ? 1 : 0), 0);
}

/** 记录敌人图鉴击破并返回是否首次发现/击破 */
export function recordEnemyDefeat(meta: MetaProgressData, kind: EnemyKind, wave: number): boolean {
  const entry = meta.enemyCodex[kind];
  const wasDefeated = entry.defeated;
  entry.defeated = true;
  entry.kills += 1;
  if (!wasDefeated || entry.firstWave <= 0) {
    entry.firstWave = Math.max(1, Math.floor(wave));
  }
  return !wasDefeated;
}

/** 记录抵达的场景主题 */
export function recordVisitedTheme(meta: MetaProgressData, themeId: ArenaThemeId): void {
  if (!meta.stats.visitedThemes.includes(themeId)) {
    meta.stats.visitedThemes.push(themeId);
  }
}

/** 获取指定皮肤定义（统一泛型便捷查询） */
export function getCatSkinDef(catId: CatId, skinId: string): CatSkinDef {
  if (catId === 'haru') {
    return HARU_SKINS[HARU_SKIN_ORDER.includes(skinId as HaruSkinId) ? (skinId as HaruSkinId) : 'classic'];
  }
  return CHUYI_SKINS[CHUYI_SKIN_ORDER.includes(skinId as ChuyiSkinId) ? (skinId as ChuyiSkinId) : 'classic'];
}

/** 判断某款皮肤是否已解锁 */
export function isCatSkinUnlocked(meta: MetaProgressData, catId: CatId, skinId: string): boolean {
  if (catId === 'haru') {
    return meta.unlockedHaruSkins.includes(skinId as HaruSkinId);
  }
  return meta.unlockedChuyiSkins.includes(skinId as ChuyiSkinId);
}

/** 评估全部 26 枚成就条件，自动解锁新达成成就并返回本次新解锁列表 */
export function evaluateAchievements(
  meta: MetaProgressData,
  snapshot: {
    wave: number;
    maxCombo: number;
    bestWave: number;
    bestCombo: number;
    sprint10Clears?: number;
    bossRushClears?: number;
    dailyClears?: number;
    dailyBestStreak?: number;
    dailyUniqueBiases?: number;
  },
): AchievementId[] {
  const s = meta.stats;
  const maxWave = Math.max(snapshot.wave, snapshot.bestWave);
  const maxCombo = Math.max(snapshot.maxCombo, snapshot.bestCombo);
  const defeatedCount = countDefeatedEnemies(meta);

  const checks: Record<AchievementId, boolean> = {
    first_paw: s.totalKills >= 1,
    wave_3_guard: maxWave >= 3,
    balcony_sunset: s.visitedThemes.includes('balcony'),
    study_night: s.visitedThemes.includes('study'),
    combo_25: maxCombo >= 25,
    perfect_dodge_5: s.totalPerfectDodges >= 5,
    duo_symphony: s.totalDuoUlts >= 1,
    box_breaker: s.totalBoxesBroken >= 10,
    elite_hunter: s.totalEliteKills >= 3,
    boss_slayer: s.totalBossKills >= 1,
    enemy_scholar: defeatedCount >= ENEMY_CODEX_ORDER.length,
    can_collector: s.totalCansPicked >= 15,
    sprint10_clear: (snapshot.sprint10Clears ?? 0) >= 1,
    boss_rush_clear: (snapshot.bossRushClears ?? 0) >= 1,
    balanced_duo_mvp: s.totalBalancedDuoRuns >= 1,
    flawless_clear: s.totalFlawlessClears >= 1,
    daily_dawn: (snapshot.dailyClears ?? 0) >= 1,
    daily_streak_3: (snapshot.dailyBestStreak ?? 0) >= 3,
    daily_seed_hunter: (snapshot.dailyUniqueBiases ?? 0) >= 3,
    combo_rank_s: s.totalComboSRanks >= 3,
    combo_rank_ss: s.totalComboSSRanks >= 1 || maxCombo >= 40,
    combo_legend: s.totalComboLegendRanks >= 1 || maxCombo >= 60,
    dash_cancel_master: s.totalDashCancels >= 10,
    onsen_pilgrim: s.visitedThemes.includes('onsen'),
    tour_six_realms: (s.totalTourCompletes ?? 0) >= 1,
    double_event_lucky: (s.totalDoubleEventsCompleted ?? 0) >= 1,
  };

  const newlyUnlocked: AchievementId[] = [];
  for (const id of ACHIEVEMENT_ORDER) {
    if (!meta.achievements[id] && checks[id]) {
      meta.achievements[id] = true;
      const reward = ACHIEVEMENT_DEFS[id].rewardCans;
      meta.cans += reward;
      meta.totalCansEarned += reward;
      newlyUnlocked.push(id);
    }
  }
  return newlyUnlocked;
}

/** 计算局外档案变更签名（供主循环按需持久化至 localStorage，避免每帧 JSON.stringify） */
export function getMetaSignature(meta: MetaProgressData): string {
  const s = meta.stats;
  const codexKills = ENEMY_CODEX_ORDER.reduce((acc, k) => acc + meta.enemyCodex[k].kills, 0);
  const achCount = countUnlockedAchievements(meta);
  return [
    meta.cans,
    meta.totalCansEarned,
    s.totalRuns,
    s.totalKills,
    s.totalEliteKills,
    s.totalBossKills,
    s.totalBoxesBroken,
    s.totalCansPicked,
    s.totalPerfectDodges,
    s.totalDuoUlts,
    s.totalChargeAttacks,
    s.totalBalancedDuoRuns,
    s.totalFlawlessClears,
    s.visitedThemes.join('.'),
    codexKills,
    achCount,
    meta.unlockedHaruSkins.join('.'),
    meta.unlockedChuyiSkins.join('.'),
    meta.equippedHaruSkin,
    meta.equippedChuyiSkin,
    meta.unlockedNests.join('.'),
    meta.equippedNest,
    meta.unlockedAccessories.join('.'),
    `${meta.equippedHaruAccessories.head ?? '-'}:${meta.equippedHaruAccessories.neck ?? '-'}:${meta.equippedHaruAccessories.face ?? '-'}`,
    `${meta.equippedChuyiAccessories.head ?? '-'}:${meta.equippedChuyiAccessories.neck ?? '-'}:${meta.equippedChuyiAccessories.face ?? '-'}`,
    meta.equippedTitle,
    meta.unlockedToybox.join('.'),
    meta.displayedToybox.join('.'),
    s.totalEventsCompleted,
    s.totalPatrolClears,
    s.totalCatnipEvents,
    s.totalDashCancels,
    s.totalComboSRanks,
    s.totalComboSSRanks,
    s.totalComboLegendRanks,
    s.totalTourCompletes,
    s.totalDoubleEventsTriggered,
    s.totalDoubleEventsCompleted,
    meta.polaroidFrame,
    meta.polaroidStickers ? 1 : 0,
  ].join('|');
}

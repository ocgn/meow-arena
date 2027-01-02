/**
 * 《喵星竞技场（Meow Arena）》核心类型、常量与数据结构定义
 * 注意：src/game/ 严禁依赖 DOM 或 Canvas，保证核心逻辑完全可测。
 */

/** 逻辑内部分辨率（16:9 高精细像素画布） */
export const CANVAS_WIDTH = 480;
export const CANVAS_HEIGHT = 270;

/** 客厅竞技场可活动地板边界（预留顶部墙面与四周踢脚线空间） */
export const ARENA_BOUNDS = {
  left: 24,
  right: 456,
  top: 66,
  bottom: 248,
} as const;

/** 主角标识 */
export type CatId = 'haru' | 'chuyi';

/** 游戏宏观状态 */
export type GamePhase = 'title' | 'playing' | 'upgrade' | 'paused' | 'gameover';

/** 竞技场场景主题标识（午后客厅 → 暮光阳台 → 深夜书房 → 暖阳温室 → 雨夜咖啡 → 晴雪温泉） */
export type ArenaThemeId = 'living' | 'balcony' | 'study' | 'greenhouse' | 'cafe' | 'onsen';

/** 游戏挑战模式标识（无尽守护 / 极速十波 / Boss 连战 / 每日挑战） */
export type GameMode = 'endless' | 'sprint10' | 'boss_rush' | 'daily';

/** 进阶 Boss 挑战词缀标识（狂暴加速 / 弹幕风暴 / 双倍精英，可自由叠选） */
export type BossAffixId = 'frenzy' | 'bullet_storm' | 'double_elite';

/** 竞技场随机小事件标识（罐头空投雨 / 黄金猫薄荷狂欢 / 突袭发条巡逻队） */
export type ArenaEventId = 'can_airdrop' | 'golden_catnip' | 'clockwork_patrol';

/** 空中降落伞空投补给实体（纯数据，由模拟层推进下落并在落地后转为 Pickup） */
export interface EventAirdrop {
  id: number;
  kind: PickupKind;
  x: number;
  /** 地面最终落点 Y 坐标（用于地面靶心预警与 Y-sort） */
  y: number;
  /** 当前距离地面的垂直高度（像素，降到 0 时落地生成真实 Pickup） */
  altitude: number;
  maxAltitude: number;
  fallSpeed: number;
  swayPhase: number;
}

/** 竞技场随机小事件运行时状态 */
export interface ArenaEventState {
  /** 当前激活的事件 ID（null 表示当前无事件） */
  activeId: ArenaEventId | null;
  /** 当前事件剩余持续秒数 */
  timer: number;
  /** 当前事件总持续秒数（用于渲染底部倒计时进度条） */
  duration: number;
  /** 当前波次已滚动尝试触发过事件（防止单波重复触发） */
  rolledThisWave: boolean;
  /** 本波开始进入 fighting 后等待触发事件的倒计时 */
  rollDelayTimer: number;
  /** 若上一波未触发事件则下一波保底触发（提升事件体感密度） */
  pityReady: boolean;
  /** 本局累计触发事件次数 */
  triggeredCount: number;
  /** 本局圆满完成（如提前歼灭巡逻队）次数 */
  completedCount: number;
  /** 上一次触发的事件 ID（尽量避免连续两波抽到同一事件） */
  lastEventId: ArenaEventId | null;
  /** 罐头空投雨：距离下次投放的倒计时 */
  airdropTimer: number;
  /** 罐头空投雨：剩余待投放个数 */
  airdropsRemaining: number;
  /** 罐头空投雨：当前正在空中飘落的空投实体 */
  airdrops: EventAirdrop[];
  /** 黄金猫薄荷狂欢：地面/人物星尘粒子节流计时 */
  sparkleTimer: number;
  /** 突袭发条巡逻队：本波生成的巡逻敌方实体 ID 列表 */
  patrolEnemyIds: number[];
  /** 突袭发条巡逻队：初始总人数（用于 HUD 进度显示 x/y） */
  patrolTotal: number;
  /** 双倍事件彩蛋副槽：当前副事件 ID（null 表示单事件模式） */
  secondaryActiveId: ArenaEventId | null;
  /** 副事件剩余持续秒数 */
  secondaryTimer: number;
  /** 副事件总持续秒数 */
  secondaryDuration: number;
  /** 当前是否正处于「双倍事件彩蛋」 */
  isDoubleEvent: boolean;
  /** 本局累计触发的双倍事件彩蛋次数 */
  doubleEventCount: number;
  /** 双倍事件圆满完成奖励是否待发放 */
  doubleBonusPending: boolean;
  /** 本轮双倍事件是否全部达成（未因巡逻队超时失格） */
  doubleBonusEligible: boolean;
}

/** 每日随机种子词条偏置标识 */
export type DailyBiasId =
  | 'frost_ember_feast'
  | 'static_zoomies'
  | 'lucky_jackpot'
  | 'heavy_brawler'
  | 'duo_symphony'
  | 'glass_cannon';

/** 每日随机种子挑战完整配置（纯数据，由北京时间日期键确定性生成） */
export interface DailyChallengeConfig {
  dateKey: string;
  seed: number;
  seedCode: string;
  startTheme: ArenaThemeId;
  biasId: DailyBiasId;
  biasName: string;
  biasShortTag: string;
  biasDesc: string;
  biasAccentColor: string;
  favoredUpgrades: UpgradeId[];
  bossW5: BossKind;
  bossW10: BossKind;
}

/** 每日挑战持久化纪录（独立键存放，跨天自动刷新今日成绩并维护连签统计） */
export interface DailyRecord {
  totalDailyClears: number;
  lastPlayedDate: string;
  /** 最近一次通关每日挑战的北京时间日期键（用于连签判定与断签检测） */
  lastClearedDate: string;
  /** 当前连续通关天数（昨日或今日已通时维持；超过 1 天未通自动归零） */
  currentStreak: number;
  /** 历史最高连续通关天数 */
  bestStreak: number;
  /** 已通关过的不同词条偏置主题列表（最多 6 种，用于「种子猎人」成就） */
  clearedBiases: DailyBiasId[];
  todayDateKey: string;
  todayCleared: boolean;
  todayBestScore: number;
  todayBestTime: number;
  allTimeBestScore: number;
}

/** 肉鸽强化词条标识（12 张） */
export type UpgradeId =
  | 'sharp_claws'
  | 'crit_pounce'
  | 'static_fluff'
  | 'catnip_frenzy'
  | 'chubby_heart'
  | 'double_fish'
  | 'black_paw_force'
  | 'zoomies_dash'
  | 'duo_bond'
  | 'frost_paw'
  | 'ember_spark'
  | 'lucky_can';

/** 词条协同羁绊标识 */
export type SynergyId = 'frost_ember' | 'static_chain' | 'can_jackpot';

/** 可互动滚动毛线球（趣味客厅物理装饰） */
export interface DecorYarnBall {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  spin: number;
}

/** 角色动画状态（对应精灵表行索引） */
export type CatAnimState = 'idle' | 'run' | 'attack' | 'dodge' | 'ult' | 'hurt' | 'victory' | 'charge';

/** 敌人类型（含精英怪变种与六位多阶段 Boss） */
export type EnemyKind =
  | 'mouse'
  | 'yarn'
  | 'robovac'
  | 'elite_mouse'
  | 'elite_yarn'
  | 'boss_robovac'
  | 'boss_vacuum_golem'
  | 'boss_mecha_hound'
  | 'boss_nighthawk_drone'
  | 'boss_espresso_titan'
  | 'boss_onsen_tanuki';

/** Boss 类型标识（用于图鉴与解锁奖励） */
export type BossKind =
  | 'boss_robovac'
  | 'boss_vacuum_golem'
  | 'boss_mecha_hound'
  | 'boss_nighthawk_drone'
  | 'boss_espresso_titan'
  | 'boss_onsen_tanuki';

/** 单个 Boss 图鉴解锁记录 */
export interface BossCodexEntry {
  defeated: boolean;
  kills: number;
  firstWave: number;
}

/** Boss 图鉴持久化结构 */
export type BossCodexData = Record<BossKind, BossCodexEntry>;

/** 敌人图鉴单条记录 */
export interface EnemyCodexEntry {
  defeated: boolean;
  kills: number;
  firstWave: number;
}

/** 26 枚成就徽章标识 */
export type AchievementId =
  | 'first_paw'
  | 'wave_3_guard'
  | 'balcony_sunset'
  | 'study_night'
  | 'combo_25'
  | 'perfect_dodge_5'
  | 'duo_symphony'
  | 'box_breaker'
  | 'elite_hunter'
  | 'boss_slayer'
  | 'enemy_scholar'
  | 'can_collector'
  | 'sprint10_clear'
  | 'boss_rush_clear'
  | 'balanced_duo_mvp'
  | 'flawless_clear'
  | 'daily_dawn'
  | 'daily_streak_3'
  | 'daily_seed_hunter'
  | 'combo_rank_s'
  | 'combo_rank_ss'
  | 'combo_legend'
  | 'dash_cancel_master'
  | 'onsen_pilgrim'
  | 'tour_six_realms'
  | 'double_event_lucky';

/** Haru 可解锁配色皮肤标识 */
export type HaruSkinId = 'classic' | 'blue_frost' | 'sakura_snow' | 'latte_cream';

/** Chuyi 可解锁配色皮肤标识 */
export type ChuyiSkinId = 'classic' | 'crimson_lion' | 'moon_lynx' | 'winter_cocoa';

/** 双猫小窝装扮标识（6 套：常规 4 套 + 主题限定 2 套） */
export type NestDecorId =
  | 'default'
  | 'ribbon_cushion'
  | 'star_rug'
  | 'fish_crown'
  | 'cafe_nook'
  | 'onsen_nook';

/** 双猫像素外观配饰槽位（支持三槽同时叠戴） */
export type AccessorySlot = 'head' | 'neck' | 'face';

/** 双猫可解锁像素外观配饰标识（12 款：常规 6 款 + 季节/主题限定 6 款） */
export type AccessoryId =
  | 'red_bow'
  | 'mini_crown'
  | 'bell_collar'
  | 'star_scarf'
  | 'round_glasses'
  | 'blush_flower'
  | 'reindeer_antlers'
  | 'zongzi_bell'
  | 'lantern_charm'
  | 'winter_scarf'
  | 'yuzu_hat'
  | 'onsen_yukata';

/** 单只猫咪当前三槽叠戴配饰状态 */
export interface EquippedAccessories {
  head: AccessoryId | null;
  neck: AccessoryId | null;
  face: AccessoryId | null;
}

/** 胜场称号标识（8 枚，依据胜场、模式通关、连签与图鉴自动解锁） */
export type TitleId =
  | 'newcomer'
  | 'living_guard'
  | 'sprint_runner'
  | 'triple_crown'
  | 'daily_keeper'
  | 'duo_maestro'
  | 'flawless_legend'
  | 'meow_emperor';

/** 拍立得合照相纸边框样式标识（复古象牙白 / 六界巡礼框 / 双倍彩蛋框 / 星辉典藏框） */
export type PolaroidFrameId = 'classic' | 'tour_six' | 'double_egg' | 'tour_deluxe';

import type { ComboStyleState } from './combo-style';
import type { CustomRoomState } from './custom-room';
import type { EndlessTrialState } from './endless-trial';
import type { MicroChallengeId, MicroChallengeState } from './micro-challenges';
import type { MilestoneToastState } from './milestone-toast';
import type { ToyboxItemId } from './toybox';
import type { WeatherState } from './weather';

/** 累计生涯统计 */
export interface LifetimeStats {
  totalRuns: number;
  totalKills: number;
  totalEliteKills: number;
  totalBossKills: number;
  totalBoxesBroken: number;
  totalCansPicked: number;
  totalPerfectDodges: number;
  totalDuoUlts: number;
  totalChargeAttacks: number;
  visitedThemes: ArenaThemeId[];
  /** 达成双猫平分秋色（各自输出 40%–60% 且总伤 ≥ 300）的对局数 */
  totalBalancedDuoRuns: number;
  /** 在挑战模式中零承伤通关胜利的次数 */
  totalFlawlessClears: number;
  /** 累计完成的竞技场随机小事件次数（解锁「毛线逗猫棒」） */
  totalEventsCompleted: number;
  /** 累计限时全歼「突袭发条巡逻队」次数（解锁「发条小鱼」） */
  totalPatrolClears: number;
  /** 累计完成「黄金猫薄荷狂欢」次数（解锁「黄金猫薄荷罐」） */
  totalCatnipEvents: number;
  /** 累计触发「冲刺取消拍」次数（解锁「取消拍大师」与「传说节拍金铃」） */
  totalDashCancels: number;
  /** 累计单局达成 S 级连击挑战里程碑次数（解锁「锋芒毕露」） */
  totalComboSRanks: number;
  /** 累计单局达成 SS 级连击挑战里程碑次数（解锁「双猫无双」） */
  totalComboSSRanks: number;
  /** 累计单局达成「喵星传说」连击挑战里程碑次数（解锁「喵星传说」） */
  totalComboLegendRanks: number;
  /** 累计在无尽守护单局集齐全部 6 套主题完成「六主题全巡礼」次数 */
  totalTourCompletes: number;
  /** 累计在无尽守护触发「双倍事件彩蛋」次数 */
  totalDoubleEventsTriggered: number;
  /** 累计在无尽守护圆满完成「双倍事件彩蛋」次数 */
  totalDoubleEventsCompleted: number;
}

/** 局外持久化档案（猫罐头、全敌人图鉴、成就徽章、双猫皮肤、小窝装扮与玩具箱纪念品） */
export interface MetaProgressData {
  cans: number;
  totalCansEarned: number;
  stats: LifetimeStats;
  enemyCodex: Record<EnemyKind, EnemyCodexEntry>;
  achievements: Record<AchievementId, boolean>;
  unlockedHaruSkins: HaruSkinId[];
  unlockedChuyiSkins: ChuyiSkinId[];
  equippedHaruSkin: HaruSkinId;
  equippedChuyiSkin: ChuyiSkinId;
  unlockedNests: NestDecorId[];
  equippedNest: NestDecorId;
  /** 已解锁像素外观配饰列表（默认赠予绯红蝴蝶结） */
  unlockedAccessories: AccessoryId[];
  /** Haru 当前三槽叠戴配饰 */
  equippedHaruAccessories: EquippedAccessories;
  /** Chuyi 当前三槽叠戴配饰 */
  equippedChuyiAccessories: EquippedAccessories;
  /** 当前佩戴的胜场称号 */
  equippedTitle: TitleId;
  /** 已解锁的「喵星玩具箱」像素纪念品列表 */
  unlockedToybox: ToyboxItemId[];
  /** 当前摆上猫窝旁胡桃木陈列垫与拍立得悬浮架的纪念品（最多 3 件） */
  displayedToybox: ToyboxItemId[];
  /** 当前选用的 800×960 拍立得相纸边框样式（默认复古象牙白） */
  polaroidFrame: PolaroidFrameId;
  /** 是否在拍立得合照中显示已解锁的巡礼/双倍彩蛋像素贴纸 */
  polaroidStickers: boolean;
}

/** Boss 招牌攻击模式（MK-V 三段 / G-IX 三段 / K-9 三段 / O-IV 三段 / E-X 三段 / T-VI 三段） */
export type BossPattern =
  | 'none'
  | 'charge'
  | 'slam'
  | 'spin_laser'
  | 'suction'
  | 'lightning_strikes'
  | 'arc_burst'
  | 'chain_lunge'
  | 'bark_wave'
  | 'hound_leap'
  | 'feather_fan'
  | 'star_dive'
  | 'meteor_sweep'
  | 'steam_surge'
  | 'crema_geyser'
  | 'espresso_whirl'
  | 'yuzu_bomb'
  | 'bamboo_cannon'
  | 'onsen_mist';

/** Boss 落雷阵锁定目标点 */
export interface BossStrikeTarget {
  x: number;
  y: number;
  radius: number;
}

/** 掉落道具类型 */
export type PickupKind = 'fish' | 'catnip' | 'can';

/** 静态或可破坏场景道具类型（纸箱 / 猫爬架 / 书房可推倒小书堆 / 阳台可碎陶花盆 / 温室青釉山茶花盆栽 / 咖啡角可碎陶瓷马克杯 / 晴雪温泉柚子木桶） */
export type ObstacleKind =
  | 'box'
  | 'catTower'
  | 'bookStack'
  | 'planter'
  | 'greenhousePot'
  | 'cafeMug'
  | 'onsenTub';

/** 招式训练道场木桩类型（静止稻草猫耳桩 / 定时发射预警软球演武桩） */
export type TrainingDummyKind = 'straw' | 'sparring';

/** 招式训练道场 5 项核心招式检核标识 */
export type TrainingDrillId = 'combo3' | 'charge2' | 'perfect_dodge' | 'swap_assist' | 'duo_ult';

/** 训练道场木桩实体（不死回弹、可摇晃、可演武发射预警弹球） */
export interface TrainingDummy {
  id: number;
  kind: TrainingDummyKind;
  label: string;
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  radius: number;
  hp: number;
  maxHp: number;
  flashTimer: number;
  wobbleTimer: number;
  wobbleDir: 1 | -1;
  attackCooldown: number;
  windupTimer: number;
  orbAngle: number;
  totalDamage: number;
  /** 默契连携标记（记录最近一次命中的猫咪、有效期与目标冷却） */
  tandemMarkCat?: CatId;
  tandemMarkTimer?: number;
  tandemCooldown?: number;
}

/** 训练道场单次伤害时间戳样本（用于 3 秒滚动 DPS 计算） */
export interface TrainingDamageEntry {
  time: number;
  amount: number;
}

/** 招式训练道场运行态（独立隔离，严禁写入历史/成就/图鉴/最高分） */
export interface TrainingState {
  active: boolean;
  /** 右侧演武木桩是否定时发射慢速预警弹球 */
  sparringEnabled: boolean;
  /** 是否自动保持满大招能量与满合体协同槽 */
  autoRefill: boolean;
  damageLog: TrainingDamageEntry[];
  currentDps: number;
  peakHit: number;
  lastHit: number;
  recentHitTimer: number;
  sessionHits: number;
  perfectDodgeCount: number;
  completedDrills: TrainingDrillId[];
  lastActionTag: string;
}

/** 二维向量 */
export interface Vec2 {
  x: number;
  y: number;
}

/** 角色静态配置 */
export interface CatConfig {
  id: CatId;
  name: string;
  title: string;
  subtitle: string;
  maxHp: number;
  moveSpeed: number;
  /** 物理碰撞半径（像素） */
  radius: number;
  /** 闪避速度 */
  dodgeSpeed: number;
  /** 闪避持续时间（秒） */
  dodgeDuration: number;
  /** 闪避无敌时长（秒） */
  dodgeIFrames: number;
  /** 闪避冷却时间（秒） */
  dodgeCooldown: number;
  /** 击退抗性（0..1，越大越不易被击退） */
  knockbackResist: number;
  /** 大招能量上限 */
  maxEnergy: number;
  /** 大招展示时长（秒） */
  ultDuration: number;
  /** 三段连招伤害 */
  comboDamage: readonly [number, number, number];
  /** 三段连招攻击半径/射程 */
  comboRange: readonly [number, number, number];
  /** 三段连招前摇+挥击持续时间（秒） */
  comboDuration: readonly [number, number, number];
  /** 属性条（1..5 星，用于选角展示） */
  stats: {
    hp: number;
    atk: number;
    spd: number;
    rng: number;
  };
  /** 主题色（用于 HUD 与特效） */
  accentColor: string;
  accentLight: string;
  /** 技能简介（选角界面展示） */
  basicDesc: string;
  ultName: string;
  ultDesc: string;
  assistDesc: string;
}

/** 单只猫咪运行时状态 */
export interface CatVitalState {
  id: CatId;
  hp: number;
  maxHp: number;
  energy: number;
  maxEnergy: number;
  fainted: boolean;
}

/** 当前出战猫咪实例状态 */
export interface PlayerState {
  activeCat: CatId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** 朝向角（弧度） */
  aimAngle: number;
  /** 精灵水平翻转（1 向右，-1 向左） */
  facing: 1 | -1;
  radius: number;
  anim: CatAnimState;
  animTime: number;
  /** 连招步数（0 未攻击，1..3 当前段数） */
  comboStep: 0 | 1 | 2 | 3;
  attackTimer: number;
  attackDuration: number;
  /** 攻击命中帧是否已触发（防止同一挥击重复判伤） */
  attackHitDone: boolean;
  /** 允许衔接下一段的窗口计时器 */
  comboWindowTimer: number;
  /** 攻击缓冲（手感优化） */
  attackBuffered: boolean;
  /** 冲刺取消后开启的「节拍追击」增益窗口（秒） */
  dashCancelTimer: number;
  /** 当前这段连招是否由「冲刺取消拍」追击强化触发 */
  attackCancelBoost: boolean;
  /** 连续无缝冲刺取消计数（断连或窗口过期归零） */
  dashCancelChain: number;
  /** 天气共鸣步距累积（轻雪留印 / 暖风飘叶蓬毛，纯运行态） */
  weatherStepDist: number;
  /** 左右猫爪交替标记（1 右爪，-1 左爪） */
  weatherStepSide: 1 | -1;
  /** 轻雪中胜利踩奶原地交替盖印计时器 */
  kneadPrintTimer: number;
  /** 闪避计时器 */
  dodgeTimer: number;
  dodgeCooldown: number;
  dodgeDirX: number;
  dodgeDirY: number;
  /** 单次闪避期间已被「深夜跑酷」擦伤的敌人 ID，避免同一帧重复扣血 */
  dodgeHitIds: number[];
  /** 单次闪避是否已触发完美闪避子弹时间 */
  perfectDodgeUsed: boolean;
  /** 完美闪避后的瞬时满蓄力反击窗口（秒） */
  counterChargeTimer: number;
  /** 是否正在按住蓄力重击 */
  chargeActive: boolean;
  /** 当前已蓄力时长（秒） */
  chargeTimer: number;
  /** 已播放的蓄力档位提示音（0/1/2） */
  chargeTierNotified: 0 | 1 | 2;
  /** 蓄力重击释放后的专属动作计时器 */
  chargeAttackTimer: number;
  /** 蓄力重击动作总时长 */
  chargeAttackDuration: number;
  /** 当前释放的蓄力档位（0/1/2） */
  chargeAttackTier: 0 | 1 | 2;
  /** 蓄力重击命中帧是否已触发 */
  chargeAttackHitDone: boolean;
  /** 当前蓄力重击是否由完美闪避反击瞬发 */
  chargeAttackCounter: boolean;
  /** 大招计时器 */
  ultTimer: number;
  ultPulseCount: number;
  /** 无敌帧计时器 */
  invulnTimer: number;
  /** 受击硬直计时器 */
  hurtTimer: number;
  /** 受击闪白计时器 */
  flashTimer: number;
  /** 双猫切换冷却 */
  swapCooldown: number;
  /** 猫薄荷狂暴增益剩余秒数 */
  catnipTimer: number;
  /** 当前剩余静电蓬毛护盾层数（每波自动补满） */
  shieldCharges: number;
  /** 双猫合体协同值（0..maxSynergy） */
  synergy: number;
  maxSynergy: number;
  /** 各猫独立生命与能量 */
  roster: Record<CatId, CatVitalState>;
}

/** 双猫合体连携技变体：Haru 主导「银霜彗星破甲阵」/ Chuyi 主导「金鬃万象狮吼潮」 */
export type DuoUltVariant = 'haru_comet' | 'chuyi_roar';

/** 双猫合体连携技同屏演出状态 */
export interface DuoUltState {
  active: boolean;
  /** 伙伴阵亡时触发的绝境「羁绊唤醒」模式 */
  reviveMode: boolean;
  /** 主导猫咪（单人为出战猫，双人共鸣为收尾合拍猫） */
  leadCat?: CatId;
  /** 非复活态终结演出变体 */
  variant?: DuoUltVariant;
  /** 是否为双人同屏合作模式下双按共鸣触发的强化合体技 */
  coopResonance?: boolean;
  timer: number;
  duration: number;
  centerX: number;
  centerY: number;
  aimAngle: number;
  haruX: number;
  haruY: number;
  haruJump: number;
  haruFacing: 1 | -1;
  haruAnim: CatAnimState;
  haruAnimTime: number;
  chuyiX: number;
  chuyiY: number;
  chuyiFacing: 1 | -1;
  chuyiAnim: CatAnimState;
  chuyiAnimTime: number;
  /** 阶段触发位掩码：1=Haru重砸，2=Chuyi狮吼fan，4=双猫终结共鸣环 */
  phaseFlags: number;
}

/** 敌人行为状态 */
export type EnemyBehavior = 'chase' | 'windup' | 'dash' | 'recover';

/** 敌人运行时实体 */
export interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  scoreValue: number;
  facing: 1 | -1;
  behavior: EnemyBehavior;
  behaviorTimer: number;
  dashDirX: number;
  dashDirY: number;
  animTime: number;
  flashTimer: number;
  stunTimer: number;
  attackCooldown: number;
  /** 扫地机器人或精英跳撞/脉冲提示角度 */
  telegraphAngle: number;
  /** 是否为精英怪变种 */
  isElite: boolean;
  /** 强化发条鼠连续冲刺剩余段数 */
  eliteDashCount: number;
  /** 是否为大体型多阶段 Boss */
  isBoss: boolean;
  /** Boss 阶段（1 常规巡航，2 半血过载暴走） */
  bossPhase: 1 | 2;
  /** Boss 当前正在执行的攻击模式 */
  bossPattern: BossPattern;
  /** Boss 攻击轮换序号（0 冲刺 -> 1 红圈重砸 -> 2 旋转激光） */
  bossCycleStep: number;
  /** Boss 名称与阶段副标题 */
  bossName: string;
  bossSubtitle: string;
  /** Boss 旋转激光当前角度 */
  bossLaserAngle: number;
  /** Boss 地面红圈重砸锁定坐标与半径 */
  bossSlamTargetX: number;
  bossSlamTargetY: number;
  bossSlamRadius: number;
  /** Boss 激光束命中短冷却（防止单帧多段重复扣血） */
  bossLaserHitCd: number;
  /** 雷霆魔像落雷阵锁定目标集合 */
  bossStrikeTargets: BossStrikeTarget[];
  /** 雷霆魔像电弧弹幕螺旋发射计时与轮次 */
  bossVolleyTimer: number;
  bossVolleyStep: number;
  /** 机械狗王 K-9 锁链扑咬锚点与二阶段连扑剩余次数 */
  bossChainEndX: number;
  bossChainEndY: number;
  bossChainCount: number;
  /** 银霜寒爪减速状态剩余秒数与减速比例（0..1） */
  frostTimer: number;
  frostRatio: number;
  /** 银霜彗星破甲阵易伤剩余秒数与增伤比例（如 0.25 表示额外承受 +25% 伤害） */
  armorBreakTimer?: number;
  armorBreakRatio?: number;
  /** 琥珀火尾灼烧剩余秒数、跳伤间隔计时器与单跳伤害 */
  burnTimer: number;
  burnTickTimer: number;
  burnDamage: number;
  /** 冰火双爪融爆冷却（防止同一目标连帧高频触发） */
  meltCooldown: number;
  /** 最近一次命中的猫咪来源（用于灼烧/融爆等持续伤害精确归属至战斗简报） */
  lastHitBy?: CatId;
  /** 默契连携标记（主猫或 AI 伙伴命中后留下，另一只猫追击触发协同爆伤） */
  tandemMarkCat?: CatId;
  tandemMarkTimer?: number;
  tandemCooldown?: number;
}

/** 敌方投射物（静电毛线球电球 / Boss 过载炽红尘球） */
export interface EnemyOrb {
  id: number;
  kind: 'static_orb' | 'plasma_orb';
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  life: number;
  maxLife: number;
}

/** 投射物（Chuyi 金色毛球/星弹、狮吼声波、双猫共鸣波等） */
export interface Projectile {
  id: number;
  ownerCat: CatId;
  kind: 'spark' | 'starball' | 'comet' | 'roarwave' | 'duo_wave';
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  radius: number;
  damage: number;
  knockback: number;
  life: number;
  maxLife: number;
  pierceLeft: number;
  hitEnemyIds: number[];
  hitObstacleIds: number[];
  /** 是否为双猫合体终结共鸣波（伤害按 Haru / Chuyi 50%/50% 均分归属简报） */
  sharedDuo?: boolean;
  /** 是否由智能 AI 伙伴猫发射（用于轻量音效、减缓顿帧/震屏并精准控制能量/协同获取） */
  fromCompanion?: boolean;
  /** 金辉暮霞天气共鸣：标记狮吼波是否呈现暖金虹彩折射强化效果 */
  goldenRefract?: boolean;
}

/** 竞技场障碍物（纸箱/书堆/花盆可破坏互动，猫爬架不可破坏） */
export interface Obstacle {
  id: number;
  kind: ObstacleKind;
  x: number;
  y: number;
  /** 底部碰撞矩形半宽/半高（符合 2.5D 轻俯视） */
  halfW: number;
  halfH: number;
  hp: number;
  maxHp: number;
  flashTimer: number;
  destructible: boolean;
  /** 可互动摇晃计时器（秒，用于书堆/花盆轻推时的像素晃动反馈） */
  wobbleTimer?: number;
  /** 推倒/摇晃方向（-1 左，1 右） */
  toppleDirX?: number;
  /** 撞击/轻推冷却（秒），防止贴边每帧重复触发抖动 */
  pushCooldown?: number;
}

/** 地面掉落道具 */
export interface Pickup {
  id: number;
  kind: PickupKind;
  x: number;
  y: number;
  bobPhase: number;
  life: number;
  /** 标记由「罐头幸运星」额外蹦出的奖励补给，防止连锁递归生成 */
  isBonus?: boolean;
}

/** 视觉粒子（模拟层输出纯数据，渲染层负责像素绘制） */
export type ParticleKind =
  | 'slash'
  | 'kick_ring'
  | 'slam_ring'
  | 'spark'
  | 'fur_silver'
  | 'fur_gold'
  | 'wood_chip'
  | 'dust'
  | 'heal_plus'
  | 'afterimage'
  | 'roar_arc'
  | 'static_arc'
  | 'crit_star'
  | 'duo_ring'
  | 'time_ring'
  | 'charge_ring'
  | 'boss_ring'
  | 'lightning_bolt'
  | 'sonic_cone'
  | 'heart'
  | 'note'
  | 'sweat'
  | 'anger'
  | 'chain_lightning'
  | 'steam_burst'
  | 'lucky_star'
  | 'paper_leaf'
  | 'petal'
  | 'steam_puff'
  | 'tandem_burst'
  | 'frost_matrix'
  | 'comet_drop'
  | 'roar_tide'
  | 'dash_cancel_ring'
  | 'combo_beat_star'
  | 'paw_print'
  | 'frost_prism'
  | 'sun_prism';

export interface Particle {
  kind: ParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  colorAlt?: string;
  /** 可选：用于残影剪影着色的像素色调 */
  tintColor?: string;
  /** 可选：用于链式闪电等连线特效的终点坐标 */
  targetX?: number;
  targetY?: number;
  angle: number;
  life: number;
  maxLife: number;
  catId?: CatId;
  anim?: CatAnimState;
  animTime?: number;
  facing?: 1 | -1;
}

/** 像素伤害/提示跳字 */
export interface FloatingText {
  text: string;
  x: number;
  y: number;
  vy: number;
  color: string;
  life: number;
  maxLife: number;
  scale?: number;
}

/** 离散音效事件（由渲染/音频层消费并清空） */
export type AudioEventType =
  | 'slash_haru'
  | 'kick_haru'
  | 'slam_haru'
  | 'slash_chuyi'
  | 'star_chuyi'
  | 'roar_chuyi'
  | 'dodge'
  | 'swap'
  | 'hit_enemy'
  | 'enemy_ko'
  | 'player_hurt'
  | 'box_hit'
  | 'box_break'
  | 'pickup_fish'
  | 'pickup_catnip'
  | 'pickup_can'
  | 'wave_start'
  | 'wave_clear'
  | 'robovac_warn'
  | 'gameover'
  | 'select'
  | 'crit_hit'
  | 'shield_block'
  | 'upgrade_open'
  | 'upgrade_pick'
  | 'duo_start'
  | 'duo_finale'
  | 'duo_revive'
  | 'elite_spawn'
  | 'elite_zap'
  | 'mouse_charge'
  | 'charge_ready'
  | 'charge_full'
  | 'charge_release_haru'
  | 'charge_release_chuyi'
  | 'perfect_dodge'
  | 'boss_spawn'
  | 'boss_phase2'
  | 'boss_slam'
  | 'boss_laser'
  | 'boss_ko'
  | 'boss_suction'
  | 'boss_thunder'
  | 'boss_chain'
  | 'boss_bark'
  | 'boss_wing'
  | 'boss_meteor'
  | 'boss_steam'
  | 'boss_geyser'
  | 'boss_yuzu'
  | 'boss_water'
  | 'boss_mist'
  | 'scene_shift'
  | 'achievement_unlock'
  | 'shop_buy'
  | 'skin_equip'
  | 'synergy_unlock'
  | 'synergy_melt'
  | 'synergy_zap'
  | 'synergy_lucky'
  | 'run_victory'
  | 'book_topple'
  | 'planter_break'
  | 'pot_shatter'
  | 'mug_shatter'
  | 'onsen_splash'
  | 'command_switch'
  | 'tandem_strike'
  | 'event_airdrop'
  | 'event_catnip'
  | 'event_patrol'
  | 'event_clear'
  | 'skit_blip_haru'
  | 'skit_blip_chuyi'
  | 'duo_comet_matrix'
  | 'duo_roar_tide'
  | 'dash_cancel'
  | 'combo_rank_up'
  | 'weather_shift'
  | 'weather_resonance'
  | 'double_event'
  | 'tour_complete';

export interface AudioEvent {
  type: AudioEventType;
  /** 音量倍率（默认 1） */
  gain?: number;
}

/** 外部输入快照 */
export interface InputState {
  moveX: number;
  moveY: number;
  aimX: number;
  aimY: number;
  hasAim: boolean;
  /** 边沿触发（当帧按下） */
  attackPressed: boolean;
  attackHeld: boolean;
  /** 持续按住蓄力重击（L / C / 鼠标中键 / 触控蓄力键） */
  chargeHeld: boolean;
  dodgePressed: boolean;
  ultPressed: boolean;
  swapPressed: boolean;
  duoUltPressed: boolean;
  /** 无鼠标光标时是否启用最近敌人自动瞄准（主要用于移动端虚拟触控） */
  autoAim?: boolean;
}

/** 最高记录持久化结构 */
export interface HighScoreData {
  bestScore: number;
  bestWave: number;
  bestCombo: number;
}

/** 单局战斗简报历史条目（用于档案「战绩回顾」最近 5 局持久化展示） */
export interface BattleHistoryEntry {
  id: number;
  /** 结算时间戳（毫秒；纯模拟层置 0，由浏览器入口层落盘前填充） */
  endedAt: number;
  mode: GameMode;
  modeName: string;
  arenaTheme: ArenaThemeId;
  victory: boolean;
  wave: number;
  maxWaves: number;
  score: number;
  maxCombo: number;
  kills: number;
  durationSec: number;
  formattedDuration: string;
  rank: 'S+' | 'S' | 'A' | 'B' | 'C';
  rankColor: string;
  haruDamage: number;
  chuyiDamage: number;
  totalDamage: number;
  haruSharePct: number;
  chuyiSharePct: number;
  mvpCat: CatId;
  haruSkin: HaruSkinId;
  chuyiSkin: ChuyiSkinId;
  perfectDodges: number;
  dodgeAttempts: number;
  perfectDodgeRatePct: number;
  damageTaken: number;
  shieldBlocks: number;
  crits: number;
  maxSingleHit: number;
  chargeAttacks: number;
  duoUlts: number;
  cansEarned: number;
  topUpgrades: {
    id: UpgradeId;
    name: string;
    stacks: number;
    iconIndex: number;
    accentColor: string;
    rarity: 'common' | 'rare';
  }[];
  activeSynergies: {
    id: SynergyId;
    name: string;
    accentColor: string;
  }[];
  /** 可选：每日随机种子挑战元数据（供历史列表与 PNG 分享战报卡展示） */
  dailyDateKey?: string;
  dailySeedCode?: string;
  dailyBiasName?: string;
  /** 可选：限时微挑战标签（Boss 残影速通 / 每日精英悬赏） */
  microKind?: MicroChallengeId;
  microBossKind?: BossKind;
  microLabel?: string;
  microStars?: 0 | 1 | 2 | 3;
  /** 可选：本局激活的进阶 Boss 挑战词缀快照 */
  affixes?: BossAffixId[];
  /** 可选：结算时刻佩戴的胜场称号、双猫配饰、小窝装扮与陈列纪念品快照（供战绩卡与拍立得合照 PNG 复原） */
  equippedTitle?: TitleId;
  haruAccessories?: EquippedAccessories;
  chuyiAccessories?: EquippedAccessories;
  nestDecor?: NestDecorId;
  displayedToybox?: ToyboxItemId[];
  /** 可选：结算时刻选用的拍立得相纸边框与贴纸开关快照 */
  polaroidFrame?: PolaroidFrameId;
  polaroidStickers?: boolean;
}

/** 挑战模式独立通关纪录（localStorage 独立键持久化，向后兼容旧版存档） */
export interface ModeRecords {
  sprint10Clears: number;
  /** 极速十波最佳通关秒数（0 表示尚未通关） */
  bestSprintTime: number;
  bestSprintScore: number;
  bossRushClears: number;
  /** Boss 连战最佳通关秒数（0 表示尚未通关） */
  bestBossRushTime: number;
  bestBossRushScore: number;
}

/** 单局实时战斗简报统计（供结算界面展示输出占比、完美闪避率等） */
export interface RunStats {
  damageByCat: Record<CatId, number>;
  damageTaken: number;
  shieldBlocks: number;
  dodgeAttempts: number;
  chargeAttacks: number;
  duoUlts: number;
  crits: number;
  maxSingleHit: number;
  maxSingleHitCat: CatId;
  /** 本局触发双猫「默契连携」协同追击的总次数 */
  tandemStrikes?: number;
}

/** 玩家主动下达给 AI 伙伴的三档战术指令（护主 / 突袭 / 风筝） */
export type CompanionCommand = 'guard' | 'assault' | 'kite';

/** 智能猫咪 AI 伙伴当前帧实时行为态 */
export type CompanionTactic = 'follow' | 'engage' | 'evade' | 'assist' | 'resting';

/** 智能猫咪 AI 援护跟随伙伴运行时状态（实验开关默认关闭） */
export interface CompanionState {
  /** 实验开关是否开启（控制局内是否生成另一只猫咪并肩作战） */
  enabled: boolean;
  /** 当前对局中 AI 伙伴是否实际在场 */
  active: boolean;
  /** 当前由 AI 托管的伙伴猫 ID（始终与 player.activeCat 互为另一只） */
  catId: CatId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  aimAngle: number;
  facing: 1 | -1;
  radius: number;
  anim: CatAnimState;
  animTime: number;
  tactic: CompanionTactic;
  /** 三段连招当前段数（0 未攻击，1..3） */
  comboStep: 0 | 1 | 2 | 3;
  attackTimer: number;
  attackDuration: number;
  attackHitDone: boolean;
  attackCooldown: number;
  /** 伙伴招牌小援护技冷却（Haru 银霜护卫拍 / Chuyi 金鬃微吼波） */
  assistCooldown: number;
  /** 闪避冲刺状态 */
  dodgeTimer: number;
  dodgeCooldown: number;
  dodgeDirX: number;
  dodgeDirY: number;
  invulnTimer: number;
  /** 天气共鸣步距累积（AI 伙伴在轻雪/暖风中同样留印/飘叶） */
  weatherStepDist?: number;
  weatherStepSide?: 1 | -1;
  hurtTimer: number;
  flashTimer: number;
  /** 环绕跟随相位（弧度） */
  orbitPhase: number;
  /** 玩家主动下达的战术指令（护主 / 突袭 / 风筝） */
  command: CompanionCommand;
  /** 切换战术指令时头顶弹显 16×16 像素徽章的剩余秒数 */
  commandBannerTimer: number;
  /** 切换战术指令防连跳冷却（秒） */
  commandCooldown: number;
  /** 双猫「默契连携」叠加层数（0..3，满层进入「心意相通」） */
  syncStacks: number;
  /** 默契层数持续计时（秒） */
  syncTimer: number;
  /** 本局累计触发的「默契连携」次数 */
  tandemCount: number;
}

/** 本地双人同屏合作模式运行时状态（P1 固定 Haru，P2 固定 Chuyi；默认关闭） */
export interface CoopState {
  /** 是否开启双人同屏合作模式（与 AI 伙伴实验开关互斥） */
  enabled: boolean;
  /** 当前对局是否处于双人同屏实战中 */
  active: boolean;
  /** P1（Haru）按下合体键后等待 P2 双按共鸣的剩余秒数 */
  p1PressTimer: number;
  /** P2（Chuyi）按下合体键后等待 P1 双按共鸣的剩余秒数 */
  p2PressTimer: number;
  /** 存活方贴近倒下队友时的读条拉起进度（0..1） */
  reviveProgress: number;
  /** 当前正在拉起的倒下队友猫咪 ID */
  reviveTarget: CatId | null;
}

/** 实时 DPS 浮窗单次伤害样本（用于 3 秒滚动总 DPS 与双猫分项统计） */
export interface LiveDpsSample {
  time: number;
  haru: number;
  chuyi: number;
}

/** 局内可选实时 DPS 小浮窗运行时状态（纯显示态，不写入榜单或存档） */
export interface LiveDpsState {
  samples: LiveDpsSample[];
  totalDps: number;
  haruDps: number;
  chuyiDps: number;
  peakDps: number;
  peakHit: number;
}

/** 双猫对话气泡小剧场表情标识 */
export type SkitMood = 'calm' | 'smug' | 'shock' | 'happy' | 'roar' | 'sleepy';

/** 双猫对话气泡小剧场触发时机 */
export type SkitTrigger = 'intro' | 'boss_ko' | 'victory';

/** 小剧场单条台词 */
export interface SkitLine {
  speaker: CatId;
  mood: SkitMood;
  text: string;
  duration?: number;
}

/** 小剧场完整剧本定义 */
export interface SkitScript {
  id: string;
  trigger: SkitTrigger;
  lines: readonly SkitLine[];
}

/** 双猫对话气泡小剧场运行时状态（非阻塞演出，不影响游戏随机流与核心计时） */
export interface SkitState {
  /** 是否开启剧情小剧场（默认 true，玩家可在设置中关闭） */
  enabled: boolean;
  /** 当前是否有正在播出的小剧场 */
  active: boolean;
  scriptId: string | null;
  trigger: SkitTrigger | null;
  lineIndex: number;
  visibleChars: number;
  typeTimer: number;
  holdTimer: number;
  lastBlipChar: number;
  lines: SkitLine[];
  /** 最近一次凯旋剧本 ID（供结算面板支持一键「重看剧场」） */
  lastVictoryScriptId: string | null;
}

/** 双猫羁绊剧情图鉴持久化数据（独立存储键 meow-arena-skit-codex-v1） */
export interface SkitCodexData {
  /** 已收录并可随时重温的剧本 ID 列表 */
  seenIds: string[];
}

/** 完整游戏世界状态 */
export interface GameState {
  phase: GamePhase;
  selectedStartCat: CatId;
  /** 玩家在选角界面预选的开局场景主题 */
  selectedStartTheme: ArenaThemeId;
  /** 玩家在选角界面预选的挑战模式 */
  selectedStartMode: GameMode;
  /** 玩家在选角界面勾选的进阶 Boss 挑战词缀（持久化，默认空数组） */
  selectedAffixes: BossAffixId[];
  /** 当前对局开局时锁定的 Boss 挑战词缀快照（局内切换不污染当前局战报） */
  activeAffixes: BossAffixId[];
  /** 当前对局激活的游戏模式 */
  mode: GameMode;
  /** 本局是否已达成模式通关胜利（true 时复用 gameover 阶段呈现凯旋简报） */
  victory: boolean;
  /** 本局纯战斗有效用时（秒，排除暂停/选卡/结算停留时间） */
  runDuration: number;
  /** 连续强化选卡剩余次数（Boss 连战每场击败 Boss 后可连续挑选 2 张强化词条） */
  pendingUpgradePicks: number;
  /** 当前战斗激活的场景主题 */
  arenaTheme: ArenaThemeId;
  /** 场景主题切换幕布过渡计时器（秒） */
  themeTransitionTimer: number;
  time: number;
  player: PlayerState;
  enemies: Enemy[];
  enemyOrbs: EnemyOrb[];
  projectiles: Projectile[];
  obstacles: Obstacle[];
  pickups: Pickup[];
  particles: Particle[];
  floatingTexts: FloatingText[];
  audioEvents: AudioEvent[];
  /** 波次控制 */
  wave: number;
  waveState: 'intro' | 'fighting' | 'clear';
  waveTimer: number;
  pendingSpawns: EnemyKind[];
  spawnTimer: number;
  /** 得分与连击 */
  score: number;
  kills: number;
  perfectDodges: number;
  combo: number;
  comboTimer: number;
  maxCombo: number;
  /** 连击评级（C→B→A→S→SS→喵星传说）与冲刺取消拍统计态 */
  comboStyle: ComboStyleState;
  /** 战斗打击感反馈 */
  hitstopTimer: number;
  /** 完美闪避子弹时间剩余秒数 */
  bulletTimeTimer: number;
  shakeTimer: number;
  shakeMagnitude: number;
  /** 仅用于大招瞬间聚光暗角 */
  ultSpotlightTimer: number;
  /** 双猫合体连携技同屏演出状态 */
  duoUlt: DuoUltState;
  /** 切换援护横幅提示计时 */
  bannerText: string;
  bannerTimer: number;
  /** 已弹出「精英来袭」横幅的波次（避免同波多只精英重复刷屏） */
  eliteBannerShownWave: number;
  /** 肉鸽强化词条叠层与待选列表 */
  upgrades: Record<UpgradeId, number>;
  upgradeChoices: UpgradeId[];
  totalUpgradesTaken: number;
  /** 「静电连环」暴击弹射链式闪电的内部冷却（秒） */
  chainZapCooldown: number;
  /** 客厅可互动滚动毛线球 */
  decorBall: DecorYarnBall;
  /** 最高记录 */
  highScore: HighScoreData;
  newBestScore: boolean;
  /** Boss 图鉴与永久解锁记录 */
  bossCodex: BossCodexData;
  /** 本局新解锁的 Boss 图鉴 ID（供结算界面高亮庆祝） */
  newBossUnlocks: BossKind[];
  /** 局外档案（猫罐头、全敌人图鉴、成就徽章、双猫皮肤与小窝装扮） */
  meta: MetaProgressData;
  /** 本局新解锁的成就徽章 ID（供结算界面庆祝） */
  newAchievements: AchievementId[];
  /** 游戏内成就里程碑实时弹窗队列状态（纯展示态，不写入存档） */
  milestoneToasts: MilestoneToastState;
  /** 本局新解锁的胜场称号 ID（供结算界面庆祝） */
  newTitles: TitleId[];
  /** 本局新解锁的「喵星玩具箱」像素纪念品 ID（供结算界面庆祝） */
  newToyboxUnlocks: ToyboxItemId[];
  /** 本局累计获得的局外猫罐头 */
  runCansEarned: number;
  /** 本局精细战斗简报统计 */
  runStats: RunStats;
  /** 挑战模式通关纪录 */
  modeRecords: ModeRecords;
  /** 本局是否刷新了当前挑战模式的最佳通关/得分纪录 */
  newModeRecord: boolean;
  /** 最近 5 局战斗简报历史记录（按新到旧倒序排列） */
  battleHistory: BattleHistoryEntry[];
  /** 当日每日随机种子挑战配置（按北京时间日期键生成） */
  dailyConfig: DailyChallengeConfig;
  /** 每日随机种子挑战持久化纪录 */
  dailyRecord: DailyRecord;
  /** 招式训练木桩房运行态（独立隔离，零污染存档） */
  training: TrainingState;
  /** 招式训练木桩房实体列表 */
  trainingDummies: TrainingDummy[];
  /** 自定义挑战房沙盒运行态（自由配置波次/Boss/词缀/词条，严格零污染存档） */
  customRoom: CustomRoomState;
  /** 限时微挑战运行态（Boss 残影速通 / 每日精英悬赏，独立持久化） */
  micro: MicroChallengeState;
  /** 智能猫咪 AI 援护跟随伙伴状态（实验开关，默认关闭） */
  companion: CompanionState;
  /** 本地双人同屏合作模式状态（默认关闭；与 AI 伙伴互斥） */
  coop: CoopState;
  /** 双人合作模式下 P2（Chuyi）的独立角色状态（未开启双人时为 null） */
  p2: PlayerState | null;
  /** 竞技场随机小事件运行时状态（道场与 W1 严禁触发，走伪随机流兼容每日种子） */
  arenaEvent: ArenaEventState;
  /** 无尽守护动态天气与「六主题全巡礼」运行时状态 */
  weather: WeatherState;
  /** 无尽守护「巡礼周目词缀 / 高波次双 Boss 同屏试炼」开关与局内运行态 */
  endlessTrial: EndlessTrialState;
  /** 可选实时 DPS 小浮窗统计态（纯显示，不污染存档与随机流） */
  liveDps: LiveDpsState;
  /** 双猫像素对话气泡小剧场运行态（开场 / Boss 击败 / 凯旋，默认开启可跳过） */
  skit: SkitState;
  /** 双猫羁绊剧情图鉴收录记录（独立持久化键 meow-arena-skit-codex-v1） */
  skitCodex: SkitCodexData;
  /** 自增实体 ID 计数 */
  nextEntityId: number;
  /** 伪随机状态种子 */
  rngState: number;
}

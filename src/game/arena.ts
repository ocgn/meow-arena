/**
 * 客厅竞技场障碍物布局与波次刷怪配置
 */

import type { ArenaThemeId, EnemyKind, GameState, Obstacle, ObstacleKind } from './types';

/** 场景主题元数据（午后客厅 → 暮光阳台 → 深夜书房 → 暖阳温室 → 雨夜咖啡 → 晴雪温泉，每 5 波自动切换并循环） */
export interface ArenaThemeDef {
  id: ArenaThemeId;
  name: string;
  shortName: string;
  desc: string;
  accentColor: string;
  /** 外框底色（避免震屏露白） */
  frameBg: string;
  /** 切换场景时的柔光过渡幕布色（RGB） */
  transitionRgb: string;
  /** 战斗场景轻度氛围光影叠色（极低透明度，绝不削弱像素角色对比度） */
  ambientOverlay: string;
}

export const ARENA_THEME_ORDER: readonly ArenaThemeId[] = [
  'living',
  'balcony',
  'study',
  'greenhouse',
  'cafe',
  'onsen',
] as const;

export const ARENA_THEMES: Record<ArenaThemeId, ArenaThemeDef> = {
  living: {
    id: 'living',
    name: '午后客厅',
    shortName: '客厅',
    desc: '暖阳木地板 · 阳光微尘',
    accentColor: '#F0C975',
    frameBg: '#2D201A',
    transitionRgb: '255, 240, 200',
    ambientOverlay: '',
  },
  balcony: {
    id: 'balcony',
    name: '暮光阳台',
    shortName: '阳台',
    desc: '晚霞赤陶砖 · 暖黄串灯',
    accentColor: '#F29379',
    frameBg: '#241824',
    transitionRgb: '242, 138, 108',
    ambientOverlay: 'rgba(130, 56, 86, 0.08)',
  },
  study: {
    id: 'study',
    name: '深夜书房',
    shortName: '书房',
    desc: '星月胡桃木 · 暖灯微光',
    accentColor: '#8FB8FF',
    frameBg: '#12111D',
    transitionRgb: '48, 66, 128',
    ambientOverlay: 'rgba(18, 28, 60, 0.13)',
  },
  greenhouse: {
    id: 'greenhouse',
    name: '暖阳温室',
    shortName: '温室',
    desc: '玻璃穹顶天窗 · 落瓣花露',
    accentColor: '#7CE0A3',
    frameBg: '#1A2B24',
    transitionRgb: '200, 246, 224',
    ambientOverlay: 'rgba(64, 130, 96, 0.05)',
  },
  cafe: {
    id: 'cafe',
    name: '雨夜咖啡',
    shortName: '咖啡',
    desc: '雨滴斜掠玻璃 · 暖灯热可可',
    accentColor: '#E5A970',
    frameBg: '#1B1618',
    transitionRgb: '238, 192, 134',
    ambientOverlay: 'rgba(38, 28, 34, 0.08)',
  },
  onsen: {
    id: 'onsen',
    name: '晴雪温泉',
    shortName: '温泉',
    desc: '晴雪竹垣雾气 · 暖木汤池柚子',
    accentColor: '#9CE3F2',
    frameBg: '#1C242B',
    transitionRgb: '216, 240, 252',
    ambientOverlay: 'rgba(130, 178, 214, 0.05)',
  },
};

/** 场景主题幕布过渡总时长（秒） */
export const THEME_TRANSITION_DURATION = 0.85;

/** 根据当前波次与开局自选主题计算应激活的场景主题（每 5 波切换一次） */
export function getThemeForWave(wave: number, startTheme: ArenaThemeId = 'living'): ArenaThemeId {
  const safeWave = Math.max(1, Math.floor(wave));
  const actOffset = Math.floor((safeWave - 1) / 5);
  const startIdx = Math.max(0, ARENA_THEME_ORDER.indexOf(startTheme));
  return ARENA_THEME_ORDER[(startIdx + actOffset) % ARENA_THEME_ORDER.length];
}

/** 装饰性地面物件位置（无碰撞，仅用于统一渲染层 Y-sort 与背景搭配） */
export const ARENA_DECOR = {
  catBed: { x: 64, y: 88 },
  yarnProp: { x: 422, y: 224 },
  rug: { x: 132, y: 108, w: 216, h: 100 },
} as const;

/** 预设可破坏纸箱刷新槽位（避开出生点中心 240,160 与猫爬架） */
export const BOX_SLOTS = [
  { x: 104, y: 118 },
  { x: 376, y: 118 },
  { x: 108, y: 212 },
  { x: 372, y: 210 },
] as const;

/** 猫爬架固定坐标（右上区偏中，形成有趣掩体） */
export const CAT_TOWER_POS = { x: 404, y: 92 } as const;

/** 根据主题与槽位索引决定该位置生成的可破坏道具（上排保留经典纸箱，下排展示主题专属互动道具） */
export function getSlotObstacleKind(theme: ArenaThemeId, slotIndex: number): ObstacleKind {
  if (slotIndex < 2) return 'box';
  if (theme === 'study') return 'bookStack';
  if (theme === 'balcony') return 'planter';
  if (theme === 'greenhouse') return 'greenhousePot';
  if (theme === 'cafe') return 'cafeMug';
  if (theme === 'onsen') return 'onsenTub';
  return 'box';
}

/** 构造指定类型的可破坏竞技场道具（纸箱 36 HP / 书房小书堆·温泉木桶 28 HP / 温室青釉盆栽·咖啡陶瓷杯 26 HP / 阳台陶花盆 24 HP） */
export function createDestructibleObstacle(
  id: number,
  kind: Exclude<ObstacleKind, 'catTower'>,
  x: number,
  y: number,
): Obstacle {
  const maxHp =
    kind === 'bookStack' || kind === 'onsenTub'
      ? 28
      : kind === 'greenhousePot' || kind === 'cafeMug'
        ? 26
        : kind === 'planter'
          ? 24
          : 36;
  return {
    id,
    kind,
    x,
    y,
    halfW: 13,
    halfH: 9,
    hp: maxHp,
    maxHp,
    flashTimer: 0,
    destructible: true,
    wobbleTimer: 0,
    toppleDirX: 1,
    pushCooldown: 0,
  };
}

/** 创建初始竞技场障碍物集合（支持按主题配置专属下排可破坏互动道具） */
export function createInitialObstacles(nextId: () => number, theme: ArenaThemeId = 'living'): Obstacle[] {
  const list: Obstacle[] = [
    {
      id: nextId(),
      kind: 'catTower',
      x: CAT_TOWER_POS.x,
      y: CAT_TOWER_POS.y,
      halfW: 16,
      halfH: 10,
      hp: 9999,
      maxHp: 9999,
      flashTimer: 0,
      destructible: false,
    },
  ];
  BOX_SLOTS.forEach((slot, idx) => {
    const kind = getSlotObstacleKind(theme, idx) as Exclude<ObstacleKind, 'catTower'>;
    list.push(createDestructibleObstacle(nextId(), kind, slot.x, slot.y));
  });
  return list;
}

/** 每两波补充空缺的可破坏场景道具，避免玩家离得太近直接卡住 */
export function replenishBoxes(state: GameState): void {
  const existing = state.obstacles.filter((o) => o.destructible);
  BOX_SLOTS.forEach((slot, idx) => {
    const occupied = existing.some((b) => Math.hypot(b.x - slot.x, b.y - slot.y) < 18);
    if (occupied) return;
    const tooCloseToPlayer = Math.hypot(state.player.x - slot.x, state.player.y - slot.y) < 28;
    if (tooCloseToPlayer) return;
    const kind = getSlotObstacleKind(state.arenaTheme, idx) as Exclude<ObstacleKind, 'catTower'>;
    state.obstacles.push(createDestructibleObstacle(state.nextEntityId++, kind, slot.x, slot.y));
  });
}

/** 切换主题时同步替换槽位上的下排可破坏道具（保留玩家当前正贴身重叠的槽位以防穿模） */
export function syncThemeObstacles(state: GameState, theme: ArenaThemeId): void {
  BOX_SLOTS.forEach((slot, idx) => {
    const targetKind = getSlotObstacleKind(theme, idx) as Exclude<ObstacleKind, 'catTower'>;
    const existingIdx = state.obstacles.findIndex(
      (o) => o.destructible && Math.hypot(o.x - slot.x, o.y - slot.y) < 18,
    );
    if (existingIdx >= 0) {
      if (state.obstacles[existingIdx].kind === targetKind) return;
      state.obstacles[existingIdx] = createDestructibleObstacle(
        state.nextEntityId++,
        targetKind,
        slot.x,
        slot.y,
      );
      return;
    }
    const tooCloseToPlayer = Math.hypot(state.player.x - slot.x, state.player.y - slot.y) < 28;
    if (tooCloseToPlayer) return;
    state.obstacles.push(createDestructibleObstacle(state.nextEntityId++, targetKind, slot.x, slot.y));
  });
}

/** 敌方基础属性模板（随波次微幅缩放血量与得分） */
export const ENEMY_TEMPLATES: Record<
  EnemyKind,
  { radius: number; hp: number; speed: number; damage: number; score: number; isElite: boolean; isBoss: boolean }
> = {
  mouse: { radius: 8, hp: 30, speed: 56, damage: 9, score: 100, isElite: false, isBoss: false },
  yarn: { radius: 10, hp: 52, speed: 40, damage: 12, score: 160, isElite: false, isBoss: false },
  robovac: { radius: 13, hp: 96, speed: 34, damage: 16, score: 260, isElite: false, isBoss: false },
  elite_mouse: { radius: 10, hp: 78, speed: 68, damage: 13, score: 340, isElite: true, isBoss: false },
  elite_yarn: { radius: 12, hp: 112, speed: 46, damage: 15, score: 420, isElite: true, isBoss: false },
  boss_robovac: { radius: 22, hp: 560, speed: 30, damage: 18, score: 1500, isElite: true, isBoss: true },
  boss_vacuum_golem: { radius: 23, hp: 620, speed: 27, damage: 17, score: 1800, isElite: true, isBoss: true },
  boss_mecha_hound: { radius: 23, hp: 650, speed: 35, damage: 18, score: 2100, isElite: true, isBoss: true },
  boss_nighthawk_drone: { radius: 23, hp: 640, speed: 38, damage: 17, score: 2400, isElite: true, isBoss: true },
  boss_espresso_titan: { radius: 23, hp: 690, speed: 32, damage: 18, score: 2700, isElite: true, isBoss: true },
  boss_onsen_tanuki: { radius: 23, hp: 720, speed: 34, damage: 18, score: 3000, isElite: true, isBoss: true },
};

/** 单波次缩放后的敌人属性快照（模拟层与回归测试共用单源真理） */
export interface EnemyWaveStats {
  maxHp: number;
  speed: number;
  damage: number;
  /** 敌方投射物/电球/尘球基础伤害（受温和封顶保护，防高波次秒杀） */
  orbDamage: number;
  scoreValue: number;
  hpScale: number;
  damageScale: number;
}

/** 单波次刷怪节奏参数 */
export interface WavePacing {
  /** 同屏存活敌方上限 */
  maxActive: number;
  /** 连续刷怪间隔（秒） */
  spawnInterval: number;
}

/**
 * 计算指定波次与敌种的缩放属性
 * - 普通/精英：平滑血量增长（第 11 波起略微加速以应对玩家词条成型），伤害与移速温和封顶；
 * - Boss：按登场阶数（W5=1, W10=2, W15=3…）统一缩放，消除 G-IX 首战偏软问题，
 *   并严控伤害封顶（≤1.42×）保障低血量角色 Chuyi 的容错体验。
 */
export function computeEnemyWaveStats(kind: EnemyKind, wave: number): EnemyWaveStats {
  const safeWave = Math.max(1, Math.floor(wave));
  const tpl = ENEMY_TEMPLATES[kind];

  if (tpl.isBoss) {
    const bossTier = Math.max(1, Math.floor(safeWave / 5));
    const hpScale = 1 + (bossTier - 1) * 0.42;
    const damageScale = Math.min(1.42, 1 + (bossTier - 1) * 0.12);
    const speedScale = 1 + Math.min(0.24, (bossTier - 1) * 0.06);
    const scoreScale = 1 + (bossTier - 1) * 0.25;
    const baseOrb = kind === 'boss_robovac' ? 11 : 10;
    return {
      maxHp: Math.round(tpl.hp * hpScale),
      speed: tpl.speed * speedScale,
      damage: Math.round(tpl.damage * damageScale),
      orbDamage: Math.min(16, Math.round(baseOrb * damageScale)),
      scoreValue: Math.round(tpl.score * scoreScale),
      hpScale,
      damageScale,
    };
  }

  const hpScale = 1 + (safeWave - 1) * 0.11 + Math.max(0, safeWave - 10) * 0.03;
  const damageScale = Math.min(1.6, 1 + (safeWave - 1) * 0.03);
  const speedScale = 1 + Math.min(0.32, (safeWave - 1) * 0.03);
  const scoreScale = 1 + Math.min(1.2, (safeWave - 1) * 0.05);
  return {
    maxHp: Math.round(tpl.hp * hpScale),
    speed: tpl.speed * speedScale,
    damage: Math.round(tpl.damage * damageScale),
    orbDamage: Math.min(14, Math.round(Math.max(8, tpl.damage - 2) * damageScale)),
    scoreValue: Math.round(tpl.score * scoreScale),
    hpScale,
    damageScale,
  };
}

/** 计算指定波次的同屏上限与刷怪间隔（防止高波次拥挤死局） */
export function computeWavePacing(wave: number): WavePacing {
  const safeWave = Math.max(1, Math.floor(wave));
  return {
    maxActive: Math.min(9, 4 + Math.floor(safeWave * 0.8)),
    spawnInterval: Math.max(0.42, 0.95 - safeWave * 0.04),
  };
}

/** 生成指定波次的敌人队列（平滑递增曲线，第 3 波首发精英，每 5 波 Boss 战） */
export function buildWaveQueue(wave: number): EnemyKind[] {
  const safeWave = Math.max(1, Math.floor(wave));
  const queue: EnemyKind[] = [];
  if (safeWave === 1) {
    return ['mouse', 'mouse', 'mouse', 'yarn'];
  }
  if (safeWave === 2) {
    return ['mouse', 'mouse', 'yarn', 'mouse', 'yarn', 'mouse'];
  }
  if (safeWave === 3) {
    return ['mouse', 'yarn', 'robovac', 'mouse', 'elite_mouse', 'yarn'];
  }
  if (safeWave % 5 === 0) {
    // 每 5 波六位多阶段 Boss 与六套场景主题一一对应轮换：
    // W5/35… MK-V、W10/40… G-IX、W15/45… K-9、W20/50… O-IV、W25/55… E-X、W30/60… T-VI
    const bossTier = Math.max(1, Math.floor(safeWave / 5));
    const slot = (bossTier - 1) % 6;
    const bossKind: EnemyKind =
      slot === 0
        ? 'boss_robovac'
        : slot === 1
          ? 'boss_vacuum_golem'
          : slot === 2
            ? 'boss_mecha_hound'
            : slot === 3
              ? 'boss_nighthawk_drone'
              : slot === 4
                ? 'boss_espresso_titan'
                : 'boss_onsen_tanuki';
    queue.push('mouse', 'yarn', bossKind);
    // 第 10/15 波配 1 名精英护卫，第 20 波起升为双精英护卫（各类最多 1 只）
    const escortElites = bossTier >= 4 ? 2 : bossTier >= 2 ? 1 : 0;
    for (let i = 0; i < escortElites; i++) {
      queue.push(i % 2 === 0 ? 'elite_mouse' : 'elite_yarn');
    }
    const extraMinions = Math.min(4, bossTier);
    for (let i = 0; i < extraMinions; i++) {
      queue.push(i % 2 === 0 ? 'mouse' : 'yarn');
    }
    return queue;
  }

  // 平滑常规波数量坡度，避免 W4→W6 陡峭跳崖
  const mouseCount = Math.min(9, 2 + Math.floor(safeWave * 0.85));
  const yarnCount = Math.min(6, 1 + Math.floor(safeWave * 0.55));
  const vacCount = Math.min(4, Math.floor(safeWave / 3));
  const eliteMouseCount = Math.min(2, Math.floor((safeWave - 1) / 2));
  const eliteYarnCount = safeWave >= 4 ? Math.min(2, Math.floor((safeWave - 2) / 2)) : 0;

  // 交错入场，节奏更有层次，精英穿插在中后段登场
  const maxLen = Math.max(mouseCount, yarnCount, vacCount);
  for (let i = 0; i < maxLen; i++) {
    if (i < mouseCount) queue.push('mouse');
    if (i < yarnCount) queue.push('yarn');
    if (i < vacCount) queue.push('robovac');
    if (i === 1 && eliteMouseCount > 0) queue.push('elite_mouse');
    if (i === 2 && eliteYarnCount > 0) queue.push('elite_yarn');
  }
  if (eliteMouseCount > 1) queue.push('elite_mouse');
  if (eliteYarnCount > 1) queue.push('elite_yarn');
  return queue;
}

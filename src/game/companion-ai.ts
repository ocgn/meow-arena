/**
 * 《喵星竞技场（Meow Arena）》智能猫咪 AI 援护跟随伙伴纯逻辑模块（实验特性）
 *
 * 严格保持零 DOM / Canvas 依赖，供核心模拟层与 Vitest 单元测试直接复用：
 * - 负责 AI 伙伴初始状态、三档战术指令（护主 / 突袭 / 风筝）、持久化归一化、目标筛选、危险预警识别与移动转向计算；
 * - 负责双猫「默契连携」协同加成（交替命中同一敌人触发协同爆伤并叠加 0..3 层默契值，满层进入「心意相通」）；
 * - Haru AI（银霜重爪护卫）：近身挥爪连招并周期释放「银霜护卫拍」；
 * - Chuyi AI（金鬃迅影法战）：中远距游走发射星火/星弹并周期释放双发「金鬃微吼波」。
 */

import { CAT_CONFIGS, getPartnerCat } from './characters';
import { clamp, clampToArena, pointToSegmentDist } from './collision';
import type {
  CatId,
  CompanionCommand,
  CompanionState,
  CompanionTactic,
  Enemy,
  EnemyOrb,
  PlayerState,
  TrainingDummy,
  Vec2,
} from './types';

/** localStorage 实验开关持久化键名 */
export const COMPANION_STORAGE_KEY = 'meow-arena-companion-v1';

/** localStorage 战术指令偏好持久化键名 */
export const COMPANION_CMD_STORAGE_KEY = 'meow-arena-companion-cmd-v1';

/** AI 伙伴默认输出伤害倍率（护主基准值） */
export const COMPANION_DAMAGE_SCALE = 0.55;

/** AI 伙伴默认受击伤害倍率（略微减伤提升容错） */
export const COMPANION_TAKEN_SCALE = 0.72;

/** AI 伙伴受击无敌保护时长（秒） */
export const COMPANION_HURT_IFRAMES = 0.85;

/** AI 伙伴移速相对主角上限的微调倍率 */
export const COMPANION_SPEED_SCALE = 0.92;

/** AI 伙伴招牌援护小招冷却（秒） */
export const COMPANION_ASSIST_COOLDOWN = 9.5;

/** AI 伙伴每次命中贡献的双猫合体协同槽增量 */
export const COMPANION_SYNERGY_PER_HIT = 1.5;

/** AI 伙伴默认环绕主猫的舒适距离（像素） */
export const COMPANION_FOLLOW_RADIUS = 38;

/** Haru AI 默认主动出击牵引半径（超出后优先回防主猫身边） */
export const COMPANION_HARU_LEASH = 175;

/** Chuyi AI 默认风筝射击理想区间（像素） */
export const COMPANION_CHUYI_MIN_RANGE = 62;
export const COMPANION_CHUYI_MAX_RANGE = 108;

/** 「护主」战术光环：伙伴距主猫在此距离内时，为主猫提供轻度减伤庇护 */
export const COMPANION_GUARD_AURA_RANGE = 88;
export const COMPANION_GUARD_PLAYER_DR = 0.12;

/** 双猫「默契连携」协同追击常量 */
export const TANDEM_MARK_DURATION = 2.2;
export const TANDEM_COOLDOWN = 1.6;
export const TANDEM_BONUS_RATIO = 0.22;
export const TANDEM_MIN_BONUS = 6;
export const TANDEM_SYNERGY_BONUS = 4.5;
export const TANDEM_ENERGY_BONUS = 3.0;
export const TANDEM_MAX_SYNC_STACKS = 3;
export const TANDEM_SYNC_DURATION = 6.5;

/** AI 战术指令切换展示顺序 */
export const COMPANION_COMMAND_ORDER: readonly CompanionCommand[] = ['guard', 'assault', 'kite'] as const;

/** 单个 AI 战术指令的数值与视觉元数据 */
export interface CompanionCommandDef {
  id: CompanionCommand;
  /** 对应 companion_tactics_sheet.png 切片索引 */
  iconIndex: 0 | 1 | 2;
  name: string;
  shortName: string;
  color: string;
  borderColor: string;
  desc: string;
  /** 相对于基础常量的各维度倍率 */
  speedMult: number;
  damageMult: number;
  takenMult: number;
  attackCdMult: number;
  assistCooldown: number;
  dodgeCdMult: number;
  threatRangeMult: number;
  synergyPerHit: number;
  haruLeash: number;
  chuyiMinRange: number;
  chuyiMaxRange: number;
  chuyiEngageRange: number;
}

/** 三档 AI 战术指令单源真理定义表 */
export const COMPANION_COMMAND_DEFS: Record<CompanionCommand, CompanionCommandDef> = {
  guard: {
    id: 'guard',
    iconIndex: 0,
    name: '护主阵势',
    shortName: '护主',
    color: '#8FD4FF',
    borderColor: '#CBEBFF',
    desc: '紧守身侧拦截逼近威胁，近距离为主猫提供 12% 护卫减伤',
    speedMult: 1.0,
    damageMult: 1.0,
    takenMult: 0.62 / COMPANION_TAKEN_SCALE,
    attackCdMult: 1.0,
    assistCooldown: 8.2,
    dodgeCdMult: 1.4,
    threatRangeMult: 1.0,
    synergyPerHit: 1.5,
    haruLeash: 145,
    chuyiMinRange: 58,
    chuyiMaxRange: 102,
    chuyiEngageRange: 148,
  },
  assault: {
    id: 'assault',
    iconIndex: 1,
    name: '突袭猛攻',
    shortName: '突袭',
    color: '#FF9452',
    borderColor: '#FFE0A3',
    desc: '全屏追猎 Boss 与精英，伤 +20% / 攻速加快 / 受击略升',
    speedMult: 1.12,
    damageMult: 1.2,
    takenMult: 0.85 / COMPANION_TAKEN_SCALE,
    attackCdMult: 0.8,
    assistCooldown: 9.0,
    dodgeCdMult: 1.55,
    threatRangeMult: 0.92,
    synergyPerHit: 1.4,
    haruLeash: 290,
    chuyiMinRange: 44,
    chuyiMaxRange: 86,
    chuyiEngageRange: 180,
  },
  kite: {
    id: 'kite',
    iconIndex: 2,
    name: '风筝游击',
    shortName: '风筝',
    color: '#7EE8A8',
    borderColor: '#D6FFE3',
    desc: '拉距灵敏躲弹幕，闪避冷却缩短且每次命中攒更多协同槽',
    speedMult: 1.06,
    damageMult: 0.95,
    takenMult: 0.68 / COMPANION_TAKEN_SCALE,
    attackCdMult: 1.04,
    assistCooldown: 9.8,
    dodgeCdMult: 1.12,
    threatRangeMult: 1.22,
    synergyPerHit: 2.0,
    haruLeash: 168,
    chuyiMinRange: 86,
    chuyiMaxRange: 138,
    chuyiEngageRange: 188,
  },
};

/** 默契层数提供的双猫实时协同增益 */
export interface CompanionSyncMods {
  companionDmgMult: number;
  companionCdMult: number;
  playerSpeedMult: number;
  synergyGainMult: number;
  /** 是否达到满层「心意相通」 */
  inSync: boolean;
}

/** AI 伙伴目标抽象（兼容正式敌人与训练道场木桩） */
export interface CompanionTarget {
  id: number;
  x: number;
  y: number;
  radius: number;
  isDummy: boolean;
  distToCompanion: number;
  distToPlayer: number;
}

/** 归一化 localStorage 中读取的实验开关值 */
export function normalizeCompanionEnabled(raw: unknown): boolean {
  if (raw === true || raw === '1' || raw === 'true') return true;
  return false;
}

/** 归一化 localStorage 中读取的战术指令偏好 */
export function normalizeCompanionCommand(raw: unknown): CompanionCommand {
  if (raw === 'guard' || raw === 'assault' || raw === 'kite') return raw;
  return 'guard';
}

/** 按护主 → 突袭 → 风筝 → 护主顺序轮换下一档战术指令 */
export function getNextCompanionCommand(current: CompanionCommand): CompanionCommand {
  const idx = COMPANION_COMMAND_ORDER.indexOf(current);
  return COMPANION_COMMAND_ORDER[(idx + 1) % COMPANION_COMMAND_ORDER.length];
}

/** 计算当前默契层数（0..3）提供的双猫实时增益 */
export function computeCompanionSyncMods(syncStacks: number): CompanionSyncMods {
  const s = clamp(Math.floor(syncStacks), 0, TANDEM_MAX_SYNC_STACKS);
  return {
    companionDmgMult: 1 + s * 0.05,
    companionCdMult: Math.max(0.85, 1 - s * 0.04),
    playerSpeedMult: 1 + s * 0.02,
    synergyGainMult: 1 + s * 0.08,
    inSync: s >= TANDEM_MAX_SYNC_STACKS,
  };
}

/** 计算「护主」战术光环下主猫当前享有的受击减伤比例（0..COMPANION_GUARD_PLAYER_DR） */
export function getCompanionGuardPlayerReduction(
  companion: Pick<CompanionState, 'active' | 'command' | 'x' | 'y'>,
  player: Pick<PlayerState, 'x' | 'y'>,
  partnerFainted: boolean,
): number {
  if (!companion.active || partnerFainted || companion.command !== 'guard') return 0;
  const dist = Math.hypot(companion.x - player.x, companion.y - player.y);
  return dist <= COMPANION_GUARD_AURA_RANGE ? COMPANION_GUARD_PLAYER_DR : 0;
}

/** 创建初始 AI 伙伴状态（默认关闭实验开关，保持原版单猫体验与全部历史测试纯度） */
export function createInitialCompanionState(
  startCat: CatId,
  enabled = false,
  command: CompanionCommand = 'guard',
): CompanionState {
  const catId = getPartnerCat(startCat);
  const cfg = CAT_CONFIGS[catId];
  return {
    enabled,
    active: false,
    catId,
    x: 212,
    y: 162,
    vx: 0,
    vy: 0,
    aimAngle: 0,
    facing: 1,
    radius: cfg.radius,
    anim: 'idle',
    animTime: 0,
    tactic: 'follow',
    comboStep: 0,
    attackTimer: 0,
    attackDuration: 0.24,
    attackHitDone: false,
    attackCooldown: 0.45,
    assistCooldown: 4.5,
    dodgeTimer: 0,
    dodgeCooldown: 0,
    dodgeDirX: 1,
    dodgeDirY: 0,
    invulnTimer: 0,
    hurtTimer: 0,
    flashTimer: 0,
    orbitPhase: Math.PI * 0.75,
    command,
    commandBannerTimer: 0,
    commandCooldown: 0,
    syncStacks: 0,
    syncTimer: 0,
    tandemCount: 0,
  };
}

/** 将 AI 伙伴安全放置于主猫侧翼（并严格钳制在竞技场地板边界内） */
export function placeCompanionBesidePlayer(
  companion: CompanionState,
  playerX: number,
  playerY: number,
  facing: 1 | -1,
): void {
  const offsetX = -facing * 28;
  const offsetY = 4;
  companion.x = playerX + offsetX;
  companion.y = playerY + offsetY;
  companion.vx = 0;
  companion.vy = 0;
  companion.facing = facing;
  companion.aimAngle = facing >= 0 ? 0 : Math.PI;
  clampToArena(companion);
}

/**
 * 为 AI 伙伴筛选最优交战目标（按护主 / 突袭 / 风筝三档战术动态调权）
 * - guard（护主）：高权拦截逼近主猫 120px 内的威胁；
 * - assault（突袭）：全屏优先追猎 Boss 与精英，或残血收割目标；
 * - kite（风筝）：优先打击距自身较近且便于拉扯游击的敌人；
 * - 道场模式下自动锁定训练木桩共同演练。
 */
export function findCompanionTarget(
  companion: CompanionState,
  player: PlayerState,
  enemies: readonly Enemy[],
  trainingDummies: readonly TrainingDummy[],
  trainingActive: boolean,
): CompanionTarget | null {
  const cmdDef = COMPANION_COMMAND_DEFS[companion.command];

  if (trainingActive) {
    let best: CompanionTarget | null = null;
    let bestScore = Number.POSITIVE_INFINITY;
    for (const d of trainingDummies) {
      const distC = Math.hypot(d.x - companion.x, d.y - companion.y);
      const distP = Math.hypot(d.x - player.x, d.y - player.y);
      let score = distC * 0.65 + distP * 0.35;
      if (companion.command === 'guard') {
        score = distP * 0.65 + distC * 0.35;
      } else if (companion.command === 'assault' && d.kind === 'sparring') {
        score -= 40;
      } else if (companion.command === 'kite') {
        score = distC * 0.9 + distP * 0.15;
      }
      if (score < bestScore) {
        bestScore = score;
        best = {
          id: d.id,
          x: d.x,
          y: d.y,
          radius: d.radius,
          isDummy: true,
          distToCompanion: distC,
          distToPlayer: distP,
        };
      }
    }
    return best;
  }

  let best: CompanionTarget | null = null;
  let bestScore = Number.POSITIVE_INFINITY;
  for (const e of enemies) {
    if (e.hp <= 0) continue;
    const distC = Math.hypot(e.x - companion.x, e.y - companion.y);
    const distP = Math.hypot(e.x - player.x, e.y - player.y);
    const hpRatio = e.maxHp > 0 ? e.hp / e.maxHp : 1;

    let score: number;
    if (companion.command === 'assault') {
      // 突袭指令：大幅优先 Boss 与精英怪，不设短距回拉惩罚
      const priorityBoost = e.isBoss ? -160 : e.isElite ? -95 : 0;
      score = distC * 0.62 + hpRatio * 36 + priorityBoost;
    } else if (companion.command === 'kite') {
      // 风筝指令：偏爱安全拉开、易持续命中的目标，并倾向配合主猫打残血
      const threatPenalty = distC < 44 ? 26 : 0;
      score = distC * 0.58 + distP * 0.3 + hpRatio * 20 + threatPenalty;
    } else {
      // 护主指令：若敌人在主猫近身威胁圈内，极高权重优先拦截护卫
      const guardBoost = distP < 120 ? (companion.catId === 'haru' ? -118 : -68) : 0;
      const leash = companion.catId === 'haru' ? cmdDef.haruLeash : cmdDef.chuyiEngageRange + 18;
      const leashPenalty = distP > leash ? (distP - leash) * 1.45 : 0;
      score = distC * 0.5 + distP * 0.8 + guardBoost + leashPenalty;
    }

    if (score < bestScore) {
      bestScore = score;
      best = {
        id: e.id,
        x: e.x,
        y: e.y,
        radius: e.radius,
        isDummy: false,
        distToCompanion: distC,
        distToPlayer: distP,
      };
    }
  }
  return best;
}

/**
 * 探测 AI 伙伴周围的高危弹幕、冲刺预警轨道与 Boss 技能圈
 * 灵敏度受战术指令（kite 风筝最敏感）调节；返回建议单位化闪避向量。
 */
export function detectCompanionThreat(
  companion: CompanionState,
  enemies: readonly Enemy[],
  enemyOrbs: readonly EnemyOrb[],
  laserLength = 138,
): Vec2 | null {
  const sens = COMPANION_COMMAND_DEFS[companion.command].threatRangeMult;
  let escapeX = 0;
  let escapeY = 0;
  let maxUrgency = 0;

  const pushThreat = (nx: number, ny: number, urgency: number): void => {
    if (urgency <= 0) return;
    escapeX += nx * urgency;
    escapeY += ny * urgency;
    if (urgency > maxUrgency) maxUrgency = urgency;
  };

  // 1. 躲避敌方电球 / 炽红尘球
  const orbDetectRange = 48 * sens;
  for (const orb of enemyOrbs) {
    const dx = companion.x - orb.x;
    const dy = companion.y - orb.y;
    const d = Math.hypot(dx, dy);
    if (d > orbDetectRange) continue;
    const speedSq = orb.vx * orb.vx + orb.vy * orb.vy;
    if (speedSq > 1 && dx * orb.vx + dy * orb.vy > 0) {
      const len = Math.sqrt(speedSq);
      const px = -orb.vy / len;
      const py = orb.vx / len;
      const side = dx * px + dy * py >= 0 ? 1 : -1;
      const urgency = clamp(1.3 - d / orbDetectRange, 0.35, 1.3);
      pushThreat(px * side, py * side, urgency);
    } else if (d < 26 * sens) {
      const inv = d > 0.01 ? 1 / d : 1;
      pushThreat(dx * inv, dy * inv, 1.0);
    }
  }

  // 2. 躲避敌方冲刺预警轨、Boss 红圈重砸、落雷阵与旋转激光
  for (const e of enemies) {
    if (e.hp <= 0) continue;

    if (
      (e.behavior === 'windup' || e.behavior === 'dash') &&
      (e.kind === 'robovac' ||
        e.kind === 'elite_mouse' ||
        (e.isBoss &&
          (e.bossPattern === 'charge' || e.bossPattern === 'chain_lunge' || e.bossPattern === 'star_dive')))
    ) {
      const trackLen = e.isBoss ? 165 : 130;
      const ex = e.x + Math.cos(e.telegraphAngle) * trackLen;
      const ey = e.y + Math.sin(e.telegraphAngle) * trackLen;
      const dist = pointToSegmentDist(companion.x, companion.y, e.x, e.y, ex, ey);
      const dangerHalfW = e.radius + companion.radius + 14 * sens;
      if (dist < dangerHalfW) {
        const px = -Math.sin(e.telegraphAngle);
        const py = Math.cos(e.telegraphAngle);
        const side = (companion.x - e.x) * px + (companion.y - e.y) * py >= 0 ? 1 : -1;
        pushThreat(px * side, py * side, e.behavior === 'dash' ? 1.45 : 1.05);
      }
    }

    if (!e.isBoss) continue;

    if (
      (e.bossPattern === 'slam' || e.bossPattern === 'hound_leap') &&
      e.behavior === 'windup' &&
      e.bossSlamRadius > 0
    ) {
      const dx = companion.x - e.bossSlamTargetX;
      const dy = companion.y - e.bossSlamTargetY;
      const d = Math.hypot(dx, dy);
      if (d < e.bossSlamRadius + companion.radius + 10 * sens) {
        const inv = d > 0.01 ? 1 / d : 1;
        pushThreat(d > 0.01 ? dx * inv : 1, d > 0.01 ? dy * inv : 0, 1.35);
      }
    }

    if (
      (e.bossPattern === 'lightning_strikes' || e.bossPattern === 'meteor_sweep') &&
      e.bossStrikeTargets.length > 0
    ) {
      for (const st of e.bossStrikeTargets) {
        const dx = companion.x - st.x;
        const dy = companion.y - st.y;
        const d = Math.hypot(dx, dy);
        if (d < st.radius + companion.radius + 8 * sens) {
          const inv = d > 0.01 ? 1 / d : 1;
          pushThreat(d > 0.01 ? dx * inv : 0, d > 0.01 ? dy * inv : 1, 1.25);
        }
      }
    }

    if (e.bossPattern === 'spin_laser' && e.behavior === 'dash') {
      const beams = e.bossPhase === 2 ? [e.bossLaserAngle, e.bossLaserAngle + Math.PI] : [e.bossLaserAngle];
      for (const ang of beams) {
        const lx = e.x + Math.cos(ang) * laserLength;
        const ly = e.y + Math.sin(ang) * laserLength;
        const dist = pointToSegmentDist(companion.x, companion.y, e.x, e.y, lx, ly);
        if (dist < companion.radius + 18 * sens) {
          const px = -Math.sin(ang);
          const py = Math.cos(ang);
          const side = (companion.x - e.x) * px + (companion.y - e.y) * py >= 0 ? 1 : -1;
          pushThreat(px * side, py * side, 1.5);
        }
      }
    }
  }

  if (maxUrgency <= 0) return null;
  const len = Math.hypot(escapeX, escapeY);
  if (len <= 0.001) return { x: 1, y: 0 };
  return { x: escapeX / len, y: escapeY / len };
}

/**
 * 计算本帧 AI 伙伴的期望移动方向向量与实时战术态
 * 注意：返回的 (mx, my) 长度处于 [0, 1]，外部乘以角色移速即可。
 */
export function computeCompanionMoveDir(
  companion: CompanionState,
  player: PlayerState,
  target: CompanionTarget | null,
  threat: Vec2 | null,
  dt: number,
): { mx: number; my: number; tactic: CompanionTactic } {
  const cmdDef = COMPANION_COMMAND_DEFS[companion.command];
  companion.orbitPhase = (companion.orbitPhase + dt * (target ? 1.45 : 0.95)) % (Math.PI * 2);

  // 1. 最高优先级：紧急躲避危险预警
  if (threat) {
    return { mx: threat.x, my: threat.y, tactic: 'evade' };
  }

  let vx = 0;
  let vy = 0;
  let tactic: CompanionTactic = 'follow';

  if (target) {
    tactic = 'engage';
    const dx = target.x - companion.x;
    const dy = target.y - companion.y;
    const d = Math.hypot(dx, dy) || 1;
    const nx = dx / d;
    const ny = dy / d;

    if (companion.catId === 'haru') {
      // Haru 近战：guard 稳守回防；assault 全力突进贴脸；kite 攻击冷却时拉退游击
      if (companion.command === 'kite' && companion.attackCooldown > 0.16 && d < 76) {
        vx = -nx * 0.92 - ny * 0.36;
        vy = -ny * 0.92 + nx * 0.36;
      } else {
        const desired = target.radius + companion.radius + (companion.command === 'assault' ? 10 : 14);
        if (companion.command !== 'assault' && target.distToPlayer > cmdDef.haruLeash + 20) {
          const px = player.x - companion.x;
          const py = player.y - companion.y;
          const pd = Math.hypot(px, py) || 1;
          vx = px / pd;
          vy = py / pd;
          tactic = 'follow';
        } else if (d > desired + 4) {
          vx = nx;
          vy = ny;
        } else if (d < desired - 6) {
          vx = -nx * 0.35;
          vy = -ny * 0.35;
        } else {
          vx = -ny * 0.32;
          vy = nx * 0.32;
        }
      }
    } else {
      // Chuyi 远程法战：依据战术指令切换积极压近（assault）/ 稳健护侧（guard）/ 远距横移（kite）
      if (d < cmdDef.chuyiMinRange) {
        vx = -nx * 0.95 - ny * 0.35;
        vy = -ny * 0.95 + nx * 0.35;
      } else if (d > cmdDef.chuyiMaxRange) {
        vx = nx;
        vy = ny;
      } else {
        const strafeDir = Math.sin(companion.orbitPhase) >= 0 ? 1 : -1;
        vx = -ny * (companion.command === 'kite' ? 0.86 : 0.72) * strafeDir;
        vy = nx * (companion.command === 'kite' ? 0.86 : 0.72) * strafeDir;
      }

      // 护主指令下 Chuyi 若远离主猫则温和回拉，保持随时护翼
      if (companion.command === 'guard') {
        const pd = Math.hypot(player.x - companion.x, player.y - companion.y);
        if (pd > 118) {
          vx = vx * 0.35 + ((player.x - companion.x) / pd) * 0.85;
          vy = vy * 0.35 + ((player.y - companion.y) / pd) * 0.85;
          tactic = 'follow';
        }
      }
    }
  } else {
    // 2. 无敌群时：优雅环绕跟随在主猫身侧（guard 更紧凑贴近）
    const orbitR = companion.command === 'guard' ? 30 : COMPANION_FOLLOW_RADIUS;
    const anchorX = player.x + Math.cos(companion.orbitPhase) * orbitR;
    const anchorY = player.y + Math.sin(companion.orbitPhase) * (orbitR * 0.68);
    const dx = anchorX - companion.x;
    const dy = anchorY - companion.y;
    const d = Math.hypot(dx, dy);
    if (d > 8) {
      const pull = clamp(d / 28, 0.35, 1);
      vx = (dx / d) * pull;
      vy = (dy / d) * pull;
    }
  }

  // 3. 与主猫保持柔顺间距，绝不重叠挡视线
  const pdx = companion.x - player.x;
  const pdy = companion.y - player.y;
  const pd = Math.hypot(pdx, pdy);
  if (pd < 24 && pd > 0.01) {
    const push = (1 - pd / 24) * 0.85;
    vx += (pdx / pd) * push;
    vy += (pdy / pd) * push;
  } else if (pd > 190 && !target) {
    vx = -pdx / pd;
    vy = -pdy / pd;
  }

  const mag = Math.hypot(vx, vy);
  if (mag > 1) {
    vx /= mag;
    vy /= mag;
  }
  return { mx: vx, my: vy, tactic };
}

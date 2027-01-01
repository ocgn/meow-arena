/**
 * 《喵星竞技场（Meow Arena）》智能猫咪 AI 援护跟随伙伴纯逻辑模块（实验特性）
 *
 * 严格保持零 DOM / Canvas 依赖，供核心模拟层与 Vitest 单元测试直接复用：
 * - 负责 AI 伙伴初始状态、开关持久化值归一化、站位布置、目标选择、危险预警识别与移动转向向量计算；
 * - Haru AI（银霜重爪护卫）：优先拦截逼近主猫的威胁目标，近身挥爪连招并周期释放「银霜护卫拍」；
 * - Chuyi AI（金鬃迅影法战）：智能保持中距风筝射程，灵活游走发射星火/星弹并周期释放双发「金鬃微吼波」。
 */

import { CAT_CONFIGS, getPartnerCat } from './characters';
import { clamp, clampToArena, pointToSegmentDist } from './collision';
import type {
  CatId,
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

/** AI 伙伴输出伤害倍率（保留主猫爽感同时提供扎实火力支援） */
export const COMPANION_DAMAGE_SCALE = 0.55;

/** AI 伙伴受击伤害倍率（略微减伤提升容错） */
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

/** Haru AI 主动出击牵引半径（超出后优先回防主猫身边） */
export const COMPANION_HARU_LEASH = 175;

/** Chuyi AI 风筝射击理想区间（像素） */
export const COMPANION_CHUYI_MIN_RANGE = 62;
export const COMPANION_CHUYI_MAX_RANGE = 108;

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

/** 创建初始 AI 伙伴状态（默认关闭实验开关，保持原版单猫体验与全部历史测试纯度） */
export function createInitialCompanionState(startCat: CatId, enabled = false): CompanionState {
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
 * 为 AI 伙伴筛选最优交战目标
 * - Haru 护卫型：优先拦截主猫身边 155px 内最近的威胁，保障主猫安全输出；
 * - Chuyi 游击型：优先打击离自身或主猫较近的敌人；
 * - 道场模式下自动锁定训练木桩共同演练。
 */
export function findCompanionTarget(
  companion: CompanionState,
  player: PlayerState,
  enemies: readonly Enemy[],
  trainingDummies: readonly TrainingDummy[],
  trainingActive: boolean,
): CompanionTarget | null {
  if (trainingActive) {
    let best: CompanionTarget | null = null;
    let bestScore = Number.POSITIVE_INFINITY;
    for (const d of trainingDummies) {
      const distC = Math.hypot(d.x - companion.x, d.y - companion.y);
      const distP = Math.hypot(d.x - player.x, d.y - player.y);
      // 右侧演武桩与左侧稻草桩均可轮换作为搭档靶子
      const score = companion.catId === 'haru' ? distC * 0.9 + distP * 0.2 : distP * 0.4 + distC * 0.6;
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

    if (companion.catId === 'haru') {
      // 若敌人在主猫近身威胁圈内，极高权重优先护主拦截
      const guardBoost = distP < 120 ? -95 : 0;
      const leashPenalty = distP > COMPANION_HARU_LEASH ? (distP - COMPANION_HARU_LEASH) * 1.4 : 0;
      const score = distC * 0.55 + distP * 0.75 + guardBoost + leashPenalty;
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
    } else {
      // Chuyi 偏好风筝精英/低血或中距敌人
      const hpRatio = e.maxHp > 0 ? e.hp / e.maxHp : 1;
      const score = distC * 0.75 + distP * 0.35 + hpRatio * 24;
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
  }
  return best;
}

/**
 * 探测 AI 伙伴周围的高危弹幕、冲刺预警轨道与 Boss 技能圈
 * 返回建议的单位化闪避/撤离向量；若无紧急威胁则返回 null。
 */
export function detectCompanionThreat(
  companion: CompanionState,
  enemies: readonly Enemy[],
  enemyOrbs: readonly EnemyOrb[],
  laserLength = 138,
): Vec2 | null {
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
  for (const orb of enemyOrbs) {
    const dx = companion.x - orb.x;
    const dy = companion.y - orb.y;
    const d = Math.hypot(dx, dy);
    if (d > 48) continue;
    // 判断电球是否正朝伙伴飞来
    const speedSq = orb.vx * orb.vx + orb.vy * orb.vy;
    if (speedSq > 1 && dx * orb.vx + dy * orb.vy > 0) {
      const len = Math.sqrt(speedSq);
      const px = -orb.vy / len;
      const py = orb.vx / len;
      const side = dx * px + dy * py >= 0 ? 1 : -1;
      const urgency = clamp(1.3 - d / 48, 0.35, 1.3);
      pushThreat(px * side, py * side, urgency);
    } else if (d < 26) {
      const inv = d > 0.01 ? 1 / d : 1;
      pushThreat(dx * inv, dy * inv, 1.0);
    }
  }

  // 2. 躲避敌方冲刺预警轨、Boss 红圈重砸、落雷阵与旋转激光
  for (const e of enemies) {
    if (e.hp <= 0) continue;

    // 扫地机 / 强化发条鼠 / Boss 冲刺与锁链预警轨
    if (
      (e.behavior === 'windup' || e.behavior === 'dash') &&
      (e.kind === 'robovac' ||
        e.kind === 'elite_mouse' ||
        (e.isBoss && (e.bossPattern === 'charge' || e.bossPattern === 'chain_lunge')))
    ) {
      const trackLen = e.isBoss ? 165 : 130;
      const ex = e.x + Math.cos(e.telegraphAngle) * trackLen;
      const ey = e.y + Math.sin(e.telegraphAngle) * trackLen;
      const dist = pointToSegmentDist(companion.x, companion.y, e.x, e.y, ex, ey);
      const dangerHalfW = e.radius + companion.radius + 14;
      if (dist < dangerHalfW) {
        const px = -Math.sin(e.telegraphAngle);
        const py = Math.cos(e.telegraphAngle);
        const side = (companion.x - e.x) * px + (companion.y - e.y) * py >= 0 ? 1 : -1;
        pushThreat(px * side, py * side, e.behavior === 'dash' ? 1.45 : 1.05);
      }
    }

    if (!e.isBoss) continue;

    // Boss 地面红圈重砸 / 机械狗王飞扑
    if (
      (e.bossPattern === 'slam' || e.bossPattern === 'hound_leap') &&
      e.behavior === 'windup' &&
      e.bossSlamRadius > 0
    ) {
      const dx = companion.x - e.bossSlamTargetX;
      const dy = companion.y - e.bossSlamTargetY;
      const d = Math.hypot(dx, dy);
      if (d < e.bossSlamRadius + companion.radius + 10) {
        const inv = d > 0.01 ? 1 / d : 1;
        pushThreat(d > 0.01 ? dx * inv : 1, d > 0.01 ? dy * inv : 0, 1.35);
      }
    }

    // 雷霆魔像落雷阵
    if (e.bossPattern === 'lightning_strikes' && e.bossStrikeTargets.length > 0) {
      for (const st of e.bossStrikeTargets) {
        const dx = companion.x - st.x;
        const dy = companion.y - st.y;
        const d = Math.hypot(dx, dy);
        if (d < st.radius + companion.radius + 8) {
          const inv = d > 0.01 ? 1 / d : 1;
          pushThreat(d > 0.01 ? dx * inv : 0, d > 0.01 ? dy * inv : 1, 1.25);
        }
      }
    }

    // Boss 旋转吸尘激光（一阶段单束，二阶段对向双束）
    if (e.bossPattern === 'spin_laser' && e.behavior === 'dash') {
      const beams = e.bossPhase === 2 ? [e.bossLaserAngle, e.bossLaserAngle + Math.PI] : [e.bossLaserAngle];
      for (const ang of beams) {
        const lx = e.x + Math.cos(ang) * laserLength;
        const ly = e.y + Math.sin(ang) * laserLength;
        const dist = pointToSegmentDist(companion.x, companion.y, e.x, e.y, lx, ly);
        if (dist < companion.radius + 18) {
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
 * 计算本帧 AI 伙伴的期望移动方向向量与战术状态
 * 注意：返回的 (mx, my) 长度处于 [0, 1]，外部乘以角色移速即可。
 */
export function computeCompanionMoveDir(
  companion: CompanionState,
  player: PlayerState,
  target: CompanionTarget | null,
  threat: Vec2 | null,
  dt: number,
): { mx: number; my: number; tactic: CompanionTactic } {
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
      // Haru 贴身压迫近战；若离主猫太远则稍微回拉防脱节
      const desired = target.radius + companion.radius + 14;
      if (target.distToPlayer > COMPANION_HARU_LEASH + 24) {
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
        // 环绕微调寻找挥爪好角度
        vx = -ny * 0.32;
        vy = nx * 0.32;
      }
    } else {
      // Chuyi 智能保持 62–108px 灵动风筝距
      if (d < COMPANION_CHUYI_MIN_RANGE) {
        vx = -nx * 0.95 - ny * 0.35;
        vy = -ny * 0.95 + nx * 0.35;
      } else if (d > COMPANION_CHUYI_MAX_RANGE) {
        vx = nx;
        vy = ny;
      } else {
        // 理想射程内横向优雅绕行风筝
        const strafeDir = Math.sin(companion.orbitPhase) >= 0 ? 1 : -1;
        vx = -ny * 0.72 * strafeDir;
        vy = nx * 0.72 * strafeDir;
      }
    }
  } else {
    // 2. 无敌群时：优雅环绕跟随在主猫身侧
    const anchorX = player.x + Math.cos(companion.orbitPhase) * COMPANION_FOLLOW_RADIUS;
    const anchorY = player.y + Math.sin(companion.orbitPhase) * (COMPANION_FOLLOW_RADIUS * 0.68);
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

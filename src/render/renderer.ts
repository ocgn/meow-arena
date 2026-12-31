/**
 * 《喵星竞技场（Meow Arena）》高精细像素主渲染器
 * - 严格保持 imageSmoothingEnabled = false
 * - 2.5D 轻俯视 Y-sort 排序（角色、敌人、障碍物、掉落道具）
 * - 复古像素街机 HUD（64×64 像素立绘头像缩放至 32×32 + 血条/能量/切换徽章/波次/连击）
 */

import { ARENA_DECOR } from '../game/arena';
import { CAT_CONFIGS, CATNIP_DURATION, getPartnerCat, SWAP_COOLDOWN } from '../game/characters';
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  type CatAnimState,
  type CatId,
  type Enemy,
  type GameState,
  type Obstacle,
  type Pickup,
} from '../game/types';
import { buildArenaBackground } from './arena-cache';
import { ITEM_RECTS, PROP_RECTS, type SpriteAssets } from './assets';
import { drawParticle, drawProjectile } from './particles';

/** Y-sort 可渲染条目 */
interface DrawableEntry {
  sortY: number;
  draw: () => void;
}

/** 根据角色动画状态与时间计算精灵表 (row, col) */
function getCatFrame(anim: CatAnimState, animTime: number, comboStep: number): { row: number; col: number } {
  switch (anim) {
    case 'idle':
      return { row: 0, col: Math.floor(animTime * 4.2) % 4 };
    case 'run':
      return { row: 1, col: Math.floor(animTime * 10.5) % 6 };
    case 'attack': {
      const base = Math.max(0, Math.min(2, comboStep - 1)) * 2;
      const offset = animTime > 0.09 ? 1 : 0;
      return { row: 2, col: base + offset };
    }
    case 'dodge':
      return { row: 3, col: Math.floor(animTime * 18) % 4 };
    case 'ult':
      return { row: 4, col: Math.min(3, Math.floor(animTime * 8.5)) };
    case 'hurt':
      return { row: 5, col: Math.floor(animTime * 10) % 3 };
    case 'victory':
      return { row: 5, col: 3 };
  }
}

/** 带清晰深色描边的像素文本绘制 */
function drawOutlinedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  size = 8,
  align: CanvasTextAlign = 'left',
  outlineColor = '#1B1614',
): void {
  ctx.font = `bold ${size}px "Courier New", "Microsoft YaHei", monospace`;
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
  ctx.fillStyle = outlineColor;
  const rx = Math.round(x);
  const ry = Math.round(y);
  ctx.fillText(text, rx - 1, ry);
  ctx.fillText(text, rx + 1, ry);
  ctx.fillText(text, rx, ry - 1);
  ctx.fillText(text, rx, ry + 1);
  ctx.fillStyle = color;
  ctx.fillText(text, rx, ry);
}

export class GameRenderer {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly bg: HTMLCanvasElement;
  private readonly tintCanvas: HTMLCanvasElement;
  private readonly tintCtx: CanvasRenderingContext2D;
  private readonly assets: SpriteAssets;
  private mousePos: { x: number; y: number } | null = null;

  constructor(canvas: HTMLCanvasElement, assets: SpriteAssets) {
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.ctx.imageSmoothingEnabled = false;
    this.assets = assets;
    this.bg = buildArenaBackground();

    // 复用离屏闪白着色画布
    this.tintCanvas = document.createElement('canvas');
    this.tintCanvas.width = 48;
    this.tintCanvas.height = 48;
    this.tintCtx = this.tintCanvas.getContext('2d')!;
    this.tintCtx.imageSmoothingEnabled = false;
  }

  /** 更新鼠标在逻辑画布内的准星位置 */
  public setMousePos(pos: { x: number; y: number } | null): void {
    this.mousePos = pos;
  }

  /** 绘制单帧完整画面 */
  public render(state: GameState): void {
    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = false;

    // 屏幕震动偏移
    let sx = 0;
    let sy = 0;
    if (state.shakeTimer > 0 && state.shakeMagnitude > 0) {
      const m = state.shakeMagnitude;
      sx = Math.round((Math.sin(state.time * 95) * 0.7 + Math.cos(state.time * 130) * 0.3) * m);
      sy = Math.round((Math.cos(state.time * 110) * 0.7 + Math.sin(state.time * 80) * 0.3) * m);
    }

    ctx.save();
    ctx.fillStyle = '#2D201A';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    ctx.translate(sx, sy);

    // 1. 预烘焙客厅竞技场背景
    ctx.drawImage(this.bg, 0, 0);

    // 2. 地面软装饰（猫窝与小绿毛线球）
    const bed = ARENA_DECOR.catBed;
    const br = PROP_RECTS.catBed;
    ctx.drawImage(
      this.assets.propsSheet,
      br.x,
      br.y,
      br.w,
      br.h,
      Math.round(bed.x - br.w / 2),
      Math.round(bed.y - br.h / 2),
      br.w,
      br.h,
    );
    const yp = ARENA_DECOR.yarnProp;
    const yr = PROP_RECTS.yarnProp;
    ctx.drawImage(
      this.assets.propsSheet,
      yr.x,
      yr.y,
      yr.w,
      yr.h,
      Math.round(yp.x - yr.w / 2),
      Math.round(yp.y - yr.h / 2),
      yr.w,
      yr.h,
    );

    // 3. 扫地机器人冲刺预警红线（贴地绘制）
    for (const enemy of state.enemies) {
      if (enemy.kind === 'robovac' && enemy.behavior === 'windup') {
        this.drawRobovacTelegraph(enemy, state.time);
      }
    }

    // 4. 地面震波粒子先画
    for (const pt of state.particles) {
      if (pt.kind === 'slam_ring' || pt.kind === 'kick_ring' || pt.kind === 'dust') {
        drawParticle(ctx, pt);
      }
    }

    // 5. 残影粒子
    for (const pt of state.particles) {
      if (pt.kind === 'afterimage' && pt.catId && pt.anim) {
        this.drawCatSprite(
          pt.catId,
          pt.x,
          pt.y,
          pt.facing ?? 1,
          pt.anim,
          pt.animTime ?? 0,
          0,
          false,
          Math.max(0, (pt.life / pt.maxLife) * 0.48),
          0,
          false,
        );
      }
    }

    // 6. 大招暗角聚光
    if (state.ultSpotlightTimer > 0) {
      ctx.fillStyle = 'rgba(18, 14, 24, 0.32)';
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    }

    // 7. Y-sort 排序主体对象（障碍、掉落物、敌人、主角）
    const drawList: DrawableEntry[] = [];

    for (const obs of state.obstacles) {
      drawList.push({ sortY: obs.y, draw: () => this.drawObstacle(obs) });
    }
    for (const item of state.pickups) {
      drawList.push({ sortY: item.y, draw: () => this.drawPickup(item) });
    }
    for (const enemy of state.enemies) {
      drawList.push({ sortY: enemy.y, draw: () => this.drawEnemy(enemy) });
    }
    drawList.push({
      sortY: state.player.y,
      draw: () => {
        const p = state.player;
        // Haru 震地大招前半段跃起动画偏移
        let jumpOffset = 0;
        if (p.ultTimer > 0 && p.activeCat === 'haru') {
          const elapsed = CAT_CONFIGS.haru.ultDuration - p.ultTimer;
          if (elapsed < 0.22) {
            jumpOffset = Math.round(Math.sin((elapsed / 0.22) * Math.PI) * 18);
          }
        }
        // 无敌闪烁（但大招期间常显）
        const blinkSkip =
          p.invulnTimer > 0 && p.ultTimer <= 0 && p.dodgeTimer <= 0 && Math.floor(state.time * 22) % 2 === 0;
        if (blinkSkip) return;

        // 猫薄荷狂暴脚下光环
        if (p.catnipTimer > 0) {
          ctx.save();
          ctx.strokeStyle = 'rgba(130, 245, 130, 0.72)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(Math.round(p.x), Math.round(p.y + 3), 13, 6, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        this.drawCatSprite(
          p.activeCat,
          p.x,
          p.y,
          p.facing,
          p.anim,
          p.animTime,
          p.comboStep,
          p.flashTimer > 0,
          1,
          jumpOffset,
          true,
        );
      },
    });

    drawList.sort((a, b) => a.sortY - b.sortY);
    for (const item of drawList) item.draw();

    // 8. 投射物与上层战斗特效
    for (const proj of state.projectiles) {
      drawProjectile(ctx, proj, state.time);
    }
    for (const pt of state.particles) {
      if (pt.kind !== 'slam_ring' && pt.kind !== 'kick_ring' && pt.kind !== 'dust' && pt.kind !== 'afterimage') {
        drawParticle(ctx, pt);
      }
    }

    // 9. 像素伤害跳字
    for (const ft of state.floatingTexts) {
      const alpha = Math.max(0, ft.life / ft.maxLife);
      ctx.save();
      ctx.globalAlpha = Math.min(1, alpha * 1.4);
      drawOutlinedText(ctx, ft.text, ft.x, ft.y, ft.color, Math.round(8 * (ft.scale ?? 1)), 'center');
      ctx.restore();
    }

    // 10. 瞄准准星（战斗中）
    if (state.phase === 'playing' && this.mousePos) {
      this.drawReticle(this.mousePos.x, this.mousePos.y, state.player.activeCat);
    }

    ctx.restore();

    // 11. 街机 HUD（非标题界面显示，不受屏幕震动影响）
    if (state.phase !== 'title') {
      this.drawHud(state);
    }
  }

  /** 绘制精灵地面椭圆阴影 */
  private drawShadow(x: number, y: number, rx: number, ry: number): void {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(30, 18, 12, 0.34)';
    ctx.beginPath();
    ctx.ellipse(Math.round(x), Math.round(y), rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  /** 将一帧精灵图以纯白轮廓闪光形式画到屏幕 */
  private drawFlashedFrame(
    img: HTMLImageElement,
    sx: number,
    sy: number,
    sw: number,
    sh: number,
    dx: number,
    dy: number,
    flipX: boolean,
  ): void {
    const tctx = this.tintCtx;
    tctx.globalCompositeOperation = 'source-over';
    tctx.clearRect(0, 0, sw, sh);
    tctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
    tctx.globalCompositeOperation = 'source-in';
    tctx.fillStyle = '#FFFFFF';
    tctx.fillRect(0, 0, sw, sh);

    const ctx = this.ctx;
    if (flipX) {
      ctx.save();
      ctx.translate(dx + sw, dy);
      ctx.scale(-1, 1);
      ctx.drawImage(this.tintCanvas, 0, 0, sw, sh, 0, 0, sw, sh);
      ctx.restore();
    } else {
      ctx.drawImage(this.tintCanvas, 0, 0, sw, sh, dx, dy, sw, sh);
    }
  }

  /** 绘制双主角猫咪精灵 */
  private drawCatSprite(
    catId: CatId,
    x: number,
    y: number,
    facing: 1 | -1,
    anim: CatAnimState,
    animTime: number,
    comboStep: number,
    flash: boolean,
    alpha: number,
    jumpOffset: number,
    withShadow: boolean,
  ): void {
    const ctx = this.ctx;
    if (withShadow) {
      const shScale = Math.max(0.55, 1 - jumpOffset * 0.02);
      this.drawShadow(x, y + 3, Math.round(12 * shScale), Math.round(5 * shScale));
    }

    const sheet = catId === 'haru' ? this.assets.haruSheet : this.assets.chuyiSheet;
    const { row, col } = getCatFrame(anim, animTime, comboStep);
    const sx = col * 48;
    const sy = row * 48;
    const dx = Math.round(x - 24);
    const dy = Math.round(y - 40 - jumpOffset);

    ctx.save();
    ctx.globalAlpha = alpha;
    if (flash) {
      this.drawFlashedFrame(sheet, sx, sy, 48, 48, dx, dy, facing === -1);
    } else if (facing === -1) {
      ctx.translate(dx + 48, dy);
      ctx.scale(-1, 1);
      ctx.drawImage(sheet, sx, sy, 48, 48, 0, 0, 48, 48);
    } else {
      ctx.drawImage(sheet, sx, sy, 48, 48, dx, dy, 48, 48);
    }
    ctx.restore();
  }

  /** 绘制障碍物（可破坏纸箱与猫爬架） */
  private drawObstacle(obs: Obstacle): void {
    const ctx = this.ctx;
    if (obs.kind === 'box') {
      const damaged = obs.hp <= obs.maxHp * 0.55;
      const r = damaged ? PROP_RECTS.boxDamaged : PROP_RECTS.boxIntact;
      this.drawShadow(obs.x, obs.y + 6, 15, 5);
      const dx = Math.round(obs.x - r.w / 2);
      const dy = Math.round(obs.y - r.h + 9);
      if (obs.flashTimer > 0) {
        this.drawFlashedFrame(this.assets.propsSheet, r.x, r.y, r.w, r.h, dx, dy, false);
      } else {
        ctx.drawImage(this.assets.propsSheet, r.x, r.y, r.w, r.h, dx, dy, r.w, r.h);
      }
    } else {
      const r = PROP_RECTS.catTower;
      this.drawShadow(obs.x, obs.y + 6, 18, 6);
      ctx.drawImage(
        this.assets.propsSheet,
        r.x,
        r.y,
        r.w,
        r.h,
        Math.round(obs.x - r.w / 2),
        Math.round(obs.y - r.h + 10),
        r.w,
        r.h,
      );
    }
  }

  /** 绘制地面掉落道具 */
  private drawPickup(item: Pickup): void {
    const ctx = this.ctx;
    const blink = item.life < 3.5 && Math.floor(item.life * 8) % 2 === 0;
    if (blink) return;
    const bob = Math.round(Math.sin(item.bobPhase) * 2);
    const r = ITEM_RECTS[item.kind];
    this.drawShadow(item.x, item.y + 4, 6, 3);
    ctx.drawImage(
      this.assets.itemsSheet,
      r.x,
      r.y,
      r.w,
      r.h,
      Math.round(item.x - 8),
      Math.round(item.y - 12 + bob),
      r.w,
      r.h,
    );
  }

  /** 绘制扫地机器人冲刺激光预警线 */
  private drawRobovacTelegraph(enemy: Enemy, time: number): void {
    const ctx = this.ctx;
    const flash = Math.floor(time * 24) % 2 === 0;
    ctx.save();
    ctx.strokeStyle = flash ? 'rgba(255, 76, 76, 0.85)' : 'rgba(255, 196, 110, 0.65)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(Math.round(enemy.x), Math.round(enemy.y - 4));
    ctx.lineTo(
      Math.round(enemy.x + Math.cos(enemy.telegraphAngle) * 145),
      Math.round(enemy.y - 4 + Math.sin(enemy.telegraphAngle) * 145),
    );
    ctx.stroke();
    ctx.restore();
    drawOutlinedText(ctx, '!', enemy.x, enemy.y - 34, '#FF5A5A', 10, 'center');
  }

  /** 绘制敌人精灵与微血条 */
  private drawEnemy(enemy: Enemy): void {
    const ctx = this.ctx;
    let sheet = this.assets.mouseSheet;
    let size = 24;
    let frame = Math.floor(enemy.animTime * 10) % 4;
    let flipX = enemy.facing === -1;

    if (enemy.kind === 'yarn') {
      sheet = this.assets.yarnSheet;
      size = 28;
      frame = Math.floor(enemy.animTime * 8) % 4;
      // 毛线怪默认朝左，向右时翻转
      flipX = enemy.facing === 1;
    } else if (enemy.kind === 'robovac') {
      sheet = this.assets.robovacSheet;
      size = 36;
      frame = Math.floor(enemy.animTime * (enemy.behavior === 'dash' ? 16 : 6)) % 4;
      flipX = false;
    }

    this.drawShadow(enemy.x, enemy.y + 3, Math.round(enemy.radius * 1.1), Math.round(enemy.radius * 0.45));
    const sx = frame * size;
    const dx = Math.round(enemy.x - size / 2);
    const dy = Math.round(enemy.y - size + 7);

    if (enemy.flashTimer > 0) {
      this.drawFlashedFrame(sheet, sx, 0, size, size, dx, dy, flipX);
    } else if (flipX) {
      ctx.save();
      ctx.translate(dx + size, dy);
      ctx.scale(-1, 1);
      ctx.drawImage(sheet, sx, 0, size, size, 0, 0, size, size);
      ctx.restore();
    } else {
      ctx.drawImage(sheet, sx, 0, size, size, dx, dy, size, size);
    }

    // 受伤后显示简约像素微血条
    if (enemy.hp < enemy.maxHp) {
      const bw = enemy.kind === 'robovac' ? 24 : 16;
      const bx = Math.round(enemy.x - bw / 2);
      const by = dy - 3;
      ctx.fillStyle = '#1E1818';
      ctx.fillRect(bx - 1, by - 1, bw + 2, 4);
      const pct = Math.max(0, enemy.hp / enemy.maxHp);
      ctx.fillStyle = enemy.kind === 'robovac' ? '#58D6F0' : '#E86258';
      ctx.fillRect(bx, by, Math.round(bw * pct), 2);
    }
  }

  /** 绘制柔和像素十字准星 */
  private drawReticle(mx: number, my: number, catId: CatId): void {
    const ctx = this.ctx;
    const x = Math.round(mx);
    const y = Math.round(my);
    const col = catId === 'haru' ? '#DCE2EA' : '#FFE082';
    ctx.fillStyle = '#1B1614';
    ctx.fillRect(x - 5, y - 1, 3, 3);
    ctx.fillRect(x + 3, y - 1, 3, 3);
    ctx.fillRect(x - 1, y - 5, 3, 3);
    ctx.fillRect(x - 1, y + 3, 3, 3);
    ctx.fillStyle = col;
    ctx.fillRect(x - 4, y, 2, 1);
    ctx.fillRect(x + 3, y, 2, 1);
    ctx.fillRect(x, y - 4, 1, 2);
    ctx.fillRect(x, y + 3, 1, 2);
    ctx.fillRect(x, y, 1, 1);
  }

  /** 绘制顶部复古街机像素 HUD */
  private drawHud(state: GameState): void {
    const ctx = this.ctx;
    const p = state.player;
    const activeVital = p.roster[p.activeCat];
    const partnerId = getPartnerCat(p.activeCat);
    const partnerVital = p.roster[partnerId];
    const cfg = CAT_CONFIGS[p.activeCat];

    // --- 左上：主战角色头像框 + 血条 + 大招能量条 ---
    ctx.fillStyle = 'rgba(26, 20, 18, 0.86)';
    ctx.fillRect(8, 6, 134, 38);
    ctx.strokeStyle = cfg.accentColor;
    ctx.lineWidth = 1;
    ctx.strokeRect(8.5, 6.5, 133, 37);

    const portrait = p.activeCat === 'haru' ? this.assets.haruPortrait : this.assets.chuyiPortrait;
    ctx.drawImage(portrait, 0, 0, 64, 64, 11, 9, 32, 32);

    // 名字
    drawOutlinedText(ctx, `${cfg.name} ${cfg.title}`, 46, 8, cfg.accentLight, 8, 'left');

    // HP 条
    const hpW = 90;
    const hpPct = Math.max(0, activeVital.hp / activeVital.maxHp);
    ctx.fillStyle = '#141010';
    ctx.fillRect(46, 20, hpW, 8);
    ctx.fillStyle = hpPct > 0.35 ? '#E05A5A' : '#FF3838';
    ctx.fillRect(47, 21, Math.round((hpW - 2) * hpPct), 6);
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(47, 21, Math.round((hpW - 2) * hpPct), 2);
    drawOutlinedText(
      ctx,
      `${Math.ceil(activeVital.hp)}/${activeVital.maxHp}`,
      46 + hpW / 2,
      19,
      '#FFFFFF',
      7,
      'center',
    );

    // 能量条（满格闪烁 [Q] 就绪）
    const enPct = Math.max(0, activeVital.energy / activeVital.maxEnergy);
    const ultReady = enPct >= 1;
    ctx.fillStyle = '#141010';
    ctx.fillRect(46, 31, hpW, 7);
    ctx.fillStyle = ultReady
      ? Math.floor(state.time * 10) % 2 === 0
        ? '#FFF176'
        : '#F5B041'
      : p.activeCat === 'haru'
        ? '#8EA6C2'
        : '#E6A84C';
    ctx.fillRect(47, 32, Math.round((hpW - 2) * enPct), 5);
    drawOutlinedText(ctx, ultReady ? '[Q] 大招就绪!' : 'SP', 46 + hpW / 2, 30, ultReady ? '#1B1614' : '#F4ECE0', 6, 'center', ultReady ? '#FFE97D' : '#141010');

    // 离场伙伴徽章（[E] 切换援护）
    ctx.fillStyle = 'rgba(26, 20, 18, 0.86)';
    ctx.fillRect(146, 6, 30, 38);
    ctx.strokeStyle = partnerVital.fainted ? '#4A3F3B' : p.swapCooldown <= 0 ? '#9CE288' : '#7A6E66';
    ctx.strokeRect(146.5, 6.5, 29, 37);
    const partnerPort = partnerId === 'haru' ? this.assets.haruPortrait : this.assets.chuyiPortrait;
    ctx.save();
    if (partnerVital.fainted || p.swapCooldown > 0) ctx.globalAlpha = 0.45;
    ctx.drawImage(partnerPort, 0, 0, 64, 64, 151, 9, 20, 20);
    ctx.restore();
    // 伙伴微血条
    const pPct = partnerVital.fainted ? 0 : Math.max(0, partnerVital.hp / partnerVital.maxHp);
    ctx.fillStyle = '#141010';
    ctx.fillRect(149, 31, 24, 3);
    ctx.fillStyle = '#7EE081';
    ctx.fillRect(149, 31, Math.round(24 * pPct), 3);
    const swapLabel = partnerVital.fainted
      ? 'KO'
      : p.swapCooldown > 0
        ? `${Math.ceil(p.swapCooldown)}s`
        : '[E]';
    const labelRatio = p.swapCooldown / SWAP_COOLDOWN;
    drawOutlinedText(
      ctx,
      swapLabel,
      161,
      35,
      partnerVital.fainted ? '#B08080' : labelRatio <= 0 ? '#A8F088' : '#CFC5BA',
      6,
      'center',
    );

    // --- 顶部中央：波次与剩余敌人 ---
    const remain = state.enemies.length + state.pendingSpawns.length;
    ctx.fillStyle = 'rgba(26, 20, 18, 0.84)';
    ctx.fillRect(198, 6, 84, 24);
    ctx.strokeStyle = '#9C7B52';
    ctx.strokeRect(198.5, 6.5, 83, 23);
    drawOutlinedText(ctx, `WAVE ${state.wave}`, 240, 8, '#FFE59B', 8, 'center');
    drawOutlinedText(ctx, `剩余 ${remain}`, 240, 19, '#DCE2EA', 6, 'center');

    // 猫薄荷增益倒计时条
    if (p.catnipTimer > 0) {
      const nipPct = Math.min(1, p.catnipTimer / CATNIP_DURATION);
      ctx.fillStyle = 'rgba(20, 32, 22, 0.88)';
      ctx.fillRect(198, 33, 84, 8);
      ctx.fillStyle = '#6AE87A';
      ctx.fillRect(199, 34, Math.round(82 * nipPct), 6);
      drawOutlinedText(ctx, '猫薄荷!', 240, 33, '#FFFFFF', 6, 'center');
    }

    // --- 右上：分数、最高分、连击 ---
    ctx.fillStyle = 'rgba(26, 20, 18, 0.86)';
    ctx.fillRect(354, 6, 118, 32);
    ctx.strokeStyle = '#8F7352';
    ctx.strokeRect(354.5, 6.5, 117, 31);
    drawOutlinedText(ctx, `SCORE ${state.score.toString().padStart(6, '0')}`, 466, 9, '#FFF0B8', 8, 'right');
    drawOutlinedText(ctx, `BEST  ${Math.max(state.highScore.bestScore, state.score).toString().padStart(6, '0')}`, 466, 21, '#B8C1CC', 7, 'right');

    if (state.combo >= 2) {
      const pulse = Math.sin(state.time * 16) > 0 ? '#FFE066' : '#FAF5EC';
      drawOutlinedText(ctx, `${state.combo} HIT!`, 466, 43, pulse, 10, 'right');
    }

    // --- 中央瞬时横幅（WAVE / 大招名 / 切换提示） ---
    if (state.bannerTimer > 0 && state.bannerText) {
      const alpha = Math.min(1, state.bannerTimer * 2.5);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = 'rgba(24, 18, 16, 0.72)';
      ctx.fillRect(130, 88, 220, 22);
      ctx.strokeStyle = '#E6B873';
      ctx.strokeRect(130.5, 88.5, 219, 21);
      drawOutlinedText(ctx, state.bannerText, 240, 93, '#FFE99E', 11, 'center');
      ctx.restore();
    }

    // --- 底部极简键位提示条 ---
    ctx.fillStyle = 'rgba(24, 18, 16, 0.68)';
    ctx.fillRect(88, 253, 304, 13);
    drawOutlinedText(
      ctx,
      'WASD移动  左键/J连招  空格/右键闪避  Q大招  E切换  P暂停  M静音',
      240,
      256,
      '#E2D6C5',
      6,
      'center',
    );
  }
}

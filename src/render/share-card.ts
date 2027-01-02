/**
 * 《喵星竞技场（Meow Arena）》精细像素风分享战报卡片 PNG 生成器
 *
 * 特点：
 * - 固定输出 960×540（480×270 的精确 2× 整数倍 16:9 像素画幅），全链路 imageSmoothingEnabled = false；
 * - 复用当前战报所属主题的预烘焙像素场景背景、实时换肤后的 Haru/Chuyi 64×64 头像（2× 放大至 128×128）、
 *   模式徽章、合体徽章、强化词条图标与小鱼干/罐头图标，零原始生活照片，100% 像素风；
 * - 支持结算页即时导出与「战绩回顾」任意历史战报导出。
 */

import { ARENA_THEMES } from '../game/arena';
import { formatBossAffixTags } from '../game/affixes';
import { formatHistoryTime, formatShareCardFilename, GAME_MODE_DEFS } from '../game/modes';
import { CHUYI_SKINS, HARU_SKINS, TITLE_DEFS } from '../game/meta';
import type { ArenaThemeId, BattleHistoryEntry, CatId, EquippedAccessories } from '../game/types';
import { ITEM_RECTS, type SpriteAssets } from './assets';
import type { SkinPaletteCache } from './skin-palette';

/** 分享战报画布尺寸（480×270 的 2× 精确像素放大） */
export const SHARE_CARD_WIDTH = 960;
export const SHARE_CARD_HEIGHT = 540;

const FONT_STACK = '"Courier New", "Microsoft YaHei", "PingFang SC", monospace';

/** 渲染带深色像素轮廓的文本 */
function drawPixelText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  size: number,
  align: CanvasTextAlign = 'left',
  weight: 'bold' | 'normal' = 'bold',
  strokeWidth = 3,
): void {
  ctx.save();
  ctx.font = `${weight} ${size}px ${FONT_STACK}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
  ctx.lineJoin = 'round';
  if (strokeWidth > 0) {
    ctx.strokeStyle = '#120C0C';
    ctx.lineWidth = strokeWidth;
    ctx.strokeText(text, Math.round(x), Math.round(y));
  }
  ctx.fillStyle = color;
  ctx.fillText(text, Math.round(x), Math.round(y));
  ctx.restore();
}

/** 绘制复古像素双线边框面板 */
function drawPixelPanel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  border: string,
  innerHighlight = 'rgba(255, 244, 214, 0.08)',
): void {
  const ix = Math.round(x);
  const iy = Math.round(y);
  const iw = Math.round(w);
  const ih = Math.round(h);
  ctx.fillStyle = '#0F0A0A';
  ctx.fillRect(ix - 2, iy - 2, iw + 4, ih + 4);
  ctx.fillStyle = fill;
  ctx.fillRect(ix, iy, iw, ih);
  ctx.fillStyle = innerHighlight;
  ctx.fillRect(ix + 2, iy + 2, iw - 4, 2);
  ctx.strokeStyle = border;
  ctx.lineWidth = 2;
  ctx.strokeRect(ix + 1, iy + 1, iw - 2, ih - 2);
}

/** 绘制 2×2 四角像素装饰铆钉 */
function drawCornerRivets(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
): void {
  ctx.fillStyle = color;
  ctx.fillRect(x + 4, y + 4, 6, 6);
  ctx.fillRect(x + w - 10, y + 4, 6, 6);
  ctx.fillRect(x + 4, y + h - 10, 6, 6);
  ctx.fillRect(x + w - 10, y + h - 10, 6, 6);
}

export interface ShareCardRenderDeps {
  assets: SpriteAssets;
  skinCache: SkinPaletteCache;
  getBackground: (theme: ArenaThemeId) => HTMLCanvasElement;
  versionLabel?: string;
}

/** 将单条战报数据绘制为 960×540 高精细像素风分享卡片 Canvas */
export function renderShareCardCanvas(
  entry: BattleHistoryEntry,
  deps: ShareCardRenderDeps,
): HTMLCanvasElement {
  const { assets, skinCache, getBackground, versionLabel = 'v0.45' } = deps;
  const canvas = document.createElement('canvas');
  canvas.width = SHARE_CARD_WIDTH;
  canvas.height = SHARE_CARD_HEIGHT;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  const modeDef = GAME_MODE_DEFS[entry.mode];
  const themeDef = ARENA_THEMES[entry.arenaTheme] ?? ARENA_THEMES.living;
  const accent = entry.victory ? '#FFE066' : modeDef.accentColor;

  // 1. 主题像素背景（2× 最近邻铺满 + 柔和暗角蒙版确保数据对比锐利）
  const bg = getBackground(entry.arenaTheme);
  ctx.drawImage(bg, 0, 0, SHARE_CARD_WIDTH, SHARE_CARD_HEIGHT);
  const shade = ctx.createLinearGradient(0, 0, 0, SHARE_CARD_HEIGHT);
  shade.addColorStop(0, 'rgba(18, 12, 16, 0.72)');
  shade.addColorStop(0.5, 'rgba(16, 12, 18, 0.78)');
  shade.addColorStop(1, 'rgba(12, 9, 14, 0.90)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, SHARE_CARD_WIDTH, SHARE_CARD_HEIGHT);

  // 外框双线像素饰边
  drawPixelPanel(ctx, 18, 18, SHARE_CARD_WIDTH - 36, SHARE_CARD_HEIGHT - 36, 'rgba(28, 20, 22, 0.62)', accent);
  ctx.strokeStyle = 'rgba(255, 240, 200, 0.25)';
  ctx.lineWidth = 2;
  ctx.strokeRect(26, 26, SHARE_CARD_WIDTH - 52, SHARE_CARD_HEIGHT - 52);
  drawCornerRivets(ctx, 18, 18, SHARE_CARD_WIDTH - 36, SHARE_CARD_HEIGHT - 36, accent);

  // 2. 顶部标题横幅与综合评级印章
  ctx.fillStyle = entry.victory ? '#FFE066' : '#F0C975';
  ctx.fillRect(42, 42, 232, 24);
  drawPixelText(ctx, `MEOW ARENA · ${versionLabel}`, 158, 47, '#1B130E', 13, 'center', 'bold', 0);

  // 模式图标与模式标题
  ctx.drawImage(assets.modeIconsSheet, modeDef.iconIndex * 16, 0, 16, 16, 42, 76, 32, 32);
  const headline = entry.victory
    ? entry.mode === 'boss_rush'
      ? '四冠制霸大凯旋!'
      : entry.mode === 'daily'
        ? '每日种子挑战凯旋!'
        : '十波守护大胜利!'
    : `${modeDef.name} · 战报卡`;
  drawPixelText(ctx, headline, 84, 74, '#FFF6E3', 28, 'left', 'bold', 4);

  const waveLabel =
    entry.maxWaves > 0 ? `${Math.min(entry.wave, entry.maxWaves)}/${entry.maxWaves}` : `W${entry.wave}`;
  const statusTag = entry.victory ? '凯旋' : '歇业';
  const subParts = [`${modeDef.name} · ${statusTag}`, `进度 ${waveLabel}`, themeDef.name];
  if (entry.dailySeedCode) {
    subParts.push(`种子 ${entry.dailySeedCode}`);
  }
  if (entry.dailyBiasName) {
    subParts.push(`偏置 ${entry.dailyBiasName}`);
  }
  const titleDef = entry.equippedTitle ? TITLE_DEFS[entry.equippedTitle] : null;
  if (titleDef) {
    subParts.push(`称号「${titleDef.name}」`);
  }
  const affixLabel = formatBossAffixTags(entry.affixes);
  if (affixLabel) {
    subParts.push(`词缀 ${affixLabel}`);
  }
  drawPixelText(ctx, subParts.join('  |  '), 42, 114, '#DECBAE', 13, 'left', 'normal', 2);

  // 右上综合评级印章
  drawPixelPanel(ctx, 816, 42, 102, 86, 'rgba(18, 13, 18, 0.94)', entry.rankColor);
  drawPixelText(ctx, '综合评级', 867, 50, '#D6C6B2', 12, 'center', 'bold', 1);
  drawPixelText(ctx, entry.rank, 867, 68, entry.rankColor, 44, 'center', 'bold', 4);

  // 3. 中央核心 KPI 四格条
  const kpis: Array<{ label: string; value: string; color: string }> = [
    { label: '本局得分', value: String(entry.score), color: '#FFE59B' },
    { label: '波次进度', value: waveLabel, color: modeDef.accentColor },
    { label: '战斗用时', value: entry.formattedDuration, color: '#9BE8FF' },
    { label: '最高连击', value: String(entry.maxCombo), color: '#FFB385' },
  ];
  const kpiW = 208;
  const kpiGap = 14;
  kpis.forEach((item, i) => {
    const x = 42 + i * (kpiW + kpiGap);
    drawPixelPanel(ctx, x, 146, kpiW, 64, 'rgba(22, 17, 22, 0.88)', '#6A5241');
    drawPixelText(ctx, item.label, x + kpiW / 2, 154, '#C8B8A4', 12, 'center', 'normal', 1);
    drawPixelText(ctx, item.value, x + kpiW / 2, 174, item.color, 26, 'center', 'bold', 3);
  });

  // 4. 双猫实时换肤 128×128 像素头像与输出占比对比区
  drawPixelPanel(ctx, 42, 226, 876, 160, 'rgba(20, 15, 22, 0.88)', '#5D4838');

  const drawPortraitBox = (
    catId: CatId,
    skinId: string,
    bx: number,
    by: number,
    isMvp: boolean,
    accessories?: EquippedAccessories | null,
  ) => {
    const baseImg = catId === 'haru' ? assets.haruPortrait : assets.chuyiPortrait;
    const portCanvas = skinCache.getComposedPortraitCanvas(
      catId,
      skinId,
      baseImg,
      assets.accessoriesPortraitSheet,
      accessories,
    );
    const frameColor = isMvp ? '#FFE066' : catId === 'haru' ? '#9EC2E6' : '#F2B86A';
    drawPixelPanel(ctx, bx, by, 134, 134, 'rgba(34, 28, 34, 0.96)', frameColor);
    ctx.drawImage(portCanvas, bx + 3, by + 3, 128, 128);
    if (isMvp) {
      ctx.fillStyle = '#FFE066';
      ctx.fillRect(bx + 36, by - 11, 62, 18);
      ctx.strokeStyle = '#1E1410';
      ctx.lineWidth = 2;
      ctx.strokeRect(bx + 36, by - 11, 62, 18);
      drawPixelText(ctx, 'MVP', bx + 67, by - 8, '#1E1410', 12, 'center', 'bold', 0);
    }
  };

  drawPortraitBox('haru', entry.haruSkin, 58, 240, entry.mvpCat === 'haru', entry.haruAccessories);
  drawPortraitBox('chuyi', entry.chuyiSkin, 768, 240, entry.mvpCat === 'chuyi', entry.chuyiAccessories);

  // 中央双猫合体徽章与输出条
  const haruSkinName = HARU_SKINS[entry.haruSkin]?.name ?? '经典';
  const chuyiSkinName = CHUYI_SKINS[entry.chuyiSkin]?.name ?? '经典';
  drawPixelText(ctx, 'Haru', 210, 246, '#CBE4FF', 22, 'left', 'bold', 3);
  drawPixelText(ctx, haruSkinName, 210, 274, '#8FAEC9', 12, 'left', 'normal', 1);
  drawPixelText(ctx, `${entry.haruDamage} (${entry.haruSharePct}%)`, 210, 342, '#9FD4FF', 16, 'left', 'bold', 2);

  drawPixelText(ctx, 'Chuyi', 750, 246, '#FFE3A8', 22, 'right', 'bold', 3);
  drawPixelText(ctx, chuyiSkinName, 750, 274, '#CCA97C', 12, 'right', 'normal', 1);
  drawPixelText(ctx, `(${entry.chuyiSharePct}%) ${entry.chuyiDamage}`, 750, 342, '#FFD282', 16, 'right', 'bold', 2);

  // 合体徽章居中
  ctx.drawImage(assets.duoEmblem, 480 - 24, 242, 48, 48);

  // 输出占比像素条
  const barX = 210;
  const barY = 304;
  const barW = 540;
  const barH = 26;
  const haruPct = entry.totalDamage > 0 ? entry.haruSharePct : 50;
  const haruFillW = Math.round((barW * haruPct) / 100);
  ctx.fillStyle = '#0D090D';
  ctx.fillRect(barX - 2, barY - 2, barW + 4, barH + 4);
  ctx.fillStyle = '#6FA7DC';
  ctx.fillRect(barX, barY, haruFillW, barH);
  ctx.fillStyle = '#A6D0F7';
  ctx.fillRect(barX, barY, haruFillW, 6);
  ctx.fillStyle = '#E09745';
  ctx.fillRect(barX + haruFillW, barY, barW - haruFillW, barH);
  ctx.fillStyle = '#F7CA7D';
  ctx.fillRect(barX + haruFillW, barY, barW - haruFillW, 6);
  ctx.fillStyle = '#FFF7E0';
  ctx.fillRect(barX + haruFillW - 1, barY, 2, barH);
  drawPixelText(ctx, `总输出 ${entry.totalDamage}`, 480, 342, '#EFE2CB', 15, 'center', 'bold', 2);

  // 5. 次级战斗数据横条
  const teleText = [
    `击退 ${entry.kills}`,
    `完美闪避率 ${entry.perfectDodges}/${entry.dodgeAttempts} (${entry.perfectDodgeRatePct}%)`,
    `暴击 ${entry.crits}`,
    `最高单击 ${entry.maxSingleHit}`,
    `护盾挡伤 ${entry.shieldBlocks}`,
    `承伤 ${entry.damageTaken}`,
  ].join('   ·   ');
  drawPixelText(ctx, teleText, 480, 400, '#DFD2BC', 13, 'center', 'normal', 2);

  // 6. 最优强化词条像素芯片与已激活羁绊
  let chipX = 42;
  const chipY = 426;
  if (entry.topUpgrades.length > 0) {
    for (const u of entry.topUpgrades.slice(0, 4)) {
      const chipW = 148;
      drawPixelPanel(ctx, chipX, chipY, chipW, 44, 'rgba(26, 20, 26, 0.92)', u.accentColor);
      ctx.drawImage(assets.upgradesSheet, u.iconIndex * 16, 0, 16, 16, chipX + 6, chipY + 6, 32, 32);
      drawPixelText(ctx, u.name, chipX + 44, chipY + 8, u.accentColor, 13, 'left', 'bold', 1);
      drawPixelText(ctx, `×${u.stacks}`, chipX + 44, chipY + 25, '#FFF4DA', 12, 'left', 'bold', 1);
      chipX += chipW + 10;
    }
  } else {
    drawPixelText(ctx, '本局尚未习得强化词条', 46, chipY + 14, '#A89784', 13, 'left', 'normal', 1);
  }

  // 右侧：羁绊标签或猫罐头奖励
  if (entry.activeSynergies.length > 0) {
    let sx = 918;
    for (let i = entry.activeSynergies.length - 1; i >= 0; i--) {
      const syn = entry.activeSynergies[i];
      const sw = 88;
      sx -= sw;
      drawPixelPanel(ctx, sx, chipY + 6, sw, 32, 'rgba(34, 24, 30, 0.94)', syn.accentColor);
      drawPixelText(ctx, syn.name, sx + sw / 2, chipY + 15, syn.accentColor, 12, 'center', 'bold', 1);
      sx -= 8;
    }
  } else {
    ctx.drawImage(
      assets.itemsSheet,
      ITEM_RECTS.can.x,
      ITEM_RECTS.can.y,
      ITEM_RECTS.can.w,
      ITEM_RECTS.can.h,
      810,
      chipY + 6,
      32,
      32,
    );
    drawPixelText(ctx, `+${entry.cansEarned} 罐头`, 848, chipY + 15, '#FFE066', 14, 'left', 'bold', 2);
  }

  // 7. 底部水印与时间戳
  const timeStr = formatHistoryTime(entry.endedAt);
  const footLeft = `在线试玩：https://ocgn.github.io/meow-arena/   ·   本局获罐 +${entry.cansEarned}`;
  const footRight = timeStr ? `Haru & Chuyi  ·  ${timeStr}` : 'Haru & Chuyi  ·  Fine Pixel Art';
  drawPixelText(ctx, footLeft, 42, 490, '#A89B8B', 12, 'left', 'normal', 1);
  drawPixelText(ctx, footRight, 918, 490, '#C9B596', 12, 'right', 'normal', 1);

  return canvas;
}

/** 触发浏览器下载分享战报 PNG，返回是否成功发起下载及文件名 */
export function downloadShareCardPng(
  canvas: HTMLCanvasElement,
  entry: BattleHistoryEntry,
): Promise<{ ok: boolean; filename: string }> {
  const filename = formatShareCardFilename(entry);
  return new Promise((resolve) => {
    const triggerDownload = (url: string, revoke: boolean) => {
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      if (revoke) {
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
      resolve({ ok: true, filename });
    };

    try {
      if (typeof canvas.toBlob === 'function') {
        canvas.toBlob((blob) => {
          if (!blob) {
            triggerDownload(canvas.toDataURL('image/png'), false);
            return;
          }
          triggerDownload(URL.createObjectURL(blob), true);
        }, 'image/png');
      } else {
        triggerDownload(canvas.toDataURL('image/png'), false);
      }
    } catch {
      resolve({ ok: false, filename });
    }
  });
}

/**
 * 《喵星竞技场（Meow Arena）》精细像素风战绩对比曲线图 PNG 导出器
 *
 * 特点：
 * - 固定输出 960×540（480×270 的精确 2× 整数倍），严格关闭双线性平滑保持锐利像素质感；
 * - 直观呈现最近 1–5 局（按时间旧 → 新正序）的三重核心对比轨迹：
 *   1) 左主图：综合得分折线（鎏金主线 + 梯度面积 + 胜利星点 + 词缀角标）与均分虚线；
 *   2) 右副图：双猫总输出走势对比（Haru 冰蓝折线 vs Chuyi 琥珀金折线）+ 完美闪避率青绿柱标；
 *   3) 底部摘要条：最高分 / 进步幅度 / 胜率 / 启用词缀局数 / 双猫累计输出占比。
 */

import { ARENA_THEMES } from '../game/arena';
import { BOSS_AFFIX_DEFS } from '../game/affixes';
import {
  buildHistoryComparisonStats,
  formatComparisonChartFilename,
  HISTORY_FILTER_LABELS,
  type ComparisonDataPoint,
  type HistoryFilterMode,
} from '../game/modes';
import type { ArenaThemeId, BattleHistoryEntry } from '../game/types';
import type { SpriteAssets } from './assets';
import { SHARE_CARD_HEIGHT, SHARE_CARD_WIDTH } from './share-card';

const FONT_STACK = '"Courier New", "Microsoft YaHei", "PingFang SC", monospace';

export interface CompareChartRenderDeps {
  assets: SpriteAssets;
  getBackground: (theme: ArenaThemeId) => HTMLCanvasElement;
  versionLabel?: string;
  /** 可选：当前对比曲线图对应的模式筛选条件 */
  filterMode?: HistoryFilterMode;
}

/** 渲染带深色描边的像素锐利文本 */
function drawText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  size: number,
  align: CanvasTextAlign = 'left',
  weight: 'bold' | 'normal' = 'bold',
  strokeWidth = 2,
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

/** 绘制双线复古像素面板 */
function drawPanel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  border: string,
): void {
  const ix = Math.round(x);
  const iy = Math.round(y);
  const iw = Math.round(w);
  const ih = Math.round(h);
  ctx.fillStyle = '#0E090C';
  ctx.fillRect(ix - 2, iy - 2, iw + 4, ih + 4);
  ctx.fillStyle = fill;
  ctx.fillRect(ix, iy, iw, ih);
  ctx.fillStyle = 'rgba(255, 245, 214, 0.08)';
  ctx.fillRect(ix + 2, iy + 2, iw - 4, 2);
  ctx.strokeStyle = border;
  ctx.lineWidth = 2;
  ctx.strokeRect(ix + 1, iy + 1, iw - 2, ih - 2);
}

/** 计算给定索引数组在绘图区内的像素 X 坐标（单点自动居中） */
function getPointX(index: number, count: number, plotX: number, plotW: number): number {
  if (count <= 1) return Math.round(plotX + plotW * 0.5);
  return Math.round(plotX + (plotW * index) / (count - 1));
}

/** 将非负数值映射为绘图区 Y 坐标 */
function getPointY(value: number, maxVal: number, plotY: number, plotH: number): number {
  const safeMax = Math.max(1, maxVal);
  const ratio = Math.max(0, Math.min(1, value / safeMax));
  return Math.round(plotY + plotH - ratio * plotH);
}

/** 计算整齐的纵轴刻度上限（含 4/6/8 阶梯，防止如 4820 直接跳到 10000 浪费上半空间） */
function computeNiceMax(value: number, fallback: number): number {
  if (value <= 0) return fallback;
  const rough = value * 1.18;
  const mag = Math.pow(10, Math.floor(Math.log10(rough)));
  const norm = rough / mag;
  const step =
    norm <= 1.2 ? 1.2
    : norm <= 1.5 ? 1.5
    : norm <= 2 ? 2
    : norm <= 2.5 ? 2.5
    : norm <= 3 ? 3
    : norm <= 4 ? 4
    : norm <= 6 ? 6
    : norm <= 8 ? 8
    : 10;
  return Math.ceil((step * mag) / 10) * 10;
}

/** 绘制水平网格虚线与刻度标签 */
function drawHorizontalGrid(
  ctx: CanvasRenderingContext2D,
  plotX: number,
  plotY: number,
  plotW: number,
  plotH: number,
  maxVal: number,
  unit = '',
): void {
  const steps = 4;
  ctx.save();
  ctx.strokeStyle = 'rgba(218, 198, 166, 0.14)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= steps; i++) {
    const val = Math.round((maxVal * i) / steps);
    const y = Math.round(plotY + plotH - (plotH * i) / steps);
    ctx.beginPath();
    ctx.moveTo(plotX, y + 0.5);
    ctx.lineTo(plotX + plotW, y + 0.5);
    ctx.stroke();
    drawText(ctx, `${val}${unit}`, plotX - 8, y - 6, '#9F8E7B', 10, 'right', 'normal', 0);
  }
  ctx.restore();
}

/** 绘制单条锐利折线 + 方形像素节点 */
function drawLineSeries(
  ctx: CanvasRenderingContext2D,
  pts: Array<{ x: number; y: number }>,
  color: string,
  lineWidth = 3,
  nodeSize = 8,
  glowFill?: string,
): void {
  if (pts.length === 0) return;
  ctx.save();
  if (glowFill && pts.length >= 2) {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    const baseY = Math.max(...pts.map((p) => p.y), 0);
    ctx.lineTo(pts[pts.length - 1].x, baseY);
    ctx.closePath();
    ctx.fillStyle = glowFill;
    ctx.fill();
  }
  if (pts.length >= 2) {
    ctx.strokeStyle = '#120C0C';
    ctx.lineWidth = lineWidth + 2;
    ctx.lineJoin = 'miter';
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();

    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();
  }
  const half = Math.floor(nodeSize / 2);
  for (const p of pts) {
    ctx.fillStyle = '#120C0C';
    ctx.fillRect(p.x - half - 1, p.y - half - 1, nodeSize + 2, nodeSize + 2);
    ctx.fillStyle = color;
    ctx.fillRect(p.x - half, p.y - half, nodeSize, nodeSize);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(p.x - 1, p.y - 1, 2, 2);
  }
  ctx.restore();
}

/** 绘制底部 X 轴标签与词缀微型像素徽章 */
function drawXAxisLabels(
  ctx: CanvasRenderingContext2D,
  points: readonly ComparisonDataPoint[],
  plotX: number,
  plotW: number,
  yBase: number,
  assets: SpriteAssets,
  showAffixes: boolean,
): void {
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const pt = points[i];
    const x = getPointX(i, n, plotX, plotW);
    drawText(ctx, `${pt.label} ${pt.shortMode}`, x, yBase, '#EFE2CB', 11, 'center', 'bold', 1);
    drawText(ctx, `${pt.waveLabel} · ${pt.rank}`, x, yBase + 14, pt.rankColor, 10, 'center', 'bold', 1);
    if (showAffixes && pt.affixes.length > 0) {
      // 使用原生 16×16 整数像素绘制，避免分数缩放发糊
      const iconSz = 16;
      const totalW = pt.affixes.length * iconSz + (pt.affixes.length - 1) * 3;
      let ax = Math.round(x - totalW / 2);
      for (const id of pt.affixes) {
        const def = BOSS_AFFIX_DEFS[id];
        ctx.drawImage(assets.affixesSheet, def.iconIndex * 16, 0, 16, 16, ax, yBase + 27, iconSz, iconSz);
        ax += iconSz + 3;
      }
    }
  }
}

/** 将最近 1–5 局战报渲染为 960×540 精细像素战绩对比曲线图 Canvas */
export function renderComparisonChartCanvas(
  history: readonly BattleHistoryEntry[],
  deps: CompareChartRenderDeps,
): HTMLCanvasElement {
  const { assets, getBackground, versionLabel = 'v0.46', filterMode = 'all' } = deps;
  const stats = buildHistoryComparisonStats(history);
  const filterName = filterMode !== 'all' ? HISTORY_FILTER_LABELS[filterMode] : '';
  const latestTheme: ArenaThemeId =
    history.length > 0 && ARENA_THEMES[history[0].arenaTheme] ? history[0].arenaTheme : 'living';

  const canvas = document.createElement('canvas');
  canvas.width = SHARE_CARD_WIDTH;
  canvas.height = SHARE_CARD_HEIGHT;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  // 1. 背景层：复用最新局所属场景像素底图 + 暗角遮罩提升图表可读性
  const bg = getBackground(latestTheme);
  ctx.drawImage(bg, 0, 0, SHARE_CARD_WIDTH, SHARE_CARD_HEIGHT);
  const shade = ctx.createLinearGradient(0, 0, 0, SHARE_CARD_HEIGHT);
  shade.addColorStop(0, 'rgba(15, 11, 18, 0.80)');
  shade.addColorStop(0.55, 'rgba(14, 11, 18, 0.86)');
  shade.addColorStop(1, 'rgba(11, 8, 14, 0.94)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, SHARE_CARD_WIDTH, SHARE_CARD_HEIGHT);

  drawPanel(ctx, 18, 18, SHARE_CARD_WIDTH - 36, SHARE_CARD_HEIGHT - 36, 'rgba(24, 18, 22, 0.62)', '#FFE066');
  ctx.strokeStyle = 'rgba(255, 240, 200, 0.22)';
  ctx.lineWidth = 2;
  ctx.strokeRect(26, 26, SHARE_CARD_WIDTH - 52, SHARE_CARD_HEIGHT - 52);

  // 2. 顶部标题横幅与进度徽章
  ctx.fillStyle = '#FFE066';
  ctx.fillRect(42, 38, 242, 22);
  drawText(ctx, `MEOW ARENA · ${versionLabel}`, 163, 42, '#1A120E', 12, 'center', 'bold', 0);
  if (filterName) {
    ctx.fillStyle = filterMode === 'micro' ? '#7CEEFF' : '#F2A265';
    ctx.fillRect(294, 38, 126, 22);
    drawText(ctx, `筛选：${filterName}`, 357, 42, '#1A120E', 12, 'center', 'bold', 0);
  }
  drawText(
    ctx,
    filterName
      ? stats.runCount <= 1
        ? `「${filterName}」战绩对比（基线记录）`
        : `「${filterName}」${stats.runCount} 局战绩对比曲线图`
      : stats.runCount <= 1
        ? '战绩对比曲线图（基线记录）'
        : `最近 ${stats.runCount} 局战绩对比曲线图`,
    42,
    66,
    '#FFF6E3',
    26,
    'left',
    'bold',
    4,
  );
  drawText(
    ctx,
    stats.runCount <= 1
      ? filterName
        ? `当前仅筛选到 1 局「${filterName}」· 再完成 1 局同模式即可形成成长折线`
        : '按时间正序展示 · 再完成 1 局即可生成完整成长折线'
      : filterName
        ? `已按模式「${filterName}」筛选 · 得分走势 / 双猫输出 / 完美闪避率 / 词缀标记`
        : '按时间正序（旧 → 新）· 得分走势 / 双猫输出 / 完美闪避率 / 词缀标记',
    42,
    98,
    '#D9C7AC',
    12,
    'left',
    'normal',
    1,
  );

  // 右上进步趋势印章
  const deltaText =
    stats.scoreDeltaPct === null
      ? stats.runCount === 1
        ? '基线'
        : '--'
      : `${stats.scoreDeltaPct >= 0 ? '+' : ''}${stats.scoreDeltaPct}%`;
  const deltaColor =
    stats.scoreDeltaPct === null
      ? '#C8D4E3'
      : stats.scoreDeltaPct >= 0
        ? '#82F09A'
        : '#FF8D7A';
  drawPanel(ctx, 782, 38, 136, 72, 'rgba(18, 13, 20, 0.94)', deltaColor);
  drawText(ctx, '得分走势', 850, 46, '#CBBAA4', 11, 'center', 'bold', 1);
  drawText(ctx, deltaText, 850, 66, deltaColor, 28, 'center', 'bold', 3);

  // 3. 左主图：综合得分折线对比图
  const leftCard = { x: 42, y: 126, w: 428, h: 288 };
  drawPanel(ctx, leftCard.x, leftCard.y, leftCard.w, leftCard.h, 'rgba(18, 14, 22, 0.90)', '#7A6146');
  drawText(ctx, '综合得分走势', leftCard.x + 16, leftCard.y + 12, '#FFE59B', 15, 'left', 'bold', 2);
  drawText(ctx, `均分 ${stats.avgScore} · 峰值 ${stats.bestScore}`, leftCard.x + leftCard.w - 16, leftCard.y + 15, '#D2C0A4', 11, 'right', 'normal', 1);

  const lPlot = { x: leftCard.x + 56, y: leftCard.y + 48, w: leftCard.w - 82, h: 174 };
  const maxScore = computeNiceMax(stats.bestScore, 500);
  drawHorizontalGrid(ctx, lPlot.x, lPlot.y, lPlot.w, lPlot.h, maxScore);

  if (stats.points.length > 0) {
    // 均分参考虚线
    const avgY = getPointY(stats.avgScore, maxScore, lPlot.y, lPlot.h);
    ctx.save();
    ctx.setLineDash([5, 5]);
    ctx.strokeStyle = 'rgba(255, 224, 102, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(lPlot.x, avgY);
    ctx.lineTo(lPlot.x + lPlot.w, avgY);
    ctx.stroke();
    ctx.restore();

    const scorePts = stats.points.map((pt, i) => ({
      x: getPointX(i, stats.points.length, lPlot.x, lPlot.w),
      y: getPointY(pt.score, maxScore, lPlot.y, lPlot.h),
    }));

    // 渐变面积填充
    if (scorePts.length >= 2) {
      const grad = ctx.createLinearGradient(0, lPlot.y, 0, lPlot.y + lPlot.h);
      grad.addColorStop(0, 'rgba(255, 224, 102, 0.28)');
      grad.addColorStop(1, 'rgba(255, 224, 102, 0.02)');
      ctx.beginPath();
      ctx.moveTo(scorePts[0].x, lPlot.y + lPlot.h);
      for (const sp of scorePts) ctx.lineTo(sp.x, sp.y);
      ctx.lineTo(scorePts[scorePts.length - 1].x, lPlot.y + lPlot.h);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();
    } else {
      // 单局基线以立体金柱呈现
      const sp = scorePts[0];
      ctx.fillStyle = 'rgba(255, 224, 102, 0.28)';
      ctx.fillRect(sp.x - 22, sp.y, 44, lPlot.y + lPlot.h - sp.y);
      ctx.strokeStyle = '#FFE066';
      ctx.lineWidth = 2;
      ctx.strokeRect(sp.x - 22, sp.y, 44, lPlot.y + lPlot.h - sp.y);
    }

    drawLineSeries(ctx, scorePts, '#FFE066', 3, 9);
    // 每个节点上方标注精确分数与胜利星标（首尾节点贴内侧对齐，杜绝碰擦纵轴刻度）
    for (let i = 0; i < stats.points.length; i++) {
      const pt = stats.points[i];
      const sp = scorePts[i];
      const labelAlign: CanvasTextAlign =
        stats.points.length >= 2 && i === 0
          ? 'left'
          : stats.points.length >= 2 && i === stats.points.length - 1
            ? 'right'
            : 'center';
      const lx =
        labelAlign === 'left' ? sp.x + 2 : labelAlign === 'right' ? sp.x - 2 : sp.x;
      drawText(
        ctx,
        `${pt.victory ? '★' : ''}${pt.score}`,
        lx,
        Math.max(lPlot.y - 12, sp.y - 20),
        pt.victory ? '#FFF3A1' : '#FFE8C2',
        11,
        labelAlign,
        'bold',
        2,
      );
    }

    drawXAxisLabels(ctx, stats.points, lPlot.x, lPlot.w, lPlot.y + lPlot.h + 10, assets, true);
  }

  // 4. 右副图：双猫总输出折线（Haru vs Chuyi）+ 完美闪避率底柱
  const rightCard = { x: 490, y: 126, w: 428, h: 288 };
  drawPanel(ctx, rightCard.x, rightCard.y, rightCard.w, rightCard.h, 'rgba(18, 14, 22, 0.90)', '#5B7088');
  drawText(ctx, '双猫输出 & 完美闪避率', rightCard.x + 16, rightCard.y + 12, '#A6DAFF', 15, 'left', 'bold', 2);
  // 紧凑图例
  ctx.fillStyle = '#6FA7DC';
  ctx.fillRect(rightCard.x + 250, rightCard.y + 16, 10, 8);
  drawText(ctx, 'Haru', rightCard.x + 264, rightCard.y + 14, '#CBE4FF', 10, 'left', 'bold', 1);
  ctx.fillStyle = '#E09745';
  ctx.fillRect(rightCard.x + 302, rightCard.y + 16, 10, 8);
  drawText(ctx, 'Chuyi', rightCard.x + 316, rightCard.y + 14, '#FFE3A8', 10, 'left', 'bold', 1);
  ctx.fillStyle = 'rgba(124, 238, 255, 0.48)';
  ctx.fillRect(rightCard.x + 362, rightCard.y + 16, 10, 8);
  drawText(ctx, '闪避%', rightCard.x + 376, rightCard.y + 14, '#9CEBFF', 10, 'left', 'bold', 1);

  const rPlot = { x: rightCard.x + 56, y: rightCard.y + 48, w: rightCard.w - 82, h: 174 };
  const peakCatDmg = stats.points.reduce(
    (mx, p) => Math.max(mx, p.haruDamage, p.chuyiDamage),
    0,
  );
  const maxDmg = computeNiceMax(peakCatDmg, 200);
  drawHorizontalGrid(ctx, rPlot.x, rPlot.y, rPlot.w, rPlot.h, maxDmg);

  if (stats.points.length > 0) {
    // 完美闪避率透明青绿副柱（映射到 0..55% 高度防止喧宾夺主）
    const colW = stats.points.length <= 1 ? 36 : 26;
    for (let i = 0; i < stats.points.length; i++) {
      const pt = stats.points[i];
      const cx = getPointX(i, stats.points.length, rPlot.x, rPlot.w);
      const barH = Math.round(((pt.dodgeRatePct / 100) * rPlot.h) * 0.65);
      if (barH > 0) {
        ctx.fillStyle = 'rgba(124, 238, 255, 0.22)';
        ctx.fillRect(Math.round(cx - colW / 2), rPlot.y + rPlot.h - barH, colW, barH);
        ctx.fillStyle = '#7CEEFF';
        ctx.fillRect(Math.round(cx - colW / 2), rPlot.y + rPlot.h - barH, colW, 2);
      }
      drawText(ctx, `${pt.dodgeRatePct}%`, cx, rPlot.y + rPlot.h - Math.max(14, barH + 13), '#9CEBFF', 9, 'center', 'bold', 1);
    }

    const haruPts = stats.points.map((pt, i) => ({
      x: getPointX(i, stats.points.length, rPlot.x, rPlot.w),
      y: getPointY(pt.haruDamage, maxDmg, rPlot.y, rPlot.h),
    }));
    const chuyiPts = stats.points.map((pt, i) => ({
      x: getPointX(i, stats.points.length, rPlot.x, rPlot.w),
      y: getPointY(pt.chuyiDamage, maxDmg, rPlot.y, rPlot.h),
    }));

    drawLineSeries(ctx, haruPts, '#6FA7DC', 3, 7);
    drawLineSeries(ctx, chuyiPts, '#E09745', 3, 7);
    drawXAxisLabels(ctx, stats.points, rPlot.x, rPlot.w, rPlot.y + rPlot.h + 10, assets, false);
    drawText(
      ctx,
      `累计输出占比：Haru ${stats.overallHaruPct}% vs Chuyi ${stats.overallChuyiPct}%`,
      rightCard.x + rightCard.w / 2,
      rPlot.y + rPlot.h + 41,
      '#DECBAE',
      10,
      'center',
      'normal',
      1,
    );
  }

  // 5. 底部汇总指标 5 格条
  const summaryItems = [
    { label: '统计局数', value: `${stats.runCount} 局`, color: '#FFE59B' },
    { label: '挑战胜率', value: `${stats.winCount}/${stats.runCount}`, color: '#82F09A' },
    { label: '最高总输出', value: `${stats.peakDamage}`, color: '#9FD4FF' },
    { label: '平均闪避率', value: `${stats.avgDodgeRatePct}%`, color: '#7CEEFF' },
    { label: '词缀挑战局', value: `${stats.affixRunCount} 局`, color: '#FF9A76' },
  ];
  const cardW = 166;
  const gap = 11;
  summaryItems.forEach((item, i) => {
    const x = 42 + i * (cardW + gap);
    drawPanel(ctx, x, 430, cardW, 56, 'rgba(22, 17, 24, 0.90)', '#6B5240');
    drawText(ctx, item.label, x + cardW / 2, 438, '#C8B8A4', 11, 'center', 'normal', 1);
    drawText(ctx, item.value, x + cardW / 2, 456, item.color, 21, 'center', 'bold', 2);
  });

  // 6. 底部水印
  drawText(
    ctx,
    '在线试玩：https://ocgn.github.io/meow-arena/   ·   Haru & Chuyi 像素战绩对比',
    42,
    498,
    '#A89B8B',
    11,
    'left',
    'normal',
    1,
  );
  drawText(
    ctx,
    `Fine Pixel Art Chart  ·  ${SHARE_CARD_WIDTH}×${SHARE_CARD_HEIGHT}`,
    918,
    498,
    '#C9B596',
    11,
    'right',
    'normal',
    1,
  );

  return canvas;
}

/** 触发浏览器下载战绩对比曲线图 PNG */
export function downloadComparisonChartPng(
  canvas: HTMLCanvasElement,
  runCount: number,
  dateTag?: string,
  filterMode?: HistoryFilterMode,
): Promise<{ ok: boolean; filename: string }> {
  const filename = formatComparisonChartFilename(runCount, dateTag, filterMode);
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

/**
 * 《喵星竞技场（Meow Arena）》离线静态资源预加载进度纯逻辑模块
 *
 * 职责：
 * - 以数量与估算字节双权重计算单调平滑的加载进度（0..1）
 * - 生成可爱幽默的像素双猫加载阶段提示文案
 * - 提供可读字节格式化与完成/错误摘要文案
 *
 * 注意：严禁依赖 DOM / Canvas / window，保持完全可测。
 */

/** 单个预加载资产的描述元数据 */
export interface SpriteAssetManifestEntry<K extends string = string> {
  readonly key: K;
  readonly file: string;
  readonly label: string;
  /** 离线打包静态资源体积估算值（字节），用于让大精灵表权重更真实 */
  readonly estimatedBytes: number;
}

/** 预加载进度快照 */
export interface SpriteLoadProgress {
  loadedCount: number;
  totalCount: number;
  loadedBytes: number;
  totalBytes: number;
  /** 归一化总进度（0..1），严格单调不倒退 */
  ratio: number;
  /** 取整百分比（0..100） */
  percent: number;
  /** 最近一次完成或正在收尾的资产中文标签 */
  currentAssetLabel: string;
  /** 阶段状态中文文案 */
  stageText: string;
  /** 加载失败的资源文件名列表 */
  failedFiles: string[];
  /** 已耗时（毫秒） */
  elapsedMs: number;
  /** 是否全部就绪 */
  complete: boolean;
}

/** 计算进度输入参数 */
export interface ComputePreloadInput {
  loadedCount: number;
  totalCount: number;
  loadedBytes: number;
  totalBytes: number;
  previousRatio?: number;
  currentAssetLabel?: string;
  failedFiles?: readonly string[];
  elapsedMs?: number;
}

/** 根据进度比例返回双猫像素风格加载阶段文案 */
export function getPreloadStageText(ratio: number, hasFailure = false): string {
  if (hasFailure) return '部分像素素材暂未抵达，请检查网络或点击重试';
  if (ratio >= 1) return '双猫就绪！欢迎踏入喵星竞技场';
  if (ratio >= 0.85) return '正在校准芯片音轨与街机 HUD…';
  if (ratio >= 0.6) return '正在摆放纸箱、小鱼干与猫窝…';
  if (ratio >= 0.35) return 'Chuyi 正在蓬松奶油狮鬃围脖…';
  if (ratio >= 0.12) return 'Haru 正在认真磨亮黑爪垫…';
  return '正在唤醒午后阳光竞技场…';
}

/** 字节数格式化为简洁可读的 KB 文案 */
export function formatPreloadBytes(bytes: number): string {
  const safe = Math.max(0, Number.isFinite(bytes) ? bytes : 0);
  if (safe < 1024) return `${Math.round(safe)} B`;
  return `${Math.round(safe / 1024)} KB`;
}

/**
 * 综合「完成个数（35%）」与「估算字节（65%）」计算平滑预加载进度，
 * 并与 previousRatio 取最大值保证进度条严格单调不回退。
 */
export function computePreloadProgress(input: ComputePreloadInput): SpriteLoadProgress {
  const totalCount = Math.max(1, Math.floor(input.totalCount));
  const loadedCount = Math.max(0, Math.min(totalCount, Math.floor(input.loadedCount)));
  const totalBytes = Math.max(1, Math.floor(input.totalBytes));
  const loadedBytes = Math.max(0, Math.min(totalBytes, Math.floor(input.loadedBytes)));
  const failedFiles = input.failedFiles ? [...input.failedFiles] : [];
  const hasFailure = failedFiles.length > 0;
  const countRatio = loadedCount / totalCount;
  const byteRatio = loadedBytes / totalBytes;
  const blended = countRatio * 0.35 + byteRatio * 0.65;
  const isComplete = !hasFailure && loadedCount >= totalCount;
  const rawRatio = isComplete ? 1 : Math.min(0.99, Math.max(0, blended));
  const prev = Math.max(0, Math.min(1, input.previousRatio ?? 0));
  const ratio = isComplete ? 1 : Math.max(prev, rawRatio);
  const percent = isComplete ? 100 : Math.min(99, Math.floor(ratio * 100));

  return {
    loadedCount,
    totalCount,
    loadedBytes,
    totalBytes,
    ratio,
    percent,
    currentAssetLabel: input.currentAssetLabel ?? (isComplete ? '全部像素素材' : '初始化清单'),
    stageText: getPreloadStageText(ratio, hasFailure),
    failedFiles,
    elapsedMs: Math.max(0, Math.round(input.elapsedMs ?? 0)),
    complete: isComplete,
  };
}

/** 生成加载完成时的精炼统计文案（例如 "38/38 素材 · 114 KB · 0.2s"） */
export function buildPreloadSummary(progress: SpriteLoadProgress): string {
  const sec = (Math.max(0, progress.elapsedMs) / 1000).toFixed(1);
  return `${progress.loadedCount}/${progress.totalCount} 项像素资源 · ${formatPreloadBytes(progress.totalBytes)} · ${sec}s`;
}

/** 生成加载完成后的淡出延迟（本地秒开时保留短暂满格确认感，避免闪屏） */
export function computeBootFadeDelayMs(elapsedMs: number): number {
  if (!Number.isFinite(elapsedMs) || elapsedMs < 0) return 220;
  if (elapsedMs < 140) return 240;
  if (elapsedMs < 400) return 180;
  return 140;
}

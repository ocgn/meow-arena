/**
 * 《喵星竞技场（Meow Arena）》PWA 离线缓存与安装提示纯逻辑模块
 *
 * 职责：
 * - 统一管理 Service Worker 缓存键命名与旧缓存清理筛选
 * - 判定请求路径的缓存策略（network-first / cache-first / bypass）
 * - 生成面向玩家的离线就绪/更新/安装状态徽章与提示文案
 *
 * 注意：严禁依赖 DOM / window / navigator，保证 100% 单元测试可测。
 */

export const PWA_CACHE_PREFIX = 'meow-arena-precache-';

/** PWA 运行时状态枚举 */
export type PwaStatusKind =
  | 'unsupported'
  | 'checking'
  | 'offline-ready'
  | 'update-available'
  | 'installed'
  | 'error';

/** PWA 界面展示状态快照 */
export interface PwaStatusSnapshot {
  kind: PwaStatusKind;
  /** 是否存在待用户确认刷新的新版本 Service Worker */
  updateAvailable: boolean;
  /** 是否捕获到浏览器原生安装提示（beforeinstallprompt） */
  canInstall: boolean;
  /** 当前是否以独立桌面/主屏窗口运行 */
  isStandalone: boolean;
  /** 当前浏览器是否在线 */
  isOnline: boolean;
  /** 已缓存的静态资源数量（未知时为 0） */
  cachedAssetCount: number;
  /** 当前激活缓存的版本号文本（例如 "0.45.0"） */
  cacheVersion: string;
}

/** 构造默认未初始化 PWA 状态 */
export function createInitialPwaStatus(isOnline = true, isStandalone = false): PwaStatusSnapshot {
  return {
    kind: isStandalone ? 'installed' : 'checking',
    updateAvailable: false,
    canInstall: false,
    isStandalone,
    isOnline,
    cachedAssetCount: 0,
    cacheVersion: '',
  };
}

/** 生成规范化版本缓存键（过滤特殊字符） */
export function computeCacheVersionName(
  version: string,
  buildHash: string,
  prefix = PWA_CACHE_PREFIX,
): string {
  const safeVer = String(version || '0.0.0').replace(/[^a-zA-Z0-9._-]/g, '-');
  const safeHash = String(buildHash || 'dev').replace(/[^a-zA-Z0-9]/g, '').slice(0, 12) || 'dev';
  return `${prefix}v${safeVer}-${safeHash}`;
}

/** 筛出需要清理的过期预缓存键（保留当前激活键与其他前缀的无关缓存） */
export function selectStaleCacheKeys(
  cacheKeys: readonly string[],
  activeCacheName: string,
  prefix = PWA_CACHE_PREFIX,
): string[] {
  return cacheKeys.filter((key) => key.startsWith(prefix) && key !== activeCacheName);
}

/** 规整作用域基准路径（始终以 / 开头并结尾） */
export function normalizeBasePath(baseUrl: string): string {
  const trimmed = (baseUrl || '/').trim();
  if (!trimmed || trimmed === './') return '/';
  const withLead = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return withLead.endsWith('/') ? withLead : `${withLead}/`;
}

/** 生成 Service Worker 脚本地址与注册作用域 */
export function resolveServiceWorkerUrl(baseUrl: string): { scriptUrl: string; scope: string } {
  const scope = normalizeBasePath(baseUrl);
  return {
    scriptUrl: `${scope}sw.js`,
    scope,
  };
}

/** 判断当前环境是否允许注册 Service Worker（仅生产 + 安全上下文 + 浏览器支持） */
export function canRegisterServiceWorker(env: {
  hasServiceWorker: boolean;
  isSecureContext: boolean;
  isProd: boolean;
}): boolean {
  return env.hasServiceWorker && env.isSecureContext && env.isProd;
}

/** 规整预缓存路径并过滤非法/外域 URL */
export function normalizePrecachePath(rawPath: string, baseUrl: string): string | null {
  const trimmed = (rawPath || '').trim();
  if (!trimmed) return null;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed) || trimmed.startsWith('//')) {
    return null;
  }
  const clean = trimmed.split('#')[0].split('?')[0];
  if (!clean) return null;
  const base = normalizeBasePath(baseUrl);
  if (clean.startsWith('/')) {
    return clean.startsWith(base) ? clean : null;
  }
  const stripped = clean.replace(/^\.\//, '');
  return `${base}${stripped}`;
}

/** 判定单个请求应采用哪类离线缓存策略 */
export function resolveFetchStrategy(
  pathname: string,
  mode: string,
  baseUrl: string,
): 'network-first' | 'cache-first' | 'bypass' {
  const base = normalizeBasePath(baseUrl);
  if (!pathname.startsWith(base)) return 'bypass';
  if (pathname === `${base}sw.js`) return 'bypass';
  if (mode === 'navigate' || pathname === `${base}index.html`) {
    return 'network-first';
  }
  if (pathname.startsWith(`${base}assets/`) || pathname === `${base}manifest.webmanifest`) {
    return 'cache-first';
  }
  return 'bypass';
}

/** 判断是否应显示「安装到桌面」快捷按钮 */
export function shouldShowInstallButton(state: {
  hasDeferredPrompt: boolean;
  isStandalone: boolean;
}): boolean {
  return state.hasDeferredPrompt && !state.isStandalone;
}

/** 生成设置面板里的简洁中文状态徽章 */
export function formatPwaStatusBadge(status: PwaStatusSnapshot): {
  label: string;
  tone: 'ok' | 'warn' | 'info' | 'muted';
} {
  if (status.updateAvailable || status.kind === 'update-available') {
    return { label: '有新版本', tone: 'warn' };
  }
  if (!status.isOnline && (status.kind === 'offline-ready' || status.kind === 'installed')) {
    return { label: '离线直玩中', tone: 'ok' };
  }
  switch (status.kind) {
    case 'installed':
      return { label: '桌面已安装', tone: 'ok' };
    case 'offline-ready':
      return { label: '离线已就绪', tone: 'ok' };
    case 'checking':
      return { label: '检测缓存中', tone: 'info' };
    case 'error':
      return { label: '缓存异常', tone: 'warn' };
    case 'unsupported':
    default:
      return { label: '开发/非缓存态', tone: 'muted' };
  }
}

/** 生成设置面板里关于离线与安装的中文说明文案 */
export function getPwaStatusHint(status: PwaStatusSnapshot): string {
  if (status.updateAvailable || status.kind === 'update-available') {
    return '已后台下载新版静态资源，点击「立即更新」即可刷新切换最新版本。';
  }
  if (!status.isOnline && (status.kind === 'offline-ready' || status.kind === 'installed')) {
    return '当前处于断网状态，已从本地离线缓存加载全部像素素材，可照常畅玩！';
  }
  switch (status.kind) {
    case 'installed':
      return status.cachedAssetCount > 0
        ? `已作为独立应用运行，已缓存 ${status.cachedAssetCount} 项像素与脚本资源。`
        : '已作为独立桌面/主屏应用运行，支持断网秒开直玩。';
    case 'offline-ready':
      return status.cachedAssetCount > 0
        ? `已离线缓存 ${status.cachedAssetCount} 项资源（含全部 38 张精灵图与图标），断网也可随时开战。`
        : 'Service Worker 已接管静态资源缓存，断网也可随时开战。';
    case 'checking':
      return '正在检查 Service Worker 与本地离线资源缓存状态…';
    case 'error':
      return '离线缓存注册或检查失败，在线游玩不受影响；可尝试点击「检查更新」。';
    case 'unsupported':
    default:
      return '当前环境未启用 Service Worker（如本地 dev 模式或非 HTTPS），线上 HTTPS 部署后自动开启离线缓存与桌面安装。';
  }
}

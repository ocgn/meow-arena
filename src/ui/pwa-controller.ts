/**
 * 浏览器端 PWA（Service Worker 离线缓存与桌面安装）生命周期控制器
 *
 * 职责：
 * - 仅在生产构建且安全上下文中注册 `sw.js`
 * - 捕获 `beforeinstallprompt` / `appinstalled` / `online` / `offline`
 * - 发现新版 Service Worker 时不强行中断当前对局，而是通知 UI 展示更新提示条
 * - 通过 MessageChannel 向激活中的 SW 读取缓存版本与资源数元数据
 */

import {
  canRegisterServiceWorker,
  createInitialPwaStatus,
  type PwaStatusSnapshot,
  resolveServiceWorkerUrl,
  shouldShowInstallButton,
} from '../game/pwa';

/** 浏览器实验性安装事件接口 */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export class PwaController {
  private status: PwaStatusSnapshot;
  private registration: ServiceWorkerRegistration | null = null;
  private waitingWorker: ServiceWorker | null = null;
  private deferredPrompt: BeforeInstallPromptEvent | null = null;
  private reloadingOnControllerChange = false;
  private readonly onChange: (snapshot: PwaStatusSnapshot) => void;

  constructor(onChange: (snapshot: PwaStatusSnapshot) => void) {
    this.onChange = onChange;
    const isOnline = typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
    const isStandalone = PwaController.detectStandalone();
    this.status = createInitialPwaStatus(isOnline, isStandalone);
  }

  /** 检测是否正在以独立 PWA 窗口运行 */
  private static detectStandalone(): boolean {
    if (typeof window === 'undefined') return false;
    const mediaStandalone =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(display-mode: standalone)').matches;
    const iosStandalone = Boolean(
      (window.navigator as Navigator & { standalone?: boolean }).standalone,
    );
    return mediaStandalone || iosStandalone;
  }

  /** 获取当前 PWA 状态快照 */
  public getStatus(): PwaStatusSnapshot {
    return { ...this.status };
  }

  /** 触发状态更新通知 */
  private emit(patch: Partial<PwaStatusSnapshot>): void {
    this.status = { ...this.status, ...patch };
    this.onChange(this.getStatus());
  }

  /** 启动监听并按环境条件注册 Service Worker */
  public init(): void {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') {
      this.emit({ kind: 'unsupported' });
      return;
    }

    window.addEventListener('online', () => {
      this.emit({ isOnline: true });
    });
    window.addEventListener('offline', () => {
      this.emit({ isOnline: false });
    });
    window.addEventListener('beforeinstallprompt', (ev) => {
      ev.preventDefault();
      this.deferredPrompt = ev as BeforeInstallPromptEvent;
      this.emit({
        canInstall: shouldShowInstallButton({
          hasDeferredPrompt: true,
          isStandalone: this.status.isStandalone,
        }),
      });
    });
    window.addEventListener('appinstalled', () => {
      this.deferredPrompt = null;
      this.emit({
        isStandalone: true,
        canInstall: false,
        kind: this.status.updateAvailable ? 'update-available' : 'installed',
      });
    });

    const allowed = canRegisterServiceWorker({
      hasServiceWorker: 'serviceWorker' in navigator,
      isSecureContext: window.isSecureContext !== false,
      isProd: import.meta.env.PROD,
    });
    if (!allowed) {
      this.emit({ kind: 'unsupported' });
      return;
    }

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (this.reloadingOnControllerChange) {
        window.location.reload();
      }
    });

    void this.register();
  }

  /** 注册 Service Worker 并监听更新安装进度 */
  private async register(): Promise<void> {
    const { scriptUrl, scope } = resolveServiceWorkerUrl(import.meta.env.BASE_URL);
    try {
      const reg = await navigator.serviceWorker.register(scriptUrl, { scope });
      this.registration = reg;

      if (reg.waiting && navigator.serviceWorker.controller) {
        this.markUpdateReady(reg.waiting);
      } else if (reg.active) {
        this.emit({ kind: this.status.isStandalone ? 'installed' : 'offline-ready' });
        this.queryWorkerMeta(reg.active);
      }

      reg.addEventListener('updatefound', () => {
        const next = reg.installing;
        if (!next) return;
        next.addEventListener('statechange', () => {
          if (next.state !== 'installed') return;
          if (navigator.serviceWorker.controller) {
            this.markUpdateReady(next);
          } else {
            this.emit({ kind: this.status.isStandalone ? 'installed' : 'offline-ready' });
            this.queryWorkerMeta(next);
          }
        });
      });

      // 确保控制器就绪后同步一次缓存统计
      void navigator.serviceWorker.ready.then((readyReg) => {
        if (readyReg.active) {
          this.queryWorkerMeta(readyReg.active);
        }
      });
    } catch {
      this.emit({ kind: 'error' });
    }
  }

  /** 标记已有新版 SW 预缓存完毕，等待用户点击刷新切换 */
  private markUpdateReady(worker: ServiceWorker): void {
    this.waitingWorker = worker;
    this.emit({
      kind: 'update-available',
      updateAvailable: true,
    });
    this.queryWorkerMeta(worker);
  }

  /** 通过 MessageChannel 查询 SW 当前缓存名称、版本与资源总数 */
  private queryWorkerMeta(worker: ServiceWorker): void {
    if (typeof MessageChannel === 'undefined') return;
    try {
      const ch = new MessageChannel();
      ch.port1.onmessage = (ev: MessageEvent) => {
        const data = ev.data as { assetCount?: number; version?: string } | null;
        if (!data || typeof data !== 'object') return;
        this.emit({
          cachedAssetCount:
            typeof data.assetCount === 'number' && data.assetCount > 0
              ? data.assetCount
              : this.status.cachedAssetCount,
          cacheVersion: typeof data.version === 'string' ? data.version : this.status.cacheVersion,
        });
      };
      worker.postMessage({ type: 'GET_META' }, [ch.port2]);
    } catch {
      // 忽略旧浏览器消息通道异常
    }
  }

  /** 主动检查远端是否存在新版 Service Worker */
  public async checkForUpdate(): Promise<'updated' | 'latest' | 'unsupported'> {
    if (!this.registration) return 'unsupported';
    try {
      await this.registration.update();
      if (this.registration.waiting && navigator.serviceWorker.controller) {
        this.markUpdateReady(this.registration.waiting);
        return 'updated';
      }
      return 'latest';
    } catch {
      this.emit({ kind: 'error' });
      return 'unsupported';
    }
  }

  /** 应用待激活的新版 Service Worker 并刷新页面 */
  public applyUpdate(): void {
    const worker = this.waitingWorker ?? this.registration?.waiting ?? null;
    if (!worker) {
      window.location.reload();
      return;
    }
    this.reloadingOnControllerChange = true;
    worker.postMessage({ type: 'SKIP_WAITING' });
  }

  /** 调起浏览器原生「安装到桌面 / 添加到主屏幕」弹窗 */
  public async promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
    if (!this.deferredPrompt) return 'unavailable';
    const promptEv = this.deferredPrompt;
    this.deferredPrompt = null;
    this.emit({ canInstall: false });
    try {
      await promptEv.prompt();
      const choice = await promptEv.userChoice;
      return choice.outcome;
    } catch {
      return 'dismissed';
    }
  }
}

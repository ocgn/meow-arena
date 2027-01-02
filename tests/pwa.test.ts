import { describe, expect, it } from 'vitest';
import {
  canRegisterServiceWorker,
  computeCacheVersionName,
  createInitialPwaStatus,
  formatPwaStatusBadge,
  getPwaStatusHint,
  normalizeBasePath,
  normalizePrecachePath,
  PWA_CACHE_PREFIX,
  resolveFetchStrategy,
  resolveServiceWorkerUrl,
  selectStaleCacheKeys,
  shouldShowInstallButton,
} from '../src/game/pwa';

describe('PWA 离线缓存与安装纯逻辑', () => {
  it('缓存键命名规范且仅清理同前缀旧缓存', () => {
    const active = computeCacheVersionName('0.45.0', 'abc123def456789');
    expect(active).toBe(`${PWA_CACHE_PREFIX}v0.45.0-abc123def456`);
    expect(computeCacheVersionName('v0.45 rc/1', '!!!')).toBe(
      `${PWA_CACHE_PREFIX}vv0.45-rc-1-dev`,
    );

    const stale = selectStaleCacheKeys(
      [
        active,
        `${PWA_CACHE_PREFIX}v0.44.0-1111111111`,
        `${PWA_CACHE_PREFIX}v0.43.0-2222222222`,
        'other-app-cache-v1',
      ],
      active,
    );
    expect(stale).toEqual([
      `${PWA_CACHE_PREFIX}v0.44.0-1111111111`,
      `${PWA_CACHE_PREFIX}v0.43.0-2222222222`,
    ]);
  });

  it('基准路径规整、SW 地址解析与注册环境守卫', () => {
    expect(normalizeBasePath('')).toBe('/');
    expect(normalizeBasePath('./')).toBe('/');
    expect(normalizeBasePath('meow-arena')).toBe('/meow-arena/');
    expect(normalizeBasePath('/meow-arena/')).toBe('/meow-arena/');

    expect(resolveServiceWorkerUrl('/meow-arena/')).toEqual({
      scriptUrl: '/meow-arena/sw.js',
      scope: '/meow-arena/',
    });
    expect(resolveServiceWorkerUrl('/')).toEqual({
      scriptUrl: '/sw.js',
      scope: '/',
    });

    expect(
      canRegisterServiceWorker({ hasServiceWorker: true, isSecureContext: true, isProd: true }),
    ).toBe(true);
    expect(
      canRegisterServiceWorker({ hasServiceWorker: true, isSecureContext: true, isProd: false }),
    ).toBe(false);
    expect(
      canRegisterServiceWorker({ hasServiceWorker: true, isSecureContext: false, isProd: true }),
    ).toBe(false);
    expect(
      canRegisterServiceWorker({ hasServiceWorker: false, isSecureContext: true, isProd: true }),
    ).toBe(false);
  });

  it('预缓存路径规整过滤外域并正确路由缓存策略', () => {
    expect(normalizePrecachePath('assets/sprites/haru_portrait.png?v=1#x', '/meow-arena/')).toBe(
      '/meow-arena/assets/sprites/haru_portrait.png',
    );
    expect(normalizePrecachePath('./manifest.webmanifest', '/meow-arena/')).toBe(
      '/meow-arena/manifest.webmanifest',
    );
    expect(normalizePrecachePath('/meow-arena/index.html', '/meow-arena/')).toBe(
      '/meow-arena/index.html',
    );
    expect(normalizePrecachePath('/other-site/a.js', '/meow-arena/')).toBeNull();
    expect(normalizePrecachePath('https://cdn.example.com/a.js', '/meow-arena/')).toBeNull();
    expect(normalizePrecachePath('//cdn.example.com/a.js', '/meow-arena/')).toBeNull();

    // sw.js 本身严禁走缓存；页面导航走 network-first；静态资产走 cache-first
    expect(resolveFetchStrategy('/meow-arena/sw.js', 'cors', '/meow-arena/')).toBe('bypass');
    expect(resolveFetchStrategy('/other/index.html', 'navigate', '/meow-arena/')).toBe('bypass');
    expect(resolveFetchStrategy('/meow-arena/', 'navigate', '/meow-arena/')).toBe('network-first');
    expect(resolveFetchStrategy('/meow-arena/index.html', 'same-origin', '/meow-arena/')).toBe(
      'network-first',
    );
    expect(
      resolveFetchStrategy('/meow-arena/assets/sprites/haru_sheet.png', 'no-cors', '/meow-arena/'),
    ).toBe('cache-first');
    expect(
      resolveFetchStrategy('/meow-arena/assets/icons/icon-512.png', 'no-cors', '/meow-arena/'),
    ).toBe('cache-first');
    expect(resolveFetchStrategy('/meow-arena/manifest.webmanifest', 'cors', '/meow-arena/')).toBe(
      'cache-first',
    );
  });

  it('状态徽章、说明文案与安装按钮可见性覆盖全部状态', () => {
    expect(shouldShowInstallButton({ hasDeferredPrompt: true, isStandalone: false })).toBe(true);
    expect(shouldShowInstallButton({ hasDeferredPrompt: true, isStandalone: true })).toBe(false);
    expect(shouldShowInstallButton({ hasDeferredPrompt: false, isStandalone: false })).toBe(false);

    const ready = {
      ...createInitialPwaStatus(true, false),
      kind: 'offline-ready' as const,
      cachedAssetCount: 47,
      cacheVersion: '0.45.0',
    };
    expect(formatPwaStatusBadge(ready)).toEqual({ label: '离线已就绪', tone: 'ok' });
    expect(getPwaStatusHint(ready)).toContain('47');

    const offline = { ...ready, isOnline: false };
    expect(formatPwaStatusBadge(offline)).toEqual({ label: '离线直玩中', tone: 'ok' });
    expect(getPwaStatusHint(offline)).toContain('断网');

    const update = { ...ready, kind: 'update-available' as const, updateAvailable: true };
    expect(formatPwaStatusBadge(update)).toEqual({ label: '有新版本', tone: 'warn' });
    expect(getPwaStatusHint(update)).toContain('立即更新');

    const installed = { ...ready, kind: 'installed' as const, isStandalone: true };
    expect(formatPwaStatusBadge(installed)).toEqual({ label: '桌面已安装', tone: 'ok' });

    const errorState = { ...ready, kind: 'error' as const };
    expect(formatPwaStatusBadge(errorState)).toEqual({ label: '缓存异常', tone: 'warn' });

    const checking = createInitialPwaStatus(true, false);
    expect(formatPwaStatusBadge(checking)).toEqual({ label: '检测缓存中', tone: 'info' });

    const unsupported = { ...checking, kind: 'unsupported' as const };
    expect(formatPwaStatusBadge(unsupported).tone).toBe('muted');
  });

  it('独立运行初始状态准确且离线状态优先级正确', () => {
    const standalone = createInitialPwaStatus(true, true);
    expect(standalone.kind).toBe('installed');
    expect(standalone.isStandalone).toBe(true);
    expect(shouldShowInstallButton({ hasDeferredPrompt: true, isStandalone: true })).toBe(false);

    const standaloneOffline = createInitialPwaStatus(false, true);
    expect(formatPwaStatusBadge(standaloneOffline)).toEqual({ label: '离线直玩中', tone: 'ok' });

    // 更新提示优先级高于离线直玩态
    const standaloneUpdate = { ...standaloneOffline, updateAvailable: true };
    expect(formatPwaStatusBadge(standaloneUpdate)).toEqual({ label: '有新版本', tone: 'warn' });
  });
});

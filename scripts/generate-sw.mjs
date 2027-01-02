/**
 * 《喵星竞技场（Meow Arena）》构建后 Service Worker 生成脚本
 *
 * 在 `vite build` 之后自动运行（postbuild），扫描 `docs/` 下全部可离线缓存产物，
 * 计算确定性 SHA-256 版本哈希，生成自包含的 `docs/sw.js`（零外部运行时依赖）。
 *
 * 严格约束：
 * - 仅缓存构建后的 Web 静态资源（排除 `ART_BIBLE.md` 与 `sw.js` 本身）
 * - 强制执行隐私红线检查，严禁出现任何原始照片后缀文件
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, posix, relative } from 'node:path';

const ROOT = process.cwd();
const DOCS_DIR = join(ROOT, 'docs');
const BASE_PATH = '/meow-arena/';
const CACHE_PREFIX = 'meow-arena-precache-';
const FORBIDDEN_EXT = new Set(['.jpg', '.jpeg', '.heic', '.heif', '.bmp', '.webp']);
const EXCLUDED_FILES = new Set(['ART_BIBLE.md', 'sw.js', '.nojekyll']);

const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
const version = String(pkg.version || '0.0.0').replace(/[^a-zA-Z0-9._-]/g, '-');

/** 递归收集 docs/ 下需要预缓存的静态文件路径 */
function collectFiles(dir, result = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      collectFiles(full, result);
      continue;
    }
    if (EXCLUDED_FILES.has(name)) continue;
    const dotIdx = name.lastIndexOf('.');
    const ext = dotIdx >= 0 ? name.slice(dotIdx).toLowerCase() : '';
    if (FORBIDDEN_EXT.has(ext)) {
      throw new Error(`隐私红线拦截：构建目录中检测到禁止的照片文件 ${full}`);
    }
    const rel = relative(DOCS_DIR, full).split('\\').join('/');
    result.push({ rel, size: stat.size, content: readFileSync(full) });
  }
  return result;
}

if (!existsSync(DOCS_DIR)) {
  throw new Error('未找到 docs/ 构建目录，请先运行 vite build。');
}

// 构建期同步校验 PWA manifest 与全部声明图标的 PNG 尺寸
const manifestPath = join(DOCS_DIR, 'manifest.webmanifest');
if (!existsSync(manifestPath)) {
  throw new Error('缺少 docs/manifest.webmanifest，无法生成离线 PWA 缓存。');
}
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
if (manifest.start_url !== BASE_PATH || manifest.scope !== BASE_PATH) {
  throw new Error(`manifest 路径异常：start_url/scope 必须为 ${BASE_PATH}`);
}
for (const icon of manifest.icons || []) {
  const iconPath = join(DOCS_DIR, icon.src);
  if (!existsSync(iconPath)) {
    throw new Error(`manifest 引用的图标缺失：${icon.src}`);
  }
  const buf = readFileSync(iconPath);
  if (buf[0] !== 0x89 || buf[1] !== 0x50 || buf[2] !== 0x4e || buf[3] !== 0x47) {
    throw new Error(`图标非合法 PNG：${icon.src}`);
  }
  const [expW, expH] = String(icon.sizes).split('x').map(Number);
  const w = buf.readUInt32BE(16);
  const h = buf.readUInt32BE(20);
  if (w !== expW || h !== expH) {
    throw new Error(`图标尺寸与 manifest 不一致：${icon.src} 实际 ${w}x${h}，声明 ${expW}x${expH}`);
  }
}

const files = collectFiles(DOCS_DIR).sort((a, b) => a.rel.localeCompare(b.rel));
const hash = createHash('sha256');
hash.update(`v:${version}\n`);
let totalBytes = 0;
for (const f of files) {
  hash.update(`${f.rel}:${f.size}:`);
  hash.update(f.content);
  hash.update('\n');
  totalBytes += f.size;
}
const buildHash = hash.digest('hex').slice(0, 10);
const cacheName = `${CACHE_PREFIX}v${version}-${buildHash}`;

// 预缓存列表包含子路径根 `/` 与全部静态产物（去重保序）
const precacheUrls = Array.from(
  new Set([
    BASE_PATH,
    ...files.map((f) => posix.join(BASE_PATH, f.rel)),
  ]),
);

const swSource = `/* 《喵星竞技场（Meow Arena）》自动生成的离线缓存 Service Worker */
/* 版本：v${version} · 哈希：${buildHash} · 资产数：${precacheUrls.length} · 总体积：${Math.round(totalBytes / 1024)} KB */

const CACHE_PREFIX = ${JSON.stringify(CACHE_PREFIX)};
const CACHE_NAME = ${JSON.stringify(cacheName)};
const BASE_PATH = ${JSON.stringify(BASE_PATH)};
const OFFLINE_FALLBACK = ${JSON.stringify(posix.join(BASE_PATH, 'index.html'))};
const PRECACHE_URLS = ${JSON.stringify(precacheUrls, null, 2)};

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => {
        // 仅在首次安装（尚无旧版控制器接管页面）时直接激活，避免打断正在进行中的对局
        if (!self.registration.active) {
          return self.skipWaiting();
        }
        return undefined;
      }),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || typeof data !== 'object') return;
  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  } else if (data.type === 'GET_META') {
    const port = event.ports && event.ports[0];
    if (port) {
      port.postMessage({
        cacheName: CACHE_NAME,
        assetCount: PRECACHE_URLS.length,
        version: ${JSON.stringify(version)},
        buildHash: ${JSON.stringify(buildHash)},
      });
    }
  }
});

/** 判定路径是否属于本应用作用域内的静态资产 */
function isInScopeStatic(pathname) {
  return (
    pathname.startsWith(BASE_PATH + 'assets/') ||
    pathname === BASE_PATH + 'manifest.webmanifest'
  );
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try {
    url = new URL(req.url);
  } catch {
    return;
  }

  // 严禁拦截跨域请求或 sw.js 自身
  if (url.origin !== self.location.origin) return;
  if (url.pathname === BASE_PATH + 'sw.js') return;
  if (!url.pathname.startsWith(BASE_PATH)) return;

  // 页面导航采用 Network-First，在线立即拿最新版，断网无缝回退缓存 index.html
  if (req.mode === 'navigate' || url.pathname === OFFLINE_FALLBACK) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(OFFLINE_FALLBACK, copy));
          }
          return res;
        })
        .catch(async () => {
          const cached = await caches.match(OFFLINE_FALLBACK);
          if (cached) return cached;
          const rootCached = await caches.match(BASE_PATH);
          if (rootCached) return rootCached;
          return new Response('离线缓存尚未就绪，请联网后刷新一次页面。', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          });
        }),
    );
    return;
  }

  // 静态资源（精灵/图标/清单/带哈希 JS 与 CSS）采用 Cache-First 极速离线直读
  if (isInScopeStatic(url.pathname)) {
    const ignoreSearch =
      url.pathname.startsWith(BASE_PATH + 'assets/sprites/') ||
      url.pathname.startsWith(BASE_PATH + 'assets/icons/');
    event.respondWith(
      caches.match(req, ignoreSearch ? { ignoreSearch: true } : undefined).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res && res.ok && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        });
      }),
    );
  }
});
`;

const outPath = join(DOCS_DIR, 'sw.js');
writeFileSync(outPath, swSource, 'utf8');
console.log(
  `已生成 ${outPath}（缓存键 ${cacheName}，预缓存 ${precacheUrls.length} 项静态资源，约 ${Math.round(totalBytes / 1024)} KB）`,
);

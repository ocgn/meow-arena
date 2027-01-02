/* 《喵星竞技场（Meow Arena）》自动生成的离线缓存 Service Worker */
/* 版本：v0.51.0 · 哈希：9b938ba493 · 资产数：50 · 总体积：915 KB */

const CACHE_PREFIX = "meow-arena-precache-";
const CACHE_NAME = "meow-arena-precache-v0.51.0-9b938ba493";
const BASE_PATH = "/meow-arena/";
const OFFLINE_FALLBACK = "/meow-arena/index.html";
const PRECACHE_URLS = [
  "/meow-arena/",
  "/meow-arena/assets/icons/apple-touch-icon.png",
  "/meow-arena/assets/icons/favicon-32.png",
  "/meow-arena/assets/icons/icon-192.png",
  "/meow-arena/assets/icons/icon-512.png",
  "/meow-arena/assets/icons/icon-maskable-512.png",
  "/meow-arena/assets/index-Ba2knaEH.js",
  "/meow-arena/assets/index-BadAQuLn.css",
  "/meow-arena/assets/sprites/accessories_portrait_sheet.png",
  "/meow-arena/assets/sprites/accessories_sheet.png",
  "/meow-arena/assets/sprites/achievements_sheet.png",
  "/meow-arena/assets/sprites/affixes_sheet.png",
  "/meow-arena/assets/sprites/boss_espresso_icon.png",
  "/meow-arena/assets/sprites/boss_espresso_titan_sheet.png",
  "/meow-arena/assets/sprites/boss_golem_icon.png",
  "/meow-arena/assets/sprites/boss_hound_icon.png",
  "/meow-arena/assets/sprites/boss_icon.png",
  "/meow-arena/assets/sprites/boss_mecha_hound_sheet.png",
  "/meow-arena/assets/sprites/boss_nighthawk_icon.png",
  "/meow-arena/assets/sprites/boss_nighthawk_sheet.png",
  "/meow-arena/assets/sprites/boss_onsen_icon.png",
  "/meow-arena/assets/sprites/boss_onsen_tanuki_sheet.png",
  "/meow-arena/assets/sprites/boss_robovac_sheet.png",
  "/meow-arena/assets/sprites/boss_vacuum_golem_sheet.png",
  "/meow-arena/assets/sprites/chuyi_portrait.png",
  "/meow-arena/assets/sprites/chuyi_sheet.png",
  "/meow-arena/assets/sprites/companion_tactics_sheet.png",
  "/meow-arena/assets/sprites/custom_badges_sheet.png",
  "/meow-arena/assets/sprites/duo_emblem.png",
  "/meow-arena/assets/sprites/elite_crown.png",
  "/meow-arena/assets/sprites/elite_mouse_sheet.png",
  "/meow-arena/assets/sprites/elite_yarn_sheet.png",
  "/meow-arena/assets/sprites/events_sheet.png",
  "/meow-arena/assets/sprites/haru_portrait.png",
  "/meow-arena/assets/sprites/haru_sheet.png",
  "/meow-arena/assets/sprites/items_sheet.png",
  "/meow-arena/assets/sprites/micro_icons_sheet.png",
  "/meow-arena/assets/sprites/mode_icons_sheet.png",
  "/meow-arena/assets/sprites/mouse_sheet.png",
  "/meow-arena/assets/sprites/nest_decor_sheet.png",
  "/meow-arena/assets/sprites/props_sheet.png",
  "/meow-arena/assets/sprites/robovac_sheet.png",
  "/meow-arena/assets/sprites/touch_icons_sheet.png",
  "/meow-arena/assets/sprites/toybox_mini_sheet.png",
  "/meow-arena/assets/sprites/toybox_sheet.png",
  "/meow-arena/assets/sprites/training_dummy_sheet.png",
  "/meow-arena/assets/sprites/upgrades_sheet.png",
  "/meow-arena/assets/sprites/yarn_sheet.png",
  "/meow-arena/index.html",
  "/meow-arena/manifest.webmanifest"
];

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
        version: "0.51.0",
        buildHash: "9b938ba493",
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

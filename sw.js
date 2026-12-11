/* ==========================================================================
   BikeHelper Service Worker —— 原生实现，零第三方依赖。

   缓存边界是安全红线，改动前先读：
   1. 只接管同源 GET。外部域（气象接口、字体 CDN、统计脚本）一律放行给浏览器，
      绝不拦截、绝不缓存，因此离线时外域请求自然失败而不是返回过期数据。
   2. 只缓存静态后缀；接口型路径与带 no-store 的响应永不落盘。
   3. 天气观测规则是静态知识（Markdown/JSON），可以离线；实时预警不是本仓产物，
      永远不会出现在缓存里。
   ========================================================================== */

const SW_VERSION = "88b5d43b5c9b8fd1";
const PRECACHE_URLS = ["/bikehelper/assets/DiscBrakeTunerHud-BJu0OFlx.css","/bikehelper/assets/DiscBrakeTunerHud-DEMqqOBI.js","/bikehelper/assets/DrivetrainTunerHud-Bb107-EU.js","/bikehelper/assets/DrivetrainTunerHud-BpftD7_O.css","/bikehelper/assets/HeadsetTunerHud-D4IKtCl_.css","/bikehelper/assets/HeadsetTunerHud-G9vtehfH.js","/bikehelper/assets/WheelTruingHud-C6GP5F1I.js","/bikehelper/assets/WheelTruingHud-Duxqirbi.css","/bikehelper/assets/guidePlayer-CtBmDVd4.js","/bikehelper/assets/guidePlayer-tEj0psSh.css","/bikehelper/assets/index-CBr2Qylr.css","/bikehelper/assets/index-Cb5yKqe0.js","/bikehelper/assets/knowledge-C7a2H_TU.js","/bikehelper/assets/react-dom-DclI5hlD.js","/bikehelper/assets/react-three-BtHEc8kJ.js","/bikehelper/assets/safety-CnkxYomF.js","/bikehelper/assets/safety-chapters-B7JuLvWU.js","/bikehelper/assets/safety-data-ciNjzxy1.js","/bikehelper/assets/three-addons-bF8ikjs4.js","/bikehelper/assets/three-core-tnxBVynF.js","/bikehelper/assets/three-renderer-CKdCKqNx.js","/bikehelper/assets/tools-BDN2no16.css","/bikehelper/assets/tools-DEoU4RDy.js","/bikehelper/icons/apple-touch-icon.png","/bikehelper/icons/apple-touch-icon.svg","/bikehelper/icons/icon-192.png","/bikehelper/icons/icon-512.png","/bikehelper/icons/icon-maskable-512.png","/bikehelper/icons/icon-maskable-512.svg","/bikehelper/icons/icon.svg","/bikehelper/index.html","/bikehelper/manifest.webmanifest"];
const APP_SHELL_URL = "/bikehelper/index.html";

const CACHE_PREFIX = "bikehelper-";
const CACHE_NAME = CACHE_PREFIX + SW_VERSION;
const RUNTIME_CACHE = CACHE_NAME + "-runtime";
const PRECACHE_SET = new Set(PRECACHE_URLS);

const CACHEABLE_EXTENSIONS = [
  ".js",
  ".mjs",
  ".css",
  ".html",
  ".json",
  ".md",
  ".svg",
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".avif",
  ".ico",
  ".webmanifest",
  ".woff",
  ".woff2",
  ".ttf",
  ".glb",
  ".gltf",
  ".bin",
  ".wasm",
  ".txt",
];

const NEVER_CACHE_PATH = /(^|\/)(api|graphql|realtime|stream)(\/|$)/i;

function scopeUrl(path) {
  return new URL(path, self.registration.scope).href;
}

function hasCacheableExtension(pathname) {
  const lower = pathname.toLowerCase();
  return CACHEABLE_EXTENSIONS.some((extension) => lower.endsWith(extension));
}

function isCacheableResponse(response) {
  if (!response || response.status !== 200 || response.type !== "basic") return false;
  return !/no-store/i.test(response.headers.get("cache-control") || "");
}

async function putInCache(cacheName, request, response) {
  try {
    const cache = await caches.open(cacheName);
    await cache.put(request, response.clone());
  } catch {
    /* 配额不足或响应体已消费时放弃缓存，不影响本次响应 */
  }
}

async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const fresh = await fetch(request);
  if (isCacheableResponse(fresh)) await putInCache(CACHE_NAME, request, fresh);
  return fresh;
}

async function networkFirst(request, cacheName, fallbacks) {
  try {
    const fresh = await fetch(request);
    if (isCacheableResponse(fresh)) await putInCache(cacheName, request, fresh);
    return fresh;
  } catch (error) {
    const cached = await caches.match(request);
    if (cached) return cached;
    for (const fallback of fallbacks) {
      const shell = await caches.match(scopeUrl(fallback));
      if (shell) return shell;
    }
    throw error;
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      await Promise.all(
        PRECACHE_URLS.map((path) =>
          cache
            .add(new Request(scopeUrl(path), { cache: "reload" }))
            .catch(() => undefined),
        ),
      );
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter(
            (name) =>
              name.startsWith(CACHE_PREFIX) &&
              name !== CACHE_NAME &&
              name !== RUNTIME_CACHE,
          )
          .map((name) => caches.delete(name)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.protocol !== "http:" && url.protocol !== "https:") return;
  if (NEVER_CACHE_PATH.test(url.pathname)) return;
  if (request.cache === "no-store" || request.cache === "reload") return;

  if (request.mode === "navigate") {
    event.respondWith(networkFirst(request, RUNTIME_CACHE, [APP_SHELL_URL]));
    return;
  }

  if (!hasCacheableExtension(url.pathname)) return;

  if (PRECACHE_SET.has(url.pathname)) {
    event.respondWith(cacheFirst(request));
    return;
  }

  event.respondWith(networkFirst(request, RUNTIME_CACHE, []));
});

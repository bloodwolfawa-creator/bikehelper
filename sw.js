/* ==========================================================================
   BikeHelper Service Worker —— 原生实现，零第三方依赖。

   缓存边界是安全红线，改动前先读：
   1. 只接管同源 GET。外部域（气象接口、字体 CDN、统计脚本）一律放行给浏览器，
      绝不拦截、绝不缓存，因此离线时外域请求自然失败而不是返回过期数据。
   2. 只缓存静态后缀；接口型路径与带 no-store 的响应永不落盘。
   3. 天气观测规则是静态知识（Markdown/JSON），可以离线；实时预警不是本仓产物，
      永远不会出现在缓存里。
   ========================================================================== */

const SW_VERSION = "da74367a539ab7c8";
const PRECACHE_URLS = ["/bikehelper/assets/Bike-D82nx7iX.js","/bikehelper/assets/DeskScene-cRGQrnhO.js","/bikehelper/assets/DiscBrakeTunerHud-BWGS5Y12.js","/bikehelper/assets/DiscBrakeTunerHud-BbZmDRpV.css","/bikehelper/assets/DrivetrainTunerHud-Bd7HvkK6.js","/bikehelper/assets/DrivetrainTunerHud-ClUg3YKo.css","/bikehelper/assets/Equipment-48GEqTmg.js","/bikehelper/assets/Explore-9DAgDqCm.css","/bikehelper/assets/Explore-C1_8Ufsf.js","/bikehelper/assets/HeadsetTunerHud-D9P5NBuy.css","/bikehelper/assets/HeadsetTunerHud-NJ2fF9zp.js","/bikehelper/assets/Lab-D5JAuLH6.css","/bikehelper/assets/Lab-DFAKvWtU.js","/bikehelper/assets/SymptomCauseList-iSGDI0eC.js","/bikehelper/assets/SymptomCauseList-tEj0psSh.css","/bikehelper/assets/WheelTruingHud-BFfz7df7.css","/bikehelper/assets/WheelTruingHud-Bh4NAybt.js","/bikehelper/assets/bike-parts-CRj24s1V.js","/bikehelper/assets/guidePlayer-DSTylRBC.js","/bikehelper/assets/h1-part-knowledge-map-BSVf8XFr.js","/bikehelper/assets/index-CY67jgZq.js","/bikehelper/assets/index-alPQtuqF.css","/bikehelper/assets/knowledge-C7a2H_TU.js","/bikehelper/assets/react-dom-BUqG4A5E.js","/bikehelper/assets/safety-aSt-seXf.js","/bikehelper/assets/safety-chapters-B7JuLvWU.js","/bikehelper/assets/safety-data-ciNjzxy1.js","/bikehelper/assets/shield-alert-CsWjWOzz.js","/bikehelper/assets/sim-controls-DzrQGwmB.css","/bikehelper/assets/three-core-vuiehA3N.js","/bikehelper/assets/three-renderer-DUboU1c0.js","/bikehelper/assets/tools-BDN2no16.css","/bikehelper/assets/tools-CuOqCmKA.js","/bikehelper/assets/toolsStore-DlDuid-i.js","/bikehelper/icons/apple-touch-icon.png","/bikehelper/icons/apple-touch-icon.svg","/bikehelper/icons/icon-192.png","/bikehelper/icons/icon-512.png","/bikehelper/icons/icon-maskable-512.png","/bikehelper/icons/icon-maskable-512.svg","/bikehelper/icons/icon.svg","/bikehelper/index.html","/bikehelper/manifest.webmanifest"];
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
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);
  if (cached) return cached;
  // Module requests may add Origin while the same-origin install fetch omitted it.
  // Only use the install key for this manifest, exact URL and a single Origin variance.
  const url = new URL(request.url);
  const origin = request.headers.get("Origin");
  if (!url.search && (!origin || origin === self.location.origin)) {
    const installed = await cache.match(request.url);
    if (isCacheableResponse(installed) &&
        installed.headers.get("Vary")?.trim().toLowerCase() === "origin") return installed;
  }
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

// A registered worker can outlive Cache Storage. Refill only this build's
// declared static files, and only report ready once the manifest is complete.
let checking;
function checkPrecache(repair) {
  if (checking) return checking;
  checking = (async () => {
    const cache = await caches.open(CACHE_NAME);
    const saved = new Set((await cache.keys()).map(key => key.url));
    const missing = PRECACHE_URLS.map(scopeUrl).filter(url => !saved.has(url));
    if (!repair) return missing.length === 0;
    const ok = await Promise.all(missing.map(async url => {
      const u = new URL(url);
      if (u.origin !== self.location.origin || NEVER_CACHE_PATH.test(u.pathname) ||
          !hasCacheableExtension(u.pathname)) return false;
      try {
        const request = new Request(url, {cache:"reload", mode:"same-origin", redirect:"error"});
        const response = await fetch(request);
        if (!isCacheableResponse(response)) return false;
        await cache.put(request, response);
        return true;
      } catch { return false; }
    }));
    return ok.every(Boolean);
  })().finally(() => { checking = undefined; });
  return checking;
}

self.addEventListener("install", event => {
  event.waitUntil(checkPrecache(true));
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
  if (event.data?.type === "VERIFY_STATIC" && event.source) {
    const report = ready => event.source.postMessage({type:"STATIC_STATUS", ready});
    event.waitUntil(checkPrecache(event.data.online === true).then(report, () => report(false)));
  }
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

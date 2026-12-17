import { patchSwStatus } from "./swStatus";

const SKIP_WAITING = "SKIP_WAITING";

let pending: Promise<void> | null = null;
let updateRequested = false;

function verifyStatic() {
  navigator.serviceWorker.controller?.postMessage({ type: "VERIFY_STATIC", online: navigator.onLine });
}

function watch(worker: ServiceWorker | null): void {
  if (!worker) return;
  worker.addEventListener("statechange", () => {
    if (worker.state === "activated") {
      patchSwStatus({ updateAvailable: false });
      verifyStatic();
      return;
    }
    if (worker.state !== "installed") return;
    if (navigator.serviceWorker.controller) patchSwStatus({ updateAvailable: true });

  });
}

function syncOnline(): void {
  patchSwStatus({ online: navigator.onLine });
  if (navigator.onLine) verifyStatic();
}

export async function registerSw(): Promise<void> {
  if (pending) {
    await pending;
    return;
  }
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
    patchSwStatus({ supported: false });
    return;
  }

  pending = (async () => {
    window.addEventListener("online", syncOnline);
    window.addEventListener("offline", syncOnline);
    navigator.serviceWorker.addEventListener("message", event => {
      if (event.source === navigator.serviceWorker.controller && event.data?.type === "STATIC_STATUS") {
        patchSwStatus({ offlineReady: event.data.ready === true });
      }
    });
    navigator.serviceWorker.addEventListener("controllerchange", verifyStatic);
    syncOnline();

    const base = import.meta.env.BASE_URL;
    try {
      const registration = await navigator.serviceWorker.register(base + "sw.js", {
        scope: base,
      });
      patchSwStatus({ registered: true });
      if (registration.active && !navigator.onLine) verifyStatic();
      if (registration.waiting) patchSwStatus({ updateAvailable: true });
      watch(registration.installing);
      registration.addEventListener("updatefound", () =>
        watch(registration.installing),
      );
    } catch (error) {
      console.warn("[pwa] Service Worker 注册失败：" + String(error));
      patchSwStatus({ registered: false });
    }

    // 只有用户点过「更新」才允许刷新，首次安装 clients.claim() 触发的 controllerchange 不能刷新。
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (!updateRequested) return;
      updateRequested = false;
      window.location.reload();
    });
  })();

  await pending;
}

export async function applyUpdate(): Promise<void> {
  const registration = await navigator.serviceWorker.getRegistration();
  const waiting = registration?.waiting;
  if (!waiting) return;
  updateRequested = true;
  waiting.postMessage({ type: SKIP_WAITING });
}

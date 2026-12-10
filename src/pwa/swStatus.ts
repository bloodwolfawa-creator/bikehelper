export interface SwStatus {
  supported: boolean;
  registered: boolean;
  offlineReady: boolean;
  updateAvailable: boolean;
  online: boolean;
}

const listeners = new Set<() => void>();

let status: SwStatus = {
  supported: typeof navigator !== "undefined" && "serviceWorker" in navigator,
  registered: false,
  offlineReady: false,
  updateAvailable: false,
  online: typeof navigator === "undefined" ? true : navigator.onLine,
};

export function getSwStatus(): SwStatus {
  return status;
}

export function subscribeSwStatus(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function patchSwStatus(patch: Partial<SwStatus>): void {
  const next = { ...status, ...patch };
  const changed = (Object.keys(next) as (keyof SwStatus)[]).some(
    (key) => next[key] !== status[key],
  );
  if (!changed) return;
  status = next;
  for (const listener of listeners) listener();
}

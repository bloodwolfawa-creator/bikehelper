import { useSyncExternalStore } from "react";
import { applyUpdate } from "./registerSw";
import { getSwStatus, subscribeSwStatus } from "./swStatus";

export function OfflineStatusBadge() {
  const status = useSyncExternalStore(subscribeSwStatus, getSwStatus, getSwStatus);

  if (!status.supported) return null;

  if (status.updateAvailable) {
    return (
      <button
        type="button"
        className="bh-btn bh-btn--primary bh-btn--sm"
        style={{ minHeight: "var(--bh-touch-min)" }}
        onClick={() => {
          void applyUpdate();
        }}
      >
        有新版本 · 点击更新
      </button>
    );
  }

  if (!status.online) {
    return (
      <span className="bh-chip" role="status" aria-live="polite">
        {status.offlineReady ? "离线模式 · 急救速查可用" : "离线模式 · 离线资源尚未确认"}
      </span>
    );
  }

  if (status.offlineReady) {
    return (
      <span className="bh-chip" role="status" aria-live="polite">
        已可离线使用
      </span>
    );
  }

  return null;
}

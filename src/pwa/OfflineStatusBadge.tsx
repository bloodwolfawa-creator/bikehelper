import { useSyncExternalStore } from "react";
import { CircleCheck, CloudOff, RefreshCw } from "lucide-react";
import { applyUpdate } from "./registerSw";
import { getSwStatus, subscribeSwStatus } from "./swStatus";

export function OfflineStatusBadge({compact=false}:{compact?:boolean}) {
  const status = useSyncExternalStore(subscribeSwStatus, getSwStatus, getSwStatus);
  if (!status.supported) return null;

  if (status.updateAvailable) {
    const label = "有新版本 · 点击更新";
    return (
      <button
        type="button"
        className={compact ? "bh-update" : "bh-btn bh-btn--primary bh-btn--sm"}
        style={compact ? undefined : { minHeight: "var(--bh-touch-min)" }}
        title={label}
        aria-label={label}
        onClick={() => { void applyUpdate() }}
      >
        {compact ? <><RefreshCw aria-hidden="true"/>更新</> : label}
      </button>
    );
  }

  if (status.online && !status.offlineReady) return null;
  const label = status.online ? "已可离线使用" :
    status.offlineReady ? "离线模式 · 急救速查可用" : "离线模式 · 离线资源尚未确认";
  const Icon = status.online ? CircleCheck : CloudOff;
  return (
    <span role="status" aria-live="polite" title={label}
      className={compact ? "bh-connection" : "bh-chip"} data-ready={status.offlineReady}>
      {compact && <Icon aria-hidden="true"/>}{label}
    </span>
  );
}

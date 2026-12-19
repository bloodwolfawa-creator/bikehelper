/**
 * Versioned local storage for 「我的爱车」.
 *
 * Everything stays on this device: this module only touches `localStorage`
 * under the `bikehelper.v5.` prefix and never opens a network connection.
 * When storage is unavailable (private browsing, blocked cookies, quota) it
 * degrades to an in-memory copy and reports it, so no call ever throws.
 */

const PREFIX = "bikehelper.v5.garage.";
const STATE_KEY = PREFIX + "garage";
const PROBE_KEY = PREFIX + "probe";
export const GARAGE_SCHEMA_VERSION = 1;

/** Reminder starting points, not mandatory service intervals. */
export const CHAIN_CLEAN_INTERVAL_KM = 250;
export const CHAIN_CHECK_WINDOW_KM = { start: 2000, end: 3000 } as const;

export interface BikeProfile {
  id: string;
  nameZh: string;
  slotSelection: Record<string, string>;
  // Store a named bicycle as one value. Its last working edits are separate.
  fitting?: { family:string; kit:object };
  odometerKm: number;
  lastChainCleanKm: number;
  lastChainCheckKm: number;
}

export interface GarageState {
  version: number;
  bikes: BikeProfile[];
  activeBikeId: string | null;
}

export interface StorageStatus {
  available: boolean;
  /** Shown in `.bh-storage-note` when storage is unavailable. */
  reasonZh: string;
}

export interface MaintenanceItem {
  key: "chain_clean" | "chain_check";
  labelZh: string;
  sinceKm: number;
  startKm: number;
  endKm: number;
  /** 0–1 across the item's own window, for `.bh-maint__fill`. */
  progress: number;
  due: boolean;
  overdue: boolean;
  dueTextZh: string;
  noteZh: string;
}

const UNAVAILABLE_REASON = "本地存储受限，配置仅本次有效";

const emptyState = (): GarageState => ({
  version: GARAGE_SCHEMA_VERSION,
  bikes: [],
  activeBikeId: null,
});

let memory: GarageState | null = null;
let pendingGarage = false;

function storage(): Storage | null {
  try {
    const candidate = globalThis.localStorage;
    if (!candidate) return null;
    // Private modes expose the object but reject writes.
    candidate.setItem(PROBE_KEY, "1");
    candidate.removeItem(PROBE_KEY);
    return candidate;
  } catch {
    return null;
  }
}

export function storageStatus(): StorageStatus {
  return !pendingGarage && storage()
    ? { available: true, reasonZh: "" }
    : { available: false, reasonZh: UNAVAILABLE_REASON };
}

const finiteKm = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : 0;

function sanitizeBike(raw: unknown): BikeProfile | null {
  if (!raw || typeof raw !== "object") return null;
  const bike = raw as Partial<BikeProfile>;
  if (typeof bike.id !== "string" || !bike.id) return null;
  const selection: Record<string, string> = {};
  if (bike.slotSelection && typeof bike.slotSelection === "object") {
    for (const [slot, variant] of Object.entries(bike.slotSelection)) {
      if (typeof variant === "string") selection[slot] = variant;
    }
  }
  return {
    id: bike.id,
    nameZh: typeof bike.nameZh === "string" && bike.nameZh ? bike.nameZh : "未命名车辆",
    slotSelection: selection,
    ...(typeof bike.fitting?.family==="string" && bike.fitting.kit && typeof bike.fitting.kit==="object"
      ? {fitting:{family:bike.fitting.family,kit:bike.fitting.kit}} : {}),
    odometerKm: finiteKm(bike.odometerKm),
    lastChainCleanKm: finiteKm(bike.lastChainCleanKm),
    lastChainCheckKm: finiteKm(bike.lastChainCheckKm),
  };
}

/** A corrupt or foreign-version payload is discarded, never thrown. */
function parseState(text: string | null): GarageState {
  if (!text) return emptyState();
  try {
    const raw = JSON.parse(text) as Partial<GarageState>;
    if (!raw || typeof raw !== "object" || raw.version !== GARAGE_SCHEMA_VERSION) {
      return emptyState();
    }
    const bikes = Array.isArray(raw.bikes)
      ? raw.bikes.map(sanitizeBike).filter((b): b is BikeProfile => b !== null)
      : [];
    const activeBikeId =
      typeof raw.activeBikeId === "string" && bikes.some((b) => b.id === raw.activeBikeId)
        ? raw.activeBikeId
        : (bikes[0]?.id ?? null);
    return { version: GARAGE_SCHEMA_VERSION, bikes, activeBikeId };
  } catch {
    return emptyState();
  }
}

export function loadGarage(): GarageState {
  // A failed write must not be overwritten by the previous value on the
  // next render. A full origin may still allow reading its existing bikes.
  if (pendingGarage && memory) return memory;
  try {
    const state = parseState(globalThis.localStorage.getItem(STATE_KEY));
    memory = state;
    return state;
  } catch {
    return memory ?? emptyState();
  }
}

export function saveGarage(state: GarageState): StorageStatus {
  const removed=memory?.bikes.filter(old=>!state.bikes.some(b=>b.id===old.id))??[];
  memory = state;
  pendingGarage = true;
  const store = storage();
  if (!store) return { available: false, reasonZh: UNAVAILABLE_REASON };
  try {
    store.setItem(STATE_KEY, JSON.stringify(state));
    pendingGarage = false;
    for(const bike of removed){
      const prefix=tunePrefix+"["+JSON.stringify(bike.id)+",";
      for(let i=store.length-1;i>=0;i--){
        const key=store.key(i);
        if(key?.startsWith(prefix))store.removeItem(key);
      }
      for(const key of volatileTunes.keys())if(key.startsWith(prefix))volatileTunes.delete(key);
    }
    return { available: true, reasonZh: "" };
  } catch {
    return { available: false, reasonZh: UNAVAILABLE_REASON };
  }
}

// Tuning belongs to a profile and an installed component. Keep the older
// garage export format intact and never serialize transient motion inputs.
const tunePrefix = "bikehelper.v5.tuning.";
const volatileTunes = new Map<string,string | null>();
function tuningKey(component:string,bikeId?:string){
  return tunePrefix+JSON.stringify([bikeId??(memory??loadGarage()).activeBikeId,component]);
}
export function readComponent(component:string,bikeId?:string){
  const key=tuningKey(component,bikeId);
  try {
    const data=volatileTunes.has(key)?volatileTunes.get(key):globalThis.localStorage?.getItem(key);
    return data ? JSON.parse(data) as unknown : undefined;
  } catch { return undefined; }
}
export function saveComponent(component:string,params?:object){
  const key=tuningKey(component),data=params?JSON.stringify(params):null;
  if(pendingGarage){volatileTunes.set(key,data);return false;}
  try {
    if(data===null)globalThis.localStorage.removeItem(key);
    else globalThis.localStorage.setItem(key,data);
    volatileTunes.delete(key);
    return true;
  } catch { volatileTunes.set(key,data);return false; }
}

/** Removes every key this module owns; other origins' data is untouched. */
export function clearGarageData(): GarageState {
  memory = null;
  pendingGarage = false;
  volatileTunes.clear();
  const store = storage();
  if (store) {
    try {
      const doomed: string[] = [];
      for (let i = 0; i < store.length; i++) {
        const key = store.key(i);
        if (key?.startsWith(PREFIX) || key?.startsWith(tunePrefix)) doomed.push(key);
      }
      for (const key of doomed) store.removeItem(key);
    } catch {
      // Nothing else to do: the in-memory copy is already gone.
    }
  }
  return emptyState();
}

export function addBike(state: GarageState, nameZh: string, slotSelection: Record<string, string>, fitting?:BikeProfile["fitting"]): GarageState {
  const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const bike: BikeProfile = {
    id,
    nameZh: nameZh.trim() || "未命名车辆",
    slotSelection: { ...slotSelection },
    ...(fitting?{fitting:{family:fitting.family,kit:structuredClone(fitting.kit)}}:{}),
    odometerKm: 0,
    lastChainCleanKm: 0,
    lastChainCheckKm: 0,
  };
  return { ...state, bikes: [...state.bikes, bike], activeBikeId: id };
}

export function removeBike(state: GarageState, id: string): GarageState {
  const bikes = state.bikes.filter((b) => b.id !== id);
  return {
    ...state,
    bikes,
    activeBikeId: state.activeBikeId === id ? (bikes[0]?.id ?? null) : state.activeBikeId,
  };
}

export function setActiveBike(state: GarageState, id: string): GarageState {
  return state.bikes.some((b) => b.id === id) ? { ...state, activeBikeId: id } : state;
}

/** Adds distance to the odometer; non-finite or negative input changes nothing. */
export function addDistance(state: GarageState, id: string, km: number): GarageState {
  if (!Number.isFinite(km) || km <= 0) return state;
  return {
    ...state,
    bikes: state.bikes.map((b) => (b.id === id ? { ...b, odometerKm: b.odometerKm + km } : b)),
  };
}

export function markChainCleaned(state: GarageState, id: string): GarageState {
  return {
    ...state,
    bikes: state.bikes.map((b) => (b.id === id ? { ...b, lastChainCleanKm: b.odometerKm } : b)),
  };
}

export function markChainChecked(state: GarageState, id: string): GarageState {
  return {
    ...state,
    bikes: state.bikes.map((b) => (b.id === id ? { ...b, lastChainCheckKm: b.odometerKm } : b)),
  };
}

export function maintenance(bike: BikeProfile): MaintenanceItem[] {
  const sinceClean = Math.max(0, bike.odometerKm - bike.lastChainCleanKm);
  const sinceCheck = Math.max(0, bike.odometerKm - bike.lastChainCheckKm);
  const checkWindow = CHAIN_CHECK_WINDOW_KM;
  return [
    {
      key: "chain_clean",
      labelZh: "链条清洁上油",
      sinceKm: sinceClean,
      startKm: CHAIN_CLEAN_INTERVAL_KM,
      endKm: CHAIN_CLEAN_INTERVAL_KM,
      progress: Math.min(1, sinceClean / CHAIN_CLEAN_INTERVAL_KM),
      due: sinceClean >= CHAIN_CLEAN_INTERVAL_KM,
      overdue: false,
      dueTextZh: sinceClean >= CHAIN_CLEAN_INTERVAL_KM ? "已到提醒起点" : "未到提醒起点",
      noteZh:
        "约 250 km 只是一般使用下的提醒起点，不是强制周期；泥水、沙尘、雨骑或润滑膜消失时提前处理。",
    },
    {
      key: "chain_check",
      labelZh: "量尺查链",
      sinceKm: sinceCheck,
      startKm: checkWindow.start,
      endKm: checkWindow.end,
      progress: Math.min(1, sinceCheck / checkWindow.end),
      due: sinceCheck >= checkWindow.start,
      overdue: sinceCheck >= checkWindow.end,
      dueTextZh:
        sinceCheck >= checkWindow.end
          ? "已超出查链窗口"
          : sinceCheck >= checkWindow.start
            ? "进入查链窗口"
            : "未到查链窗口",
      noteZh:
        "2000–3000 km 是量尺查链的提醒窗口；磨损量、链条型号与厂商规定优先，以量尺实测和原厂手册为准。",
    },
  ];
}

const PRE_RIDE_ITEMS = [
  "胎压：按胎侧最小 / 最大值与轮圈上限核对，用压力表确认，不靠手捏",
  "外胎：胎面与胎侧割伤、嵌石；有胎唇就位线时两侧应均匀出现",
  "制动：来令片厚度、碟片状态、刹把行程与实际制动力",
  "传动：链条清洁润滑与磨损、变速索引、快扣或连接销状态",
  "轮组：辐条与轮圈偏摆、桶轴或快拆锁紧",
  "车把与碗组：无松旷、转向自由、把立按规定夹紧",
  "随行：备胎或补胎、撬胎棒、打气、便携工具与匹配的快扣",
];

/** Plain-text or Markdown pre-ride card. Mechanical items only, no medical advice. */
export function exportCheckCard(state: GarageState, format: "text" | "markdown"): string {
  const bike = state.bikes.find((b) => b.id === state.activeBikeId) ?? state.bikes[0];
  const heading = "骑行前车况自查卡";
  const lines: string[] = [];
  if (format === "markdown") {
    lines.push(`# ${heading}`, "");
    if (bike) {
      lines.push(`- 车辆：${bike.nameZh}`);
      lines.push(`- 累计里程：${bike.odometerKm.toFixed(1)} km`);
      for (const item of maintenance(bike)) {
        lines.push(`- ${item.labelZh}：距上次 ${item.sinceKm.toFixed(1)} km（${item.dueTextZh}）`);
      }
    } else {
      lines.push("- 车辆：未保存任何车辆");
    }
    lines.push("", "## 自查项", "");
    for (const item of PRE_RIDE_ITEMS) lines.push(`- [ ] ${item}`);
    lines.push("", "## 边界", "");
    lines.push("- 规格与扭矩以零件本体刻字或原厂手册为准；本卡不替代原厂手册。");
    lines.push("- 安全、急救与天气判断不在本卡内，请查阅安全手册。");
    lines.push("- 本卡由本机浏览器生成，数据未上传任何服务器。");
  } else {
    lines.push(heading, "");
    if (bike) {
      lines.push(`车辆：${bike.nameZh}`);
      lines.push(`累计里程：${bike.odometerKm.toFixed(1)} km`);
      for (const item of maintenance(bike)) {
        lines.push(`${item.labelZh}：距上次 ${item.sinceKm.toFixed(1)} km（${item.dueTextZh}）`);
      }
    } else {
      lines.push("车辆：未保存任何车辆");
    }
    lines.push("", "自查项：");
    for (const item of PRE_RIDE_ITEMS) lines.push(`[ ] ${item}`);
    lines.push("", "边界：");
    lines.push("· 规格与扭矩以零件本体刻字或原厂手册为准；本卡不替代原厂手册。");
    lines.push("· 安全、急救与天气判断不在本卡内，请查阅安全手册。");
    lines.push("· 本卡由本机浏览器生成，数据未上传任何服务器。");
  }
  return lines.join("\n");
}

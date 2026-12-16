import { navigate, openGuide, useView } from "../../state";
import { adaptGuideLimits } from "../../tuning/guideAdapter";
import { applyStep, cancelReplay, guideRequirements } from "../../ui/guidePlayer/guideStepEngine";
import type { Link, Tuning } from "../../v4/foundation/contracts";
import type { Bike } from "../../v4/integration/Bike";
import { captureBike, hasRear, presentRear, type BikePlace } from "./model";
import {
  benchId, checkRear, configId, describeRear, forStep, guideId, readings,
  resolveRear, unavailable, type Failure, type Source,
} from "./rear";

export * from "./rear";
export { markRear } from "./model";

type View = ReturnType<typeof useView.getState>;
type Work = Pick<View, "guide" | "guideStep" | "resumeGuide" | "mode" | "topic" | "bench" | "detail" | "spread" |
  "cameraPreset" | "l2Params" | "l2ParamsPreset" | "selected" | "highlight" |
  "explosion" | "filter" | "cameraId" | "workTarget" | "spin" | "pressure">;

function captureWork(s: View): Work {
  const { guide, mode, topic, bench, detail, spread, cameraPreset, l2Params, l2ParamsPreset,
    selected, highlight, explosion, filter, cameraId, workTarget, spin, pressure } = s;
  return structuredClone({ guide, guideStep:s.guideStep, resumeGuide:s.resumeGuide,
    mode, topic, bench, detail, spread, cameraPreset, l2Params,
    l2ParamsPreset, selected, highlight, explosion, filter, cameraId, workTarget, spin, pressure });
}

export interface RearEvent {
  id: number;
  phase: "open" | "return";
  page: "model" | "workbench";
  context: ReturnType<typeof describeRear>;
  configId: string;
  link?: Link; // free tuning has no guide step or authored camera anchor
  tuning?: ReturnType<typeof readings>;
  model?: BikePlace;
  /** One-based on a prepared guide mount. Skip the player's initial applyStep only then. */
  resumeStep?: number;
  message?: string;
}
type Trip = { event: RearEvent; work?: Work };
type Result = { ok: true; event: RearEvent } | Failure;

function enterModel() {
  navigate(0);
  useView.setState({ selected: "", detail: "", pressure: 0, spin: false, spread: 0, l2Params: {} });
}

/** One instance per entry. The host owns page switching and the only Bike instance. */
export class RearLink {
  private trip?: Trip;
  private pending?: RearEvent;
  private sequence = 0;
  private history?: { open(): void; close(): void; busy(): boolean };
  constructor(private readonly emit: (event: RearEvent) => void) {}

  get active() { return !!this.trip; }

  private start(event: RearEvent, work?: Work): Result {
    this.trip = { event, work };
    this.history?.open();
    return this.show(event);
  }

  private show(event: RearEvent): Result {
    this.pending = event.page === "model" ? event : undefined;
    this.emit(event);
    return { ok: true, event };
  }

  private get busy() { return !!this.trip || !!this.pending || this.history?.busy(); }

  toBike(source: Exclude<Source, "model">, step: number | null, event?: Tuning["event"]): Result {
    if (this.busy) return unavailable("已在查看，请先返回。");
    const s = useView.getState();
    const problem = checkRear(s.slotSelection);
    if (problem) return problem;
    const free = step === null;
    if (free ? source !== "tuning" || !!s.guide || s.bench !== benchId :
        s.guide !== guideId || s.guideStep !== step || s.mode !== 1 || (source === "tuning" && s.bench !== benchId))
      return unavailable("所在页面已变化，请从当前步骤重新打开。");
    const route = step === null ? undefined : resolveRear(s.slotSelection, forStep(step));
    if (route && !route.ok) return route;
    // Closing the L2 panel can leave a readable guide without a live solver.
    const tuning = s.bench === benchId ? readings(s.slotSelection, s.l2Params, step,
      s.l2ParamsPreset ? event ?? "step" : "adjust") : undefined;
    const work = captureWork(s);
    cancelReplay();
    enterModel();
    return this.start({
      id: ++this.sequence, page: "model", phase: "open", context: describeRear(source, step),
      configId: configId(s.slotSelection), link: route?.link, tuning,
    }, work);
  }

  toStep(bike: Bike, step: number, anchorId?: string): Result {
    if (this.busy) return unavailable("已在查看，请先返回。");
    const slots = useView.getState().slotSelection;
    const route = resolveRear(slots, { ...forStep(step, bike.selected), anchorId });
    if (!route.ok) return route;
    if (!hasRear(bike) || !bike.body?.items.some(i => i.unit.id === bike.selected && i.unit.mesh.visible))
      return unavailable("当前整车尚未显示后拨，请回整车重新选择。");
    if (Object.entries(guideRequirements(route.guide)).some(([key, id]) => slots[key] !== id))
      return unavailable("这一步要求其他配置，已保留当前整车。");
    const model = captureBike(bike);
    navigate(1);
    openGuide(guideId);
    applyStep(route.guide, route.current);
    // Prepare the same D-01 preset before the first read, even if the HUD is lazy.
    const preset = adaptGuideLimits(guideId, route.current.l2ParamsPreset!);
    const params = { ...useView.getState().l2Params, ...preset };
    useView.setState({ guideStep:step, l2Params: params, l2ParamsPreset: preset });
    return this.start({
      id: ++this.sequence, page: "workbench", phase: "open", context: describeRear("model", step),
      configId: configId(slots), link: route.link, model, resumeStep: step,
      tuning: readings(slots, params, step, "step"),
    });
  }

  /** Call on an actual ready Bike (or a failed load). Ignore stale mounts and LOD callbacks. */
  ready(id: number, bike: Bike): Failure | undefined {
    const next = this.pending;
    if (!next || next.id !== id || (!bike.frame && !bike.error)) return;
    this.pending = undefined;
    if (next.message) return;
    const slots = useView.getState().slotSelection;
    if (next.configId !== configId(slots) || !hasRear(bike))
      return unavailable("当前整车无法定位后拨，已保留整车视图。");
    const route = next.link && resolveRear(slots, next.link);
    if (route && !route.ok) return route;
    presentRear(bike, next.link?.returnTo.progress ?? 0, next.model);
  }

  /** Single exit for the primary action, close, Escape and browser Back. */
  back(): Result {
    if (!this.trip) return unavailable("已经返回。");
    const { event, work } = this.trip;
    this.trip = undefined;
    this.history?.close();
    cancelReplay();
    const live = useView.getState();
    const slots = live.slotSelection;
    const current = configId(slots);
    const route = event.link && resolveRear(slots, event.link);
    const failure = checkRear(slots) ?? (route && !route.ok ? route : undefined);
    const next: RearEvent = {
      ...event, id: ++this.sequence, phase: "return", page: work ? "workbench" : "model",
      configId: current, resumeStep: undefined, tuning: undefined,
    };
    if (!work) {
      enterModel();
      if (failure || current !== event.configId) {
        next.message = failure?.message ?? "配置已更改，已回到新配置的整车视图。";
        next.model = undefined;
      }
    } else if (failure || current !== event.configId) {
      // Slot changes win over old presets, even if the same partId still exists.
      navigate(work.guide ? 1 : 0);
      useView.setState({ selected: "", detail: "", l2Params: {}, spread: 0, spin: false });
      next.message = (failure?.message ?? "配置已更改，旧调校参数已清除。") +
        (work.guide ? "已返回指南列表。" : "已返回工作台。");
    } else {
      // Do not use patch() here: it merges presets and can overwrite manual limits.
      // The outgoing Bike is still subscribed until React commits. A focus bump
      // in mode 0 would be interpreted as Home and erase a free bench's selection.
      useView.setState(work);
      next.resumeStep = event.context.step ?? undefined;
      if (event.tuning)
        next.tuning = readings(slots, work.l2Params, event.context.step, event.tuning.event);
    }
    return this.show(next);
  }

  /** Ordinary mode changes (including emergency) must never be intercepted. */
  clear() {
    this.trip = this.pending = undefined;
    this.history?.close();
  }

  /** Optional for hosts without an existing history owner. No URL or user data is persisted. */
  bindBack(win: Window) {
    if (this.history) throw new Error("Back handler already installed");
    const h = win.history;
    const key = "rear-" + Math.random().toString(36).slice(2);
    let owned = false, closing = false;
    const pop = () => {
      closing = false;
      if (!owned) return;
      owned = false;
      if (this.active) this.back();
    };
    this.history = {
      busy: () => closing,
      open() {
        try {
          if (h.state?.bikeRear !== key) h.pushState({ bikeRear: key }, "");
          owned = true;
        } catch { owned = false; } // e.g. restricted file previews still have an explicit back action
      },
      close() {
        if (!owned) return;
        owned = false;
        if (h.state?.bikeRear !== key) return;
        closing = true;
        try { h.back(); } catch { closing = false; }
      },
    };
    win.addEventListener("popstate", pop);
    return () => {
      win.removeEventListener("popstate", pop);
      this.history = undefined;
    };
  }
}

import { create } from "zustand";
import {
  AssemblyResolver,
  defaultSelection,
  selectedVariants,
  SwappableSlotRegistry,
} from "./data/assembly";
import { L2SubsystemRegistry, type L2Params } from "./engine/subsystems";
import type { SystemId, TopicDefinition } from "./data/schema";
interface ViewState {
  mode: number;
  guide: string;
  topic: string;
  checklist: string;
  slotSelection: Record<string, string>;
  l2Params: L2Params;
  workTarget: boolean;
  selected: string;
  highlight: string[];
  filter: SystemId | "";
  explosion: number;
  bench: string;
  detail: string;
  spread: number;
  pressure: number;
  spin: boolean;
  focus: number;
  cameraId: string;
}
const initial: ViewState = {
  mode: 0,
  guide: "",
  topic: "",
  checklist: "",
  slotSelection: defaultSelection,
  l2Params: {},
  workTarget: false,
  selected: "frame_main",
  highlight: [],
  filter: "",
  explosion: 0,
  bench: "",
  detail: "",
  spread: 0,
  pressure: 0,
  spin: false,
  focus: 0,
  cameraId: "",
};
export const useView = create<ViewState>(() => initial);
export const patch = (v: Partial<ViewState>) => useView.setState(v);
export function locate(ids: string[], explosion?: number, workTarget = false) {
  patch({
    workTarget,
    highlight: ids,
    selected: ids[0],
    filter: "",
    bench: "",
    cameraId: ids[0],
    focus: useView.getState().focus + 1,
    ...(explosion !== undefined ? { explosion } : {}),
  });
}
export function home() {
  patch({ cameraId: "", focus: useView.getState().focus + 1 });
}
export function changeSlot(slotId: string, variantId: string) {
  const s = useView.getState();
  const selection = { ...s.slotSelection, [slotId]: variantId };
  const slot = SwappableSlotRegistry.find((v) => v.slotId === slotId);
  if (!slot?.variants.some((v) => v.variantId === variantId))
    throw new Error("未知槽位或变体 " + slotId + "/" + variantId);
  // The latest explicit choice wins. Revert an incompatible dependent to its default.
  for (const [i, variant] of selectedVariants(selection).entries()) {
    for (const [required, allowed] of Object.entries(variant.requires ?? {})) {
      if (allowed.includes(selection[required])) continue;
      if (required === slotId) {
        const dependent = SwappableSlotRegistry[i];
        selection[dependent.slotId] = dependent.defaultVariantId;
      } else selection[required] = allowed[0];
    }
  }
  const from = AssemblyResolver(s.slotSelection),
    to = AssemblyResolver(selection);
  const mapId = (id: string) => {
    const base = from.find((p) => p.partId === id)?.baseId;
    return to.find((p) => p.baseId === base)?.partId ?? "";
  };
  patch({
    slotSelection: selection,
    bench: "",
    detail: "",
    l2Params: {},
    pressure: 0,
    selected: mapId(s.selected) || to[0].partId,
    highlight: s.highlight.map(mapId).filter(Boolean),
    cameraId: mapId(s.cameraId),
    focus: s.focus + 1,
  });
}
export function selectDetail(id: string) {
  patch({ detail: id, cameraId: id, focus: useView.getState().focus + 1 });
}
export function openBench(id: string) {
  const def = L2SubsystemRegistry.find(
    (d) => d.id === id && d.availableWhen(useView.getState().slotSelection),
  );
  if (!def) return;
  patch({
    bench: id,
    detail: "",
    spread: 0,
    l2Params: Object.fromEntries(def.controls.map((c) => [c.key, c.initial])),
  });
  home();
}
/** Switch the sidebar to another top-level mode and clear every per-mode view. */
export function navigate(mode: number) {
  patch({
    mode,
    guide: "",
    topic: "",
    checklist: "",
    bench: "",
    highlight: [],
    filter: "",
    explosion: 0,
  });
  home();
}
/** Isolate a topic's system in the 3D view and highlight the parts it is about. */
export function focusTopic(topic: TopicDefinition) {
  const parts = AssemblyResolver(useView.getState().slotSelection);
  const ids = topic.focusPartIds.flatMap(
    (id) => parts.find((p) => p.baseId === id || p.partId === id)?.partId ?? [],
  );
  patch({
    topic: topic.topicId,
    bench: "",
    workTarget: false,
    filter: topic.systemId,
    highlight: ids,
    selected: ids[0] ?? parts[0].partId,
    explosion: 0,
    cameraId: "",
    focus: useView.getState().focus + 1,
  });
}
export function openGuide(guideId: string) {
  patch({ mode: 1, topic: "", guide: guideId });
}
export function openChecklist(checklistId: string) {
  patch({ mode: 2, topic: "", checklist: checklistId });
}

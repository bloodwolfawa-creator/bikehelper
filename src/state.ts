import { create } from "zustand";
import {
  AssemblyResolver,
  defaultSelection,
  selectedVariants,
  SwappableSlotRegistry,
} from "./data/assembly";
import { L2SubsystemRegistry, type L2Params } from "./engine/subsystems";
import type { RepairStep, SystemId, TopicDefinition } from "./data/schema";
import { neutral, savedBench } from "./rideTuning";
interface ViewState {
  mode: number;
  guide: string;
  guideStep: number;
  resumeGuide: boolean;
  topic: string;
  checklist: string;
  slotSelection: Record<string, string>;
  l2Params: L2Params;
  sagEnd: "fork" | "shock";
  sagCompression: number;
  fittingOverlay: boolean;
  cameraPreset?: RepairStep["cameraPreset"];
  l2ParamsPreset?: L2Params;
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
  guideStep: 0,
  resumeGuide: false,
  topic: "",
  checklist: "",
  slotSelection: defaultSelection,
  l2Params: {},
  sagEnd: "fork",
  sagCompression: 0,
  fittingOverlay: false,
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
export const patch = (v: Partial<ViewState>) => useView.setState(s => ({
  ...v,
  ...(v.guide!==undefined && v.guide!==s.guide && {guideStep:0,resumeGuide:false}),
  ...(v.l2ParamsPreset && { l2Params: { ...(v.l2Params ?? s.l2Params), ...v.l2ParamsPreset } }),
  ...(v.cameraPreset && { focus: s.focus + 1 }),
}));
export function locate(ids: string[], explosion?: number, workTarget = false) {
  patch({
    workTarget,
    cameraPreset: undefined,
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
  patch({ cameraPreset: undefined, cameraId: "", focus: useView.getState().focus + 1 });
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
    resumeGuide: false,
    l2ParamsPreset: undefined,
    cameraPreset: undefined,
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
  patch({ cameraPreset: undefined, detail: id, cameraId: id, focus: useView.getState().focus + 1 });
}
let benchVersion=0;
export function openBench(id: string, preset?: L2Params) {
  const def = L2SubsystemRegistry.find(
    (d) => d.id === id && d.availableWhen(useView.getState().slotSelection),
  );
  if (!def) return;
  const {guide,slotSelection}=useView.getState();
  const params=(guide||preset)&&slotSelection["bike.type"]!=="road"?Object.fromEntries(def.controls.map(c=>[c.key,c.initial])):
    {...neutral(def,slotSelection),...savedBench(id,slotSelection)};
  patch({
    bench: id,
    l2ParamsPreset: preset,
    detail: "",
    spread: 0,
    l2Params: {...params,_reset:--benchVersion},
  });
  home();
}
/** Switch the sidebar to another top-level mode and clear every per-mode view. */
export function navigate(mode: number) {
  patch({
    mode,
    fittingOverlay: false,
    sagEnd: "fork",
    sagCompression: 0,
    l2ParamsPreset: undefined,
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
  // A safety topic carries no L1 parts of its own, so isolating its system
  // would blank the bike; highlight the parts it talks about instead.
  const isolated = parts.some((p) => p.systemId === topic.systemId);
  patch({
    topic: topic.topicId,
    cameraPreset: undefined,
    bench: "",
    workTarget: false,
    filter: isolated ? topic.systemId : "",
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

import { create } from "zustand";
import { AssemblyResolver, hydraulic } from "./data/assembly";
import type { SystemId, TopicDefinition } from "./data/schema";
interface ViewState {
  mode: number;
  guide: string;
  topic: string;
  checklist: string;
  brake: string;
  workTarget: boolean;
  selected: string;
  highlight: string[];
  filter: SystemId | "";
  explosion: number;
  bench: string;
  detail: string;
  spread: number;
  pressure: number;
  offset: boolean;
  cut: boolean;
  spin: boolean;
  focus: number;
  cameraId: string;
}
const initial: ViewState = {
  mode: 0,
  guide: "",
  topic: "",
  checklist: "",
  brake: hydraulic,
  workTarget: false,
  selected: "frame_main",
  highlight: [],
  filter: "",
  explosion: 0,
  bench: "",
  detail: "",
  spread: 0,
  pressure: 0,
  offset: false,
  cut: false,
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
export function changeBrake(brake: string) {
  const s = useView.getState(),
    from = AssemblyResolver({ "slot.brakes": s.brake }),
    to = AssemblyResolver({ "slot.brakes": brake });
  const mapId = (id: string) =>
    to.find((p) => p.baseId === from.find((old) => old.partId === id)?.baseId)
      ?.partId ?? id;
  patch({
    brake,
    bench: "",
    detail: "",
    pressure: 0,
    selected: mapId(s.selected),
    highlight: s.highlight.map(mapId),
    cameraId: mapId(s.cameraId),
    focus: s.focus + 1,
  });
}
export function openBench(id: string) {
  patch({
    bench: id,
    detail: "",
    spread: 0,
    pressure: 0,
    cut: true,
    offset: false,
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
  patch({
    topic: topic.topicId,
    bench: "",
    workTarget: false,
    filter: topic.systemId,
    highlight: topic.focusPartIds,
    selected: topic.focusPartIds[0],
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

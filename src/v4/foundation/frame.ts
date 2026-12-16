import { Matrix4 } from "three";
import type { Adapters, CameraOwner, Interaction, Part, ResetScope } from "./contracts";
import { tolerance } from "./head";

export function orderParts(parts: readonly Part[]) {
  const byId = new Map(parts.map(p => [p.partId, p]));
  if (byId.size !== parts.length) throw new Error("Duplicate part");
  const order: string[] = [];
  const pending = new Set<string>();
  function visit(id: string) {
    if (order.includes(id)) return;
    if (pending.has(id)) throw new Error("Dependency cycle " + id);
    const p = byId.get(id);
    if (!p) throw new Error("Unresolved part " + id);
    pending.add(id);
    const { min, max } = p.visibleBox;
    if (![...min, ...max, ...p.axisLocal, ...p.pivotLocal, ...p.local, ...p.world, ...p.rest].every(Number.isFinite)
      || min.some((n, i) => n > max[i]) || Math.abs(Math.hypot(...p.axisLocal) - 1) > tolerance)
      throw new Error("Invalid anchor " + id);
    for (const mate of p.mates) {
      if (mate === id || !byId.get(mate)?.mates.includes(id)) throw new Error("Invalid mate " + mate);
    }
    if (p.parentId !== null) {
      visit(p.parentId);
      if (byId.get(p.parentId)!.space !== p.space) throw new Error("Cross-space parent " + id);
    }
    p.dependsOn.forEach(visit);
    pending.delete(id);
    order.push(id);
  }
  parts.forEach(p => visit(p.partId));
  return order;
}

function defaultCamera(frame: Interaction) {
  return frame.anchors.some(part => part.space !== "bike") ? "bench" : "auto";
}

/** A gesture borrows control. Neither reset action leaves the current mode.
 * On exit, the destination space owns the camera (a bench never uses fit). */
export function changeView(frame: Interaction,
  action: ResetScope | Exclude<CameraOwner, "auto"> | "exit"): Interaction {
  const { resumeCamera, ...next } = frame;
  const owner = frame.camera === "manual" ? resumeCamera : frame.camera;
  const dedicated = owner === "guide" || owner === "bench" ? owner : undefined;
  if (action === "manual") return { ...next, camera: "manual", resumeCamera: dedicated };
  if (action === "guide" || action === "bench") return { ...next, camera: action };
  const camera = action === "exit" ? defaultCamera(frame) : dedicated ?? defaultCamera(frame);
  if (action === "assembly") return { ...next, camera, progress: 0, level: "assembly", selectedId: null };
  return { ...next, camera };
}

/** E and X return local deltas. This is the only composition point. */
export function compose(frame: Interaction, adapters: Adapters = {}) {
  const { anchors, progress, order, selectedId } = frame;
  orderParts(anchors);
  const rank = new Map(order.map((id, i) => [id, i]));
  for (const { x, y, width, height } of [frame.safeArea, ...frame.occlusions]) {
    if (![x, y, width, height].every(Number.isFinite) || width <= 0 || height <= 0)
      throw new Error("Invalid canvas rectangle");
  }
  if (!Number.isFinite(progress) || progress < 0 || progress > 1 ||
      (selectedId !== null && !rank.has(selectedId)) || rank.size !== anchors.length ||
      order.length !== anchors.length || anchors.some(p => !rank.has(p.partId) ||
        [p.parentId, ...p.dependsOn].some(id => id !== null && rank.get(id)! >= rank.get(p.partId)!)))
    throw new Error("Invalid interaction");
  const byId = new Map(anchors.map(p => [p.partId, p]));
  const exploded = progress > 0 ? adapters.explode?.(frame) : undefined;
  const world = new Map<string, Matrix4>();
  const paused = new Set<string>();
  for (const id of order) {
    const parentId = byId.get(id)!.parentId;
    if (exploded?.has(id) || (parentId && paused.has(parentId))) paused.add(id);
  }
  const motion = adapters.motion?.(frame, paused);
  for (const offsets of [exploded, motion]) {
    offsets?.forEach((m, id) => {
      if (!byId.has(id) || !m.elements.every(Number.isFinite)) throw new Error("Invalid offset " + id);
    });
  }
  for (const id of order) {
    const p = byId.get(id)!;
    const pose = p.parentId ? world.get(p.parentId)!.clone() : new Matrix4();
    pose.multiply(new Matrix4().fromArray(p.rest));
    const delta = paused.has(id) ? exploded?.get(id) : motion?.get(id);
    if (delta) pose.multiply(delta);
    world.set(id, pose);
  }
  return { world, paused, camera: frame.camera === "auto" && defaultCamera(frame) === "auto"
    ? adapters.fit?.(frame, world) : undefined };
}

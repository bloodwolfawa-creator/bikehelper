import { Matrix4, Vector3 } from "three";
import { CROWN, FRONT_AXLE, HEAD } from "../../engine/frameDatums";
import type { Interaction, Part } from "../../v4/foundation/contracts";
import { steeringAxis, tolerance } from "../../v4/foundation/head";
import { brakeSupports, leverIds } from "./brakeSupports";
import { forkLimit, previewMm, sliders, stroke } from "../fork";

export interface FrontPose {
  angleDeg: number;
  compressionMm: number;
}
export interface FrontRequest extends FrontPose {
  /** True only after ALL static lines, including the combined lever meshes, are hidden. */
  linesHidden: boolean;
  /** Supply a matching key when keeping targets across an asynchronous swap. */
  forkVariant?: string;
}

export const previewDeg = 45;
const forks = new Map([
  ["suspension_fork", "air_suspension_120mm_boost"],
  ["fork_coil", "coil_fork_100mm"],
  ["fork_rigid_carbon", "rigid_carbon_fork"],
]);
const axis = new Vector3(...steeringAxis);
const crown = new Vector3(...CROWN);
const bottom = "g1.bottom";
const axle = new Vector3(...FRONT_AXLE);

function checkedJoint(p: Part | undefined, parent: string, point?: Vector3) {
  if (!p || p.space !== "bike" || p.parentId !== parent) return false;
  const basis = new Matrix4().fromArray(p.world);
  const pivot = new Vector3(...p.pivotLocal).applyMatrix4(basis);
  return Math.abs(basis.determinant() - 1) < tolerance &&
    new Vector3(...p.axisLocal).transformDirection(basis).distanceTo(axis) <= tolerance &&
    (point ? pivot.distanceTo(point) : pivot.sub(crown).cross(axis).length()) <= tolerance;
}

function local(p: Part, delta: Matrix4) {
  const world = new Matrix4().fromArray(p.world);
  return world.clone().invert().multiply(delta).multiply(world);
}

function wheelMount(anchors: readonly Part[], fork: Part) {
  const wheels = anchors.filter(p => p.assembly === "wheelset");
  if (!wheels.length) return null; // standalone head
  const mounts = wheels.filter(p => p.partId.endsWith("/front/mount"));
  const mount = mounts[0];
  if (mounts.length !== 1 || !mount.variantId ||
      mount.space !== "bike" || !mount.partId.startsWith(mount.variantId + "/wheel_front_") ||
      ![null, "frame_main", fork.partId, "g1.legL", "g1.legR"].includes(mount.parentId) ||
      new Vector3().fromArray(mount.world, 12).distanceTo(axle) > tolerance ||
      !wheels.some(p => p.partId + "/mount" === mount.partId && p.parentId === mount.partId))
    return false;
  return mount;
}

/** Evaluate only rest-space deltas. The caller supplies F1's actual paused set.
 * No rendering, mutation, force model, wheel spin or explode planning here. */
export function solveFront(frame: Interaction, paused: ReadonlySet<string>, input: FrontRequest) {
  const parts = new Map(frame.anchors.map(p => [p.partId, p]));
  const roots = frame.anchors.filter(p => forks.has(p.partId));
  const fork = roots[0];
  const spacer = parts.get(bottom);
  const offsets = new Map<string, Matrix4>();
  const limits: string[] = [];
  const configId = fork?.variantId ?? null;
  const result = (angleDeg = 0, compressionMm = 0, axleDelta = new Matrix4()) => ({
    configId, offsets, limits, actual: { angleDeg, compressionMm },
    target: { angleDeg: input.angleDeg, compressionMm: input.compressionMm },
    axleDelta, frontAxle: axle.clone().applyMatrix4(axleDelta).toArray(),
    modelReference: null, route: input.linesHidden === true ? "hidden" : "static-unverified",
  });
  const stop = (reason: string) => { limits.push(reason); return result(); };
  if (input.linesHidden !== true) return stop("static-lines");
  if (!Number.isFinite(input.angleDeg) || !Number.isFinite(input.compressionMm)) return stop("invalid-target");
  if (roots.length !== 1 || configId !== forks.get(fork.partId) ||
      (input.forkVariant !== undefined && input.forkVariant !== configId) ||
      !checkedJoint(fork, "frame_main", crown) || !spacer ||
      !checkedJoint(spacer, "headset_assembly") ||
      !checkedJoint(parts.get("headset_assembly"), "frame_main") ||
      !parts.has("frame_main") || !parts.has("stem") || parts.get("handlebar_grips")?.parentId !== "stem" ||
      new Vector3().fromArray(parts.get("frame_main")!.world,12).distanceTo(new Vector3(...HEAD)) > tolerance)
    return stop("head-anchors");
  const mount = wheelMount(frame.anchors, fork);
  if (mount === false) return stop("wheel-anchors");
  const supports = brakeSupports(parts, fork, mount);
  if (!supports) return stop("brake-anchors");
  // Include every descendant. X2 starts with seven screws before moving the stack.
  const group = new Set([fork.partId, bottom]);
  if (mount) group.add(mount.partId);
  for (const id of frame.order) {
    const p = parts.get(id)!;
    if (p.parentId && group.has(p.parentId)) group.add(id);
  }
  // Only a validated D2 lever may reuse the legacy combined-hose ID.
  if (!group.has("stem") || leverIds.some(id => group.has(id) && id !== supports.right))
    return stop("parent-mismatch");
  for (const id of group) {
    const part = parts.get(id);
    if (!part) continue;
    const parent = part.parentId && parts.get(part.parentId);
    const basis = parent ? new Matrix4().fromArray(parent.world) : new Matrix4();
    basis.multiply(new Matrix4().fromArray(part.rest));
    if (Math.abs(basis.determinant() - 1) > tolerance ||
        basis.elements.some((value, i) => Math.abs(value - part.world[i]) > tolerance))
      return stop("rest-mismatch");
  }
  if ([...group, ...supports.pause, "frame_main", "headset_assembly", "g1.lower"].some(id => paused.has(id)))
    return stop("front-disassembly");

  const angle = Math.max(-previewDeg, Math.min(previewDeg, input.angleDeg));
  if (angle !== input.angleDeg) limits.push("steer-preview");
  const blocked = forkLimit(fork, parts);
  const distance = blocked ? 0 : Math.max(0, Math.min(previewMm, input.compressionMm));
  if (blocked) limits.push(blocked);
  else if (distance !== input.compressionMm) limits.push("stroke-preview");

  const turn = new Matrix4();
  if (angle) {
    turn.makeTranslation(...CROWN)
      .multiply(new Matrix4().makeRotationAxis(axis, angle * Math.PI / 180))
      .multiply(new Matrix4().makeTranslation(-crown.x, -crown.y, -crown.z));
    for (const p of [fork, spacer]) offsets.set(p.partId, local(p, turn));
  }
  const travel = stroke(distance);
  if (distance) for (const id of sliders) offsets.set(id, local(parts.get(id)!, travel));

  const carrier = turn.clone().multiply(travel);
  if (mount) {
    // A1 supports detached mounts and I1 reparenting. Subtract inherited motion.
    if (mount.parentId === fork.partId) {
      if (distance) offsets.set(mount.partId, local(mount, travel));
    } else if (!mount.parentId || mount.parentId === "frame_main") {
      if (angle || distance) offsets.set(mount.partId, local(mount, carrier));
    }
  }
  return result(angle, distance, carrier);
}

export interface Playback {
  /** Fraction of each preview span allowed this frame, supplied by the host clock. */
  step: number;
  hold?: boolean;
  /** Drain to rest BEFORE starting X, swapping assets, or showing static lines. */
  park?: boolean;
}

/** Feed the preceding actual pose back. Never integrate transforms or store a second clock. */
export function advanceFront(frame: Interaction, paused: ReadonlySet<string>, input: FrontRequest,
  previous: FrontPose, control: Playback) {
  if (!(control.step >= 0 && control.step <= 1)) throw new RangeError("Invalid front step");
  const target = solveFront(frame, paused, input);
  if (!Number.isFinite(previous.angleDeg) || !Number.isFinite(previous.compressionMm))
    throw new RangeError("Invalid previous pose");
  if (target.limits.includes("invalid-target")) return { ...target, atRest:true };
  const approach = (from: number, to: number, span: number) => {
    if (control.park) to = 0;
    else if (control.hold) return from;
    const step = span * control.step;
    return Math.abs(to - from) <= step ? to : from + Math.sign(to - from) * step;
  };
  const pose = solveFront(frame, paused, { ...input,
    angleDeg: approach(previous.angleDeg, target.actual.angleDeg, previewDeg),
    compressionMm: approach(previous.compressionMm, target.actual.compressionMm, previewMm),
  });
  return { ...pose, target: target.target, limits: target.limits,
    atRest: pose.actual.angleDeg === 0 && pose.actual.compressionMm === 0 };
}

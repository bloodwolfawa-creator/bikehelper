import { Matrix4, Vector3 } from "three";
import { AXLE_Y, BB, CHAIN_Z, REAR_X } from "../../engine/frameDatums";
import { GUIDE, RD_ACROSS, RD_B, RD_B_AXIS, RD_P, TENSION, rdAlong } from "../../engine/bike";
import type { Interaction, Part } from "../../v4/foundation/contracts";
import { tolerance } from "../../v4/foundation/head";
import { FRONT, REAR } from "./solve";

type XYZ = readonly number[];
type Spec = readonly [parent: string, centre: XYZ, axis: XYZ];
const Z = [0, 0, 1];
const core: Record<string, Spec> = {
  bottom_bracket: ["frame_main", BB, Z],
  crankset_1x: ["bottom_bracket", BB, Z],
  pedals: ["crankset_1x", BB, Z], // inherits crank rotation exactly once
};
const cog: Spec = ["frame_main", [REAR_X, AXLE_Y, CHAIN_Z], Z];
const chain: Spec = ["frame_main", [BB[0], BB[1], CHAIN_Z], Z];
const rd = "rear_derailleur";
const cage = "cage_and_pulleys_group";
const groups: Record<string, Spec> = {
  b_knuckle_group: [rd, RD_B, RD_B_AXIS],
  parallelogram_group: [rd, rdAlong(0.5, 0), RD_ACROSS.toArray()],
  p_knuckle_clutch_group: [rd, RD_P, Z],
  [cage]: [rd, [(GUIDE[0] + TENSION[0]) / 2, (GUIDE[1] + TENSION[1]) / 2, CHAIN_Z], Z],
  guide_pulley_group: [cage, [...GUIDE, CHAIN_Z], Z],
  tension_pulley_group: [cage, [...TENSION, CHAIN_Z], Z],
};
const linked = new Set([...Object.keys(core), ...Object.keys(groups), "hanger_group",
  "cassette", "chain_1x", rd, "shifter_cable", "frame_main"]);

function near(a: XYZ, b: XYZ) {
  return a.length === b.length && a.every((x, i) => Math.abs(x - b[i]) <= tolerance);
}

/** I1 may hand X a draw root (including just one of the four chain
 * meshes). Resolve its owner from this frame, never from an array index. */
export function driveMember(frame: Interaction, ids: ReadonlySet<string>, id: string) {
  if (ids.has(id)) return true;
  const part = frame.anchors.find(a => a.partId === id);
  return part?.assembly === "drivetrain" && !!part.hostId && ids.has(part.hostId);
}

/** Only the unrotated B0 datum frames measured in the drive module are supported.
 * A centre alone does not prove the parent or the local basis. */
export function bind(frame: Interaction, paused: ReadonlySet<string>) {
  const byId = new Map(frame.anchors.map(p => [p.partId, p]));
  const blocked = [...paused].some(id => driveMember(frame, linked, id));
  const variant = frame.anchors.find(p =>
    (p.slotId === "slot.drivetrain_front" && p.variantId !== FRONT)
    || (p.slotId === "slot.drivetrain_rear" && p.variantId !== REAR));
  const matches = (id: string, [parent, centre, axis]: Spec, variantId = REAR) => {
    const part = byId.get(id), host = byId.get(parent);
    if (!part || !host || part.space !== "bike" || part.parentId !== parent
      || part.variantId !== variantId || !near(part.pivotLocal, [0, 0, 0])
      || !near(part.axisLocal, axis)) return false;
    const atRest = new Matrix4().fromArray(host.world).multiply(new Matrix4().fromArray(part.rest));
    return near(part.world, atRest.elements) && near(part.world,
      new Matrix4().makeTranslation(centre[0], centre[1], centre[2]).elements);
  };
  const crank = Object.entries(core).every(([id, spec]) => matches(id, spec, FRONT));
  const cassette = matches("cassette", cog);
  const root = matches(rd, ["frame_main", RD_B, RD_B_AXIS]);
  const split = root && Object.entries(groups).every(([id, spec]) => matches(id, spec));
  const loop = root && crank && cassette && matches("chain_1x", chain)
    && (split || !Object.keys(groups).some(id => byId.has(id)));
  return { blocked, variant, crank, cassette, split, loop, byId };
}

export type Binding = ReturnType<typeof bind>;

/** Convert a motion about a model-space pivot into the right factor of
 * Part.rest. Only for children of a stationary parent. */
export function localDelta(part: Part, displacement: Matrix4) {
  const w = new Matrix4().fromArray(part.world);
  return w.clone().invert().multiply(displacement).multiply(w);
}

export function about(p: Vector3, rotation: Matrix4) {
  return new Matrix4().makeTranslation(p).multiply(rotation)
    .multiply(new Matrix4().makeTranslation(-p.x, -p.y, -p.z));
}

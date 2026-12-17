import { Matrix4, Vector3 } from "three";
import { roadBar } from "../../data/road";
import { roadControls } from "../../assets/head/geometry/roadControls";
import { AXLE_Y, FRONT_X, HEAD, REAR_X } from "../../engine/frameDatums";
import type { Part } from "../../v4/foundation/contracts";
import type { Side } from "./state";

type XYZ = readonly [number, number, number];
const forks = new Map([
  ["air_suspension_120mm_boost", "suspension_fork"],
  ["coil_fork_100mm", "fork_coil"],
  ["rigid_carbon_fork", "fork_rigid_carbon"],
]);
const wheels = new Set(["wheelset_29_boost_ta_tube", "wheelset_275_qr_tube", "wheelset_29_boost_ta_tubeless"]);
const cable = "mechanical_disc_single_piston";
const near = (a: readonly number[], b: readonly number[]) =>
  a.length === b.length && a.every((n, i) => Math.abs(n - b[i]) <= 1e-6);

export interface Chain {
  body: string;
  tyre: string;
  rotor: string;
  lever: string;
  caliper: string;
  mechanical: boolean;
  host: string;
  affected: string[];
  blade: string;
  arm: string | null;
  inner: string;
  outer: string;
  innerGap: number;
  outerGap: number;
}

type Anchor = Part & { integrated?:boolean; rearFit?: string; role?: string; existingPartId?: string; wheel?: string; side?: string };
type Parts = ReadonlyMap<string, Anchor>;

/** The cockpit datum remains present on the Horst bike. Only the installed
 * rear casting can support its wheel and its caliper. Never silently fall
 * back to the datum when a casting is stale or duplicated. */
export function rearSupport(parts:Parts, wheel:string) {
  const frames = Array.from(parts.values()).filter(p => p.hostId === "frame_full_sus");
  if (!frames.length) return "frame_main";
  const frame = frames[0];
  if (frames.length !== 1 || frame.rearFit !== wheel || frame.parentId !== null ||
      frame.slotId !== "slot.rear_frame" || frame.variantId !== "full_sus_horst_29" ||
      frame.space !== "bike") return;
  return frame.partId;
}

/** Verify the active instance and relative rest frames, including the direction
 * of +Z. A business id alone is ambiguous for shared tyres and multi-unit arms. */
export function bindSide(parts: Parts, selection: Readonly<Record<string, string>>, side: Side):
    { chain: Chain } | { gap: string } {
  const w = selection["slot.wheelset"], b = selection["slot.brakes"];
  const mechanical = b === cable;
  if (!wheels.has(w)) return { gap: "slot.wheelset" };
  if (!mechanical && b !== "hydraulic_disc_2piston_pm") return { gap: "slot.brakes" };
  const front = side === "front", x = front ? FRONT_X : REAR_X;
  // The headset datum frame_main never supports the Horst swingarm.
  // Require one actual installation, both mounting links and the V4
  // relief geometry. Legacy / unknown combinations remain stationary.
  const host = front ? forks.get(selection["slot.fork"]) : rearSupport(parts,w);
  if(!front && selection["slot.rear_frame"] === "full_sus_horst_29" && host==="frame_main")
    return {gap:"slot.rear_frame"};
  const slot = front ? "slot.fork" : "slot.rear_frame";
  const support = host && parts.get(host);
  if (!host || !support || support.space !== "bike" || support.slotId !== slot ||
      support.variantId !== selection[slot]) return { gap: slot };

  const qr = w === "wheelset_275_qr_tube", sealed = w === "wheelset_29_boost_ta_tubeless";
  const hubId = "wheel_" + side + (qr ? "_275_qr" : "_rim_hub");
  const tireId = sealed ? "tires_tubeless" : "tires_tubes";
  const body = [w, hubId, side].join("/"), tyre = [w, tireId, side].join("/");
  const mount = body + "/mount", rotor = "brake_rotor_" + side;
  const caliper = (mechanical ? "brake_caliper_mechanical_" : "brake_caliper_") + side;
  const lever = (mechanical ? "brake_levers_mechanical" : "brake_levers_hoses") + (front ? "" : "/left");
  const centre: XYZ = [x, AXLE_Y, 0];
  const affected: string[] = [];
  function matches(id: string, parent: string, pivot: XYZ, role: string, axis?: XYZ) {
    const p = parts.get(id), ref = parts.get(parent);
    if (!p || !ref || p.space !== "bike" || ref.space !== "bike" || p.parentId !== parent ||
        p.role !== role) return false;
    if (axis) {
      if (p.side !== side || p.variantId !== b || p.slotId !== "slot.brakes" ||
          p.existingPartId !== id.split("/")[0]) return false;
    } else {
      const business = role === "tyre" || role === "cap" ? tireId : hubId;
      if (p.wheel !== side || p.variantId !== w || p.slotId !== "slot.wheelset" ||
          p.existingPartId !== business) return false;
    }
    const world = new Matrix4().fromArray(ref.world).multiply(new Matrix4().fromArray(p.rest));
    return near(p.pivotLocal, [0, 0, 0]) && near(p.axisLocal, axis ?? (role === "cap" ? [0, -1, 0] : [0, 0, 1])) &&
      near(p.world, world.elements) && near(p.world, new Matrix4().makeTranslation(...pivot).elements);
  }
  const roles = ["mount", "body", "tyre", "axle"];
  if (qr) roles.push("nut", "springL", "springR");
  if (sealed) roles.push("cap");
  for (const role of roles) {
    const id = role === "body" ? body : role === "tyre" ? tyre : body + "/" + role;
    const parent = role === "mount" ? host : role === "tyre" || role === "cap" ? body : mount;
    if (!matches(id, parent, centre, role)) return { gap: id };
    affected.push(id);
  }
  // Brake geometry. These are unscaled scene coordinates, not vehicle
  // dimensions. Check both sides separately, even for shared business IDs.
  const z: XYZ = [0, 0, 1];
  if (!matches(rotor, body, centre, "rotor", z)) return { gap: rotor };
  const lower = host === "suspension_fork" || (host === "fork_coil" && parts.has("g1.legL")) ? "g1.legL" : host;
  const supportId = front && parts.get(caliper)?.parentId === mount ? mount : lower;
  if (supportId === "g1.legL" && parts.get(supportId)?.parentId !== host) return { gap: supportId };
  if (!matches(caliper, supportId, [x - 0.115, AXLE_Y + 0.14, -0.116], "caliper", z)) return { gap: caliper };
  const sign = front ? 1 : -1;
  const road = selection["bike.type"]==="road" && !mechanical ? roadControls(sign,roadBar(selection)) : null;
  const tangent = road?.tangent ?? new Vector3(-0.025, 0.008, sign * 0.063).normalize().toArray();
  if (!!parts.get(lever)?.integrated !== !!road ||
      !matches(lever,"handlebar_grips",road?.band ?? [0.84, HEAD[1] + 0.236, sign * 0.425],"lever",tangent))
    return { gap: lever };
  const blade = lever + "/blade";
  if (!matches(blade,lever,road?.blade ?? [0.933, HEAD[1] + 0.232, sign * 0.415],"blade",road?z:[0, 1, 0]))
    return { gap: blade };

  // The logical caliper mount is not the contact point. Use D2's annular
  // track and the two measured lining faces. Never use the carrier's AABB.
  const radius = front ? 0.211 : 0.188, azimuth = front ? -0.28 : -0.84;
  const shoe = (depth: number): XYZ => [x + (0.021 - radius) * Math.cos(azimuth),
    AXLE_Y + (0.021 - radius) * Math.sin(azimuth), depth];
  const outer = caliper + "/outer", inner = caliper + "/inner";
  const arm = mechanical ? caliper + "/arm" : null;
  if (!matches(outer, caliper, shoe(-0.0978), "outer", z)) return { gap: outer };
  if (!matches(inner, caliper, shoe(-0.0851), "inner", z)) return { gap: inner };
  if (arm && !matches(arm, caliper, shoe(-0.138), "arm", z)) return { gap: arm };
  const outerGap = -0.092 - parts.get(outer)!.visibleBox.max[2];
  const innerGap = parts.get(inner)!.visibleBox.min[2] - (-0.088);
  if (!near([outerGap, innerGap], [0.0023, 0.0012])) return { gap: caliper + "/clearance" };

  for (const p of parts.values()) {
    if (p.slotId === "slot.brakes" && p.side === side && p.variantId === b) affected.push(p.partId);
  }
  return { chain: { body, tyre, rotor, lever, caliper, mechanical, host, affected,
    blade, arm, inner, outer, innerGap, outerGap } };
}

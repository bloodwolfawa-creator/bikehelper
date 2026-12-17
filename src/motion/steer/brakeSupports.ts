import { Matrix4, Vector3 } from "three";
import { roadControls } from "../../assets/head/geometry/roadControls";
import { AXLE_Y, FRONT_X, HEAD, REAR_X } from "../../engine/frameDatums";
import type { Part } from "../../v4/foundation/contracts";
import { tolerance } from "../../v4/foundation/head";
import { rearSupport } from "../brake/bind";

type Anchor = Part & { barWidth?:number; integrated?:boolean; role?: string; existingPartId?: string; side?: string; wheel?: string };
type Parts = ReadonlyMap<string, Anchor>;
export const leverIds = ["brake_levers_hoses", "brake_levers_mechanical"] as const;
const calipers = ["brake_caliper_front", "brake_caliper_mechanical_front"];
const legacyPause = [...leverIds, ...calipers, "brake_rotor_front"];
const z = [0, 0, 1];

function at(p: Anchor, x: number, y: number, depth: number, axis: number[]) {
  const expected = new Matrix4().makeTranslation(x, y, depth).elements;
  return p.world.every((v,i) => Math.abs(v - expected[i]) <= tolerance) &&
    p.axisLocal.every((v,i) => Math.abs(v - axis[i]) <= tolerance) &&
    Math.hypot(...p.pivotLocal) <= tolerance;
}

function attached(p: Anchor, parent: Anchor, mate = true) {
  const rest = new Matrix4().fromArray(parent.world).multiply(new Matrix4().fromArray(p.rest));
  return p.parentId === parent.partId && p.dependsOn.includes(parent.partId) &&
    (!mate || (p.mates.includes(parent.partId) && parent.mates.includes(p.partId))) &&
    rest.elements.every((v,i) => Math.abs(v - p.world[i]) <= tolerance);
}

/** F1/G2 legacy lines are static. D2 splits both lever roots from two fixed
 * guide meshes. Validate the carriers, never infer a moving hose from a name.
 * Wheel phase and brake actuation belong exclusively to motion/brake. */
export function brakeSupports(parts: Parts, fork: Part, mount: Part | null) {
  const brakes = [...parts.values()].filter(p => p.slotId === "slot.brakes" || p.assembly === "braking");
  const split = brakes.some(p => p.side !== undefined || p.partId.includes("/"));
  if (!split) {
    // Original head or the old two-anchor preview. A detached caliper cannot
    // move independently from the non-spinning mount in that interface.
    if (brakes.some(p => !legacyPause.includes(p.partId))) return null;
    const rotor = parts.get("brake_rotor_front");
    if (rotor && rotor.parentId + "/mount" !== mount?.partId) return null;
    if (calipers.some(id => parts.has(id) && (!mount || parts.get(id)!.parentId !== mount.partId))) return null;
    return { right: null, pause: legacyPause };
  }

  const variant = parts.get("brake_rotor_front")?.variantId;
  const cable = variant === "mechanical_disc_single_piston";
  if (!mount || !mount.variantId || (!cable && variant !== "hydraulic_disc_2piston_pm")) return null;
  const lever = leverIds[cable ? 1 : 0];
  // I1 r3 retains an inactive G2 placeholder and qualifies the right lever.
  // The steering frame removes the placeholder and keeps the D2 ID unchanged.
  const r3 = parts.has(lever + "/right");
  const right = r3 ? lever + "/right" : lever;
  const placeholder = r3 ? parts.get(lever) : undefined;
  if (r3 && (!placeholder || placeholder.role !== undefined || placeholder.parentId !== "frame_main" ||
      placeholder.variantId !== variant)) return null;
  const d2 = brakes.filter(p => p !== placeholder);
  if (d2.length !== (cable ? 38 : 34)) return null;
  const pause: string[] = [...leverIds];
  const wheel = mount.variantId;
  const qr = wheel === "wheelset_275_qr_tube";
  if (!qr && wheel !== "wheelset_29_boost_ta_tube" && wheel !== "wheelset_29_boost_ta_tubeless") return null;

  for (const side of ["front", "rear"] as const) {
    const front = side === "front", sign = front ? 1 : -1;
    const x = front ? FRONT_X : REAR_X;
    const hub = "wheel_" + side + (qr ? "_275_qr" : "_rim_hub");
    const body = wheel + "/" + hub + "/" + side;
    // A Horst bike retains frame_main as a head datum only.
    const host = front ? fork.partId : rearSupport(parts,wheel);
    if (!host) return null;
    const pivot = parts.get(body + "/mount"), rim = parts.get(body);
    if (!pivot || !rim || !parts.has(host) || !attached(pivot, parts.get(host)!) || !attached(rim, pivot, false)) return null;
    for (const p of [pivot, rim]) {
      if (p.wheel !== side || p.variantId !== wheel || p.existingPartId !== hub ||
          p.role !== (p === pivot ? "mount" : "body") || !at(p, x, AXLE_Y, 0, z)) return null;
    }
    const sealed = wheel === "wheelset_29_boost_ta_tubeless";
    const tyreId = sealed ? "tires_tubeless" : "tires_tubes";
    const tyre = parts.get(wheel + "/" + tyreId + "/" + side);
    const spindle = parts.get(body + "/axle");
    if (!tyre || tyre.role !== "tyre" || !attached(tyre, rim) ||
        !spindle || spindle.role !== "axle" || !attached(spindle, pivot, false)) return null;
    for (const p of [tyre, spindle]) {
      if (p.variantId !== wheel || p.wheel !== side || !at(p, x, AXLE_Y, 0, z)) return null;
    }
    const base = front ? lever : lever + "/left";
    const handle = front ? right : base;
    const caliper = "brake_caliper_" + (cable ? "mechanical_" : "") + side;
    const rotor = "brake_rotor_" + side;
    const lower = front && (host === "suspension_fork" || (host === "fork_coil" && parts.has("g1.legL"))) ? "g1.legL" : host;
    const support = front && parts.get(caliper)?.parentId === pivot.partId ? pivot.partId : lower;
    if (support === "g1.legL" && parts.get(support)?.parentId !== host) return null;

    function matches(id: string, role: string, parentId: string | null) {
      const p = parts.get(id);
      if (!p || p.space !== "bike" || p.slotId !== "slot.brakes" || p.assembly !== "braking" ||
          p.variantId !== variant || p.role !== role || p.side !== side ||
          p.existingPartId !== id.split("/")[0]) return false;
      if (parentId === null) return p.parentId === null;
      const parent = parts.get(parentId);
      return !!parent && attached(p, parent);
    }
    const road = !cable && parts.get(handle)?.integrated ? roadControls(sign,parts.get("handlebar_grips")?.barWidth) : null;
    const tangent = road?.tangent ?? new Vector3(-.025, .008, sign * .063).normalize().toArray();
    const [hx,hy,hz] = road?.band ?? [.84,HEAD[1]+.236,sign*.425];
    if (!matches(handle, "lever", "handlebar_grips") ||
        !at(parts.get(handle)!,hx,hy,hz,tangent) ||
        !matches(base + "/start", "start", handle) ||
        !matches(base + "/blade", "blade", handle) ||
        !matches(base + "/out", cable ? "barrel" : "master", handle) ||
        !matches(base + "/guide", "guide", null) ||
        !matches(caliper, "caliper", support) ||
        !at(parts.get(caliper)!, x - .115, AXLE_Y + .14, -.116, z) ||
        !matches(rotor, "rotor", body) || !at(parts.get(rotor)!, x, AXLE_Y, 0, z)) return null;
    const children = cable ? ["inner","outer","end","arm","stop","adjuster"] : ["inner","outer","end","union"];
    for (const role of children) if (!matches(caliper + "/" + role, role, caliper)) return null;
    for (let i = 0; i < 6; i++) if (!matches(rotor + "/bolt-" + i, "bolt", rotor)) return null;
    if (front) pause.push(base + "/guide");
  }
  return { right, pause };
}

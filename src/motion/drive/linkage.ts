import { Matrix4, Vector3 } from "three";
import {
  GUIDE, RD_ACROSS, RD_B, RD_B_AXIS, RD_CHAIN_PLANE_Z, RD_LINK_LEN,
  RD_LINK_UP, TENSION, rdAlong,
} from "../../engine/bike";
import { about, localDelta, type Binding } from "./anchors";
import { PULLEY, RING, type ShiftPose } from "./solve";

const b = new Vector3(...RD_B);
const axis = new Vector3(...RD_B_AXIS);
const pin = new Vector3(...rdAlong(0, 0));
const link = RD_LINK_UP.clone().multiplyScalar(RD_LINK_LEN);

/** Reconstruct the tuner's solved rigid transforms. No second limit or
 * gap solver. B0 uses the inboard face. A1.1 supplies its centre plane. */
export function linkage({ bAngle, swing }: Pick<ShiftPose, "bAngle" | "swing">,
  plane = RD_CHAIN_PLANE_Z) {
  const base = about(b, new Matrix4().makeRotationAxis(axis, bAngle));
  const turn = new Matrix4().makeRotationAxis(RD_ACROSS, swing);
  const links = base.clone().multiply(about(pin, turn));
  const travel = link.clone().applyMatrix4(turn).sub(link);
  const lower = base.clone().multiply(new Matrix4().makeTranslation(travel));
  const centre = (xy: [number, number]) =>
    new Vector3(...xy, plane).applyMatrix4(lower);
  return { bAngle, base, links, lower, guide: centre(GUIDE), tension: centre(TENSION) };
}

export function addDerailleur(out: Map<string, Matrix4>, binding: Binding,
  joint: ReturnType<typeof linkage>, crankRad: number) {
  const put = (id: string, movement: Matrix4) =>
    out.set(id, localDelta(binding.byId.get(id)!, movement));
  put("b_knuckle_group", joint.base);
  put("parallelogram_group", joint.links);
  put("p_knuckle_clutch_group", joint.lower);
  put("cage_and_pulleys_group", joint.lower);
  // Both pulleys inherit the cage's transform, spin on their own axes,
  // and turn opposite ways along the S bend. Never rotate the hanger.
  const pulley = crankRad * RING / PULLEY;
  out.set("guide_pulley_group", new Matrix4().makeRotationZ(-pulley));
  out.set("tension_pulley_group", new Matrix4().makeRotationZ(pulley));
}

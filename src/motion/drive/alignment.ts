import { Matrix4, Vector3 } from "three";
import { RD_COG_TIP, RD_PULLEY_TIP } from "../../engine/bike";
import { mm } from "../../engine/frameDatums";
import { linkage } from "./linkage";
import { cage, lower, upper, singleWheel, type Profile } from "./geometry";
import { PULLEY, type ShiftPose } from "./solve";

/** The tuner owns limits, actual index and B-gap. Fit its two constraints
 * to A1.1 instead of translating the cage or reusing the B0 pulley face.
 * B-gap is evaluated on 51T, even when the actual gear is smaller. */
export function align(p: Profile, pose: ShiftPose, gapMm: number) {
  const stack = p.cogs;
  const i = stack.length - 1 - pose.index;
  if (i < 0 || i > stack.length - 1) return null;
  const a = stack[Math.floor(i)].centre[2], b = stack[Math.ceil(i)].centre[2];
  const targetZ = a + (b - a) * (i - Math.floor(i));
  const [x, y, z] = stack[0].centre;
  const radius = RD_COG_TIP + RD_PULLEY_TIP + mm(gapMm);
  const h = 1e-6, eps = 1e-9;
  const upperAt = (bAngle: number, swing: number) => linkage({ bAngle, swing }, p.plane).guide;
  const gap = (v: Vector3) => Math.hypot(v.x - x, v.y - y) - radius;
  let bAngle = pose.bAngle, swing = 0;
  // Small change of datum. Newton iteration from the frozen solution.
  for (let k = 0; k < 6; k++) {
    const q = upperAt(bAngle, swing);
    const r = gap(q), dz = q.z - z;
    if (Math.max(Math.abs(r), Math.abs(dz)) < eps) break;
    const qb = upperAt(bAngle + h, swing), qs = upperAt(bAngle, swing + h);
    const rb = (gap(qb) - r) / h, rs = (gap(qs) - r) / h;
    const zb = (qb.z - q.z) / h, zs = (qs.z - q.z) / h;
    const det = rb * zs - rs * zb;
    if (Math.abs(det) < eps) return null;
    bAngle += (rs * dz - zs * r) / det;
    swing += (zb * r - rb * dz) / det;
  }
  const big = upperAt(bAngle, swing);
  if (!(Math.abs(gap(big)) < eps && Math.abs(big.z - z) < eps)) return null;
  swing = pose.swing;
  for (let k = 0; k < 6; k++) {
    const q = upperAt(bAngle, swing);
    const dz = q.z - targetZ;
    if (Math.abs(dz) < eps) return { bAngle, swing, targetZ };
    const slope = (upperAt(bAngle, swing + h).z - q.z) / h;
    if (Math.abs(slope) < eps) return null;
    swing -= dz / slope;
  }
  return null;
}

/** Right factors for original local matrices, keyed by A1.1 joint id.
 * The cage's origin and swing pivot are distinct. Rigid translation of
 * the P joint carries both; no unsupported spring deflection is inferred. */
export function jointDeltas(p: Profile, carrier: ReturnType<typeof linkage> | null,
  crankRad: number, second?: {angle:number; pulleyPhase: ReadonlyMap<string,number>}) {
  const deltas = new Map<string, Matrix4>();
  if (carrier) {
    const put = (id: string, movement: Matrix4) => {
      const origin = new Vector3().fromArray(p.joints.get(id)!.origin);
      const rest = new Matrix4().makeTranslation(origin);
      deltas.set(id, rest.clone().invert().multiply(movement).multiply(rest));
    };
    put("b_knuckle_group", carrier.base);
    // The mount maps local +Z to the opposite of RD_B_AXIS. Cancel
    // the parent rotation so the main screw stays fixed on the hanger.
    deltas.set("drive.mount.bolt", new Matrix4().makeRotationZ(carrier.bAngle));
    put("parallelogram_group", carrier.links);
    put("p_knuckle_clutch_group", carrier.lower);
    const pivot = new Vector3().fromArray(p.joints.get(cage)!.pivot);
    const turn = second && new Matrix4().makeTranslation(pivot)
      .multiply(new Matrix4().makeRotationZ(second.angle))
      .multiply(new Matrix4().makeTranslation(pivot.negate()));
    put(cage, turn ? carrier.lower.clone().multiply(turn) : carrier.lower);
  }
  const radians = crankRad * p.ring / PULLEY;
  for (const id of p.single ? [singleWheel] : [upper, lower]) {
    const axis = new Vector3().fromArray(p.joints.get(id)!.axis);
    deltas.set(id, new Matrix4().makeRotationAxis(axis, (id === upper ? -radians : radians) + (second?.pulleyPhase.get(id) ?? 0)));
  }
  return deltas;
}

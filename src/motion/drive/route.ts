import { Matrix4, Vector3 } from "three";
import { pinPositions } from "../../engine/chain";
import { CHAIN_PITCH } from "../../engine/frameDatums";
import { circles, type Profile } from "./geometry";
import type { linkage } from "./linkage";
import { sampleLoop, samplePins, type XY } from "./loop";
import { PULLEY } from "./solve";

type JointPose = ReturnType<typeof linkage>;
type Plane = { z: number; normal: Vector3 };
type Route = { path: XY[]; planes?: Plane[] };

/** Only settled cogs with a closed loop. No interpolated shift ramps.
 * Reuse F1R1's tangent/wrap solver, then lift the runs to the measured
 * cog and moving guide planes. Reject incomplete or full-wrap solutions. */
export function route(p: Profile, joint: JointPose | null, index: number): Route | null {
  if (!joint) return { path: p.pins };
  if (!Number.isInteger(index)) return null;
  const cog = p.cogs[p.speeds - 1 - index];
  const xy = (q: Vector3): XY => [q.x, q.y];
  const wheels = circles(p.ring, cog.teeth, cog.centre.slice(0, 2) as XY,
    xy(joint.tension), xy(joint.guide));
  const path = pinPositions(wheels, CHAIN_PITCH);
  if (path.length !== p.pins.length) return null;
  const z = new Vector3(0, 0, 1);
  const tilted = z.clone().transformDirection(joint.lower);
  const centres = [new Vector3().fromArray(cog.centre),
    new Vector3(...wheels[1].c, p.plane), joint.tension, joint.guide];
  const planes: Plane[] = new Array(path.length);
  const contacts: number[] = [];
  for (const [k, wheel] of wheels.entries()) {
    const centre = centres[k], normal = k < 2 ? z : tilted;
    let count = 0;
    for (const [i, [x, y]] of path.entries()) {
      const dx = x - centre.x, dy = y - centre.y;
      if (Math.abs(Math.hypot(dx, dy) - wheel.r) > 1e-7) continue;
      if (planes[i]) return null;
      planes[i] = { z: centre.z - (dx * normal.x + dy * normal.y) / normal.z, normal };
      contacts.push(i);
      count++;
    }
    if (!count || count >= [cog.teeth, p.ring, PULLEY, PULLEY][k]) return null;
  }
  contacts.sort((a, b) => a - b);
  const n = path.length;
  for (let k = 0; k < contacts.length; k++) {
    const start = contacts[k], end = contacts[(k + 1) % contacts.length];
    const span = (end - start + n) % n;
    for (let j = 1; j < span; j++) {
      const f = j / span, a = planes[start], b = planes[end];
      planes[(start + j) % n] = { z: a.z + (b.z - a.z) * f,
        normal: a.normal.clone().lerp(b.normal, f).normalize() };
    }
  }
  return { path, planes };
}

/** Orient the paired plates along their two pins. One rigid transform
 * per pair preserves the manufactured plate spacing. */
export function travel(p: Profile, r: Route, links: number) {
  const { planes } = r;
  const n = r.path.length;
  if (!planes) return { ...sampleLoop(r.path, links, p.pins), heights: Array(n).fill(p.plane) as number[] };
  // A lateral route supplies the full basis. Avoid building a planar pose
  // (including two extra transforms per plate) only to overwrite it.
  const result = samplePins(r.path, links, p.pins);
  const outer: Matrix4[]=[],inner: Matrix4[]=[],rollers: Matrix4[]=[];
  const shift = Math.floor(result.phase), f = result.phase - shift;
  const normals: Vector3[] = [];
  const points = result.pins.map(([x, y], i) => {
    const a = planes[(i + shift) % n], b = planes[(i + shift + 1) % n];
    normals.push(a.normal.clone().lerp(b.normal, f).normalize());
    return new Vector3(x, y, a.z + (b.z - a.z) * f);
  });
  const along = new Vector3(), side = new Vector3(), up = new Vector3();
  const at = new Vector3(), rot = new Matrix4(), before = new Matrix4();
  const z = new Vector3(0, 0, 1);
  for (let i = 0; i < n; ++i) {
    const j = (i + 1) % n;
    const [x, y] = p.pins[i], [u, v] = p.pins[j];
    const roller = new Matrix4();
    rollers.push(roller);
    // Rollers and pins share the same delta. Their axis tracks the wheel.
    const axis = normals[i];
    side.crossVectors(z, axis);
    if (side.lengthSq() > 1e-20) {
      rot.makeRotationAxis(side.normalize(), Math.acos(Math.min(1, axis.z)));
      roller.makeTranslation(points[i]).multiply(rot).multiply(before.makeTranslation(-x, -y, -p.plane));
    } else roller.makeTranslation(points[i].x - x, points[i].y - y, points[i].z - p.plane);
    along.subVectors(points[j], points[i]).normalize();
    up.addVectors(normals[i], normals[j]);
    side.crossVectors(up, along).normalize();
    rot.makeBasis(along, side, up.crossVectors(along, side));
    at.addVectors(points[i], points[j]).multiplyScalar(.5);
    const plate = new Matrix4();
    (i%2 ? outer : inner).push(plate,plate);
    plate.makeTranslation(at).multiply(rot).multiply(before.makeRotationZ(-Math.atan2(v-y, u-x)))
      .multiply(before.makeTranslation(-(x+u)/2, -(y+v)/2, -p.plane));
  }
  return { ...result, deltas: [outer,inner,rollers,rollers] as const, heights: points.map(q => q.z) };
}

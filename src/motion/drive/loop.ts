import { Matrix4, Vector3 } from "three";
import { GUIDE, TENSION } from "../../engine/bike";
import { pinPositions } from "../../engine/chain";
import { AXLE_Y, BB, CHAIN_PITCH, REAR_X, pitchRadius } from "../../engine/frameDatums";
import { GEARS, LAST_GEAR } from "../../engine/simulators/drivetrainTuner";
import { PULLEY, RING } from "./solve";

export type XY = [number, number];
function path(guide: XY, tension: XY) {
  return pinPositions([
    { c: [REAR_X, AXLE_Y], r: pitchRadius(GEARS[LAST_GEAR]), dir: -1 },
    { c: [BB[0], BB[1]], r: pitchRadius(RING), dir: -1 },
    { c: tension, r: pitchRadius(PULLEY), dir: -1 },
    { c: guide, r: pitchRadius(PULLEY), dir: 1 },
  ], CHAIN_PITCH);
}

const rest = path(GUIDE, TENSION);
const n = rest.length;
export const effectivePitch = rest.reduce((sum, [x, y], i) => {
  const next = rest[(i + 1) % n];
  return sum + Math.hypot(x - next[0], y - next[1]);
}, 0) / n;

export function loopAt(joint?: { guide: Vector3; tension: Vector3 }) {
  if (!joint) return rest;
  const { guide: g, tension: t } = joint;
  const pins = path([g.x, g.y], [t.x, t.y]);
  // B0 has exactly 130 instances per mesh. Do not stretch a 128/132/134
  // pin solution over the old links, truncate it or replace its geometry.
  return pins.length === n ? pins : null;
}

// Periodic cubic interpolation through the solved pins, including the seam.
// Integer phases coincide with pinPositions, also when rewinding through 0.
function at(pins: XY[], u: number): XY {
  const n = pins.length;
  const i = Math.floor(u), f = u - i;
  const a = pins[(i + n - 1) % n], b = pins[i % n];
  const c = pins[(i + 1) % n], d = pins[(i + 2) % n];
  const value = (k: number) => b[k] + 0.5 * f * (c[k] - a[k] + f *
    (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k] + f * (3 * (b[k] - c[k]) + d[k] - a[k])));
  return [value(0), value(1)];
}

/** Absolute deltas against the baked instance matrices, not the previous
 * frame. I1 alone applies them. No change to the frozen Z offsets or IDs. */
export function sampleLoop(pathPins: XY[], links: number, reference = rest) {
  const n = reference.length;
  if (pathPins.length !== n) throw Error("Drive path and instance count differ");
  const phase = ((links % n) + n) % n;
  const pins = pathPins.map((_, i) => at(pathPins, i + phase));
  const rollers: Matrix4[] = [], inner: Matrix4[] = [], outer: Matrix4[] = [];
  for (let i = 0; i < n; ++i) {
    const j = (i + 1) % n;
    const [x, y] = pins[i], [u, v] = pins[j];
    const [a, b] = reference[i], [c, d] = reference[j];
    rollers.push(new Matrix4().makeTranslation(x - a, y - b, 0));
    const angle = Math.atan2(v - y, u - x) - Math.atan2(d - b, c - a);
    const delta = new Matrix4().makeTranslation((x + u) / 2, (y + v) / 2, 0)
      .multiply(new Matrix4().makeRotationZ(angle))
      .multiply(new Matrix4().makeTranslation(-(a + c) / 2, -(b + d) / 2, 0));
    const pair = i % 2 ? outer : inner;
    pair.push(delta, delta);
  }
  return { phase, pins, deltas: [outer, inner, rollers, rollers] as const };
}

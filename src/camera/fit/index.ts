import { Box3, Matrix4, Vector3 } from "three";
import type { Adapters, Interaction, Rect } from "../../v4/foundation/contracts";
import type { Vec3 } from "../../data/schema";

export interface Lens {
  /** Full CSS canvas, even when safeArea is offset or smaller. Vertical FOV in degrees. */
  width: number;
  height: number;
  fov: number;
  direction?: Vec3;
  near?: number;
  far?: number;
  margin?: number;
}

const right = (r: Rect) => r.x + r.width;
const bottom = (r: Rect) => r.y + r.height;

// A valid layout can temporarily leave no room for the current subject.
// Keep invalid lenses, malformed geometry and missing anchors fatal.
export class NoFitSpace extends RangeError {}

function intersect(a: Rect, b: Rect) {
  const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y);
  return { x, y, width: Math.min(right(a), right(b)) - x, height: Math.min(bottom(a), bottom(b)) - y };
}

/** The largest unobstructed rectangle has x edges on a blocker or canvas edge.
 * Pick a region independently of progress so adjacent frames cannot flip sides. */
export function clearArea({ safeArea, occlusions }: Pick<Interaction, "safeArea" | "occlusions">, lens: Lens) {
  const area = intersect(safeArea, { x: 0, y: 0, width: lens.width, height: lens.height });
  if (!(area.width > 0 && area.height > 0)) throw new NoFitSpace("No visible canvas");
  const blocks = occlusions.map(r => intersect(area, r)).filter(r => r.width > 0 && r.height > 0)
    .sort((a, b) => a.y - b.y);
  const xs = [...new Set([area.x, right(area), ...blocks.flatMap(b => [b.x, right(b)])])];
  const pad = lens.margin ?? Math.max(12, Math.min(lens.width, lens.height) * 0.04);
  if (!(pad >= 0)) throw new RangeError("Invalid framing margin");
  let best: Rect | undefined;
  let score = 0;
  for (const x of xs) for (const end of xs) {
    const width = end - x - 2 * pad;
    if (width <= 0) continue;
    let y = area.y;
    const gap = (to: number) => {
      const height = to - y - 2 * pad;
      if (width * height > score) {
        score = width * height;
        best = { x: x + pad, y: y + pad, width, height };
      }
    };
    for (const b of blocks) {
      if (b.x >= end || right(b) <= x) continue;
      gap(b.y);
      y = Math.max(y, bottom(b));
    }
    gap(bottom(area));
  }
  if (!best) throw new NoFitSpace("No visible canvas with margin");
  return best;
}

export function corners(box: Box3, delta?: Matrix4) {
  const points: Vector3[] = [];
  if (box.isEmpty()) return points;
  for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y])
    for (const z of [box.min.z, box.max.z]) {
      const point = new Vector3(x, y, z);
      points.push(delta ? point.applyMatrix4(delta) : point);
    }
  return points;
}

/** One exact perspective solve. For every point in camera basis,
 * left*(D-z) <= x-tx <= right*(D-z). Intersect the intervals for tx
 * and ty at the smallest feasible distance D. No frame-rate dependent lerp. */
export function fitPoints(points: readonly Vector3[], rect: Rect, lens: Lens,
  pin?: { reference: Vector3; eyeAtRest: Vector3 }) {
  const { width, height, fov, near = 0.02, far = Infinity, direction = [0.32, 0.15, 1] } = lens;
  const z = new Vector3(...direction).normalize();
  const x = new Vector3(0, 1, 0).cross(z).normalize();
  const y = z.clone().cross(x);
  if (!points.length || !(width > 0 && height > 0 && fov > 0 && fov < 180 && near > 0 &&
    x.lengthSq() > 0 && rect.width > 0 && rect.height > 0)) throw new RangeError("Invalid fit input");
  const scale = 2 * Math.tan(fov * Math.PI / 360) / height;
  const l = (rect.x - width / 2) * scale, r = (right(rect) - width / 2) * scale;
  const b = (height / 2 - bottom(rect)) * scale, t = (height / 2 - rect.y) * scale;
  let loX = -Infinity, hiX = Infinity, loY = -Infinity, hiY = Infinity;
  let front = -Infinity, back = Infinity;
  for (const point of points) {
    const u = point.dot(x), v = point.dot(y), w = point.dot(z);
    loX = Math.max(loX, u + r * w);
    hiX = Math.min(hiX, u + l * w);
    loY = Math.max(loY, v + t * w);
    hiY = Math.min(hiY, v + b * w);
    front = Math.max(front, w);
    back = Math.min(back, w);
  }
  const d = Math.max((loX - hiX) / (r - l), (loY - hiY) / (t - b), front + near * 1.1);
  if (!Number.isFinite(d) || !(far > near)) throw new RangeError("Invalid depth range");
  if (d - back >= far) throw new NoFitSpace("Invalid depth range");
  // Preserve the rest pixel of the reference on each axis with spare room.
  // Clamp to the feasible interval instead of increasing the distance.
  const centreOn = (axis: Vector3, low: number, high: number) => {
    if (!pin) return (low + high) / 2;
    const { reference, eyeAtRest } = pin;
    const depth = eyeAtRest.dot(z) - reference.dot(z);
    if (!(depth > near)) return (low + high) / 2;
    const slope = (reference.dot(axis) - eyeAtRest.dot(axis)) / depth;
    const desired = reference.dot(axis) - slope * (d - reference.dot(z));
    return Math.min(high, Math.max(low, desired));
  };
  const centre = new Vector3().addScaledVector(x, centreOn(x, loX - r*d, hiX - l*d))
    .addScaledVector(y, centreOn(y, loY - t*d, hiY - b*d));
  return {
    target: centre.clone().addScaledVector(z, (front + back) / 2).toArray(),
    position: centre.addScaledVector(z, d).toArray(),
  };
}

export interface FitOptions {
  /** Optional close-up set. Always pass the fixed reference at this level. */
  focus?: ReadonlySet<string>;
  /** Current world bounds of unbound context, e.g. both wheels and saddle. */
  context?: readonly Box3[];
  /** Keep the literal lens even for the H1 joint preset (e.g. reference plates). */
  fixedDirection?: boolean;
}

// The H1 joint preset puts a translucent grip in front of both upper
// socket heads. It is still pickable. Choose a tested oblique direction
// for this preset alone, constant over the whole forward/reverse sweep.
// Explicit front, side, rear, non-G1 and dedicated cameras stay untouched.
function detailLens(frame: Interaction, lens: Lens, options: FitOptions): Lens {
  const [x,y,z] = lens.direction ?? [];
  const joint = x === -0.23 && y === -0.06 && z === 1;
  if (!options.fixedDirection && frame.camera === "auto" && frame.level === "part" &&
    (joint || !lens.direction) && frame.anchors.some(p => p.partId === "g1.faceBolt2R"))
    return { ...lens, direction: [0.5, 0.29, 1] };
  return lens;
}

// During a scrub the lens and anchor matrices change every frame. Reuse only
// the vector storage for this viewport, never measurements or a previous pose.
// The synchronous solver returns independent numeric tuples.
const scratch = new WeakMap<Rect, { live: Vector3[]; rest: Vector3[] }>();
function appendBox(output: Vector3[], pool: Vector3[], min: Vec3, max: Vec3, delta?: Matrix4) {
  if (max[0] < min[0] || max[1] < min[1] || max[2] < min[2]) return;
  for (let i = 0; i < 8; i++) {
    const v = pool[output.length] ??= new Vector3();
    v.set(i & 4 ? max[0] : min[0], i & 2 ? max[1] : min[1], i & 1 ? max[2] : min[2]);
    output.push(delta ? v.applyMatrix4(delta) : v);
  }
}

/** Use via F1 compose only. All points must be in the same space as Part.world. */
export function createFit(input: Lens, options: FitOptions = {}): NonNullable<Adapters["fit"]> {
  return (frame, world) => {
    const lens = detailLens(frame, input, options);
    const points = (options.context ?? []).flatMap(box => corners(box));
    const area = clearArea(frame, lens);
    // A close-up has a fixed headset datum. Overview uses live context
    // (wheels, saddle, etc.) and must never use a stale rest envelope.
    const datum = !points.length && frame.level !== "assembly" && frame.progress > 0
      ? frame.anchors.find(p => p.partId === "headset_assembly" &&
        (!options.focus || options.focus.has(p.partId))) : undefined;
    let pool = scratch.get(frame.safeArea);
    if (!pool) {
      pool = { live: [], rest: [] };
      scratch.set(frame.safeArea, pool);
    }
    const restPoints: Vector3[] = [];
    const rest = new Matrix4(), delta = new Matrix4();
    for (const p of frame.anchors) {
      if (options.focus && !options.focus.has(p.partId)) continue;
      const pose = world.get(p.partId);
      rest.fromArray(p.world);
      if (!pose || !rest.determinant()) throw new Error("Missing pose or singular anchor " + p.partId);
      const { min, max } = p.visibleBox;
      if (datum) appendBox(restPoints, pool.rest, min, max);
      appendBox(points, pool.live, min, max, delta.multiplyMatrices(pose, rest.invert()));
    }
    const pin = datum && {
      reference: new Vector3().fromArray(datum.world, 12),
      eyeAtRest: new Vector3(...fitPoints(restPoints, area, { ...lens, far: Infinity }).position),
    };
    return fitPoints(points, area, lens, pin);
  };
}

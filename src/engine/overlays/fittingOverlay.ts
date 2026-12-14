/**
 * 3D fitting annotations and the sag driver.
 *
 * Every coordinate here is derived from `frameDatums.ts`, the single source of
 * truth for the 1:1 frame geometry, plus the saddle, crank and brake-lever
 * recipes in `bike.ts`. The overlay is batched into three GL objects
 * (solid lines, dashed lines, one sector fan) so it costs three draw calls.
 *
 * `applySag` is the hook `Viewport` calls for every unit on every frame with
 * the shared `sagCompression` fraction; it is idempotent and restores the
 * model exactly when the fraction returns to zero.
 */

import * as T from "three";
import { BB, CROWN, FRONT_AXLE, FRONT_X, HEAD, SEAT, mm } from "../frameDatums";
import type { Unit } from "../sceneTypes";
import type { Vec3 } from "../../data/schema";
import { useView } from "../../state";

/* --- Model reference points ------------------------------------------------- */

const v3 = (p: Vec3) => new T.Vector3(p[0], p[1], p[2]);

/** Unit vector along the seat tube, from the bottom bracket up to the clamp. */
const SEAT_AXIS = v3(SEAT).sub(v3(BB)).normalize();
/** Saddle recipe in `bike.ts`: the wide oval's top centre. */
const SADDLE_TOP = new T.Vector3(-0.8, 2.02 + 0.052, 0);
/** Crank recipe in `bike.ts`: the arm reaches ±0.23 in x and y from the BB. */
const CRANK_ARM = Math.hypot(0.23, 0.23);
/** Mid-point of the pedal spindle the crank arm carries. */
const PEDAL_Z = 0.23;
/** Brake lever recipe in `bike.ts`: clamp body, and the blade's free end. */
const LEVER_PIVOT = new T.Vector3(0.84, HEAD[1] + 0.236, 0.425);
const LEVER_TIP = new T.Vector3(0.92, HEAD[1] + 0.206, 0.56);
/** Handlebar recipe in `bike.ts`, evaluated where the lever clamps on. */
const BAR_A = new T.Vector3(0.85, HEAD[1] + 0.235, 0.44);
const BAR_B = new T.Vector3(0.79, HEAD[1] + 0.24, 0.6);

const toMm = (units: number) => units / mm(1);

/** Saddle height the model currently shows, measured along the seat tube. */
export const MODEL_SADDLE_HEIGHT_MM = Math.round(
  toMm(SADDLE_TOP.clone().sub(v3(BB)).dot(SEAT_AXIS)),
);
/** Crank length the model currently shows. */
export const MODEL_CRANK_LENGTH_MM = Math.round(toMm(CRANK_ARM));

/* --- Overlay ---------------------------------------------------------------- */

export interface FittingOverlayParams {
  inseamMm: number | null;
  coefficient: 0.88 | 0.883;
  showSaddle: boolean;
  showHeel: boolean;
  showKops: boolean;
  showLever: boolean;
}

export interface OverlayLabel {
  position: Vec3;
  textZh: string;
  tone: "accent" | "target" | "muted";
}

export interface FittingOverlayHandle {
  group: T.Group;
  labels: OverlayLabel[];
  dispose: () => void;
}

/** Token colours: --bh-cyan-400, --bh-anodized-400 and --bh-steel-300. */
const ACCENT = 0x38bdf8;
const TARGET = 0xfb923c;
const MUTED = 0xb6c1cf;

class Segments {
  private positions: number[] = [];
  add(a: T.Vector3, b: T.Vector3) {
    this.positions.push(a.x, a.y, a.z, b.x, b.y, b.z);
  }
  ring(centre: T.Vector3, radius: number, segments = 24) {
    for (let i = 0; i < segments; i++) {
      const a = (i / segments) * Math.PI * 2,
        b = ((i + 1) / segments) * Math.PI * 2;
      this.add(
        new T.Vector3(centre.x + Math.cos(a) * radius, centre.y + Math.sin(a) * radius, centre.z),
        new T.Vector3(centre.x + Math.cos(b) * radius, centre.y + Math.sin(b) * radius, centre.z),
      );
    }
  }
  build(dashed: boolean) {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute("position", new T.Float32BufferAttribute(this.positions, 3));
    if (dashed) new T.LineSegments(geometry).computeLineDistances();
    return geometry;
  }
  get empty() {
    return this.positions.length === 0;
  }
}

export function buildFittingOverlay(params: FittingOverlayParams): FittingOverlayHandle {
  const solid = new Segments();
  const dashed = new Segments();
  const labels: OverlayLabel[] = [];
  const fan: number[] = [];
  const group = new T.Group();
  group.name = "fittingOverlay";

  const bb = v3(BB);
  const side = new T.Vector3(0, 0, 1);

  if (params.showSaddle) {
    const offset = 0.26;
    const base = bb.clone().addScaledVector(side, offset);
    // Tick across the seat tube, used at both ends of a dimension line.
    const tick = SEAT_AXIS.clone().cross(side).normalize().multiplyScalar(0.05);
    const end = (lengthUnits: number) => base.clone().addScaledVector(SEAT_AXIS, lengthUnits);
    const marker = end(SADDLE_TOP.clone().sub(bb).dot(SEAT_AXIS));
    solid.add(base.clone().sub(tick), base.clone().add(tick));
    solid.add(marker.clone().sub(tick), marker.clone().add(tick));
    solid.add(base, marker);
    labels.push({
      position: base.clone().lerp(marker, 0.5).toArray() as Vec3,
      textZh: `模型当前座高 ≈ ${MODEL_SADDLE_HEIGHT_MM} mm（示意）`,
      tone: "muted",
    });
    if (params.inseamMm !== null) {
      const recommended = end(mm(params.inseamMm * params.coefficient));
      solid.add(recommended.clone().sub(tick), recommended.clone().add(tick));
      dashed.add(marker, recommended);
      labels.push({
        position: recommended.toArray() as Vec3,
        textZh: `座高 ${params.coefficient}×内腿长 ≈ ${Math.round(params.inseamMm * params.coefficient)} mm`,
        tone: "accent",
      });
    }
  }

  if (params.showHeel) {
    // Crank at six o'clock: the heel method's reference position.
    const pedal = new T.Vector3(bb.x, bb.y - CRANK_ARM, PEDAL_Z);
    solid.ring(pedal, 0.045);
    dashed.add(SADDLE_TOP.clone().setZ(PEDAL_Z), pedal);
    labels.push({
      position: pedal.clone().add(new T.Vector3(0, -0.12, 0)).toArray() as Vec3,
      textZh: "脚跟踩踏参考 · 曲柄 6 点位（起点参考，非合格线）",
      tone: "target",
    });
  }

  if (params.showKops) {
    // Crank at three o'clock: the plumb line the knee is compared against.
    const pedal = new T.Vector3(bb.x + CRANK_ARM, bb.y, PEDAL_Z);
    solid.ring(pedal, 0.045);
    dashed.add(
      new T.Vector3(pedal.x, pedal.y - 0.25, PEDAL_Z),
      new T.Vector3(pedal.x, pedal.y + 0.75, PEDAL_Z),
    );
    labels.push({
      position: new T.Vector3(pedal.x, pedal.y + 0.8, PEDAL_Z).toArray() as Vec3,
      textZh: "KOPS 垂线 · 曲柄 3 点位（仅作前后位置起点）",
      tone: "target",
    });
  }

  if (params.showLever) {
    const bar = BAR_B.clone().sub(BAR_A).normalize();
    const blade = LEVER_TIP.clone().sub(LEVER_PIVOT).normalize();
    const axis = new T.Vector3().crossVectors(bar, blade).normalize();
    const radius = 0.22;
    const at = (deg: number) =>
      bar.clone().applyAxisAngle(axis, (deg * Math.PI) / 180).multiplyScalar(radius).add(LEVER_PIVOT);
    const lower = at(30),
      upper = at(45);
    solid.add(LEVER_PIVOT, lower);
    solid.add(LEVER_PIVOT, upper);
    solid.add(LEVER_PIVOT, LEVER_TIP);
    const steps = 12;
    for (let i = 0; i < steps; i++) {
      const a = at(30 + (15 * i) / steps),
        b = at(30 + (15 * (i + 1)) / steps);
      fan.push(
        LEVER_PIVOT.x, LEVER_PIVOT.y, LEVER_PIVOT.z,
        a.x, a.y, a.z,
        b.x, b.y, b.z,
      );
    }
    labels.push({
      position: at(37.5).addScaledVector(axis, 0.06).toArray() as Vec3,
      textZh: "刹把 30°–45° 候选起始观察带（非普适最优）",
      tone: "accent",
    });
  }

  const materials: T.Material[] = [];
  const addLines = (segments: Segments, dashedMaterial: boolean, colour: number) => {
    if (segments.empty) return;
    const material = dashedMaterial
      ? new T.LineDashedMaterial({ color: colour, dashSize: 0.04, gapSize: 0.03 })
      : new T.LineBasicMaterial({ color: colour });
    material.depthTest = false;
    material.transparent = true;
    materials.push(material);
    const lines = new T.LineSegments(segments.build(dashedMaterial), material);
    lines.renderOrder = 20;
    lines.frustumCulled = false;
    group.add(lines);
  };
  addLines(solid, false, ACCENT);
  addLines(dashed, true, MUTED);

  let fanGeometry: T.BufferGeometry | null = null;
  if (fan.length) {
    fanGeometry = new T.BufferGeometry();
    fanGeometry.setAttribute("position", new T.Float32BufferAttribute(fan, 3));
    const material = new T.MeshBasicMaterial({
      color: ACCENT,
      transparent: true,
      opacity: 0.22,
      side: T.DoubleSide,
      depthTest: false,
    });
    materials.push(material);
    const mesh = new T.Mesh(fanGeometry, material);
    mesh.renderOrder = 19;
    mesh.frustumCulled = false;
    group.add(mesh);
  }

  return {
    group,
    labels,
    dispose: () => {
      for (const child of group.children) {
        if (child instanceof T.Mesh || child instanceof T.LineSegments) child.geometry.dispose();
      }
      for (const material of materials) material.dispose();
      group.clear();
    },
  };
}

/* --- Sag driver ------------------------------------------------------------- */

/** Travel of the modelled forks; a rigid fork is absent on purpose. */
export const FORK_TRAVEL_MM: Record<string, number> = {
  air_suspension_120mm_boost: 120,
  coil_fork_100mm: 100,
};
/** Nominal stroke used only to scale the 3D shock; not a specification. */
const REAR_SHOCK_VISUAL_STROKE_MM = 50;
/** The 3D model never compresses further than this, whatever the input says. */
const MAX_VISUAL_FRACTION = 0.35;

const FORK_UNITS = new Set(["suspension_fork", "fork_coil"]);
const FORK_AXIS = v3(FRONT_AXLE).sub(v3(CROWN)).normalize();

interface SagCache {
  base?: Float32Array;
  mask?: Uint8Array;
  axis?: T.Vector3;
  baseOrigin?: Vec3;
  applied: number;
}
const caches = new WeakMap<Unit, SagCache>();

const isFrontEnd = (unit: Unit) =>
  unit.id.startsWith("wheel_front") ||
  unit.id.startsWith("brake_rotor_front") ||
  unit.id.startsWith("brake_caliper_front") ||
  unit.id.startsWith("brake_caliper_mechanical_front") ||
  ((unit.id === "tires_tubes" || unit.id === "tires_tubeless") &&
    Math.abs(unit.origin[0] - FRONT_X) < 1e-6);

function positions(unit: Unit): T.BufferAttribute | null {
  if (!(unit.mesh instanceof T.Mesh)) return null;
  const attribute = unit.mesh.geometry.attributes.position;
  return attribute instanceof T.BufferAttribute ? attribute : null;
}

/**
 * Fork lowers slide up the leg: everything further than the exposed stanchion
 * from the crown moves towards it, so the crown and stanchions stay put.
 */
function forkMask(attribute: T.BufferAttribute, travelUnits: number): Uint8Array {
  const array = attribute.array as Float32Array;
  const mask = new Uint8Array(attribute.count);
  const threshold = travelUnits - 0.02;
  for (let i = 0; i < mask.length; i++) {
    const dx = array[i * 3] - CROWN[0],
      dy = array[i * 3 + 1] - CROWN[1];
    mask[i] = dx * FORK_AXIS.x + dy * FORK_AXIS.y > threshold ? 1 : 0;
  }
  return mask;
}

/** Principal axis of a straight part in the frame plane, pointing forwards. */
function principalAxis(array: Float32Array, count: number) {
  let cx = 0,
    cy = 0;
  for (let i = 0; i < count; i++) {
    cx += array[i * 3];
    cy += array[i * 3 + 1];
  }
  cx /= count;
  cy /= count;
  let sxx = 0,
    sxy = 0,
    syy = 0;
  for (let i = 0; i < count; i++) {
    const dx = array[i * 3] - cx,
      dy = array[i * 3 + 1] - cy;
    sxx += dx * dx;
    sxy += dx * dy;
    syy += dy * dy;
  }
  let angle = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  if (Math.cos(angle) < 0) angle += Math.PI;
  return { axis: new T.Vector3(Math.cos(angle), Math.sin(angle), 0), cx, cy };
}

/**
 * Rear shock: the shaft slides into the air can and the rear eyelet follows
 * it, while the forward eyelet stays on the frame's clevis. The shaft is the
 * thin unit, the body is the fat one.
 */
function shockMask(attribute: T.BufferAttribute) {
  const array = attribute.array as Float32Array;
  const { axis, cx, cy } = principalAxis(array, attribute.count);
  const along: number[] = [];
  let min = Infinity,
    max = -Infinity,
    spread = 0;
  for (let i = 0; i < attribute.count; i++) {
    const dx = array[i * 3] - cx,
      dy = array[i * 3 + 1] - cy;
    const t = dx * axis.x + dy * axis.y;
    along.push(t);
    min = Math.min(min, t);
    max = Math.max(max, t);
    spread = Math.max(spread, Math.abs(dy * axis.x - dx * axis.y));
  }
  const isShaft = spread < 0.02;
  const rearLimit = min + (max - min) * 0.25;
  const mask = new Uint8Array(attribute.count);
  for (let i = 0; i < mask.length; i++) mask[i] = isShaft || along[i] < rearLimit ? 1 : 0;
  return { mask, axis };
}

function write(attribute: T.BufferAttribute, cache: SagCache, delta: number) {
  const array = attribute.array as Float32Array;
  const { base, mask, axis } = cache;
  if (!base || !mask || !axis) return;
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue;
    array[i * 3] = base[i * 3] + axis.x * delta;
    array[i * 3 + 1] = base[i * 3 + 1] + axis.y * delta;
    array[i * 3 + 2] = base[i * 3 + 2] + axis.z * delta;
  }
  attribute.needsUpdate = true;
}

/**
 * Applies a sag fraction (0–1 of travel) to one unit. `Viewport` calls this
 * every frame for every unit, so the buffers are only touched when the
 * fraction changed, and the model is restored exactly at zero.
 */
export function applySag(unit: Unit, fraction: number) {
  const forkTravelMm = FORK_TRAVEL_MM[useView.getState().slotSelection["slot.fork"]] ?? 0;
  const isFork = FORK_UNITS.has(unit.id);
  const isShock = unit.id === "rear_shock";
  const front = isFrontEnd(unit);
  if (!isFork && !isShock && !front) return;
  if ((isFork || front) && !forkTravelMm) return;

  const clamped = Number.isFinite(fraction)
    ? Math.min(MAX_VISUAL_FRACTION, Math.max(0, fraction))
    : 0;
  let cache = caches.get(unit);
  if (!cache) {
    cache = { applied: NaN };
    caches.set(unit, cache);
  }

  if (front) {
    // The front end rides on the lowers, so it follows them up the leg.
    cache.baseOrigin ??= [...unit.origin] as Vec3;
    const delta = -clamped * mm(forkTravelMm);
    if (cache.applied === delta) return;
    cache.applied = delta;
    unit.origin = [
      cache.baseOrigin[0] + FORK_AXIS.x * delta,
      cache.baseOrigin[1] + FORK_AXIS.y * delta,
      cache.baseOrigin[2] + FORK_AXIS.z * delta,
    ];
    return;
  }

  const attribute = positions(unit);
  if (!attribute) return;
  if (!cache.base || !cache.mask || !cache.axis) {
    cache.base = Float32Array.from(attribute.array as Float32Array);
    if (isFork) {
      cache.mask = forkMask(attribute, mm(forkTravelMm));
      cache.axis = FORK_AXIS;
    } else {
      const shock = shockMask(attribute);
      cache.mask = shock.mask;
      cache.axis = shock.axis;
    }
    cache.applied = NaN;
  }
  const delta =
    (isFork ? -1 : 1) * clamped * mm(isFork ? forkTravelMm : REAR_SHOCK_VISUAL_STROKE_MM);
  if (cache.applied === delta) return;
  cache.applied = delta;
  write(attribute, cache, delta);
}

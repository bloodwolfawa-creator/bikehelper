/** V4 fitting annotations in the model's frame coordinates. */

import * as T from "three";
import { BB, HEAD, SEAT, mm } from "../frameDatums";
import type { Vec3 } from "../../data/schema";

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

export type CurrentFit = {saddle:number;crank:number;offset:number};
export function buildFittingOverlay(params: FittingOverlayParams, fit?:CurrentFit): FittingOverlayHandle {
  const solid = new Segments();
  const dashed = new Segments();
  const labels: OverlayLabel[] = [];
  const fan: number[] = [];
  const group = new T.Group();
  group.name = "fittingOverlay";

  const bb = v3(BB);
  const top=fit?bb.clone().addScaledVector(SEAT_AXIS,mm(fit.saddle)).add(new T.Vector3(mm(fit.offset),0,0)):SADDLE_TOP;
  const arm=fit?mm(fit.crank):CRANK_ARM;
  const side = new T.Vector3(0, 0, 1);

  if (params.showSaddle) {
    const offset = 0.26;
    const base = bb.clone().addScaledVector(side, offset);
    // Tick across the seat tube, used at both ends of a dimension line.
    const tick = SEAT_AXIS.clone().cross(side).normalize().multiplyScalar(0.05);
    const end = (lengthUnits: number) => base.clone().addScaledVector(SEAT_AXIS, lengthUnits);
    const marker = end(fit?mm(fit.saddle):top.clone().sub(bb).dot(SEAT_AXIS));
    solid.add(base.clone().sub(tick), base.clone().add(tick));
    solid.add(marker.clone().sub(tick), marker.clone().add(tick));
    solid.add(base, marker);
    labels.push({
      position: base.clone().lerp(marker, 0.5).toArray() as Vec3,
      textZh: `本车座高 ${fit?.saddle??MODEL_SADDLE_HEIGHT_MM} mm`,
      tone: "muted",
    });
    if (params.inseamMm !== null) {
      const recommended = end(mm(params.inseamMm * params.coefficient));
      solid.add(recommended.clone().sub(tick), recommended.clone().add(tick));
      dashed.add(marker, recommended);
      labels.push({
        position: recommended.toArray() as Vec3,
        textZh: `参考 ≈ ${Math.round(params.inseamMm * params.coefficient)} mm`,
        tone: "accent",
      });
    }
  }

  if (params.showHeel) {
    // Crank at six o'clock: the heel method's reference position.
    const pedal = new T.Vector3(bb.x, bb.y - arm, PEDAL_Z);
    solid.ring(pedal, 0.045);
    dashed.add(top.clone().setZ(PEDAL_Z), pedal);
    labels.push({
      position: pedal.clone().add(new T.Vector3(0, -0.12, 0)).toArray() as Vec3,
      textZh: "脚跟参考 · 6 点",
      tone: "target",
    });
  }

  if (params.showKops) {
    // Crank at three o'clock: the plumb line the knee is compared against.
    const pedal = new T.Vector3(bb.x + arm, bb.y, PEDAL_Z);
    solid.ring(pedal, 0.045);
    dashed.add(
      new T.Vector3(pedal.x, pedal.y - 0.25, PEDAL_Z),
      new T.Vector3(pedal.x, pedal.y + 0.75, PEDAL_Z),
    );
    labels.push({
      position: new T.Vector3(pedal.x, pedal.y + 0.8, PEDAL_Z).toArray() as Vec3,
      textZh: "KOPS 垂线 · 3 点",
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
      textZh: "刹把参考区",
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

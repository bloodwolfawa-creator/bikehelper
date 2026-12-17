import * as T from "three";
import { simulatorParamKeys, subsystemPartIds } from "../../data/v3-ids";
import { mm } from "../frameDatums";
import { Fabricator, palette, partMaterial } from "../geometry";
import { localBox, type Unit } from "../sceneTypes";
import type {
  DetailPart,
  L2ControlSpec,
  L2Params,
  L2SubsystemDefinition,
  SimulationState,
} from "../subsystems/types";

/*
 * 辐条拿龙（调圈）工作台 —— 第 7 个 L2。
 *
 * 物理口径（与 IF-V3-04 A 级放行一致）：
 *   · 侧向偏差：紧左侧辐条帽 → 轮圈向左（-Z）移动；紧右侧 → 向右。
 *     也就是"哪一侧偏了，就紧对侧法兰的辐条"。
 *   · 径向跳动：轮圈高点（外凸）需两侧同紧，把轮圈拉回圆心；低点则两侧同松。
 *   · 辐条帽旋向必须绑定观察端：右旋螺纹，从胎侧（轮圈外侧）看顺时针 = 旋紧，
 *     从花鼓侧（轮圈内侧）看则是逆时针。
 *
 * 建模口径：本工位采用集总模型 —— 作业区（约 ±20° 窗口）辐条的合力使轮圈产生
 * 一个平滑挠曲包络，与注入的故障包络同形，因此"拧对圈数"时卡尺读数可精确归零。
 * 形变按 EXAGGERATION 放大显示，读数始终是真实毫米值。
 */

const IDS = subsystemPartIds.wheel_truing;
const KEYS = simulatorParamKeys.wheel_truing;
const [
  RIM_ID,
  HUB_ID,
  SPOKES_LEFT_ID,
  SPOKES_RIGHT_ID,
  NIPPLES_LEFT_ID,
  NIPPLES_RIGHT_ID,
  CALIPER_ID,
  RADIAL_ID,
] = IDS;

const TAU = Math.PI * 2;
const HOLES = 32;
const PER_FLANGE = 16;
/** Three-cross lacing: the rim hole sits six hole pitches away from the flange hole. */
const CROSS = 6;
const HOLE_STEP = TAU / HOLES;

const RIM_INNER = 0.722;
const RIM_OUTER = 0.79;
const RIM_HALF_WIDTH = 0.03;
const RIM_SEGMENTS = 96;
const FLANGE_RADIUS = 0.11;
const FLANGE_Z = 0.082;
const RIM_HOLE_Z = 0.006;

/** Both indicators sit under the bottom of the wheel, so they read the same rim spot. */
const INDICATOR_ANGLE = -Math.PI / 2;
/** The work region is fixed in the wheel frame, so state stays a pure function of params. */
const WORK_ANGLE = -Math.PI / 2;
const REGION_SIGMA = 0.35;

const FAULT_MAX_MM = 2;
const BROKEN_LATERAL_MM = 2.4;
const BROKEN_RADIAL_MM = 1.2;
const DEFORM_LATERAL_MM = 3;
const DEFORM_RADIAL_MM = 3;
const CALIPER_GAP_MM = 0.5;
const EXAGGERATION = 5;
const LATERAL_MM_PER_TURN = 1;
const RADIAL_MM_PER_TURN = 0.5;
const TENSION_STEP = 0.2;
const BROKEN_HOLE = 24;
/** Model units per displayed millimetre of deflection. */
const VISUAL = EXAGGERATION * mm(1);

const SPOKE_RADIUS = 0.0028;
const HEAD_OFFSET = 0.003;
const BOW = [0.0015, 0.0015, -0.0055];
const BOW_WIDTH = [0.02, 0.03, 0.08];
const NIPPLE_HEAD = 0.008;
const NIPPLE_BODY = 0.026;

const FEELER_PIVOT_Y = -0.885;
const FEELER_Z = 0.055;
const FEELER_TIP_Y = -0.758;
const ARM_LENGTH = FEELER_TIP_Y - FEELER_PIVOT_Y;
const ARM_HALF_DEPTH = 0.006;
const TIP_Z = RIM_HALF_WIDTH + CALIPER_GAP_MM * VISUAL;
const TIP_DEPTH = FEELER_Z - ARM_HALF_DEPTH - TIP_Z;
const PLUNGER_BASE_Y = -0.86;
const RADIAL_TIP_Y = -(RIM_OUTER + CALIPER_GAP_MM * VISUAL);

const TIP_IDLE = palette.graphite;
const TIP_TOUCHED = "#eef2f7";
const TENSION_LOOSE = "#3b424d";
const TENSION_TIGHT = "#eef2f7";

const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const bump = (theta: number) =>
  Math.exp(-((wrapAngle(theta - WORK_ANGLE) / REGION_SIGMA) ** 2));
const polar = (r: number, t: number): [number, number] => [r * Math.cos(t), r * Math.sin(t)];

interface SpokeSpec {
  hole: number;
  side: -1 | 1;
  leading: boolean;
  hubAngle: number;
  rimAngle: number;
  weight: number;
}

const SPOKES: SpokeSpec[] = [];
for (let k = 0; k < PER_FLANGE; k++) {
  const leading = k % 2 === 0;
  const hubAngle = (k * TAU) / PER_FLANGE;
  for (const side of [-1, 1] as const) {
    const hole =
      (((2 * k + (side > 0 ? 1 : 0) + (leading ? CROSS : -CROSS)) % HOLES) + HOLES) % HOLES;
    const rimAngle = hole * HOLE_STEP;
    SPOKES.push({
      hole,
      side,
      leading,
      hubAngle: hubAngle + (side > 0 ? HOLE_STEP : 0),
      rimAngle,
      weight: bump(rimAngle),
    });
  }
}

const cross2 = (ax: number, ay: number, bx: number, by: number) => ax * by - ay * bx;

/** Parameter along segment a at which it crosses segment b, or NaN. */
function crossingParam(
  ah: [number, number],
  ar: [number, number],
  bh: [number, number],
  br: [number, number],
) {
  const dax = ar[0] - ah[0],
    day = ar[1] - ah[1],
    dbx = br[0] - bh[0],
    dby = br[1] - bh[1],
    den = cross2(dax, day, dbx, dby);
  if (Math.abs(den) < 1e-9) return NaN;
  const ox = bh[0] - ah[0],
    oy = bh[1] - ah[1],
    t = cross2(ox, oy, dbx, dby) / den,
    s = cross2(ox, oy, dax, day) / den;
  return t > 0 && t < 1 && s > 0 && s < 1 ? t : NaN;
}

/** Where along a spoke the three same-flange crossings fall, nearest the hub first. */
const CROSSINGS = (() => {
  const a = SPOKES.find((s) => s.side < 0 && s.leading)!;
  const ah = polar(FLANGE_RADIUS, a.hubAngle),
    ar = polar(RIM_INNER, a.rimAngle);
  return SPOKES.filter((s) => s.side < 0 && !s.leading)
    .map((b) => crossingParam(ah, ar, polar(FLANGE_RADIUS, b.hubAngle), polar(RIM_INNER, b.rimAngle)))
    .filter((t) => Number.isFinite(t))
    .sort((x, y) => x - y);
})();

const SPOKE_LENGTH = (() => {
  const a = SPOKES.find((s) => s.side < 0 && s.leading)!;
  const [hx, hy] = polar(FLANGE_RADIUS, a.hubAngle),
    [rx, ry] = polar(RIM_INNER, a.rimAngle);
  return Math.hypot(rx - hx, ry - hy, RIM_HOLE_Z - FLANGE_Z);
})();

const tensionGain = (side: -1 | 1) => {
  let sum = 0,
    squares = 0;
  for (const s of SPOKES)
    if (s.side === side) {
      sum += s.weight;
      squares += s.weight * s.weight;
    }
  return squares / sum;
};
const TENSION_GAIN = { "-1": tensionGain(-1), "1": tensionGain(1) } as const;

/** Spokes grouped the way the instanced meshes draw them: side, then leading/trailing. */
const SPOKE_GROUPS = ([-1, 1] as const).flatMap((side) =>
  ([true, false] as const).map((leading) => ({
    side,
    leading,
    spokes: SPOKES.filter((s) => s.side === side && s.leading === leading),
  })),
);

/* ------------------------------------------------------------------ model */

export interface TruingField {
  /** Lateral deflection in mm at a wheel-local angle; positive is toward the right flange. */
  lateralMm: (theta: number) => number;
  /** Radial deflection in mm at a wheel-local angle; positive is outward (a high spot). */
  radialMm: (theta: number) => number;
}

export function truingField(params: L2Params): TruingField {
  const left = params[KEYS[1]] ?? 0,
    right = params[KEYS[2]] ?? 0,
    latFault = (params[KEYS[3]] ?? 0) * FAULT_MAX_MM,
    radFault = (params[KEYS[4]] ?? 0) * FAULT_MAX_MM,
    broken = params[KEYS[5]] ? 1 : 0,
    deformed = params[KEYS[6]] ? 1 : 0,
    bend = latFault + broken * BROKEN_LATERAL_MM + deformed * DEFORM_LATERAL_MM,
    bulge = radFault + broken * BROKEN_RADIAL_MM + deformed * DEFORM_RADIAL_MM,
    lateral = (right - left) * LATERAL_MM_PER_TURN,
    radial = -(left + right) * RADIAL_MM_PER_TURN;
  return {
    lateralMm: (theta) => (bend + lateral) * bump(theta),
    radialMm: (theta) => (bulge + radial) * bump(theta),
  };
}

/** The reading the indicator would show while the wheel turns through one full turn. */
export function truingWaveform(params: L2Params, samples = 72) {
  const field = truingField(params);
  return Array.from({ length: samples + 1 }, (_, i) => {
    const wheelAngle = i / samples;
    const theta = INDICATOR_ANGLE - wheelAngle * TAU;
    return { wheelAngle, lateralMm: field.lateralMm(theta), radialMm: field.radialMm(theta) };
  });
}

export const TRUING_LIMITS = {
  turns: 2,
  turnStep: 0.25,
  faultMaxMm: FAULT_MAX_MM,
  gapMm: CALIPER_GAP_MM,
  exaggeration: EXAGGERATION,
} as const;

export const TRUING_STOP_MESSAGE = "无调圈台/断条/严重变形交专业车店";

/* -------------------------------------------------------------- geometry */

/** Rim section as [radius, axial], counter-clockwise so every edge faces outward. */
const RIM_PROFILE: [number, number][] = [
  [RIM_OUTER, -0.014],
  [RIM_OUTER, 0.014],
  [0.77, RIM_HALF_WIDTH],
  [0.74, RIM_HALF_WIDTH],
  [RIM_INNER, 0.016],
  [RIM_INNER, -0.016],
  [0.74, -RIM_HALF_WIDTH],
  [0.77, -RIM_HALF_WIDTH],
];

const WHEEL_BOX = new T.Box3(
  new T.Vector3(-RIM_OUTER, -RIM_OUTER, -0.12),
  new T.Vector3(RIM_OUTER, RIM_OUTER, 0.12),
);

const bandWeight = (theta: number) => {
  const t = Math.min(1, Math.abs(wrapAngle(theta - WORK_ANGLE)) / 0.42);
  return 1 - t * t * (3 - 2 * t);
};

function withWhite(geometry: T.BufferGeometry) {
  const count = geometry.attributes.position.count;
  geometry.setAttribute("color", new T.BufferAttribute(new Float32Array(count * 3).fill(1), 3));
  return geometry;
}

function spokeProfile(t: number, leading: boolean) {
  const sign = leading ? 1 : -1;
  let z = sign * HEAD_OFFSET * (1 - t);
  CROSSINGS.forEach((at, i) => {
    const amount = BOW[i] ?? 0,
      width = BOW_WIDTH[i] ?? 0.05;
    z += sign * amount * Math.exp(-(((t - at) / width) ** 2));
  });
  return z;
}

/** A spoke spine along +Y whose lateral bow carries the over-over-under crossings. */
class SpokeCurve extends T.Curve<T.Vector3> {
  constructor(
    private readonly length: number,
    private readonly leading: boolean,
  ) {
    super();
  }
  getPoint(t: number, target = new T.Vector3()) {
    return target.set(0, t * this.length, spokeProfile(t, this.leading));
  }
}

function buildRim(): Unit {
  const edges = RIM_PROFILE.length,
    count = edges * RIM_SEGMENTS * 2,
    position = new Float32Array(count * 3),
    normal = new Float32Array(count * 3),
    color = new Float32Array(count * 3),
    index: number[] = [],
    body = new T.Color(palette.graphite),
    mark = new T.Color(palette.bright),
    tint = new T.Color();
  for (let e = 0; e < edges; e++) {
    const [r0, z0] = RIM_PROFILE[e],
      [r1, z1] = RIM_PROFILE[(e + 1) % edges],
      nr = z1 - z0,
      nz = -(r1 - r0),
      length = Math.hypot(nr, nz) || 1;
    for (let i = 0; i < RIM_SEGMENTS; i++) {
      const theta = (i / RIM_SEGMENTS) * TAU,
        cos = Math.cos(theta),
        sin = Math.sin(theta),
        base = (e * RIM_SEGMENTS + i) * 2,
        next = (e * RIM_SEGMENTS + ((i + 1) % RIM_SEGMENTS)) * 2;
      tint.copy(body).lerp(mark, bandWeight(theta) * 0.9);
      for (let k = 0; k < 2; k++) {
        const r = k ? r1 : r0,
          z = k ? z1 : z0;
        position.set([r * cos, r * sin, z], (base + k) * 3);
        normal.set([(nr / length) * cos, (nr / length) * sin, nz / length], (base + k) * 3);
        color.set([tint.r, tint.g, tint.b], (base + k) * 3);
      }
      index.push(base, next, next + 1, base, next + 1, base + 1);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.BufferAttribute(position, 3));
  geometry.setAttribute("normal", new T.BufferAttribute(normal, 3));
  geometry.setAttribute("color", new T.BufferAttribute(color, 3));
  geometry.setIndex(index);
  geometry.computeBoundingBox();
  const material = partMaterial("anodizedAluminumGraphite"),
    mesh = new T.Mesh(geometry, material),
    group = new T.Group();
  group.userData.subPartId = "rim_hoop";
  group.add(mesh);
  return {
    mesh: group,
    materials: [material],
    box: geometry.boundingBox!,
    id: RIM_ID,
    major: [0, 0, 0],
    minor: [0, 0, 0],
    origin: [0, 0, 0],
  };
}

function buildHub(): Unit {
  const f = new Fabricator();
  f.rod([0, 0, -FLANGE_Z], [0, 0, FLANGE_Z], 0.045, palette.alloy, 0.045, 20);
  for (const side of [-1, 1] as const) {
    f.add(
      new T.CylinderGeometry(FLANGE_RADIUS + 0.014, FLANGE_RADIUS + 0.014, 0.008, 32),
      [0, 0, side * FLANGE_Z],
      palette.steel,
      new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), Math.PI / 2),
    );
    f.rod([0, 0, side * FLANGE_Z], [0, 0, side * 0.105], 0.03, palette.graphite, 0.026, 16);
  }
  f.rod([0, 0, -0.215], [0, 0, 0.215], 0.014, palette.steel, 0.014, 12);
  const material = partMaterial("anodizedAluminumRaw"),
    mesh = f.finish(HUB_ID, material),
    group = new T.Group();
  group.userData.subPartId = "hub_flange";
  group.add(mesh);
  return {
    mesh: group,
    materials: [material],
    box: localBox(group),
    id: HUB_ID,
    major: [0, 0, 0],
    minor: [0, 0, 0],
    origin: [0, 0, 0],
  };
}

function buildSpokes(side: -1 | 1): Unit {
  const material = partMaterial("anodizedAluminumSatin"),
    group = new T.Group();
  group.userData.subPartId = side < 0 ? "spokes_left" : "spokes_right";
  for (const leading of [true, false]) {
    const mesh = new T.InstancedMesh(
      withWhite(new T.TubeGeometry(new SpokeCurve(SPOKE_LENGTH, leading), 24, SPOKE_RADIUS, 5)),
      material,
      PER_FLANGE / 2,
    );
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.frustumCulled = false;
    group.add(mesh);
  }
  return {
    mesh: group,
    materials: [material],
    box: WHEEL_BOX,
    id: side < 0 ? SPOKES_LEFT_ID : SPOKES_RIGHT_ID,
    major: [0, 0, side * 0.22],
    minor: [0, 0, 0],
    origin: [0, 0, 0],
  };
}

function buildNipples(side: -1 | 1): Unit {
  const material = partMaterial("anodizedAluminumSatin"),
    f = new Fabricator();
  f.add(new T.CylinderGeometry(0.0058, 0.0058, NIPPLE_HEAD, 8), [0, -NIPPLE_HEAD / 2, 0], palette.brass);
  f.add(new T.CylinderGeometry(0.0042, 0.0042, NIPPLE_BODY, 8), [0, NIPPLE_BODY / 2, 0], palette.brass);
  // One painted flat makes quarter turns visible on the octagonal sleeve.
  f.box([0.004, NIPPLE_BODY * 0.55, 0], [0.001, 0.019, 0.0028], palette.graphite);
  const mesh = new T.InstancedMesh(f.finish(NIPPLES_LEFT_ID, material).geometry, material, PER_FLANGE);
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.frustumCulled = false;
  const group = new T.Group();
  group.userData.subPartId = side < 0 ? "nipples_left" : "nipples_right";
  group.add(mesh);
  return {
    mesh: group,
    materials: [material],
    box: WHEEL_BOX,
    id: side < 0 ? NIPPLES_LEFT_ID : NIPPLES_RIGHT_ID,
    major: [0, 0, side * 0.4],
    minor: [0, 0, 0],
    origin: [0, 0, 0],
  };
}

function feelerArm(side: -1 | 1, material: T.MeshPhysicalMaterial) {
  const f = new Fabricator(),
    tip = new T.BoxGeometry(0.026, 0.014, TIP_DEPTH);
  f.box([0, ARM_LENGTH / 2, 0], [0.018, ARM_LENGTH, ARM_HALF_DEPTH * 2], palette.steel);
  const tipCount = tip.index ? tip.index.count : tip.attributes.position.count;
  f.add(tip, [0, ARM_LENGTH, -side * (ARM_HALF_DEPTH + TIP_DEPTH / 2)], palette.steel);
  const mesh = f.finish(CALIPER_ID, material);
  mesh.position.set(0, FEELER_PIVOT_Y, side * FEELER_Z);
  mesh.userData.tipStart = mesh.geometry.attributes.position.count - tipCount;
  mesh.userData.tipCount = tipCount;
  return mesh;
}

function buildCaliper(): Unit {
  const material = partMaterial("anodizedAluminumGraphite"),
    frame = new Fabricator(),
    group = new T.Group();
  frame.box([0, -0.94, 0], [0.7, 0.035, 0.46], palette.graphite);
  for (const side of [-1, 1] as const) {
    frame.box([0, -0.45, side * 0.19], [0.045, 0.98, 0.045], palette.alloy);
    frame.box([0, 0, side * 0.19], [0.07, 0.06, 0.06], palette.steel);
  }
  frame.box([0, -0.895, 0], [0.16, 0.05, 0.26], palette.graphite);
  group.userData.subPartId = "truing_stand_caliper";
  group.add(frame.finish(CALIPER_ID, material));
  for (const side of [-1, 1] as const) group.add(feelerArm(side, material));
  return {
    mesh: group,
    materials: [material],
    box: localBox(group),
    id: CALIPER_ID,
    major: [0, -0.3, 0],
    minor: [0, 0, 0],
    origin: [0, 0, 0],
  };
}

function buildRadialGauge(): Unit {
  const material = partMaterial("anodizedAluminumGraphite"),
    post = new Fabricator(),
    rod = new Fabricator(),
    group = new T.Group(),
    length = RADIAL_TIP_Y - PLUNGER_BASE_Y,
    pad = new T.BoxGeometry(0.03, 0.008, 0.03);
  post.box([-0.16, -0.89, 0], [0.03, 0.06, 0.03], palette.alloy);
  post.box([-0.08, PLUNGER_BASE_Y, 0], [0.16, 0.02, 0.02], palette.alloy);
  rod.box([0, length / 2, 0], [0.014, length, 0.014], palette.steel);
  const tipCount = pad.index ? pad.index.count : pad.attributes.position.count;
  rod.add(pad, [0, length - 0.004, 0], palette.steel);
  const rodMesh = rod.finish(RADIAL_ID, material);
  rodMesh.position.set(0, PLUNGER_BASE_Y, 0);
  rodMesh.userData.tipStart = rodMesh.geometry.attributes.position.count - tipCount;
  rodMesh.userData.tipCount = tipCount;
  group.userData.subPartId = "radial_gauge";
  group.add(post.finish(RADIAL_ID, material), rodMesh);
  return {
    mesh: group,
    materials: [material],
    box: localBox(group),
    id: RADIAL_ID,
    major: [0, -0.14, 0],
    minor: [0, 0, 0],
    origin: [0, 0, 0],
  };
}

/* --------------------------------------------------------------- animate */

let cachedKey = "";
let cachedField: TruingField | null = null;
function fieldFor(params: L2Params) {
  // The deformation field is wheel-local. Angle only rotates the wheel.
  const key = KEYS.slice(1).map((k) => params[k] ?? 0).join("|");
  if (!cachedField || key !== cachedKey) {
    cachedKey = key;
    cachedField = truingField(params);
  }
  return cachedField;
}

const basisX = new T.Vector3();
const basisY = new T.Vector3();
const basisZ = new T.Vector3();
const hubPoint = new T.Vector3();
const rimPoint = new T.Vector3();
const axial = new T.Vector3();
const scale = new T.Vector3();
const instance = new T.Matrix4();
const zero = new T.Matrix4().makeScale(0, 0, 0);

function rimEnd(spoke: SpokeSpec, field: TruingField) {
  const radius = RIM_INNER + field.radialMm(spoke.rimAngle) * VISUAL;
  const [x, y] = polar(radius, spoke.rimAngle);
  return rimPoint.set(x, y, spoke.side * RIM_HOLE_Z + field.lateralMm(spoke.rimAngle) * VISUAL);
}

/** Orthonormal frame with +Y along `along` and +Z as close to the flange's outboard axis as possible. */
function frameAlong(along: T.Vector3, side: number) {
  basisY.copy(along).normalize();
  axial.set(0, 0, side);
  basisZ.copy(axial).addScaledVector(basisY, -axial.dot(basisY)).normalize();
  basisX.crossVectors(basisY, basisZ);
}

function setTipColor(mesh: T.Mesh, touched: boolean) {
  if (mesh.userData.touched === touched) return;
  mesh.userData.touched = touched;
  const attribute = mesh.geometry.attributes.color as T.BufferAttribute,
    color = new T.Color(touched ? TIP_TOUCHED : TIP_IDLE),
    start = mesh.userData.tipStart as number,
    end = start + (mesh.userData.tipCount as number);
  for (let i = start; i < end; i++) attribute.setXYZ(i, color.r, color.g, color.b);
  attribute.needsUpdate = true;
}

function updateRim(unit: Unit, field: TruingField) {
  const position = (unit.mesh.children[0] as T.Mesh).geometry.attributes
    .position as T.BufferAttribute;
  for (let i = 0; i < RIM_SEGMENTS; i++) {
    const theta = (i / RIM_SEGMENTS) * TAU,
      cos = Math.cos(theta),
      sin = Math.sin(theta),
      radial = field.radialMm(theta) * VISUAL,
      lateral = field.lateralMm(theta) * VISUAL;
    for (let e = 0; e < RIM_PROFILE.length; e++) {
      const [r0, z0] = RIM_PROFILE[e],
        [r1, z1] = RIM_PROFILE[(e + 1) % RIM_PROFILE.length],
        base = (e * RIM_SEGMENTS + i) * 2;
      position.setXYZ(base, (r0 + radial) * cos, (r0 + radial) * sin, z0 + lateral);
      position.setXYZ(base + 1, (r1 + radial) * cos, (r1 + radial) * sin, z1 + lateral);
    }
  }
  position.needsUpdate = true;
}

const looseColor = new T.Color(TENSION_LOOSE);
const tightColor = new T.Color(TENSION_TIGHT);
const spokeColor = new T.Color();

function updateSpokes(unit: Unit, field: TruingField, params: L2Params) {
  const side = unit.id === SPOKES_LEFT_ID ? -1 : 1,
    turns = (side < 0 ? params[KEYS[1]] : params[KEYS[2]]) ?? 0,
    broken = !!params[KEYS[5]];
  SPOKE_GROUPS.filter((group) => group.side === side).forEach((group, index) => {
    const mesh = unit.mesh.children[index] as T.InstancedMesh;
    group.spokes.forEach((spoke, i) => {
      if (broken && spoke.hole === BROKEN_HOLE) {
        mesh.setMatrixAt(i, zero);
        return;
      }
      const [hx, hy] = polar(FLANGE_RADIUS, spoke.hubAngle);
      hubPoint.set(hx, hy, side * FLANGE_Z);
      rimEnd(spoke, field);
      basisY.copy(rimPoint).sub(hubPoint);
      const length = basisY.length();
      frameAlong(basisY, side);
      instance
        .makeBasis(basisX, basisY, basisZ)
        .scale(scale.set(1, length / SPOKE_LENGTH, 1))
        .setPosition(hubPoint);
      mesh.setMatrixAt(i, instance);
      const tension = Math.min(1, Math.max(0, 0.5 + TENSION_STEP * turns * spoke.weight));
      mesh.setColorAt(i, spokeColor.copy(looseColor).lerp(tightColor, tension));
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.boundingBox = mesh.boundingSphere = null;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });
}

const nippleSpin = new T.Matrix4();
function updateNipples(unit: Unit, field: TruingField, params: L2Params) {
  const side = unit.id === NIPPLES_LEFT_ID ? -1 : 1,
    mesh = unit.mesh.children[0] as T.InstancedMesh;
  SPOKES.filter((s) => s.side === side).forEach((spoke, i) => {
    const [hx, hy] = polar(FLANGE_RADIUS, spoke.hubAngle);
    hubPoint.set(hx, hy, side * FLANGE_Z);
    rimEnd(spoke, field);
    basisY.copy(hubPoint).sub(rimPoint);
    frameAlong(basisY, side);
    const turns = params[side < 0 ? KEYS[1] : KEYS[2]] ?? 0;
    instance.makeBasis(basisX, basisY, basisZ)
      .multiply(nippleSpin.makeRotationY(TAU * turns * spoke.weight))
      .setPosition(rimPoint);
    mesh.setMatrixAt(i, instance);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.boundingBox = mesh.boundingSphere = null;
}

function updateCaliper(unit: Unit, field: TruingField, phi: number) {
  const lateral = field.lateralMm(INDICATOR_ANGLE - phi),
    exploded = Math.abs(unit.mesh.position.y) > 0.02;
  for (const [index, side] of [-1, 1].entries()) {
    const arm = unit.mesh.children[index + 1] as T.Mesh,
      push = exploded ? 0 : Math.max(0, side * lateral - CALIPER_GAP_MM) * VISUAL;
    arm.rotation.x = (side * push) / ARM_LENGTH;
    setTipColor(arm, push > 0);
  }
}

function updateRadial(unit: Unit, field: TruingField, phi: number) {
  const radial = field.radialMm(INDICATOR_ANGLE - phi),
    exploded = Math.abs(unit.mesh.position.y) > 0.02,
    push = exploded ? 0 : Math.max(0, radial - CALIPER_GAP_MM) * VISUAL,
    rod = unit.mesh.children[1] as T.Mesh;
  rod.position.y = PLUNGER_BASE_Y - push;
  setTipColor(rod, push > 0);
}

/* ----------------------------------------------------------------- bench */

const PARTS: DetailPart[] = [
  {
    id: RIM_ID,
    subPartId: "rim_hoop",
    label: "轮圈",
    description:
      "32 孔环形刚体。本工位把侧向与径向偏差按 5 倍放大显示，读数始终是真实毫米值；亮带标出当前作业区。",
    axis: [0, 0, 0],
  },
  {
    id: HUB_ID,
    subPartId: "hub_flange",
    label: "花鼓与法兰",
    description:
      "左右法兰各 16 孔，右侧法兰整体错开半个孔距；辐条拉力经法兰传到轮圈。轮轴支柱只负责支撑，不是测量头。",
    axis: [0, 0, 0],
  },
  {
    id: SPOKES_LEFT_ID,
    subPartId: "spokes_left",
    label: "左侧辐条（16 根）",
    description:
      "三交叉编法：每根辐条与同侧反向辐条交叉三次，越一、越二、压第三。收紧左侧辐条帽会把轮圈拉向左侧。",
    axis: [0, 0, -0.22],
  },
  {
    id: SPOKES_RIGHT_ID,
    subPartId: "spokes_right",
    label: "右侧辐条（16 根）",
    description:
      "与左侧镜像。收紧右侧辐条帽会把轮圈拉向右侧；两侧同紧则把轮圈拉回圆心，用于修正径向高点。",
    axis: [0, 0, 0.22],
  },
  {
    id: NIPPLES_LEFT_ID,
    subPartId: "nipples_left",
    label: "左侧辐条帽",
    description:
      "辐条帽从胎侧穿入轮圈内侧壁，头部顶在胎床一侧，扳手从花鼓侧卡住方身。右旋螺纹：从胎侧看顺时针为旋紧。",
    axis: [0, 0, -0.4],
  },
  {
    id: NIPPLES_RIGHT_ID,
    subPartId: "nipples_right",
    label: "右侧辐条帽",
    description:
      "与左侧镜像。从花鼓侧（轮圈内侧）看，旋紧方向与胎侧视角相反，务必先确认观察端再动手。",
    axis: [0, 0, 0.4],
  },
  {
    id: CALIPER_ID,
    subPartId: "truing_stand_caliper",
    label: "调圈台与侧向卡尺",
    description:
      "左右测头从两侧接近轮圈侧壁，间隙 0.5 mm；轮圈推开弹簧臂即判定触碰，测头同时高亮。",
    axis: [0, -0.3, 0],
  },
  {
    id: RADIAL_ID,
    subPartId: "radial_gauge",
    label: "径向跳动指示器",
    description:
      "位于轮圈下方并沿半径方向顶住轮圈外缘，测量上下跳；高点会把顶杆向下压。",
    axis: [0, -0.14, 0],
  },
];

const controls: L2ControlSpec[] = [
  { key: KEYS[0], kind: "slider", label: "轮圈转角", initial: 0 },
  { key: KEYS[1], kind: "slider", label: "左侧辐条帽", initial: 0 },
  { key: KEYS[2], kind: "slider", label: "右侧辐条帽", initial: 0 },
  { key: KEYS[3], kind: "slider", label: "侧向偏摆故障", initial: 0.5 },
  { key: KEYS[4], kind: "slider", label: "径向跳动故障", initial: 0.5 },
  { key: KEYS[5], kind: "toggle", label: "断条", initial: 0 },
  { key: KEYS[6], kind: "toggle", label: "轮圈严重变形", initial: 0 },
];

function evaluateState(params: L2Params): SimulationState {
  const field = truingField(params),
    phi = (params[KEYS[0]] ?? 0) * TAU,
    theta = INDICATOR_ANGLE - phi,
    lateralMm = field.lateralMm(theta),
    radialMm = field.radialMm(theta),
    left = params[KEYS[1]] ?? 0,
    right = params[KEYS[2]] ?? 0;
  let lateralPeakMm = 0,
    radialPeakMm = 0;
  for (let i = 0; i < RIM_SEGMENTS; i++) {
    const a = (i / RIM_SEGMENTS) * TAU;
    lateralPeakMm = Math.max(lateralPeakMm, Math.abs(field.lateralMm(a)));
    radialPeakMm = Math.max(radialPeakMm, Math.abs(field.radialMm(a)));
  }
  const warnings: { code: string; messageZh: string; stop: boolean }[] = [];
  if (params[KEYS[5]])
    warnings.push({ code: "truing.broken_spoke", messageZh: TRUING_STOP_MESSAGE, stop: true });
  if (params[KEYS[6]])
    warnings.push({ code: "truing.rim_deformed", messageZh: TRUING_STOP_MESSAGE, stop: true });
  if (lateralPeakMm > 1)
    warnings.push({
      code: "truing.lateral_over",
      messageZh: `侧向偏摆峰值 ${lateralPeakMm.toFixed(2)} mm 超过 1 mm，先找到高点再分次校正。`,
      stop: false,
    });
  if (radialPeakMm > 1)
    warnings.push({
      code: "truing.radial_over",
      messageZh: `径向跳动峰值 ${radialPeakMm.toFixed(2)} mm 超过 1 mm，先找到高点再分次校正。`,
      stop: false,
    });
  return {
    readings: {
      lateralMm,
      radialMm,
      lateralPeakMm,
      radialPeakMm,
      leftTension: 0.5 + TENSION_STEP * left * TENSION_GAIN["-1"],
      rightTension: 0.5 + TENSION_STEP * right * TENSION_GAIN["1"],
      touchLateral: Math.abs(lateralMm) >= CALIPER_GAP_MM ? Math.sign(lateralMm) : 0,
      touchRadial: radialMm >= CALIPER_GAP_MM ? 1 : 0,
      wheelAngleDeg: (params[KEYS[0]] ?? 0) * 360,
    },
    warnings,
  };
}

const drawnField = new WeakMap<Unit, TruingField>();

export const wheelTruingBench: L2SubsystemDefinition & { id: "wheel_truing" } = {
  id: "wheel_truing",
  title: "辐条拿龙",
  subtitle: "32 孔三交叉 · 侧向与径向跳动",
  availableWhen: () => true,
  parents: ["wheel_front_rim_hub", "wheel_rear_rim_hub"],
  resolveParent(id, parts) {
    if (!PARTS.some((p) => p.id === id)) return;
    return (
      parts.find((p) => p.baseId === "wheel_front_rim_hub")?.partId ??
      parts.find((p) => p.baseId === "wheel_rear_rim_hub")?.partId
    );
  },
  defaultCamera: {
    target: [0, -0.12, 0],
    direction: [-0.75, 0.3, 0.6],
    width: 2.1,
    height: 2.1,
  },
  parts: PARTS,
  controls,
  evaluateState,
  buildGroups: () => [
    buildRim(),
    buildHub(),
    buildSpokes(-1),
    buildSpokes(1),
    buildNipples(-1),
    buildNipples(1),
    buildCaliper(),
    buildRadialGauge(),
  ],
  animate(unit, params) {
    const field = fieldFor(params),
      phi = (params[KEYS[0]] ?? 0) * TAU;
    const changed = drawnField.get(unit) !== field;
    if (changed) drawnField.set(unit, field);
    switch (unit.id) {
      case RIM_ID:
        if (changed) {
          updateRim(unit, field);
          const geometry = (unit.mesh.children[0] as T.Mesh).geometry;
          geometry.computeBoundingBox();
          geometry.boundingSphere = null;
        }
        unit.mesh.rotation.z = phi;
        break;
      case HUB_ID:
        unit.mesh.rotation.z = phi;
        break;
      case SPOKES_LEFT_ID:
      case SPOKES_RIGHT_ID:
        if (changed) updateSpokes(unit, field, params);
        unit.mesh.rotation.z = phi;
        break;
      case NIPPLES_LEFT_ID:
      case NIPPLES_RIGHT_ID:
        if (changed) updateNipples(unit, field, params);
        unit.mesh.rotation.z = phi;
        break;
      case CALIPER_ID:
        updateCaliper(unit, field, phi);
        break;
      case RADIAL_ID:
        updateRadial(unit, field, phi);
        break;
    }
  },
};

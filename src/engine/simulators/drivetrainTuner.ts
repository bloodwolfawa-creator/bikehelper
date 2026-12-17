import * as T from "three";
import { isRoad, roadCogs, ROAD_RINGS } from "../../data/road";
import { roadKit, type RoadKit } from "../variants/drivetrainRoad";
import { cage as buildCage, stack } from "../../assets/systems/drive/rear";
import { Solids } from "../../assets/systems/drive/solids";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  GUIDE as RD_GUIDE,
  RD_ACROSS,
  RD_B,
  RD_B_AXIS,
  RD_B_SCREW,
  RD_BT_DIR,
  RD_CHAIN_PLANE_Z,
  RD_COG_TIP,
  RD_LINK_LEN,
  RD_LINK_UP,
  RD_P,
  RD_PIN_AXIS,
  RD_PULLEY_TIP,
  RD_STOP,
  RD_STOP_DIR,
  TENSION as RD_TENSION,
  rdAlong,
  rearDerailleur,
  shifterCable,
} from "../bike";
import { boneShape, pinPositions, type Sprocket } from "../chain";
import {
  AXLE_Y as axle,
  BB as bb,
  CHAIN_PITCH,
  CHAIN_Z,
  REAR_X as rear,
  RIM,
  TIRE,
  pitchRadius,
} from "../frameDatums";
import { Fabricator, palette, partMaterial, tau } from "../geometry";
import { MATERIALS } from "../materials";
import { localBox, type Unit } from "../sceneTypes";
import type {
  DetailPart,
  L2ControlSpec,
  L2Params,
  L2SubsystemDefinition,
  SimulationState,
} from "../subsystems/types";

const PREFIX = "l2.drivetrain.";
const RD = "rear_derailleur";
const SHIFTER = "shifter_cable";
const SINGLE_SPEED = "single_speed_kit";
const RIG = PREFIX + "rig";
const CHAIN = PREFIX + "chain";

/* --- 档位与飞轮 -------------------------------------------------------------
   从外向内编号，0 = 最小飞轮。整车模型的飞轮数组则从最大飞轮开始。 */
export const GEARS = [11, 13, 15, 18, 21, 24, 28, 32, 38, 45, 51] as const;
export const LAST_GEAR = GEARS.length - 1;
const kitFor = (params:L2Params) => params._road ? roadKit(params._roadCassette) : undefined;
export function gearsFor(params: L2Params): readonly number[] {
  return kitFor(params)?.gears ?? GEARS;
}
const RING_TEETH = 32;
const PULLEY_TEETH = 11;

const RING_R = pitchRadius(RING_TEETH);
const PULLEY_R = pitchRadius(PULLEY_TEETH);
/** 模型单位 → 毫米，与 frameDatums.mm() 互逆。 */
const TO_MM = 622 / (2 * RIM);
/** 飞轮片间距，与 bike.ts 的 cogZ 步长一致。 */
const COG_STEP = 0.0085;
/** 档位 → 飞轮平面 z。允许外推到档位区间之外，用于掉链 / 打辐条。 */
export const cogZ = (index: number, last = LAST_GEAR) => RD_CHAIN_PLANE_Z + (last - index) * COG_STEP;

/* --- 工位设定（非厂商规格） ------------------------------------------------- */
/** 微调旋钮每圈对应的档位变化量。 */
export const BARREL_TRIM = 0.25;
/** 微调旋钮每圈改变的有效线管长度（mm）。 */
export const BARREL_PITCH_MM = 0.8;
/** 拉线在两端都略微过行程，靠 H / L 限位兜住。 */
const OVER_TRAVEL = 0.6;
/** 导轮—最大飞轮齿尖间隙的工位交互绿区（mm）。 */
export const B_GAP_GREEN: readonly [number, number] = [6, 12];
/** 绿区端点含界：反解误差在 1e-9 mm 量级，留一点余量让 6 / 12 mm 不被判成越界。 */
const B_GAP_EPS = 1e-6;
export const B_GAP_RANGE: readonly [number, number] = [0, 16];
export const LIMIT_MIN = -1.5;
export const LIMIT_MAX = LAST_GEAR + 1.5;
export const BARREL_RANGE: readonly [number, number] = [-2, 2];
export const PRESS_RANGE: readonly [number, number] = [0, 8];
/** 未固线时按动指拨的告警阈值与卷死阈值。 */
export const WIND_WARN = 2;
export const WIND_FAULT = 3;

/* --- 后拨运动学骨架 ---------------------------------------------------------
   B 枢轴、P 枢轴、连杆与两个导轮全部取自 bike.ts 的导出，调校台只做解析建模，
   供物理读数与场景动画共用，保证数字与画面同源。 */
const B_AXLE = new T.Vector3(...RD_B);
const P_PIVOT = new T.Vector3(...RD_P);
const GUIDE = new T.Vector3(RD_GUIDE[0], RD_GUIDE[1], RD_CHAIN_PLANE_Z);
const TENSION = new T.Vector3(RD_TENSION[0], RD_TENSION[1], RD_CHAIN_PLANE_Z);
const LINK = RD_LINK_UP.clone().multiplyScalar(RD_LINK_LEN);
/** 平行四边形的摆动轴（连杆平面内、垂直于连杆）。 */
const ACROSS = RD_ACROSS.clone();
/** B 枢轴销轴方向。 */
const PIN_AXIS = RD_PIN_AXIS.clone();
/** 平行四边形连杆上的点：t 沿连杆 0→1，s 为两根连杆的横向偏置。 */
const along = (t: number, s: number) => new T.Vector3(...rdAlong(t, s));
/** H / L 限位螺钉在连杆子组上的静止位置。 */
const H_SCREW = along(0.36, 1);
const L_SCREW = along(0.52, 1);
const SCREW_LIFT = 0.06;
/**
 * B 张力转轴：bike.ts 导出的 B 轴，指向内侧；右手正转即 B 螺钉锁入，导轮被推离
 * 最大飞轮，间隙增大。
 */
const B_AXIS = new T.Vector3(...RD_B_AXIS);
const BT_DIR = RD_BT_DIR.clone();
const B_SCREW = RD_B_SCREW.clone();
const B_SCREW_LIFT = 0.027;
/** 后拨线管座与微调旋钮。 */
const STOP_DIR = RD_STOP_DIR.clone();
const STOP = RD_STOP.clone().addScaledVector(STOP_DIR, 0.038);
const BARREL_LEN = 0.034;
/** 后拨夹线座。 */
const ANCHOR = new T.Vector3(P_PIVOT.x + 0.056, P_PIVOT.y + 0.029, 0.152);
/** 指拨微调旋钮的出线方向（常量取自 bike.ts 的 shifterCable）。 */
const SH_CABLE_DIR = new T.Vector3(0.12, -0.095, -0.088).normalize();
const SH_BARREL_LEN = 0.034;

interface Pose {
  bAngle: number;
  swing: number;
  bQ: T.Quaternion;
  sQ: T.Quaternion;
  travel: T.Vector3;
  pivot: T.Vector3;
  guide: T.Vector3;
  tension: T.Vector3;
}
const newPose = (): Pose => ({
  bAngle: 0,
  swing: 0,
  bQ: new T.Quaternion(),
  sQ: new T.Quaternion(),
  travel: new T.Vector3(),
  pivot: new T.Vector3(),
  guide: new T.Vector3(),
  tension: new T.Vector3(),
});
const scratchA = newPose();
const scratchB = newPose();
const linkB = new T.Vector3();
const acrossB = new T.Vector3();

/**
 * 后拨姿态：B 螺钉把整个本体绕 B 销轴推开 bAngle，拉线再让平行四边形绕
 * across 轴摆过 swing，把 P 关节连同导板整体平移 travel。
 */
function poseInto(out: Pose, bAngle: number, swing: number, road?: RoadKit) {
  out.bAngle = bAngle;
  out.swing = swing;
  out.bQ.setFromAxisAngle(B_AXIS, bAngle);
  linkB.copy(LINK).applyQuaternion(out.bQ);
  acrossB.copy(ACROSS).applyQuaternion(out.bQ);
  out.sQ.setFromAxisAngle(acrossB, swing);
  out.travel.copy(linkB).applyQuaternion(out.sQ).sub(linkB);
  out.pivot.copy(P_PIVOT).sub(B_AXLE).applyQuaternion(out.bQ).add(B_AXLE).add(out.travel);
  if (road) {
    out.guide.set(...road.guide, CHAIN_Z);
    out.tension.set(...road.tension, CHAIN_Z);
  } else {
    out.guide.copy(GUIDE);
    out.tension.copy(TENSION);
  }
  out.guide.sub(B_AXLE).applyQuaternion(out.bQ).add(B_AXLE).add(out.travel);
  out.tension.sub(B_AXLE).applyQuaternion(out.bQ).add(B_AXLE).add(out.travel);
  return out;
}

/** 求摆角，使导轮落在给定飞轮平面 z 上。guide.z 随 swing 单调递减。 */
function solveSwing(targetZ: number, bAngle: number, road?: RoadKit) {
  let lo = -0.9,
    hi = 0.35;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    if (poseInto(scratchA, bAngle, mid, road).guide.z > targetZ) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** 导轮在最大飞轮位时，与最大飞轮齿尖圆之间的间隙（mm）。 */
function gapAt(bAngle: number, road?: RoadKit) {
  const target = road ? CHAIN_Z : RD_CHAIN_PLANE_Z;
  poseInto(scratchB, bAngle, solveSwing(target, bAngle, road), road);
  const reach = Math.hypot(scratchB.guide.x - rear, scratchB.guide.y - axle);
  return (reach - (road?.tip ?? RD_COG_TIP) - RD_PULLEY_TIP) * TO_MM;
}

/** 反解给定间隙的 B 转角。间隙随 bAngle 单调递增（B 螺钉锁入 → 间隙增大）。 */
function angleForGap(gapMm: number, lo: number, hi: number, road?: RoadKit) {
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (gapAt(mid, road) < gapMm) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/**
 * B 转角的可解范围。下限取 0 mm 间隙处，再往里导轮就会贴齿穿模；上限留到 18 mm
 * 以外，工位 6–12 mm 绿区与 0–16 mm 控件范围都落在其中。
 */
const B_ANGLE_MAX = 0.45;
const B_ANGLE_MIN = angleForGap(0, -0.3, B_ANGLE_MAX);

/** 当前后拨模型能撑到的最大 B 间距（mm）。 */
const B_GAP_MODEL_MAX = gapAt(B_ANGLE_MAX);
const roadRanges = new Map<RoadKit,{angleMin:number,gapMax:number}>();
function bRange(road:RoadKit) {
  const range = roadRanges.get(road);
  if (range) return range;
  const limits = {angleMin:angleForGap(0,-0.3,B_ANGLE_MAX,road), gapMax:gapAt(B_ANGLE_MAX,road)};
  roadRanges.set(road,limits);
  return limits;
}

/* --- 物理读数 --------------------------------------------------------------- */
export interface DrivetrainView {
  index: number;
  seated: number;
  reach: number;
  bAngle: number;
  swing: number;
  gapMm: number;
  barrelExt: number;
  clamped: boolean;
  presses: number;
}

function solve(params: L2Params): DrivetrainView {
  const road = kitFor(params), last = gearsFor(params).length - 1;
  const high = params.highLimit ?? 0;
  const low = params.lowLimit ?? last;
  const barrel = params.barrelTurns ?? 0;
  const gear = params.gearIndex ?? last;
  const clamped = (params.cableClamped ?? 1) >= 0.5;
  const presses = params.shiftInput ?? 0;
  const pull = gear + barrel * BARREL_TRIM;
  // 拉线只能向内拉：完全松线时导轮靠回位弹簧顶在 H 限位上；拉到最大档时
  // 拉线还会略微过行程，靠 L 限位兜住。
  // 线头未锁紧时，拉线在后拨夹线座处空滑：指拨怎么按、微调旋钮怎么调，导轮都
  // 停在 H 限位上不动。
  const reach = !clamped || pull <= 0
    ? -Infinity
    : pull >= last
      ? pull + OVER_TRAVEL
      : pull;
  const index = Math.min(Math.max(reach, high), low);
  const seated = Math.min(last, Math.max(0, Math.round(index)));
  const bAngle = angleForGap(params.bGapMm ?? 9, road ? bRange(road).angleMin : B_ANGLE_MIN, B_ANGLE_MAX, road);
  return {
    index,
    seated,
    reach,
    bAngle,
    swing: solveSwing(cogZ(index, last) + (road ? CHAIN_Z - RD_CHAIN_PLANE_Z : 0), bAngle, road),
    gapMm: gapAt(bAngle, road),
    barrelExt: (barrel * BARREL_PITCH_MM) / TO_MM,
    clamped,
    presses,
  };
}

let cacheKey = "";
let cacheView: DrivetrainView | null = null;
/** 同一组参数只解一次，动画与读数共用。 */
export function viewOf(params: L2Params): DrivetrainView {
  const key = [
    params._road,
    params._roadCassette,
    params.highLimit,
    params.lowLimit,
    params.barrelTurns,
    params.bGapMm,
    params.gearIndex,
    params.cableClamped,
    params.shiftInput,
  ].join("|");
  if (!cacheView || key !== cacheKey) {
    cacheKey = key;
    cacheView = solve(params);
  }
  return cacheView;
}

/** 后拨调校台的实时读数与告警。 */
export function readDrivetrain(params: L2Params): SimulationState {
  const v = viewOf(params);
  const gears = gearsFor(params), last = gears.length - 1;
  const road = kitFor(params);
  const maxGap = road ? bRange(road).gapMax : B_GAP_MODEL_MAX;
  const high = params.highLimit ?? 0;
  const low = params.lowLimit ?? last;
  const warnings: { code: string; messageZh: string; stop: boolean }[] = [];

  if (v.index > last + 0.35)
    warnings.push({
      code: "spoke_strike",
      messageZh:
        "L 限位过松：导轮越过最大飞轮，链条向内打辐条。把 L 螺钉旋入（↺ 顺时针）收紧。",
      stop: true,
    });
  if (v.index < -0.35)
    warnings.push({
      code: "chain_drop_out",
      messageZh:
        "H 限位过松：导轮越过最小飞轮，链条向外掉链。把 H 螺钉旋入（↺ 顺时针）收紧。",
      stop: true,
    });
  if (high > low + 1e-6)
    warnings.push({
      code: "limits_crossed",
      messageZh: `H 限位（${high.toFixed(2)}）已经越到 L 限位（${low.toFixed(2)}）内侧：两个限位互相顶死，导轮行程被清空。把 H 旋出（↻）或把 L 旋出（↻）分开。`,
      stop: false,
    });
  if (v.index > v.reach + 1e-6 && high > 0.05)
    warnings.push({
      code: "h_limit_tight",
      messageZh: `H 限位过紧：导轮到不了第 ${Math.round(high) + 1} 档（最小飞轮侧）。把 H 螺钉旋出（↻ 逆时针）放松。`,
      stop: false,
    });
  // L 限位只要还停在最大飞轮上就只是兜住过行程；只有被调进内侧才算过紧。
  if (v.index < v.reach - 1e-6 && low < last - 1e-6)
    warnings.push({
      code: "l_limit_tight",
      messageZh: `L 限位过紧：导轮到不了第 ${Math.round(low) + 1} 档（最大飞轮侧）。把 L 螺钉旋出（↻ 逆时针）放松。`,
      stop: false,
    });
  const pull = (params.gearIndex ?? last) + (params.barrelTurns ?? 0) * BARREL_TRIM;
  if (v.clamped && pull > last + 1e-6)
    warnings.push({
      code: "barrel_tight",
      messageZh: "微调旋钮过紧：拉线已经把导轮顶死在 L 限位上，再旋出就会向内打辐条。把旋钮旋入（↺ 顺时针）放松。",
      stop: false,
    });
  if (v.gapMm < B_GAP_GREEN[0] - B_GAP_EPS)
    warnings.push({
      code: "b_gap_tight",
      messageZh: `B 间距 ${v.gapMm.toFixed(1)} mm 过近：导轮会打齿。把 B 螺钉锁入（↺ 顺时针）把间隙撑开。`,
      stop: false,
    });
  else if (v.gapMm > B_GAP_GREEN[1] + B_GAP_EPS)
    warnings.push({
      code: "b_gap_loose",
      messageZh: `B 间距 ${v.gapMm.toFixed(1)} mm 过远：变速迟钝、容易跳挡。把 B 螺钉旋出（↻ 逆时针）把间隙收小。`,
      stop: false,
    });
  if ((params.bGapMm ?? 9) > maxGap + 1e-6)
    warnings.push({
      code: "b_gap_model_limit",
      messageZh: `当前后拨模型最多只能把 B 间距撑到 ${maxGap.toFixed(1)} mm，已超出工位 0–16 mm 的可调范围。`,
      stop: false,
    });
  if (!v.clamped) {
    warnings.push({
      code: "cable_unclamped",
      messageZh: "线头尚未在后拨夹线座锁紧：此时按指拨，拉线只会打滑，导轮不动。",
      stop: false,
    });
    if (v.presses >= WIND_FAULT)
      warnings.push({
        code: "wind_shifter",
        messageZh: `未固线却连续按动指拨 ${v.presses} 次：线芯在指拨内被卷死（卷指拨）。必须拆开指拨壳体清理后重新走线。`,
        stop: true,
      });
    else if (v.presses >= WIND_WARN)
      warnings.push({
        code: "wind_warn",
        messageZh: `未固线已按动 ${v.presses} 次：线芯开始缠进指拨棘轮，再按下去会卷死。`,
        stop: false,
      });
  }

  return {
    readings: {
      index: v.index,
      seated: v.seated,
      cogTeeth: gears[v.seated],
      bGapMm: v.gapMm,
      bAngleRad: v.bAngle,
      barrelTurns: params.barrelTurns ?? 0,
      housingMm: (params.barrelTurns ?? 0) * BARREL_PITCH_MM,
      highLimit: high,
      lowLimit: low,
      presses: v.presses,
      clamped: v.clamped ? 1 : 0,
    },
    warnings,
  };
}

/* --- 场景构件 --------------------------------------------------------------- */
const PLATE_T = 0.075;
const ROLLER_W = 0.172;
const PIN_LEN = ROLLER_W + PLATE_T * 2 + 0.04;
const Z_INNER = ROLLER_W / 2 + PLATE_T / 2;
const Z_OUTER = ROLLER_W / 2 + PLATE_T * 1.5;
const MAX_LINKS = 240;

function tinted(raw: T.BufferGeometry, color: string) {
  const geo = raw.index ? raw.toNonIndexed() : raw;
  if (geo !== raw) raw.dispose();
  const rgb = new T.Color(color),
    values = new Float32Array(geo.attributes.position.count * 3);
  for (let i = 0; i < values.length; i += 3) rgb.toArray(values, i);
  geo.setAttribute("color", new T.BufferAttribute(values, 3));
  return geo;
}

function buildCassette() {
  const COG_Z0 = cogZ(0);
  const f = new Fabricator();
  GEARS.forEach((teeth, index) => {
    const slot = LAST_GEAR - index;
    f.gear(
      [rear, axle, RD_CHAIN_PLANE_Z + slot * COG_STEP],
      pitchRadius(teeth) * 1.05,
      teeth,
      index % 2 ? palette.alloy : palette.steel,
      0.006,
      0.45,
    );
  });
  f.rod(
    [rear, axle, COG_Z0 + 0.006],
    [rear, axle, COG_Z0 + 0.016],
    0.026,
    palette.graphite,
  );
  return f.finish(PREFIX + "cassette");
}

/** 后轮驱动侧辐条：只画到 45 cm 半径，足以覆盖最大飞轮，打辐条时看得见。 */
function buildSpokes() {
  const f = new Fabricator();
  const rim = TIRE - 0.066;
  f.rod([rear, axle, 0], [rear, axle, 0.17], 0.038, palette.steel);
  f.rod([rear, axle, 0.07], [rear, axle, 0.08], 0.075, palette.graphite);
  for (let i = 0; i < 16; i++) {
    const a = (tau * i) / 16 + 0.045,
      b = a + (i % 2 ? 0.56 : -0.56),
      outer = 0.45,
      z = 0.08 * (1 - (outer - 0.065) / (rim - 0.065));
    f.rod(
      [rear + 0.065 * Math.cos(b), axle + 0.065 * Math.sin(b), 0.08],
      [rear + outer * Math.cos(a), axle + outer * Math.sin(a), z],
      0.0058,
      palette.steel,
      undefined,
      5,
    );
  }
  return f.finish(PREFIX + "spokes");
}

/** 一根沿 +Y 的单位圆柱，拉伸成任意长度的拉线 / 量规。 */
function stretchRod(id: string, color: string) {
  const f = new Fabricator();
  f.add(new T.CylinderGeometry(1, 1, 1, 10), [0, 0, 0], color);
  return f.finish(id);
}

/** 一只带滚花的调校环，绕自身 +Y 轴转动时能看出在拧。 */
function knurl(id: string, radius: number, height: number, teeth: number, color: string) {
  const f = new Fabricator();
  f.add(new T.CylinderGeometry(radius, radius, height, 24), [0, 0, 0], color);
  for (let i = 0; i < teeth; i++) {
    const a = (i * tau) / teeth;
    f.add(
      new T.BoxGeometry(radius * 0.24, height, radius * 0.24),
      [Math.cos(a) * radius, 0, Math.sin(a) * radius],
      color,
      new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), -a),
    );
  }
  return f.finish(id);
}

const Y_AXIS = new T.Vector3(0, 1, 0);
const dirTmp = new T.Vector3();
function aim(mesh: T.Mesh, from: T.Vector3, to: T.Vector3, radius: number) {
  dirTmp.subVectors(to, from);
  const length = dirTmp.length();
  mesh.position.copy(from).addScaledVector(dirTmp, 0.5);
  mesh.quaternion.setFromUnitVectors(Y_AXIS, dirTmp.normalize());
  mesh.scale.set(radius, length, radius);
}

/** 线管走线：指拨旋钮 → 后拨线管座，随微调旋钮伸出而变长。 */
function housingGeometry(points: T.Vector3[], barrelA: T.Vector3, barrelB: T.Vector3) {
  const tube = tinted(
    new T.TubeGeometry(new T.CatmullRomCurve3(points), 72, 0.0068, 8, false),
    palette.rubber,
  );
  const barrel = tinted(
    new T.CylinderGeometry(0.0085, 0.0085, barrelA.distanceTo(barrelB), 14),
    palette.brass,
  );
  barrel.applyQuaternion(
    new T.Quaternion().setFromUnitVectors(
      Y_AXIS,
      barrelB.clone().sub(barrelA).normalize(),
    ),
  );
  barrel.translate(
    (barrelA.x + barrelB.x) / 2,
    (barrelA.y + barrelB.y) / 2,
    (barrelA.z + barrelB.z) / 2,
  );
  const merged = mergeGeometries([tube, barrel])!;
  tube.dispose();
  barrel.dispose();
  return merged;
}

interface Rig {
  bKnuckle: T.Object3D;
  para: T.Object3D;
  pKnuckle: T.Object3D;
  cage: T.Object3D;
  thumb: T.Object3D;
  release: T.Object3D;
  guide: T.Object3D;
  tension: T.Object3D;
  pins: [number,number][];
  links: number;
  reset: number;
  cogAngle: number;
  lastChainPose: [number, number, number] | null;
  barrelA: T.Vector3;
  barrelB: T.Vector3;
  bodyPivot: T.Vector3;
  barDir: T.Vector3;
  plates: T.InstancedMesh<T.BufferGeometry, T.MeshPhysicalMaterial>;
  rollers: T.InstancedMesh<T.BufferGeometry, T.MeshPhysicalMaterial>;
  barrel: T.Mesh;
  housing: T.Mesh;
  wire: T.Mesh;
  hScrew: T.Mesh;
  lScrew: T.Mesh;
  bScrew: T.Mesh;
  gauge: T.Mesh;
  cover: T.Mesh;
  housingKey: string;
}
let rig: Rig | null = null;
const smooth = { bAngle: 0, swing: 0, gear: 0, started: false };
const pulse = { thumb: 0, release: 0, cover: 0, lastGear: 0, lastPresses: 0, clock: 0 };

function buildGroups(selection?: Record<string, string>): Unit[] {
  const road = isRoad(selection) ? roadKit(roadCogs(selection)[0]) : undefined;
  const [rd] = rearDerailleur(RD, [0, 0, 0], [0, 0, 0]);
  const [sh] = shifterCable(SHIFTER, [0, 0, 0], [0, 0, 0]);
  const named = (unit: Unit, id: string) => {
    const hit = unit.mesh.getObjectByName(id);
    if (!hit) throw new Error("drivetrainTuner: 子组缺失 — " + id);
    return hit;
  };
  if (road) {
    // Preserve the adjustable parallelogram and cable hardware. The road
    // pulleys and cassette use the same seats and pivots as the mounted set.
    const cage = named(rd, "cage_and_pulleys_group");
    cage.removeFromParent();
    cage.traverse(o => { if (o instanceof T.Mesh) o.geometry.dispose(); });
    buildCage(new Solids("low"), rd.mesh, ROAD_RINGS[0], road);
    rd.box = localBox(rd.mesh);
  }
  const cableGroup = named(sh, "shifter_barrel_cable_group") as T.Group;
  const bodyGroup = named(sh, "shifter_body_group") as T.Group;
  const bKnuckle = named(rd, "b_knuckle_group"),
    para = named(rd, "parallelogram_group"),
    pKnuckle = named(rd, "p_knuckle_clutch_group"),
    cage = named(rd, "cage_and_pulleys_group"),
    thumb = named(sh, "shifter_thumb_lever_group"),
    release = named(sh, "shifter_release_lever_group");

  // 后拨留在整车坐标上，飞轮才能落在后轴上；指拨挪到后拨右前方做工作台并排。
  const shOffset = new T.Vector3(-0.86, 0.78, 0.2).sub(bodyGroup.position);
  for (const unit of [rd, sh]) {
    unit.major = [0, 0, 0];
    unit.minor = [0, 0, 0];
  }
  sh.origin = shOffset.toArray();
  // V1 的线管组把线管铺满整车：这里整组隐藏，改由 rig 里的一根短线管接管。
  cableGroup.visible = false;
  const box = new T.Box3();
  sh.mesh.updateMatrixWorld(true);
  sh.mesh.traverse((o) => {
    if (!(o instanceof T.Mesh) || !o.visible || o.parent === cableGroup) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    box.union(o.geometry.boundingBox!.clone().applyMatrix4(o.matrixWorld));
  });
  sh.box = box;

  const barrelA = cableGroup.position.clone().add(shOffset);
  const barrelB = barrelA.clone().addScaledVector(SH_CABLE_DIR, SH_BARREL_LEN);
  const bodyPivot = bodyGroup.position.clone().add(shOffset);
  const barDir = new T.Vector3(-0.05, 0.04, 0.26).normalize();

  const cassette = road
    ? stack(new Solids("low"), "cassette_12s", ROAD_RINGS[0], false, road)
    : buildCassette();
  const spokes = buildSpokes();
  const chain = new T.Group();
  const p = CHAIN_PITCH;
  const plateGeo = new T.ExtrudeGeometry(boneShape(p, 0.335 * p, 0.228 * p), {
    depth: PLATE_T * p,
    bevelEnabled: false,
    curveSegments: 10,
  });
  plateGeo.translate(0, 0, (-PLATE_T * p) / 2);
  const roller = new T.CylinderGeometry(0.3 * p, 0.3 * p, ROLLER_W * p, 12);
  roller.rotateX(Math.PI / 2);
  const pin = new T.CylinderGeometry(0.145 * p, 0.145 * p, PIN_LEN * p, 10);
  pin.rotateX(Math.PI / 2);
  const rollerGeo = mergeGeometries([roller, pin])!;
  roller.dispose();
  pin.dispose();
  const plates = new T.InstancedMesh(
    plateGeo,
    new T.MeshPhysicalMaterial({ ...MATERIALS.chainPlateBright.params, color:0x40586b }),
    MAX_LINKS * 2,
  );
  const rollers = new T.InstancedMesh(
    rollerGeo,
    new T.MeshPhysicalMaterial({ ...MATERIALS.chainRoller.params, color:0xd2b680 }),
    MAX_LINKS,
  );
  for (const mesh of [plates, rollers]) {
    mesh.frustumCulled = false;
    mesh.receiveShadow = false;
    chain.add(mesh);
  }

  const barrel = knurl(PREFIX + "barrel", 0.0105, 0.024, 12, palette.brass);
  const housing = new T.Mesh(
    housingGeometry(
      [barrelB.clone(), barrelB.clone().add(new T.Vector3(0.1, -0.05, 0)), barrelB.clone().add(new T.Vector3(0.2, -0.02, 0))],
      barrelA,
      barrelB,
    ),
    partMaterial("anodizedAluminumGraphite"),
  );
  const wire = stretchRod(PREFIX + "wire", palette.bright);
  const hScrew = knurl(PREFIX + "h", 0.0125, 0.007, 10, palette.bright);
  const lScrew = knurl(PREFIX + "l", 0.0125, 0.007, 10, palette.bright);
  const bScrew = knurl(PREFIX + "b", 0.0095, 0.008, 10, palette.bright);
  const gauge = stretchRod(PREFIX + "gauge", palette.bright);
  const cover = knurl(PREFIX + "cover", 0.03, 0.005, 18, palette.graphite);
  // The gauge, housing and screws share one catalogue entry. Keep individual
  // targets for direct manipulation without inventing new knowledge IDs.
  hScrew.userData.tuneKey = "highLimit";
  lScrew.userData.tuneKey = "lowLimit";
  bScrew.userData.tuneKey = gauge.userData.tuneKey = "bGapMm";
  barrel.userData.tuneKey = "barrelTurns";
  const rigGroup = new T.Group();
  for (const mesh of [barrel, housing, wire, hScrew, lScrew, bScrew, gauge, cover])
    rigGroup.add(mesh);

  const bench = new T.Box3(
    new T.Vector3(rear - 0.3, axle - 0.45, 0.03),
    new T.Vector3(rear + 0.35, axle + 0.3, 0.27),
  );
  const unit = (mesh: T.Object3D, id: string, bounds: T.Box3): Unit => ({
    mesh,
    materials: [],
    box: bounds,
    id,
    major: [0, 0, 0],
    minor: [0, 0, 0],
    origin: [0, 0, 0],
  });
  cassette.userData.subPartId = "cassette";
  spokes.userData.subPartId = "spokes";
  chain.userData.subPartId = "chain";
  rigGroup.userData.subPartId = "rig";

  rig = {
    bKnuckle,
    para,
    pKnuckle,
    cage,
    thumb,
    release,
    guide: named(rd, "guide_pulley_group"),
    tension: named(rd, "tension_pulley_group"),
    pins: [],
    links: 0,
    reset: 0,
    cogAngle: 0,
    lastChainPose: null,
    barrelA,
    barrelB,
    bodyPivot,
    barDir,
    plates,
    rollers,
    barrel,
    housing,
    wire,
    hScrew,
    lScrew,
    bScrew,
    gauge,
    cover,
    housingKey: "",
  };
  smooth.started = false;
  pulse.thumb = pulse.release = pulse.cover = 0;
  pulse.lastGear = pulse.lastPresses = 0;
  return [
    rd,
    sh,
    unit(cassette, PREFIX + "cassette", localBox(cassette)),
    unit(spokes, PREFIX + "spokes", localBox(spokes)),
    unit(chain, CHAIN, bench),
    unit(rigGroup, RIG, bench),
  ];
}

// Offsets are local to each part's parent. The two pulleys inherit the
// cage displacement first, and then come off along their own fixing axes.
const separation: Record<string, DetailPart["axis"]> = {
  spokes: [0, 0, -0.33], cassette: [0, 0, -0.15], chain: [0, 0, 0.32],
  b_knuckle_group: [0, 0, 0.06], parallelogram_group: [0, 0, 0.15],
  p_knuckle_clutch_group: [0, -0.04, 0.21], cage_and_pulleys_group: [0, -0.11, 0.06],
  guide_pulley_group: [0, 0, 0.13], tension_pulley_group: [0, 0, 0.13],
  shifter_clamp_group: [0, 0, -0.08], shifter_thumb_lever_group: [0, 0, 0.11],
  shifter_release_lever_group: [0, 0, 0.19], rig: [0, 0.08, 0.24],
};
const detail = (subPartId: string, label: string, description: string): DetailPart => ({
  id: PREFIX + subPartId,
  subPartId,
  label,
  description,
  axis: separation[subPartId] ?? [0, 0, 0],
});

const parts: DetailPart[] = [
  detail("hanger_group", "车架吊耳", "后拨挂在吊耳上，B 螺钉顶住吊耳凸台决定本体角度。"),
  detail("b_knuckle_group", "B 关节与线管座", "B 枢轴、线管座与后拨侧微调旋钮都在这一节上。"),
  detail("parallelogram_group", "平行四边形连杆", "两根连杆把拉线行程换成导轮的横向位移。"),
  detail("p_knuckle_clutch_group", "P 关节与阻尼离合", "连杆末端关节，稳链器阻尼在这里起作用。"),
  detail("cage_and_pulleys_group", "导板与张力臂", "张力臂靠弹簧收紧链条，链长变化时绕 P 关节摆动。"),
  detail("guide_pulley_group", "上导轮", "把链条对准目标飞轮；与最大飞轮的齿尖间隙就是 B 间距。"),
  detail("tension_pulley_group", "张力轮", "收紧链条松弛量。"),
  detail("shifter_clamp_group", "指拨夹环", "把指拨固定在车把上。"),
  detail("shifter_body_group", "指拨本体与棘轮", "棘轮每响一格收一段线；未固线时线芯会在这里被卷死。"),
  detail("shifter_thumb_lever_group", "推杆（上大飞轮）", "推一下收一格线，导轮向内移动一档。"),
  detail("shifter_release_lever_group", "释线拨杆（下小飞轮）", "按一下放一格线，导轮靠回位弹簧向外移动一档。"),
  detail("cassette", "飞轮组", "档位 1 对应最外侧的小飞轮（11T）。向内换挡，齿数增加，踩踏变轻。"),
  detail("spokes", "后轮辐条", "L 限位过松时导轮会把链条带进辐条。"),
  detail("chain", "链条", "始终落在当前档位的飞轮上，绕过上导轮与张力轮。"),
  detail("rig", "调校指示件", "H / L / B 螺钉、微调旋钮、线管、拉线与 B 间距量规。"),
];

const controls: L2ControlSpec[] = [
  {
    key: "gearIndex",
    kind: "segmented",
    label: "档位",
    initial: LAST_GEAR,
    options: GEARS.map((teeth, index) => ({ value: index, label: `${index + 1} · ${teeth}T` })),
  },
  { key: "barrelTurns", kind: "slider", label: "微调旋钮（圈）", initial: 0 },
  { key: "highLimit", kind: "slider", label: "H 限位档位", initial: 0 },
  { key: "lowLimit", kind: "slider", label: "L 限位档位", initial: LAST_GEAR },
  { key: "bGapMm", kind: "slider", label: "B 间距（mm）", initial: 9 },
  { key: "cableClamped", kind: "toggle", label: "线头已锁紧", initial: 1 },
  { key: "shiftInput", kind: "slider", label: "指拨按动次数", initial: 0 },
];

/* --- 逐帧动画 --------------------------------------------------------------- */
const m = new T.Matrix4();
const qTmp = new T.Quaternion();
const qSpin = new T.Quaternion();
const vA = new T.Vector3();
const vB = new T.Vector3();
const vC = new T.Vector3();
const one = new T.Vector3(1, 1, 1);
const zAxis = new T.Vector3(0, 0, 1);
const innerPlate = new T.Color(0.49,0.55,0.6);
const outerPlate = new T.Color(1.36,1.38,1.4);
const witnessPlate = new T.Color(12,2.9,.35);
const circles: Sprocket[] = [
  { c: [rear, axle], r: pitchRadius(GEARS[LAST_GEAR]), dir: -1 },
  { c: [bb[0], bb[1]], r: RING_R, dir: -1 },
  { c: [0, 0], r: PULLEY_R, dir: -1 },
  { c: [0, 0], r: PULLEY_R, dir: 1 },
];

function place(object: T.Object3D, q: T.Quaternion) {
  // The stage has restored each authored position plus its explosion offset.
  object.position.sub(B_AXLE).applyQuaternion(q).add(B_AXLE);
  object.quaternion.copy(q);
}

/** 把一只调校环摆到子组上的静止位置，并沿螺钉轴线给出旋入行程与转角。 */
function seatScrew(
  mesh: T.Mesh,
  rest: T.Vector3,
  axis: T.Vector3,
  q: T.Quaternion,
  turns: number,
  lift: number,
  travel = 1,
) {
  vA.copy(rest).sub(B_AXLE).applyQuaternion(q).add(B_AXLE);
  vB.copy(axis).applyQuaternion(q);
  mesh.position.copy(vA).addScaledVector(vB, lift + turns * 0.0016 * travel);
  mesh.quaternion
    .setFromUnitVectors(Y_AXIS, vB)
    .multiply(qSpin.setFromAxisAngle(Y_AXIS, turns * 2.2));
}

function teethAt(gear: number, gears: readonly number[]) {
  const lo = Math.floor(gear);
  return T.MathUtils.lerp(gears[lo], gears[Math.ceil(gear)], gear - lo);
}

function animate(unit: Unit, params: L2Params, dt: number) {
  const r = rig;
  if (!r) return;
  const view = viewOf(params);
  const road = kitFor(params), gears = gearsFor(params), last = gears.length - 1;
  const step = 1 - Math.exp(-Math.min(dt, 0.1) * 14);
  // RD is the first unit. Advance once per frame so chain, jockey wheels,
  // guide and screws all render the same rig pose.
  if (unit.id === RD) {
    if (r.reset !== (params._reset ?? 0)) {
      r.reset = params._reset ?? 0;
      r.links = r.cogAngle = 0;
      r.lastChainPose = null;
      smooth.started = false;
      pulse.cover = pulse.thumb = pulse.release = pulse.clock = 0;
      pulse.lastGear = params.gearIndex ?? last;
      pulse.lastPresses = view.presses;
    }
    const approach = (a:number, b:number) =>
      !smooth.started || Math.abs(a - b) < 1e-6 ? b : a + (b - a) * step;
    smooth.bAngle = approach(smooth.bAngle, view.bAngle);
    smooth.swing = approach(smooth.swing, view.swing);
    smooth.gear = approach(smooth.gear, view.seated);
    smooth.started = true;
    const travel = (params.chainPlay ?? 1) > 0.5 ? Math.min(dt, 0.1) * 8 : 0;
    r.links += travel;
    r.cogAngle -= travel * tau / teethAt(smooth.gear, gears);
  }
  const pose = poseInto(scratchA, smooth.bAngle, smooth.swing, road);
  const gear = params.gearIndex ?? last;

  if (unit.id === RD) {
    place(r.bKnuckle, pose.bQ);
    place(r.para, qTmp.copy(pose.sQ).multiply(pose.bQ));
    place(r.pKnuckle, pose.bQ);
    r.pKnuckle.position.add(pose.travel);
    place(r.cage, pose.bQ);
    r.cage.position.add(pose.travel);
    r.guide.rotation.z = r.links * tau / PULLEY_TEETH;
    r.tension.rotation.z = -r.guide.rotation.z;
    return;
  }

  if (unit.id === PREFIX + "cassette" || unit.id === PREFIX + "spokes") {
    const wheel = unit.mesh;
    wheel.rotation.z = r.cogAngle;
    // Both meshes were authored in world coordinates, not at the origin.
    wheel.position.add(vA.set(rear, axle, 0)).sub(vB.copy(vA).applyQuaternion(wheel.quaternion));
    return;
  }

  if (unit.id === SHIFTER) {
    // 推杆 / 释线拨杆每次按动摆一下；未固线时推杆照常摆，但导轮不动。
    const gearStep = gear - pulse.lastGear,
      presses = view.presses - pulse.lastPresses;
    if (gearStep > 0 || (presses > 0 && !view.clamped)) pulse.thumb = 1;
    else if (gearStep < 0) pulse.release = 1;
    pulse.lastGear = gear;
    pulse.lastPresses = view.presses;
    const jam = !view.clamped && view.presses >= WIND_FAULT;
    pulse.clock += Math.min(dt, 0.1);
    const decay = Math.exp(-Math.min(dt, 0.1) * 7);
    pulse.thumb *= decay;
    pulse.release *= decay;
    const jitter = jam ? Math.sin(pulse.clock * 38) * 0.09 : 0;
    r.thumb.quaternion.setFromAxisAngle(r.barDir, -0.3 * pulse.thumb + jitter);
    r.release.quaternion.setFromAxisAngle(r.barDir, 0.3 * pulse.release);
    return;
  }

  if (unit.id === CHAIN) {
    const prev = r.lastChainPose;
    if (!prev || prev[0] !== smooth.gear || prev[1] !== smooth.bAngle || prev[2] !== smooth.swing) {
      circles[0].r = pitchRadius(teethAt(smooth.gear, gears));
      circles[1].r = road ? pitchRadius(ROAD_RINGS[0]) : RING_R;
      circles[2].c = [pose.tension.x, pose.tension.y];
      circles[3].c = [pose.guide.x, pose.guide.y];
      r.pins = pinPositions(circles, CHAIN_PITCH);
      r.lastChainPose = [smooth.gear, smooth.bAngle, smooth.swing];
      // Next pick / closeup recomputes bounds for the newly seated loop.
      r.plates.boundingBox = r.rollers.boundingBox = null;
      r.plates.boundingSphere = r.rollers.boundingSphere = null;
    } else if ((params.chainPlay ?? 1) <= 0.5) return;
    const pins = r.pins, n = Math.min(pins.length, MAX_LINKS),
      // cogZ denotes the inner face, not the centreline of the teeth.
      z = cogZ(smooth.gear, last) + (CHAIN_Z - RD_CHAIN_PLANE_Z),
      phase = r.links % 1, parity = Math.floor(r.links) % 2;
    // Interpolate between adjacent pins around the closed teaching loop.
    // Use the same interpolated pin for both neighbouring plates.
    for (let i = 0; i < n; i++) {
      const A = pins[i], B = pins[(i + 1) % n], C = pins[(i + 2) % n];
      const ax = T.MathUtils.lerp(A[0], B[0], phase), ay = T.MathUtils.lerp(A[1], B[1], phase);
      const bx = T.MathUtils.lerp(B[0], C[0], phase), by = T.MathUtils.lerp(B[1], C[1], phase);
      qTmp.setFromAxisAngle(zAxis, Math.atan2(by - ay, bx - ax));
      const outer = i % 2 !== parity,
        off = (outer ? Z_OUTER : Z_INNER) * CHAIN_PITCH,
        scale = outer ? 1 : 0.94;
      vA.set((ax + bx) / 2, (ay + by) / 2, z + off);
      m.compose(vA, qTmp, vB.set(scale, scale, 1));
      // Contrasting outer plates and a travelling mark make the direction
      // legible even when the camera is far from the individual rollers.
      const tint = i === Math.floor(r.links) % n ? witnessPlate : outer ? outerPlate : innerPlate;
      r.plates.setColorAt(i*2,tint);
      r.plates.setColorAt(i*2+1,tint);
      r.plates.setMatrixAt(i * 2, m);
      vA.z = z - off;
      m.compose(vA, qTmp, vB);
      r.plates.setMatrixAt(i * 2 + 1, m);
      vA.set(ax, ay, z);
      qTmp.identity();
      m.compose(vA, qTmp, one);
      r.rollers.setMatrixAt(i, m);
    }
    r.plates.count = n * 2;
    r.rollers.count = n;
    r.plates.instanceMatrix.needsUpdate = true;
    if(r.plates.instanceColor)r.plates.instanceColor.needsUpdate=true;
    r.rollers.instanceMatrix.needsUpdate = true;
    return;
  }

  if (unit.id !== RIG) return;
  const high = params.highLimit ?? 0,
    low = params.lowLimit ?? last,
    barrelTurns = params.barrelTurns ?? 0;
  const linkQ = qTmp.copy(pose.sQ).multiply(pose.bQ);

  // H / L 限位螺钉：旋入（↺）把限位向内收，旋出（↻）把限位向外放。
  seatScrew(r.hScrew, H_SCREW, PIN_AXIS, linkQ, high, SCREW_LIFT);
  seatScrew(r.lScrew, L_SCREW, PIN_AXIS, linkQ, last - low, SCREW_LIFT);
  // B 螺钉：锁入（↺）把本体推离吊耳凸台，导轮与最大飞轮的间隙随之变大。螺钉座到
  // B 轴的力臂只有 1.2 mm，本体转动时螺钉座沿自身轴线几乎不动，所以只给转角、
  // 不给行程，否则螺钉会被顶进吊耳挡片。
  seatScrew(r.bScrew, B_SCREW, BT_DIR, pose.bQ, smooth.bAngle * 20, B_SCREW_LIFT, 0);

  // 后拨侧微调旋钮：旋出（↻）让旋钮远离本体，等于把线管加长、拉线收紧。
  vA.copy(STOP).sub(B_AXLE).applyQuaternion(pose.bQ).add(B_AXLE);
  vC.copy(STOP_DIR).applyQuaternion(pose.bQ);
  r.barrel.position.copy(vA).addScaledVector(vC, BARREL_LEN * 0.5 + view.barrelExt);
  r.barrel.quaternion
    .setFromUnitVectors(Y_AXIS, vC)
    .multiply(qSpin.setFromAxisAngle(Y_AXIS, barrelTurns * 2.4));

  // 线管：指拨旋钮 → 后拨旋钮外端。有效线管长度随旋钮伸出而变长。
  const outer = vA.clone().addScaledVector(vC, BARREL_LEN + view.barrelExt);
  const key = `${outer.x.toFixed(5)}|${outer.y.toFixed(5)}|${outer.z.toFixed(5)}`;
  if (key !== r.housingKey) {
    r.housingKey = key;
    r.housing.geometry.dispose();
    r.housing.geometry = housingGeometry(
      [
        r.barrelB.clone(),
        r.barrelB
          .clone()
          .addScaledVector(SH_CABLE_DIR, 0.07)
          .add(new T.Vector3(0, -0.03, 0)),
        r.barrelB
          .clone()
          .addScaledVector(outer.clone().sub(r.barrelB), 0.5)
          .add(new T.Vector3(0, -0.09, 0)),
        outer.clone().addScaledVector(vC, 0.09).add(new T.Vector3(0, -0.02, 0)),
        outer.clone(),
      ],
      r.barrelA,
      r.barrelB,
    );
  }

  // 内线：线管座 → 夹线座；未固线时线头从夹线座脱开。
  vB.copy(ANCHOR).sub(B_AXLE).applyQuaternion(pose.bQ).add(B_AXLE).add(pose.travel);
  if (!view.clamped) vB.lerp(vA, 0.55);
  aim(r.wire, vA, vB, 0.0016);

  // B 间距量规：只在导轮位于最大飞轮附近时显示，口径与读数一致。
  const onBig = view.index > last - 0.6;
  r.gauge.visible = onBig;
  if (onBig) {
    vB.set(pose.guide.x - rear, pose.guide.y - axle, 0).normalize();
    vA.set(rear, axle, pose.guide.z).addScaledVector(vB, road?.tip ?? RD_COG_TIP);
    vC.copy(pose.guide).addScaledVector(vB, -RD_PULLEY_TIP);
    aim(r.gauge, vA, vC, 0.0022);
  }

  // 卷指拨：壳体被顶开，露出被卷死的线芯。
  const target = !view.clamped && view.presses >= WIND_FAULT ? 1 : 0;
  pulse.cover += (target - pulse.cover) * step;
  r.cover.position.copy(r.bodyPivot).addScaledVector(r.barDir, 0.03 + pulse.cover * 0.075);
  r.cover.quaternion.setFromUnitVectors(Y_AXIS, r.barDir);
}

export const drivetrainTunerBench: L2SubsystemDefinition & { id: "drivetrain_shift" } = {
  id: "drivetrain_shift",
  title: "后拨变速调校台",
  subtitle: "H / L 限位 · 微调旋钮 · B 间距 · 链条入齿 · 卷指拨",
  parents: [RD, SHIFTER, "front_derailleur"],
  parts,
  controls,
  evaluateState: readDrivetrain,
  defaultCamera: {
    target: [-1.2, 0.8, 0.14],
    direction: [0.22, 0.16, 1],
    width: 1.2,
    height: 0.76,
  },
  availableWhen: (selection) => selection["slot.drivetrain_rear"] !== SINGLE_SPEED,
  resolveParent: (id, all) =>
    all.find((p) => p.partId === id)?.partId ??
    all.find((p) => p.baseId === id || p.baseId === id.replace(PREFIX, ""))?.partId,
  buildGroups,
  animate,
};


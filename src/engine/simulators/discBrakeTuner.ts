import * as T from "three";
import { hydraulic, mechanical } from "../../data/assembly";
import type { Vec3 } from "../../data/schema";
import { Fabricator, palette, radial, roundedRect, tau } from "../geometry";
import type { Unit } from "../sceneTypes";
import type {
  DetailPart,
  L2ControlSpec,
  L2Params,
  L2SubsystemDefinition,
  SimulationState,
} from "../subsystems/types";

const { alloy, steel, graphite, brass, rubber, bright } = palette;

/* ------------------------------------------------------------------ *
 * 1. 参数语义（键名冻结于 data/v3-ids.ts，不得增删）
 * ------------------------------------------------------------------ */

export const BRAKE_TYPES = [
  { value: 0, label: "双活塞油碟", hydraulic: true, cable: false, dualArm: false, fixedInner: false },
  { value: 1, label: "单边线碟", hydraulic: false, cable: true, dualArm: false, fixedInner: true },
  { value: 2, label: "双边线碟", hydraulic: false, cable: true, dualArm: true, fixedInner: false },
  { value: 3, label: "线拉油碟", hydraulic: true, cable: true, dualArm: false, fixedInner: true },
] as const;

export const ALIGNMENT_METHODS = [
  { value: 0, label: "标准调碟法" },
  { value: 1, label: "瞎眼背光法" },
] as const;

/** 冻结键的初值；openBench 依 controls[].initial 重建 l2Params，必须与之一致。 */
export const DISC_BRAKE_DEFAULTS = {
  brakeType: 0,
  caliperOffset: 0.3,
  fixedPadTurns: 0,
  movingPadTurns: 0,
  leverTravel: 0,
  rotorInstalled: 1,
  bleedPortOpen: 0,
  inverted: 0,
  alignmentMethod: 0,
} as const;

export type DiscBrakeParam = keyof typeof DISC_BRAKE_DEFAULTS;

/* ------------------------------------------------------------------ *
 * 2. 物理模型（单位 mm；3D 侧按 GAP_SCALE 示意放大）
 * ------------------------------------------------------------------ */

const ROTOR_THICKNESS_MM = 1.8;
/** 油碟活塞回位间隙（密封圈回弹），两侧相同。 */
const GAP_HYDRAULIC_MM = 0.25;
/** 线碟来令片初始间隙；内侧由微调旋钮改变，外侧由固线预设。 */
const GAP_MECH_MM = 0.35;
/** 微调旋钮每圈进给量。 */
const PAD_TURN_MM = 0.35;
/** 有碟片时的满行程推进量。 */
const STROKE_HYDRAULIC_MM = 0.6;
const STROKE_MECH_MM = 0.85;
/** 无碟片空捏时活塞/摆臂可继续推进的行程。 */
const STROKE_FREE_HYDRAULIC_MM = 2.4;
const STROKE_FREE_MECH_MM = 2.6;
/** 间隙小于该值即视为持续蹭碟。 */
const RUB_LIMIT_MM = 0.05;
/** 单侧间隙超过该值即闸程过长、夹紧力不足。 */
const GAP_MAX_MM = 0.8;
/** 卡钳偏移超过该值即视为 PM 螺栓处于松开态。 */
const OFF_CENTER_MM = 0.02;

export interface DiscBrakeWarning {
  code: string;
  messageZh: string;
  stop: boolean;
}

export interface DiscBrakeSolution {
  brakeType: number;
  hydraulic: boolean;
  cable: boolean;
  dualArm: boolean;
  /** 内侧来令片是否为固定片（单边驱动：单边线碟 / 线拉油碟）。 */
  fixedInner: boolean;
  /** 卡钳横向偏移，正值 = 向外侧（+Z）。 */
  offsetMm: number;
  /** 不含卡钳偏移的来令片静态间隙；负值 = 旋钮把来令片压过碟片。 */
  baseInnerMm: number;
  baseOuterMm: number;
  /** 相对卡钳本体的实际静态间隙（≥0），供几何驱动使用。 */
  padInnerMm: number;
  padOuterMm: number;
  /** 含卡钳偏移的静态间隙（未捏刹把）。 */
  gapInnerMm: number;
  gapOuterMm: number;
  /** 捏刹把后的实际推进量（受碟片限制）。 */
  advanceInnerMm: number;
  advanceOuterMm: number;
  /** 碟片位移：负值 = 向内侧挠曲。 */
  rotorShiftMm: number;
  /** 首次接触所需刹把行程 0..1。 */
  leverToContact: number;
  /** 完全夹紧所需刹把行程 0..1。 */
  leverToClamp: number;
  contact: boolean;
  clamped: boolean;
  /** 无碟片空捏时的过行程量。 */
  overTravelMm: number;
  /** 三槽对齐导致的刹车线滑脱量 0..1。 */
  cableSlip: number;
  /** 开放油路进气量 0..1。 */
  airInCircuit: number;
  portOpen: boolean;
  inverted: boolean;
  rotorInstalled: boolean;
  lockringLoose: boolean;
  warnings: DiscBrakeWarning[];
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const clamp01 = (v: number) => clamp(v, 0, 1);

export function discBrakeParam(params: L2Params, key: DiscBrakeParam): number {
  const value = params[key];
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : DISC_BRAKE_DEFAULTS[key];
}

interface Frame {
  gapInnerMm: number;
  gapOuterMm: number;
  advanceInnerMm: number;
  advanceOuterMm: number;
  rotorShiftMm: number;
  contact: boolean;
  clamped: boolean;
  overTravelMm: number;
}

/**
 * 给定刹把行程求来令片与碟片的终态。碟片在位时碟片被先接触的一侧推动，
 * 直到被另一侧来令片挡住；无碟片时两侧来令片相向而行直至互相贴死。
 * 静态间隙为负表示来令片已被压紧在碟片上（旋钮过压或卡钳偏移干涉）。
 */
function simulate(
  info: (typeof BRAKE_TYPES)[number],
  travel: number,
  offsetMm: number,
  baseInnerMm: number,
  baseOuterMm: number,
  rotor: boolean,
  spongy: number,
  slip = 0,
): Frame {
  const stroke = rotor
    ? (info.hydraulic ? STROKE_HYDRAULIC_MM : STROKE_MECH_MM) * spongy
    : (info.hydraulic ? STROKE_FREE_HYDRAULIC_MM : STROKE_FREE_MECH_MM) * spongy;
  // 刹车线滑脱时刹把照常移动，但卡钳侧得不到行程。
  const act = travel * (1 - slip);
  const freeOuter = act * stroke;
  // 单边驱动（单边线碟、线拉油碟）的内侧来令片是固定片，只由微调旋钮或加工位定位。
  const freeInner = info.fixedInner ? 0 : act * stroke;
  const gapInnerMm = Math.max(0, baseInnerMm + offsetMm);
  const gapOuterMm = Math.max(0, baseOuterMm - offsetMm);

  if (!rotor) {
    const total = gapInnerMm + gapOuterMm + ROTOR_THICKNESS_MM;
    const limitOuter = freeInner > 0 ? total / 2 : total;
    const limitInner = total / 2;
    const advanceOuterMm = Math.min(freeOuter, limitOuter);
    const advanceInnerMm = Math.min(freeInner, limitInner);
    return {
      gapInnerMm,
      gapOuterMm,
      advanceInnerMm,
      advanceOuterMm,
      rotorShiftMm: 0,
      contact: advanceOuterMm + advanceInnerMm >= total - 1e-6,
      clamped: advanceOuterMm + advanceInnerMm >= total - 1e-6,
      overTravelMm: Math.max(0, freeOuter - limitOuter, freeInner - limitInner),
    };
  }

  const pushIn = freeOuter - gapOuterMm;
  const pushOut = freeInner - gapInnerMm;
  let rotorShiftMm = 0;
  if (pushIn > 0 && pushOut <= 0)
    rotorShiftMm = -Math.min(pushIn, Math.max(0, gapInnerMm - freeInner));
  else if (pushOut > 0 && pushIn <= 0)
    rotorShiftMm = Math.min(pushOut, Math.max(0, gapOuterMm - freeOuter));
  const advanceOuterMm = Math.min(freeOuter, gapOuterMm - rotorShiftMm);
  const advanceInnerMm = Math.min(freeInner, gapInnerMm + rotorShiftMm);
  return {
    gapInnerMm,
    gapOuterMm,
    advanceInnerMm,
    advanceOuterMm,
    rotorShiftMm,
    contact: pushIn > 0 || pushOut > 0,
    clamped:
      freeOuter >= gapOuterMm - rotorShiftMm - 1e-6 &&
      freeInner >= gapInnerMm + rotorShiftMm - 1e-6,
    overTravelMm: 0,
  };
}

/** 求满足条件的最小刹把行程；全程不满足时返回 1。 */
function firstTravel(predicate: (travel: number) => boolean) {
  if (predicate(0)) return 0;
  if (!predicate(1)) return 1;
  let lo = 0,
    hi = 1;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (predicate(mid)) hi = mid;
    else lo = mid;
  }
  return hi;
}

export function solveDiscBrake(params: L2Params): DiscBrakeSolution {
  const brakeType = clamp(Math.round(discBrakeParam(params, "brakeType")), 0, 3);
  const info = BRAKE_TYPES[brakeType];
  const offsetMm = clamp(discBrakeParam(params, "caliperOffset"), -0.6, 0.6);
  const fixedTurns = clamp(discBrakeParam(params, "fixedPadTurns"), -1, 2);
  const movingTurns = clamp(discBrakeParam(params, "movingPadTurns"), -1, 2);
  const travel = clamp01(discBrakeParam(params, "leverTravel"));
  const rotor = discBrakeParam(params, "rotorInstalled") >= 0.5;
  const portOpen = discBrakeParam(params, "bleedPortOpen") >= 0.5;
  const inverted = discBrakeParam(params, "inverted") >= 0.5;

  // 开放式油壶：倒置或捏刹把都会把空气吸进主缸，手感变绵软、闸程变长。
  let airInCircuit = 0;
  if (info.hydraulic && portOpen) {
    airInCircuit = inverted ? 1 : 0.4;
    if (travel > 0.05) airInCircuit = Math.max(airInCircuit, 0.85);
  }
  const spongy = 1 - 0.55 * airInCircuit;

  // 纯线碟的开放口键复用为刹把锁紧环：三槽对齐后刹车线可以在负载下滑脱。
  const lockringLoose = !info.hydraulic && info.cable && portOpen;
  const cableSlip = lockringLoose ? clamp01((travel - 0.05) * 1.4) : 0;

  // 微调旋钮可以把来令片压过碟片（负间隙 = 压紧），用来演示「夹紧锁螺栓」步骤。
  const baseInnerMm = info.hydraulic
    ? GAP_HYDRAULIC_MM
    : GAP_MECH_MM - PAD_TURN_MM * fixedTurns;
  const baseOuterMm = info.hydraulic
    ? GAP_HYDRAULIC_MM
    : info.dualArm
      ? GAP_MECH_MM - PAD_TURN_MM * movingTurns
      : GAP_MECH_MM;

  const frame = simulate(
    info,
    travel,
    offsetMm,
    baseInnerMm,
    baseOuterMm,
    rotor,
    spongy,
    cableSlip,
  );
  // 闸程读数按「刹车线正常固紧」计算，滑脱只影响实际卡钳动作。
  const at = (t: number) =>
    simulate(info, t, offsetMm, baseInnerMm, baseOuterMm, rotor, spongy);
  const leverToContact = firstTravel((t) => at(t).contact);
  const leverToClamp = firstTravel((t) => at(t).clamped);

  const warnings: DiscBrakeWarning[] = [];
  const warn = (code: string, messageZh: string, stop = false) =>
    warnings.push({ code, messageZh, stop });

  if (!rotor) {
    if (frame.overTravelMm > 0.001) {
      if (info.hydraulic)
        warn(
          "piston_over_travel",
          `拔除碟片后空捏刹把：活塞过行程 ${frame.overTravelMm.toFixed(2)} mm 贴死，密封圈超出回弹极限。处置：松开刹把，用清洁塑料撬片把两侧活塞推回到底，装回碟片后按型号排气；活塞卡滞或渗油时停骑送修。`,
          true,
        );
      else
        warn(
          "pad_collision",
          `无碟片空捏：两侧来令片相撞，刹车线被过拉 ${frame.overTravelMm.toFixed(2)} mm。处置：松开刹把，检查线缆与锚固，按调碟流程重新设定闸程。`,
        );
    } else if (info.hydraulic)
      warn(
        "rotor_removed",
        "碟片已拔除：此时严禁捏刹把，否则活塞会过行程贴死、密封圈超限。",
      );
    else
      warn(
        "rotor_removed",
        "碟片已拔除：空捏会让来令片相撞并拉伤刹车线。",
      );
  }

  if (lockringLoose) {
    if (travel > 0.05)
      warn(
        "cable_slip",
        `刹把锁紧环未贴紧：本体、旋钮与锁紧环三槽对齐，刹车线在负载下滑脱 ${(cableSlip * 100).toFixed(0)}%，制动力丧失。处置：立即停止骑行；把锁紧环旋到贴紧刹把本体使三槽错开，再按规范重新固线并复核闸程。`,
        true,
      );
    else
      warn(
        "lockring_loose",
        "刹把锁紧环未贴紧：三槽处于对齐状态，捏刹把时刹车线可能滑脱。处置：把锁紧环旋到贴紧刹把本体。",
      );
  }

  if (info.hydraulic && portOpen) {
    if (inverted)
      warn(
        "open_circuit_air",
        `注油口开放时倒置车身：空气被吸入油路（进气量 ${(airInCircuit * 100).toFixed(0)}%），闸程变长、手感绵软，甚至失压。处置：立即扶正车身，按该型号排气流程排净空气并补油；排气后仍绵软或渗油时停骑送修。`,
        true,
      );
    else if (travel > 0.05)
      warn(
        "open_circuit_air",
        "注油口开放时捏刹把：空气被吸入主缸，闸程变长、手感绵软。处置：松开刹把，按型号排气流程排净空气并补油。",
        true,
      );
    else
      warn(
        "open_circuit",
        "注油口未封闭：油液可能泄漏或被污染。处置：装回注油口螺钉并按本体规格扭矩锁紧。",
      );
  }

  if (rotor) {
    const rawInnerMm = baseInnerMm + offsetMm;
    const rawOuterMm = baseOuterMm - offsetMm;
    if (rawInnerMm < 0 && baseInnerMm < 0)
      warn(
        "pad_preload_inner",
        `内侧微调旋钮把来令片压紧在碟片上（过压 ${(-rawInnerMm).toFixed(2)} mm）：这是「夹紧锁螺栓」步骤的中间态。处置：保持压紧锁紧片固定螺栓，再把旋钮旋出相同圈数（1/4–1/2 圈）留出固定侧间隙。`,
      );
    else if (frame.gapInnerMm <= RUB_LIMIT_MM)
      warn(
        "pad_rub_inner",
        `内侧来令片静态间隙 ${frame.gapInnerMm.toFixed(2)} mm ≤ ${RUB_LIMIT_MM} mm：持续蹭碟。处置：按调碟流程把卡钳居中；线碟可把内侧微调旋钮旋出留出间隙。`,
        rawInnerMm < 0,
      );
    if (rawOuterMm < 0 && baseOuterMm < 0)
      warn(
        "pad_preload_outer",
        `外侧微调旋钮把来令片压紧在碟片上（过压 ${(-rawOuterMm).toFixed(2)} mm）：这是「夹紧锁螺栓」步骤的中间态。处置：保持压紧锁紧片固定螺栓，再把旋钮旋出相同圈数留出固定侧间隙。`,
      );
    else if (frame.gapOuterMm <= RUB_LIMIT_MM)
      warn(
        "pad_rub_outer",
        `外侧来令片静态间隙 ${frame.gapOuterMm.toFixed(2)} mm ≤ ${RUB_LIMIT_MM} mm：持续蹭碟。处置：按调碟流程把卡钳居中，或检查线缆锚固与活塞回位。`,
        rawOuterMm < 0,
      );
    if (frame.gapInnerMm > GAP_MAX_MM || frame.gapOuterMm > GAP_MAX_MM)
      warn(
        "gap_too_large",
        `单侧间隙 ${Math.max(frame.gapInnerMm, frame.gapOuterMm).toFixed(2)} mm 超过 ${GAP_MAX_MM} mm：闸程过长、夹紧力不足。处置：重新调碟并检查线缆锚固或活塞回位。`,
      );
    if (leverToClamp >= 0.999)
      warn(
        "lever_travel_long",
        "刹把捏到底仍无法夹紧：闸程过长。处置：检查来令片余量、碟片厚度与线缆锚固；油碟同时确认油路是否进气。",
      );
  }

  if (Math.abs(offsetMm) >= OFF_CENTER_MM)
    warn(
      "caliper_off_center",
      `卡钳偏移 ${offsetMm.toFixed(2)} mm：PM 螺栓处于松开态。处置：按调碟流程居中后，按本体规格扭矩交替锁紧两颗 PM 螺栓。`,
    );

  warnings.sort((a, b) => Number(b.stop) - Number(a.stop));

  return {
    brakeType,
    hydraulic: info.hydraulic,
    cable: info.cable,
    dualArm: info.dualArm,
    fixedInner: info.fixedInner,
    offsetMm,
    baseInnerMm,
    baseOuterMm,
    padInnerMm: Math.max(0, baseInnerMm),
    padOuterMm: Math.max(0, baseOuterMm),
    gapInnerMm: frame.gapInnerMm,
    gapOuterMm: frame.gapOuterMm,
    advanceInnerMm: frame.advanceInnerMm,
    advanceOuterMm: frame.advanceOuterMm,
    rotorShiftMm: frame.rotorShiftMm,
    leverToContact,
    leverToClamp,
    contact: frame.contact,
    clamped: frame.clamped,
    overTravelMm: frame.overTravelMm,
    cableSlip,
    airInCircuit,
    portOpen,
    inverted,
    rotorInstalled: rotor,
    lockringLoose,
    warnings,
  };
}

/* ------------------------------------------------------------------ *
 * 3. 几何（工位坐标：碟片中心 (0,-0.29,0)，卡钳窗口在 y≈0.46，刹把在右侧）
 * ------------------------------------------------------------------ */

const ROTOR_CENTER: Vec3 = [0, -0.29, 0];
const ROTOR_HALF = 0.0187;
const PAD_Y = 0.46;
const PAD_W = 0.36;
const PAD_H = 0.16;
const FRICTION_T = 0.022;
const BACKING_T = 0.016;
/** 1 mm 间隙 → 0.08 单位：约 8 倍示意放大，便于肉眼分辨。 */
const GAP_SCALE = 0.08;
const REF_GAP_MM = 0.25;
const PAD_FACE_REF = ROTOR_HALF + REF_GAP_MM * GAP_SCALE;
const PAD_BACK_FACE = PAD_FACE_REF + FRICTION_T + BACKING_T;
/** 线碟摆臂枢轴（沿 X 轴），其到来令片的力臂为 ARM_R。 */
const ARM_PIVOT: Vec3 = [0, 0.7, 0.12];
const ARM_R = 0.24;
const LEVER_Y = 0.5;
const LOCKRING_CENTER: Vec3 = [0.877, LEVER_Y, 0];
/** 刹把拉臂枢轴与满行程摆角。 */
const LEVER_PIVOT: Vec3 = [1.06, 0.44, 0.03];
const LEVER_SWING = 0.3;
const KNOB_INNER: Vec3 = [0, PAD_Y, -0.33];
const KNOB_OUTER: Vec3 = [0, PAD_Y, 0.18];
const BEND_SIGMA = 0.3;
/** Keep inactive variants out of both the raycaster and gesture anchors. */
const HIDDEN_LAYER = 31;

const parts: DetailPart[] = [];
function detail(
  key: string,
  label: string,
  description: string,
  axis: Vec3,
  build: NonNullable<DetailPart["build"]>,
) {
  parts.push({ id: "l2.brake." + key, label, description, axis, build });
}

for (const s of [-1, 1] as const) {
  const side = s === 1 ? "right" : "left",
    zh = s === 1 ? "外侧" : "内侧";
  detail(
    "brake_pad_" + side,
    zh + "来令片",
    s === 1
      ? "外侧来令片由活塞或摆臂推动；单边线碟靠它把碟片压向内侧固定片。"
      : "内侧来令片在单边线碟中是固定片，只由微调旋钮定位。",
    [0, 0, s * 0.44],
    (f) => {
      f.box([0, PAD_Y, s * (PAD_FACE_REF + FRICTION_T / 2)], [PAD_W, PAD_H, FRICTION_T], graphite);
      f.box(
        [0, PAD_Y + 0.015, s * (PAD_FACE_REF + FRICTION_T + BACKING_T / 2)],
        [PAD_W + 0.04, PAD_H + 0.05, BACKING_T],
        alloy,
      );
      f.ring([0, PAD_Y + 0.155, s * (PAD_BACK_FACE - BACKING_T / 2)], 0.04, 0.012, steel);
    },
  );
}

detail(
  "pad_spreader_spring",
  "来令片复位弹片",
  "弹片把两块来令片撑开，避免松手后持续贴盘。",
  [0.3, 0.35, 0],
  (f) => {
    for (const s of [-1, 1])
      f.cable(
        [
          [-0.16, 0.4, s * 0.082],
          [-0.14, 0.57, s * 0.084],
          [0, 0.64, 0],
          [0.14, 0.57, s * 0.084],
          [0.16, 0.4, s * 0.082],
        ],
        0.009,
        steel,
      );
  },
);

detail(
  "pad_retaining_pin",
  "防脱插销",
  "插销穿过片耳与弹片；装回时别漏保险件。",
  [0.32, 0.4, 0.38],
  (f) => f.rod([0, 0.61, -0.31], [0, 0.61, 0.31], 0.017, brass),
);

detail(
  "caliper_mount_bolts",
  "PM 固定螺栓 ×2",
  "把卡钳固定到安装座。调碟时先松开，居中后按本体规格扭矩交替锁紧。",
  [0.42, 0.4, 0],
  (f) => {
    // 螺栓走在碟片外沿之上（y=0.62），不穿过碟片，也不挡住卡钳窗口的切向视线。
    for (const x of [-0.2, 0.2]) {
      f.rod([x, 0.62, -0.3], [x, 0.62, 0.34], 0.022, steel);
      f.rod([x, 0.62, 0.34], [x, 0.62, 0.38], 0.04, graphite, undefined, 6);
    }
  },
);

detail(
  "brake_rotor_disc",
  "通风碟片",
  "摩擦轨从两片之间穿过。卡钳偏心或单边线碟推挤都会让它向一侧挠曲。",
  [0, -0.32, 0],
  (f) => f.rotor([0, -0.29, -0.018675], 0.83),
);

detail(
  "rotor_fixing_bolts_6bolt",
  "碟片螺栓 ×6",
  "六个紧固点把制动力矩传给花鼓，按制造商规定分次对角紧固。",
  [0, -0.32, -0.42],
  (f) => {
    for (let i = 0; i < 6; i++) {
      const p = radial(0, -0.29, 0, 0.18, (i * tau) / 6);
      f.rod(p, [p[0], p[1], 0.055], 0.026, graphite, undefined, 6);
    }
  },
);

/* ---- 双活塞油碟 ---- */
for (const s of [-1, 1] as const) {
  const side = s === 1 ? "outer" : "inner",
    zh = s === 1 ? "外侧" : "内侧";
  detail(
    "caliper_body_" + side,
    zh + "卡钳半壳",
    "壳体支撑活塞并把反力传给安装座。",
    [0, 0, s * 1.05],
    (f) => {
      f.caliperShell(s);
      f.box([0, 0.65, s * 0.17], [0.48, 0.075, 0.16], graphite);
    },
  );
  detail(
    "piston_" + (s === 1 ? "right" : "left"),
    zh + "液压活塞",
    "油压作用在活塞背面，把来令片推向摩擦轨；无碟片时空捏会过行程贴死。",
    [0, 0, s * 0.71],
    (f) => f.rod([0, PAD_Y, s * 0.088], [0, PAD_Y, s * 0.168], 0.136, bright),
  );
  detail(
    "piston_seal_" + (s === 1 ? "right" : "left"),
    zh + "回位密封圈",
    "活塞移动时密封唇弹性偏转；卸压后回弹，把活塞带回微小间隙。",
    [0, 0.06, s * 0.85],
    (f) => f.sleeve([0, PAD_Y, s === 1 ? 0.072 : -0.092], 0.155, 0.133, 0.02, rubber),
  );
}

detail(
  "bleed_port_cap",
  "注油口",
  "专业技师边界。油液按型号匹配；发现渗漏、手感绵软或持续失压时停骑送修。",
  [-0.35, 0.35, 0],
  (f) => f.rod([-0.22, 0.56, -0.21], [-0.29, 0.72, -0.22], 0.032, brass),
);

detail(
  "banjo_hose_entry",
  "油管接头与油管",
  "把主缸油压传到卡钳。发现渗油时停骑检查。",
  [0.35, 0.35, 0],
  (f) => {
    f.rod([0.22, 0.55, -0.2], [0.28, 0.637, -0.205], 0.042, steel, undefined, 6);
    f.cable(
      [
        [0.22, 0.55, -0.2],
        [0.31, 0.68, -0.21],
        [0.58, 0.86, -0.15],
        [0.86, 0.78, -0.05],
        [1.067, 0.56, 0],
      ],
      0.026,
      rubber,
    );
  },
);

/* ---- 线碟 ---- */
detail(
  "mech_body",
  "线碟卡钳固定座",
  "固定座承载内侧来令片与摆臂枢轴，跨过碟片与外侧相连。",
  [0, 0.3, 0],
  (f) => {
    f.caliperShell(-1);
    f.box([0, 0.68, -0.03], [0.34, 0.1, 0.32], graphite);
    f.rod([-0.16, 0.7, 0.12], [0.16, 0.7, 0.12], 0.028, steel);
  },
);

detail(
  "mech_arm_outer",
  "外侧摆臂",
  "刹车线拉动摆臂下端，绕枢轴把外侧来令片推向碟片。",
  [0, 0.2, 1],
  (f) => {
    f.bar([0, 0.7, 0.12], [0, PAD_Y, 0.118], 0.11, 0.036, alloy);
    f.box([0, PAD_Y, PAD_BACK_FACE + 0.02], [0.3, 0.19, 0.03], alloy);
    f.bar([0, PAD_Y, 0.118], [0, 0.24, 0.15], 0.085, 0.032, alloy);
  },
);

detail(
  "mech_arm_inner",
  "内侧摆臂",
  "双边线碟的内侧摆臂同步推动内侧来令片，碟片不再被单侧推弯。",
  [0, 0.2, -1],
  (f) => {
    f.bar([0, 0.7, -0.12], [0, PAD_Y, -0.118], 0.11, 0.036, alloy);
    f.box([0, PAD_Y, -PAD_BACK_FACE - 0.02], [0.3, 0.19, 0.03], alloy);
    f.bar([0, PAD_Y, -0.118], [0, 0.24, -0.15], 0.085, 0.032, alloy);
  },
);

detail(
  "mech_cable_anchor",
  "线缆锚固螺栓",
  "把内线固定在摆臂下端。固线决定了外侧来令片的初始间隙与闸程。",
  [0, -0.3, 0.6],
  (f) => {
    f.box([0, 0.235, 0.185], [0.075, 0.075, 0.05], graphite);
    f.rod([0, 0.235, 0.21], [0, 0.235, 0.25], 0.028, steel, undefined, 6);
    f.rod([0, 0.235, 0.2], [0, 0.235, 0.16], 0.012, brass);
  },
);

detail(
  "mech_cable",
  "刹车线与线管",
  "内线把刹把拉力传到摆臂；线管为内线提供反力支点。",
  [0.3, 0.3, 0.3],
  (f) => {
    f.cable(
      [
        [0, 0.235, 0.2],
        [0.14, 0.44, 0.33],
        [0.45, 0.63, 0.27],
        [0.8, 0.62, 0.1],
        [0.96, 0.53, 0.01],
      ],
      0.013,
      steel,
    );
    f.cable(
      [
        [0.2, 0.5, 0.32],
        [0.48, 0.65, 0.26],
        [0.8, 0.63, 0.1],
        [0.93, 0.54, 0.02],
      ],
      0.024,
      rubber,
    );
  },
);

detail(
  "pad_adjuster_inner",
  "内侧微调旋钮",
  "旋进把内侧来令片推向碟片（↺），旋出留出间隙（↻）。单边线碟用它定闸程。",
  [0, 0, -0.9],
  (f) => {
    f.rod([0, PAD_Y, -0.3], [0, PAD_Y, -0.36], 0.055, brass, undefined, 12);
    f.box([0, PAD_Y + 0.055, -0.33], [0.02, 0.022, 0.07], bright);
  },
);

detail(
  "pad_adjuster_outer",
  "外侧微调旋钮",
  "双边线碟的外侧微调旋钮，与内侧旋钮配合让两侧间隙一致。",
  [0, 0, 0.9],
  (f) => {
    f.rod([0, PAD_Y, 0.15], [0, PAD_Y, 0.21], 0.055, brass, undefined, 12);
    f.box([0, PAD_Y + 0.055, 0.18], [0.02, 0.022, 0.07], bright);
  },
);

/* ---- 线拉油碟 ---- */
detail(
  "hybrid_body",
  "线拉油碟集成液压本体",
  "线拉油碟把主缸集成在卡钳内：刹车线拉动外侧摆臂，油压同步推动两侧活塞。",
  [0, 0.3, 0],
  (f) => {
    f.caliperShell(-1);
    f.box([0, 0.68, -0.03], [0.34, 0.1, 0.32], graphite);
    f.rod([-0.16, 0.7, 0.12], [0.16, 0.7, 0.12], 0.028, steel);
    f.rod([0, 0.62, -0.2], [0, 0.62, 0.16], 0.03, steel, undefined, 8);
  },
);

detail(
  "hybrid_arm",
  "线拉油碟外侧线臂",
  "刹车线拉动力臂，驱动集成主缸建立油压。",
  [0, 0.2, 1],
  (f) => {
    f.bar([0, 0.7, 0.12], [0, PAD_Y, 0.13], 0.11, 0.036, alloy);
    f.bar([0, PAD_Y, 0.13], [0, 0.24, 0.16], 0.085, 0.032, alloy);
    f.box([0, 0.235, 0.19], [0.075, 0.075, 0.05], graphite);
    f.rod([0, 0.235, 0.215], [0, 0.235, 0.255], 0.028, steel, undefined, 6);
  },
);

/* ---- 刹把总成 ---- */
detail(
  "levers_body",
  "刹把本体",
  "刹把本体带穿线槽。线碟刹把的锁紧环必须贴紧本体，否则三槽对齐会让刹车线滑脱。",
  [0.5, 0.3, 0],
  (f) => {
    f.box([1.14, LEVER_Y, 0], [0.26, 0.13, 0.09], graphite);
    f.rod([1.0, LEVER_Y, 0], [1.05, LEVER_Y, 0], 0.04, alloy, undefined, 12);
    f.box([1.025, LEVER_Y + 0.04, 0], [0.03, 0.014, 0.016], bright);
  },
);

detail(
  "levers_blade",
  "刹把拉臂",
  "捏下拉臂带动主缸活塞或刹车线；空捏、锁紧环未贴紧等违规都在这一步暴露。",
  [0.4, -0.4, 0.3],
  (f) => {
    f.rod([1.06,.44,-.052],[1.06,.44,.067],.026,steel,undefined,16);
    f.rod([1.06,.44,.067],[1.06,.44,.075],.015,graphite,undefined,6);
    f.bar(LEVER_PIVOT,[1.20,.32,.045],.055,.04,alloy);
    f.bar([1.18,.335,.045],[1.415,.216,.065],.047,.042,graphite);
    f.oval([1.415,.216,.065],[.032,.028,.032],graphite);
  },
);

detail(
  "levers_barrel",
  "刹把微调旋钮",
  "微调旋钮带线槽；它与本体、锁紧环的三个槽错开时刹车线才被锁住。",
  [0.4, 0.3, 0],
  (f) => {
    f.rod([0.9, LEVER_Y, 0], [1.0, LEVER_Y, 0], 0.032, alloy, undefined, 12);
    f.box([0.95, LEVER_Y + 0.032, 0], [0.06, 0.012, 0.014], bright);
  },
);

detail(
  "levers_lockring",
  "刹把锁紧环",
  "锁紧环贴紧本体时三槽错开，刹车线被锁住；未贴紧时三槽对齐，刹车线可在负载下滑脱。",
  [0.4, 0.2, 0.3],
  (f) => {
    f.rod([0.86, LEVER_Y, 0], [0.895, LEVER_Y, 0], 0.045, steel, undefined, 12);
    f.box([0.877, LEVER_Y + 0.045, 0], [0.03, 0.012, 0.016], bright);
  },
);

detail(
  "levers_reservoir",
  "油壶与隔膜",
  "油壶靠弹性隔膜补偿油液热胀冷缩，本身不与大气相通；隔膜破损或注油口未封闭时空气才会进入油路。",
  [0.5, 0.6, 0],
  (f) => {
    f.rod([1.014, .59, 0], [1.10, .555, 0], .036, steel, undefined, 8);
    f.box([1.16, 0.6, 0], [0.22, 0.09, 0.08], alloy);
    f.box([1.16, 0.655, 0], [0.2, 0.012, 0.07], rubber);
  },
);

detail(
  "air_bubbles",
  "油路气泡",
  "油路进气后气泡随油液流动，闸程变长、手感绵软。",
  [0.5, 0.6, 0.3],
  (f) => {
    for (let i = 0; i < 6; i++)
      f.oval(
        [1.07 + i * 0.032, 0.585 + (i % 2) * 0.022, ((i % 3) - 1) * 0.02],
        [0.012, 0.012, 0.012],
        bright,
      );
  },
);

detail(
  "backlight_phone",
  "手机白屏光源",
  "背光法把白屏手机放在卡钳后方，透过卡钳窗口比较两侧缝隙透出的光带宽度。",
  [-0.6, 0, 0],
  (f) => {
    f.prism(
      roundedRect(0.62, 1.02, 0.07),
      0.02,
      new T.Vector3(-0.78, PAD_Y, 0),
      new T.Vector3(1, 0, 0),
      new T.Vector3(0, 1, 0),
      "#ffffff",
    );
  },
);

/* ------------------------------------------------------------------ *
 * 4. 每帧驱动
 * ------------------------------------------------------------------ */

const bendCache = new WeakMap<
  T.BufferGeometry,
  { base: Float32Array; last: number }
>();

/** 碟片在卡钳窗口附近按高斯衰减挠曲，其余位置保持不动。 */
function bendRotor(geometry: T.BufferGeometry, shift: number) {
  const attr = geometry.attributes.position as T.BufferAttribute;
  let entry = bendCache.get(geometry);
  if (!entry) {
    entry = { base: Float32Array.from(attr.array as Float32Array), last: NaN };
    bendCache.set(geometry, entry);
  }
  if (Math.abs(entry.last - shift) < 1e-5) return;
  entry.last = shift;
  const out = attr.array as Float32Array,
    base = entry.base,
    k = 1 / (2 * BEND_SIGMA * BEND_SIGMA);
  for (let i = 0; i < out.length; i += 3) {
    const dx = base[i] - ROTOR_CENTER[0],
      dy = base[i + 1] - PAD_Y;
    out[i + 2] = base[i + 2] + shift * Math.exp(-(dx * dx + dy * dy) * k);
  }
  attr.needsUpdate = true;
}

const pivot = new T.Vector3(),
  rotated = new T.Vector3(),
  euler = new T.Euler();

/** 绕世界坐标中的枢轴旋转，同时保留 Viewport 写入的爆炸位移。 */
function rotateAbout(
  mesh: T.Object3D,
  angle: number,
  about: Vec3,
  axis: "x" | "z" = "x",
) {
  pivot.set(about[0], about[1], about[2]);
  euler.set(axis === "x" ? angle : 0, 0, axis === "z" ? angle : 0);
  rotated.copy(pivot).applyEuler(euler);
  mesh.rotation.copy(euler);
  mesh.position.add(pivot).sub(rotated);
}

function show(mesh: T.Object3D, visible: boolean) {
  mesh.visible = visible;
  mesh.layers.set(visible ? 0 : HIDDEN_LAYER);
}

function tune(
  materials: readonly T.MeshStandardMaterial[],
  apply: (m: T.MeshPhysicalMaterial) => void,
) {
  for (const material of materials) apply(material as T.MeshPhysicalMaterial);
}

/** 只有能产生轮廓的零件参与阴影通道，其余零件在 animate 中关掉 castShadow。 */
const NO_SHADOW = new Set([
  "pad_spreader_spring",
  "pad_retaining_pin",
  "caliper_mount_bolts",
  "rotor_fixing_bolts_6bolt",
  "piston_seal_left",
  "piston_seal_right",
  "bleed_port_cap",
  "mech_cable",
  "mech_cable_anchor",
  "pad_adjuster_inner",
  "pad_adjuster_outer",
  "levers_barrel",
  "levers_lockring",
  "air_bubbles",
  "backlight_phone",
]);

/**
 * animate 对每个零件各跑一次，而求解里带两次二分；这里按参数值缓存，
 * 一帧内只解一次，参数不变时后续帧直接复用（不分配）。
 */
const PARAM_KEYS = Object.keys(DISC_BRAKE_DEFAULTS) as DiscBrakeParam[];
let cache: {
  values: readonly number[];
  solution: DiscBrakeSolution;
} | null = null;

function solutionFor(params: L2Params): DiscBrakeSolution {
  if (cache) {
    let same = true;
    for (let i = 0; i < PARAM_KEYS.length; i++)
      if (discBrakeParam(params, PARAM_KEYS[i]) !== cache.values[i]) {
        same = false;
        break;
      }
    if (same) return cache.solution;
  }
  const values = PARAM_KEYS.map((k) => discBrakeParam(params, k));
  const solution = solveDiscBrake(params);
  cache = { values, solution };
  return solution;
}

// Use the solver's signed gaps directly. The empty rotor slot has a different
// visual scale from the magnified gaps, so map both free pads to one contact.
function padFace(s: DiscBrakeSolution, outer: boolean) {
  const gap = outer ? s.gapOuterMm : s.gapInnerMm;
  const stroke = outer ? s.advanceOuterMm : s.advanceInnerMm;
  const slotScale = (2 * ROTOR_HALF + (s.gapOuterMm + s.gapInnerMm) * GAP_SCALE)
    / (ROTOR_THICKNESS_MM + s.gapOuterMm + s.gapInnerMm);
  return (outer ? 1 : -1) * (ROTOR_HALF + gap * GAP_SCALE - stroke * (s.rotorInstalled ? GAP_SCALE : slotScale));
}

// Flex the exposed inner cable around the moving anchor. Keep the hose
// housing and the lever socket stationary. Reuse the original vertex data.
const anchorCache = new WeakMap<T.BufferGeometry, {base: Float32Array; y: number; z: number}>();
function followAnchor(geometry: T.BufferGeometry, angle: number, dz: number) {
  const position = geometry.attributes.position as T.BufferAttribute;
  const dy = -0.465 * (Math.cos(angle) - 1) - 0.08 * Math.sin(angle);
  const z = dz - 0.465 * Math.sin(angle) + 0.08 * (Math.cos(angle) - 1);
  let cache = anchorCache.get(geometry);
  if (!cache) {
    cache = {base: Float32Array.from(position.array), y: NaN, z: NaN};
    anchorCache.set(geometry, cache);
  }
  if (cache.y === dy && cache.z === z) return;
  cache.y = dy;
  cache.z = z;
  const {base} = cache;
  for (let i = 0; i < base.length; i += 3) {
    const factor = 1 - T.MathUtils.smoothstep(base[i], 0.014, 0.19);
    position.array[i + 1] = base[i + 1] + factor * dy;
    position.array[i + 2] = base[i + 2] + factor * z;
  }
  position.needsUpdate = true;
  geometry.computeBoundingBox();
  geometry.boundingSphere = null;
}

function drive(unit: Unit, params: L2Params) {
  const { id, mesh } = unit;
  const s = solutionFor(params);
  const single = s.brakeType === 1,
    dual = s.brakeType === 2,
    hybrid = s.brakeType === 3,
    mech = single || dual;
  // Positive offset closes the outer (+Z) gap, toward negative Z.
  const dz = -s.offsetMm * GAP_SCALE;
  const outerAngle = Math.asin(clamp(s.advanceOuterMm * GAP_SCALE / ARM_R, -0.5, 0.5));
  const backlight = discBrakeParam(params, "alignmentMethod") === 1;
  const key = id.replace("l2.brake.", "");

  mesh.castShadow = !NO_SHADOW.has(key);
  let visible = true;

  switch (key) {
    case "brake_rotor_disc": {
      visible = s.rotorInstalled;
      if (visible) bendRotor((mesh as T.Mesh).geometry, s.rotorShiftMm * GAP_SCALE);
      break;
    }
    case "rotor_fixing_bolts_6bolt":
      visible = s.rotorInstalled;
      break;
    case "brake_pad_right":
    case "brake_pad_left": {
      const outer = key === "brake_pad_right";
      mesh.position.z += padFace(s, outer) - PAD_FACE_REF * (outer ? 1 : -1);
      break;
    }
    case "pad_spreader_spring": {
      const inner = padFace(s, false), outer = padFace(s, true);
      mesh.position.z += (inner + outer) / 2;
      mesh.scale.z = ((outer - inner) / 2 + FRICTION_T + BACKING_T) / PAD_BACK_FACE;
      break;
    }
    case "piston_right":
    case "piston_left": {
      const outer = key === "piston_right";
      // 线拉油碟按 A 级证据只建臂侧单活塞，不臆造对侧活塞与密封圈。
      visible = outer ? s.hydraulic : s.hydraulic && !s.fixedInner;
      // Seat the piston against the actual backing plate, even when the
      // static offset was already large enough to touch the disk.
      mesh.position.z += padFace(s, outer) - (outer ? 1 : -1) * (0.088 - FRICTION_T - BACKING_T);
      break;
    }
    case "piston_seal_right":
    case "piston_seal_left": {
      const outer = key === "piston_seal_right";
      visible = outer ? s.hydraulic : s.hydraulic && !s.fixedInner;
      mesh.position.z += dz;
      break;
    }
    case "caliper_body_outer":
    case "caliper_body_inner":
      visible = s.brakeType === 0;
      mesh.position.z += dz;
      // Let the pad window stay readable during a squeeze. Retain an
      // opaque silhouette when inspecting the separated housing.
      tune(unit.materials, (m) => {
        const cut = Math.abs(mesh.position.z - dz) < 0.25;
        if (m.transparent !== cut) {
          m.transparent = cut;
          m.depthWrite = !cut;
          m.needsUpdate = true;
        }
        m.opacity = cut ? 0.27 : 1;
      });
      break;
    case "bleed_port_cap":
      visible = s.hydraulic;
      mesh.position.z += dz;
      if (s.portOpen) mesh.position.y += 0.07;
      break;
    case "banjo_hose_entry":
      visible = s.hydraulic;
      mesh.position.z += dz;
      break;
    case "mech_body":
      visible = mech;
      mesh.position.z += dz;
      break;
    case "hybrid_body":
      visible = hybrid;
      mesh.position.z += dz;
      break;
    case "mech_arm_outer":
    case "hybrid_arm": {
      visible = key === "hybrid_arm" ? hybrid : mech;
      rotateAbout(mesh, outerAngle, ARM_PIVOT);
      mesh.position.z += dz;
      break;
    }
    case "mech_arm_inner": {
      visible = dual;
      const advance = s.advanceInnerMm * GAP_SCALE;
      rotateAbout(mesh, -Math.asin(clamp(advance / ARM_R, -0.5, 0.5)), [0, 0.7, -0.12]);
      mesh.position.z += dz;
      break;
    }
    case "mech_cable_anchor": {
      visible = mech;
      rotateAbout(mesh, outerAngle, ARM_PIVOT);
      mesh.position.z += dz;
      break;
    }
    case "mech_cable":
      visible = s.cable;
      if (visible) followAnchor((mesh as T.Mesh).geometry, outerAngle, dz);
      mesh.position.x -= s.cableSlip * 0.09;
      mesh.position.y -= s.cableSlip * 0.03;
      break;
    case "pad_adjuster_inner":
      visible = mech;
      mesh.position.z += dz;
      rotateAbout(
        mesh,
        discBrakeParam(params, "fixedPadTurns") * tau,
        KNOB_INNER,
        "z",
      );
      break;
    case "pad_adjuster_outer":
      visible = dual;
      mesh.position.z += dz;
      rotateAbout(
        mesh,
        discBrakeParam(params, "movingPadTurns") * tau,
        KNOB_OUTER,
        "z",
      );
      break;
    case "levers_body":
      break;
    case "levers_blade": {
      // 刹把行程只驱动拉臂，卡钳侧是否跟得上由物理模型决定（滑脱时拉臂照常移动）。
      rotateAbout(
        mesh,
        discBrakeParam(params, "leverTravel") * LEVER_SWING,
        LEVER_PIVOT,
        "z",
      );
      break;
    }
    case "levers_barrel":
      visible = s.cable;
      break;
    case "levers_lockring": {
      visible = s.cable;
      // 贴紧时三槽错开 90°；未贴紧时转到对齐并退离本体。
      rotateAbout(mesh, s.lockringLoose ? 0 : Math.PI / 2, LOCKRING_CENTER);
      if (s.lockringLoose) mesh.position.x -= 0.05;
      break;
    }
    case "levers_reservoir": {
      visible = s.hydraulic;
      tune(unit.materials, (m) => {
        if (!m.transparent) {
          m.transparent = true;
          m.opacity = 0.38;
          m.depthWrite = false;
          m.needsUpdate = true;
        }
      });
      break;
    }
    case "air_bubbles": {
      visible = s.hydraulic && s.airInCircuit > 0;
      if (visible) {
        const t = performance.now() / 1000;
        mesh.position.x -= s.airInCircuit * 0.06 + Math.sin(t * 2.2) * 0.01;
        mesh.position.y += Math.cos(t * 1.7) * 0.008;
        mesh.scale.setScalar(0.55 + s.airInCircuit * 0.75);
        tune(unit.materials, (m) => {
          if (!m.transparent) {
            m.transparent = true;
            m.opacity = 0.85;
            m.needsUpdate = true;
          }
        });
      }
      break;
    }
    case "backlight_phone": {
      visible = backlight;
      if (visible)
        tune(unit.materials, (m) => {
          m.metalness = 0;
          m.roughness = 1;
          m.color.setRGB(2.4, 2.4, 2.4);
        });
      break;
    }
    default:
      // 弹片、插销、PM 螺栓等其余卡钳侧零件只跟随卡钳横移。
      mesh.position.z += dz;
  }

  show(mesh, visible);
}

/* ------------------------------------------------------------------ *
 * 5. 工位定义
 * ------------------------------------------------------------------ */

const controls: L2ControlSpec[] = [
  {
    key: "brakeType",
    kind: "segmented",
    label: "碟刹制式",
    initial: DISC_BRAKE_DEFAULTS.brakeType,
    options: BRAKE_TYPES,
  },
  {
    key: "alignmentMethod",
    kind: "segmented",
    label: "调碟方法",
    initial: DISC_BRAKE_DEFAULTS.alignmentMethod,
    options: ALIGNMENT_METHODS,
  },
  {
    key: "caliperOffset",
    kind: "slider",
    label: "卡钳横向偏移 mm",
    initial: DISC_BRAKE_DEFAULTS.caliperOffset,
  },
  {
    key: "leverTravel",
    kind: "slider",
    label: "刹把行程",
    initial: DISC_BRAKE_DEFAULTS.leverTravel,
  },
  {
    key: "fixedPadTurns",
    kind: "slider",
    label: "内侧微调旋钮 圈",
    initial: DISC_BRAKE_DEFAULTS.fixedPadTurns,
  },
  {
    key: "movingPadTurns",
    kind: "slider",
    label: "外侧微调旋钮 圈",
    initial: DISC_BRAKE_DEFAULTS.movingPadTurns,
  },
  { key: "rotorInstalled", kind: "toggle", label: "碟片在位", initial: DISC_BRAKE_DEFAULTS.rotorInstalled },
  { key: "bleedPortOpen", kind: "toggle", label: "开放口", initial: DISC_BRAKE_DEFAULTS.bleedPortOpen },
  { key: "inverted", kind: "toggle", label: "车身倒置", initial: DISC_BRAKE_DEFAULTS.inverted },
];

export const discBrakeBench: L2SubsystemDefinition & { id: "hydraulic_disc" } = {
  id: "hydraulic_disc",
  title: "碟刹调碟与闸程",
  subtitle: "4 制式 · 调碟 · 闸程 · 违规演示",
  availableWhen: (selection) =>
    selection["slot.brakes"] === hydraulic ||
    selection["slot.brakes"] === mechanical,
  resolveParent(id, parts) {
    if (!this.parts.some((p) => p.id === id)) return;
    const base = id.includes("rotor")
      ? "brake_rotor_front"
      : id.includes("levers") ||
          id.includes("mech_cable") ||
          id.includes("air_bubbles")
        ? "brake_levers_hoses"
        : "brake_caliper_front";
    return parts.find((p) => p.baseId === base)?.partId;
  },
  defaultCamera: {
    target: [0.3, 0.1, 0],
    direction: [0.55, 0.25, 1],
    width: 2.7,
    height: 2.1,
  },
  parents: [
    "brake_caliper_front",
    "brake_caliper_rear",
    "brake_rotor_front",
    "brake_rotor_rear",
    "brake_levers_hoses",
  ],
  parts,
  controls,
  evaluateState(params: L2Params): SimulationState {
    const s = solutionFor(params);
    return {
      readings: {
        clearanceInner: Math.max(0,s.gapInnerMm+s.rotorShiftMm-s.advanceInnerMm),
        clearanceOuter: Math.max(0,s.gapOuterMm-s.rotorShiftMm-s.advanceOuterMm),
        contact: Number(s.rotorInstalled && s.contact),
        gapInnerMm: s.gapInnerMm,
        gapOuterMm: s.gapOuterMm,
        rotorShiftMm: s.rotorShiftMm,
        leverToContact: s.leverToContact,
        leverToClamp: s.leverToClamp,
        overTravelMm: s.overTravelMm,
        cableSlip: s.cableSlip,
        airInCircuit: s.airInCircuit,
        clamped: s.clamped ? 1 : 0,
      },
      warnings: s.warnings,
    };
  },
  animate(unit, params) {
    drive(unit, params);
  },
};

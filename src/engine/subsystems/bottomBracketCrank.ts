import { isRoad,ROAD_RINGS } from "../../data/road";
import * as T from "three";
import type { Vec3 } from "../../data/schema";
import { Fabricator, palette, radial, tau, toothedShape } from "../geometry";
import type { DetailPart, L2Params, L2SubsystemDefinition } from "./types";
const { alloy, steel, rubber, bright } = palette;
// A metal this dark only shows its reflections, so the frame and crank surfaces
// carry a lighter vertex tint than the palette's graphite to stay readable.
const frame = "#7b8693",
  crank = "#a3acb9";
// One bench unit is 200 mm: the 73 mm shell and both cups stay legible next to a 170 mm crank.
const S = 0.005;
const parts: DetailPart[] = [];
function detail(
  key: string,
  label: string,
  description: string,
  axis: Vec3,
  build: NonNullable<DetailPart["build"]>,
) {
  parts.push({ id: "l2.bb." + key, label, description, axis, build });
}
/** A coaxial ring between two axial stations, both in millimetres from the shell centre. */
function band(
  f: Fabricator,
  outer: number,
  inner: number,
  from: number,
  to: number,
  color: string,
) {
  f.sleeve(
    [0, 0, Math.min(from, to) * S],
    outer * S,
    inner * S,
    Math.abs(to - from) * S,
    color,
  );
}
/**
 * A thread ridge wound over the cup's threaded body. `hand` is +1 for a
 * right-hand helix and -1 for a left-hand one, so the winding direction is
 * readable whichever end the cup is observed from.
 */
function thread(
  f: Fabricator,
  radius: number,
  from: number,
  to: number,
  hand: number,
  color: string,
) {
  const pitch = 2.5,
    steps = Math.round((Math.abs(to - from) / pitch) * 14),
    points: Vec3[] = [];
  for (let i = 0; i <= steps; i++) {
    const z = from + (to - from) * (i / steps),
      angle = (hand * z * tau) / pitch;
    points.push([radius * S * Math.cos(angle), radius * S * Math.sin(angle), z * S]);
  }
  f.cable(points, 0.55 * S, color, 96);
}
function armShape(length: number, boss: number, eye: number, up: boolean) {
  const s = new T.Shape();
  if (up) {
    s.absarc(0, 0, boss * S, Math.PI, tau, false);
    s.absarc(0, length * S, eye * S, 0, Math.PI, false);
  } else {
    s.absarc(0, 0, boss * S, 0, Math.PI, false);
    s.absarc(0, -length * S, eye * S, Math.PI, tau, false);
  }
  s.closePath();
  return s;
}

detail(
  "bb_shell",
  "BSA 73 mm 五通壳体",
  "车架五通两端面间 73 mm；外挂培林落在两侧端面之外。内孔为 1.37″×24T 螺纹座。",
  [0, 0.35, 0],
  (f) => {
    band(f, 21, 17.7, -36.5, 36.5, frame);
    // One cut seat tube is enough frame context; a down tube would point at the
    // camera and hide the shell the cutaway is meant to open.
    f.rod([-5.9 * S, 20.1 * S, 0], [-19.6 * S, 67.2 * S, 0], 16 * S, frame);
    f.rod([-19.6 * S, 67.2 * S, 0], [-19.8 * S, 67.9 * S, 0], 13 * S, rubber);
  },
);
for (const side of [1, -1] as const) {
  const drive = side === 1;
  detail(
    drive ? "drive_cup" : "non_drive_cup",
    drive ? "驱动侧外挂培林杯（左牙）" : "非驱动侧外挂培林杯（右牙）",
    drive
      ? "驱动侧为左旋螺纹：从杯外侧观察，逆时针旋入。杯内嵌装密封培林。"
      : "非驱动侧为右旋螺纹：从杯外侧观察，顺时针旋入。杯内嵌装密封培林。",
    [0, 0, side * 0.25],
    (f) => {
      band(f, 17.4, 15.25, side * 24, side * 36.5, alloy);
      band(f, 20.5, 15.25, side * 36.5, side * 39.5, alloy);
      band(f, 19.5, 18.6, side * 39.5, side * 57.5, alloy);
      thread(f, 17.5, side * 24, side * 36.5, drive ? -1 : 1, steel);
    },
  );
}
detail(
  "cartridge_bearings",
  "密封培林 ×2",
  "两只密封培林分别嵌在两侧杯内，内圈与 24 mm 轴心配合，端面密封挡住水与泥沙。",
  [0, 0, 0],
  (f) => {
    for (const side of [1, -1]) {
      band(f, 18.5, 16.2, side * 50, side * 57, steel);
      band(f, 16.2, 14.2, side * 51, side * 56, rubber);
      band(f, 14.2, 12.2, side * 50, side * 57, steel);
    }
  },
);
detail(
  "spacer",
  "2.5 mm 垫圈",
  "73 mm 壳体的常规配置：驱动侧单片 2.5 mm 垫圈，垫在杯端面与曲柄之间。",
  [0, 0, 0.45],
  (f) => band(f, 20.5, 12.2, 57.5, 60, alloy),
);
detail(
  "inner_sleeve",
  "中空防水内套管",
  "内套管跨越整个五通并与两侧杯口搭接，内径留出旋转轴的通过空间；两端各有一只 O 形圈。",
  [0, 0, 0],
  (f) => {
    band(f, 15, 12.6, -49, 49, alloy);
    for (const z of [-36, 36]) f.ring([0, 0, z * S], 15.2 * S, 1.2 * S, rubber);
  },
);
detail(
  "drive_crank_spindle",
  "驱动侧曲柄与轴心",
  "两片式曲柄：轴心固定在右臂总成上并贯穿两侧培林，左端为外花键。",
  [0, 0, 0.8],
  (f) => {
    f.rod([0, 0, -79 * S], [0, 0, 72 * S], 12 * S, steel);
    for (let i = 0; i < 12; i++) {
      const angle = (i * tau) / 12;
      f.box(
        radial(0, 0, -68.5 * S, 12.2 * S, angle),
        [1.6 * S, 2.4 * S, 21 * S],
        steel,
        angle,
      );
    }
    f.plate(armShape(170, 15, 11, true), 18 * S, [0, 0, 69 * S], crank, 0, 1.5 * S);
    for (let i = 0; i < 4; i++) {
      const angle = Math.PI / 4 + (i * tau) / 4;
      f.beam(
        [0, 0, 64 * S],
        radial(0, 0, 64 * S, 48 * S, angle),
        15 * S,
        8 * S,
        crank,
        1.2 * S,
      );
    }
    f.rod([0, 170 * S, 60 * S], [0, 170 * S, 78 * S], 6 * S, steel);
  },
);
detail(
  "chainring",
  "32T 正负齿盘片",
  "单盘正负齿：宽齿与窄齿交替，链条在窄齿处被两侧宽齿夹住而不易掉链。4 颗 M8 盘片螺钉固定在曲柄蜘蛛臂上。",
  [0, 0, 0.6],
  (f,selection) => {
    if(isRoad(selection)){
      const [large,small]=ROAD_RINGS;
      f.plate(toothedShape(101*S,large,.51,.2),2*S,[0,0,58*S],bright);
      f.plate(toothedShape(68.8*S,small,.67,.2),2*S,[0,0,52*S],steel);
      for(let i=0;i<4;i++){
        const angle=Math.PI/4+i*tau/4;
        f.bolt(radial(0,0,55*S,54*S,angle),4*S,6*S,steel);
      }
      return;
    }
    f.plate(toothedShape(64.7 * S, 32, 0.68, 0.2), 3 * S, [0, 0, 58 * S], bright);
    for (let i = 0; i < 32; i += 2) {
      const angle = (i * tau) / 32;
      f.box(
        radial(0, 0, 58 * S, 60.5 * S, angle),
        [7 * S, 5 * S, 4.6 * S],
        steel,
        angle,
      );
    }
    for (let i = 0; i < 4; i++) {
      const angle = Math.PI / 4 + (i * tau) / 4;
      f.bolt(radial(0, 0, 55 * S, 48 * S, angle), 4 * S, 3 * S, steel);
    }
  },
);
detail(
  "left_crank",
  "左曲柄臂",
  "左臂花键孔套入轴心左端，与右臂相差 180°；夹紧开缝沿臂长方向开出。",
  [0, 0, -0.55],
  (f) => {
    f.plate(armShape(170, 15, 11, false), 18 * S, [0, 0, -69 * S], crank, 0, 1.5 * S);
    f.box([0, -27 * S, -78.3 * S], [1.2 * S, 38 * S, 0.8 * S], rubber);
    f.rod([0, -170 * S, -78 * S], [0, -170 * S, -60 * S], 6 * S, steel);
  },
);
detail(
  "preload_cap",
  "星形预紧盖",
  "预紧盖旋入左臂外端的轴心端头，把左臂拉向轴心花键；星形齿便于手工具旋拧。",
  [0, 0, -0.75],
  (f) => {
    f.plate(toothedShape(10 * S, 8, 0, 0.22), 3 * S, [0, 0, -80 * S], steel);
    // An asymmetric witness mark makes even a small twist visible.
    f.box([4 * S, 0, -81.6 * S], [6 * S, 1.8 * S, 0.3 * S], rubber);
  },
);
detail(
  "pinch_bolts",
  "双夹紧螺栓与止动片",
  "两颗夹紧螺栓横跨左臂开缝，把左臂锁紧在轴心花键上；止动片齿与轴孔相对。",
  [0.22, 0, -0.55],
  (f) => {
    for (const y of [-24, -40]) {
      f.rod([-15 * S, y * S, -69 * S], [15 * S, y * S, -69 * S], 3 * S, steel);
      f.rod(
        [15 * S, y * S, -69 * S],
        [18 * S, y * S, -69 * S],
        5 * S,
        rubber,
        undefined,
        6,
      );
    }
    f.box([0, -15 * S, -79 * S], [18 * S, 10 * S, 2 * S], steel);
  },
);

const SPINDLE = "l2.bb.drive_crank_spindle",
  SHELL = "l2.bb.bb_shell";
// The crank turns about the bottom bracket axis; the angle is shared by every
// part fixed to the spindle so a pedal stroke keeps the two arms 180° apart.
const rotating = new Set([
  SPINDLE,
  "l2.bb.chainring",
  "l2.bb.left_crank",
  "l2.bb.preload_cap",
  "l2.bb.pinch_bolts",
]);
const crankParts = new Set([
  "drive_crank_spindle",
  "chainring",
  "left_crank",
  "preload_cap",
  "pinch_bolts",
]);
const cap = "l2.bb.preload_cap";
const left = new Set([cap, "l2.bb.left_crank", "l2.bb.pinch_bolts"]);
const crankRpm = ({ crank_spin, crank_speed = 0.5 }: L2Params) => crank_spin ? crank_speed * 60 : 0;
// Exaggerate the take-up distance. This bench has no bearing load model.
export const leftGapMm = ({ bb_preload = 1 }: L2Params) => 4 * (1 - bb_preload);

export const bbBench: L2SubsystemDefinition = {
  id: "bottom_bracket_crank",
  title: "中轴与牙盘",
  subtitle: "BSA 73 mm 外挂杯 · 两片式曲柄",
  availableWhen: (selection) =>
    selection["bike.type"]==="road" || selection["slot.drivetrain_front"] === "crankset_1x_32t_narrow_wide",
  resolveParent(id, parts) {
    if (!this.parts.some((p) => p.id === id)) return;
    const base = crankParts.has(id.split(".").at(-1) ?? "")
      ? "crankset_1x"
      : "bottom_bracket";
    return parts.find((p) => p.baseId === base)?.partId;
  },
  defaultCamera: {
    target: [0, 0, 0],
    // Seen from the non-drive side, so the shell and both cups stay in front of
    // the chainring and the cutaway can actually show what is inside.
    direction: [0.85, 0.3, -0.42],
    width: 2.4,
    // Tall enough that the left crank arm still clears the frame once it has
    // been pulled out towards the camera.
    height: 2.4,
  },
  parents: ["bottom_bracket", "crankset_1x"],
  parts,
  controls: [
    { key: "crank_spin", kind: "toggle", label: "曲柄踩踏旋转", initial: 0 },
    { key: "bb_cutaway", kind: "toggle", label: "五通剖视", initial: 0 },
    { key: "crank_phase", kind: "slider", label: "转动曲柄", initial: 0 },
    { key: "crank_speed", kind: "slider", label: "曲柄转速", initial: 0.5 },
    { key: "bb_preload", kind: "slider", label: "左臂贴合", initial: 1 },
  ],
  evaluateState(params) {
    return {
      readings: { crankRpm: crankRpm(params), leftGapMm: leftGapMm(params) },
      warnings: [],
    };
  },
  animate({ mesh, materials, id }, params, dt) {
    const { crank_phase = 0, bb_cutaway, _reset = 0 } = params;
    if (rotating.has(id)) {
      // Preserve the accumulated pedal angle when switching to hand rotation.
      // Store the clock on the instance so another bench cannot reset this one.
      const clock = mesh.userData;
      if (clock.reset !== _reset) {
        clock.reset = _reset;
        clock.turns = 0;
      } else {
        clock.turns = (clock.turns + dt * crankRpm(params) / 60) % 1;
      }
      mesh.rotation.z = (clock.turns + crank_phase) * tau;
      if (left.has(id)) {
        const gap = leftGapMm(params);
        mesh.position.z -= gap * S;
        if (id === cap) mesh.rotation.z += (gap / 4) * tau;
      }
    }
    if (id === SHELL)
      for (const material of materials) {
        material.transparent = !!bb_cutaway;
        material.opacity = bb_cutaway ? 0.3 : 1;
        material.depthWrite = !bb_cutaway;
      }
  },
};

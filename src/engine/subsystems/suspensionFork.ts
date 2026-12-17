import * as T from "three";
import type { Vec3 } from "../../data/schema";
import { discShape, Fabricator, palette } from "../geometry";
import { localBox, type Unit } from "../sceneTypes";
import type { DetailPart, L2Params, L2SubsystemDefinition } from "./types";
const { alloy, steel, rubber, graphite, brass, bright } = palette;
// A dark metal only shows its reflections, so the castings and tubes carry
// lighter vertex tints than the palette's graphite to stay readable.
const magnesium = "#828d9b",
  crown = "#7b8693",
  seal = "#39424c",
  foam = "#5d6875",
  air = "#cfd8e3",
  airDark = "#8b96a5";
// One bench unit is 250 mm: the whole fork still fits one frame when exploded.
const S = 0.004;
/** Stations in millimetres above the axle; the fork axis is the bench Y axis. */
const MID = 300,
  LEG = 65,
  // The air spring lives in the left (non-drive) leg, the damper in the right one.
  AIR_Z = -LEG,
  DAMPER_Z = LEG,
  CROWN_BOTTOM = 510,
  CROWN_TOP = 540,
  STEERER_TOP = 630,
  STANCHION_BOTTOM = 210,
  LOWER_TOP = 355,
  LOWER_BOTTOM = -22;
const TRAVEL = 120 * S,
  // A locked fork still gives a few millimetres over sharp chatter.
  LOCKED = 0.04,
  LOCK_ANGLE = 1.25,
  LOCK_GLOW = 1.7;
// The legs are too tall to separate along the fork axis inside one frame, so
// the air spring and the damper leave their legs sideways when exploded.
const AIR_OUT = -0.85,
  DAMPER_OUT = 0.85;
const LOWERS = "l2.fork.lowers_arch",
  SEALS = "l2.fork.dust_seals",
  FOAM = "l2.fork.foam_rings",
  STANCHIONS = "l2.fork.stanchions_crown_steerer",
  CAP = "l2.fork.air_top_cap",
  PISTON = "l2.fork.air_piston_shaft",
  POSITIVE = "l2.fork.positive_chamber",
  NEGATIVE = "l2.fork.negative_chamber",
  DAMPER = "l2.fork.damper_cartridge",
  KNOB = "l2.fork.lockout_knob";
// The chamber volumes are baked around their own pivot so a compression stroke
// can scale them without moving the face that stays put.
const POSITIVE_TOP = (505 - MID) * S,
  POSITIVE_H = 163 * S,
  NEGATIVE_BOTTOM = (292 - MID) * S,
  NEGATIVE_H = 38 * S,
  KNOB_Y = (CROWN_TOP + 8 - MID) * S,
  KNOB_Z = DAMPER_Z * S;

const at = (x: number, y: number, z: number): Vec3 => [x * S, (y - MID) * S, z * S];
const AXIS = new T.Vector3(0, 1, 0),
  UP = new T.Vector3(0, 0, -1);
/** A ring or sleeve along the fork axis between two stations, in millimetres. */
function tube(
  f: Fabricator,
  z: number,
  outer: number,
  inner: number,
  from: number,
  to: number,
  color: string,
) {
  f.prism(
    discShape(outer * S, inner * S),
    Math.abs(to - from) * S,
    new T.Vector3(0, ((from + to) / 2 - MID) * S, z * S),
    AXIS,
    UP,
    color,
  );
}
function ghost(material: T.MeshStandardMaterial, on: number) {
  material.transparent = !!on;
  material.opacity = on ? 0.3 : 1;
  material.depthWrite = !on;
}
/**
 * The cast arch in the bench's plan view: `front` is the apex of its front face
 * and `band` its wall thickness, both along -X. Shape +Y maps to bench -Z.
 */
function archShape(front: number, root: number, band: number) {
  const s = new T.Shape(),
    half = LEG * S;
  s.moveTo(root, -half);
  s.quadraticCurveTo(2 * front - root, 0, root, half);
  s.lineTo(root + band, half);
  s.quadraticCurveTo(2 * (front + band) - (root + band), 0, root + band, -half);
  s.closePath();
  return s;
}

const parts: DetailPart[] = [];
function detail(
  id: string,
  label: string,
  description: string,
  axis: Vec3,
  build: NonNullable<DetailPart["build"]>,
) {
  parts.push({ id, label, description, axis, build });
}

detail(
  LOWERS,
  "镁合金外管与叉桥",
  "两条镁合金外管由叉桥连成一体，底部是桶轴勾爪；左腿后侧带碟刹安装座，叉桥上卡着油管导向扣。",
  [0, -0.28, 0],
  (f) => {
    for (const z of [AIR_Z, DAMPER_Z]) {
      tube(f, z, 21, 18, LOWER_BOTTOM, 330, magnesium);
      tube(f, z, 23, 18, 330, LOWER_TOP, magnesium);
      tube(f, z, 23, 18, LOWER_BOTTOM, 36, magnesium);
      f.sleeve(at(0, 0, z - 9), 14 * S, 6 * S, 18 * S, magnesium);
      f.rod(at(0, LOWER_BOTTOM - 6, z), at(0, LOWER_BOTTOM + 4, z), 7 * S, steel);
      f.rod(
        at(0, LOWER_BOTTOM - 11, z),
        at(0, LOWER_BOTTOM - 6, z),
        9 * S,
        steel,
        undefined,
        6,
      );
    }
    // The arch and the brake mount sit on opposite faces of the fork: the arch
    // faces the bench front (-X), the caliper mount the rear.
    for (const y of [52, 126]) {
      f.rod(at(19, y, AIR_Z), at(33, y, AIR_Z), 5 * S, magnesium);
      f.rod(at(33, y, AIR_Z), at(37, y, AIR_Z), 3.2 * S, steel, undefined, 6);
    }
    f.prism(
      archShape(-40 * S, -8 * S, 16 * S),
      34 * S,
      new T.Vector3(0, (315 - MID) * S, 0),
      AXIS,
      UP,
      magnesium,
      3 * S,
    );
    f.box(at(-33, 326, -32), [9 * S, 9 * S, 5 * S], seal);
    // The rebound adjuster hangs off the bottom of the damper leg.
    f.box(at(0, LOWER_BOTTOM - 13, DAMPER_Z + 12), [6 * S, 5 * S, 18 * S], steel);
  },
);
detail(
  SEALS,
  "防尘油封圈 ×2",
  "卡在每条外管顶端，刮掉内管表面的泥沙和水；唇口一旦破损，泥水就会直接进到下方的海绵环。",
  [0, -0.06, 0],
  (f) => {
    for (const z of [AIR_Z, DAMPER_Z]) {
      tube(f, z, 18, 15.2, 340, 356, seal);
      tube(f, z, 23.5, 20.5, 347, 357, steel);
    }
  },
);
detail(
  FOAM,
  "浸油海绵环 ×2",
  "套在内管上、藏在油封圈下方：吸附润滑油并持续润湿内管表面。缺油干磨会在内管上拉出划痕。",
  [0, -0.16, 0],
  (f) => {
    for (const z of [AIR_Z, DAMPER_Z]) tube(f, z, 17.8, 15.3, 322, 340, foam);
  },
);
// The tubes have to be see-through while the crown stays solid, so the part is
// bound to the tube mesh and the crown rides along in the same group.
parts.push({
  id: STANCHIONS,
  subPartId: "stanchions_crown_steerer",
  label: "阳极内管与叉肩舵管",
  description:
    "两条 30 mm 阳极内管压入叉肩，叉肩中央是锥形舵管；内管插进外管里，相对滑动就是避震行程。",
  axis: [0, 0, 0],
});
detail(
  CAP,
  "气嘴顶盖",
  "左腿顶盖内置气嘴：旋开即可用前叉气筒增减气压。气压越高避震越硬，须按骑手体重与行程设定。",
  [0, 0.34, 0],
  (f) => {
    f.rod(at(0, CROWN_TOP, AIR_Z), at(0, CROWN_TOP + 10, AIR_Z), 18 * S, alloy);
    f.rod(at(0, CROWN_TOP + 10, AIR_Z), at(0, CROWN_TOP + 16, AIR_Z), 6 * S, brass);
    f.rod(
      at(0, CROWN_TOP + 16, AIR_Z),
      at(0, CROWN_TOP + 19, AIR_Z),
      8 * S,
      steel,
      undefined,
      6,
    );
  },
);
detail(
  PISTON,
  "空气弹簧活塞与活塞杆",
  "活塞把气室分成正、负两腔；活塞杆下端锁在左腿底栓上，随外管一起上下移动。",
  [0, 0.2, AIR_OUT],
  (f) => {
    tube(f, AIR_Z, 12.8, 4.2, 330, 342, alloy);
    tube(f, AIR_Z, 11, 4.2, 316, 330, rubber);
    f.rod(at(0, 15, AIR_Z), at(0, 342, AIR_Z), 4 * S, bright);
  },
);
detail(
  POSITIVE,
  "正气室",
  "活塞上方的主气室：压缩行程中被压缩，储存的空气提供主要回弹力。",
  [0, 0.2, AIR_OUT],
  (f) => f.rod([0, 0, 0], [0, -POSITIVE_H, 0], 12.6 * S, air),
);
detail(
  NEGATIVE,
  "负气室",
  "活塞下方的气室：压缩时容积增大、气压降低，抵消正气室的初段硬度，让前叉起步更灵敏。",
  [0, 0.2, AIR_OUT],
  (f) => f.rod([0, 0, 0], [0, NEGATIVE_H, 0], 12.6 * S, airDark),
);
// The damper body stays in the crown while the rod rides in the lower leg, so
// the part is bound to the rod and the body travels with the group.
parts.push({
  id: DAMPER,
  subPartId: "damper_cartridge",
  label: "右侧油压阻尼棒",
  description:
    "阻尼筒固定在右腿叉肩上，阻尼棒下端锁在右腿底栓；油液通过节流孔把冲击动能变成热量，锁死旋钮关闭的正是这条油路。",
  axis: [0, -0.3, 0],
});
detail(
  KNOB,
  "顶置锁死旋钮",
  "旋钮关闭阻尼油路：锁死后前叉几乎不再伸缩，只留极小行程过滤路面细碎振动，用于爬坡与冲刺。",
  [0, 0.34, 0],
  (f) => {
    f.rod([0, -8 * S, 0], [0, 8 * S, 0], 15 * S, graphite);
    f.box([0, 2 * S, 16 * S], [7 * S, 6 * S, 22 * S], alloy);
  },
);

function group(id: string, major: Vec3, ...meshes: T.Mesh[]): Unit {
  const root = new T.Group();
  root.name = id;
  for (const mesh of meshes) root.add(mesh);
  return {
    mesh: root,
    materials: meshes.map((m) => m.material as T.MeshStandardMaterial),
    box: localBox(root),
    id,
    major,
    minor: [0, 0, 0],
    origin: [0, 0, 0],
  };
}
// Everything that rides in the lower legs moves up the stanchions on a stroke.
const lowering = new Set([LOWERS, SEALS, FOAM, PISTON]);
const stroke = ({ compression = 0, lockout }: L2Params) => compression * (lockout ? LOCKED : 1) * TRAVEL;
const peak = (params: L2Params) => Math.max(stroke(params), (params.fork_marker ?? 0) * TRAVEL);

export const forkBench: L2SubsystemDefinition = {
  id: "air_suspension_fork",
  title: "避震前叉",
  subtitle: "单气室气叉 · 120 mm 行程 · 剖视",
  availableWhen: (selection) =>
    selection["slot.fork"] === "air_suspension_120mm_boost",
  resolveParent(id, parts) {
    if (!this.parts.some((p) => p.id === id)) return;
    return parts.find((p) => p.baseId === "suspension_fork")?.partId;
  },
  defaultCamera: {
    target: [0, 0, 0],
    // From the front and the drive side, where the key light reaches the fork:
    // the arch reads as its face and the damper leg sits in front.
    direction: [-0.75, 0.25, 0.6],
    // Wide enough for the air spring and the damper to leave their legs sideways.
    width: 2.6,
    height: 3.3,
  },
  parents: ["suspension_fork"],
  parts,
  controls: [
    { key: "compression", kind: "slider", label: "压缩行程", initial: 0 },
    { key: "lockout", kind: "toggle", label: "锁死", initial: 0 },
    { key: "lower_cutaway", kind: "toggle", label: "外管剖视", initial: 1 },
    { key: "fork_marker", kind: "slider", label: "行程标记", initial: 0 },
  ],
  evaluateState(params) {
    const travel = stroke(params);
    return {
      readings: {
        travelMm: travel / S,
        peakMm: peak(params) / S,
        positiveVolumePct: 100 * (1 - travel / POSITIVE_H),
      },
      warnings: [],
    };
  },
  buildGroups() {
    const tubes = new Fabricator();
    for (const z of [AIR_Z, DAMPER_Z])
      tube(tubes, z, 15, 13, STANCHION_BOTTOM, CROWN_BOTTOM + 2, bright);
    // Short etched graduations every 10 mm on the front of the damper leg.
    for (let i = 0; i <= 12; i++) {
      const span = i % 3 ? 3 : 6;
      tubes.rod(at(-15, 358 + i * 10, DAMPER_Z - span),
        at(-15, 358 + i * 10, DAMPER_Z + span), 0.7 * S, graphite);
    }
    const tubeMesh = tubes.finish(STANCHIONS);
    tubeMesh.userData.subPartId = "stanchions_crown_steerer";

    const ring = new Fabricator();
    ring.add(new T.TorusGeometry(17.4 * S, 2.4 * S, 10, 40), at(0, 360, DAMPER_Z),
      "#f97234", new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), Math.PI / 2));
    const marker = ring.finish(SEALS);
    marker.name = "travel-marker";

    const body = new Fabricator();
    body.beam(at(0, 525, -92), at(0, 525, 92), 46 * S, 30 * S, crown, 3 * S);
    body.rod(at(0, CROWN_BOTTOM - 4, 0), at(0, CROWN_TOP + 4, 0), 25 * S, crown);
    for (const z of [AIR_Z, DAMPER_Z])
      body.rod(at(0, CROWN_BOTTOM - 2, z), at(0, CROWN_TOP + 2, z), 22 * S, crown);
    body.rod(at(0, CROWN_TOP, 0), at(0, STEERER_TOP, 0), 19.9 * S, alloy, 14.3 * S);
    // The negative air seal head and its base plate are pressed into the left tube.
    tube(body, AIR_Z, 13, 4.4, 278, 292, graphite);
    tube(body, AIR_Z, 13, 4.4, 262, 268, alloy);

    const cartridge = new Fabricator();
    tube(cartridge, DAMPER_Z, 12.8, 10, 300, 505, alloy);
    tube(cartridge, DAMPER_Z, 12.8, 4.4, 290, 300, graphite);
    cartridge.rod(at(0, 505, DAMPER_Z), at(0, CROWN_BOTTOM + 2, DAMPER_Z), 13 * S, alloy);

    const rod = new Fabricator();
    rod.rod(at(0, 15, DAMPER_Z), at(0, 318, DAMPER_Z), 4 * S, bright);
    tube(rod, DAMPER_Z, 9.8, 4.2, 306, 318, brass);
    const rodMesh = rod.finish(DAMPER);
    rodMesh.userData.subPartId = "damper_cartridge";

    return [
      group(STANCHIONS, [0, 0.2, 0], body.finish(STANCHIONS), tubeMesh, marker),
      group(DAMPER, [0, 0.2, DAMPER_OUT], cartridge.finish(DAMPER), rodMesh),
    ];
  },
  animate(unit, params) {
    const { mesh, materials, id } = unit;
    const { lockout, lower_cutaway = 1 } = params;
    const travel = stroke(params);
    if (lowering.has(id)) mesh.position.y += travel;
    if (id === POSITIVE) {
      mesh.position.y += POSITIVE_TOP;
      mesh.position.z += AIR_Z * S;
      mesh.scale.y = (POSITIVE_H - travel) / POSITIVE_H;
    }
    if (id === NEGATIVE) {
      mesh.position.y += NEGATIVE_BOTTOM;
      mesh.position.z += AIR_Z * S;
      mesh.scale.y = (NEGATIVE_H + travel) / NEGATIVE_H;
    }
    if (id === KNOB) {
      mesh.position.y += KNOB_Y;
      mesh.position.z += KNOB_Z;
      mesh.rotation.y = lockout ? LOCK_ANGLE : 0;
    }
    if (id === DAMPER) {
      // The bound rod already carries its explode offset, so the stroke is added
      // on top of it.
      const rod = unit.subParts?.find((p) => p.id === DAMPER)?.object;
      if (rod) rod.position.y += travel;
    }
    // The highlight hook owns the emissive channel, so a locked damper is shown
    // by brightening its base colour instead.
    if (id === DAMPER || id === KNOB)
      for (const material of materials) material.color.setScalar(lockout ? LOCK_GLOW : 1);
    if (id === LOWERS) for (const material of materials) ghost(material, lower_cutaway);
    if (id === STANCHIONS) {
      mesh.getObjectByName("travel-marker")!.position.y = peak(params);
      const tubes = unit.subParts?.find((p) => p.id === STANCHIONS)?.object;
      if (tubes instanceof T.Mesh) ghost(tubes.material as T.MeshStandardMaterial, lower_cutaway);
    }
  },
};

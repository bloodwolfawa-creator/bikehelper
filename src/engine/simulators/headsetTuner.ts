/**
 * S3-A3 碗组预压与晃/涩 3D 互动调校台。
 *
 * 物理口径（IF-V3-04 B12 预紧力链示意 + Cane Creek 40 系列安装说明）：
 *  - 预压链：顶盖 → 垫圈/把立 → 开口紧迫环 → 上培林 → 头管 → 下培林 → 下档 → 舵管 → 花芯 → 预压螺栓。
 *  - 把立夹紧只提供径向夹紧力，不参与轴向预压；预压必须在把立双钉松开时进行。
 *  - 把立或最上垫圈须高出舵管端面约 3–5 mm（该厂商文中指导值，不是通用标准）。
 *  - 缺垫圈时顶盖顶死舵管端面，预压力传不到培林，继续拧只会把花芯往上拉。
 *
 * 场景比例沿用 V2 碗组工作台：1 场景单位 = 100 mm。
 */
import * as T from "three";
import type { Vec3 } from "../../data/schema";
import { Fabricator, arcRing, palette, partMaterial } from "../geometry";
import { localBox, type Unit } from "../sceneTypes";
import type {
  DetailPart,
  L2Params,
  L2SubsystemDefinition,
  SimulationState,
} from "../subsystems/types";

const { alloy, steel, rubber, graphite } = palette;
const AXIS = new T.Vector3(0, 1, 0);
const UP = new T.Vector3(1, 0, 0);
/** Outline points are [radius, height]; the loop must run counter-clockwise. */
type Outline = [number, number][];

function revolve(f: Fabricator, outline: Outline, color: string, segments = 48) {
  for (let i = 0; i + 1 < outline.length; i++) {
    const [r0, y0] = outline[i],
      [r1, y1] = outline[i + 1];
    if (Math.abs(r0 - r1) + Math.abs(y0 - y1) < 1e-6) continue;
    f.add(
      new T.LatheGeometry(
        [new T.Vector2(r0, y0), new T.Vector2(r1, y1)],
        segments,
      ),
      [0, 0, 0],
      color,
    );
  }
}
const around = (r: number, t: number, y: number): Vec3 => [
  r * Math.cos(t),
  y,
  r * Math.sin(t),
];
/** A sealed cartridge bearing: two races with a recessed rubber seal per face. */
function cartridgeBearing(
  f: Fabricator,
  y0: number,
  y1: number,
  outer: number,
  inner: number,
) {
  const race = 0.012,
    lip = 0.008,
    ro = outer - race,
    ri = inner + race;
  revolve(
    f,
    [
      [outer, y0],
      [outer, y1],
      [ro, y1],
      [ro, y1 - lip],
      [ri, y1 - lip],
      [ri, y1],
      [inner, y1],
      [inner, y0],
      [ri, y0],
      [ri, y0 + lip],
      [ro, y0 + lip],
      [ro, y0],
      [outer, y0],
    ],
    steel,
  );
  revolve(
    f,
    [
      [ro - 0.0005, y0 + lip],
      [ro - 0.0005, y1 - lip],
      [ri + 0.0005, y1 - lip],
      [ri + 0.0005, y0 + lip],
      [ro - 0.0005, y0 + lip],
    ],
    rubber,
  );
}

// --- 几何基准（场景单位，1 单位 = 100 mm） ---------------------------------
const MM = 0.01;
const SPACER_MM = 5;
const SPACER_H = SPACER_MM * MM;
/** 垫圈栈坐面 = 防尘上盖顶面。 */
const STACK_SEAT = 0.6;
/** 把立下方最多垫 2 片，其余垫在把立上方。 */
const BELOW_MAX = 2;
const STEM_H = 0.4;
const STEM_BASE = STACK_SEAT + BELOW_MAX * SPACER_H;
const STEM_TOP = STEM_BASE + STEM_H;
/** 顶盖建模基准：标准 3 片栈（把立下 2 片 + 把立上 1 片）时的坐面。 */
const CAP_SEAT = STEM_TOP + SPACER_H;
/** 舵管端面：标准栈下比最上垫圈低 3 mm。 */
const STEERER_TOP = CAP_SEAT - 0.03;
const NUT_BOTTOM = 0.8;
const NUT_TOP = 1.0;
const RING_CENTRE = 0.505;
/** 把立夹环背面两颗夹紧螺栓的轴线高度。 */
const BOLT_Y = [0.97, 0.83] as const;
const BOLT_X = -0.255;

// --- 物理常量 --------------------------------------------------------------
/** 预压顺滑区下沿：低于此值出现旷量。 */
const SMOOTH_LO = 0.3;
/** 预压顺滑区上沿：高于此值培林被压死。 */
const SMOOTH_HI = 0.7;
/** 两颗夹紧螺栓都到这个进度，把立即视为锁紧。 */
const CLAMP_LOCKED = 0.95;
/** 垫圈栈顶面至少高出舵管端面这么多，预压才传得到培林。 */
const SEAT_MIN_MM = 1;
/** 满旷量时的轴向间隙（示意值）。 */
const PLAY_MAX_MM = 0.6;
/** 违规硬拧时花芯被提起的行程。 */
const SLIP_MM = 12;
/**
 * 旷量在 3D 里按 10 倍放大：0.6 mm 的真实间隙在工位镜头下不足 2 px。
 * 读数始终给真实毫米值，HUD 上标注「示意放大」。
 */
const PLAY_VISUAL_GAIN = 20;

const PRELOAD_INITIAL = 0.15;
const CLAMP_INITIAL = 0.85;
const STACK_INITIAL_MM = 15;

// --- 零件 id（12 个沿用 V2 碗组工作台，5 个为本调校台新增） ------------------
const HEAD_TUBE = "l2.headset.head_tube";
const TOP_CAP = "l2.headset.top_cap";
const PRELOAD_BOLT = "l2.headset.preload_bolt";
const COMPRESSION_RING = "l2.headset.compression_ring";
const FORK = "l2.headset.crown_race_steerer";
const STAR_NUT = "l2.headset.star_nut";
const STEM = "l2.headset.stem_clamp";
const BOLT_UPPER = "l2.headset.stem_bolt_left";
const BOLT_LOWER = "l2.headset.stem_bolt_right";
const SPACER_1 = "l2.headset.spacer";
const SPACER_2 = "l2.headset.spacer_below_2";
const SPACER_3 = "l2.headset.spacer_above";
const SPACER_STACK = "l2.headset.spacer_stack";
/** 警示色只用于违规态，不作为任何零件的本色。 */
const RISK_RED = "#ef4444";

/** 跟着舵管一起转、一起随旷量下沉的零件。 */
const STEERER_SIDE = new Set([
  FORK,
  STAR_NUT,
  SPACER_STACK,
  STEM,
  BOLT_UPPER,
  BOLT_LOWER,
  TOP_CAP,
  PRELOAD_BOLT,
  COMPRESSION_RING,
]);
/** 遮住受力链的壳体，剖视后变成半透明幽灵体。 */
const GHOST_MESHES = new Set([
  HEAD_TUBE,
  "l2.headset.upper_cup",
  "l2.headset.lower_cup",
  "l2.headset.dust_cover",
  "stem_clamp_ring",
  "steerer_tube",
  "spacer",
  "spacer_below_2",
  "spacer_above",
]);
/** 藏在壳体内部或纯示意的网格不投影，Draw Calls 才守得住 45 的预算。 */
const NO_SHADOW_MESHES = new Set([
  ...GHOST_MESHES,
  "star_nut",
  "star_nut_alert",
  "steerer_end",
]);

const parts: DetailPart[] = [];
function detail(
  key: string,
  label: string,
  description: string,
  axis: Vec3,
  build?: NonNullable<DetailPart["build"]>,
) {
  parts.push({
    id: "l2.headset." + key,
    label,
    description,
    axis,
    ...(build ? { build } : { subPartId: key }),
  });
}

detail(
  "preload_bolt",
  "花芯预压螺栓",
  "穿过顶盖旋入花芯。预压 0–30% 旷量晃动 · 30–70% 顺滑无晃 · 70–100% 过紧发涩滞顿。",
  [0, 1.45, 0],
  (f) => {
    f.rod([0, NUT_BOTTOM, 0], [0, CAP_SEAT + 0.04, 0], 0.03, steel);
    f.rod([0, CAP_SEAT + 0.04, 0], [0, CAP_SEAT + 0.095, 0], 0.055, graphite, undefined, 6);
    // A reference stripe keeps the turn legible even on a symmetric hex head.
    f.box([0.023, CAP_SEAT + 0.095, 0], [0.041, 0.003, 0.012], alloy);
  },
);
detail(
  "top_cap",
  "顶盖",
  "压住垫圈与把立，把预压螺栓的拉力转成轴向压紧力；舵管端面必须低于把立或最上垫圈。",
  [0, 1.28, 0],
  (f) =>
    revolve(
      f,
      [
        [0.2095, CAP_SEAT],
        [0.2095, CAP_SEAT + 0.035],
        [0.19, CAP_SEAT + 0.062],
        [0.115, CAP_SEAT + 0.078],
        [0.075, CAP_SEAT + 0.078],
        [0.065, CAP_SEAT + 0.068],
        [0.065, CAP_SEAT + 0.04],
        [0.036, CAP_SEAT + 0.04],
        [0.036, CAP_SEAT],
        [0.2095, CAP_SEAT],
      ],
      graphite,
    ),
);
detail(
  "star_nut",
  "花芯（星形螺母）",
  "金属舵管内的固定螺纹锚点，弹性齿咬合管壁。把立锁紧后硬拧预压螺栓，花芯会被整颗提起来。",
  [0, 1.14, 0],
);
detail(
  "stem_clamp",
  "把立夹环",
  "抱紧舵管，把转向力矩传给把横；背面两颗夹紧螺栓只管径向夹紧，不参与轴向预压。",
  [0, 0.95, 0],
);
detail(
  "stem_bolt_left",
  "把立夹紧螺栓 ①",
  "把立背面上方的一颗。调预压前必须松开，调完后与 ② 交替分次锁紧到厂商扭矩。",
  [-0.55, 0.98, 0],
);
detail(
  "stem_bolt_right",
  "把立夹紧螺栓 ②",
  "把立背面下方的一颗。调预压前必须松开，调完后与 ① 交替分次锁紧到厂商扭矩。",
  [-0.55, 0.82, 0],
);
detail(
  "spacer_above",
  "垫圈（把立上）",
  "把立上方的垫圈位：垫圈栈不够时借一片放在这里，让顶盖不再顶死舵管。",
  [0, 1.06, 0],
);
detail(
  "spacer",
  "垫圈（把立下第 1 片）",
  "调整把立高度，垫在把立与防尘上盖之间，同轴传递预压力。",
  [0, 0.62, 0],
);
detail(
  "spacer_below_2",
  "垫圈（把立下第 2 片）",
  "把立下方第二片垫圈；抽走后把立整体下降 5 mm，舵管端面会顶出把立顶面。",
  [0, 0.74, 0],
);
detail(
  "dust_cover",
  "防尘上盖",
  "罩住紧迫环并贴住上培林端面，挡住泥水与砂粒。",
  [0, 0.45, 0],
  (f) =>
    revolve(
      f,
      [
        [0.2095, 0.47],
        [0.2095, STACK_SEAT],
        [0.146, STACK_SEAT],
        [0.146, 0.585],
        [0.2, 0.585],
        [0.2, 0.47],
        [0.2095, 0.47],
      ],
      alloy,
    ),
);
detail(
  "compression_ring",
  "开口紧迫环",
  "开口环压在上培林内圈上，被顶盖压紧后消除轴向间隙。",
  [0, 0.32, 0],
  (f) =>
    f.prism(
      arcRing(0.185, 0.146, 0.5, Math.PI * 0.75),
      0.07,
      new T.Vector3(0, RING_CENTRE, 0),
      AXIS,
      UP,
      steel,
      0.008,
    ),
);
detail(
  "upper_bearing",
  "上密封培林",
  "IS42 密封培林：外圈坐进上碗座，内圈套在舵管上。",
  [0, 0.22, 0],
  (f) => cartridgeBearing(f, 0.4, 0.47, 0.19, 0.15),
);
detail(
  "upper_cup",
  "上碗座",
  "头管上端的集成座圈，为上培林提供定位台阶。",
  [0, 0.1, 0],
  (f) =>
    revolve(
      f,
      [
        [0.2095, 0.38],
        [0.2095, 0.47],
        [0.1905, 0.47],
        [0.1905, 0.4],
        [0.165, 0.4],
        [0.165, 0.38],
        [0.2095, 0.38],
      ],
      alloy,
    ),
);
detail(
  "head_tube",
  "头管主体",
  "车架头管，上小下大；剖视后可见上下碗座与培林的同轴关系。",
  [0, 0, 0],
  (f) =>
    revolve(
      f,
      [
        [0.285, -0.55],
        [0.29, -0.545],
        [0.245, 0.535],
        [0.235, 0.55],
        [0.215, 0.55],
        [0.21, 0.54],
        [0.21, 0.15],
        [0.26, -0.15],
        [0.26, -0.54],
        [0.265, -0.55],
        [0.285, -0.55],
      ],
      alloy,
    ),
);
detail(
  "lower_cup",
  "下碗座",
  "头管下端的集成座圈，锥形舵管对应的下培林外径更大。",
  [0, -0.1, 0],
  (f) =>
    revolve(
      f,
      [
        [0.2595, -0.55],
        [0.2595, -0.38],
        [0.2, -0.38],
        [0.2, -0.4],
        [0.2405, -0.4],
        [0.2405, -0.55],
        [0.2595, -0.55],
      ],
      alloy,
    ),
);
detail(
  "lower_bearing",
  "下密封培林",
  "IS52 密封培林，承受前叉传来的轴向载荷。",
  [0, -0.22, 0],
  (f) => cartridgeBearing(f, -0.48, -0.4, 0.24, 0.2),
);
detail(
  "crown_race_steerer",
  "前叉下档与舵管",
  "下档压在叉肩台阶上并顶住下培林；舵管内的花芯为预压螺栓提供螺纹锚点。",
  [0, -0.4, 0],
);

function starNut(f: Fabricator, color: string, grow: number) {
  revolve(
    f,
    [
      [0.1145 + grow, NUT_BOTTOM - grow],
      [0.1145 + grow, NUT_TOP + grow],
      [0.034, NUT_TOP + grow],
      [0.034, NUT_BOTTOM - grow],
      [0.1145 + grow, NUT_BOTTOM - grow],
    ],
    color,
  );
  const mid = (NUT_BOTTOM + NUT_TOP) / 2;
  for (let i = 0; i < 8; i++) {
    const t = (i * Math.PI) / 4;
    f.rod(around(0.1, t, mid), around(0.142 + grow, t, mid), 0.02, color, undefined, 6);
  }
}

/** 舵管、下档与叉肩；舵管端面单独成网格，缺垫圈顶死时染红。 */
function forkGroup(): Unit {
  const tube = new Fabricator();
  revolve(
    tube,
    [
      [0.19, -0.66],
      [0.19, -0.56],
      [0.143, -0.2],
      [0.143, NUT_TOP + 0.02],
      [0.115, NUT_TOP + 0.02],
      [0.115, -0.2],
      [0.162, -0.56],
      [0.162, -0.66],
      [0.19, -0.66],
    ],
    alloy,
  );
  revolve(
    tube,
    [
      [0, -0.78],
      [0.27, -0.78],
      [0.29, -0.76],
      [0.29, -0.64],
      [0.27, -0.62],
      [0, -0.62],
    ],
    alloy,
  );
  const band = new Fabricator();
  revolve(
    band,
    [
      [0.143, NUT_TOP + 0.02],
      [0.143, STEERER_TOP],
      [0.115, STEERER_TOP],
      [0.115, NUT_TOP + 0.02],
      [0.143, NUT_TOP + 0.02],
    ],
    alloy,
  );
  const race = new Fabricator();
  // The race reaches up into the lower cup bore so its chamfer bears on the
  // inner race of the lower bearing; anything shorter leaves a gap in the
  // preload force chain.
  revolve(
    race,
    [
      [0.1905, -0.62],
      [0.225, -0.62],
      [0.225, -0.495],
      [0.21, -0.48],
      [0.1905, -0.48],
      [0.1905, -0.62],
    ],
    steel,
  );
  const meshes = [
    { mesh: tube.finish(FORK, partMaterial("anodizedAluminumRaw")), name: "steerer_tube" },
    { mesh: band.finish(FORK, partMaterial("anodizedAluminumSatin")), name: "steerer_end" },
    { mesh: race.finish(FORK, partMaterial("chromeStanchion")), name: "crown_race" },
  ];
  const group = new T.Group();
  group.userData.subPartId = "crown_race_steerer";
  for (const { mesh, name } of meshes) {
    mesh.name = name;
    group.add(mesh);
  }
  return {
    mesh: group,
    materials: meshes.map((m) => m.mesh.material as T.MeshStandardMaterial),
    box: localBox(group),
    id: FORK,
    major: [0, -0.4, 0],
    minor: [0, 0, 0],
    origin: [0, 0, 0],
  };
}

/** 花芯本体 + 违规态的红色滑脱警示体（同一网格，警示时二选一显示）。 */
function nutGroup(): Unit {
  const nut = new Fabricator();
  starNut(nut, steel, 0);
  const alert = new Fabricator();
  starNut(alert, RISK_RED, 0.003);
  alert.ring([0, (NUT_BOTTOM + NUT_TOP) / 2, 0], 0.168, 0.012, RISK_RED, 48);
  // 箭头偏轴摆放，避开穿过花芯中心孔的预压螺栓。
  alert.rod([0.075, NUT_TOP + 0.01, 0], [0.075, NUT_TOP + 0.06, 0], 0.014, RISK_RED);
  alert.add(new T.ConeGeometry(0.04, 0.08, 18), [0.075, NUT_TOP + 0.1, 0], RISK_RED);

  const nutMesh = nut.finish(STAR_NUT, partMaterial("blackOxideSteel"));
  nutMesh.name = "star_nut";
  nutMesh.userData.subPartId = "star_nut";
  const alertMesh = alert.finish(STAR_NUT, partMaterial("engineeringPolymer"));
  alertMesh.name = "star_nut_alert";
  alertMesh.visible = false;
  const group = new T.Group();
  group.userData.detailId = STAR_NUT;
  group.add(nutMesh, alertMesh);
  return {
    mesh: group,
    materials: [
      nutMesh.material as T.MeshStandardMaterial,
      alertMesh.material as T.MeshStandardMaterial,
    ],
    box: localBox(group),
    id: STAR_NUT,
    major: [0, 1.14, 0],
    minor: [0, 0, 0],
    origin: [0, 0, 0],
  };
}

function spacerGroup(): Unit {
  const group = new T.Group();
  const meshes: T.Mesh[] = [];
  for (const [key, y] of [
    ["spacer", STACK_SEAT],
    ["spacer_below_2", STACK_SEAT + SPACER_H],
    ["spacer_above", STEM_TOP],
  ] as const) {
    const f = new Fabricator();
    revolve(
      f,
      [
        [0.2, y],
        [0.2095, y + 0.008],
        [0.2095, y + SPACER_H - 0.008],
        [0.2, y + SPACER_H],
        [0.152, y + SPACER_H],
        [0.146, y + SPACER_H - 0.006],
        [0.146, y + 0.006],
        [0.152, y],
        [0.2, y],
      ],
      alloy,
    );
    const mesh = f.finish("l2.headset." + key, partMaterial("anodizedAluminumRaw"));
    mesh.name = key;
    mesh.userData.subPartId = key;
    group.add(mesh);
    meshes.push(mesh);
  }
  return {
    mesh: group,
    materials: meshes.map((m) => m.material as T.MeshStandardMaterial),
    box: localBox(group),
    id: SPACER_STACK,
    major: [0, 0, 0],
    minor: [0, 0, 0],
    origin: [0, 0, 0],
  };
}

/** 把立夹环（幽灵体）与把横（实体）分成两个网格，夹环后面的花芯才看得见。 */
function stemGroup(): Unit {
  const ring = new Fabricator();
  revolve(
    ring,
    [
      [0.2, STEM_BASE],
      [0.2095, STEM_BASE + 0.01],
      [0.2095, STEM_TOP - 0.01],
      [0.2, STEM_TOP],
      [0.152, STEM_TOP],
      [0.146, STEM_TOP - 0.006],
      [0.146, STEM_BASE + 0.006],
      [0.152, STEM_BASE],
      [0.2, STEM_BASE],
    ],
    graphite,
  );
  // Split clamp ears on the rear side; the pinch bolts run across them.
  for (const z of [-0.04, 0.04])
    ring.box([BOLT_X + 0.01, (STEM_BASE + STEM_TOP) / 2, z], [0.085, 0.2, 0.03], graphite);
  const bar = new Fabricator();
  const mid = (STEM_BASE + STEM_TOP) / 2;
  bar.beam([0.18, mid, 0], [0.6, mid, 0], 0.2, 0.16, graphite, 0.012);
  const alongZ = new T.Quaternion().setFromAxisAngle(
    new T.Vector3(1, 0, 0),
    Math.PI / 2,
  );
  bar.add(new T.CylinderGeometry(0.19, 0.19, 0.2, 32), [0.62, mid, 0], graphite, alongZ);
  bar.add(new T.CylinderGeometry(0.14, 0.14, 0.44, 28), [0.62, mid, 0], alloy, alongZ);

  const ringMesh = ring.finish(STEM, partMaterial("anodizedAluminumGraphite"));
  ringMesh.name = "stem_clamp_ring";
  const barMesh = bar.finish(STEM, partMaterial("anodizedAluminumGraphite"));
  barMesh.name = "stem_bar";
  const group = new T.Group();
  group.userData.subPartId = "stem_clamp";
  group.add(ringMesh, barMesh);
  return {
    mesh: group,
    materials: [
      ringMesh.material as T.MeshStandardMaterial,
      barMesh.material as T.MeshStandardMaterial,
    ],
    box: localBox(group),
    id: STEM,
    major: [0, 0.95, 0],
    minor: [0, 0, 0],
    origin: [0, 0, 0],
  };
}

/** 夹紧螺栓建成独立网格并放在自己的轴线上，才谈得上绕自身轴转动。 */
function boltGroup(id: string, key: string, y: number): Unit {
  const f = new Fabricator();
  f.rod([0, 0, -0.075], [0, 0, 0.075], 0.017, steel, undefined, 6);
  f.rod([0, 0, 0.075], [0, 0, 0.1], 0.027, steel, undefined, 6);
  f.box([0.011, 0, 0.1], [0.02, 0.008, 0.002], graphite);
  const mesh = f.finish(id, partMaterial("blackOxideSteel"));
  mesh.name = "pinch_bolt";
  mesh.userData.subPartId = key;
  mesh.position.set(BOLT_X, y, 0);
  const group = new T.Group();
  group.add(mesh);
  return {
    mesh: group,
    materials: [mesh.material as T.MeshStandardMaterial],
    box: localBox(group),
    id,
    major: [0, 0, 0],
    minor: [0, 0, 0],
    origin: [0, 0, 0],
  };
}

// --- 状态机与物理 ----------------------------------------------------------
const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
const stackCount = (mm: number) =>
  Math.min(3, Math.max(0, Math.round(mm / SPACER_MM)));

interface Derived {
  p: number;
  left: number;
  right: number;
  count: number;
  below: number;
  above: number;
  rock: boolean;
  steerOn: boolean;
  /** 垫圈栈顶面相对舵管端面的余量（mm），负数表示舵管高于把立。 */
  gapMm: number;
  seated: boolean;
  clamped: boolean;
  /** 顶盖此刻真正压到培林上的预压量。 */
  applied: number;
  force: number;
  play01: number;
  binding: number;
  hardTighten: boolean;
  bottomed: boolean;
  violation: boolean;
  /** 把立与两颗夹紧螺栓相对标准 3 片栈的整体位移。 */
  stackShift: number;
  /** 顶盖相对建模基准的位移；垫圈栈不够时停在舵管端面上。 */
  capLift: number;
}

function derive(params: L2Params): Derived {
  const p = clamp01(params.topCapPreload ?? PRELOAD_INITIAL);
  const left = clamp01(params.stemClampLeft ?? CLAMP_INITIAL);
  const right = clamp01(params.stemClampRight ?? CLAMP_INITIAL);
  const count = stackCount(params.spacerHeightMm ?? STACK_INITIAL_MM);
  const below = Math.min(BELOW_MAX, count),
    above = count - below;
  const stackTop = STACK_SEAT + (below + above) * SPACER_H + STEM_H;
  const gapMm = (stackTop - STEERER_TOP) * 100;
  const seated = gapMm >= SEAT_MIN_MM;
  const clamped = left >= CLAMP_LOCKED && right >= CLAMP_LOCKED;
  const applied = seated ? p : 0;
  return {
    p,
    left,
    right,
    count,
    below,
    above,
    rock: params.rockTest > 0.5,
    steerOn: params.steerTest > 0.5,
    gapMm,
    seated,
    clamped,
    applied,
    force: applied,
    play01: 0,
    binding: 0,
    hardTighten: false,
    bottomed: false,
    violation: false,
    stackShift: (below - BELOW_MAX) * SPACER_H,
    capLift: Math.max(stackTop, STEERER_TOP) - CAP_SEAT,
  };
}

interface Rig {
  reset: number;
  clock: number;
  steer: number;
  /** 花芯被提起的行程（mm）。 */
  slip: number;
  /** 预压螺栓累计转角。 */
  spin: number;
  tiltZ: number;
  tiltX: number;
  drop: number;
  clamped: boolean;
  /** 把立锁紧瞬间的预压值；未锁紧为 -1。 */
  pLocked: number;
  /** 把立夹紧力替培林保持住的载荷。 */
  retained: number;
  d: Derived;
}
const freshRig = (): Rig => ({
  reset: 0,
  clock: 0,
  steer: 0,
  slip: 0,
  spin: 0,
  tiltZ: 0,
  tiltX: 0,
  drop: 0,
  clamped: false,
  pLocked: -1,
  retained: 0,
  d: derive({}),
});
let rig = freshRig();

/**
 * 推进一次状态。dt = 0 时只结算离散状态（预压锁定、载荷保持），不推进动画，
 * 因此 HUD 的 evaluateState 与 3D 的 animate 可以共用同一份逻辑且幂等。
 */
function stepRig(params: L2Params, dt: number) {
  const reloaded = rig.reset !== (params._reset ?? 0);
  if (reloaded) {
    rig = freshRig();
    rig.reset = params._reset ?? 0;
  }
  const d = derive(params);
  if (d.clamped && !rig.clamped) {
    rig.pLocked = reloaded ? params.lockedPreload ?? d.p : d.p;
    rig.retained = reloaded ? params.effectivePreload ?? d.applied : d.applied;
  }
  if (!d.clamped) {
    rig.pLocked = -1;
    rig.retained = 0;
  }
  rig.clamped = d.clamped;

  const force = d.clamped ? rig.retained : d.applied;
  const play01 = clamp01((SMOOTH_LO - force) / SMOOTH_LO);
  const binding = clamp01((force - SMOOTH_HI) / (1 - SMOOTH_HI));
  const hardTighten = d.clamped && d.p > rig.pLocked + 0.01;
  const bottomed = !d.seated && d.p > 0.05;
  const violation = hardTighten || bottomed;

  const ease = (rate: number) => 1 - Math.exp(-dt * rate);
  rig.slip += ((violation ? SLIP_MM : 0) - rig.slip) * ease(6);
  rig.spin = violation ? rig.spin + dt * 5.5 : 0;
  rig.clock += dt;
  // 前叉左右摆动；预压过紧时转向被"卡"成一格一格跳。
  const sweep = d.steerOn ? 0.42 * Math.sin(rig.clock * 1.25) : 0;
  const stuck = Math.round(sweep / 0.06) * 0.06;
  rig.steer += (sweep + (stuck - sweep) * binding - rig.steer) * ease(10);
  rig.drop =
    play01 *
    PLAY_MAX_MM *
    MM *
    PLAY_VISUAL_GAIN *
    (d.rock ? 0.5 + 0.5 * Math.sin(rig.clock * 7.5) : 0.5);
  rig.tiltZ = d.rock ? play01 * Math.sin(rig.clock * 5.3) : 0;
  rig.tiltX = d.rock ? play01 * Math.cos(rig.clock * 4.1) : 0;

  rig.d = { ...d, force, play01, binding, hardTighten, bottomed, violation };
}

function readings(): Record<string, number> {
  const d = rig.d;
  return {
    preloadPct: d.p * 100,
    clampLeftPct: d.left * 100,
    clampRightPct: d.right * 100,
    clampPct: ((d.left + d.right) / 2) * 100,
    forcePct: d.force * 100,
    lockedPreload: rig.pLocked,
    playMm: PLAY_MAX_MM * d.play01,
    bindingPct: d.binding * 100,
    gapMm: d.gapMm,
    stackMm: d.count * SPACER_MM,
    seated: d.seated ? 1 : 0,
    clamped: d.clamped ? 1 : 0,
    violation: d.violation ? 1 : 0,
    rockTest: d.rock ? 1 : 0,
    steerTest: d.steerOn ? 1 : 0,
    // HUD 快照走 dt = 0，缓动值还停在 0；违规态直接报出滑脱行程，3D 再把它演出来。
    slipMm: d.violation ? SLIP_MM : rig.slip,
    steerDeg: (rig.steer * 180) / Math.PI,
  };
}

function warnings(): SimulationState["warnings"] {
  const d = rig.d;
  const list: SimulationState["warnings"][number][] = [];
  if (d.hardTighten)
    list.push({
      code: "headset.stem_clamped_preload",
      stop: true,
      messageZh:
        "把立已锁紧，此时拧花芯预压螺栓只会把花芯从舵管里硬拉出来（滑脱）。先松开把立双钉再调预压，严禁硬拧。",
    });
  if (d.bottomed)
    list.push({
      code: "headset.cap_bottomed",
      stop: true,
      messageZh:
        "顶盖已顶死舵管端面，预压力传不到培林；继续拧只会把花芯往上拉。先补垫圈，让把立或最上垫圈高出舵管端面约 3–5 mm。",
    });
  if (d.violation)
    list.push({
      code: "headset.carbon_plug",
      stop: false,
      messageZh:
        "碳纤维舵管必须使用厂商指定的膨胀/压缩吊芯，严禁打入钢制太阳花芯；螺纹与涂脂要求以厂商说明为准。",
    });
  if (!d.seated && d.clamped && rig.retained > SMOOTH_LO)
    list.push({
      code: "headset.borrow_emergency",
      stop: false,
      messageZh:
        "借垫圈应急：预压载荷此刻由把立夹紧力维持，仅为应急状态；回驻地后必须补齐垫圈并重新预压。",
    });
  if (d.play01 > 0.05)
    list.push({
      code: "headset.play",
      stop: false,
      messageZh:
        "仍有旷量：捏紧前刹前后推拉车把，头管内会有松动。顺时针拧预压螺栓，直到旷量消失且转向仍然顺滑。",
    });
  if (d.binding > 0.05)
    list.push({
      code: "headset.binding",
      stop: false,
      messageZh:
        "预压过紧：培林被压死，转向发涩滞顿，长期会压伤轴承滚道。逆时针退一点预压。",
    });
  if (Math.abs(d.left - d.right) > 0.3 && Math.max(d.left, d.right) > 0.4)
    list.push({
      code: "headset.uneven_clamp",
      stop: false,
      messageZh:
        "两颗夹紧螺栓进度差太多：应交替分次锁紧，避免把立夹环单边受力偏斜。",
    });
  if ((d.left > 0.2 || d.right > 0.2) && !d.clamped && Math.abs(rig.steer) > 0.08)
    list.push({
      code: "headset.misaligned",
      stop: false,
      messageZh:
        "把立夹环已受力但车把没对正：先回正车把，让车把与前轮平行，再交替锁紧。",
    });
  return list;
}

// --- 三步规范锁紧状态机（供 HUD 渲染） --------------------------------------
export interface HeadsetStep {
  key: string;
  titleZh: string;
  hintZh: string;
  state: "todo" | "current" | "done";
}
function markSteps(
  specs: { key: string; titleZh: string; hintZh: string; done: boolean }[],
): HeadsetStep[] {
  let current = true;
  return specs.map((s) => {
    const state = s.done ? "done" : current ? "current" : "todo";
    if (!s.done) current = false;
    return { key: s.key, titleZh: s.titleZh, hintZh: s.hintZh, state };
  });
}

/** 规范安装顺序：松把立 → 调预压 → 对正并交替锁紧把立。 */
export function headsetSteps(r: Record<string, number>): HeadsetStep[] {
  const inBand = r.forcePct >= SMOOTH_LO * 100 && r.forcePct <= SMOOTH_HI * 100;
  // 三步全部到位后，① 不能因为螺栓又锁回去而退回"当前"——它已经做完了。
  const complete = r.clamped === 1 && inBand && r.violation === 0;
  return markSteps([
    {
      key: "loosen",
      titleZh: "① 松开把立双夹紧螺栓",
      hintZh: "预压必须在把立完全松开时进行",
      done: complete || (r.clampLeftPct < 5 && r.clampRightPct < 5),
    },
    {
      key: "preload",
      titleZh: "② 调花芯预压螺栓到顺滑区",
      hintZh: "30–70%：无旷量且转向顺滑",
      done: inBand && r.violation === 0,
    },
    {
      key: "clamp",
      titleZh: "③ 对正车把并交替锁紧把立双钉",
      hintZh: "两颗分次交替锁到厂商扭矩",
      done: r.clamped === 1 && Math.abs(r.steerDeg) < 3,
    },
  ]);
}

/** 借垫圈急救四步：放借来的垫圈 → 预压并锁把立 → 退螺栓 → 撤垫圈。 */
export function borrowSteps(r: Record<string, number>): HeadsetStep[] {
  const inBand = r.forcePct >= SMOOTH_LO * 100 && r.forcePct <= SMOOTH_HI * 100;
  // 撤走借来的垫圈后，栈高又回到 10 mm；整条流程走完时前两步不能退回"当前"。
  const complete =
    r.seated === 0 && r.clamped === 1 && r.preloadPct <= 5 && inBand;
  return markSteps([
    {
      key: "borrow_in",
      titleZh: "借一片垫圈放在把立上方（垫圈栈切到 15 mm）",
      hintZh: "让顶盖不再顶死舵管端面",
      done: complete || r.stackMm >= 15,
    },
    {
      key: "borrow_preload",
      titleZh: "松开双钉 → 预压到 30–70% → 交替锁紧把立",
      hintZh: "载荷先由顶盖压进培林",
      done: complete || (r.clamped === 1 && inBand && r.violation === 0),
    },
    {
      key: "borrow_out",
      titleZh: "退出预压螺栓（预压归零）→ 垫圈栈切回 10 mm 撤走借来的垫圈",
      hintZh: "载荷改由把立夹紧力维持",
      done: complete,
    },
  ]);
}

/** 垫圈栈档位：15 mm 标准 · 10 mm 缺 1 片 · 5 mm 缺 2 片。 */
export const HEADSET_STACK_OPTIONS = [
  { value: 15, label: "15 mm · 标准 3 片" },
  { value: 10, label: "10 mm · 缺 1 片" },
  { value: 5, label: "5 mm · 缺 2 片" },
] as const;

/** 六个冻结参数键的初值，HUD 用它兜底 params 缺项。 */
export const HEADSET_PARAM_INITIALS = {
  stemClampLeft: CLAMP_INITIAL,
  stemClampRight: CLAMP_INITIAL,
  topCapPreload: PRELOAD_INITIAL,
  spacerHeightMm: STACK_INITIAL_MM,
  rockTest: 0,
  steerTest: 0,
} as const;

export const headsetTunerBench: L2SubsystemDefinition & {
  id: "headset_threadless";
} = {
  id: "headset_threadless",
  title: "碗组预压与晃/涩调校台",
  subtitle: "IS 集成座圈 · 预压与把立载荷分离",
  availableWhen: () => true,
  parents: ["headset_assembly", "stem"],
  resolveParent(id, parts) {
    if (!this.parts.some((p) => p.id === id)) return;
    const base = id.includes("stem") ? "stem" : "headset_assembly";
    return parts.find((p) => p.baseId === base)?.partId;
  },
  defaultCamera: {
    target: [0.3, 0.2, 0],
    // 从把立背面右上方看：夹紧螺栓、顶盖与花芯都在这一侧。
    direction: [-0.45, 0.62, 0.72],
    width: 2.2,
    height: 2.4,
  },
  parts,
  controls: [
    { key: "stemClampLeft", kind: "slider", label: "把立夹紧螺栓 ①", initial: CLAMP_INITIAL },
    { key: "stemClampRight", kind: "slider", label: "把立夹紧螺栓 ②", initial: CLAMP_INITIAL },
    { key: "topCapPreload", kind: "slider", label: "花芯预压螺栓", initial: PRELOAD_INITIAL },
    {
      key: "spacerHeightMm",
      kind: "segmented",
      label: "垫圈栈高度",
      initial: STACK_INITIAL_MM,
      options: HEADSET_STACK_OPTIONS,
    },
    { key: "rockTest", kind: "toggle", label: "晃动测试", initial: 0 },
    { key: "steerTest", kind: "toggle", label: "转向测试", initial: 0 },
  ],
  evaluateState(params) {
    stepRig(params, 0);
    return { readings: readings(), warnings: warnings() };
  },
  buildGroups() {
    rig = freshRig();
    return [
      forkGroup(),
      nutGroup(),
      spacerGroup(),
      stemGroup(),
      boltGroup(BOLT_UPPER, "stem_bolt_left", BOLT_Y[0]),
      boltGroup(BOLT_LOWER, "stem_bolt_right", BOLT_Y[1]),
    ];
  },
  animate(unit, params, dt) {
    // buildGroups places the fork first. Steerer, bolts and cups must all
    // reflect this frame's input, including on a single paused redraw.
    if (unit.id === FORK) stepRig(params, dt);
    const d = rig.d,
      id = unit.id;

    if (STEERER_SIDE.has(id)) {
      unit.mesh.rotation.y = rig.steer + (id === PRELOAD_BOLT ? d.p * 5.2 + rig.spin : 0);
      unit.mesh.rotation.z = rig.tiltZ * 0.04;
      unit.mesh.rotation.x = rig.tiltX * 0.03;
      unit.mesh.position.y -= rig.drop;
    }
    if (id === STEM || id === BOLT_UPPER || id === BOLT_LOWER)
      unit.mesh.position.y += d.stackShift;
    if (id === TOP_CAP || id === PRELOAD_BOLT) unit.mesh.position.y += d.capLift;
    if (id === COMPRESSION_RING) {
      const squeeze = 0.3 * d.binding;
      unit.mesh.scale.y = 1 - squeeze;
      unit.mesh.position.y += RING_CENTRE * squeeze;
    }

    if (id === STAR_NUT) {
      const nut = unit.mesh.getObjectByName("star_nut"),
        alert = unit.mesh.getObjectByName("star_nut_alert");
      const slip = rig.slip * MM;
      if (nut) {
        nut.visible = !d.violation;
        nut.position.y += slip;
      }
      if (alert) {
        alert.visible = d.violation;
        // 警示体没有 subPartId，视口不会每帧复位它的位置，所以必须绝对赋值。
        alert.position.y = nut?.position.y ?? slip;
      }
    }
    if (id === SPACER_STACK) {
      const show = [d.below >= 1, d.below >= 2, d.above >= 1];
      ["spacer", "spacer_below_2", "spacer_above"].forEach((name, i) => {
        const mesh = unit.mesh.getObjectByName(name);
        if (mesh) mesh.visible = show[i];
      });
    }
    if (id === BOLT_UPPER || id === BOLT_LOWER) {
      const bolt = unit.mesh.getObjectByName("pinch_bolt"),
        value = id === BOLT_UPPER ? d.left : d.right;
      if (bolt) {
        bolt.rotation.z = value * 5.2;
        // 夹紧进度越低，螺栓头越露在耳座外面。
        bolt.position.z += 0.018 * (1 - value);
      }
    }
    if (id === FORK) {
      const band = unit.mesh.getObjectByName("steerer_end") as T.Mesh | undefined;
      if (band) {
        const material = band.material as T.MeshStandardMaterial;
        // 顶盖顶死舵管端面时，舵管端面这一圈染成警示红。
        if (d.seated) material.color.setRGB(1, 1, 1);
        else material.color.setRGB(1, 0.16, 0.16);
      }
    }

    unit.mesh.traverse((object) => {
      if (!(object instanceof T.Mesh)) return;
      if (GHOST_MESHES.has(object.name)) {
        const material = object.material as T.MeshStandardMaterial;
        material.transparent = true;
        material.opacity = 0.19;
        material.depthWrite = false;
      }
      if (NO_SHADOW_MESHES.has(object.name)) object.castShadow = false;
    });
  },
};

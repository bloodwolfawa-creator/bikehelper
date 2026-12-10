import * as T from "three";
import type { Vec3 } from "../../data/schema";
import { slotVariantIds } from "../../data/v2-ids";
import { Fabricator, palette, partMaterial } from "../geometry";
import { localBox, type Unit } from "../sceneTypes";
import type { DetailPart, L2SubsystemDefinition } from "./types";

const { alloy, steel, rubber, graphite } = palette;
/** The bench lays the hub on its side, drive side away from the camera. */
const LAY_SIDE = new T.Quaternion().setFromAxisAngle(
  new T.Vector3(1, 0, 0),
  -Math.PI / 2,
);
type Outline = [number, number][];

/**
 * Revolve a closed outline about the hub axis. Every edge becomes its own
 * lathe so corners stay crisp instead of being smoothed across the profile.
 */
function revolve(
  f: Fabricator,
  outline: Outline,
  color: string,
  segments = 48,
) {
  for (let i = 0; i + 1 < outline.length; i++) {
    const [r0, z0] = outline[i],
      [r1, z1] = outline[i + 1];
    if (Math.abs(r0 - r1) + Math.abs(z0 - z1) < 1e-6) continue;
    f.add(
      new T.LatheGeometry(
        [new T.Vector2(r0, z0), new T.Vector2(r1, z1)],
        segments,
      ),
      [0, 0, 0],
      color,
      LAY_SIDE,
    );
  }
}
/** Extrude an XY outline into a disc standing across the hub axis at `z`. */
function disc(
  f: Fabricator,
  shape: T.Shape,
  depth: number,
  z: number,
  color: string,
) {
  const geo = new T.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: false,
    curveSegments: 24,
  });
  geo.translate(0, 0, -depth / 2);
  f.add(geo, [0, 0, -z], color);
}
const around = (r: number, t: number, z: number): Vec3 => [
  r * Math.cos(t),
  r * Math.sin(t),
  z,
];
/** A sealed cartridge bearing: two races with a recessed rubber seal per face. */
function cartridgeBearing(
  f: Fabricator,
  z0: number,
  z1: number,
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
      [outer, z0],
      [outer, z1],
      [ro, z1],
      [ro, z1 - lip],
      [ri, z1 - lip],
      [ri, z1],
      [inner, z1],
      [inner, z0],
      [ri, z0],
      [ri, z0 + lip],
      [ro, z0 + lip],
      [ro, z0],
      [outer, z0],
    ],
    steel,
  );
  revolve(
    f,
    [
      [ro - 0.0005, z0 + lip],
      [ro - 0.0005, z1 - lip],
      [ri + 0.0005, z1 - lip],
      [ri + 0.0005, z0 + lip],
      [ro - 0.0005, z0 + lip],
    ],
    rubber,
  );
}

// Ratchet geometry: 24 internal teeth, 4 pawls, exaggerated tooth depth so the
// engagement is legible at bench scale.
const TAU = Math.PI * 2;
const TEETH = 24,
  PITCH = TAU / TEETH,
  RING_OUTER = 0.2,
  R_MAX = 0.178,
  R_MIN = 0.158,
  PAWL_PIVOT = 0.125,
  PAWL_LENGTH = 0.09,
  PAWL_Z = 0.21;
const ALPHA_MIN = Math.acos(
  (R_MAX ** 2 - PAWL_PIVOT ** 2 - PAWL_LENGTH ** 2) /
    (2 * PAWL_PIVOT * PAWL_LENGTH),
);
const ALPHA_MAX = Math.acos(
  (R_MIN ** 2 - PAWL_PIVOT ** 2 - PAWL_LENGTH ** 2) /
    (2 * PAWL_PIVOT * PAWL_LENGTH),
);
/** Internal radius of the ratchet ring at a given angle: tooth, ramp, gap. */
function ringRadius(angle: number) {
  const u = (((angle / PITCH) % 1) + 1) % 1;
  if (u < 0.1) return R_MIN;
  if (u > 0.9) return R_MAX;
  return R_MIN + (R_MAX - R_MIN) * ((u - 0.1) / 0.8);
}
/**
 * Swivel of a spring-loaded pawl: it opens outward until its tip meets the
 * ring, so the smallest angle whose tip still clears the profile wins.
 */
function pawlSwivel(pivotAngle: number) {
  for (let a = ALPHA_MIN; a <= ALPHA_MAX; a += 0.002) {
    const tip = Math.sqrt(
      PAWL_PIVOT ** 2 +
        PAWL_LENGTH ** 2 +
        2 * PAWL_PIVOT * PAWL_LENGTH * Math.cos(a),
    );
    if (tip <= ringRadius(pivotAngle + a)) return a;
  }
  return ALPHA_MAX;
}
/** Pawl pivots sit six pitches apart, tips bearing on the steep faces. */
const PAWL_ANGLES = [0, 1, 2, 3].map(
  (i) => (i * 6 + 0.95) * PITCH - ALPHA_MIN,
);

const PAWLS = "l2.hub.pawls";
const SPRINGS = "l2.hub.pawl_spring";
const AXLE = "l2.hub.axle";
const SHELL = "l2.hub.hub_shell";
const RING = "l2.hub.ratchet_ring";
const FREEHUB = "l2.hub.freehub_body";
const CASSETTE = "l2.hub.cassette_stack";
const LOCKRING = "l2.hub.lockring";
const BEARINGS = "l2.hub.cartridge_bearings";
/** Shells that hide the ratchet; the cutaway turns them into ghosts. */
const SHELLS = new Set([SHELL, FREEHUB, CASSETTE]);

const parts: DetailPart[] = [];
function detail(
  key: string,
  label: string,
  description: string,
  axis: Vec3,
  build?: NonNullable<DetailPart["build"]>,
) {
  parts.push({
    id: "l2.hub." + key,
    label,
    description,
    axis,
    ...(build ? { build } : { subPartId: key }),
  });
}

detail(
  "axle",
  "桶轴",
  "贯穿壳体与塔基的固定轴；各培林内圈直接套在它上面。",
  [0, 0, 0],
  (f) => f.rod([0, 0, 0.74], [0, 0, -0.82], 0.06, steel),
);
detail(
  "end_caps",
  "端盖",
  "两端端盖把轴向位置定死在车架勾爪上；驱动端端盖沿轴单独装配。",
  [0, 0, 0],
  (f) => {
    revolve(
      f,
      [
        [0.06, -0.74],
        [0.13, -0.74],
        [0.13, -0.7],
        [0.1, -0.68],
        [0.1, -0.62],
        [0.06, -0.62],
        [0.06, -0.74],
      ],
      alloy,
    );
    revolve(
      f,
      [
        [0.06, 0.7],
        [0.1, 0.7],
        [0.1, 0.76],
        [0.13, 0.78],
        [0.13, 0.82],
        [0.06, 0.82],
        [0.06, 0.7],
      ],
      alloy,
    );
  },
);
detail(
  "cartridge_bearings",
  "密封培林",
  "壳体两颗、塔基两颗；塔基两颗之间夹着保持隔套，端面都带密封圈。",
  [0, 0, 0],
  (f) => {
    cartridgeBearing(f, -0.55, -0.47, 0.14, 0.06);
    cartridgeBearing(f, 0.05, 0.13, 0.14, 0.06);
    cartridgeBearing(f, 0.3, 0.38, 0.1, 0.06);
    cartridgeBearing(f, 0.56, 0.64, 0.1, 0.06);
    revolve(
      f,
      [
        [0.075, 0.38],
        [0.075, 0.56],
        [0.06, 0.56],
        [0.06, 0.38],
        [0.075, 0.38],
      ],
      alloy,
    );
  },
);
detail(
  "hub_shell",
  "花鼓壳体",
  "壳体两端是辐条法兰，驱动端内孔压入棘轮齿环。",
  [0, 0, 1.05],
  (f) =>
    revolve(
      f,
      [
        [0.2, -0.6],
        [0.2, -0.47],
        [0.27, -0.47],
        [0.27, -0.43],
        [0.2, -0.43],
        [0.2, 0.03],
        [0.27, 0.03],
        [0.27, 0.07],
        [0.2, 0.07],
        [0.2, 0.12],
        [0.225, 0.14],
        [0.225, 0.26],
        [0.205, 0.26],
        [0.205, 0.14],
        [0.145, 0.14],
        [0.145, -0.6],
        [0.2, -0.6],
      ],
      graphite,
    ),
);
detail(
  "ratchet_ring",
  "棘轮齿环",
  "内齿环压在壳体驱动端。每个齿有陡面与斜面：陡面锁止传力，斜面把棘爪压下。",
  [0, 0, 0.5],
  (f) => {
    const shape = new T.Shape();
    shape.absarc(0, 0, RING_OUTER, 0, TAU, false);
    const hole = new T.Path();
    for (let k = 0; k < TEETH; k++)
      for (const [u, r] of [
        [0, R_MIN],
        [0.1, R_MIN],
        [0.9, R_MAX],
        [1, R_MAX],
      ] as [number, number][]) {
        const a = (k + u) * PITCH,
          x = r * Math.cos(a),
          y = r * Math.sin(a);
        if (k === 0 && u === 0) hole.moveTo(x, y);
        else hole.lineTo(x, y);
      }
    hole.closePath();
    shape.holes.push(hole);
    disc(f, shape, 0.1, 0.21, steel);
  },
);
detail(
  "freehub_body",
  "塔基",
  "带棘爪与内培林的塔基：靠壳体一端是棘爪座，外段是 HG 外花键。",
  [0, 0, -0.95],
  (f) => {
    revolve(
      f,
      [
        [0.12, 0.15],
        [0.12, 0.3],
        [0.175, 0.32],
        [0.175, 0.66],
        [0.105, 0.66],
        [0.105, 0.15],
        [0.12, 0.15],
      ],
      alloy,
    );
    // HG spline: nine keys, one of them wider so the cassette cannot go on backwards.
    for (let i = 0; i < 9; i++)
      f.box(
        around(0.181, (i * TAU) / 9, -0.49),
        [0.016, i === 0 ? 0.05 : 0.03, 0.3],
        steel,
        (i * TAU) / 9,
      );
  },
);
detail("pawls", "棘爪 ×4", "四个棘爪装在塔基外圆、靠壳体一端；踩踏时爪尖顶住齿环陡面传力。", [0, 0, -0.85]);
detail(
  "pawl_spring",
  "棘爪弹片 ×4",
  "弹片顶住棘爪背面，把爪尖压向齿环；滑行时让棘爪能退回越过齿顶。",
  [0, 0, -0.7],
);
detail(
  "cassette_stack",
  "飞轮组",
  "11 速 11–51T：最大齿片朝向辐条一侧，最小齿片与锁环在外侧。",
  [0, 0, -1.55],
  (f) => {
    const teeth = [51, 45, 38, 32, 28, 24, 21, 18, 15, 13, 11];
    teeth.forEach((count, i) => {
      const radius = count * 0.0202,
        shape = new T.Shape(),
        step = TAU / count,
        ring: [number, number][] = [
          [-0.4, 0.9],
          [-0.12, 1],
          [0.12, 1],
          [0.4, 0.9],
        ];
      ring.forEach(([fr, k], j) => {
        const x = radius * k * Math.cos(fr * step),
          y = radius * k * Math.sin(fr * step);
        if (j === 0) shape.moveTo(x, y);
        else shape.lineTo(x, y);
      });
      for (let t = 1; t < count; t++)
        for (const [fr, k] of ring)
          shape.lineTo(
            radius * k * Math.cos((t + fr) * step),
            radius * k * Math.sin((t + fr) * step),
          );
      shape.closePath();
      const hole = new T.Path();
      hole.absarc(0, 0, 0.176, 0, TAU, true);
      shape.holes.push(hole);
      disc(f, shape, 0.018, 0.32 + i * 0.026, i % 2 ? steel : alloy);
    });
  },
);
detail(
  "lockring",
  "飞轮锁环",
  "锁环把飞轮组压在塔基花键上；拆卸时用对应工具卡住锁环缺口。",
  [0, 0, -1.75],
  (f) =>
    revolve(
      f,
      [
        [0.176, 0.6],
        [0.215, 0.6],
        [0.215, 0.645],
        [0.2, 0.66],
        [0.176, 0.66],
        [0.176, 0.6],
      ],
      graphite,
    ),
);

/** One pivoted pawl: origin at the pivot, +X towards the tip, hub axis +Z. */
function pawlMesh(material: T.MeshPhysicalMaterial, name: string) {
  const f = new Fabricator();
  f.box([PAWL_LENGTH / 2, 0, 0], [PAWL_LENGTH, 0.02, 0.05], steel);
  f.box([PAWL_LENGTH - 0.004, 0, 0], [0.024, 0.012, 0.05], steel);
  f.rod([0, 0, -0.032], [0, 0, 0.032], 0.013, alloy);
  const mesh = f.finish(PAWLS, material);
  mesh.name = name;
  return mesh;
}
/** The leaf spring that bears on the back of a pawl, in the same pivot frame. */
function springMesh(material: T.MeshPhysicalMaterial, name: string) {
  const f = new Fabricator();
  f.box([0.012, -0.021, 0], [0.085, 0.006, 0.03], alloy);
  f.box([-0.035, -0.016, 0], [0.03, 0.006, 0.03], alloy);
  const mesh = f.finish(SPRINGS, material);
  mesh.name = name;
  return mesh;
}
function pivotedGroup(
  id: string,
  axis: Vec3,
  make: (material: T.MeshPhysicalMaterial, name: string) => T.Mesh,
  material: T.MeshPhysicalMaterial,
): Unit {
  const group = new T.Group();
  group.userData.subPartId = id.split(".").at(-1)!;
  PAWL_ANGLES.forEach((beta, i) => {
    const mesh = make(material, id + "." + i);
    mesh.position.set(...around(PAWL_PIVOT, beta, -PAWL_Z));
    mesh.rotation.z = beta + ALPHA_MIN;
    group.add(mesh);
  });
  return {
    mesh: group,
    materials: [material],
    box: localBox(group),
    id,
    major: axis,
    minor: [0, 0, 0],
    origin: [0, 0, 0],
  };
}

let shellAngle = 0,
  freeAngle = 0;

export const hubBench: L2SubsystemDefinition = {
  id: "rear_hub_freehub",
  title: "后花鼓与塔基",
  subtitle: "棘爪单向传力 · 飞轮与锁环",
  availableWhen: (selection) => {
    const [wideRange] = slotVariantIds["slot.drivetrain_rear"],
      [boostTube, , tubeless] = slotVariantIds["slot.wheelset"];
    return (
      selection["slot.drivetrain_rear"] === wideRange &&
      [boostTube, tubeless].includes(selection["slot.wheelset"])
    );
  },
  parents: ["cassette", "wheel_rear_rim_hub"],
  resolveParent(id, parts) {
    if (!this.parts.some((p) => p.id === id)) return;
    const base =
      id.endsWith("cassette_stack") || id.endsWith("lockring")
        ? "cassette"
        : "wheel_rear_rim_hub";
    return parts.find((p) => p.baseId === base)?.partId;
  },
  defaultCamera: {
    target: [0, 0.15, 0.1],
    direction: [0.78, 0.36, 0.52],
    width: 4.0,
    height: 2.2,
  },
  parts,
  controls: [
    { key: "drive_mode", kind: "toggle", label: "踩踏驱动", initial: 1 },
    { key: "freehub_cutaway", kind: "toggle", label: "塔基剖视", initial: 1 },
  ],
  buildGroups: () => [
    pivotedGroup(
      PAWLS,
      [0, 0, -0.85],
      pawlMesh,
      partMaterial("anodizedAluminumRaw"),
    ),
    pivotedGroup(
      SPRINGS,
      [0, 0, -0.7],
      springMesh,
      partMaterial("chromeStanchion"),
    ),
  ],
  animate(unit, { drive_mode = 1, freehub_cutaway = 1 }, dt) {
    if (unit.id === AXLE) {
      shellAngle += dt * 0.55;
      // Driving locks the freehub to the shell; coasting leaves it behind.
      if (drive_mode) {
        const gap = shellAngle - freeAngle;
        freeAngle += Math.abs(gap) < 0.004 ? gap : gap * Math.min(1, dt * 7);
      }
    }
    const psi = freeAngle - shellAngle;
    if (unit.id === SHELL || unit.id === RING || unit.id === BEARINGS)
      unit.mesh.rotation.z = shellAngle;
    if (
      unit.id === FREEHUB ||
      unit.id === CASSETTE ||
      unit.id === LOCKRING ||
      unit.id === PAWLS ||
      unit.id === SPRINGS
    )
      unit.mesh.rotation.z = freeAngle;
    if (unit.id === PAWLS || unit.id === SPRINGS) {
      const follow = unit.id === SPRINGS ? 0.55 : 1;
      unit.mesh.children.forEach((child, i) => {
        const beta = PAWL_ANGLES[i],
          alpha = pawlSwivel(beta + psi);
        child.rotation.z =
          beta + ALPHA_MIN + (alpha - ALPHA_MIN) * follow;
      });
    }
    if (SHELLS.has(unit.id))
      for (const material of unit.materials) {
        material.transparent = !!freehub_cutaway;
        material.opacity = freehub_cutaway ? 0.19 : 1;
        material.depthWrite = !freehub_cutaway;
      }
  },
};

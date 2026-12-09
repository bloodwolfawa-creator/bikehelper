import * as T from "three";
import type { Vec3 } from "../../data/schema";
import { Fabricator, arcRing, palette, partMaterial } from "../geometry";
import { localBox, type Unit } from "../sceneTypes";
import type { DetailPart, L2SubsystemDefinition } from "./types";

const { alloy, steel, rubber, graphite } = palette;
const AXIS = new T.Vector3(0, 1, 0);
const UP = new T.Vector3(1, 0, 0);
/** Outline points are [radius, height]; the loop must run counter-clockwise. */
type Outline = [number, number][];

/**
 * Revolve a closed outline about the steerer axis. Every edge becomes its own
 * lathe so corners stay crisp instead of being smoothed across the profile.
 */
function revolve(
  f: Fabricator,
  outline: Outline,
  color: string,
  segments = 48,
) {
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

const FORK = "l2.headset.crown_race_steerer";
const TOP_CAP = "l2.headset.top_cap";
const COMPRESSION_RING = "l2.headset.compression_ring";
const HEAD_TUBE = "l2.headset.head_tube";
/** Everything clamped to the steerer turns with it and drops out when loose. */
const STEERER_SIDE = new Set([
  FORK,
  TOP_CAP,
  "l2.headset.preload_bolt",
  "l2.headset.stem_clamp",
  "l2.headset.spacer",
  COMPRESSION_RING,
]);
/** Shells that hide the force chain; the cutaway turns them into ghosts. */
const SHELLS = new Set([
  HEAD_TUBE,
  "l2.headset.upper_cup",
  "l2.headset.lower_cup",
  "l2.headset.stem_clamp",
  "l2.headset.spacer",
  "l2.headset.dust_cover",
  TOP_CAP,
]);
const RING_CENTRE = 0.505;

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
  "top_cap",
  "顶盖",
  "压住垫圈与把立，把预紧螺栓的拉力转成轴向压紧力。",
  [0, 1.28, 0],
  (f) =>
    revolve(
      f,
      [
        [0.2095, 0.9],
        [0.2095, 0.935],
        [0.19, 0.962],
        [0.115, 0.978],
        [0.075, 0.978],
        [0.065, 0.968],
        [0.065, 0.94],
        [0.036, 0.94],
        [0.036, 0.9],
        [0.2095, 0.9],
      ],
      graphite,
    ),
);
detail(
  "preload_bolt",
  "花心预紧螺栓",
  "拧入舵管内的星形螺母。预紧 0–30% 旷量晃动 · 30–70% 正常顺滑 · 70–100% 过紧发涩滞顿。",
  [0, 1.45, 0],
  (f) => {
    f.rod([0, 0.74, 0], [0, 0.94, 0], 0.03, steel);
    f.rod([0, 0.94, 0], [0, 0.992, 0], 0.055, graphite, undefined, 6);
  },
);
detail(
  "stem_clamp",
  "把立夹环",
  "抱紧舵管，把转向力矩传给把横；背面两颗螺栓负责径向夹紧。",
  [0, 1.05, 0],
  (f) => {
    revolve(
      f,
      [
        [0.2, 0.68],
        [0.2095, 0.69],
        [0.2095, 0.89],
        [0.2, 0.9],
        [0.152, 0.9],
        [0.146, 0.894],
        [0.146, 0.686],
        [0.152, 0.68],
        [0.2, 0.68],
      ],
      graphite,
    );
    // Split clamp ears with their two pinch bolts on the rear side.
    for (const z of [-0.04, 0.04])
      f.box([-0.245, 0.79, z], [0.085, 0.2, 0.03], graphite);
    for (const y of [0.735, 0.845])
      f.rod([-0.255, y, -0.075], [-0.255, y, 0.075], 0.017, steel, undefined, 6);
    f.beam([0.18, 0.79, 0], [0.6, 0.79, 0], 0.2, 0.16, graphite, 0.012);
    const alongZ = new T.Quaternion().setFromAxisAngle(
      new T.Vector3(1, 0, 0),
      Math.PI / 2,
    );
    f.add(new T.CylinderGeometry(0.19, 0.19, 0.2, 32), [0.62, 0.79, 0], graphite, alongZ);
    f.add(new T.CylinderGeometry(0.14, 0.14, 0.44, 28), [0.62, 0.79, 0], alloy, alongZ);
  },
);
detail(
  "spacer",
  "垫圈",
  "调整把立高度，垫在把立与上盖之间，同轴传递预紧力。",
  [0, 0.88, 0],
  (f) =>
    revolve(
      f,
      [
        [0.2, 0.6],
        [0.2095, 0.608],
        [0.2095, 0.672],
        [0.2, 0.68],
        [0.152, 0.68],
        [0.146, 0.674],
        [0.146, 0.606],
        [0.152, 0.6],
        [0.2, 0.6],
      ],
      alloy,
    ),
);
detail(
  "dust_cover",
  "防尘上盖",
  "罩住紧迫环并贴住上培林端面，挡住泥水与砂粒。",
  [0, 0.7, 0],
  (f) =>
    revolve(
      f,
      [
        [0.2095, 0.47],
        [0.2095, 0.6],
        [0.146, 0.6],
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
  [0, 0.56, 0],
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
  [0, 0.4, 0],
  (f) => cartridgeBearing(f, 0.4, 0.47, 0.19, 0.15),
);
detail(
  "upper_cup",
  "上碗座",
  "头管上端的集成座圈，为上培林提供定位台阶。",
  [0, 0.22, 0],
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
  [0, -0.22, 0],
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
  [0, -0.4, 0],
  (f) => cartridgeBearing(f, -0.48, -0.4, 0.24, 0.2),
);
detail(
  "crown_race_steerer",
  "前叉下档与舵管",
  "下档压在叉肩台阶上并顶住下培林；舵管内的星形螺母为预紧螺栓提供螺纹。",
  [0, -0.55, 0],
);

/** Fork-side assembly: steerer tube, crown race and the star nut inside it. */
function forkGroup(): Unit {
  const tube = new Fabricator();
  revolve(
    tube,
    [
      [0.19, -0.66],
      [0.19, -0.56],
      [0.143, -0.2],
      [0.143, 0.905],
      [0.115, 0.905],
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
  const nut = new Fabricator();
  revolve(
    nut,
    [
      [0.1145, 0.72],
      [0.1145, 0.82],
      [0.032, 0.82],
      [0.032, 0.72],
      [0.1145, 0.72],
    ],
    steel,
  );
  for (let i = 0; i < 8; i++) {
    const t = (i * Math.PI) / 4;
    nut.rod(around(0.1, t, 0.77), around(0.142, t, 0.77), 0.02, steel, undefined, 6);
  }

  const meshes = [
    { mesh: tube.finish(FORK, partMaterial("anodizedAluminumRaw")), name: "steerer_tube" },
    { mesh: race.finish(FORK, partMaterial("chromeStanchion")), name: "crown_race" },
    { mesh: nut.finish(FORK, partMaterial("blackOxideSteel")), name: "star_nut" },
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
    major: [0, -0.55, 0],
    minor: [0, 0, 0],
    origin: [0, 0, 0],
  };
}

let clock = 0;
const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

export const headsetBench: L2SubsystemDefinition = {
  id: "headset_threadless",
  title: "无螺纹碗组",
  subtitle: "IS 集成座圈 · 预紧与转向手感",
  availableWhen: () => true,
  parents: ["headset_assembly", "stem"],
  resolveParent(id, parts) {
    if (!this.parts.some((p) => p.id === id)) return;
    const base = id.endsWith("stem_clamp") ? "stem" : "headset_assembly";
    return parts.find((p) => p.baseId === base)?.partId;
  },
  defaultCamera: {
    target: [0.05, 0.5, 0],
    direction: [0.48, 0.72, 0.68],
    width: 2.2,
    height: 2.95,
  },
  parts,
  controls: [
    { key: "preload", kind: "slider", label: "预紧力", initial: 0.5 },
    { key: "headtube_cutaway", kind: "toggle", label: "头管剖视", initial: 1 },
  ],
  buildGroups: () => [forkGroup()],
  animate(unit, { preload = 0.5, headtube_cutaway = 1 }, dt) {
    if (unit.id === HEAD_TUBE) clock += dt;
    const loose = clamp01((0.3 - preload) / 0.3),
      over = clamp01((preload - 0.7) / 0.3);
    // The fork sweeps left and right; an over-tightened headset sticks and jumps.
    const sweep = 0.42 * Math.sin(clock * 1.25),
      stuck = Math.round(sweep / 0.06) * 0.06,
      steer = sweep + (stuck - sweep) * over;
    if (STEERER_SIDE.has(unit.id)) {
      unit.mesh.rotation.y = steer;
      unit.mesh.rotation.z = loose * 0.028 * Math.sin(clock * 5.3);
      unit.mesh.rotation.x = loose * 0.02 * Math.cos(clock * 4.1);
      unit.mesh.position.y -= 0.05 * loose;
    }
    // An unscrewed cap floats above the stack; an over-tightened one bites in.
    if (unit.id === TOP_CAP) unit.mesh.position.y += 0.05 * loose - 0.012 * over;
    if (unit.id === COMPRESSION_RING) {
      const squeeze = 0.3 * over;
      unit.mesh.scale.y = 1 - squeeze;
      unit.mesh.position.y += RING_CENTRE * squeeze;
    }
    const ghost = (material: T.MeshStandardMaterial) => {
      material.transparent = !!headtube_cutaway;
      material.opacity = headtube_cutaway ? 0.19 : 1;
      material.depthWrite = !headtube_cutaway;
    };
    if (SHELLS.has(unit.id)) for (const material of unit.materials) ghost(material);
    if (unit.id === FORK) {
      const tube = unit.mesh.getObjectByName("steerer_tube") as T.Mesh | undefined;
      if (tube) ghost(tube.material as T.MeshStandardMaterial);
    }
  },
};

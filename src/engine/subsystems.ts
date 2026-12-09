import type { Vec3 } from "../data/schema";
import { Fabricator, palette, radial, tau } from "./geometry";
import type { Unit } from "./sceneTypes";
const { steel, graphite, brass, alloy, rubber } = palette;
export interface DetailPart {
  id: string;
  label: string;
  description: string;
  axis: Vec3;
  build: (f: Fabricator) => void;
}
export interface L2SubsystemDefinition {
  id: string;
  title: string;
  parents: string[];
  parts: DetailPart[];
  controls: { shell: string; squeeze: string; offset: string };
  animate: (
    unit: Unit,
    pressure: number,
    offset: boolean,
    cut: boolean,
  ) => void;
}
const parts: DetailPart[] = [];
function detail(
  key: string,
  label: string,
  description: string,
  axis: Vec3,
  build: DetailPart["build"],
) {
  parts.push({ id: "l2.brake." + key, label, description, axis, build });
}
for (const s of [-1, 1]) {
  const side = s === 1 ? "right" : "left",
    zh = s === 1 ? "右" : "左";
  detail(
    "caliper_body_" + (s === 1 ? "outer" : "inner"),
    zh + "卡钳半壳",
    "壳体支撑活塞并把反力传给安装座。",
    [0, 0, s * 1.05],
    (f) => {
      f.caliperShell(s);
      f.box([0, 0.65, s * 0.17], [0.48, 0.075, 0.16], graphite);
    },
  );
  detail(
    "piston_" + side,
    zh + "液压活塞",
    "油压作用在活塞背面，把刹车片推向摩擦轨。",
    [0, 0, s * 0.71],
    (f) => f.rod([0, 0.46, s * 0.143], [0, 0.46, s * 0.22], 0.135, steel),
  );
  detail(
    "piston_seal_" + side,
    zh + "矩形回位密封圈",
    "活塞移动时密封唇弹性偏转；卸压后回弹，带活塞退回微小距离。",
    [0, 0.06, s * 0.85],
    (f) => {
      f.sleeve([0, 0.46, s * 0.188 - 0.01], 0.153, 0.133, 0.02, rubber);
    },
  );
  detail(
    "brake_pad_" + side,
    zh + "来令片",
    "摩擦层贴近盘片，钢背承受活塞推力。更换前核对形状与材料。",
    [0, 0, s * 0.44],
    (f) => {
      f.box([0, 0.46, s * 0.085], [0.38, 0.17, 0.045], brass);
      f.box([0, 0.46, s * 0.115], [0.4, 0.19, 0.018], steel);
      f.ring([0, 0.61, s * 0.115], 0.045, 0.013, steel);
    },
  );
}
detail(
  "pad_spreader_spring",
  "来令片复位弹片",
  "弹片将两块来令片撑开，避免持续贴盘。",
  [0.3, 0.35, 0],
  (f) => {
    for (const s of [-1, 1])
      f.cable(
        [
          [-0.16, 0.4, s * 0.061],
          [-0.14, 0.57, s * 0.066],
          [0, 0.64, 0],
          [0.14, 0.57, s * 0.066],
          [0.16, 0.4, s * 0.061],
        ],
        0.009,
        steel,
      );
  },
);
detail(
  "pad_retaining_pin",
  "防脱插销",
  "插销穿过片耳与弹片；装回对应保险件。",
  [0.32, 0.4, 0.38],
  (f) => f.rod([0, 0.61, -0.31], [0, 0.61, 0.31], 0.017, brass),
);
detail(
  "caliper_mount_bolts",
  "PM 固定螺栓 ×2",
  "将卡钳固定到安装座，按本体规格交替锁紧。",
  [0.42, 0.4, 0],
  (f) => {
    for (const x of [-0.27, 0.27]) {
      f.rod([x, 0.27, -0.23], [x, 0.5, -0.23], 0.023, steel);
      f.rod([x, 0.49, -0.23], [x, 0.53, -0.23], 0.038, graphite, undefined, 6);
    }
  },
);
detail(
  "brake_rotor_disc",
  "通风碟片",
  "摩擦轨经过两片之间。偏摆或卡钳偏心都会缩小单侧间隙。",
  [0, -0.32, 0],
  (f) => f.rotor([0, -0.29, -0.018675], 0.83),
);
detail(
  "rotor_fixing_bolts_6bolt",
  "碟片螺栓 ×6",
  "六个紧固点将制动力矩传入花鼓，按制造商规定分次对角紧固。",
  [0, -0.32, -0.42],
  (f) => {
    for (let i = 0; i < 6; i++) {
      const p = radial(0, -0.29, 0, 0.18, (i * tau) / 6);
      f.rod(p, [p[0], p[1], 0.055], 0.026, graphite, undefined, 6);
    }
  },
);
// Match both service ports to their independent knowledge records.
detail(
  "bleed_port_cap",
  "注油口",
  "专业技师边界。油液按型号匹配。发现渗漏、手感绵软或持续失压时停骑送修。",
  [-0.35, 0.35, 0],
  (f) => {
    f.rod([-0.22, 0.56, -0.21], [-0.29, 0.72, -0.22], 0.032, brass);
  },
);
detail(
  "banjo_hose_entry",
  "油管接头",
  "专业维修边界。发现渗油时停骑检查。",
  [0.35, 0.35, 0],
  (f) => {
    f.cable(
      [
        [0.22, 0.55, -0.2],
        [0.31, 0.68, -0.21],
        [0.43, 0.76, -0.19],
      ],
      0.029,
      rubber,
    );
    f.rod(
      [0.22, 0.55, -0.2],
      [0.28, 0.637, -0.205],
      0.042,
      steel,
      undefined,
      6,
    );
  },
);
export const brakeBench: L2SubsystemDefinition = {
  id: "hydraulic_disc",
  title: "液压碟刹",
  parents: [
    "brake_caliper_front",
    "brake_caliper_rear",
    "brake_rotor_front",
    "brake_rotor_rear",
  ],
  parts,
  controls: {
    shell: "外壳剖视",
    squeeze: "捏刹把",
    offset: "偏心 0.3 mm 示意",
  },
  animate({ mesh, materials, id }, pressure, offset, cut) {
    const side = id.endsWith("left") ? -1 : 1;
    if (id.includes("brake_pad_") || id.includes(".piston_"))
      mesh.position.z -= side * pressure * 0.044;
    if (id.includes("piston_seal")) mesh.scale.z = 1 - pressure * 0.12;
    if (id.endsWith("rotor_disc") && offset)
      mesh.position.z += 0.044 * (1 - pressure);
    if (id.includes("caliper_body"))
      for (const material of materials) {
        material.transparent = cut;
        material.opacity = cut ? 0.19 : 1;
        material.depthWrite = !cut;
      }
  },
};
export const L2SubsystemRegistry: L2SubsystemDefinition[] = [brakeBench];
export function buildBench(def: L2SubsystemDefinition): Unit[] {
  return def.parts.map((p) => {
    const f = new Fabricator();
    p.build(f);
    const mesh = f.finish(p.id);
    return {
      mesh,
      materials: [mesh.material],
      box: mesh.geometry.boundingBox!,
      id: p.id,
      major: p.axis,
      minor: [0, 0, 0],
      origin: [0, 0, 0],
    };
  });
}

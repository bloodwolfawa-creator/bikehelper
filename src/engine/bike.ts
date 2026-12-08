import { Fabricator, palette, radial, tau } from "./geometry";
import type { Vec3 } from "../data/schema";
import type { AssemblyPart } from "../data/assembly";
import type { AssetAdapter, Unit } from "./sceneTypes";

const { alloy, steel, graphite, rubber, brass, bright } = palette;
const front = 1.32,
  rear = -1.35,
  axle = 0.87,
  radius = 0.82;
const bb: Vec3 = [-0.3, 0.71, 0],
  seat: Vec3 = [-0.62, 1.63, 0],
  head: Vec3 = [0.78, 1.78, 0],
  crown: Vec3 = [0.9, 1.55, 0];
type Recipe = (f: Fabricator) => void;
function wheel(f: Fabricator, x: number) {
  f.ring([x, axle, 0], radius - 0.062, 0.034, graphite);
  f.rod([x, axle, -0.095], [x, axle, 0.095], 0.038, steel);
  for (const side of [-1, 1]) {
    f.rod([x, axle, side * 0.07], [x, axle, side * 0.08], 0.075, graphite);
    for (let i = 0; i < 16; i++) {
      const a = (tau * i) / 16 + side * 0.045;
      f.rod(
        radial(x, axle, side * 0.08, 0.065, a + side * (i % 2 ? 0.56 : -0.56)),
        radial(x, axle, 0, radius - 0.066, a),
        0.0058,
        steel,
        undefined,
        5,
      );
    }
  }
}
function tire(f: Fabricator, x: number) {
  f.ring([x, axle, 0], radius, 0.058, rubber, 96);
  for (let i = 0; i < 80; i++) {
    const a = (i * tau) / 80;
    for (const side of [-1, 1])
      f.box(
        radial(x, axle, side * 0.033, radius + 0.044, a + side * 0.012),
        [0.027, 0.038, 0.035],
        graphite,
        a,
      );
  }
  f.rod(
    [x, axle + radius - 0.13, 0],
    [x, axle + radius - 0.07, 0],
    0.009,
    brass,
  );
}
function caliper(f: Fabricator, x: number, isCable: boolean) {
  const p: Vec3 = [x - 0.115, axle + 0.14, -0.116];
  f.oval(p, [0.087, 0.062, 0.036], graphite);
  if (isCable) {
    f.rod(p, [p[0], p[1], p[2] - 0.03], 0.03, graphite);
    f.oval([p[0], p[1], p[2] + 0.043], [0.032, 0.032, 0.018], bright);
  } else
    for (const side of [-1, 1])
      f.oval([p[0], p[1], p[2] + side * 0.032], [0.045, 0.046, 0.019], alloy);
}
function recipes(isCable: boolean): Record<string, Recipe> {
  return {
    frame_main(f) {
      f.rod(bb, head, 0.088, alloy, 0.065);
      f.rod(seat, head, 0.053, alloy, 0.068);
      f.rod(bb, seat, 0.06, alloy);
      f.rod(crown, head, 0.079, graphite, 0.074);
      for (const s of [-1, 1]) {
        const dropout: Vec3 = [rear, axle, s * 0.11];
        f.rod(bb, dropout, 0.041, alloy, 0.025);
        f.rod(seat, dropout, 0.033, alloy, 0.021);
      }
      f.rod([bb[0], bb[1], -0.08], [bb[0], bb[1], 0.08], 0.085, alloy);
    },
    headset_assembly(f) {
      for (const [x, y] of [
        [0.77, 1.8],
        [0.9, 1.55],
      ])
        f.rod([x, y, 0], [x - 0.014, y + 0.035, 0], 0.079, steel);
    },
    stem(f) {
      f.rod([0.76, 1.8, 0], [0.72, 1.92, 0], 0.048, graphite);
      f.rod([0.72, 1.92, 0], [0.89, 1.97, 0], 0.044, graphite);
    },
    handlebar_grips(f) {
      for (const s of [-1, 1]) {
        f.cable(
          [
            [0.89, 1.97, 0],
            [0.9, 1.975, s * 0.18],
            [0.85, 2.015, s * 0.44],
            [0.79, 2.02, s * 0.6],
          ],
          0.024,
          steel,
        );
        f.rod([0.84, 2.018, s * 0.45], [0.78, 2.02, s * 0.64], 0.037, rubber);
      }
    },
    saddle(f) {
      f.oval([-0.8, 2.02, 0], [0.245, 0.052, 0.117], rubber);
      f.oval([-0.61, 2.01, 0], [0.14, 0.04, 0.054], rubber);
      for (const s of [-1, 1])
        f.cable(
          [
            [-0.92, 2, s * 0.067],
            [-0.81, 1.95, s * 0.037],
            [-0.61, 1.98, s * 0.032],
          ],
          0.009,
          steel,
        );
    },
    seatpost_clamp(f) {
      f.rod(seat, [-0.75, 1.965, 0], 0.036, graphite);
      f.rod(seat, [-0.633, 1.668, 0], 0.061, brass);
    },
    suspension_fork(f) {
      f.rod([0.89, 1.56, -0.11], [0.89, 1.56, 0.11], 0.06, graphite);
      for (const s of [-1, 1]) {
        f.rod([0.89, 1.56, s * 0.11], [1.035, 1.31, s * 0.12], 0.035, steel);
        f.rod(
          [1.032, 1.32, s * 0.12],
          [front, axle, s * 0.12],
          0.054,
          graphite,
          0.043,
        );
        f.rod([1.028, 1.33, s * 0.12], [1.04, 1.305, s * 0.12], 0.056, rubber);
      }
      f.cable(
        [
          [1.05, 1.27, -0.12],
          [1.005, 1.41, -0.09],
          [0.99, 1.44, 0],
          [1.005, 1.41, 0.09],
          [1.05, 1.27, 0.12],
        ],
        0.033,
        graphite,
      );
    },
    brake_levers_hoses(f) {
      for (const s of [-1, 1]) {
        const p: Vec3 = [0.84, 2.016, s * 0.425];
        f.box(p, [0.077, 0.054, 0.074], graphite);
        f.rod(p, [0.92, 1.986, s * 0.56], 0.015, steel);
        if (isCable) {
          for (let i = 0; i < 3; i++)
            f.rod(
              [0.86 + i * 0.018, 2.01, s * 0.4],
              [0.87 + i * 0.018, 2.01, s * 0.4],
              0.017,
              brass,
            );
        } else f.box([0.87, 2.046, s * 0.42], [0.075, 0.023, 0.059], steel);
        const end = s === 1 ? front : rear;
        f.cable(
          [
            p,
            [1.06, 1.9, s * 0.3],
            [1.1, 1.62, s * 0.17],
            [end === rear ? -0.53 : 1.04, end === rear ? 1.45 : 1.37, -0.1],
            [end - 0.11, axle + 0.14, -0.13],
          ],
          0.009,
          rubber,
        );
      }
    },
    brake_caliper_front: (f) => caliper(f, front, isCable),
    brake_caliper_rear: (f) => caliper(f, rear, isCable),
    brake_rotor_front: (f) => f.rotor([front, axle, -0.09], 0.211),
    brake_rotor_rear: (f) => f.rotor([rear, axle, -0.09], 0.188),
    crankset_1x(f) {
      f.gear([bb[0], bb[1], 0.118], 0.193, 32, steel);
      for (const s of [-1, 1])
        f.rod(
          [bb[0], bb[1], s * 0.15],
          [bb[0] + s * 0.23, bb[1] - s * 0.23, s * 0.18],
          0.04,
          graphite,
          0.026,
        );
    },
    bottom_bracket: (f) =>
      f.rod([bb[0], bb[1], -0.12], [bb[0], bb[1], 0.12], 0.067, steel),
    pedals(f) {
      for (const s of [-1, 1]) {
        const x = bb[0] + s * 0.23,
          y = bb[1] - s * 0.23;
        f.rod([x, y, s * 0.18], [x, y, s * 0.28], 0.019, steel);
        for (const d of [-1, 1]) {
          f.box([x + d * 0.077, y, s * 0.29], [0.023, 0.033, 0.16], brass);
          f.box([x, y, s * 0.29 + d * 0.069], [0.156, 0.032, 0.023], brass);
        }
      }
    },
    cassette(f) {
      for (let i = 0; i < 11; i++)
        f.gear(
          [rear, axle, 0.086 + i * 0.009],
          0.216 - i * 0.014,
          42 - i * 3,
          steel,
        );
    },
    rear_derailleur(f) {
      f.rod([rear, axle, 0.12], [rear - 0.076, 0.61, 0.18], 0.035, graphite);
      f.oval([rear - 0.07, 0.64, 0.18], [0.082, 0.072, 0.052], graphite);
      f.rod(
        [rear - 0.05, 0.6, 0.18],
        [rear + 0.09, 0.46, 0.17],
        0.026,
        graphite,
      );
      for (const [x, y] of [
        [rear - 0.05, 0.6],
        [rear + 0.09, 0.46],
      ])
        f.gear([x, y, 0.18], 0.065, 11, brass);
    },
    chain_1x(f) {
      const path: Vec3[] = [
        [rear, 0.998, 0.159],
        [-0.3, 0.898, 0.13],
        [-0.16, 0.834, 0.13],
        [-0.105, 0.71, 0.13],
        [-0.18, 0.56, 0.13],
        [-0.3, 0.524, 0.13],
        [rear + 0.09, 0.401, 0.18],
        [rear + 0.024, 0.46, 0.18],
        [rear - 0.102, 0.58, 0.18],
        [rear - 0.067, 0.662, 0.177],
        [rear - 0.135, 0.816, 0.16],
        [rear - 0.12, 0.94, 0.16],
        [rear, 0.998, 0.159],
      ];
      for (let i = 1; i < path.length; i++) {
        const a = path[i - 1],
          b = path[i],
          n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.034);
        for (let k = 0; k < n; k++) {
          const mix = (j: number): Vec3 => [
            a[0] + ((b[0] - a[0]) * j) / n,
            a[1] + ((b[1] - a[1]) * j) / n,
            a[2] + ((b[2] - a[2]) * j) / n,
          ];
          f.rod(
            mix(k),
            mix(k + 0.94),
            k % 2 ? 0.012 : 0.009,
            k % 2 ? steel : graphite,
            undefined,
            6,
          );
        }
      }
    },
    shifter_cable(f) {
      f.box([0.84, 1.97, 0.39], [0.079, 0.047, 0.064], rubber);
      f.cable(
        [
          [0.84, 1.97, 0.39],
          [1.04, 1.76, 0.22],
          [0.65, 1.68, 0.07],
          [-0.64, 1.56, 0.06],
          [rear - 0.14, 0.83, 0.13],
          [rear - 0.08, 0.65, 0.18],
        ],
        0.007,
        graphite,
      );
    },
    wheel_front_rim_hub: (f) => wheel(f, front),
    wheel_rear_rim_hub: (f) => wheel(f, rear),
  };
}
const travel: Record<string, [Vec3, Vec3]> = {
  frame_main: [
    [0, 0, 0],
    [0, 0, 0],
  ],
  headset_assembly: [
    [0, 0, 0],
    [-0.1, 0.22, 0],
  ],
  stem: [
    [0, 0, 0],
    [-0.2, 0.41, 0],
  ],
  handlebar_grips: [
    [0, 0, 0],
    [0.25, 0.68, 0],
  ],
  seatpost_clamp: [
    [-0.13, 0.35, 0],
    [0, 0, 0],
  ],
  saddle: [
    [-0.13, 0.35, 0],
    [-0.1, 0.33, 0],
  ],
  suspension_fork: [
    [0.31, -0.22, 0],
    [0, 0, 0],
  ],
  brake_levers_hoses: [
    [0, 0, 0],
    [0, 0.3, -0.54],
  ],
  brake_caliper_front: [
    [0.31, -0.22, 0],
    [0, 0.16, -0.59],
  ],
  brake_caliper_rear: [
    [0, 0, 0],
    [0, 0.22, -0.59],
  ],
  wheel_front_rim_hub: [
    [0.65, -0.32, 0],
    [0, 0, 0],
  ],
  wheel_rear_rim_hub: [
    [-0.64, -0.3, 0],
    [0, 0, 0],
  ],
  brake_rotor_front: [
    [0.65, -0.32, 0],
    [0, 0, -0.43],
  ],
  brake_rotor_rear: [
    [-0.64, -0.3, 0],
    [0, 0, -0.43],
  ],
  cassette: [
    [-0.64, -0.3, 0],
    [0, 0, 0.49],
  ],
  rear_derailleur: [
    [-0.22, -0.27, 0.34],
    [0, 0, 0],
  ],
  chain_1x: [
    [0, 0, 0.46],
    [0, 0, 0],
  ],
  crankset_1x: [
    [0, 0, 0.27],
    [0, 0, 0],
  ],
  bottom_bracket: [
    [0, 0, 0],
    [0, 0, -0.51],
  ],
  pedals: [
    [0, 0, 0.27],
    [0.12, -0.2, 0.34],
  ],
  shifter_cable: [
    [0, 0, 0],
    [0, 0.18, 0.54],
  ],
};
export class ProceduralBikeAdapter implements AssetAdapter {
  async load(parts: AssemblyPart[]): Promise<Unit[]> {
    const build = recipes(
      parts.some((p) => p.partId === "brake_levers_mechanical"),
    );
    const units: Unit[] = [];
    for (const p of parts) {
      function add(recipe: Recipe, [major, minor]: [Vec3, Vec3], pivot?: Vec3) {
        const f = new Fabricator();
        recipe(f);
        const mesh = f.finish(p.partId);
        if (p.baseId === "frame_main") {
          // Vary microsurface roughness along the tube. Derivative attenuation
          // fades the fine machining lines at distances where they would alias.
          mesh.material.onBeforeCompile = (shader) => {
            shader.vertexShader =
              "varying vec3 brushPoint;\n" +
              shader.vertexShader.replace(
                "#include <begin_vertex>",
                "#include <begin_vertex>\nbrushPoint = position;",
              );
            shader.fragmentShader =
              "varying vec3 brushPoint;\n" +
              shader.fragmentShader.replace(
                "#include <roughnessmap_fragment>",
                `#include <roughnessmap_fragment>
              float grain = dot(brushPoint, vec3(8.0, 62.0, 153.0));
              roughnessFactor += 0.065 * sin(grain) / (1.0 + fwidth(grain));`,
              );
          };
        }
        if (pivot) mesh.geometry.translate(-pivot[0], -pivot[1], -pivot[2]);
        units.push({
          mesh,
          id: p.partId,
          major,
          minor,
          origin: pivot ?? [0, 0, 0],
          spin: !!pivot,
        });
      }
      if (p.baseId === "tires_tubes") {
        for (const x of [front, rear])
          add(
            (f) => tire(f, x),
            [
              travel[
                x === front ? "wheel_front_rim_hub" : "wheel_rear_rim_hub"
              ][0],
              [0, 0, 0.76],
            ],
            [x, axle, 0],
          );
      } else {
        const x =
          p.baseId === "wheel_front_rim_hub" || p.baseId === "brake_rotor_front"
            ? front
            : p.baseId === "wheel_rear_rim_hub" ||
                p.baseId === "brake_rotor_rear"
              ? rear
              : null;
        add(
          build[p.baseId],
          travel[p.baseId],
          x === null ? undefined : [x, axle, 0],
        );
        if (p.partId.startsWith("brake_caliper_mechanical")) {
          const cx = (p.baseId.endsWith("front") ? front : rear) - 0.115;
          const pivot: Vec3 = [cx, axle + 0.14, -0.15];
          add(
            (f) => {
              const tip: Vec3 = [cx + 0.105, axle + 0.205, -0.15];
              f.rod(pivot, tip, 0.016, steel);
              f.box(tip, [0.036, 0.032, 0.032], brass);
            },
            travel[p.baseId],
            pivot,
          );
          const arm = units[units.length - 1];
          arm.spin = false;
          arm.arm = true;
        }
      }
    }
    return units;
  }
}

import { Fabricator, palette, radial, tau } from "./geometry";
import { boneShape, buildChain, slotPath, stadiumShape } from "./chain";
import type { Sprocket } from "./chain";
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

/* --- Drivetrain -----------------------------------------------------------
   One chain pitch drives every sprocket radius, so the chain, the 11–51T
   cassette, the 32T ring and the two 11T pulleys all mesh at the same scale. */
const CHAIN_PITCH = 0.0266;
const pitchRadius = (teeth: number) =>
  CHAIN_PITCH / (2 * Math.sin(Math.PI / teeth));
const COGS = [51, 45, 38, 32, 28, 24, 21, 18, 15, 13, 11];
const RING_TEETH = 32,
  PULLEY_TEETH = 11;
/** The chain runs on the 51T cog, so that plane is the chain line. */
const CHAIN_Z = 0.086;
const cogZ = (i: number) => CHAIN_Z - 0.003 + i * 0.0085;
const R_COG = pitchRadius(COGS[0]),
  R_RING = pitchRadius(RING_TEETH),
  R_PULLEY = pitchRadius(PULLEY_TEETH);

/** Guide pulley sits clear below the largest cog's outer edge. */
const GUIDE: [number, number] = [
  rear + Math.cos(-1.815) * (R_COG * 1.05 + 0.012 + R_PULLEY),
  axle + Math.sin(-1.815) * (R_COG * 1.05 + 0.012 + R_PULLEY),
];
/** Long-cage (SGS) pulley spacing, angled down and forward. */
const TENSION: [number, number] = [
  GUIDE[0] + 0.19 * Math.cos(-0.9076),
  GUIDE[1] + 0.19 * Math.sin(-0.9076),
];
/** Chain travel order: cassette → chainring → tension pulley → guide pulley. */
const CHAIN_LOOP: Sprocket[] = [
  { c: [rear, axle], r: R_COG, dir: -1 },
  { c: [bb[0], bb[1]], r: R_RING, dir: -1 },
  { c: TENSION, r: R_PULLEY, dir: -1 },
  { c: GUIDE, r: R_PULLEY, dir: 1 },
];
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
      f.gear(
        [bb[0], bb[1], CHAIN_Z - 0.004],
        R_RING * 1.05,
        RING_TEETH,
        steel,
        0.008,
        0.62,
        0.03,
      );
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
      for (let i = 0; i < COGS.length; i++)
        f.gear(
          [rear, axle, cogZ(i)],
          pitchRadius(COGS[i]) * 1.05,
          COGS[i],
          i % 2 ? alloy : steel,
          0.006,
          0.45,
        );
      f.rod(
        [rear, axle, cogZ(COGS.length - 1) + 0.006],
        [rear, axle, cogZ(COGS.length - 1) + 0.016],
        0.026,
        graphite,
      );
    },
    rear_derailleur(f) {
      const [gx, gy] = GUIDE,
        [tx, ty] = TENSION;
      const P: Vec3 = [gx + 0.016, gy + 0.05, 0.126],
        B: Vec3 = [rear - 0.024, 0.798, 0.215];
      const armLen = Math.hypot(P[0] - B[0], P[1] - B[1]),
        px = (B[1] - P[1]) / armLen,
        py = (P[0] - B[0]) / armLen,
        off = 0.021;
      const along = (t: number, s: number, z: number): Vec3 => [
        B[0] + (P[0] - B[0]) * t + s * off * px,
        B[1] + (P[1] - B[1]) * t + s * off * py,
        z,
      ];
      /** Centre-line z of the parallelogram arm at parameter t. */
      const armZ = (t: number) =>
        B[2] - 0.004 + t * (P[2] + 0.006 - (B[2] - 0.004));

      // Frame hanger — deliberately small. The mass of the derailleur hangs
      // below it, not on it.
      f.bar([rear, axle, 0.114], [B[0], B[1], 0.2], 0.034, 0.013, alloy);
      f.rod([B[0], B[1], 0.196], [B[0], B[1], 0.252], 0.017, steel);

      // B-knuckle: the chunky mounting seat, with the B-tension screw on its
      // back face and the B-axle bolt head on the outside.
      f.beam(
        [B[0] - 0.044, B[1] + 0.009, B[2]],
        [B[0] + 0.044, B[1] - 0.009, B[2]],
        0.07,
        0.058,
        alloy,
        0.009,
      );
      f.rod([B[0], B[1], 0.186], [B[0], B[1], 0.246], 0.028, alloy);
      f.bolt([B[0], B[1], 0.25], 0.016, 0.014, bright);
      f.rod(
        [B[0] - 0.034, B[1] + 0.015, 0.214],
        [B[0] - 0.05, B[1] + 0.018, 0.214],
        0.019,
        alloy,
      );
      f.rod(
        [B[0] - 0.046, B[1] + 0.016, 0.214],
        [B[0] - 0.07, B[1] + 0.022, 0.214],
        0.011,
        bright,
        0.011,
        6,
      );

      // Slant parallelogram: two wide chamfered arms running from the
      // B-knuckle down and inboard to the P-knuckle.
      for (const s of [-1, 1]) {
        f.beam(
          along(0, s, armZ(0)),
          along(1, s, armZ(1)),
          0.031,
          0.046,
          alloy,
          0.008,
        );
        f.bolt(along(0, s, B[2] + 0.022), 0.011, 0.012, bright);
        f.bolt(along(1, s, P[2] + 0.032), 0.011, 0.012, bright);
      }
      // H / L limit screws stand proud of the outer arm, side by side.
      for (const t of [0.34, 0.5])
        f.bolt(along(t, 1, armZ(t) + 0.032), 0.0115, 0.026, bright);

      // P-knuckle: the cylindrical pivot drum, its clutch cover and lever.
      f.rod([P[0], P[1], 0.102], [P[0], P[1], 0.152], 0.031, alloy);
      f.rod([P[0], P[1], 0.152], [P[0], P[1], 0.162], 0.025, steel);
      f.box([P[0] - 0.044, P[1] + 0.014, 0.13], [0.052, 0.014, 0.02], bright, 0.42);
      f.plate(
        stadiumShape([gx, gy], 0.034, [P[0], P[1]], 0.026),
        0.008,
        [0, 0, CHAIN_Z + 0.019],
        alloy,
      );

      // Cable anchor arm and its pinch bolt.
      f.bar([P[0] + 0.02, P[1] + 0.012, 0.14], [P[0] + 0.058, P[1] + 0.03, 0.146], 0.016, 0.012, steel);
      f.bolt([P[0] + 0.052, P[1] + 0.027, 0.152], 0.011, 0.012, bright);

      // Cage: solid inner plate, skeletonised outer plate. Both are kept
      // narrower than the pulleys' wrap radius so the chain's S-path between
      // the two pulleys stays readable from the drive side.
      const mid: Vec3 = [(gx + tx) / 2, (gy + ty) / 2, 0],
        cageAngle = Math.atan2(ty - gy, tx - gx),
        span = Math.hypot(tx - gx, ty - gy);
      const outer = boneShape(span, 0.036, 0.027);
      outer.holes.push(slotPath(span - 0.09, 0.012));
      f.plate(boneShape(span, 0.036, 0.027), 0.005, [mid[0], mid[1], CHAIN_Z - 0.011], graphite, cageAngle);
      f.plate(outer, 0.005, [mid[0], mid[1], CHAIN_Z + 0.011], bright, cageAngle);

      for (const [x, y] of [
        [gx, gy],
        [tx, ty],
      ]) {
        f.gear([x, y, CHAIN_Z - 0.003], R_PULLEY * 1.06, PULLEY_TEETH, steel, 0.006, 0.4, 0.05);
        f.rod([x, y, CHAIN_Z - 0.009], [x, y, CHAIN_Z + 0.009], 0.02, graphite);
        f.bolt([x, y, CHAIN_Z + 0.016], 0.011, 0.008, bright);
      }
    },
    shifter_cable(f) {
      const bar = (t: number): Vec3 => [0.9 - 0.05 * t, 1.975 + 0.04 * t, 0.18 + 0.26 * t];
      f.rod(bar(0.36), bar(0.52), 0.034, graphite);
      f.box([0.874, 1.946, 0.292], [0.07, 0.05, 0.056], graphite, 0.16);
      f.oval([0.866, 1.93, 0.318], [0.032, 0.026, 0.03], rubber);
      f.box([0.842, 1.916, 0.352], [0.07, 0.012, 0.028], alloy, 0.5);
      f.box([0.905, 1.928, 0.27], [0.045, 0.011, 0.022], alloy, -0.3);
      f.rod([0.888, 1.955, 0.262], [0.9, 1.925, 0.238], 0.011, brass, 0.011, 8);
      f.cable(
        [
          [0.9, 1.925, 0.238],
          [1.02, 1.83, 0.15],
          [0.9, 1.74, 0.09],
          [0.564, 1.566, 0.076],
          [0.24, 1.245, 0.0805],
          [-0.084, 0.924, 0.085],
          [-0.25, 0.775, 0.11],
          [-0.825, 0.825, 0.088],
          [-1.2, 0.868, 0.15],
          [-1.33, 0.78, 0.16],
          [GUIDE[0] + 0.016 + 0.058, GUIDE[1] + 0.05 + 0.03, 0.146],
        ],
        0.0065,
        graphite,
        96,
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
      if (p.baseId === "chain_1x") {
        // Four instanced meshes — outer plates, inner plates, rollers, pins —
        // share one part id so the chain stays a single selectable unit.
        const [major, minor] = travel.chain_1x;
        for (const mesh of buildChain({
          id: p.partId,
          z: CHAIN_Z,
          pitch: CHAIN_PITCH,
          circles: CHAIN_LOOP,
        }))
          units.push({ mesh, id: p.partId, major, minor, origin: [0, 0, 0] });
        continue;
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

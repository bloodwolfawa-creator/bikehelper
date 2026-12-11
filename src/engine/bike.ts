import { FRONT_X as front, REAR_X as rear, AXLE_Y as axle, TIRE as radius,
  BB as bb, SEAT as seat, HEAD as head, CROWN as crown, forkLeg, FORK_LENGTH,
  REAR_HALF_WIDTH, rearHalfWidthFor, CHAIN_Z, CHAIN_PITCH, pitchRadius, downTube } from "./frameDatums";
import { VariantBuilderRegistry } from "./variants";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import * as T from "three";
import {
  Fabricator,
  arcRing,
  discShape,
  palette,
  partMaterial,
  radial,
  roundedRect,
  tau,
  toothedShape,
  v,
} from "./geometry";
import { boneShape, buildChain, slotPath, stadiumShape } from "./chain";
import type { Sprocket } from "./chain";
import type { Vec3 } from "../data/schema";
import type { AssemblyPart } from "../data/assembly";
import { localBox, type AssetAdapter, type Unit } from "./sceneTypes";

const { alloy, steel, graphite, rubber, brass, bright } = palette;

const COGS = [51, 45, 38, 32, 28, 24, 21, 18, 15, 13, 11];
const RING_TEETH = 32,
  PULLEY_TEETH = 11;
/** The chain runs on the 51T cog, so that plane is the chain line. */

const cogZ = (i: number) => CHAIN_Z - 0.003 + i * 0.0085;
const R_COG = pitchRadius(COGS[0]),
  R_RING = pitchRadius(RING_TEETH),
  R_PULLEY = pitchRadius(PULLEY_TEETH);

/** Guide pulley sits clear below the largest cog's outer edge. */
export const GUIDE: [number, number] = [
  rear + Math.cos(-1.815) * (R_COG * 1.05 + 0.012 + R_PULLEY),
  axle + Math.sin(-1.815) * (R_COG * 1.05 + 0.012 + R_PULLEY),
];
/** Long-cage (SGS) pulley spacing, angled down and forward. */
export const TENSION: [number, number] = [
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
  const halfWidth = x === rear ? REAR_HALF_WIDTH : 0.14;
  f.ring([x, axle, 0], radius - 0.062, 0.034, graphite);
  f.rod([x, axle, -halfWidth], [x, axle, halfWidth], 0.038, steel);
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
function recipes(isCable: boolean, rearHalfWidth: number): Record<string, Recipe> {
  return {
    frame_main(f) {
      f.rod(bb, head, 0.088, alloy, 0.065);
      f.rod(seat, head, 0.053, alloy, 0.068);
      f.rod(bb, seat, 0.06, alloy);
      f.rod(crown, head, 0.079, graphite, 0.074);
      for (const s of [-1, 1]) {
        const dropout: Vec3 = [rear, axle, s * (rearHalfWidth + 0.021)];
        f.rod(bb, dropout, 0.041, alloy, 0.025);
        f.rod(seat, dropout, 0.033, alloy, 0.021);
      }
      f.rod([bb[0], bb[1], -0.08], [bb[0], bb[1], 0.08], 0.085, alloy);
    },
    headset_assembly(f) {
      for (const [x, y] of [
        head, crown,
      ])
        f.rod([x, y, 0], [x - 0.014, y + 0.035, 0], 0.079, steel);
    },
    stem(f) {
      f.rod([0.76, head[1] + 0.02, 0], [0.72, head[1] + 0.14, 0], 0.048, graphite);
      f.rod([0.72, head[1] + 0.14, 0], [0.89, head[1] + 0.19, 0], 0.044, graphite);
    },
    handlebar_grips(f) {
      for (const s of [-1, 1]) {
        f.cable(
          [
            [0.89, head[1] + 0.19, 0],
            [0.9, head[1] + 0.195, s * 0.18],
            [0.85, head[1] + 0.235, s * 0.44],
            [0.79, head[1] + 0.24, s * 0.6],
          ],
          0.024,
          steel,
        );
        f.rod([0.84, head[1] + 0.238, s * 0.45], [0.78, head[1] + 0.24, s * 0.64], 0.037, rubber);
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
      f.rod(forkLeg(-1, 0), forkLeg(1, 0), 0.06, graphite);
      for (const s of [-1, 1]) {
        f.rod(forkLeg(s, 0), forkLeg(s, 0.29), 0.035, steel);
        f.rod(forkLeg(s, 0.28), forkLeg(s, FORK_LENGTH), 0.054, graphite, 0.043);
        f.rod(forkLeg(s, 0.276), forkLeg(s, 0.3), 0.056, rubber);
      }
      const [x, y] = forkLeg(1, 0.33);
      f.cable([forkLeg(-1, 0.33), [x, y + 0.09, -0.09], [x, y + 0.12, 0],
        [x, y + 0.09, 0.09], forkLeg(1, 0.33)], 0.033, graphite);
    },
    brake_levers_hoses(f) {
      for (const s of [-1, 1]) {
        const p: Vec3 = [0.84, head[1] + 0.236, s * 0.425];
        f.box(p, [0.077, 0.054, 0.074], graphite);
        f.rod(p, [0.92, head[1] + 0.206, s * 0.56], 0.015, steel);
        if (isCable) {
          for (let i = 0; i < 3; i++)
            f.rod(
              [0.86 + i * 0.018, head[1] + 0.23, s * 0.4],
              [0.87 + i * 0.018, head[1] + 0.23, s * 0.4],
              0.017,
              brass,
            );
        } else f.box([0.87, head[1] + 0.266, s * 0.42], [0.075, 0.023, 0.059], steel);
        const end = s === 1 ? front : rear;
        f.cable(
          [
            p,
            [1.06, head[1] + 0.12, s * 0.3],
            [1.1, head[1] - 0.16, s * 0.17],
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
    wheel_front_rim_hub: (f) => wheel(f, front),
    wheel_rear_rim_hub: (f) => wheel(f, rear),
  };
}

/* --- Explodable sub-assemblies ---------------------------------------------
   The rear derailleur and the shifter are built as named, pivoted Groups so a
   future L2 explode bench only has to move the Groups — the recipes stay put.
   Every Group carries `userData.subPartId` and its own local pivot. */

type Assembly = (id: string, major: Vec3, minor: Vec3, rearHalfWidth: number) => Unit[];

function subAssembly(
  id: string,
  pivot: Vec3,
  material: T.MeshPhysicalMaterial,
  build: (f: Fabricator) => void,
  parent: Vec3 = [0, 0, 0],
) {
  const f = new Fabricator();
  build(f);
  const mesh = f.finish(id, material);
  mesh.geometry.translate(-pivot[0], -pivot[1], -pivot[2]);
  mesh.castShadow = mesh.receiveShadow = true;
  const group = new T.Group();
  group.name = id;
  group.userData.subPartId = id;
  // `pivot` is a world-space point; nested groups carry it relative to their parent.
  group.position.set(
    pivot[0] - parent[0],
    pivot[1] - parent[1],
    pivot[2] - parent[2],
  );
  group.add(mesh);
  return group;
}

function assemble(id: string, root: T.Group, major: Vec3, minor: Vec3): Unit {
  const materials = new Set<T.MeshStandardMaterial>();
  root.traverse((o) => {
    if (o instanceof T.Mesh) materials.add(o.material as T.MeshStandardMaterial);
  });
  return {
    mesh: root,
    materials: [...materials],
    box: localBox(root),
    id,
    major,
    minor,
    origin: [0, 0, 0],
  };
}

const LINK_OFF = 0.026; // half the spacing between the two parallelogram links
const LINK_HALF = 0.0145; // link half-width, and the radius of its pivot lobes
const LINK_DEPTH = 0.044; // link thickness along the pivot pins

/* Rear-derailleur geometry. The tuning benches read their read-outs from these
   same numbers, so a solved pose can never drift away from the mesh. */

/** The B axle: the hanger bolt the whole derailleur body turns about. It sits
 *  well behind the dropout, off the axle→guide-pulley line, so turning about it
 *  carries the guide pulley in and out of the cassette instead of along the
 *  tangent of the largest cog. */
export const RD_B: Vec3 = [rear - 0.1, 0.798, 0.215];
/** The P pivot the cage hangs from, just above the guide pulley. */
export const RD_P: Vec3 = [GUIDE[0] + 0.016, GUIDE[1] + 0.05, 0.126];
const RD_SPAN = Math.hypot(RD_P[0] - RD_B[0], RD_P[1] - RD_B[1]),
  RD_AX = (RD_P[0] - RD_B[0]) / RD_SPAN,
  RD_AY = (RD_P[1] - RD_B[1]) / RD_SPAN;
/** Across the links, in the plane the links swing in. */
export const RD_ACROSS = new T.Vector3(-RD_AY, RD_AX, 0);
export const rdArmZ = (t: number) =>
  RD_B[2] - 0.004 + t * (RD_P[2] + 0.006 - (RD_B[2] - 0.004));
/** A point on the linkage: `t` along the links from the B axle, `s` across them. */
export const rdAlong = (t: number, s: number, z = rdArmZ(t)): Vec3 => [
  RD_B[0] + RD_AX * RD_SPAN * t + s * LINK_OFF * RD_ACROSS.x,
  RD_B[1] + RD_AY * RD_SPAN * t + s * LINK_OFF * RD_ACROSS.y,
  z,
];
const RD_LINK = v(rdAlong(1, 0)).sub(v(rdAlong(0, 0)));
export const RD_LINK_LEN = RD_LINK.length();
export const RD_LINK_UP = RD_LINK.clone().normalize();
/** The four pivot pins are parallel; this is their outboard direction. */
export const RD_PIN_AXIS = new T.Vector3().crossVectors(RD_LINK_UP, RD_ACROSS).normalize();
/**
 * The axis a B-tension adjustment turns the body about, pointing inboard: a
 * right-handed turn by a positive angle is the way the B screw drives it,
 * swinging the cage back and opening the guide-pulley gap.
 */
export const RD_B_AXIS: Vec3 = [-RD_PIN_AXIS.x, -RD_PIN_AXIS.y, -RD_PIN_AXIS.z];
/** The B-tension screw's seat on the knuckle, and the way it points. */
export const RD_BT_DIR = new T.Vector3(-0.94, 0.34, 0).normalize();
export const RD_B_SCREW = v(RD_B)
  .addScaledVector(RD_PIN_AXIS, -0.008)
  .addScaledVector(RD_BT_DIR, 0.028);
/** The housing stop the shift cable's barrel adjuster screws into. */
export const RD_STOP = v(RD_B).add(new T.Vector3(0.049, -0.016, -0.043));
export const RD_STOP_DIR = new T.Vector3(0.816, 0.574, -0.065).normalize();
/** The chain plane of the largest cog, where both pulleys ride. */
export const RD_CHAIN_PLANE_Z = cogZ(0);
/** Tooth-tip radii the guide-pulley gap is measured between. */
export const RD_COG_TIP = R_COG * 1.05,
  RD_PULLEY_TIP = R_PULLEY * 1.06;
export const rdLift = (p: Vec3 | T.Vector3, d: number) =>
  v(p as Vec3).addScaledVector(RD_PIN_AXIS, d);

export function rearDerailleur(id: string, major: Vec3, minor: Vec3, rearHalfWidth = REAR_HALF_WIDTH): Unit[] {
  const [gx, gy] = GUIDE,
    [tx, ty] = TENSION;
  const B = RD_B,
    P = RD_P;
  const across = RD_ACROSS,
    pinAxis = RD_PIN_AXIS;
  const armZ = rdArmZ,
    along = rdAlong,
    lift = rdLift;
  const linkLen = RD_LINK_LEN,
    linkUp = RD_LINK_UP;
  const point = (p: T.Vector3): Vec3 => [p.x, p.y, p.z];

  const body = partMaterial("derailleurBody");
  const brightMetal = partMaterial("derailleurBody", {
    metalness: 0.72,
    roughness: 0.32,
  });
  const root = new T.Group();
  root.name = id;
  root.userData.subPartId = id;

  /* 1 — hanger_group: the frame dropout hook the derailleur threads into. */
  const hA: Vec3 = [rear, axle, rearHalfWidth + 0.015],
    hB: Vec3 = [B[0], B[1], 0.198];
  const hDelta = v(hB).sub(v(hA)),
    hLen = hDelta.length(),
    hUp = hDelta.clone().normalize(),
    hAxis = new T.Vector3(0, 0, 1).addScaledVector(hUp, -hUp.z).normalize(),
    hSide = new T.Vector3().crossVectors(hUp, hAxis).normalize(),
    hMid = v(hA).lerp(v(hB), 0.5);
  /** The B-tension screw pushes against this tab on the hanger. */
  const btDir = RD_BT_DIR,
    btBase = RD_B_SCREW.clone(),
    btTip = btBase.clone().addScaledVector(btDir, 0.038),
    tabPos = btTip.clone().addScaledVector(btDir, 0.007);
  root.add(
    subAssembly("hanger_group", hA, body, (f) => {
      f.prism(
        stadiumShape([0, -hLen / 2], 0.025, [0, hLen / 2], 0.021),
        0.012,
        hMid,
        hAxis,
        hUp,
        alloy,
        0.003,
      );
      // Web and stop tab: the hook the B-tension screw seats against.
      const web = v(hMid)
        .addScaledVector(hUp, hLen / 2 - 0.012)
        .lerp(tabPos, 0.5);
      f.prism(
        stadiumShape([-0.05, 0], 0.012, [0.05, 0], 0.012),
        0.011,
        web,
        hAxis,
        hSide,
        alloy,
        0.003,
      );
      f.prism(roundedRect(0.012, 0.03, 0.004), 0.017, tabPos, hAxis, hUp, alloy, 0.003);
      // B-axle boss the derailleur threads into.
      f.rod([B[0], B[1], 0.186], [B[0], B[1], 0.206], 0.019, steel, 0.019, 18);
      // Hanger fixing screw at the dropout.
      const s: Vec3 = [rear - 0.006, axle - 0.012, rearHalfWidth + 0.009];
      f.rod(s, [s[0], s[1], s[2] + 0.016], 0.0125, steel, 0.0125, 16);
      f.rod([s[0], s[1], s[2] + 0.014], [s[0], s[1], s[2] + 0.021], 0.0082, bright, 0.0082, 6);
    }),
  );

  /* 2 — b_knuckle_group: the mounting seat, B axle, B-tension screw and the
     cable housing stop with its barrel adjuster. */
  const stopDir = RD_STOP_DIR;
  const stop = RD_STOP;
  root.add(
    subAssembly("b_knuckle_group", B, body, (f) => {
      const carrier = lift(v(along(0, 0)), 0);
      f.prism(
        stadiumShape([-LINK_OFF, 0], 0.02, [LINK_OFF, 0], 0.02),
        LINK_DEPTH,
        carrier,
        pinAxis,
        linkUp,
        alloy,
        0.005,
      );
      // B-axle boss with a counterbored main mounting bolt.
      f.prism(discShape(0.021), 0.058, lift(B, 0), pinAxis, linkUp, alloy, 0.004);
      f.prism(
        discShape(0.0165, 0.0105),
        0.005,
        lift(B, 0.031),
        pinAxis,
        linkUp,
        steel,
        0.0012,
      );
      f.rod(point(lift(B, 0.028)), point(lift(B, 0.04)), 0.0105, bright, 0.0105, 6);
      // B-tension adjusting screw on the back face.
      f.rod(point(btBase), point(btBase.clone().addScaledVector(btDir, 0.014)), 0.0125, alloy, 0.0125, 16);
      f.rod(point(btBase.clone().addScaledVector(btDir, 0.012)), point(btTip), 0.0052, bright, 0.0052, 12);
      for (let i = 0; i < 4; i++) {
        const c = btBase.clone().addScaledVector(btDir, 0.018 + i * 0.0045);
        f.rod(point(c), point(c.clone().addScaledVector(btDir, 0.002)), 0.0068, bright, 0.0068, 12);
      }
      f.rod(point(btTip), point(btTip.clone().addScaledVector(btDir, 0.007)), 0.0085, bright, 0.0085, 6);
      // Housing stop arm, stop boss and the knurled barrel adjuster.
      f.beam(point(lift(B, -0.02)), point(stop), 0.016, 0.014, alloy, 0.003);
      f.rod(point(stop.clone().addScaledVector(stopDir, -0.014)), point(stop.clone().addScaledVector(stopDir, 0.012)), 0.0108, alloy, 0.0108, 14);
      f.rod(point(stop.clone().addScaledVector(stopDir, 0.012)), point(stop.clone().addScaledVector(stopDir, 0.038)), 0.0082, brass, 0.0082, 12);
      for (let i = 0; i < 3; i++) {
        const c = stop.clone().addScaledVector(stopDir, 0.016 + i * 0.007);
        f.rod(point(c), point(c.clone().addScaledVector(stopDir, 0.003)), 0.0098, brass, 0.0098, 12);
      }
    }),
  );

  /* 3 — parallelogram_group: two pocketed links, four pivot pins, the slanted
     return spring, the H / L limit screws and the cable anchor. */
  const wire = (t: number) =>
    v(stop).lerp(v([P[0] + 0.056, P[1] + 0.029, 0.152]), t);
  const anchor: Vec3 = [P[0] + 0.056, P[1] + 0.029, 0.152];
  const wireDir = v(anchor).sub(v(stop)).setZ(0).normalize();
  const anchorUp = new T.Vector3(wireDir.x, wireDir.y, 0);
  root.add(
    subAssembly("parallelogram_group", point(v(along(0.5, 0))), body, (f) => {
      for (const s of [-1, 1]) {
        const mid = v(along(0.5, s));
        const outline = stadiumShape(
          [0, linkLen / 2],
          LINK_HALF,
          [0, -linkLen / 2],
          LINK_HALF,
        );
        outline.holes.push(roundedRect(0.008, linkLen - 0.092, 0.004));
        f.prism(outline, LINK_DEPTH, mid, pinAxis, linkUp, alloy, 0.0045);
        // Core that floors the machined pocket on both faces.
        f.prism(
          stadiumShape(
            [0, linkLen / 2 - 0.003],
            LINK_HALF - 0.003,
            [0, -linkLen / 2 + 0.003],
            LINK_HALF - 0.003,
          ),
          LINK_DEPTH - 0.011,
          mid,
          pinAxis,
          linkUp,
          graphite,
        );
        // Pivot pins at both ends of each link.
        for (const t of [0, 1]) {
          const c = v(along(t, s));
          f.rod(point(lift(c, -0.027)), point(lift(c, 0.027)), 0.0088, bright, 0.0088, 16);
          f.rod(point(lift(c, 0.022)), point(lift(c, 0.0285)), 0.0118, bright, 0.0112, 16);
        }
      }
      // Slanted return spring wound between the links.
      const spring: Vec3[] = [],
        sA = v(along(0.12, 0)),
        sB = v(along(0.88, 0)),
        sAxis = sB.clone().sub(sA),
        sLen = sAxis.length(),
        sUp = new T.Vector3().crossVectors(sAxis.clone().normalize(), across).normalize();
      sAxis.normalize();
      for (let i = 0; i <= 84; i++) {
        const t = i / 84,
          a = t * tau * 7;
        spring.push(
          point(
            sA
              .clone()
              .addScaledVector(sAxis, sLen * t)
              .addScaledVector(across, 0.0085 * Math.cos(a))
              .addScaledVector(sUp, 0.0085 * Math.sin(a)),
          ),
        );
      }
      f.cable(spring, 0.0019, steel, 168);
      // H / L limit screws on a raised boss on the forward link.
      f.prism(
        roundedRect(0.024, 0.066, 0.005),
        0.009,
        lift(v(along(0.44, 1)), 0.0245),
        pinAxis,
        linkUp,
        alloy,
        0.002,
      );
      for (const t of [0.36, 0.52]) {
        const c = v(along(t, 1));
        f.rod(point(lift(c, 0.026)), point(lift(c, 0.05)), 0.0056, bright, 0.0056, 12);
        f.rod(point(lift(c, 0.05)), point(lift(c, 0.0565)), 0.0094, bright, 0.0094, 6);
        // Cross recess in the screw head.
        const head = point(lift(c, 0.0565));
        f.box(head, [0.012, 0.0022, 0.0016], graphite, Math.atan2(linkUp.y, linkUp.x) + Math.PI / 2);
        f.box(head, [0.0022, 0.012, 0.0016], graphite, Math.atan2(linkUp.y, linkUp.x) + Math.PI / 2);
      }
      // Cable anchor arm, pinch saddle, washer, bolt and the wire's end cap.
      f.beam(
        [P[0] + 0.02, P[1] + 0.012, 0.14],
        anchor,
        0.017,
        0.012,
        steel,
        0.003,
      );
      f.prism(
        roundedRect(0.024, 0.02, 0.004),
        0.007,
        v(anchor).add(new T.Vector3(0, 0, -0.0035)),
        new T.Vector3(0, 0, 1),
        anchorUp,
        steel,
        0.0015,
      );
      f.cable(
        [point(stop), point(wire(0.55)), anchor, point(v(anchor).addScaledVector(anchorUp, 0.016))],
        0.0028,
        bright,
        24,
      );
      f.prism(
        roundedRect(0.016, 0.011, 0.003),
        0.002,
        v(anchor).add(new T.Vector3(0, 0, 0.0075)),
        new T.Vector3(0, 0, 1),
        anchorUp,
        bright,
        0.0006,
      );
      f.rod(
        [anchor[0], anchor[1], anchor[2] + 0.006],
        [anchor[0], anchor[1], anchor[2] + 0.016],
        0.0066,
        bright,
        0.0066,
        6,
      );
      f.rod(
        point(v(anchor).addScaledVector(anchorUp, 0.016)),
        point(v(anchor).addScaledVector(anchorUp, 0.024)),
        0.0044,
        bright,
        0.0044,
        10,
      );
    }),
  );

  /* 4 — p_knuckle_clutch_group: the damper housing, clutch lever and lock cap. */
  root.add(
    subAssembly("p_knuckle_clutch_group", P, body, (f) => {
      f.prism(discShape(0.031), 0.054, v(P).setZ(0.128), new T.Vector3(0, 0, 1), new T.Vector3(0, 1, 0), alloy, 0.005);
      f.prism(
        stadiumShape([0, 0], 0.029, [-0.03, -0.027], 0.021),
        0.04,
        v(P).setZ(0.125),
        new T.Vector3(0, 0, 1),
        new T.Vector3(0, 1, 0),
        alloy,
        0.004,
      );
      // Anti-slip ridges on the damper cover.
      for (let i = 0; i < 3; i++)
        f.prism(
          roundedRect(0.03, 0.004, 0.0015),
          0.006,
          v(P)
            .add(new T.Vector3(-0.024 - i * 0.004, -0.02 - i * 0.006, 0))
            .setZ(0.146),
          new T.Vector3(0, 0, 1),
          new T.Vector3(0.74, 0.67, 0),
          graphite,
          0.001,
        );
      // Clutch lever with a knurled thumb pad.
      const lever = v(P).add(new T.Vector3(-0.05, 0.02, 0)).setZ(0.148);
      f.prism(
        roundedRect(0.014, 0.052, 0.004),
        0.011,
        lever,
        new T.Vector3(0, 0, 1),
        new T.Vector3(0.9, 0.44, 0),
        bright,
        0.0025,
      );
      f.prism(
        roundedRect(0.022, 0.02, 0.005),
        0.014,
        lever.add(new T.Vector3(-0.022, 0.011, 0)),
        new T.Vector3(0, 0, 1),
        new T.Vector3(0.9, 0.44, 0),
        bright,
        0.003,
      );
      // Centre lock cap and its bolt.
      f.prism(discShape(0.014), 0.006, v(P).setZ(0.158), new T.Vector3(0, 0, 1), new T.Vector3(0, 1, 0), steel, 0.0015);
      f.ring([P[0], P[1], 0.157], 0.016, 0.0022, graphite, 40);
      f.bolt([P[0], P[1], 0.163], 0.008, 0.006, bright);
    }),
  );

  /* 5 — cage_and_pulleys_group: the waisted inner plate, the skeletonised
     outer plate, the chain tab, and both pulleys as their own sub-groups. */
  const mid: Vec3 = [(gx + tx) / 2, (gy + ty) / 2, CHAIN_Z],
    cageAngle = Math.atan2(ty - gy, tx - gx),
    cageSpan = Math.hypot(tx - gx, ty - gy);
  const cageAxis = new T.Vector3(Math.cos(cageAngle), Math.sin(cageAngle), 0),
    cageSide = new T.Vector3(-cageAxis.y, cageAxis.x, 0);
  const cage = subAssembly("cage_and_pulleys_group", mid, body, (f) => {
    f.plate(
      boneShape(cageSpan, 0.036, 0.027),
      0.005,
      [mid[0], mid[1], CHAIN_Z - 0.012],
      graphite,
      cageAngle,
      0.0014,
    );
    const outer = boneShape(cageSpan, 0.036, 0.027);
    outer.holes.push(slotPath(cageSpan - 0.1, 0.011));
    for (const s of [-1, 1]) {
      const hole = new T.Path();
      hole.absarc((s * cageSpan) / 2, 0, 0.021, 0, tau, true);
      outer.holes.push(hole);
    }
    f.plate(outer, 0.005, [mid[0], mid[1], CHAIN_Z + 0.011], bright, cageAngle, 0.0014);
    // Chain tab between the pulleys, clear of the chain's S-path.
    const tab = v(mid).addScaledVector(cageSide, 0.022);
    f.prism(
      roundedRect(0.016, 0.009, 0.003),
      0.012,
      tab.setZ(CHAIN_Z - 0.006),
      new T.Vector3(0, 0, 1),
      cageAxis,
      bright,
      0.002,
    );
    // Cage stop pin and the arm that carries the cage from the P-knuckle.
    f.rod([P[0], P[1], CHAIN_Z + 0.012], [P[0], P[1], 0.104], 0.0115, steel, 0.0115, 16);
    f.plate(
      stadiumShape([gx, gy], 0.032, [P[0], P[1]], 0.024),
      0.008,
      [0, 0, CHAIN_Z + 0.019],
      alloy,
      0,
      0.002,
    );
  });
  for (const [name, x, y] of [
    ["guide_pulley_group", gx, gy],
    ["tension_pulley_group", tx, ty],
  ] as const) {
    const pivot: Vec3 = [x, y, CHAIN_Z - 0.003];
    cage.add(
      subAssembly(name, [x, y, CHAIN_Z], brightMetal, (f) => {
        f.prism(
          toothedShape(R_PULLEY * 1.06, PULLEY_TEETH, 0.3),
          0.007,
          v(pivot),
          new T.Vector3(0, 0, 1),
          new T.Vector3(0, 1, 0),
          steel,
          0.0012,
        );
        // Dust-bearing cap and the centre hex fixing bolt.
        f.prism(
          discShape(0.0185, 0.005),
          0.004,
          v(pivot).setZ(CHAIN_Z + 0.0085),
          new T.Vector3(0, 0, 1),
          new T.Vector3(0, 1, 0),
          bright,
          0.001,
        );
        f.rod([x, y, CHAIN_Z - 0.011], [x, y, CHAIN_Z + 0.011], 0.0125, graphite, 0.0125, 16);
        f.bolt([x, y, CHAIN_Z + 0.0145], 0.0095, 0.007, bright);
      }, mid),
    );
  }
  root.add(cage);

  return [assemble(id, root, major, minor)];
}

/** The derailleur's housing stop, shared with the shifter's cable run. */
export function shifterCable(id: string, major: Vec3, minor: Vec3): Unit[] {
  /** The handlebar centre-line between the stem and the grip. */
  const bar = (t: number): Vec3 => [
    0.9 - 0.05 * t,
    head[1] + 0.195 + 0.04 * t,
    0.18 + 0.26 * t,
  ];
  const barDir = v(bar(1)).sub(v(bar(0))).normalize();
  const barUp = new T.Vector3(0, 1, 0)
    .addScaledVector(barDir, -barDir.y)
    .normalize();
  const barFwd = new T.Vector3().crossVectors(barUp, barDir).normalize();
  const at = (t: number, fwd = 0, up = 0, along = 0) =>
    v(bar(t))
      .addScaledVector(barFwd, fwd)
      .addScaledVector(barUp, up)
      .addScaledVector(barDir, along);
  const point = (p: T.Vector3): Vec3 => [p.x, p.y, p.z];

  const body = partMaterial("derailleurBody");
  const brightMetal = partMaterial("derailleurBody", {
    metalness: 0.72,
    roughness: 0.32,
  });
  const root = new T.Group();
  root.name = id;
  root.userData.subPartId = id;

  /* 1 — shifter_clamp_group: an open alloy clamp with its side lock bolt. */
  const clampT = 0.4;
  root.add(
    subAssembly("shifter_clamp_group", bar(clampT), brightMetal, (f) => {
      f.prism(
        arcRing(0.0335, 0.0245, 0.95, 0),
        0.022,
        at(clampT),
        barDir,
        barUp,
        alloy,
        0.002,
      );
      for (const s of [-1, 1])
        f.prism(
          roundedRect(0.02, 0.014, 0.003),
          0.022,
          at(clampT, 0.031, s * 0.022),
          barDir,
          barUp,
          alloy,
          0.002,
        );
      f.rod(
        point(at(clampT, 0.031, -0.032)),
        point(at(clampT, 0.031, 0.03)),
        0.0046,
        bright,
        0.0046,
        6,
      );
      f.rod(
        point(at(clampT, 0.031, 0.028)),
        point(at(clampT, 0.031, 0.035)),
        0.0078,
        bright,
        0.0078,
        6,
      );
    }),
  );

  /* 2 — shifter_body_group: the chamfered shell and the gear indicator. */
  const bodyT = 0.58;
  root.add(
    subAssembly("shifter_body_group", bar(bodyT), body, (f) => {
      f.prism(
        stadiumShape([0, 0], 0.031, [0.016, -0.05], 0.022),
        0.058,
        at(bodyT),
        barDir,
        barUp,
        graphite,
        0.005,
      );
      f.prism(
        roundedRect(0.024, 0.024, 0.005),
        0.022,
        at(bodyT, 0.02, -0.03, -0.032),
        barDir,
        barUp,
        graphite,
        0.003,
      );
      // Gear indicator window: bezel, dial, fine scale and pointer.
      const wN = barFwd
        .clone()
        .multiplyScalar(-0.667)
        .addScaledVector(barUp, 0.741)
        .normalize();
      const wC = at(bodyT).addScaledVector(wN, 0.0305);
      f.prism(roundedRect(0.017, 0.038, 0.004), 0.005, wC, wN, barDir, graphite, 0.0012);
      f.prism(roundedRect(0.011, 0.032, 0.0025), 0.0055, wC, wN, barDir, bright, 0.0008);
      for (let i = 0; i < 11; i++)
        f.prism(
          roundedRect(0.0052, 0.0011, 0.0004),
          0.0012,
          wC
            .clone()
            .addScaledVector(wN, 0.0031)
            .addScaledVector(barDir, -0.0135 + i * 0.0027),
          wN,
          barDir,
          graphite,
        );
      f.prism(
        roundedRect(0.0092, 0.0034, 0.001),
        0.0018,
        wC.clone().addScaledVector(wN, 0.0033).addScaledVector(barDir, 0.004),
        wN,
        barDir,
        rubber,
      );
    }),
  );

  /* 3 — shifter_thumb_lever_group: the long thumb pull lever (up-shift). */
  const thumb = [
    at(bodyT, -0.016, -0.05),
    at(bodyT, -0.05, -0.078, 0.004),
    at(bodyT, -0.078, -0.07, 0.012),
  ];
  root.add(
    subAssembly(
      "shifter_thumb_lever_group",
      point(thumb[0]),
      brightMetal,
      (f) => {
        f.cable(thumb.map(point), 0.0078, alloy, 28);
        f.prism(
          roundedRect(0.024, 0.021, 0.005),
          0.011,
          thumb[2],
          barDir,
          barUp,
          alloy,
          0.003,
        );
        for (let i = -1; i <= 1; i++)
          f.prism(
            roundedRect(0.018, 0.0026, 0.001),
            0.0125,
            thumb[2].clone().addScaledVector(barUp, i * 0.0055),
            barDir,
            barUp,
            rubber,
            0.0005,
          );
      },
    ),
  );

  /* 4 — shifter_release_lever_group: the short index release lever (down-shift). */
  const release = [
    at(bodyT, 0.018, -0.05, -0.012),
    at(bodyT, 0.04, -0.066, -0.012),
    at(bodyT, 0.052, -0.06, -0.008),
  ];
  root.add(
    subAssembly(
      "shifter_release_lever_group",
      point(release[0]),
      brightMetal,
      (f) => {
        f.cable(release.map(point), 0.0066, alloy, 24);
        f.prism(
          roundedRect(0.018, 0.016, 0.004),
          0.009,
          release[2],
          barDir,
          barUp,
          alloy,
          0.0025,
        );
        for (let i = -1; i <= 1; i++)
          f.prism(
            roundedRect(0.014, 0.0024, 0.0008),
            0.0105,
            release[2].clone().addScaledVector(barUp, i * 0.0045),
            barDir,
            barUp,
            rubber,
            0.0004,
          );
      },
    ),
  );

  /* 5 — shifter_barrel_cable_group: the knurled barrel adjuster and the run of
     housing, via the down-tube stops, into the derailleur's own stop. */
  const cableDir = new T.Vector3(0.12, -0.095, -0.088).normalize();
  const barrelA = at(bodyT, 0.024, -0.03, -0.03);
  const barrelB = barrelA.clone().addScaledVector(cableDir, 0.034);
  const housingEnd = RD_STOP.clone().addScaledVector(RD_STOP_DIR, 0.038);
  root.add(
    subAssembly(
      "shifter_barrel_cable_group",
      point(barrelA),
      brightMetal,
      (f) => {
        f.rod(point(barrelA), point(barrelB), 0.0085, brass, 0.0085, 12);
        for (let i = 0; i < 4; i++) {
          const c = barrelA.clone().addScaledVector(cableDir, 0.005 + i * 0.0072);
          f.rod(
            point(c),
            point(c.clone().addScaledVector(cableDir, 0.0034)),
            0.0106,
            brass,
            0.0106,
            12,
          );
        }
        f.cable(
          [
            point(barrelB),
            [1.02, head[1] + 0.05, 0.15],
            [0.9, head[1] - 0.04, 0.09],
            downTube(0.8, 0.08), downTube(0.5, 0.086), downTube(0.2, 0.093), downTube(0.05, 0.098),
            [-0.825, 0.825, 0.096],
            [-1.2, 0.868, 0.15],
            point(housingEnd),
          ],
          0.007,
          graphite,
          112,
        );
      },
    ),
  );

  return [assemble(id, root, major, minor)];
}

// The whole-bike view moves each assembly as one piece. Bake its static
// pivots into geometry once while retaining each distinct surface material.
function batchAssembly(unit: Unit) {
  const root = unit.mesh;
  root.updateMatrixWorld(true);
  const batches = new Map<T.Material, T.BufferGeometry[]>();
  root.traverse(child => {
    if (!(child instanceof T.Mesh)) return;
    const group = batches.get(child.material) ?? [];
    group.push(child.geometry.applyMatrix4(child.matrixWorld));
    batches.set(child.material, group);
  });
  root.clear();
  for (const [material, geometries] of batches) {
    const merged = mergeGeometries(geometries)!;
    const mesh = new T.Mesh(merged, material);
    mesh.receiveShadow = true;
    root.add(mesh);
    geometries.forEach(g => g.dispose());
  }
  return unit;
}
const assemblies: Record<string, Assembly> = {
  rear_derailleur: rearDerailleur,
  shifter_cable: shifterCable,
};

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
    const rearHalfWidth = rearHalfWidthFor(parts[0]?.geometryHints);
    const build = recipes(
      parts.some((p) => p.partId === "brake_levers_mechanical"),
      rearHalfWidth,
    );
    const units: Unit[] = [];
    for (const p of parts) {
      const variant = p.variantId && VariantBuilderRegistry[p.variantId]?.(p, parts);
      if (variant) {
        units.push(...variant);
        continue;
      }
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
          materials: [mesh.material],
          box: mesh.geometry.boundingBox!,
          id: p.partId,
          major,
          minor,
          origin: pivot ?? [0, 0, 0],
          spin: !!pivot,
        });
      }
      const assembly = assemblies[p.baseId];
      if (assembly) {
        units.push(
          ...assembly(p.partId, travel[p.baseId][0], travel[p.baseId][1], rearHalfWidth).map(batchAssembly),
        );
        continue;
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
          units.push({
            mesh,
            materials: [mesh.material],
            box: mesh.geometry.boundingBox!,
            id: p.partId,
            major,
            minor,
            origin: [0, 0, 0],
          });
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

import * as T from "three";
import {
  Fabricator,
  discShape,
  palette,
  partMaterial,
  roundedRect,
  toothedShape,
} from "../geometry";
import { buildChain, stadiumShape, type Sprocket } from "../chain";
import type { AssemblyPart } from "../../data/assembly";
import type { Vec3 } from "../../data/schema";
import type { Unit } from "../sceneTypes";
import type { VariantBuilder } from "./types";
import {
  AXLE_Y,
  BB,
  CHAIN_PITCH,
  CHAIN_Z,
  REAR_X, rearHalfWidthFor,

  pitchRadius,
} from "../frameDatums";
import { chainringTeeth } from "./drivetrainFront";

const { alloy, steel, graphite, bright } = palette;

/** Shimano CS-M6100 12s, largest cog first: ten to fifty-one teeth. */
const COGS_12S = [51, 45, 39, 33, 28, 24, 21, 18, 16, 14, 12, 10];
/** The seven largest cogs are riveted to a carrier; the rest are loose. */
const CARRIER_COUNT = 7;
const PULLEY_TEETH = 11;
const SINGLE_COG = 18;
/** Cog centres, matching the 11s stack's 3.8 mm pitch. */
const cogZ = (i: number) => CHAIN_Z - 0.003 + i * 0.0085;

const TRAVEL: Record<string, [Vec3, Vec3]> = {
  cassette_12s: [
    [-0.64, -0.3, 0],
    [0, 0, 0.49],
  ],
  chain_12s: [
    [0, 0, 0.46],
    [0, 0, 0],
  ],
  chain_1x: [
    [0, 0, 0.46],
    [0, 0, 0],
  ],
  single_speed_cog: [
    [-0.64, -0.3, 0],
    [0, 0, 0.49],
  ],
  chain_tensioner: [
    [-0.22, -0.27, 0.34],
    [0, 0, 0],
  ],
};

function bake(id: string, f: Fabricator, material: T.MeshPhysicalMaterial): Unit {
  const mesh = f.finish(id, material);
  return {
    mesh,
    materials: [mesh.material],
    box: mesh.geometry.boundingBox!,
    id,
    major: TRAVEL[id][0],
    minor: TRAVEL[id][1],
    origin: [0, 0, 0],
  };
}

function chainUnits(id: string, circles: Sprocket[]): Unit[] {
  return buildChain({
    id,
    z: CHAIN_Z,
    pitch: CHAIN_PITCH,
    circles,
  }).map((mesh) => ({
    mesh,
    materials: [mesh.material],
    box: mesh.geometry.boundingBox!,
    id,
    major: TRAVEL[id][0],
    minor: TRAVEL[id][1],
    origin: [0, 0, 0] as Vec3,
  }));
}

/* --- Chain routes ----------------------------------------------------------- */
/**
 * The derailleur's cage is positioned by the largest cog, so the 12s stack
 * reuses the 11s route exactly: same 51T cog, same pulley centres.
 */
function gearedLoop(assembly: readonly AssemblyPart[]): Sprocket[] {
  const cog = pitchRadius(COGS_12S[0]),
    pulley = pitchRadius(PULLEY_TEETH),
    guide: [number, number] = [
      REAR_X + Math.cos(-1.815) * (cog * 1.05 + 0.012 + pulley),
      AXLE_Y + Math.sin(-1.815) * (cog * 1.05 + 0.012 + pulley),
    ],
    tension: [number, number] = [
      guide[0] + 0.19 * Math.cos(-0.9076),
      guide[1] + 0.19 * Math.sin(-0.9076),
    ];
  return [
    { c: [REAR_X, AXLE_Y], r: cog, dir: -1 },
    { c: [BB[0], BB[1]], r: pitchRadius(chainringTeeth(assembly)), dir: -1 },
    { c: tension, r: pulley, dir: -1 },
    { c: guide, r: pulley, dir: 1 },
  ];
}

/** Cog → chainring → tensioner pulley → cog: no derailleur, so no S-bend. */
function singleSpeedLoop(assembly: readonly AssemblyPart[]): Sprocket[] {
  return [
    { c: [REAR_X, AXLE_Y], r: pitchRadius(SINGLE_COG), dir: -1 },
    { c: [BB[0], BB[1]], r: pitchRadius(chainringTeeth(assembly)), dir: -1 },
    { c: TENSIONER_PULLEY, r: pitchRadius(PULLEY_TEETH), dir: -1 },
  ];
}

/* --- 12-speed 10-51T cassette ----------------------------------------------- */
function cassette12s(id: string): Unit {
  const f = new Fabricator();
  for (let i = 0; i < COGS_12S.length; i++) {
    const teeth = COGS_12S[i];
    f.gear(
      [REAR_X, AXLE_Y, cogZ(i)],
      pitchRadius(teeth) * 1.05,
      teeth,
      i < CARRIER_COUNT ? steel : alloy,
      0.006,
      0.45,
    );
  }
  // Carrier drum the seven largest cogs are riveted to.
  f.rod(
    [REAR_X, AXLE_Y, cogZ(0)],
    [REAR_X, AXLE_Y, cogZ(CARRIER_COUNT - 1)],
    0.052,
    graphite,
    0.044,
    20,
  );
  // Micro Spline freehub body, then the lockring that clamps the stack.
  f.rod(
    [REAR_X, AXLE_Y, 0.08],
    [REAR_X, AXLE_Y, cogZ(COGS_12S.length - 1) + 0.003],
    0.0185,
    bright,
    0.0185,
    23,
  );
  f.rod(
    [REAR_X, AXLE_Y, cogZ(COGS_12S.length - 1) + 0.003],
    [REAR_X, AXLE_Y, cogZ(COGS_12S.length - 1) + 0.013],
    0.03,
    bright,
    0.03,
    12,
  );
  return bake(id, f, partMaterial("blackOxideSteel"));
}

/* --- Single-speed cog, spacers and lockring --------------------------------- */
function singleSpeedCog(id: string): Unit {
  const f = new Fabricator();
  const z = CHAIN_Z;
  // Freehub body, inboard spacer, the cog, an outboard spacer and the lockring.
  f.rod([REAR_X, AXLE_Y, z - 0.008], [REAR_X, AXLE_Y, z + 0.022], 0.021, alloy, 0.021, 20);
  f.rod([REAR_X, AXLE_Y, z - 0.008], [REAR_X, AXLE_Y, z - 0.004], 0.03, graphite, 0.03, 20);
  f.gear(
    [REAR_X, AXLE_Y, z - 0.0035],
    pitchRadius(SINGLE_COG) * 1.05,
    SINGLE_COG,
    steel,
    0.007,
    0.45,
  );
  f.rod([REAR_X, AXLE_Y, z + 0.004], [REAR_X, AXLE_Y, z + 0.014], 0.03, graphite, 0.03, 20);
  f.rod([REAR_X, AXLE_Y, z + 0.014], [REAR_X, AXLE_Y, z + 0.022], 0.027, bright, 0.027, 12);
  return bake(id, f, partMaterial("blackOxideSteel"));
}

/* --- Chain tensioner -------------------------------------------------------- */
/** Hanger bolt the tensioner pivots on, and the pulley it pushes the chain with. */
const TENSIONER_PIVOT: [number, number] = [-1.33, 0.8];
const TENSIONER_PULLEY: [number, number] = [-1.22, 0.64];
const TENSIONER_ANGLE = Math.atan2(
  TENSIONER_PULLEY[1] - TENSIONER_PIVOT[1],
  TENSIONER_PULLEY[0] - TENSIONER_PIVOT[0],
);
const TENSIONER_DIR: [number, number] = [
  Math.cos(TENSIONER_ANGLE),
  Math.sin(TENSIONER_ANGLE),
];
/** Cage plates straddle the chain, so they sit either side of the chain line. */
const CAGE_Z_IN = CHAIN_Z - 0.011;
const CAGE_Z_OUT = CHAIN_Z + 0.011;

function chainTensioner(id: string, rearHalfWidth: number): Unit {
  const f = new Fabricator();
  const [px, py] = TENSIONER_PIVOT,
    [tx, ty] = TENSIONER_PULLEY;

  // Derailleur hanger under the dropout, carrying the tensioner's pivot bolt.
  f.beam([REAR_X, AXLE_Y, rearHalfWidth], [px, py, 0.132], 0.034, 0.008, alloy, 0.002);
  f.bolt([REAR_X, AXLE_Y, rearHalfWidth + 0.006], 0.012, 0.008, bright);

  // Main body, swinging on the hanger bolt.
  f.plate(
    stadiumShape([0, 0], 0.027, [0.058, 0], 0.02),
    0.014,
    [px, py, 0.103],
    alloy,
    TENSIONER_ANGLE,
    0.003,
  );
  f.rod([px, py, 0.092], [px, py, 0.142], 0.0085, bright, 0.0085, 6);
  f.bolt([px, py, 0.139], 0.014, 0.007, bright);

  // Torsion spring coiled round the pivot between the body and the hanger.
  for (let i = 0; i < 5; i++)
    f.ring([px, py, 0.1125 + i * 0.0034], 0.0175, 0.0021, steel, 24);
  const leg = (angle: number, reach: number, z: number, colour: string) => {
    const a: Vec3 = [
      px + 0.0175 * Math.cos(angle),
      py + 0.0175 * Math.sin(angle),
      z,
    ];
    const b: Vec3 = [
      px + reach * Math.cos(angle),
      py + reach * Math.sin(angle),
      z,
    ];
    f.rod(a, b, 0.0021, colour, 0.0021, 6);
  };
  leg(TENSIONER_ANGLE + 1.25, 0.052, 0.119, steel);
  leg(TENSIONER_ANGLE + Math.PI, 0.036, 0.119, steel);

  // Arm carrying the pulley cage.
  f.bar(
    [px + 0.045 * TENSIONER_DIR[0], py + 0.045 * TENSIONER_DIR[1], 0.104],
    [tx, ty, 0.101],
    0.018,
    0.007,
    steel,
  );

  // Pulley cage: two plates either side of the chain, joined by a spacer.
  for (const z of [CAGE_Z_IN, CAGE_Z_OUT])
    f.plate(
      roundedRect(0.066, 0.056, 0.018),
      0.003,
      [tx, ty, z],
      alloy,
      TENSIONER_ANGLE,
      0.001,
    );
  f.rod([tx + 0.026, ty, CAGE_Z_IN], [tx + 0.026, ty, CAGE_Z_OUT], 0.0045, steel, 0.0045, 8);

  // 11T pulley on its own bolt, with a dust cap on the outboard face.
  f.plate(
    toothedShape(pitchRadius(PULLEY_TEETH) * 1.06, PULLEY_TEETH, 0.3),
    0.007,
    [tx, ty, CHAIN_Z],
    steel,
    0,
    0.001,
  );
  f.plate(discShape(0.0185, 0.005), 0.004, [tx, ty, CHAIN_Z + 0.0085], bright, 0, 0.001);
  f.rod([tx, ty, CHAIN_Z - 0.011], [tx, ty, CHAIN_Z + 0.014], 0.0125, graphite, 0.0125, 16);
  f.bolt([tx, ty, 0.1015], 0.0095, 0.007, bright);

  return bake(id, f, partMaterial("derailleurBody"));
}

export const cassette12sBuilder: VariantBuilder = (part, assembly) => {
  if (part.partId === "cassette_12s") return [cassette12s(part.partId)];
  if (part.partId === "chain_12s")
    return chainUnits(part.partId, gearedLoop(assembly));
  // The derailleur and the right shifter are unchanged by a wider cassette.
  return undefined;
};

export const singleSpeedBuilder: VariantBuilder = (part, assembly) => {
  if (part.partId === "single_speed_cog") return [singleSpeedCog(part.partId)];
  if (part.partId === "chain_tensioner") return [chainTensioner(part.partId, rearHalfWidthFor(part.geometryHints))];
  if (part.partId === "chain_1x")
    return chainUnits(part.partId, singleSpeedLoop(assembly));
  return undefined;
};

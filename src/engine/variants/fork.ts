import { Fabricator, palette } from "../geometry";
import type { AssemblyPart } from "../../data/assembly";
import type { Vec3 } from "../../data/schema";
import type { Unit } from "../sceneTypes";
import type { VariantBuilder } from "./types";

const { steel, graphite, rubber } = palette;
/** Satin carbon: darker than the anodized graphite the base fork is baked in. */
const carbon = "#1c2128";

/* The fork mount is frozen by the frame: the crown sits where the head tube
   ends and both legs have to reach the front axle, so every fork variant is
   laid out along the same crown-to-axle axis as the base recipe. */
const CROWN: Vec3 = [0.89, 1.56, 0];
const AXLE: Vec3 = [1.32, 0.87, 0];
const CROWN_Z = 0.11;
const AXLE_Z = 0.12;
const LENGTH = Math.hypot(AXLE[0] - CROWN[0], AXLE[1] - CROWN[1]);
const UNIT_X = (AXLE[0] - CROWN[0]) / LENGTH;
const UNIT_Y = (AXLE[1] - CROWN[1]) / LENGTH;
/** A point on one leg, measured down the leg from the crown. */
const leg = (side: number, t: number): Vec3 => [
  CROWN[0] + UNIT_X * t,
  CROWN[1] + UNIT_Y * t,
  side * (CROWN_Z + ((AXLE_Z - CROWN_Z) * t) / LENGTH),
];
/** The base air fork exposes 120 mm of stanchion over 0.289 of leg. */
const EXPOSED_120 = 0.289;
const TRAVEL: [Vec3, Vec3] = [
  [0.31, -0.22, 0],
  [0, 0, 0],
];

function unit(part: AssemblyPart, f: Fabricator): Unit[] {
  const mesh = f.finish(part.partId);
  return [
    {
      mesh,
      materials: [mesh.material],
      box: mesh.geometry.boundingBox!,
      id: part.partId,
      major: TRAVEL[0],
      minor: TRAVEL[1],
      origin: [0, 0, 0],
    },
  ];
}

/** Coil fork: a spring instead of an air spring, so the crown carries a black
    preload knob on the spring side and a lockout knob on the damper side —
    and no air valve anywhere. 100 mm of travel leaves less stanchion showing
    than the 120 mm air fork, so the lowers reach further up the leg. */
export const coilFork: VariantBuilder = (part) => {
  if (part.partId !== "fork_coil") return undefined;
  const f = new Fabricator();
  const exposed = (EXPOSED_120 * 100) / 120;
  f.rod([CROWN[0], CROWN[1], -CROWN_Z], [CROWN[0], CROWN[1], CROWN_Z], 0.06, graphite);
  for (const side of [-1, 1]) {
    f.rod(leg(side, 0), leg(side, exposed), 0.035, steel);
    f.rod(leg(side, exposed), leg(side, LENGTH), 0.054, graphite, 0.043);
    f.rod(leg(side, exposed - 0.004), leg(side, exposed + 0.02), 0.057, rubber);
    // Knob on top of each crown leg: taller preload on the spring side,
    // flatter lockout on the damper side.
    const tall = side < 0 ? 0.05 : 0.03;
    f.rod(leg(side, -0.02), leg(side, -0.02 - tall), 0.045, rubber, 0.04, 12);
    f.rod(leg(side, -0.02 - tall), leg(side, -0.03 - tall), 0.014, steel);
  }
  const foot = leg(-1, exposed + 0.055);
  f.cable(
    [
      foot,
      [foot[0] - 0.045, foot[1] + 0.105, -0.09],
      [foot[0] - 0.06, foot[1] + 0.13, 0],
      [foot[0] - 0.045, foot[1] + 0.105, 0.09],
      [foot[0], foot[1], -foot[2]],
    ],
    0.033,
    graphite,
  );
  return unit(part, f);
};

/** Rigid carbon fork: one moulded piece, straight tapered blades, no arch,
    no dust seals and nothing to adjust. The crown is a hoop that flows from
    blade to blade, and the blades end in steel thru-axle dropouts. */
export const rigidCarbonFork: VariantBuilder = (part) => {
  if (part.partId !== "fork_rigid_carbon") return undefined;
  const f = new Fabricator();
  f.cable(
    [
      leg(-1, 0.12),
      leg(-1, 0.02),
      [CROWN[0] - 0.006, CROWN[1] + 0.026, -0.07],
      [CROWN[0] - 0.006, CROWN[1] + 0.032, 0],
      [CROWN[0] - 0.006, CROWN[1] + 0.026, 0.07],
      leg(1, 0.02),
      leg(1, 0.12),
    ],
    0.058,
    carbon,
    48,
  );
  for (const side of [-1, 1]) {
    f.rod(leg(side, 0.1), leg(side, LENGTH), 0.055, carbon, 0.032, 16);
    f.rod(
      [AXLE[0], AXLE[1], side * 0.1],
      [AXLE[0], AXLE[1], side * 0.135],
      0.036,
      steel,
    );
  }
  return unit(part, f);
};

export const forkVariants: Record<string, VariantBuilder> = {
  coil_fork_100mm: coilFork,
  rigid_carbon_fork: rigidCarbonFork,
};

import { Fabricator, palette, radial, tau } from "../geometry";
import type { AssemblyPart } from "../../data/assembly";
import type { Vec3 } from "../../data/schema";
import type { Unit } from "../sceneTypes";
import type { VariantBuilder } from "./types";

const { alloy, steel, graphite, rubber, brass } = palette;

const FRONT = 1.32;
const REAR = -1.35;
const AXLE = 0.87;
/** Base 29" layout: the tire torus sits on this major radius, 0.058 thick. */
const TIRE = 0.82;
const TIRE_TUBE = 0.058;
const RIM = TIRE - 0.062;
const RIM_TUBE = 0.034;
/** ETRTO bead seat diameter of a 27.5" rim over a 29" rim. */
const BEAD_RATIO = 584 / 622;

function unit(
  part: AssemblyPart,
  f: Fabricator,
  major: Vec3,
  minor: Vec3,
  pivot?: Vec3,
): Unit[] {
  const mesh = f.finish(part.partId);
  if (pivot) mesh.geometry.translate(-pivot[0], -pivot[1], -pivot[2]);
  return [
    {
      mesh,
      materials: [mesh.material],
      box: mesh.geometry.boundingBox!,
      id: part.partId,
      major,
      minor,
      origin: pivot ?? [0, 0, 0],
      spin: !!pivot,
    },
  ];
}

/** Quick release: a skewer through the hollow axle, an eccentric cam and
    lever on the non-drive side, a spring and adjusting nut on the drive side.
    Both ends sit outboard of the dropouts, which is what tells a QR wheel
    apart from a thru-axle one at a glance. */
function quickRelease(
  f: Fabricator,
  x: number,
  dropout: number,
  lever: [number, number],
) {
  f.rod(
    [x, AXLE, -(dropout + 0.05)],
    [x, AXLE, dropout + 0.032],
    0.011,
    steel,
  );
  f.rod([x, AXLE, -dropout], [x, AXLE, -(dropout + 0.045)], 0.03, graphite);
  f.oval([x, AXLE, -(dropout + 0.022)], [0.036, 0.036, 0.022], steel);
  f.bar(
    [x, AXLE, -(dropout + 0.022)],
    [x + lever[0], AXLE + lever[1], -(dropout + 0.022)],
    0.026,
    0.012,
    steel,
  );
  f.rod([x, AXLE, dropout - 0.02], [x, AXLE, dropout + 0.004], 0.02, alloy);
  f.rod(
    [x, AXLE, dropout + 0.004],
    [x, AXLE, dropout + 0.03],
    0.028,
    steel,
    0.024,
    12,
  );
}

/** 27.5" wheel on a 24-hole rim: 12 spokes a side, quick release, and a
    rim sized by the bead seat ratio so the tyre keeps its section height. */
function wheel275(
  f: Fabricator,
  x: number,
  dropout: number,
  lever: [number, number],
) {
  const rim = RIM * BEAD_RATIO;
  f.ring([x, AXLE, 0], rim, RIM_TUBE, graphite);
  f.rod([x, AXLE, -0.095], [x, AXLE, 0.095], 0.038, steel);
  for (const side of [-1, 1]) {
    f.rod([x, AXLE, side * 0.07], [x, AXLE, side * 0.08], 0.075, graphite);
    for (let i = 0; i < 12; i++) {
      const a = (tau * i) / 12 + side * 0.045;
      f.rod(
        radial(x, AXLE, side * 0.08, 0.065, a + side * (i % 2 ? 0.56 : -0.56)),
        radial(x, AXLE, 0, rim - 0.004, a),
        0.0058,
        steel,
        undefined,
        5,
      );
    }
  }
  quickRelease(f, x, dropout, lever);
}

function tire275(f: Fabricator, x: number, scale: number) {
  const major = (TIRE + TIRE_TUBE) * scale - TIRE_TUBE;
  const rim = RIM * BEAD_RATIO;
  f.ring([x, AXLE, 0], major, TIRE_TUBE, rubber, 96);
  for (let i = 0; i < 80; i++) {
    const a = (i * tau) / 80;
    for (const side of [-1, 1])
      f.box(
        radial(x, AXLE, side * 0.033, major + 0.044, a + side * 0.012),
        [0.027, 0.038, 0.035],
        graphite,
        a,
      );
  }
  f.rod([x, AXLE + rim - 0.068, 0], [x, AXLE + rim - 0.008, 0], 0.009, brass);
}

/** Tubeless tyre: a wider, taller tread with a centre row and shoulder knobs
    that stand proud of the casing, and a metal Presta valve locked to the rim
    with a knurled nut. */
function tireTubeless(f: Fabricator, x: number) {
  f.ring([x, AXLE, 0], TIRE, TIRE_TUBE, rubber, 96);
  for (let i = 0; i < 80; i++) {
    const a = (i * tau) / 80;
    f.box(radial(x, AXLE, 0, TIRE + 0.058, a), [0.024, 0.04, 0.03], graphite, a);
    for (const side of [-1, 1]) {
      f.box(
        radial(x, AXLE, side * 0.033, TIRE + 0.046, a + side * 0.012),
        [0.027, 0.038, 0.035],
        graphite,
        a,
      );
      f.box(
        radial(x, AXLE, side * 0.052, TIRE + 0.036, a + side * 0.03),
        [0.022, 0.042, 0.026],
        graphite,
        a,
      );
    }
  }
  const rim = RIM;
  f.rod([x, AXLE + rim - 0.078, 0], [x, AXLE + rim - 0.008, 0], 0.008, graphite);
  f.rod(
    [x, AXLE + rim - 0.054, 0],
    [x, AXLE + rim - 0.036, 0],
    0.02,
    steel,
    0.02,
    12,
  );
  f.rod([x, AXLE + rim - 0.094, 0], [x, AXLE + rim - 0.078, 0], 0.011, rubber);
}

const WHEELS: Record<
  string,
  { x: number; major: Vec3; dropout: number; lever: [number, number] }
> = {
  wheel_front_275_qr: { x: FRONT, major: [0.65, -0.32, 0], dropout: 0.163, lever: [-0.125, -0.035] },
  wheel_rear_275_qr: { x: REAR, major: [-0.64, -0.3, 0], dropout: 0.135, lever: [0.097, 0.101] },
};

export const wheelset275Qr: VariantBuilder = (part) => {
  const scale = part.geometryHints?.wheelRadiusScale ?? 1;
  if (part.partId in WHEELS) {
    const wheel = WHEELS[part.partId];
    const f = new Fabricator();
    wheel275(f, wheel.x, wheel.dropout, wheel.lever);
    return unit(part, f, wheel.major, [0, 0, 0], [wheel.x, AXLE, 0]);
  }
  if (part.partId === "tires_tubes") {
    const front = new Fabricator();
    tire275(front, FRONT, scale);
    const rear = new Fabricator();
    tire275(rear, REAR, scale);
    return [
      ...unit(part, front, [0.65, -0.32, 0], [0, 0, 0.76], [FRONT, AXLE, 0]),
      ...unit(part, rear, [-0.64, -0.3, 0], [0, 0, 0.76], [REAR, AXLE, 0]),
    ];
  }
  return undefined;
};

export const wheelsetTubeless: VariantBuilder = (part) => {
  if (part.partId !== "tires_tubeless") return undefined;
  const front = new Fabricator();
  tireTubeless(front, FRONT);
  const rear = new Fabricator();
  tireTubeless(rear, REAR);
  return [
    ...unit(part, front, [0.65, -0.32, 0], [0, 0, 0.76], [FRONT, AXLE, 0]),
    ...unit(part, rear, [-0.64, -0.3, 0], [0, 0, 0.76], [REAR, AXLE, 0]),
  ];
};

export const wheelsetVariants: Record<string, VariantBuilder> = {
  wheelset_275_qr_tube: wheelset275Qr,
  wheelset_29_boost_ta_tubeless: wheelsetTubeless,
};

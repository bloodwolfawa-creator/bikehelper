import * as T from "three";
import { Fabricator, palette, partMaterial } from "../geometry";
import { stadiumShape } from "../chain";
import type { Vec3 } from "../../data/schema";
import type { Unit } from "../sceneTypes";
import type { VariantBuilder } from "./types";
import { AXLE_Y, BB, REAR_X } from "./drivetrainFront";

const { alloy, steel, graphite, bright, brass } = palette;

/* --- Frame datums -----------------------------------------------------------
   Mirrored from bike.ts, which cannot be imported here without closing a
   cycle through the variant registry. */
const SEAT: Vec3 = [-0.62, 1.63, 0];
const HEAD: Vec3 = [0.78, 1.78, 0];
const CROWN: Vec3 = [0.9, 1.55, 0];

/* --- Four-bar pivots --------------------------------------------------------
   Horst link: the chainstay pivots on the seat tube and on the dropout, the
   seatstay pivots on the dropout and on the rocker, and the rocker pivots on
   the seat tube and drives the shock. Pivots stay within the cassette's bore
   so nothing cuts through the cogs. */
const MAIN: [number, number] = [-0.36, 0.79];
const HORST: [number, number] = [-1.32, 0.84];
const STAY_LOW: [number, number] = [-1.335, 0.9];
const STAY_TOP: [number, number] = [-0.74, 1.16];
const ROCKER: [number, number] = [-0.47, 1.2];
const SHOCK_REAR: [number, number] = [-0.31, 1.05];
const AXLE: [number, number] = [REAR_X, AXLE_Y];

/** Chainstay and seatstay planes, clear of the chain's 0.081–0.091 band. */
const CHAINSTAY_Z = 0.108;
const HORST_Z = 0.092;
const STAY_Z = 0.112;
const ROCKER_Z = 0.085;

/* --- Shock mount ------------------------------------------------------------ */
const downDir = new T.Vector3(HEAD[0] - BB[0], HEAD[1] - BB[1], 0).normalize();
const downUp = new T.Vector3(-downDir.y, downDir.x, 0);
/** Distance along the down tube to the shock's forward mount. */
const MOUNT_S = 0.64;
const MOUNT_REACH = 0.088 - 0.023 * (MOUNT_S / 1.5203) + 0.042;
const SHOCK_FRONT: [number, number] = [
  BB[0] + MOUNT_S * downDir.x + MOUNT_REACH * downUp.x,
  BB[1] + MOUNT_S * downDir.y + MOUNT_REACH * downUp.y,
];
const TAB_BASE: [number, number] = [
  BB[0] + MOUNT_S * downDir.x + 0.066 * downUp.x,
  BB[1] + MOUNT_S * downDir.y + 0.066 * downUp.y,
];

const TRAVEL: Record<string, [Vec3, Vec3]> = {
  frame_full_sus: [
    [0, 0, 0],
    [0, 0, 0],
  ],
  rear_shock: [
    [0, 0, 0.36],
    [0, 0.24, 0],
  ],
};

/** The convex hull of three equal circles: the rocker plate's outline. */
function roundedTriangle(pts: [number, number][], r: number): T.Shape {
  const n = pts.length,
    normals = pts.map((p, i) => {
      const q = pts[(i + 1) % n],
        dx = q[0] - p[0],
        dy = q[1] - p[1],
        len = Math.hypot(dx, dy);
      return [dy / len, -dx / len] as [number, number];
    }),
    shape = new T.Shape();
  for (let i = 0; i < n; i++) {
    const p = pts[i],
      nIn = normals[(i + n - 1) % n],
      nOut = normals[i],
      start = [p[0] + r * nIn[0], p[1] + r * nIn[1]];
    if (i === 0) shape.moveTo(start[0], start[1]);
    else shape.lineTo(start[0], start[1]);
    shape.absarc(p[0], p[1], r, Math.atan2(nIn[1], nIn[0]), Math.atan2(nOut[1], nOut[0]), false);
  }
  shape.closePath();
  return shape;
}

function unit(id: string, mesh: T.Mesh<T.BufferGeometry, T.MeshPhysicalMaterial>): Unit {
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

/** The same microsurface grain the hardtail's frame carries. */
function brush(material: T.MeshPhysicalMaterial) {
  material.onBeforeCompile = (shader) => {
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

/* --- Full-suspension frame -------------------------------------------------- */
function frameFullSus(id: string): Unit {
  const f = new Fabricator();
  // Front triangle, unchanged from the hardtail.
  f.rod(BB, HEAD, 0.088, alloy, 0.065);
  f.rod(SEAT, HEAD, 0.053, alloy, 0.068);
  f.rod(BB, SEAT, 0.06, alloy);
  f.rod(CROWN, HEAD, 0.079, graphite, 0.074);
  f.rod([BB[0], BB[1], -0.08], [BB[0], BB[1], 0.08], 0.085, alloy);

  const rockerPlate = roundedTriangle([ROCKER, STAY_TOP, SHOCK_REAR], 0.021);
  for (const s of [-1, 1]) {
    // Chainstay: main pivot to Horst pivot.
    f.rod(
      [MAIN[0], MAIN[1], s * CHAINSTAY_Z],
      [HORST[0], HORST[1], s * HORST_Z],
      0.036,
      alloy,
      0.017,
    );
    // Seatstay: dropout pivot up to the rocker.
    f.rod(
      [STAY_LOW[0], STAY_LOW[1], s * STAY_Z],
      [STAY_TOP[0], STAY_TOP[1], s * STAY_Z],
      0.014,
      alloy,
      0.018,
    );
    // Dropout: Horst pivot, axle and seatstay pivot on one plate.
    f.plate(stadiumShape(HORST, 0.018, AXLE, 0.024), 0.012, [0, 0, s * STAY_Z], alloy, 0, 0.003);
    f.plate(stadiumShape(AXLE, 0.024, STAY_LOW, 0.016), 0.012, [0, 0, s * STAY_Z], alloy, 0, 0.003);
    f.bolt([AXLE[0], AXLE[1], s * 0.124], 0.014, 0.008, bright);
    // Horst and seatstay pivot bolts, short so they never cross the cassette.
    f.rod([HORST[0], HORST[1], s * 0.08], [HORST[0], HORST[1], s * 0.126], 0.011, bright, 0.011, 6);
    f.rod(
      [STAY_LOW[0], STAY_LOW[1], s * 0.098],
      [STAY_LOW[0], STAY_LOW[1], s * 0.126],
      0.009,
      bright,
      0.009,
      6,
    );
    // Rocker side plate and the spacer that carries the seatstay off it.
    f.plate(rockerPlate, 0.012, [0, 0, s * ROCKER_Z], alloy, 0, 0.003);
    f.bolt([ROCKER[0], ROCKER[1], s * 0.098], 0.015, 0.007, bright);
    f.bolt([SHOCK_REAR[0], SHOCK_REAR[1], s * 0.098], 0.013, 0.007, bright);
    // Clevis tabs on the down tube holding the shock's forward eye.
    f.beam(
      [TAB_BASE[0], TAB_BASE[1], s * 0.024],
      [SHOCK_FRONT[0], SHOCK_FRONT[1], s * 0.024],
      0.034,
      0.012,
      alloy,
      0.003,
    );
  }

  // Main pivot through the seat tube, with its hardware either side.
  f.rod([MAIN[0], MAIN[1], -0.118], [MAIN[0], MAIN[1], 0.118], 0.019, steel, 0.019, 16);
  for (const s of [-1, 1]) f.bolt([MAIN[0], MAIN[1], s * 0.146], 0.017, 0.007, bright);
  // Rocker pivot through the seat tube.
  f.rod([ROCKER[0], ROCKER[1], -0.1], [ROCKER[0], ROCKER[1], 0.1], 0.016, steel, 0.016, 16);
  // Seatstay bridge and the shock's rear bolt, both spanning the rocker's width.
  f.rod([STAY_TOP[0], STAY_TOP[1], -0.13], [STAY_TOP[0], STAY_TOP[1], 0.13], 0.011, steel, 0.011, 12);
  for (const s of [-1, 1]) f.bolt([STAY_TOP[0], STAY_TOP[1], s * 0.134], 0.013, 0.006, bright);
  f.rod(
    [SHOCK_REAR[0], SHOCK_REAR[1], -0.1],
    [SHOCK_REAR[0], SHOCK_REAR[1], 0.1],
    0.011,
    bright,
    0.011,
    6,
  );
  // Forward shock bolt through the clevis.
  f.rod(
    [SHOCK_FRONT[0], SHOCK_FRONT[1], -0.036],
    [SHOCK_FRONT[0], SHOCK_FRONT[1], 0.036],
    0.009,
    bright,
    0.009,
    6,
  );

  const material = partMaterial("frameSatinTitanium");
  brush(material);
  return unit(id, f.finish(id, material));
}

/* --- Air shock -------------------------------------------------------------- */
function rearShock(id: string): Unit[] {
  const body = new Fabricator(),
    shaft = new Fabricator();
  const a = new T.Vector3(SHOCK_REAR[0], SHOCK_REAR[1], 0),
    b = new T.Vector3(SHOCK_FRONT[0], SHOCK_FRONT[1], 0),
    axis = b.clone().sub(a),
    length = axis.length();
  axis.normalize();
  const side = new T.Vector3(-axis.y, axis.x, 0);
  /** A point `t` of the way along the shock, `perp` off its axis. */
  const at = (t: number, perp = 0, z = 0): Vec3 => [
    a.x + axis.x * length * t + side.x * perp,
    a.y + axis.y * length * t + side.y * perp,
    z,
  ];

  // Rear eyelet on the rocker's bolt, and the neck that carries the shaft.
  body.rod([a.x, a.y, -0.015], [a.x, a.y, 0.015], 0.021, alloy, 0.021, 16);
  body.rod(at(0), at(0.11), 0.017, alloy, 0.015, 14);
  // Polished damper shaft sliding into the air can.
  shaft.rod(at(0.08), at(0.42), 0.0125, steel, 0.0125, 16);
  // Air can: a sealing cap, then the sleeve itself.
  body.rod(at(0.385), at(0.415), 0.045, alloy, 0.045, 20);
  body.rod(at(0.41), at(0.88), 0.042, graphite, 0.042, 20);
  // Forward eyelet on the frame's clevis.
  body.rod(at(0.86), at(1), 0.03, graphite, 0.019, 14);
  body.rod([b.x, b.y, -0.015], [b.x, b.y, 0.015], 0.021, alloy, 0.021, 16);
  // Rebound adjuster, air valve and compression lever on the can.
  body.rod(at(0.52, 0.036), at(0.52, 0.056), 0.008, bright, 0.008, 12);
  body.rod(at(0.8, 0.036), at(0.8, 0.054), 0.007, brass, 0.007, 10);
  body.bar(at(0.87, 0.04), at(0.87, 0.064), 0.018, 0.006, alloy);

  return [
    unit(id, body.finish(id, partMaterial("derailleurBody"))),
    unit(id, shaft.finish(id, partMaterial("chromeStanchion"))),
  ];
}

export const fullSusBuilder: VariantBuilder = (part) => {
  if (part.partId === "frame_full_sus") return [frameFullSus(part.partId)];
  if (part.partId === "rear_shock") return rearShock(part.partId);
  return undefined;
};

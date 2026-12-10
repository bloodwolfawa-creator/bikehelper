import { Fabricator, palette, tau } from "../geometry";
import type { AssemblyPart } from "../../data/assembly";
import type { Vec3 } from "../../data/schema";
import type { Unit } from "../sceneTypes";
import type { VariantBuilder } from "./types";

const { alloy, steel, graphite, rubber, brass } = palette;

/* The seat tube top and the saddle clamp are frozen by the frame and the
   saddle, so the post runs along the same axis as the base recipe. */
const SEAT: Vec3 = [-0.62, 1.63, 0];
const TOP: Vec3 = [-0.75, 1.965, 0];
const LENGTH = Math.hypot(TOP[0] - SEAT[0], TOP[1] - SEAT[1]);
const UNIT_X = (TOP[0] - SEAT[0]) / LENGTH;
const UNIT_Y = (TOP[1] - SEAT[1]) / LENGTH;
/** A point on the post axis, measured up from the seat tube top. */
const along = (t: number): Vec3 => [
  SEAT[0] + UNIT_X * t,
  SEAT[1] + UNIT_Y * t,
  0,
];
/** Where the housing enters the seat tube: a quarter of the way up it. */
const PORT: Vec3 = [-0.38, 0.94, 0];
const SEAT_TUBE_RADIUS = 0.06;

function unit(part: AssemblyPart, f: Fabricator, major: Vec3, minor: Vec3): Unit[] {
  const mesh = f.finish(part.partId);
  return [
    {
      mesh,
      materials: [mesh.material],
      box: mesh.geometry.boundingBox!,
      id: part.partId,
      major,
      minor,
      origin: [0, 0, 0],
    },
  ];
}

/** Internal-routed dropper post: a fixed outer tube, an anodized inner tube
    that telescopes out of it, a travel scale ring at the junction and the
    port the housing enters the seat tube through. */
export const dropperPost: VariantBuilder = (part) => {
  if (part.partId !== "seatpost_dropper") return undefined;
  const f = new Fabricator();
  f.rod(SEAT, along(0.041), 0.061, brass);
  f.rod(SEAT, along(0.16), 0.036, graphite);
  f.rod(along(0.145), along(0.166), 0.0405, steel);
  for (let i = 0; i < 12; i++) {
    const a = (i * tau) / 12;
    const p = along(0.1555);
    // The scale ring runs around the post axis, so its ticks sit in the plane
    // perpendicular to it: one axis in the frame plane, the other along Z.
    f.box(
      [
        p[0] - UNIT_Y * Math.cos(a) * 0.0405,
        p[1] + UNIT_X * Math.cos(a) * 0.0405,
        Math.sin(a) * 0.0405,
      ],
      [0.005, 0.005, 0.005],
      graphite,
    );
  }
  f.rod(along(0.16), along(0.352), 0.03, alloy);
  const head = along(0.352);
  f.rod([head[0], head[1], -0.032], [head[0], head[1], 0.032], 0.02, graphite);
  f.rod(
    [PORT[0], PORT[1], -SEAT_TUBE_RADIUS + 0.004],
    [PORT[0], PORT[1], -SEAT_TUBE_RADIUS - 0.018],
    0.016,
    steel,
  );
  f.rod(
    [PORT[0], PORT[1], -SEAT_TUBE_RADIUS - 0.01],
    [PORT[0], PORT[1], -SEAT_TUBE_RADIUS - 0.026],
    0.021,
    rubber,
  );
  return unit(
    part,
    f,
    [-0.13, 0.35, 0],
    [0, 0, 0],
  );
};

/** The remote: a thumb paddle clamped under the left side of the bar, and the
    housing that runs from it down the left of the head tube and the down
    tube into the seat tube port. */
export const dropperRemote: VariantBuilder = (part) => {
  if (part.partId !== "dropper_remote") return undefined;
  const f = new Fabricator();
  const bar: Vec3 = [0.877, 1.9935, -0.3];
  const barDir: Vec3 = [-0.1886, 0.1509, -0.9808];
  const onBar = (t: number): Vec3 => [
    bar[0] + barDir[0] * t,
    bar[1] + barDir[1] * t,
    bar[2] + barDir[2] * t,
  ];
  f.rod(onBar(-0.018), onBar(0.018), 0.032, graphite);
  f.box([0.905, 1.955, -0.3], [0.05, 0.036, 0.044], graphite);
  f.bar([0.925, 1.94, -0.3], [0.985, 1.912, -0.312], 0.03, 0.012, alloy);
  f.rod([0.877, 1.972, -0.268], [0.862, 1.958, -0.238], 0.012, steel);
  // Down tube: bb [-0.3, 0.71] to head [0.78, 1.78], tapering 0.088 -> 0.065.
  const downTube = (t: number): Vec3 => [
    -0.3 + 1.08 * t,
    0.71 + 1.07 * t,
    -(0.088 - 0.023 * t) - 0.012,
  ];
  f.cable(
    [
      [0.862, 1.958, -0.238],
      [0.8, 1.93, -0.15],
      [0.74, 1.86, -0.1],
      downTube(0.93),
      downTube(0.82),
      downTube(0.7),
      downTube(0.58),
      downTube(0.47),
      downTube(0.35),
      downTube(0.24),
      downTube(0.16),
      [-0.23, 0.878, -0.098],
      [-0.32, 0.9, -0.092],
      [PORT[0], PORT[1], -SEAT_TUBE_RADIUS - 0.024],
    ],
    0.008,
    rubber,
    96,
  );
  return unit(
    part,
    f,
    [0, 0, 0],
    [0.25, 0.68, 0],
  );
};

export const seatpostVariants: Record<string, VariantBuilder> = {
  dropper_post_internal: (part, assembly) =>
    dropperPost(part, assembly) ?? dropperRemote(part, assembly),
};

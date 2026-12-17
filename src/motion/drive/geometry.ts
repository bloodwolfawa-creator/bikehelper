import { ROAD_RINGS } from "../../data/road";
import { ROAD_CLAMP_RISE, roadKit } from "../../engine/variants/drivetrainRoad";
import { InstancedMesh, Matrix4, Vector3 } from "three";
import { BB, CHAIN_Z, SEAT, controlSeat, REAR_X, AXLE_Y, CHAIN_PITCH, pitchRadius } from "../../engine/frameDatums";
import { GUIDE, TENSION, RD_B, RD_B_AXIS, RD_P, RD_PIN_AXIS, rdAlong } from "../../engine/bike";
import { pinPositions, type Sprocket } from "../../engine/chain";
import type { Unit } from "../../engine/sceneTypes";
import type { Interaction } from "../../v4/foundation/contracts";
import { tolerance } from "../../v4/foundation/head";
import { FRONT, REAR, PULLEY } from "./solve";
import type { XY } from "./loop";

type XYZ = readonly number[];
export interface Joint {
  id: string; partId: string; parent: string;
  origin: XYZ; pivot: XYZ; axis: XYZ;
}

/** Structural subset of the drive module’s buildDrive(). Never retain or edit its meshes. */
export interface DriveGeometry {
  config: string;
  quick?: boolean;
  road?: boolean;
  roadCassette?: number;
  frame: Interaction;
  joints: readonly Joint[];
  mounts: Readonly<Record<string, XYZ>>;
  chainPlane: number;
  units: readonly Unit[];
}

export const cage = "cage_and_pulleys_group";
export const upper = "guide_pulley_group";
export const lower = "tension_pulley_group";
export const singleWheel = "drive.single.pulley";
const rd = "rear_derailleur";
const Z = [0, 0, 1];
const eq = (a: XYZ | undefined, b: XYZ) =>
  !!a && a.length === b.length && a.every((x, i) => Math.abs(x - b[i]) <= tolerance);

const profiles = {
  default_11s_1x: [32, 11], front_2x: [36, 11], rear_12s: [32, 12],
  front_2x_rear_12s: [36, 12], single_speed: [32, 1],
} as const;

export function circles(ring: number, teeth: number, cog: XY, tension: XY, guide?: XY): Sprocket[] {
  const route: Sprocket[] = [
    { c: cog, r: pitchRadius(teeth), dir: -1 },
    { c: [BB[0], BB[1]], r: pitchRadius(ring), dir: -1 },
    { c: tension, r: pitchRadius(PULLEY), dir: -1 },
  ];
  if (guide) route.push({ c: guide, r: pitchRadius(PULLEY), dir: 1 });
  return route;
}

function verifyInstances(units: readonly Unit[], id: string, pins: XY[], z: number) {
  const meshes = units.filter(u => u.id === id).map(u => u.mesh);
  if (meshes.length !== 4) return "chain-layout";
  const m = new Matrix4();
  for (const [k, mesh] of meshes.entries()) {
    if (!(mesh instanceof InstancedMesh) || mesh.count !== pins.length) return "pin-count";
    for (let i = 0; i < pins.length; i++) {
      mesh.getMatrixAt(i, m);
      // B0 order: two outer plates for each odd link, two inner for each
      // even link, then one roller and one pin at every solved position.
      const j = k < 2 ? i - i % 2 + 1 - k : i;
      const [x, y] = pins[j], [u, v] = pins[(j + 1) % pins.length];
      const [a, b, h] = m.elements.slice(12, 15);
      if (k < 2) {
        if (!eq([a, b], [(x + u) / 2, (y + v) / 2]) || !((i % 2 ? -1 : 1) * (h - z) > 0))
          return "plate-rest";
      } else if (!eq([a, b, h], [x, y, z])) return "pin-rest";
    }
  }
  return null;
}

/** Compile once per acquired lease. A passing rest loop must actually fit
 * that lease, even if a different chain uses the same whole-bike part ID. */
export function inspect(g: DriveGeometry) {
  const fail = (reason: string) => ({ ok: false, reason } as const);
  if (!Object.hasOwn(profiles, g.config)) return fail("unknown-kit");
  const [defaultRing, speeds] = profiles[g.config as keyof typeof profiles];
  const road = !!g.road;
  if (road && (g.config !== "front_2x_rear_12s" || g.quick)) return fail("road-kit");
  const ring = road ? ROAD_RINGS[0] : defaultRing;
  const kit = road ? roadKit(g.roadCassette) : undefined;
  const guide = kit?.guide ?? GUIDE, tension = kit?.tension ?? TENSION;
  const single = speeds === 1;
  const crank = defaultRing === 36 ? "crankset_2x" : "crankset_1x";
  const front = defaultRing === 36 ? "crankset_2x_36_26t" : FRONT;
  const rear = single ? "single_speed_kit" : speeds === 12 ? "cassette_12s_10_51t_rd" : REAR;
  const cog = single ? "single_speed_cog" : speeds === 12 ? "cassette_12s" : "cassette";
  const chain = speeds === 12 ? "chain_12s" : "chain_1x";
  const carrier = single ? "chain_tensioner" : rd;
  const plane = g.chainPlane;
  if (!eq([plane], [CHAIN_Z])) return fail("chain-plane");

  const joints = new Map(g.joints.map(j => [j.id, j]));
  if (joints.size !== g.joints.length) return fail("duplicate-joint");
  const match = (id: string, host: string, parent: string, pivot: XYZ, axis = Z) => {
    const j = joints.get(id);
    return j?.partId === host && j.parent === parent && eq(j.pivot, pivot) && eq(j.axis, axis);
  };
  const wheels = single ? [singleWheel] : [upper, lower];
  const parent = single ? "drive.single.arm" : cage;
  const support = joints.get(parent);
  if (!support || support.partId !== carrier || support.parent !== carrier) return fail("missing-support");
  if (single) {
    if (!match("drive.single.fixed", carrier, carrier, support.pivot)
      || !eq(support.origin, support.pivot) || !eq(support.axis, Z)) return fail("single-arm");
  } else {
    // A1.1 stores the cage origin at its midpoint and the swing pivot at P.
    // The four-bar exposes the pin axis; the tuner's swing is about RD_ACROSS.
    if (!match("b_knuckle_group", rd, rd, RD_B, RD_B_AXIS)
      || !match("drive.mount", rd, "b_knuckle_group", RD_B, RD_PIN_AXIS.toArray())
      || !match("drive.mount.bolt", rd, "drive.mount",
        RD_PIN_AXIS.clone().multiplyScalar(.031).add(new Vector3(...RD_B)).toArray(), RD_PIN_AXIS.toArray())
      || !match("parallelogram_group", rd, rd, rdAlong(.5, 0), RD_PIN_AXIS.toArray())
      || !match("p_knuckle_clutch_group", rd, rd, RD_P)
      || !match(cage, rd, rd, RD_P) || !eq(support.origin,
        [(guide[0] + tension[0]) / 2, (guide[1] + tension[1]) / 2, plane]))
      return fail("linkage-datum");
    for (const id of ["b_knuckle_group", "p_knuckle_clutch_group", "parallelogram_group"]) {
      const j = joints.get(id)!;
      if (!eq(j.origin, j.pivot)) return fail("joint-origin");
    }
    const clamp = controlSeat("shifter_cable");
    if (!eq(g.mounts.shifter_cable, clamp) || !eq(joints.get("shifter_clamp_group")?.pivot, clamp))
      return fail("right-mount");
    if (defaultRing === 36) {
      const fd = new Vector3(...BB).addScaledVector(new Vector3(...SEAT).sub(new Vector3(...BB)).normalize(), .254+(road?ROAD_CLAMP_RISE:0));
      if (!eq(g.mounts.front_derailleur, fd.toArray()) ||
        !eq(g.mounts.shifter_left_cable, controlSeat("shifter_left_cable"))) return fail("front-mount");
    }
  }
  for (const id of wheels) {
    const xy = single ? [-1.22, .64] : id === upper ? guide : tension;
    const p = [...xy, plane], sign = single ? -1 : 1;
    if (!match(id, carrier, parent, p) || !match(id + ".hub", carrier, parent, p)
      || !match(id + ".bolt", carrier, parent, [...xy, plane + sign * .0175], [0, 0, sign]))
      return fail("pulley-or-fastener");
    for (const name of [id, id + ".hub", id + ".bolt"]) {
      const j = joints.get(name)!;
      if (!eq(j.origin.map((x, k) => x + support.origin[k]), j.pivot)) return fail("pulley-origin");
    }
  }
  const cogs = g.joints.filter(j => j.partId === cog && j.id.startsWith("drive.cog."))
    .map(j => ({ teeth: Number(j.id.slice(10)), centre: j.pivot, id: j.id }))
    .sort((a, b) => a.centre[2] - b.centre[2]);
  const station = (i:number) => !g.quick && speeds===11 && ring===32 && i===1 ? .011 : i * (g.quick ? .007 : .0085);
  if (cogs.length !== speeds || cogs[0].teeth !== (single ? 18 : kit ? kit.cogs[0] : 51) ||
    cogs.some(({ id, centre, teeth }, i) => !Number.isInteger(teeth) || teeth <= 0 || (kit && kit.cogs[i]!==teeth)
      || !match(id, cog, cog, [REAR_X, AXLE_Y, plane + station(i)])
      || !eq(joints.get(id)!.origin, centre))) return fail("cog-centres");
  const xy = (id: string) => joints.get(id)!.pivot.slice(0, 2) as XY;
  const path = circles(ring, cogs[0].teeth, xy(cogs[0].id),
    xy(single ? singleWheel : lower), single ? undefined : xy(upper));
  const pins = pinPositions(path, CHAIN_PITCH);
  const reason = verifyInstances(g.units, chain, pins, plane);
  if (reason) return fail(reason);
  const ids = new Set(["frame_main", "bottom_bracket", crank, "pedals", chain, cog, carrier,
    ...Object.keys(g.mounts), ...joints.keys()]);
  const expected = new Map(g.frame.anchors.filter(a => ids.has(a.partId)).map(a => [a.partId, structuredClone(a)]));
  const fixed = (id: string, parent: string, centre: XYZ, variant: string) => {
    const p = expected.get(id);
    return p?.parentId === parent && p.variantId === variant && eq(p.axisLocal, Z)
      && eq(p.pivotLocal, [0, 0, 0]) && eq(p.world, new Matrix4().makeTranslation(
        centre[0], centre[1], centre[2]).elements);
  };
  if (!fixed(crank, "bottom_bracket", BB, front) || !fixed("pedals", crank, BB, front)
    || !fixed("bottom_bracket", "frame_main", BB, front)
    || !fixed(chain, "frame_main", [BB[0], BB[1], plane], rear)
    || !fixed(cog, "frame_main", [REAR_X, AXLE_Y, plane], rear)
    || expected.get(carrier)?.variantId !== rear || expected.get(carrier)?.parentId !== "frame_main"
    || !eq(expected.get(carrier)?.axisLocal, single ? Z : RD_B_AXIS)
    || !eq(expected.get(carrier)?.world.slice(12,15), single ? support.pivot : RD_B)
    || Object.keys(g.mounts).some(id => !expected.has(id))) return fail("primary-datum");

  function accepts(frame: Interaction) {
    const parts = new Map(frame.anchors.map(p => [p.partId, p]));
    return [...expected].every(([id, a]) => {
      const p = parts.get(id);
      if (id === "frame_main") return !!p;
      const host = p?.parentId && parts.get(p.parentId);
      return p && host && p.space === "bike" && p.variantId === a.variantId && p.parentId === a.parentId &&
        eq(p.axisLocal, a.axisLocal) && eq(p.pivotLocal, a.pivotLocal) && eq(p.world, a.world) &&
        eq(p.world, new Matrix4().fromArray(host.world).multiply(new Matrix4().fromArray(p.rest)).elements);
    });
  }
  return { ok: true, road, guide, tension, ring, speeds, crank, front, rear, cog, chain, carrier, plane,
    pins, cogs, joints, ids, accepts, single } as const;
}
export type Profile = Extract<ReturnType<typeof inspect>, { ok: true }>;

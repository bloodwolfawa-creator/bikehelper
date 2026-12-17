import { Box3, Matrix4, Mesh, Vector3, type Object3D } from "three";
import type { AssemblyPart } from "../../data/assembly";
import type { Vec3 } from "../../data/schema";
import { CROWN, HEAD, mm, FRONT_AXLE } from "../../engine/frameDatums";
import type { Unit } from "../../engine/sceneTypes";
import { headsetTunerBench } from "../../engine/simulators/headsetTuner";
import { pickDetail } from "../../engine/subsystems/interaction";
import { baseline, type Part, type Space, type Source } from "./contracts";

export const tolerance = 1e-6;
export const unitsPerMm = { bike: mm(1), headset_threadless: 0.01 };
export const steeringAxis = new Vector3(...HEAD).sub(new Vector3(...CROWN)).normalize().toArray();
export const datums = { crown: [...CROWN], head: [...HEAD], axle: [...FRONT_AXLE] } as const;

const mount = (parent: string | null, pivot: Vec3, axis: Vec3 = steeringAxis) =>
  ({ parent, pivot, axis });
// Rigid reference frames for B0 only. The bar pivot comes from bike.ts stem().
const mounts = {
  frame_main: mount(null, HEAD),
  headset_assembly: mount("frame_main", HEAD),
  suspension_fork: mount("headset_assembly", CROWN),
  stem: mount("headset_assembly", [0.72, HEAD[1] + 0.14, 0]),
  handlebar_grips: mount("stem", [0.89, HEAD[1] + 0.19, 0], [0, 0, 1]),
  brake_levers_hoses: mount("handlebar_grips", [0.84, HEAD[1] + 0.236, 0.425], [0, 0, 1]),
};
export const isHead = (part: AssemblyPart) => Object.hasOwn(mounts, part.baseId);

// Structural links, not a service sequence. L2 never inherits bike scale.
const benchParents: Record<string, string | null> = {
  head_tube: null, upper_cup: "head_tube", lower_cup: "head_tube",
  upper_bearing: "upper_cup", lower_bearing: "lower_cup",
  crown_race_steerer: "lower_bearing", star_nut: "crown_race_steerer",
  compression_ring: "upper_bearing", dust_cover: "compression_ring",
  spacer: "dust_cover", spacer_below_2: "spacer", stem_clamp: "spacer_below_2",
  stem_bolt_left: "stem_clamp", stem_bolt_right: "stem_clamp",
  spacer_above: "stem_clamp", top_cap: "spacer_above", preload_bolt: "top_cap",
};

export function sourceFor(space: Space): Source {
  return {
    ref: baseline + (space === "bike" ? ":src/engine/bike.ts + variants/" : ":src/engine/simulators/headsetTuner.ts"),
    difference: "B0 procedural fixture, logical pivots only, no vehicle calibration",
    accuracy: "fixture", license: "MIT-Original",
    rights: { view: "yes", adapt: "yes", redistribute: "yes" },
  };
}

export interface NodeBinding { path: string; partId: string; mesh: Mesh }

export function bindHead(space: Space, assembly: AssemblyPart[], units: Unit[]) {
  const nodes: NodeBinding[] = [];
  const boxes = new Map<string, Box3>();
  const owners = new WeakMap<Object3D, string>();
  const head = assembly.filter(isHead);
  const byBase = (id: string) => {
    const p = head.find(p => p.baseId === id);
    if (!p) throw new Error("Missing head fixture " + id);
    return p.partId;
  };
  // Call on freshly built, unanimated units. Leave the render tree intact.
  for (const [index, unit] of units.entries()) {
    if (space === "bike" && !head.some(p => p.partId === unit.id)) continue;
    unit.mesh.updateMatrixWorld(true);
    const origin = new Vector3(...unit.origin).sub(unit.mesh.position);
    function visit(object: Object3D, path: string) {
      if (object instanceof Mesh) {
        const partId = pickDetail(object, unit.id);
        nodes.push({ path, partId, mesh: object });
        owners.set(object, partId);
        if (object.visible) {
          if (!object.geometry.boundingBox) object.geometry.computeBoundingBox();
          const box = boxes.get(partId) ?? new Box3();
          box.union(object.geometry.boundingBox!.clone().applyMatrix4(object.matrixWorld).translate(origin));
          boxes.set(partId, box);
        }
      }
      object.children.forEach((child, i) => visit(child, path + "/" + i));
    }
    visit(unit.mesh, unit.id + "/" + index);
  }

  const parts: Part[] = [];
  const ids = space === "bike" ? head.map(p => p.partId) : headsetTunerBench.parts.map(p => p.id);
  for (const id of ids) {
    const box = boxes.get(id);
    if (!box || box.isEmpty()) throw new Error("Missing mesh " + id);
    const hostId = space === "bike" ? id : headsetTunerBench.resolveParent(id, assembly);
    const host = head.find(p => p.partId === hostId);
    if (!host) throw new Error("Missing host " + id);
    const key = id.replace(/^l2\.headset\./, "");
    const bolt = key.startsWith("stem_bolt_");
    const centre = box.getCenter(new Vector3());
    let parentId: string | null, pivot: Vec3, axis: Vec3;
    if (space === "bike") {
      const spec = mounts[host.baseId as keyof typeof mounts];
      parentId = spec.parent && byBase(spec.parent);
      pivot = spec.pivot;
      axis = spec.axis;
    } else {
      if (!Object.hasOwn(benchParents, key)) throw new Error("Unknown detail " + id);
      const parent = benchParents[key];
      parentId = parent && "l2.headset." + parent;
      pivot = [bolt ? centre.x : 0, centre.y, 0];
      axis = bolt ? [0, 0, 1] : [0, 1, 0];
    }
    const world = new Matrix4().makeTranslation(...pivot);
    parts.push({
      partId: id, parentId, assembly: host.systemId, slotId: host.slotId,
      variantId: host.variantId ?? null, space, hostId: space === "bike" ? undefined : hostId,
      local: world.toArray(), world: world.toArray(), rest: world.toArray(),
      pivotLocal: [0, 0, 0], axisLocal: [...axis],
      mates: parentId ? [parentId] : [], dependsOn: parentId ? [parentId] : [],
      visibleBox: { min: box.min.toArray(), max: box.max.toArray() },
      source: sourceFor(space),
    });
  }
  const byId = new Map(parts.map(p => [p.partId, p]));
  for (const part of parts) {
    if (!part.parentId) continue;
    const parent = byId.get(part.parentId);
    if (!parent) throw new Error("Missing parent " + part.parentId);
    parent.mates.push(part.partId);
    part.local = new Matrix4().fromArray(parent.world).invert()
      .multiply(new Matrix4().fromArray(part.world)).toArray();
    part.rest = [...part.local];
  }
  if (space === "headset_threadless") {
    // Secondary interface, independent of the parent used to compose motion.
    byId.get("l2.headset.preload_bolt")!.mates.push("l2.headset.star_nut");
    byId.get("l2.headset.star_nut")!.mates.push("l2.headset.preload_bolt");
  }
  if (nodes.some(node => !byId.has(node.partId))) throw new Error("Orphan render node");
  return { parts, nodes, pick: (object: Object3D) => owners.get(object) };
}

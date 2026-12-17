import { Mesh, type MeshStandardMaterial, type Object3D } from "three";
import { Fabricator } from "../geometry";
import { release, type Unit } from "../sceneTypes";
import { defaultSelection } from "../../data/assembly";
import { bbBench } from "./bottomBracketCrank";
import { hubBench } from "./rearHubCassette";
import { forkBench } from "./suspensionFork";
import { discBrakeBench } from "../simulators/discBrakeTuner";
import { drivetrainTunerBench } from "../simulators/drivetrainTuner";
import { headsetTunerBench } from "../simulators/headsetTuner";
import { wheelTruingBench } from "../simulators/wheelTruingBench";
import type { L2SubsystemDefinition } from "./types";
export { bbBench, forkBench, hubBench };
export type * from "./types";

export const L2SubsystemRegistry: L2SubsystemDefinition[] = [
  discBrakeBench,
  drivetrainTunerBench,
  headsetTunerBench,
  wheelTruingBench,
  hubBench,
  bbBench,
  forkBench,
];

// A material may be reused by several meshes within one pick target. Only
// split it when another target needs independent emissive state.
function isolateGroupMaterials(units: Unit[]) {
  const originalMaterials = new Set(units.flatMap(unit => unit.materials));
  const claimed = new Set<MeshStandardMaterial>();
  for (const unit of units) {
    const bindings = new Map(unit.subParts?.map(part => [part.object, part]));
    type Materials = Map<MeshStandardMaterial, MeshStandardMaterial>;
    const inUse = new Set<MeshStandardMaterial>();
    function visit(object: Object3D, inherited: Materials) {
      const part = bindings.get(object);
      const owner = part ? new Map<MeshStandardMaterial, MeshStandardMaterial>() : inherited;
      if (object instanceof Mesh) {
        const assign = (source: MeshStandardMaterial) => {
          let material = owner.get(source);
          if (!material) {
            material = claimed.has(source) ? source.clone() : source;
            claimed.add(source);
            owner.set(source, material);
            inUse.add(material);
          }
          return material;
        };
        object.material = Array.isArray(object.material)
          ? object.material.map(assign)
          : assign(object.material);
      }
      for (const child of object.children) visit(child, owner);
      if (part) part.materials = [...owner.values()];
    }
    visit(unit.mesh, new Map());
    unit.materials = [...inUse];
  }
  for (const material of originalMaterials) {
    if (!claimed.has(material)) material.dispose();
  }
}

export function buildBench(
  def: L2SubsystemDefinition,
  selection = defaultSelection,
): Unit[] {
  const units = def.buildGroups?.(selection) ?? [];
  try {
    const activeParts = def.parts.filter(p => !p.availableWhen || p.availableWhen(selection));
    const bound = new Set<string>();
    for (const unit of units) {
      unit.subParts = [];
      unit.mesh.traverse((object) => {
        const id = object.userData.subPartId;
        if (!id) return;
        const part = activeParts.find((p) => p.subPartId === id);
        if (!part) return;
        if (bound.has(part.id))
          throw new Error("Duplicate L2 group binding: " + part.id);
        object.userData.detailId = part.id;
        unit.subParts!.push({
          id: part.id,
          object,
          materials: [],
          axis: part.axis,
          origin: object.position.toArray(),
        });
        bound.add(part.id);
      });
    }
    if (bound.size) isolateGroupMaterials(units);
    for (const p of activeParts) {
      if (bound.has(p.id)) continue;
      if (!p.build) throw new Error("Missing L2 part builder: " + p.id);
      const f = new Fabricator();
      p.build(f,selection);
      const mesh = f.finish(p.id);
      units.push({
        mesh,
        materials: [mesh.material],
        box: mesh.geometry.boundingBox!,
        id: p.id,
        major: p.axis,
        minor: [0, 0, 0],
        origin: [0, 0, 0],
      });
    }
    return units;
  } catch (error) {
    release(units);
    throw error;
  }
}

import { Fabricator } from "../geometry";
import { release, type Unit } from "../sceneTypes";
import { defaultSelection } from "../../data/assembly";
import { brakeBench } from "./hydraulicDisc";
import type { L2SubsystemDefinition } from "./types";
export { brakeBench };
export type * from "./types";

export const L2SubsystemRegistry: L2SubsystemDefinition[] = [brakeBench];

export function buildBench(
  def: L2SubsystemDefinition,
  selection = defaultSelection,
): Unit[] {
  const units = def.buildGroups?.(selection) ?? [];
  try {
    const bound = new Set<string>();
    for (const unit of units) {
      unit.subParts = [];
      unit.mesh.traverse((object) => {
        const id = object.userData.subPartId;
        if (!id) return;
        const part = def.parts.find((p) => p.subPartId === id);
        if (!part) return;
        if (bound.has(part.id))
          throw new Error("Duplicate L2 group binding: " + part.id);
        object.userData.detailId = part.id;
        unit.subParts!.push({
          id: part.id,
          object,
          axis: part.axis,
          origin: object.position.toArray(),
        });
        bound.add(part.id);
      });
    }
    for (const p of def.parts) {
      if (bound.has(p.id)) continue;
      if (!p.build) throw new Error("Missing L2 part builder: " + p.id);
      const f = new Fabricator();
      p.build(f);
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

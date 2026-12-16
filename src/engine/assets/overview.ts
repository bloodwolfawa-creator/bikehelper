import type { AssemblyPart } from "../../data/assembly";
import { release, type AssetAdapter, type Unit } from "../sceneTypes";

/**
 * One exclusive, untextured procedural overview per V3 Viewport. Keep the
 * original geometry, material hooks and GPU programs across an L2 detour.
 * Never share between canvases or pass a bench / imported asset here.
 */
export function createOverviewCache() {
  let current: {
    parts: AssemblyPart[];
    adapter: AssetAdapter;
    units: Unit[];
    restore: () => void;
  } | undefined;
  let generation = 0;

  function clear() {
    generation++;
    const previous = current;
    current = undefined;
    if (previous) release(previous.units);
  }

  async function take(parts: AssemblyPart[], adapter: AssetAdapter): Promise<Unit[]> {
    if (current && current.parts === parts && current.adapter === adapter) {
      current.restore();
      return current.units;
    }
    clear();
    const id = generation;
    const units = await adapter.load(parts);
    if (generation !== id) {
      release(units);
      throw new DOMException("Overview superseded", "AbortError");
    }
    const poses = units.map(({ mesh, origin }) => ({
      origin, position: mesh.position.clone(), rotation: mesh.quaternion.clone(), visible: mesh.visible,
    }));
    current = { parts, adapter, units, restore() {
      units.forEach((unit, i) => {
        // applySag replaces origin. Front-tyre detection needs its original X
        // before the caller resets sag and computes the ground offset.
        unit.origin = poses[i].origin;
        const { mesh } = unit;
        mesh.position.copy(poses[i].position);
        mesh.quaternion.copy(poses[i].rotation);
        mesh.visible = poses[i].visible;
      });
    } };
    return units;
  }

  function park(units: Unit[]) {
    if (!current || current.units !== units) return;
    for (const { mesh } of units) mesh.removeFromParent();
  }
  return { take, park, clear };
}

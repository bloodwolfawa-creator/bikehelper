import { InstancedMesh, Mesh, MeshStandardMaterial, Object3D } from "three";
import type { Lease } from "../../v4/foundation/contracts";
import { lease } from "./ownership";

/** Private transforms and highlight materials. Borrow geometry and texture
 * data read-only until the last instance releases its model. */
export function instantiate(source: Lease, drop: () => void) {
  const materials = new Set<MeshStandardMaterial>();
  const instances = new Set<InstancedMesh>();
  function dispose() {
    for (const mesh of instances) mesh.dispose();
    for (const material of materials) material.dispose();
  }
  try {
    const units = source.units.map(unit => {
      const copies = new Map<MeshStandardMaterial, MeshStandardMaterial>();
      const objects = new Map<Object3D,Object3D>();
      function cloneMaterial(material: MeshStandardMaterial) {
        let copy = copies.get(material);
        if (!copy) {
          copy = material.clone();
          copies.set(material, copy);
          materials.add(copy);
        }
        return copy;
      }
      function pair(original: Object3D, copy: Object3D) {
        objects.set(original, copy);
        if (copy instanceof InstancedMesh) instances.add(copy);
        if (copy instanceof Mesh) {
          copy.material = Array.isArray(copy.material)
            ? copy.material.map(cloneMaterial) : cloneMaterial(copy.material);
        }
        original.children.forEach((child,i) => pair(child,copy.children[i]));
      }
      const mesh = unit.mesh.clone();
      pair(unit.mesh, mesh);
      return { ...unit, mesh, materials:unit.materials.map(cloneMaterial), box:unit.box.clone(),
        major:structuredClone(unit.major), minor:structuredClone(unit.minor), origin:structuredClone(unit.origin),
        subParts:unit.subParts?.map(part => {
          const object = objects.get(part.object);
          if (!object) throw new Error("Subpart outside unit");
          return { ...part, object, materials:part.materials.map(cloneMaterial),
            origin:structuredClone(part.origin), axis:structuredClone(part.axis) };
        }),
      };
    });
    return lease(units, () => { dispose(); drop(); });
  } catch (error) {
    dispose();
    throw error; // pool drops the failed reservation
  }
}

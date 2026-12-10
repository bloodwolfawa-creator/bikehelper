import type { SubPartBinding } from "./subsystems/types";
import * as T from "three";
import type { AssemblyPart } from "../data/assembly";
import type { Vec3 } from "../data/schema";
export interface Unit {
  /** A mesh, an InstancedMesh, or a Group of sub-assembly meshes. */
  mesh: T.Object3D;
  /** Every material this unit draws with — the viewport drives emissive on all of them. */
  materials: T.MeshStandardMaterial[];
  /** Bounds in the unit's own local space, for camera framing. */
  box: T.Box3;
  id: string;
  major: Vec3;
  minor: Vec3;
  origin: Vec3;
  spin?: boolean;
  arm?: boolean;
  subParts?: SubPartBinding[];
}
export interface AssetAdapter {
  load(parts: AssemblyPart[]): Promise<Unit[]>;
}
/** Bounds of everything under `root`, expressed in `root`'s own local space. */
export function localBox(root: T.Object3D) {
  root.updateMatrixWorld(true);
  const toLocal = new T.Matrix4().copy(root.matrixWorld).invert(),
    box = new T.Box3(),
    m = new T.Matrix4();
  root.traverse((o) => {
    if (!(o instanceof T.Mesh)) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    box.union(o.geometry.boundingBox!.clone().applyMatrix4(m.multiplyMatrices(toLocal, o.matrixWorld)));
  });
  return box;
}
export function release(units: Unit[]) {
  const materials = new Set<T.Material>();
  for (const unit of units) {
    unit.mesh.removeFromParent();
    unit.mesh.traverse((o) => {
      if (!(o instanceof T.Mesh)) return;
      o.geometry.dispose();
      if (o instanceof T.InstancedMesh) o.dispose();
    });
    for (const material of unit.materials) materials.add(material);
  }
  for (const material of materials) material.dispose();
}

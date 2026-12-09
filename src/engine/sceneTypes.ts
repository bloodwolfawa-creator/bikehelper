import * as T from "three";
import type { AssemblyPart } from "../data/assembly";
import type { Vec3 } from "../data/schema";
export interface Unit {
  mesh: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>;
  id: string;
  major: Vec3;
  minor: Vec3;
  origin: Vec3;
  spin?: boolean;
  arm?: boolean;
}
export interface AssetAdapter {
  load(parts: AssemblyPart[]): Promise<Unit[]>;
}
export function release(units: Unit[]) {
  for (const { mesh } of units) {
    mesh.removeFromParent();
    mesh.geometry.dispose();
    mesh.material.dispose();
    if (mesh instanceof T.InstancedMesh) mesh.dispose();
  }
}

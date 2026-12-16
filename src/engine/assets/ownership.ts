import { BufferGeometry, InstancedMesh, Material, Mesh, Object3D, Texture } from "three";
import type { Lease } from "../../v4/foundation/contracts";
import type { Unit } from "../sceneTypes";

/** One fresh build/parse owns its resources. Capture them before callers can
 * reparent meshes or replace materials. Texture clones may share one bitmap. */
export class Ownership {
  private geometries = new Set<BufferGeometry>();
  private instances = new Set<InstancedMesh>();
  private materials = new Set<Material>();
  private textures = new Set<Texture>();
  private images = new Set<ImageBitmap>();
  private released = false;

  texture(texture: Texture) {
    this.textures.add(texture);
    const data = texture.source.data;
    if (typeof data?.close === "function") this.images.add(data);
  }

  material(material: Material) {
    this.materials.add(material);
    for (const value of Object.values(material)) if (value instanceof Texture) this.texture(value);
  }

  tree(root: Object3D) {
    root.traverse(object => {
      if (!(object instanceof Mesh)) return;
      if (object instanceof InstancedMesh) this.instances.add(object);
      this.geometries.add(object.geometry);
      for (const material of [object.material].flat()) this.material(material);
    });
  }

  release() {
    if (this.released) return;
    this.released = true;
    for (const set of [this.instances, this.geometries, this.materials, this.textures]) {
      for (const resource of set) resource.dispose();
      set.clear();
    }
    for (const image of this.images) image.close();
    this.images.clear();
  }
}

export function lease(units: Unit[], dispose: () => void): Lease {
  let live = true;
  return { units, release() {
    if (!live) return;
    live = false;
    for (const unit of units) unit.mesh.removeFromParent();
    dispose();
  } };
}

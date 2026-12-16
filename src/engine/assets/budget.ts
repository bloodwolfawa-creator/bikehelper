import { Mesh, Texture } from "three";
import type { Lease } from "../../v4/foundation/contracts";

export interface Budget {
  maxBytes?: number;
  maxTriangles?: number;
  maxTextureBytes?: number;
}

/** Per model, before mounting. Texture bytes are an RGBA8 estimate,
 * including a mip pyramid where used, not physical GPU memory. */
export function withinBudget(model: Lease, budget: Budget) {
  let triangles = 0, textureBytes = 0;
  const textures = new Set<Texture>();
  for (const unit of model.units) {
    unit.mesh.traverse(mesh => {
      if (mesh instanceof Mesh)
        triangles += (mesh.geometry.index ?? mesh.geometry.getAttribute("position")).count / 3;
    });
    for (const material of unit.materials) for (const value of Object.values(material)) {
      if (!(value instanceof Texture) || textures.has(value)) continue;
      textures.add(value);
      textureBytes += Math.ceil(value.image.width * value.image.height * 4 * (value.generateMipmaps ? 4/3 : 1));
    }
  }
  if (triangles > (budget.maxTriangles ?? Infinity) || textureBytes > (budget.maxTextureBytes ?? Infinity))
    throw new Error("Model budget exceeded");
}

import { Mesh, MeshStandardMaterial, Texture } from "three";
import { describeSurface } from "../../v4/foundation/bridge";
import type { Asset, Surface } from "../../v4/foundation/contracts";
import type { Unit } from "../sceneTypes";
import { pickDetail } from "../subsystems/interaction";
import { lease, Ownership } from "./ownership";

function checkSurface(expected: Surface, mesh: Mesh, material: MeshStandardMaterial,
  textureIds?: Map<Texture, string>) {
  const actual = describeSurface(expected.slot, material);
  // M1.recordMaterials assigns IDs in slot/property order, including unnamed
  // duplicate references. Do not accept a loose name match in this mode.
  if (textureIds) for (const map of actual.maps) {
    const texture: Texture = Reflect.get(material, map.usage);
    if (!textureIds.has(texture)) textureIds.set(texture, "texture-" + textureIds.size);
    map.textureId = textureIds.get(texture)!;
  }
  const same = (a: number, b: number) => Math.abs(a - b) <= 1e-6;
  if (!same(actual.metalness, expected.metalness) || !same(actual.roughness, expected.roughness) ||
      expected.colorLinear.length !== 3 || !actual.colorLinear.every((c, i) => same(c, expected.colorLinear[i])))
    throw new Error("PBR mismatch: " + expected.slot);
  if (actual.maps.length !== expected.maps.length || actual.maps.some(map =>
    !mesh.geometry.getAttribute(map.uv ? "uv" + map.uv : "uv") ||
    !expected.maps.some(m => m.usage === map.usage && m.textureId === map.textureId &&
      m.colorSpace === map.colorSpace && m.uv === map.uv)))
    throw new Error("Texture mismatch: " + expected.slot);
}

/** Each declared mesh slot is claimed exactly once. GLB indices refer to
 * primitives within a named node, not traversal order across the scene. */
export function bindings(asset: Asset, textureIds?: Map<Texture, string>) {
  const nodes = new Map(asset.nodes.map(n => [n.path, n]));
  const surfaces = new Map(asset.surfaces.map(s => [s.slot, s]));
  const remaining = new Map(asset.nodes.map(n => [n.path, new Set(n.slots.keys())]));
  return {
    claim(path: string, index: number, mesh: Mesh, material: unknown, partId?: string) {
      const node = nodes.get(path);
      if (!node || !remaining.get(path)?.delete(index) || (partId !== undefined && node.partId !== partId))
        throw new Error("Unexpected mesh binding: " + path);
      if (!(material instanceof MeshStandardMaterial)) throw new Error("Expected standard PBR material");
      const surface = surfaces.get(node.slots[index])!;
      checkSurface(surface, mesh, material, textureIds);
      return node.partId;
    },
    complete() {
      for (const [path, missing] of remaining) if (missing.size) throw new Error("Missing mesh slot: " + path);
    },
  };
}

/** Fresh, exclusively transferred procedural units, including textured ones. */
export function builtin(asset: Asset, units: Unit[], textureIds?: "identity") {
  const owner = new Ownership();
  try {
    for (const unit of units) {
      owner.tree(unit.mesh);
      for (const material of unit.materials) owner.material(material);
    }
    const map = bindings(asset, textureIds === "identity" ? new Map() : undefined);
    units.forEach((unit, index) => {
      function visit(object: Unit["mesh"], path: string) {
        if (object instanceof Mesh) {
          const part = pickDetail(object, unit.id);
          [object.material].flat().forEach((m, i) => map.claim(path, i, object, m, part));
        }
        object.children.forEach((child, i) => visit(child, path + "/" + i));
      }
      visit(unit.mesh, unit.id + "/" + index);
    });
    map.complete();
    return lease(units, () => owner.release());
  } catch (error) {
    owner.release();
    throw error;
  }
}

import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { AssetBindingSpec, Vec3 } from "../data/schema";
import type { AssemblyPart } from "../data/assembly";
import { release, type AssetAdapter, type Unit } from "./sceneTypes";

interface Binding extends AssetBindingSpec {
  major: Vec3;
  minor: Vec3;
}
export class GlbAssetAdapter implements AssetAdapter {
  constructor(private bindings: Record<string, Binding>) {}
  async load(parts: AssemblyPart[]): Promise<Unit[]> {
    const cache = new Map<string, T.Group>(),
      units: Unit[] = [];
    const claimed = new Set<T.Mesh>();
    try {
      for (const { partId } of parts) {
        const spec = this.bindings[partId],
          meta = spec?.licenseMeta;
        if (
          spec?.mode !== "glb" ||
          !spec.glbUrl ||
          !spec.glbNodeNames?.length ||
          !meta?.sourceUrl ||
          !["CC0-1.0", "CC-BY-4.0", "MIT-Original"].includes(meta.license) ||
          (meta.license !== "CC0-1.0" && !meta.author)
        )
          throw new Error("GLB 绑定或授权信息不完整 " + partId);
        let scene = cache.get(spec.glbUrl);
        if (!scene) {
          scene = (await new GLTFLoader().loadAsync(spec.glbUrl)).scene;
          scene.updateMatrixWorld(true);
          cache.set(spec.glbUrl, scene);
        }
        for (const name of spec.glbNodeNames) {
          const node = scene.getObjectByName(name);
          if (!node) throw new Error("缺少 GLB 节点 " + name);
          const count = units.length;
          node.traverse((child) => {
            if (!(child instanceof T.Mesh)) return;
            if (claimed.has(child)) throw new Error("GLB 节点重复绑定 " + name);
            claimed.add(child);
            const geometry = child.geometry
              .clone()
              .applyMatrix4(child.matrixWorld);
            // Use the workshop finish; GLB textures stay owned by the loader.
            const material = new T.MeshStandardMaterial({
              color: child.material.color ?? 0xa7bbbc,
              vertexColors: !!geometry.attributes.color,
              metalness: 0.45,
              roughness: 0.45,
            });
            geometry.computeBoundingBox();
            units.push({
              id: partId,
              mesh: new T.Mesh(geometry, material),
              materials: [material],
              box: geometry.boundingBox!,
              origin: [0, 0, 0],
              major: spec.major,
              minor: spec.minor,
            });
          });
          if (count === units.length) throw new Error("节点没有网格 " + name);
        }
      }
      return units;
    } catch (error) {
      release(units);
      throw error;
    } finally {
      const textures = new Set<T.Texture>();
      for (const scene of cache.values())
        scene.traverse((child) => {
          if (!(child instanceof T.Mesh)) return;
          child.geometry.dispose();
          for (const material of [child.material].flat()) {
            for (const value of Object.values(material))
              if (value instanceof T.Texture) textures.add(value);
            material.dispose();
          }
        });
      for (const texture of textures) {
        texture.dispose();
        texture.source.data?.close?.();
      }
    }
  }
}

import { Cache, InstancedMesh, LoadingManager, Mesh, MeshStandardMaterial, Object3D } from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { Asset } from "../../v4/foundation/contracts";
import type { Unit } from "../sceneTypes";
import { bindings } from "./binding";
import { lease, Ownership } from "./ownership";

export async function verify(bytes: ArrayBuffer, payload: NonNullable<Asset["payload"]>) {
  if (bytes.byteLength !== payload.bytes) throw new Error("Byte count mismatch");
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  const hex = Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, "0")).join("");
  if (hex !== payload.sha256.toLowerCase()) throw new Error("SHA-256 mismatch");
  const header = new DataView(bytes);
  if (bytes.byteLength < 20 || header.getUint32(0, true) !== 0x46546c67 ||
      header.getUint32(4, true) !== 2 || header.getUint32(8, true) !== bytes.byteLength ||
      header.getUint32(16, true) !== 0x4e4f534a) throw new Error("Invalid GLB header");
}

// A hash authorizes one self-contained static model, never a chain of external files.
async function parse(bytes: ArrayBuffer, owner: Ownership) {
  const urls = new Set<string>();
  const manager = new LoadingManager().setURLModifier(url => {
    if (!url.startsWith("blob:")) throw new Error("External resource denied");
    urls.add(url);
    return url;
  });
  // GLTFLoader may clone a source material (vertex colors, derivative tangents),
  // or finish a sibling after parseAsync rejects. Collect both source and final dependencies.
  const pending: Promise<unknown>[] = [];
  function track<T>(task: Promise<T>, record: (item: T) => void) {
    const work = task.then(value => { record(value); return value; });
    pending.push(work);
    return work;
  }
  const loader = new GLTFLoader(manager);
  loader.register(parser => ({
    name: "BikeHelperOwnership",
    async beforeRoot() {
      const json = parser.json;
      if (json.scenes?.length !== 1 || json.buffers?.length !== 1 || json.buffers[0].uri !== undefined ||
          json.images?.some((i: { uri?: string; bufferView?: number }) =>
            i.uri !== undefined || !Number.isInteger(i.bufferView)) ||
          json.skins?.length || json.animations?.length ||
          json.meshes?.some((m: { primitives: { mode?: number; targets?: unknown }[] }) =>
            m.primitives.some(p => (p.mode ?? 4) !== 4 || p.targets)))
        throw new Error("Expected a static embedded GLB");
    },
    loadTexture: i => track(parser.loadTexture(i), texture => {
      if (!texture) throw new Error("Texture decode failed");
      owner.texture(texture);
    }),
    loadMaterial: i => track(parser.loadMaterial(i), material => owner.material(material)),
    loadMesh: i => track(parser.loadMesh(i), mesh => owner.tree(mesh)),
  }));
  try {
    return await loader.parseAsync(bytes, "");
  } finally {
    // A failed decoder can leave its blob URL live. Never retain a bitmap in
    // Three's optional global cache after the owning lease has gone away.
    for (let i = 0; i < pending.length;) {
      const batch = pending.slice(i);
      i += batch.length;
      await Promise.allSettled(batch);
    }
    for (const url of urls) {
      Cache.remove(url);
      URL.revokeObjectURL(url);
    }
  }
}

function locate(gltf: GLTF, mesh: Mesh) {
  const { associations, json } = gltf.parser;
  const names: string[] = [];
  for (let object: Object3D | null = mesh; object; object = object.parent) {
    const index = associations.get(object)?.nodes;
    if (index === undefined) continue;
    const name = json.nodes[index].name ?? "#" + index;
    if (!name.trim() || name.includes("/")) throw new Error("Ambiguous GLB node name");
    names.unshift(name);
  }
  // r177 records primitive indices in associations but omits them in GLTFReference's type.
  const ref = associations.get(mesh) as { primitives?: number } | undefined;
  if (ref?.primitives === undefined) throw new Error("No GLB primitive index");
  return { path: names.join("/"), index: ref.primitives };
}

/** Bytes must have passed verify(). The returned model owns the entire parse. */
export async function decode(asset: Asset, bytes: ArrayBuffer, signal: AbortSignal) {
  const owner = new Ownership();
  try {
    signal.throwIfAborted();
    const gltf = await parse(bytes, owner);
    owner.tree(gltf.scene);
    signal.throwIfAborted();
    const map = bindings(asset);
    const units: Unit[] = [];
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse(object => {
      if (!(object instanceof Mesh)) return;
      const { path, index } = locate(gltf, object);
      const material = object.material;
      if (!(material instanceof MeshStandardMaterial) || object instanceof InstancedMesh)
        throw new Error("Unsupported GLB mesh");
      const id = map.claim(path, index, object, material);
      const geometry = object.geometry.clone().applyMatrix4(object.matrixWorld);
      const mesh = new Mesh(geometry, material);
      owner.tree(mesh);
      mesh.name = object.name;
      mesh.userData = { detailId: id, path, primitive: index };
      geometry.computeBoundingBox();
      const box = geometry.boundingBox!;
      if (box.isEmpty() || ![...box.min, ...box.max].every(Number.isFinite))
        throw new Error("Invalid mesh bounds");
      units.push({ id, mesh, materials: [material], box, origin: [0,0,0], major: [0,0,0], minor: [0,0,0] });
    });
    map.complete();
    return lease(units, () => owner.release());
  } catch (error) {
    owner.release();
    throw error;
  }
}

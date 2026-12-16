import { Color, MeshPhysicalMaterial, MeshStandardMaterial, Texture } from "three";
import type { Asset, AssetUse, Source, Surface } from "../../v4/foundation/contracts";

export const version = "M1/1.0";
export const source: Source = {
  ref: "BikeHelper M1/1.0 · studio palette and head geometry",
  accuracy: "fixture", difference: "Original visual samples only. No vehicle calibration or third-party textures.",
  license: "MIT (BikeHelper LICENSE)", rights: { view: "yes", adapt: "yes", redistribute: "yes" }
};

// sRGB, metalness, roughness, clearcoat. Unknown coating fields are left alone on existing materials.
export const finishes = {
  aluminium: ["#1E2329", .85, .38], bearing: ["#B9C0C7", 1, .22],
  bolt: ["#8D949B", 1, .30], paint: ["#6E7B85", .35, .42, .30],
  black: ["#171A1E", .55, .48], grip: ["#16181A", 0, .85],
  tyre: ["#1B1D1F", 0, .92], hose: ["#20242A", .10, .55],
  // P1a fork recipes. Contact vertex colors belong to the mesh, never the palette.
  crown: ["#252c34", .44, .344, .24], enamel: ["#171e26", .36, .273, .36],
  stanchion: ["#939ca5", .94, .175, 0], seal: ["#15191d", .02, .60, 0],
  satin: ["#383e43", .77, .28, 0], dial: ["#13181e", .31, .205, .43],
  inlay: ["#1757b6", .55, .23, .22], spring: ["#ced1d2", .92, .24, 0]
} as const;
export type Finish = keyof typeof finishes;

export function swatch(id: Finish) {
  if (!Object.hasOwn(finishes, id)) throw new Error("Unknown M1 finish");
  const [color, metalness, roughness, clearcoat = 0] = finishes[id];
  return new MeshPhysicalMaterial({ name: version + "/" + id, color, metalness, roughness,
    clearcoat, clearcoatRoughness: .21 });
}

/** Borrow the original by default. Only clones are owned here. L retains all maps/bitmaps. */
export function selectFinish(original: MeshStandardMaterial, asset: Asset, usage: AssetUse, id?: Finish) {
  const { rights } = asset.source;
  if (rights.view !== "yes" || rights[usage] !== "yes") throw new Error("Unauthorized use");
  if (id === undefined) return { material: original, release() {} };
  if (!Object.hasOwn(finishes, id) || rights.adapt !== "yes") throw new Error("Invalid or unauthorized finish");
  const [color, metalness, roughness, clearcoat] = finishes[id];
  if (clearcoat && !(original instanceof MeshPhysicalMaterial))
    throw new Error("Requires a physical material for clearcoat");
  const material = original.clone();
  material.color.copy(new Color(color));
  material.metalness = metalness;
  material.roughness = roughness;
  if (clearcoat !== undefined && material instanceof MeshPhysicalMaterial) material.clearcoat = clearcoat;
  let live = true;
  return { material, release() { if (live) { live = false; material.dispose(); } } };
}

/** Per asset. Stable IDs follow node and slot order, including unnamed shared ORM maps.
 * Keep the original object and mesh attributes. The JSON and Surface are audit data only. */
export function recordMaterials(entries: Iterable<[string, MeshStandardMaterial]>) {
  const textures = new Map<Texture, string>();
  return Array.from(entries, ([slot, original]) => {
    const maps = Object.entries(original).flatMap(([usage, map]) => {
      if (!(map instanceof Texture)) return [];
      if (!textures.has(map)) textures.set(map, "texture-" + textures.size);
      return [{ usage, textureId: textures.get(map)!, uv: map.channel, colorSpace: map.colorSpace,
        uuid: map.uuid, name: map.name, source: map.source.uuid, flipY: map.flipY,
        repeat: map.repeat.toArray(), offset: map.offset.toArray(), rotation: map.rotation,
        matrix: map.matrix.toArray(), wrap: [map.wrapS, map.wrapT] }];
    });
    const surface: Surface = { slot, colorLinear: [original.color.r, original.color.g, original.color.b], metalness: original.metalness,
      roughness: original.roughness, maps };
    return { surface, original, record: {
      ...surface, maps, name: original.name, type: original.type, uuid: original.uuid,
      vertexColors: original.vertexColors, opacity: original.opacity, transparent: original.transparent,
      clearcoat: original instanceof MeshPhysicalMaterial ? original.clearcoat : null,
      clearcoatRoughness: original instanceof MeshPhysicalMaterial ? original.clearcoatRoughness : null,
      // Supply meta to avoid serializing borrowed image payloads.
      parameters: original.toJSON({ geometries: {}, materials: {}, textures: {}, shapes: {}, skeletons: {}, animations: {}, nodes: {},
        images: Object.fromEntries(maps.map(m => [m.source, { uuid: m.source, url: "" }])) })
    } };
  });
}

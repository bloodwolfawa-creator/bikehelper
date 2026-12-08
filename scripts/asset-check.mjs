import assert from "node:assert/strict";
import { createServer } from "vite";

// Three's FileLoader emits a browser progress event even for a data URL.
globalThis.ProgressEvent ??= class ProgressEvent extends Event {
  constructor(type, init) {
    super(type);
    Object.assign(this, init);
  }
};
// One named triangle in a binary GLB exercises the real loader without a network asset.
function fixture() {
  const binary = Buffer.from(
    new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]).buffer,
  );
  const json = Buffer.from(
    JSON.stringify({
      asset: { version: "2.0" },
      scene: 0,
      scenes: [{ nodes: [0] }],
      nodes: [{ name: "frame", mesh: 0, translation: [2, 0, 0] }],
      meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
      buffers: [{ byteLength: binary.length }],
      bufferViews: [{ buffer: 0, byteLength: binary.length }],
      accessors: [
        {
          bufferView: 0,
          componentType: 5126,
          count: 3,
          type: "VEC3",
          min: [0, 0, 0],
          max: [1, 1, 0],
        },
      ],
    }),
  );
  const pad = Math.ceil(json.length / 4) * 4;
  const glb = Buffer.alloc(12 + 8 + pad + 8 + binary.length);
  glb.writeUInt32LE(0x46546c67);
  glb.writeUInt32LE(2, 4);
  glb.writeUInt32LE(glb.length, 8);
  glb.writeUInt32LE(pad, 12);
  glb.writeUInt32LE(0x4e4f534a, 16);
  glb.fill(0x20, 20, 20 + pad);
  json.copy(glb, 20);
  glb.writeUInt32LE(binary.length, 20 + pad);
  glb.writeUInt32LE(0x004e4942, 24 + pad);
  binary.copy(glb, 28 + pad);
  return "data:model/gltf-binary;base64," + glb.toString("base64");
}
const server = await createServer({
  server: { middlewareMode: true },
  optimizeDeps: { noDiscovery: true, include: [] },
  appType: "custom",
});
try {
  const { GlbAssetAdapter } = await server.ssrLoadModule(
    "/src/engine/GlbAssetAdapter.ts",
  );
  const { release } = await server.ssrLoadModule("/src/engine/sceneTypes.ts");
  const spec = {
    mode: "glb",
    glbUrl: fixture(),
    glbNodeNames: ["frame"],
    major: [0, 0, 0],
    minor: [0, 0, 0],
    licenseMeta: {
      license: "MIT-Original",
      author: "BikeHelper",
      sourceUrl: "scripts/asset-check.mjs",
    },
  };
  const load = (s) =>
    new GlbAssetAdapter({ frame_main: s }).load([{ partId: "frame_main" }]);
  const units = await load(spec);
  assert.equal(units.length, 1);
  assert.equal(units[0].mesh.geometry.boundingBox.min.x, 2);
  release(units);
  await assert.rejects(
    load({ ...spec, licenseMeta: { license: "unknown" } }),
    /授权/,
  );
  await assert.rejects(
    load({ ...spec, glbNodeNames: ["missing"] }),
    /缺少 GLB/,
  );
  await assert.rejects(
    load({ ...spec, glbNodeNames: ["frame", "frame"] }),
    /重复绑定/,
  );
  console.log(
    "GLB world transform, license, missing node and duplicate mapping passed.",
  );
} finally {
  await server.close();
}

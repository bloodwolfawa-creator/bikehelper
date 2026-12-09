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
  const { AssemblyResolver, hydraulic, mechanical } =
    await server.ssrLoadModule("/src/data/assembly.ts");
  const { brakeBench } = await server.ssrLoadModule(
    "/src/engine/subsystems.ts",
  );
  const data = async (name) =>
    (await server.ssrLoadModule("/src/data/" + name + ".json")).default;
  const [parts, guides, symptoms, checks, principles, topics] = await Promise.all(
    [
      "parts-knowledge",
      "repair-maintenance-guides",
      "symptom-mappings",
      "inspection-checklists",
      "mechanical-principles",
      "topics",
    ].map(data),
  );
  const expected = new Set(
    [hydraulic, mechanical]
      .flatMap((brakes) =>
        AssemblyResolver({ "slot.brakes": brakes }).map((p) => p.partId),
      )
      .concat(brakeBench.parts.map((p) => p.id)),
  );
  // User-facing copy must never expose internal placeholders or design-doc notes.
  const leaks = [];
  const scan = (node, path) => {
    if (typeof node === "string") {
      if (/\[待|核验\]|设计书/.test(node)) leaks.push(path + " :: " + node);
      return;
    }
    if (Array.isArray(node)) return node.forEach((v, i) => scan(v, path + "[" + i + "]"));
    if (node && typeof node === "object")
      return Object.entries(node).forEach(([k, v]) => scan(v, path + "." + k));
  };
  for (const [name, set] of Object.entries({
    "parts-knowledge": parts,
    "repair-maintenance-guides": guides,
    "symptom-mappings": symptoms,
    "inspection-checklists": checks,
    "mechanical-principles": principles,
    topics,
  }))
    scan(set, name);
  assert.deepEqual(leaks, [], "Internal markers leaked into user-facing copy");
  assert.equal(parts.length, expected.size);
  assert.deepEqual(new Set(parts.map((p) => p.partId)), expected);
  const guideIds = new Set(guides.map((g) => g.guideId));
  const target = (ids) => {
    assert(ids.length > 0);
    for (const id of ids) assert(expected.has(id), "Unknown part " + id);
  };
  const link = (id) => assert(guideIds.has(id), "Unknown guide " + id);
  for (const p of parts) p.relatedGuideIds.forEach(link);
  for (const g of guides)
    g.steps.forEach((s, i) => {
      assert.equal(s.stepIndex, i + 1);
      target(s.highlightPartIds);
    });
  for (const s of symptoms)
    for (const c of s.possibleCauses) {
      target(c.targetPartIds);
      link(c.recommendedGuideId);
    }
  for (const list of checks)
    for (const item of list.items) {
      target(item.targetPartIds);
      if (item.recommendedGuideId) link(item.recommendedGuideId);
    }
  for (const p of principles) {
    target(p.highlightPartIds);
    for (const ref of p.whyThisRepair) {
      link(ref.guideId);
      const g = guides.find((g) => g.guideId === ref.guideId);
      for (const i of ref.stepIndexes)
        assert(g.steps.some((s) => s.stepIndex === i));
    }
  }
  // Every prose fact marked verified against a primary document must name one.
  const claims = [
    ...parts.flatMap((p) => p.advancedSpecs.verifiedRefs ?? []),
    ...guides.flatMap((g) => g.verifiedRefs ?? []),
  ];
  for (const c of claims) {
    assert(c.claimZh.trim(), "Empty verified claim");
    assert(c.sourceDocRef.publisher.trim(), "Empty publisher for " + c.claimZh);
    if (c.sourceDocRef.verificationStatus === "verified_primary")
      assert(c.sourceDocRef.url.trim(), "No source URL for " + c.claimZh);
  }
  const symptomIds = new Set(symptoms.map((s) => s.symptomId));
  const principleIds = new Set(principles.map((p) => p.principleId));
  const itemIds = new Set(checks.flatMap((c) => c.items.map((i) => i.itemId)));
  for (const t of topics) {
    target(t.focusPartIds);
    for (const id of t.principleIds)
      assert(principleIds.has(id), "Unknown principle " + id);
    for (const id of t.guideIds) link(id);
    for (const id of t.symptomIds)
      assert(symptomIds.has(id), "Unknown symptom " + id);
    for (const id of t.inspectionItemIds)
      assert(itemIds.has(id), "Unknown inspection item " + id);
    for (const slot of t.extensionSlots)
      assert(slot.slotId && slot.titleZh && slot.noteZh, "Incomplete slot");
  }
  console.log(
    parts.length +
      " part bindings, " +
      guides.length +
      " guides, " +
      guides.flatMap((g) => g.steps).length +
      " steps, " +
      symptoms.length +
      " symptoms, " +
      checks.flatMap((c) => c.items).length +
      " inspection items, " +
      principles.length +
      " principles, " +
      topics.length +
      " topics and " +
      claims.length +
      " primary-source claims verified.",
  );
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

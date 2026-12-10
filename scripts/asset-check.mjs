import { existsSync, readFileSync, readdirSync } from "node:fs";
import ts from "typescript";
import assert from "node:assert/strict";
import { Box3, BoxGeometry, Mesh, Vector3 } from "three";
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
const args = process.argv.slice(2);
const mode = args.length === 0 ? "full" : args[0]?.replace(/^--mode=/, "");
assert(
  args.length === 0 ||
    (args.length === 1 &&
      args[0] === "--mode=" + mode &&
      ["full", "3d", "data", "safety"].includes(mode)),
  "Expected --mode=full|3d|data|safety",
);

const checkGeometry = mode === "full" || mode === "3d";
const server = await createServer({
  server: { middlewareMode: true, ws: false },
  optimizeDeps: { noDiscovery: true, include: [] },
  appType: "custom",
});
try {
  const {
    AssemblyResolver,
    getAllExpectedPartIds,
    defaultSelection,
    SwappableSlotRegistry,
  } = await server.ssrLoadModule("/src/data/assembly.ts");
  const { subsystemPartIds } = await server.ssrLoadModule(
    "/src/data/v2-ids.ts",
  );
  const { L2SubsystemRegistry, buildBench } = await server.ssrLoadModule(
    "/src/engine/subsystems.ts",
  );
  const { VariantBuilderRegistry } = await server.ssrLoadModule(
    "/src/engine/variants/index.ts",
  );
  const { ProceduralBikeAdapter, rearDerailleur, shifterCable } =
    await server.ssrLoadModule("/src/engine/bike.ts");
  const { release } = await server.ssrLoadModule("/src/engine/sceneTypes.ts");
  const v3 = await server.ssrLoadModule("/src/data/v3-ids.ts");
  const detailIds = { ...subsystemPartIds, ...v3.subsystemPartIds };
  const frozen = getAllExpectedPartIds();
  const active = new Set();
  const adapter = new ProceduralBikeAdapter();
  assert.equal(SwappableSlotRegistry.length, 7);
  // Integration must leave no variant parked behind the V1 schema reservation.
  const unactivated = SwappableSlotRegistry.flatMap((s) =>
    s.variants.filter((v) => v.availability === "schema_reserved"),
  );
  assert.deepEqual(
    unactivated.map((v) => v.variantId),
    [],
    "Slot variants still reserved after integration",
  );
  for (const variant of SwappableSlotRegistry.flatMap((s) => s.variants)) {
    if (variant.availability === "implemented_v2")
      assert(
        VariantBuilderRegistry[variant.variantId],
        "No 3D builder for activated variant " + variant.variantId,
      );
  }
  for (const slot of SwappableSlotRegistry) {
    for (const variant of slot.variants) {
      const assembly = AssemblyResolver({
        ...defaultSelection,
        [slot.slotId]: variant.variantId,
      });
      const ids = assembly.map((p) => p.partId);
      assert.equal(
        ids.length,
        new Set(ids).size,
        "Duplicate part in " + variant.variantId,
      );
      assert.deepEqual(
        new Set(
          assembly.filter((p) => p.slotId === slot.slotId).map((p) => p.partId),
        ),
        new Set(variant.partIds),
      );
      ids.forEach((id) => active.add(id));
      if (checkGeometry) {
        const units = await adapter.load(assembly);
        try {
          assert.deepEqual(
            new Set(units.map((u) => u.id)),
            new Set(ids),
            variant.variantId,
          );
          assert(
            units.every((u) => !u.box.isEmpty()),
            "Empty model in " + variant.variantId,
          );
        } finally {
          release(units);
        }
      }
    }
  }
  // Every slot combination the UI can reach must resolve and build cleanly.
  // A selection is unreachable when a variant's `requires` is violated,
  // because changeSlot reverts the dependent slot.
  let combinations = [{}];
  for (const slot of SwappableSlotRegistry)
    combinations = combinations.flatMap((selection) =>
      slot.variants.map((v) => ({
        ...selection,
        [slot.slotId]: v.variantId,
      })),
    );
  const variantById = new Map(
    SwappableSlotRegistry.flatMap((s) => s.variants.map((v) => [v.variantId, v])),
  );
  combinations = combinations.filter((selection) =>
    Object.values(selection).every((id) =>
      Object.entries(variantById.get(id).requires ?? {}).every(
        ([slotId, allowed]) => allowed.includes(selection[slotId]),
      ),
    ),
  );
  if (checkGeometry) {
    const { FRONT_AXLE, CROWN, FORK_LENGTH, tyreGroundOffset, l2Anchors } =
      await server.ssrLoadModule("/src/engine/frameDatums.ts");
    assert.deepEqual(Object.keys(l2Anchors).sort(), Object.keys(subsystemPartIds).sort());
    const nx = (CROWN[0] - FRONT_AXLE[0]) / FORK_LENGTH;
    const ny = (CROWN[1] - FRONT_AXLE[1]) / FORK_LENGTH;
    let minClearance = Infinity, maxGroundError = 0;
    for (const selection of combinations) {
      const label = Object.values(selection).join("+");
      const assembly = AssemblyResolver(selection);
      const ids = assembly.map((p) => p.partId);
      assert.equal(ids.length, new Set(ids).size, "Duplicate part in " + label);
      for (const id of ids) assert(frozen.has(id), "Unfrozen part " + id);
      const units = await adapter.load(assembly);
      try {
        assert.deepEqual(
          new Set(units.map((u) => u.id)),
          new Set(ids),
          label,
        );
        assert(
          units.every((u) => !u.box.isEmpty()),
          "Empty model in " + label,
        );
        const tyres = units.filter(u => u.id === "tires_tubes" || u.id === "tires_tubeless");
        assert.equal(tyres.length, 2);
        const dy = tyreGroundOffset(units);
        for (const tyre of tyres)
          maxGroundError = Math.max(maxGroundError, Math.abs(tyre.origin[1] + tyre.box.min.y + dy));
        const tyre = tyres.find(u => u.origin[0] === FRONT_AXLE[0]);
        const tread = tyre.mesh.geometry.attributes.position;
        let radius = 0, halfWidth = 0;
        for (let i = 0; i < tread.count; i++) {
          radius = Math.max(radius, Math.hypot(tread.getX(i), tread.getY(i)));
          halfWidth = Math.max(halfWidth, Math.abs(tread.getZ(i)));
        }
        // A triangle touching the tyre's lateral envelope must lie wholly
        // beyond its swept radius along the axle-to-crown direction.
        const forkId = assembly.find(p => p.baseId === "suspension_fork").partId;
        const geometry = units.find(u => u.id === forkId).mesh.geometry;
        const vertices = geometry.attributes.position, index = geometry.index;
        let clearance = Infinity;
        for (let i = 0; i < (index?.count ?? vertices.count); i += 3) {
          const ids = [0, 1, 2].map(k => index ? index.getX(i + k) : i + k);
          const zs = ids.map(k => vertices.getZ(k));
          if (Math.min(...zs) > halfWidth || Math.max(...zs) < -halfWidth) continue;
          for (const k of ids)
            clearance = Math.min(clearance, nx * (vertices.getX(k) - FRONT_AXLE[0])
              + ny * (vertices.getY(k) - FRONT_AXLE[1]) - radius);
        }
        assert(Number.isFinite(clearance) && clearance > 0, label + " fork clearance " + clearance);
        minClearance = Math.min(minClearance, clearance);
      } finally {
        release(units);
      }
    }
    assert(maxGroundError <= 0.01);
    assert.equal(combinations.length, 360);
    console.log({ combinations: combinations.length, minClearance, maxGroundError });
  }
  for (const bench of L2SubsystemRegistry) {
    const ids = bench.parts.map((p) => p.id);
    assert.deepEqual(
      [...ids].sort(),
      [...detailIds[bench.id]].sort(),
      bench.id,
    );
    ids.forEach((id) => active.add(id));
    if (checkGeometry) {
      // Include conditional parts even when they are hidden in the default preset.
      const selections = [
        defaultSelection,
        ...SwappableSlotRegistry.flatMap((s) =>
          s.variants.map((v) => ({
            ...defaultSelection,
            [s.slotId]: v.variantId,
          })),
        ),
      ];
      const tested = new Set();
      for (const selection of selections.filter((s) =>
        bench.availableWhen(s),
      )) {
        const parts = bench.parts.filter(
          (p) => !p.availableWhen || p.availableWhen(selection),
        );
        const key = parts.map((p) => p.id).join("/");
        if (tested.has(key)) continue;
        tested.add(key);
        const units = buildBench(bench, selection);
        try {
          const bound = new Set(
            units.flatMap((u) => [
              u.id,
              ...(u.subParts ?? []).map((p) => p.id),
            ]),
          );
          assert(
            parts.every((p) => bound.has(p.id)),
            "Unbound part in " + bench.id,
          );
        } finally {
          release(units);
        }
      }
    }
  }
  if (checkGeometry) {
    const parts = subsystemPartIds.drivetrain_shift
      .filter((id) => id.endsWith("_group"))
      .map((id) => ({
        id,
        subPartId: id.split(".").at(-1),
        axis: [0.1, 0, 0],
      }));
    assert.equal(parts.length, 12);
    const origin = [0, 0, 0];
    const { pickDetail, subPartWorldBox, updateHighlight } = await server.ssrLoadModule(
      "/src/engine/subsystems/interaction.ts",
    );
    const { INTERACTION_STATES: states } = await server.ssrLoadModule("/src/engine/materials.ts");
    const groups = [
      ...rearDerailleur("rear_derailleur", origin, origin),
      ...shifterCable("shifter_cable", origin, origin),
    ];
    // Leave one mesh on the unit itself, sharing an original subgroup material.
    const loose = new Mesh(new BoxGeometry(), groups[0].materials[0]);
    groups[0].mesh.add(loose);
    const disposals = new Map();
    function track(material) {
      if (disposals.has(material)) return;
      disposals.set(material, 0);
      material.addEventListener("dispose", () => disposals.set(material, disposals.get(material) + 1));
    }
    groups.flatMap(u => u.materials).forEach(track);
    const units = buildBench({
      parts: [...parts, { id: "conditional", availableWhen: () => false }],
      buildGroups: () => groups,
    });
    try {
      const bindings = units.flatMap((u) => u.subParts);
      assert.deepEqual(
        new Set(bindings.map((b) => b.object.userData.detailId)),
        new Set(parts.map((p) => p.id)),
      );
      assert(
        bindings.every((b) =>
          b.object.position.toArray().every((v, i) => v === b.origin[i]),
        ),
      );
      const seen = new Set();
      for (const unit of units) {
        const meshes = [];
        unit.mesh.traverse(object => { if (object.isMesh) meshes.push(object); });
        assert.deepEqual(new Set(unit.materials), new Set(meshes.flatMap(mesh => mesh.material)));
        unit.materials.forEach(track);
        for (const binding of unit.subParts) {
          const owned = meshes.filter(mesh => pickDetail(mesh, unit.id) === binding.id);
          assert(owned.length > 0, binding.id);
          assert.deepEqual(new Set(binding.materials), new Set(owned.flatMap(mesh => mesh.material)));
          for (const material of binding.materials) {
            assert(!seen.has(material), "Material shared between pick targets: " + binding.id);
            seen.add(material);
          }
          for (const selected of [true, false]) {
            updateHighlight(unit, selected ? binding.id : "", selected ? "" : binding.id, false);
            const strength = (selected ? states.selected : states.hover).emissive.intensity;
            for (const mesh of meshes)
              assert.equal(mesh.material.emissiveIntensity, owned.includes(mesh) ? strength : 0, binding.id);
          }
        }
      }
      updateHighlight(units[0], units[0].id, "", false);
      assert.equal(loose.material.emissiveIntensity, states.selected.emissive.intensity);
      assert(units[0].subParts.every(p => p.materials.every(m => m.emissiveIntensity === 0)));

      const pulley = bindings.find(b => b.id.endsWith(".guide_pulley_group")).object;
      const cage = bindings.find(b => b.id.endsWith(".cage_and_pulleys_group")).object;
      assert.equal(pulley.parent, cage);
      const center = () => subPartWorldBox(pulley, new Box3()).getCenter(new Vector3());
      const before = center();
      units[0].mesh.position.x += 4;
      cage.position.y += 2;
      pulley.position.z += 0.5;
      assert(center().distanceTo(before.add(new Vector3(4, 2, 0.5))) < 1e-6,
        "Focus must use current assembly and cage transforms before the next render");
    } finally {
      release(units);
    }
    assert([...disposals.values()].every(count => count === 1), "Each owned material must be disposed once");
  }
  const { changeSlot, useView } = await server.ssrLoadModule("/src/state.ts");
  changeSlot("slot.drivetrain_front", "crankset_2x_36_26t");
  changeSlot("slot.drivetrain_rear", "single_speed_kit");
  const single = useView.getState().slotSelection;
  assert.equal(
    single["slot.drivetrain_front"],
    defaultSelection["slot.drivetrain_front"],
  );
  assert(!AssemblyResolver(single).some((p) => p.partId === "shifter_cable"));
  changeSlot("slot.drivetrain_front", "crankset_2x_36_26t");
  const double = useView.getState().slotSelection;
  assert.equal(
    double["slot.drivetrain_rear"],
    defaultSelection["slot.drivetrain_rear"],
  );
  assert(AssemblyResolver(double).some((p) => p.partId === "front_derailleur"));
  console.log(
    mode +
      " mode: " +
      active.size +
      " active bindings, " +
      frozen.size +
      " frozen IDs, " +
      combinations.length +
      " reachable slot combinations.",
  );
  if (mode !== "3d") {
    const data = async (name) =>
      (await server.ssrLoadModule("/src/data/" + name + ".json")).default;
    const [parts, guides, symptoms, checks, principles, topics] =
      await Promise.all(
        [
          "parts-knowledge",
          "repair-maintenance-guides",
          "symptom-mappings",
          "inspection-checklists",
          "mechanical-principles",
          "topics",
        ].map(data),
      );
    const expected = mode === "full" ? active : frozen;
    // User-facing copy must never expose internal placeholders or design-doc notes.
    // Schema enum values are metadata the UI translates before rendering, so
    // those keys are skipped; anywhere else a bare enum id is a real leak.
    const source = ts.createSourceFile("schema.ts", readFileSync("src/data/schema.ts", "utf8"), ts.ScriptTarget.Latest);
    const enumValues = new Set();
    const collect = node => {
      if (ts.isLiteralTypeNode(node) && ts.isStringLiteral(node.literal))
        enumValues.add(node.literal.text);
      else if (!ts.isTypeReferenceNode(node)) ts.forEachChild(node, collect);
    };
    collect(source);
    const enumPatterns = [...enumValues].map(value => [
      value, new RegExp("(?<![A-Za-z0-9_])" + value.replaceAll(".", "\\.") + "(?![A-Za-z0-9_])"),
    ]);
    const admin = /CAPU|(?:28|二十八)\s*楼\s*办公室|考挂|借包.{0,8}(?:财务|缴费)|社团章程|社团行政|社团干部|社费|会费收缴|队内考核|押后考核|社长审批|队委会|队医宝典/i;
    function copyLeak(value) {
      // L2 is also the established UI label for the detail bench in V2 prose.
      const prose = value.replace(/L2 (?=碟片实体)/g, "")
        .replace(/\bsuspension (fork|frame)\b/g, "$1")
        .replace(/\bmechanical (disc|single-piston)\b/g, "$1");
      return /\[待|核验\]|设计书/.test(prose) || admin.test(prose) ||
        enumPatterns.some(([, pattern]) => pattern.test(prose));
    }
    const metadata = new Set(["severity", "verificationStatus", "availability", "category",
      "likelihood", "difficulty", "status", "riskLevel", "supportedRiskLevels", "actionDomain",
      "knowledgeOrigin", "defaultAction", "decisionPriority", "license", "level", "mode", "url"]);
    for (const value of enumValues) assert(copyLeak("状态：" + value), "Missing enum guard: " + value);
    for (const text of ["由社长审批", "须参加押后考核", "CAPU", "上缴社费", "到28楼办公室", "押后考挂", "借包财务缴费"]) assert(copyLeak(text));
    assert(!copyLeak("结伴骑行前检查车轮"));
    const citationGuide = guides.findIndex(g => g.guideId === "repair.front_derailleur_setup");
    const legacyCitationPath = "repair-maintenance-guides[" + citationGuide + "].steps[6].pitfallWarningZh";
    const legacyCitation = "CAPU 押后手册 2.1 第25–28页";
    const leaks = [];
    function scan(node, path, key = "") {
      if (typeof node === "string") {
        // V2 cites its source manual once by its full bibliographic name. This
        // allowance is pinned to that one path: the citation is knowledge-pack
        // content the geometry stage may not edit, and it stops applying the
        // moment the guide is revised or the text moves.
        const copy = path === legacyCitationPath ? node.replace(legacyCitation, "") : node;
        if (admin.test(copy) || (!metadata.has(key) && !/(Id|Ids)$/.test(key) && copyLeak(copy)))
          leaks.push(path + " :: " + node);
      } else if (Array.isArray(node)) node.forEach((v, i) => scan(v, path + "[" + i + "]", key));
      else if (node && typeof node === "object")
        Object.entries(node).forEach(([k, v]) => scan(v, path + "." + k, k));
    }
    const safetyDir = "src/data/safety";
    const hasSafety = existsSync(safetyDir + "/safety-topics.json");
    if (mode === "safety" || (mode === "full" && existsSync(safetyDir))) {
      assert(hasSafety, "Expected V2.1 safety pack in " + safetyDir);
    }
    if (hasSafety && (mode === "full" || mode === "safety")) {
      const loadSafety = name => JSON.parse(readFileSync(safetyDir + "/" + name + ".json", "utf8"));
      for (const [suffix, key, ids, target] of [
        ["topics", "topicId", v3.topicIds, topics], ["guides", "guideId", v3.guideIds, guides],
        ["symptoms", "symptomId", v3.symptomIds, symptoms], ["checklists", "checklistId", v3.checklistIds, checks],
      ]) {
        const records = loadSafety("safety-" + suffix);
        assert.deepEqual(records.map(r => r[key]).sort(), [...ids].sort(), suffix);
        target.push(...records);
      }
      scan(loadSafety("quick-nav-30s"), "quick-nav-30s");
      const risks = loadSafety("risk-levels");
      assert.deepEqual(risks.riskLevels.map(r => r.riskLevel).sort(), ["green", "red", "yellow"]);
      scan(risks, "risk-levels");
      for (const file of readdirSync(safetyDir, { recursive: true })) {
        if (!file.endsWith(".md")) continue;
        const content = readFileSync(safetyDir + "/" + file, "utf8");
        assert(!copyLeak(content.replace(/https?:\/\/[^\s)]+/g, "")), "Copy leak in " + file);
      }
    }
    for (const [name, set] of Object.entries({
      "parts-knowledge": parts,
      "repair-maintenance-guides": guides,
      "symptom-mappings": symptoms,
      "inspection-checklists": checks,
      "mechanical-principles": principles,
      topics,
    }))
      scan(set, name);
    assert.deepEqual(
      leaks,
      [],
      "Internal markers leaked into user-facing copy",
    );
    const knowledgeIds = new Set(parts.map((p) => p.partId));
    assert.equal(knowledgeIds.size, parts.length, "Duplicate knowledge record");
    if (mode === "full") assert.deepEqual(knowledgeIds, expected);
    else {
      // Stage 3 adds guide references against frozen IDs. Stage 4 replaces
      // the parts pack and must cover the entire frozen inventory in one pass.
      const expanded = [...knowledgeIds].some((id) => !active.has(id));
      assert.deepEqual(knowledgeIds, expanded ? expected : active);
    }
    const guideIds = new Set(guides.map((g) => g.guideId));
    const target = (ids, allowEmpty = false) => {
      assert(Array.isArray(ids) && (allowEmpty || ids.length > 0));
      for (const id of ids) assert(expected.has(id), "Unknown part " + id);
    };
    const link = (id) => assert(guideIds.has(id), "Unknown guide " + id);
    for (const p of parts) p.relatedGuideIds.forEach(link);
    const variantIds = new Set(
      SwappableSlotRegistry.flatMap((s) => s.variants.map((v) => v.variantId)),
    );
    for (const g of guides) {
      for (const [slotId, variant] of Object.entries(g.slotRequirements ?? {}))
        assert(
          SwappableSlotRegistry.find((s) => s.slotId === slotId)?.variants.some(
            (v) => v.variantId === variant,
          ),
          "Unknown guide requirement " + slotId + "/" + variant,
        );
      g.steps.forEach((s, i) => {
        assert.equal(s.stepIndex, i + 1);
        if (s.l2ParamsPreset) {
          const keys = v3.simulatorParamKeys[s.enterL2SubsystemId] ?? [];
          for (const [key, value] of Object.entries(s.l2ParamsPreset))
            assert(keys.includes(key) && Number.isFinite(value), "Invalid preset " + key);
        }
        target(s.highlightPartIds, v3.guideIds.includes(g.guideId));
        if (s.enterL2SubsystemId)
          assert(Object.hasOwn(detailIds, s.enterL2SubsystemId));
      });
    }
    for (const s of symptoms)
      for (const c of s.possibleCauses) {
        target(c.targetPartIds, s.category === "rider_safety");
        link(c.recommendedGuideId);
      }
    function checkTargets(item) {
      const nonMechanical = ["rider_safety", "weather"].includes(item.category);
      if (nonMechanical) assert(["red", "yellow", "green"].includes(item.riskLevel), item.itemId);
      target(item.targetPartIds, nonMechanical);
    }
    for (const category of ["rider_safety", "weather"])
      checkTargets({ category, riskLevel: "yellow", targetPartIds: [] });
    assert.throws(() => checkTargets({ category: "braking", targetPartIds: [] }));
    for (const list of checks)
      for (const item of list.items) {
        checkTargets(item);
        if (item.recommendedGuideId) link(item.recommendedGuideId);
      }
    for (const p of principles) {
      for (const [id, override] of Object.entries(p.variantOverrides ?? {})) {
        assert(variantIds.has(id), "Unknown principle variant " + id);
        if (override.highlightPartIds) target(override.highlightPartIds);
        for (const ref of override.whyThisRepair ?? []) link(ref.guideId);
      }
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
      assert(
        c.sourceDocRef.publisher.trim(),
        "Empty publisher for " + c.claimZh,
      );
      if (c.sourceDocRef.verificationStatus === "verified_primary")
        assert(c.sourceDocRef.url.trim(), "No source URL for " + c.claimZh);
    }
    const symptomIds = new Set(symptoms.map((s) => s.symptomId));
    const principleIds = new Set(principles.map((p) => p.principleId));
    const itemIds = new Set(
      checks.flatMap((c) => c.items.map((i) => i.itemId)),
    );
    for (const t of topics) {
      if (v3.topicIds.includes(t.topicId)) {
        assert.equal(t.systemId, "rider_safety");
        assert.deepEqual([...t.supportedRiskLevels].sort(), ["green", "red", "yellow"]);
        assert(t.markdownChapterId?.trim(), t.topicId + " missing chapter");
      }
      target(t.focusPartIds, t.systemId === "rider_safety");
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
  }
  if (checkGeometry) {
    const { GlbAssetAdapter } = await server.ssrLoadModule(
      "/src/engine/GlbAssetAdapter.ts",
    );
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
  }
} finally {
  await server.close();
}

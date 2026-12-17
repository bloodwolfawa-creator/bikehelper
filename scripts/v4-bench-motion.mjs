// Geometry checks for the three manual benches. Exercise the same pose order
// as DetailStage, independently of pointer events and browser frame timing.
import assert from "node:assert/strict";
import { Matrix4, Vector3 } from "three";
import { MeshBVH } from "three-mesh-bvh";
import { createServer } from "vite";
const server = await createServer({
  server: { middlewareMode: true, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] },
});
const tau = Math.PI * 2;
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, a + " != " + b);
let poses = 0, pawls = 0;
try {
  const { buildBench, hubBench, bbBench, forkBench } =
    await server.ssrLoadModule("/src/engine/subsystems/index.ts");
  const { release } = await server.ssrLoadModule("/src/engine/sceneTypes.ts");

  function check(def, run) {
    const units = buildBench(def);
    const defaults = Object.fromEntries(def.controls.map(c => [c.key, c.initial]));
    const part = key => units.find(u => u.id.endsWith("." + key)).mesh;
    function pose(changes = {}, dt = 0, spread = 0) {
      const params = { ...defaults, ...changes };
      for (const unit of units) {
        unit.mesh.position.fromArray(unit.origin).addScaledVector(new Vector3(...unit.major), spread);
        for (const sub of unit.subParts ?? []) {
          sub.object.position.fromArray(sub.origin).addScaledVector(new Vector3(...sub.axis), spread);
        }
        def.animate(unit, params, dt);
        unit.mesh.updateMatrixWorld(true);
        unit.mesh.traverse(child => assert.ok(child.matrixWorld.elements.every(Number.isFinite)));
      }
      poses++;
      return def.evaluateState(params).readings;
    }
    const snapshot = () => {
      const result = [];
      for (const unit of units) unit.mesh.traverse(o => result.push(...o.matrixWorld.elements));
      return result;
    };
    try {
      pose();
      const original = snapshot();
      run(part, pose);
      for (let i = 0; i <= 20; i++) {
        const all = Object.fromEntries(def.controls.map(c => [c.key, c.kind === "slider" ? i / 20 : i % 2]));
        pose(all, 1 / 60, i / 20);
      }
      pose({ _reset: 1 }, 1 / 60);
      assert.deepEqual(snapshot(), original, def.id + " did not return to the original pose");
    } finally { release(units); }
  }

  check(hubBench, (part, pose) => {
    const shell = part("hub_shell"), ring = part("ratchet_ring"), cassette = part("cassette_stack");
    const teeth = new MeshBVH(ring.geometry);
    const tips = part("pawls").children;
    assert.equal(tips.length, 4);
    for (const tip of tips) tip.geometry.boundsTree = new MeshBVH(tip.geometry);
    const locked = pose({ hub_speed: 1 }, 0.5);
    near(locked.hubRpm, 30);
    near(cassette.rotation.z, tau / 4);
    near(shell.rotation.z, cassette.rotation.z);
    const coasting = pose({ drive_mode: 0, hub_speed: 1 }, 0.25);
    near(coasting.toothHz, 12);
    near(coasting.cassetteRpm, 0);
    near(cassette.rotation.z, tau / 4);
    near(shell.rotation.z, 3 * tau / 8);
    const start = tips[0].rotation.z;
    let clicks = 0, prev = start;
    for (let i = 0; i <= 720; i++) {
      pose({ drive_mode: 0, hub_speed: 0, hub_phase: i / 720 });
      near(part("axle").rotation.z, 0);
      near(cassette.rotation.z, tau / 4);
      near(shell.rotation.z, (3 / 8 + i / 720) * tau);
      near(shell.rotation.z, ring.rotation.z);
      near(part("pawls").rotation.z, cassette.rotation.z);
      const angle = tips[0].rotation.z;
      if (angle < prev - 0.1) clicks++;
      prev = angle;
      for (const tip of tips) {
        const transform = new Matrix4().copy(ring.matrixWorld).invert().multiply(tip.matrixWorld);
        assert.equal(teeth.intersectsGeometry(tip.geometry, transform), false, "pawl crossing at " + i);
        pawls++;
      }
    }
    assert.equal(clicks, 24);
    near(prev, start);
    // Forty seconds of coasting cannot create forty seconds of catch-up.
    pose({ drive_mode: 0, hub_speed: 0.84, hub_phase: 1 }, 40);
    const before = cassette.rotation.z;
    pose({ hub_phase: 1, hub_speed: 1 }, 1 / 60);
    assert.ok(cassette.rotation.z - before <= tau / 60 + 1e-8);
    pose({ hub_phase: 1, hub_speed: 1 }, 0.1);
    near(Math.cos(24 * (shell.rotation.z - cassette.rotation.z)), 1);
  });

  check(bbBench, (part, pose) => {
    const spindle = part("drive_crank_spindle");
    near(pose({ crank_spin: 1 }, 0.5).crankRpm, 30);
    near(spindle.rotation.z, tau / 4);
    pose({}, 0.2);
    near(spindle.rotation.z, tau / 4);
    for (let i = 0; i <= 100; i++) {
      const phase = i / 100;
      const state = pose({ crank_phase: phase, bb_preload: phase });
      near(spindle.rotation.z, (phase + 0.25) * tau);
      near(part("left_crank").rotation.z, spindle.rotation.z);
      near(part("chainring").rotation.z, spindle.rotation.z);
      near(part("bb_shell").rotation.z, 0);
      near(state.leftGapMm, 4 * (1 - phase));
      for (const key of ["left_crank", "pinch_bolts", "preload_cap"]) {
        near(part(key).position.z, -0.005 * state.leftGapMm);
      }
    }
  });

  check(forkBench, (part, pose) => {
    const marker = part("stanchions_crown_steerer").getObjectByName("travel-marker");
    for (const lockout of [0, 1]) for (let i = 0; i <= 100; i++) {
      const state = pose({ lockout, compression: i / 100, fork_marker: 0.5 });
      near(state.travelMm, (lockout ? 4.8 : 120) * i / 100);
      near(state.peakMm, Math.max(60, state.travelMm));
      near(marker.position.y, 0.004 * state.peakMm);
      near(part("lowers_arch").position.y, 0.004 * state.travelMm);
      near(part("air_piston_shaft").position.y, 0.004 * state.travelMm);
      near(part("positive_chamber").scale.y * 100, state.positiveVolumePct);
      near(part("negative_chamber").scale.y, 1 + state.travelMm / 38);
    }
  });
  console.log({ poses, pawls, reset: "ok" });
} finally { await server.close(); }

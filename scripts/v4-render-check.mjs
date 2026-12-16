// Node-only regression for the full-precision render path. The browser
// benchmark separately measures frame timing and live WebGL allocations.
import assert from "node:assert/strict";
import { Box3, Matrix4, Scene, Vector3 } from "three";
import { createServer } from "vite";
const server = await createServer({ server: { middlewareMode: true, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] } });
const load = path => server.ssrLoadModule("/src/" + path + ".ts");

function count(scene) {
  let draws = 0, triangles = 0;
  scene.traverseVisible(o => {
    if (!o.isMesh) return;
    draws++;
    const g = o.geometry;
    triangles += (g.index?.count ?? g.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1);
  });
  return { draws, triangles };
}

try {
  const { createHead } = await load("assets/head/geometry/index");
  const { defaultSelection } = await load("data/assembly");
  const { loadBody } = await load("v4/integration/body");
  const { BikeFinish } = await load("v4/integration/finish");
  const { Hoses } = await load("v4/integration/hoses");
  const { solveFront } = await load("motion/steer/index");
  const { planBike } = await load("v4/integration/plan");
  const { compose } = await load("v4/foundation/frame");
  const { clearArea, corners, createFit, fitPoints } = await load("camera/fit/index");
  const head = await createHead("low", defaultSelection);
  const paint = new BikeFinish(), tubes = new Hoses(), scene = new Scene();
  let disposed = 0, cables = 0, poses = 0, eliminated = 0;
  try {
    for (const [selection, n] of [
      [defaultSelection, 3],
      [{ ...defaultSelection, "slot.drivetrain_rear": "single_speed_kit" }, 2],
      [{ ...defaultSelection, "slot.seatpost": "dropper_post_internal",
        "slot.drivetrain_front": "crankset_2x_36_26t" }, 5]
    ]) {
      const body = await loadBody(selection, new AbortController().signal, head, "low");
      try {
        const { frame, visible, focus } = planBike(head.frame, body, "");
        for (const { unit } of body.items) scene.add(unit.mesh);
        paint.mount(scene, body, head);
        const lens = { width: 1280, height: 800, fov: 25, far: 50, margin: 14 };
        const fit = createFit(lens, { focus });
        let original, turned;
        for (const angleDeg of [0, 30, -30, 30, 0]) {
          const pose = solveFront(frame, new Set(), { angleDeg, compressionMm: 0, linesHidden: true });
          const { world } = compose(frame, { motion: () => pose.offsets });
          body.display(world, visible, "");
          const points = frame.anchors.filter(a => focus.has(a.partId)).flatMap(a => {
            const b = new Box3(new Vector3(...a.visibleBox.min), new Vector3(...a.visibleBox.max));
            const delta = world.get(a.partId).clone().multiply(new Matrix4().fromArray(a.world).invert());
            return corners(b, delta);
          });
          assert.deepEqual(fit(frame, world), fitPoints(points, clearArea(frame, lens), lens));

          tubes.update(scene, body, world, true);
          const routes = scene.children.filter(o => /^(brake-hose|control-line)-/.test(o.name));
          assert.equal(routes.length, n);
          const geometry = routes.map(m => m.geometry);
          if (!original) {
            original = geometry;
            for (const g of geometry) g.addEventListener("dispose", () => disposed++);
            cables += n;
          }
          geometry.forEach((g, i) => {
            assert.equal(g, original[i], "unexpected tube allocation");
            assert.ok(routes[i].visible && g.attributes.position.array.every(Number.isFinite));
          });
          if (angleDeg === 30) {
            const vertices = geometry.map(g => g.attributes.position.array.slice());
            if (turned) assert.deepEqual(vertices, turned, "path depends on previous angle");
            turned = vertices;
          }
          tubes.update(scene, body, world, false);
          assert.ok(routes.every(m => !m.visible));
          const saved = [];
          scene.traverse(m => { if (m.isMesh) saved.push([m, m.visible, m.geometry, m.material]); });
          const baseline = count(scene);
          assert.throws(() => paint.draw(0, () => {
            const actual = count(scene);
            assert.equal(actual.triangles, baseline.triangles);
            assert.ok(actual.draws < baseline.draws, "no rigid draw calls merged");
            eliminated += baseline.draws - actual.draws;
            throw Error("simulated render interruption");
          }), /simulated render interruption/);
          for (const [m, shown, g, surface] of saved) {
            assert.equal(m.geometry, g);
            assert.equal(m.material, surface);
            assert.equal(m.visible, shown);
          }
          poses++;
        }
        // A validated frame is still mutable. Never let an earlier success
        // exempt later matrices, reciprocal mates or dependencies from checks.
        for (const mutate of [f => f.anchors[0].rest[0] = NaN,
          f => f.anchors[0].mates.push("unknown"),
          f => f.anchors[0].dependsOn.push(f.anchors[0].partId), f => f.order.reverse()]) {
          const next = structuredClone(frame);
          compose(next);
          mutate(next);
          assert.throws(() => compose(next));
        }
      } finally {
        paint.release();
        body.close();
      }
    }
  } finally {
    tubes.release();
    head.release();
  }
  assert.equal(disposed, cables);
  console.log({ poses, cables, disposed, eliminated });
} finally {
  await server.close();
}

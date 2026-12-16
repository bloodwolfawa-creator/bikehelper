import assert from "node:assert/strict";
import { BufferGeometry, Float32BufferAttribute, Line3, Matrix4, Plane, Vector3 } from "three";
import { MeshBVH } from "three-mesh-bvh";
import { createServer } from "vite";

const stage = await createServer({ server: { middlewareMode: true, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] } });
const load = path => stage.ssrLoadModule("/src/" + path + ".ts");

// Make disposable query geometry. BVH construction must not re-order a live
// mesh's index buffer. Ignore tangency and co-planar faces along slide seals.
function surface(root) {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert(), positions = [], point = new Vector3();
  root.traverse(mesh => {
    if (!mesh.isMesh) return;
    const { index, attributes: { position } } = mesh.geometry;
    const matrix = inv.clone().multiply(mesh.matrixWorld);
    for (let i = 0; i < (index?.count ?? position.count); i++) {
      point.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(matrix);
      positions.push(point.x, point.y, point.z);
    }
  });
  assert(positions.length);
  const geo = new BufferGeometry().setAttribute("position", new Float32BufferAttribute(positions, 3));
  return { root, tree: new MeshBVH(geo) };
}
const plane = new Plane(), line = new Line3(), eps = 1e-6;
function spans(a, b) {
  a.getPlane(plane);
  const d = [b.a, b.b, b.c].map(p => plane.distanceToPoint(p));
  return Math.min(...d) < -eps && Math.max(...d) > eps;
}
function crosses(a, b) {
  return a.tree.bvhcast(b.tree, a.root.matrixWorld.clone().invert().multiply(b.root.matrixWorld), {
    intersectsTriangles(t, u) {
      return spans(t, u) && spans(u, t) && t.intersectsTriangle(u, line) && line.distance() > eps;
    },
  });
}

try {
  const { createHead } = await load("assets/head/geometry/index");
  const { defaultSelection } = await load("data/assembly");
  const base = {...defaultSelection};
  if (process.argv.includes("--coil")) base["slot.fork"]="coil_fork_100mm";
  const { variants } = await load("assets/systems/wheels/index");
  const { loadBody } = await load("v4/integration/body");
  const { solveFront } = await load("motion/steer/index");
  const { previewMm } = await load("motion/fork/index");
  const { compose } = await load("v4/foundation/frame");
  const { mm } = await load("engine/frameDatums");
  const failed = {};
  let poses = 0, pairs = 0;
  for (const detail of ["low", "high"]) {
    const model = await createHead(detail,base);
    const get = key => model.units.find(u => u.id === model.keys[key]).mesh;
    const keys = ["fork", "upperTubeL", "upperTubeR", "legL", "legR", "arch", "wiperL", "wiperR"];
    const head = Object.fromEntries(keys.map(key => [key, surface(get(key))]));
    try {
      for (const wheel of variants) {
        const selection = { ...base, "slot.wheelset": wheel };
        const body = await loadBody(selection, new AbortController().signal, model, detail);
        try {
          const frame = { ...model.frame, order: body.order, anchors: body.anchors };
          const tyre = body.items.find(i => i.anchor.wheel === "front" && i.anchor.role === "tyre");
          const caliper = body.brake.anchors.find(a => a.side === "front" && a.role === "caliper");
          const assembled = { ...head, tyre: surface(tyre.unit.mesh) };
          const staticParts = body.items.filter(i => /^frame\.(down|top)_tube/.test(i.unit.id));
          assert.equal(staticParts.length, 2);
          for (const {unit} of staticParts) assembled[unit.id] = surface(unit.mesh);
          const angles = [-45, -25, 0, 25, 45];
          for (const angleDeg of angles) {
            let home;
            const samples = angleDeg === 0 && wheel === variants[0] ?
              Array.from({ length: previewMm + 1 }, (_, i) => i) : [0, 15, 30, 45, previewMm];
            for (const compressionMm of [...samples, 0]) {
              const pose = solveFront(frame, new Set(), { angleDeg, compressionMm, linesHidden: true });
              assert.deepEqual(pose.actual, { angleDeg, compressionMm });
              const {world} = compose(frame, { motion: () => pose.offsets });
              const move = (root, id) => {
                root.matrixAutoUpdate = false;
                root.matrix.copy(world.get(id));
                root.updateMatrixWorld(true);
              };
              for (const key of keys) move(get(key), model.keys[key]);
              move(tyre.unit.mesh, tyre.anchor.partId);
              for (const {unit, anchor} of staticParts) move(unit.mesh, anchor.partId);
              const locations = [tyre.anchor.partId, caliper.partId, model.keys.arch, model.keys.legL, model.keys.wiperR]
                .map(id => new Vector3().setFromMatrixPosition(world.get(id)));
              home ??= locations;
              const delta = locations[0].clone().sub(home[0]);
              assert(Math.abs(delta.length() - mm(compressionMm)) < 1e-7);
              for (const [i, point] of locations.entries()) {
                assert(point.clone().sub(home[i]).distanceTo(delta) < 1e-7, "travel applied more than once");
              }

              function check(a, b) {
                pairs++;
                if (crosses(assembled[a], assembled[b])) {
                  const pair = [detail, wheel, a, b].join("/");
                  failed[pair] ??= { angleDeg, compressionMm, count: 0 };
                  failed[pair].count++;
                }
              }
              // The arch and uppers have the same relative transforms at all steering angles.
              if (angleDeg === 0 && wheel === variants[0]) {
                for (const a of ["legL", "legR", "arch", "wiperL", "wiperR"]) {
                  check(a, "fork");
                  if (a.startsWith("wiper")) continue; // intended sliding contact
                  check(a, "upperTubeL");
                  check(a, "upperTubeR");
                }
              }
              for (const id of ["fork", "upperTubeL", "upperTubeR", "frame.down_tube", "frame.top_tube"])
                check("tyre", id);
              if (!compressionMm) {
                // The arch and tyre move as one, but the tyre size depends on the wheelset.
                check("tyre", "arch");
              }
              poses++;
            }
          }
        } finally { body.close(); }
      }
    } finally { model.release(); }
  }
  console.log({ fork:base['slot.fork'],previewMm, poses, pairs, failed });
  assert.deepEqual(failed, {});
} finally { await stage.close(); }

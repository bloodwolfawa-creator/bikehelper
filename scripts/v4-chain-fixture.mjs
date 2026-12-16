import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Matrix4, Vector3, Plane, Line3 } from "three";
import { MeshBVH } from "three-mesh-bvh";
import { createServer } from "vite";

const vite = await createServer({
  configFile:false,
  server: { middlewareMode: true, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] },
  appType: "custom",
});
const load = name => vite.ssrLoadModule("/src/" + name + ".ts");
const { createHead } = await load("assets/head/geometry/index");
const { defaultSelection } = await load("data/assembly");
const { loadBody } = await load("v4/integration/body");
const { Motion } = await load("v4/integration/motion");
const { planBike } = await load("v4/integration/plan");
const { compose } = await load("v4/foundation/frame");
const { CHAIN_PITCH: pitch, CHAIN_Z: z, pitchRadius, REAR_X, AXLE_Y } = await load("engine/frameDatums");
const fixtures = JSON.parse(readFileSync("src/v4/integration/release-cases.json", "utf8"));
const chainIds = new Set(["chain_12s", "chain_1x"]);
const position = matrix => new Vector3().setFromMatrixPosition(matrix);
const distance = (a,b) => Math.max(...a.map((v,i) => v.distanceTo(b[i])));

async function bike(selection, detail = "low") {
  const head = await createHead(detail, { ...defaultSelection, "slot.fork": selection["slot.fork"] });
  const body = await loadBody(selection, new AbortController().signal, head, detail);
  const motion = new Motion(body);
  const meshes = body.items.filter(i => chainIds.has(i.unit.id)).map(i => i.unit.mesh);
  assert.equal(meshes.length, 4);
  const matrix = (mesh, index) => mesh.matrixWorld.clone().multiply(new Matrix4().fromArray(mesh.instanceMatrix.array, 16 * index));
  const centers = mesh => Array.from({length: mesh.count}, (_,i) => position(matrix(mesh,i)));
  function draw(progress = 0, dt = 0, running = false) {
    const plan = planBike({...head.frame, progress, level:"assembly", selectedId:null, camera:"auto",
      safeArea:{x:0,y:0,width:1200,height:750}, occlusions:[]}, body, "");
    const frame = motion.sample(plan.frame, plan.offsets, dt, running, {angleDeg:0, compressionMm:0}, false);
    const {world} = compose(frame.presented, {explode:() => frame.explode, motion:frame.motion});
    body.display(world, plan.visible, "");
    frame.displayChain();
    for(const {unit} of body.items) unit.mesh.updateMatrixWorld(true);
    frame.commit();
    assert.ok(meshes.every(m => m.visible));
    return plan.frame;
  }
  return { body, motion, draw, meshes, matrix, centers, close(){body.close(); head.release()} };
}

// All matrices here are the installed, displayed matrices, never the solver's
// target poses. Exclude coplanarity and single-edge contact from penetrations.
const trees = new WeakMap();
const plane = new Plane(), edge = new Line3();
function tree(mesh) {
  const g = mesh.geometry;
  if (!trees.has(g)) {
    const clone = g.clone();
    clone.clearGroups();
    clone.computeBoundingBox();
    trees.set(g, new MeshBVH(clone));
  }
  return trees.get(g);
}
function crosses(triangle, other) {
  triangle.getPlane(plane);
  const distances = [other.a, other.b, other.c].map(v => plane.distanceToPoint(v));
  return Math.min(...distances) < -1e-6 && Math.max(...distances) > 1e-6;
}
function penetrates(a,b,transform) {
  return tree(a).bvhcast(tree(b),transform,{
    intersectsTriangles(t,u) {
      return crosses(t,u) && crosses(u,t) && t.intersectsTriangle(u,edge) && edge.distance()>1e-6;
    }
  });
}
function checkGeometry({body, meshes, matrix},released=false,adjacent=true) {
  const n = meshes[3].count;
  const poses = meshes.map(mesh=>Array.from({length:n},(_,i)=>matrix(mesh,i)));
  const boxes = meshes.map((mesh,k)=>poses[k].map(m=>tree(mesh).geometry.boundingBox.clone().applyMatrix4(m)));
  const stats = {plates:0, hardware:0, front:0, rear:0, pulley:0};
  const sample = {};
  const targets = {front:0,rear:0,pulley:0};
  if(adjacent)for (let i=0; i<n; i++) {
    const inner = i-i%2;
    const outer = i%2 ? inner : (inner+n-2)%n;
    for (const side of [0,1]) {
      if (penetrates(meshes[0], meshes[1], poses[0][outer+side].clone().invert().multiply(poses[1][inner+side]))) stats.plates++;
      for (const k of [0,1]) for (const part of [2,3]) {
        const plate = poses[k][(k===0 ? outer:inner) + side];
        if(penetrates(meshes[k], meshes[part], plate.clone().invert().multiply(poses[part][i]))) stats.hardware++;
      }
    }
    if(penetrates(meshes[2], meshes[3], poses[2][i].clone().invert().multiply(poses[3][i]))) stats.hardware++;
  }
  for (const {unit:{mesh,id}} of body.items) {
    const type = id.startsWith("crankset") ? "front" :
      ["cassette","cassette_12s","single_speed_cog"].includes(id) ? "rear" :
      ["rear_derailleur","chain_tensioner"].includes(id) ? "pulley" : null;
    if(released && chainIds.has(id))continue;
    if(!type && !released)continue;
    mesh.traverseVisible(target=>{
      if(!target.isMesh || (!released && type==="pulley" && target.name!=="11T"))return;
      if(type)targets[type]++;
      const bound=tree(target).geometry.boundingBox.clone().applyMatrix4(target.matrixWorld);
      const inverse=target.matrixWorld.clone().invert();
      meshes.forEach((part,k)=>{
        boxes[k].forEach((box,i)=>{
          if(!box.intersectsBox(bound))return;
          if(penetrates(target,part,inverse.clone().multiply(poses[k][i]))) {
            if(!type)throw Error("Chain intersects "+id+" / "+target.name+" k="+k+" i="+i);
            stats[type]++;
            sample[type]??=[id,target.parent?.name,target.name,k,i,position(poses[k][i]).toArray()];
          }
        });
      });
    });
  }
  assert.ok(targets.front && targets.rear && targets.pulley);
  assert.deepEqual(stats, {plates:0, hardware:0, front:0, rear:0, pulley:0},JSON.stringify({stats,sample}));
  return stats;
}

export { vite, load, defaultSelection, fixtures, pitch, z, pitchRadius, REAR_X, AXLE_Y, bike, distance, checkGeometry };

// Cross product of road options in a real (low detail) assembly. The slower
// motion sweep and high-detail clearances are covered by the subsystem tests.
import assert from "node:assert/strict";
import { bike, load, vite } from "./v4-chain-fixture.mjs";
const {roadKeys,roadOptions,roadSelection,roadCogs,roadIdentity}=await load("data/road");
const {garageSelection}=await load("v4/integration/garage");
const {configId}=await load("features/link/rear");
const {config}=await load("v4/integration/pilot");

try {
  const old={...roadSelection};
  for(const k of roadKeys){
    delete old[k];
    assert.equal(garageSelection({...roadSelection,[k]:"999"}),undefined);
  }
  assert.deepEqual(garageSelection(old),roadSelection);
  assert.equal(roadIdentity(old),roadIdentity(roadSelection));
  assert.equal(garageSelection({...roadSelection,"slot.fork":"coil_fork_100mm"}),undefined);
  const variants=roadKeys.reduce((all,k)=>all.flatMap(s=>roadOptions[k].map(n=>({...s,[k]:String(n)}))),[old]);
  const seen=new Set();
  for(const selection of variants){
    assert.deepEqual(garageSelection(selection),selection);
    const key=configId(selection);
    assert.equal(config(selection),key);
    assert.ok(!seen.has(key));
    const b=await bike(selection);
    try{
      const drive=b.body.drive;
      assert.ok(drive.supported);
      assert.deepEqual(drive.gearing.options,roadCogs(selection));
      b.draw();
      b.draw(0,1/30,true);
      for(const side of ["front","rear"])assert.ok(b.motion.brake[side].chain);
      assert.ok(b.motion.brake.state.rear.axis.omega>0||b.motion.brake.state.rear.axis.omega<0);
      assert.ok(b.meshes.every(mesh=>mesh.instanceMatrix.array.every(Number.isFinite)));
      seen.add(key);
    }finally{b.close()}
  }
  assert.equal(seen.size,144);
  console.log(seen.size,"distinct road builds, drive, brake bindings, old profiles and invalid variants passed");
}finally{await vite.close()}

import assert from "node:assert/strict";
import { Matrix4, Vector3 } from "three";
import { vite, load, defaultSelection, pitchRadius, z, REAR_X, AXLE_Y } from "./v4-chain-fixture.mjs";

const { roadSelection, ROAD_COGS } = await load("data/road");
const { buildBench } = await load("engine/subsystems/index");
const { release } = await load("engine/sceneTypes");
const { RIM } = await load("engine/frameDatums");
const { RD_PULLEY_TIP, RD_CHAIN_PLANE_Z } = await load("engine/bike");
const { drivetrainTunerBench: bench, readDrivetrain, gearsFor, cogZ, GEARS } =
  await load("engine/simulators/drivetrainTuner");
const near = (a,b,eps=1e-6) => assert.ok(Math.abs(a-b)<eps, a+" != "+b);

function exercise(road) {
  const units=buildBench(bench,road?roadSelection:defaultSelection);
  const unit=id=>units.find(u=>u.id===id).mesh;
  const guide=unit("rear_derailleur").getObjectByName("guide_pulley_group");
  const cassette=unit("l2.drivetrain.cassette");
  const rollers=unit("l2.drivetrain.chain").children[1];
  const params={_road:Number(road),_reset:0};
  const row=gearsFor(params), last=row.length-1;
  function step(reset) {
    if(reset)params._reset++;
    for(const u of units) {
      u.mesh.position.fromArray(u.origin);
      for(const part of u.subParts)part.object.position.fromArray(part.origin);
      bench.animate(u,params,1/60);
      u.mesh.updateMatrixWorld(true);
    }
    assert.ok(rollers.count>100 && rollers.count<180);
    assert.ok(rollers.instanceMatrix.array.every(Number.isFinite));
    return guide.getWorldPosition(new Vector3());
  }
  try {
    assert.deepEqual(row,road?[...ROAD_COGS].reverse():GEARS);
    if(road)assert.deepEqual(cassette.children.filter(c=>c.userData.teeth).map(c=>c.userData.teeth),ROAD_COGS);
    // Exercise the cached solver across model switches with all controls absent.
    const initial=readDrivetrain(params);
    assert.equal(initial.readings.lowLimit,last);
    assert.equal(initial.readings.cogTeeth,row[last]);
    assert.equal(initial.warnings.length,0);
    for(let i=0;i<=last;i++){
      params.gearIndex=i;
      for(const gap of [0,6,9,12,16]) {
        params.bGapMm=gap;
        const result=readDrivetrain(params);
        near(result.readings.bGapMm,gap);
        assert.equal(result.readings.cogTeeth,row[i]);
        assert.deepEqual(result.warnings.map(w=>w.code),gap<6?["b_gap_tight"]:gap>12?["b_gap_loose"]:[]);
        const point=step(true), plane=cogZ(i,last)+z-RD_CHAIN_PLANE_Z;
        const matrix=new Matrix4();
        rollers.getMatrixAt(0,matrix);
        near(matrix.elements[14],plane);
        if(road) {
          near(point.z,plane);
          near(cassette.getObjectByName("drive.cog."+row[i]).position.z,plane);
          if(i===last){
            const free=Math.hypot(point.x-REAR_X,point.y-AXLE_Y)-pitchRadius(ROAD_COGS[0])-.0035-RD_PULLEY_TIP;
            near(free*622/(2*RIM),gap);
          }
        }
      }
    }
    // Sweep through the fractional gear positions used in continuous motion.
    params.bGapMm=9;
    params.gearIndex=0;
    for(let i=0;i<70;i++)step(false);
    const errors=(p)=>readDrivetrain({...params,...p}).warnings.map(w=>w.code);
    assert.ok(errors({highLimit:-1.5}).includes("chain_drop_out"));
    assert.ok(errors({gearIndex:last,lowLimit:last+1.5}).includes("spoke_strike"));
    assert.ok(errors({gearIndex:last,lowLimit:last-1}).includes("l_limit_tight"));
    assert.equal(readDrivetrain({...params,gearIndex:last,cableClamped:0}).readings.cogTeeth,row[0]);
    console.log({road,gears:row.length,gapSamples:row.length*5});
  } finally { release(units); }
}

try {
  for(const road of [true,false,true])exercise(road);
} finally { await vite.close(); }

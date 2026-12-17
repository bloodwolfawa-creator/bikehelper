import assert from "node:assert/strict";
import { Matrix4, Vector3 } from "three";
import { vite, load, defaultSelection, pitchRadius, z, REAR_X, AXLE_Y } from "./v4-chain-fixture.mjs";

const { roadSelection, roadCogs } = await load("data/road");
const { buildBench, hubBench } = await load("engine/subsystems/index");
const { release } = await load("engine/sceneTypes");
const { RIM } = await load("engine/frameDatums");
const { RD_PULLEY_TIP, RD_CHAIN_PLANE_Z } = await load("engine/bike");
const { drivetrainTunerBench: bench, readDrivetrain, gearsFor, cogZ, GEARS } =
  await load("engine/simulators/drivetrainTuner");
const near = (a,b,eps=1e-6) => assert.ok(Math.abs(a-b)<eps, a+" != "+b);

// The freehub bench merges all sprockets into one mesh. Read each pair
// of faces in axial order and compare their tip radii to the gear list.
function checkHub(selection,cogs) {
  const units=buildBench(hubBench,selection);
  try {
    const p=units.find(u=>u.id==="l2.hub.cassette_stack").mesh.geometry.attributes.position;
    const radius=new Map();
    for(let i=0;i<p.count;i++){
      const z=p.getZ(i);
      radius.set(z,Math.max(radius.get(z)??0,Math.hypot(p.getX(i),p.getY(i))));
    }
    const faces=[...radius.keys()].sort((a,b)=>b-a).map(z=>radius.get(z));
    assert.equal(faces.length,cogs.length*2);
    cogs.forEach((n,i)=>{
      near(faces[2*i],faces[2*i+1]);
      near(faces[2*i]/faces.at(-1),n/cogs.at(-1));
    });
  } finally { release(units); }
}

function exercise(max) {
  const road=!!max;
  const selection=road?{...roadSelection,"road.cassette":String(max)}:defaultSelection;
  const cogs=roadCogs(selection);
  if(road)checkHub(selection,cogs);
  const units=buildBench(bench,selection);
  const unit=id=>units.find(u=>u.id===id).mesh;
  const guide=unit("rear_derailleur").getObjectByName("guide_pulley_group");
  const cassette=unit("l2.drivetrain.cassette");
  const rollers=unit("l2.drivetrain.chain").children[1];
  const params={_road:Number(road),_roadCassette:max,_reset:0};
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
    assert.deepEqual(row,road?[...cogs].reverse():GEARS);
    if(road)assert.deepEqual(cassette.children.filter(c=>c.userData.teeth).map(c=>c.userData.teeth),cogs);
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
            const free=Math.hypot(point.x-REAR_X,point.y-AXLE_Y)-pitchRadius(cogs[0])-.0035-RD_PULLEY_TIP;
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
    console.log({road,max,gears:row.length,gapSamples:row.length*5});
  } finally { release(units); }
}

try {
  for(const max of [34,30,32,null,34])exercise(max);
} finally { await vite.close(); }

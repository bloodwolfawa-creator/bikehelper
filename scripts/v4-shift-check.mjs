import assert from "node:assert/strict";
import { Vector3 } from "three";
import { vite, load, defaultSelection, fixtures, pitch, z, pitchRadius, REAR_X, AXLE_Y, bike, distance, checkGeometry } from "./v4-chain-fixture.mjs";


const { releaseEnd }=await load("motion/drive/feed");
const { RING_SPACING }=await load("engine/variants/drivetrainFront");
const { BB }=await load("engine/frameDatums");
const full=process.argv.includes("--full");
const expected=[
  [51,45,38,32,28,24,21,18,15,13,11],
  [51,45,39,33,28,24,21,18,16,14,12,10]
];

async function exercise(selection,detail) {
  const b=await bike(selection,detail);
  const {draw,body,centers,meshes}=b;
  const drive=body.drive, g=drive.gearing;
  const status={name:body.drivetrain.config,detail,quick:body.drivetrain.quick,
    steps:0,ticks:0,pitch:0,jump:0,guide:0};
  try{
    draw();
    assert.ok(drive.supported && g);
    assert.equal(drive.shiftTo(37),false);
    if(g.teeth===18){
      assert.equal(g.options.length,1);
      assert.equal(drive.shiftTo(51),false);
      assert.equal(drive.shiftRingTo(26),false);
      return;
    }
    const rows=expected[selection["slot.drivetrain_rear"].includes("12s")?1:0];
    assert.deepEqual(g.options,rows);
    const big=g.ring;
    const bearing=body.drivetrain.units.find(u=>u.id==="rear_derailleur").mesh
      .getObjectByName("guide_pulley_group");
    const lane=()=>bearing.getWorldPosition(new Vector3()).z;
    const pins=()=>centers(meshes[3]);
    const n=meshes[3].count;
    const dt=1/60;
    function verify(ring,teeth) {
      assert.equal(g.shifting,false);
      assert.equal(g.ring,ring);
      assert.equal(g.teeth,teeth);
      assert.equal(drive.sample.teeth,teeth);
      assert.equal(drive.sample.chainStatus,"active");
      assert.ok(Math.abs(g.ratio-ring/teeth)<1e-10);
      const gear=body.drivetrain.joints.find(j=>j.id==="drive.cog."+teeth);
      assert.ok(gear);
      assert.ok(Math.abs(lane()-gear.pivot[2])<1e-6);
      const isSeated=(a,x,y,z,teeth)=>Math.abs(a.z-z)<1e-6 &&
        Math.abs(Math.hypot(a.x-x,a.y-y)-pitchRadius(teeth))<.00070;
      assert.ok(pins().filter(v=>isSeated(v,REAR_X,AXLE_Y,gear.pivot[2],teeth)).length>=2);
      assert.ok(pins().filter(v=>isSeated(v,BB[0],BB[1],z-(ring===26?RING_SPACING:0),ring)).length>=8);
      if(full)checkGeometry(b,true);
      const before=drive.sample.phase;
      draw(0,dt,true);
      const after=drive.sample.phase;
      assert.ok(Math.abs((after.wheelRad-before.wheelRad)/(after.crankRad-before.crankRad)-g.ratio)<1e-8);
    }
    function shift(ring,teeth){
      const front=ring!==g.ring;
      const first=pins(), old=lane();
      assert.ok(front?drive.shiftRingTo(ring):drive.shiftTo(teeth));
      assert.ok(g.shifting);
      assert.equal(g.target,teeth);
      assert.equal(g.ringTarget,ring);
      draw(0,0,true);
      assert.ok(distance(first,pins())<1e-7);
      let frames=0, midway=false, previous=pins(), last=drive.sample.phase;
      const stages=new Set();
      while(g.shifting){
        assert.ok(++frames<1600);
        draw(0,dt,true);
        const now=drive.sample.phase;
        assert.ok(now.crankRad<last.crankRad && now.wheelRad<last.wheelRad);
        assert.ok(Math.abs((now.wheelRad-last.wheelRad)-(now.cassetteRad-last.cassetteRad))<1e-8);
        assert.ok(now.chainTravel>last.chainTravel);
        const current=pins();
        assert.equal(current.length,n);
        status.jump=Math.max(status.jump,distance(previous,current));
        for(let i=0;i<n;i++)
          status.pitch=Math.max(status.pitch,Math.abs(current[i].distanceTo(current[(i+1)%n])-pitch));
        if(g.progress>.35 && g.progress<.65){
          if(front)assert.ok(g.frontTravel>0 && g.frontTravel<1);
          else assert.ok(Math.abs(lane()-old)>.00005 || stages.size>0);
          midway=true;
        }
        if(g.progress>=.4 && !stages.has(g.from) && g.shifting){
          stages.add(g.from);
          // Locking a coupled rear wheel must suspend both the chain
          // and the transfer, even if the user keeps pedalling.
          if(b.motion.brake?.rear.chain){
            const t=g.progress;
            b.motion.setPressure("rear",1,0);
            draw(0,.05,true);
            assert.equal(g.progress,t);
            assert.ok(distance(current,pins())<1e-7);
            assert.deepEqual(drive.sample.phase,now);
            b.motion.setPressure("rear",0,50);
          }
          draw(0,.1,false);
          assert.ok(distance(current,pins())<1e-7);
          assert.deepEqual(drive.sample.phase,now);
          // A second redraw with zero elapsed time may not advance the shift.
          draw(0,0,true);
          assert.deepEqual(drive.sample.phase,now);
        }
        previous=current;last=now;
      }
      assert.ok(midway);
      status.guide=Math.max(status.guide,Math.abs(lane()-old));
      status.steps++;status.ticks+=frames;
      verify(ring,teeth);
    }
    draw(0,dt,true);
    verify(big,rows[0]);
    for(const t of rows.slice(1))shift(big,t);
    drive.setCadence(100);
    shift(big,51);
    if(big===36){
      shift(26,51);
      assert.deepEqual(g.options,rows.filter(t=>t>=24));
      assert.equal(drive.shiftTo(10),false);
      assert.equal(drive.restoreGear(26,18),false);
      shift(26,24);
      shift(36,24);
      assert.ok(drive.restoreGear(26,45));
      draw();
      verify(26,45);
    }
    const saved=pins();
    draw(releaseEnd);
    const rollers=centers(meshes[2]);
    assert.equal(pins().filter((p,i)=>p.distanceTo(rollers[i])>.001).length,2);
    draw();
    assert.ok(distance(saved,pins())<1e-7);
    assert.ok(status.guide>.06 && status.jump<.12 && status.pitch<.0015,JSON.stringify(status));
    console.log(status);
  }finally{b.close()}
}

// Independent display samples. The rear sweep probes lift and seating
// on every adjacent cog pair. Front samples include the full bike body,
// including the seat tube, frame and tyre. This is sampled geometry,
// not a claim of analytical continuous collision detection.
async function sweep(){
  let rear=0,front=0;
  for(const selection of [defaultSelection,fixtures[1].selection]){
    const b=await bike(selection),drive=b.body.drive,g=drive.gearing;
    try{
      for(const [i,to] of g.options.entries()){
        if(!i)continue;
        const from=g.options[i-1];
        assert.ok(drive.setTeeth(from));
        b.draw();
        assert.ok(drive.shiftTo(to));
        const seconds=Math.max(16,.54*Math.max(from,to))/g.ring;
        for(let k=1;k<=20;k++){
          b.draw(0,seconds/20,true);
          if(k<=5 || k>=15){checkGeometry(b,false,false);rear++}
        }
        assert.equal(g.teeth,to);
      }
    }finally{b.close()}
  }
  const b=await bike(fixtures[1].selection), drive=b.body.drive, g=drive.gearing;
  try{
    for(const teeth of [51,24])for(const ring of [26,36]){
      assert.ok(drive.setTeeth(teeth));
      b.draw();
      assert.ok(drive.shiftRingTo(ring));
      for(let k=1;k<=20;k++){
        b.draw(0,1.04/20,true);
        checkGeometry(b,true,false);
        front++;
      }
      assert.equal(g.ring,ring);
    }
  }finally{b.close()}
  assert.equal(rear,231);
  assert.equal(front,80);
  console.log({rear,front,intersections:0});
}

try{
  if(process.argv.includes("--sweep"))await sweep();
  for(const {selection} of fixtures){
    await exercise(selection,"low");
    if(full)await exercise({...selection,"slot.rear_frame":"hardtail_alloy_29",
      "slot.wheelset":"wheelset_29_boost_ta_tube"},"high");
  }
}finally{await vite.close()}

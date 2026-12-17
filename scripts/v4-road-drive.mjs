import assert from "node:assert/strict";
import { Vector3 } from "three";
import { bike, load, pitch, z, pitchRadius, REAR_X, AXLE_Y, checkGeometry, distance, vite } from "./v4-chain-fixture.mjs";

const {roadSelection, ROAD_RINGS, ROAD_COGS, roadCogs, roadOptions}=await load("data/road");
const {releaseEnd}=await load("motion/drive/feed");
const {BB}=await load("engine/frameDatums");
const {RING_SPACING}=await load("engine/variants/drivetrainFront");
const near=(a,b,eps=1e-7)=>assert.ok(Math.abs(a-b)<eps,a+" != "+b);
const full=process.argv.includes("--full");

async function exercise(detail,selection) {
  const cogs=roadCogs(selection), max=cogs[0];
  const b=await bike(selection,detail);
  const {body,draw,centers,meshes}=b, drive=body.drive, g=drive.gearing;
  const guide=body.drivetrain.units.find(u=>u.id==="rear_derailleur").mesh.getObjectByName("guide_pulley_group");
  const pulley=()=>guide.getWorldPosition(new Vector3());
  const pins=()=>centers(meshes[3]);
  const tick=(dt=1/60)=>draw(0,dt,true);
  const phase=()=>drive.sample.phase;
  let steps=0, frames=0, maxError=0, maxJump=0;
  function verify(ring,cog) {
    assert.equal(g.shifting,false);
    assert.equal(g.ring,ring);
    assert.equal(g.teeth,cog);
    assert.equal(drive.sample.chainStatus,"active");
    assert.equal(drive.fault,"");
    assert.equal(drive.symptom,"");
    assert.deepEqual(g.options,cogs);
    near(g.ratio,ring/cog);
    const axle=body.drivetrain.joints.find(j=>j.id==="drive.cog."+cog).pivot;
    near(pulley().z,axle[2]);
    const seated=(teeth,x,y,lane)=>pins().filter(v=>Math.abs(v.z-lane)<1e-6 &&
      Math.abs(Math.hypot(v.x-x,v.y-y)-pitchRadius(teeth))<.0007).length;
    assert.ok(seated(cog,REAR_X,AXLE_Y,axle[2])>=2);
    assert.ok(seated(ring,BB[0],BB[1],z-(ring===34?RING_SPACING:0))>=8);
    if(full)checkGeometry(b,true,false);
    const before=phase();
    tick();
    near((phase().wheelRad-before.wheelRad)/(phase().crankRad-before.crankRad),ring/cog);
  }
  function finish() {
    let previous=pins(), ticks=0;
    const stages=new Set();
    while(g.shifting) {
      assert.ok(++ticks<1200);
      const before=phase();
      tick();
      assert.ok(phase().crankRad<before.crankRad && phase().wheelRad<before.wheelRad);
      const current=pins();
      assert.equal(current.length,134);
      for(const [i,v] of current.entries())maxError=Math.max(maxError,Math.abs(v.distanceTo(current[(i+1)%current.length])-pitch));
      maxJump=Math.max(maxJump,distance(current,previous));
      previous=current;
      if(g.progress>.4 && g.shifting && !stages.has(g.from)) {
        stages.add(g.from);
        const held=phase();
        draw(0,.1,false);
        assert.deepEqual(phase(),held);
        if(b.motion.brake?.rear.chain){
          b.motion.setPressure("rear",1,0);
          tick(.1);
          assert.deepEqual(phase(),held);
          b.motion.setPressure("rear",0,50);
        }
      }
    }
    frames+=ticks;
    steps+=stages.size;
    return stages.size;
  }
  try {
    tick();
    assert.ok(drive.supported);
    assert.deepEqual(g.rings,[50,34]);
    assert.equal(g.teeth,max);
    assert.equal(cogs.length,12);
    assert.equal(cogs.at(-1),11);
    assert.equal(drive.restoreGear(36,51),false);
    for(const ring of ROAD_RINGS){
      if(g.ring!==ring) {
        assert.ok(drive.shiftRingTo(ring));
        finish();
      }
      const row=ring===50?cogs:[...cogs].reverse();
      for(const cog of row){
        if(cog!==g.teeth){
          assert.ok(drive.shiftTo(cog));
          finish();
        }
        verify(ring,cog);
      }
    }
    // Full strokes must still visit every intermediate tooth count.
    drive.setCadence(100);
    assert.ok(drive.shiftTo(11));
    assert.equal(finish(),11);
    verify(34,11);
    assert.ok(drive.shiftRingTo(50));
    finish();
    assert.ok(drive.shiftTo(max));
    assert.equal(finish(),11);
    verify(50,max);
    assert.ok(maxError<.0015 && maxJump<.12,JSON.stringify({maxError,maxJump}));
    const saved=pins();
    draw(releaseEnd);
    draw();
    assert.ok(distance(saved,pins())<1e-7);
    drive.setCadence(60);
    const tune=p=>{drive.setTuning(p);draw()};
    const original=pulley();
    tune({bGapMm:6});
    assert.ok(pulley().distanceTo(original)>.001);
    tune({bGapMm:0});
    tick(.32+3/50);
    assert.match(drive.symptom,/打齿/);
    tune();
    near(pulley().distanceTo(original),0);
    verify(50,max);
    for(const ring of ROAD_RINGS){
      assert.ok(drive.restoreGear(ring,17));
      tune({barrelTurns:-1.5});
      const before=phase();
      tick(.32+3/ring);
      assert.match(drive.symptom,/跳链/);
      tick(3/ring+.01);
      const nominal=(phase().crankRad-before.crankRad)*ring/17;
      near(phase().wheelRad-before.wheelRad,nominal+2*Math.PI/17);
      assert.ok(drive.shiftTo(15));
      assert.match(drive.symptom,/迟滞/);
      finish();
      tune();
      verify(ring,15);
    }
    let frontSamples=0;
    if(full && detail==="low"){
      // At mid-shift the strand rises above the larger ring. Check the
      // clamp, both links, both cage bridges and the rest of the bike.
      for(const from of ROAD_RINGS)for(const cog of [max,cogs[4],11]){
        assert.ok(drive.restoreGear(from,cog));
        draw();
        const to=from===50?34:50;
        assert.ok(drive.shiftRingTo(to));
        for(let i=1;i<20;i++){
          tick(1.04/20);
          checkGeometry(b,true,false);
          frontSamples++;
        }
        tick(.053);
        assert.equal(g.ring,to);
      }
    }
    console.log({detail,max,steps,frames,maxError,maxJump,frontSamples});
  } finally { b.close(); }
}
// Optional slow pass checks entry and exit at each tooth count. The middle
// of the hand-off runs above both sprockets and is covered by the pitch test.
async function sweepRear(selection) {
  const cogs=roadCogs(selection);
  const b=await bike(selection), drive=b.body.drive;
  let rearSamples=0;
  try {
    for(const ring of ROAD_RINGS){
      for(const row of [cogs,[...cogs].reverse()]){
        for(const [i,from] of row.slice(0,-1).entries()){
          const to=row[i+1];
          assert.ok(drive.restoreGear(ring,from));
          b.draw();
          assert.ok(drive.shiftTo(to));
          const duration=Math.max(16,.54*from,.54*to)/ring;
          for(let j=1;j<20;j++){
            b.draw(0,duration/20,true);
            if(j<=4 || j>=16){
              checkGeometry(b,false,false);
              rearSamples++;
            }
          }
          b.draw(0,.06,true);
          assert.equal(drive.gearing.teeth,to);
        }
      }
    }
    assert.equal(rearSamples,352);
    console.log({rearSamples});
  } finally { b.close(); }
}

try {
  assert.deepEqual(roadCogs(roadSelection),ROAD_COGS);
  for(const max of roadOptions["road.cassette"]){
    const selection={...roadSelection,"road.cassette":String(max)};
    assert.equal(roadCogs(selection)[0],max);
    await exercise("low",selection);
    if(process.argv.includes("--sweep"))await sweepRear(selection);
    if(full)await exercise("high",selection);
  }
} finally { await vite.close(); }

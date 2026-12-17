import assert from "node:assert/strict";
import { vite, defaultSelection, fixtures, pitch, z, pitchRadius, REAR_X, AXLE_Y, bike, distance, checkGeometry } from "./v4-chain-fixture.mjs";

const full = process.argv.includes("--full");
const path = new Set([1e-8,.01,.018,.019,.04,.105,.14,.258,.268,.278,.29,.30,.35,.43,.75,1]);
if (full) {
  for (let i=1; i<=50; i++) path.add(i/1000);
  for (let i=1; i<=100; i++) path.add(i/100);
}
const forward = [...path].sort((a,b)=>a-b);
const backwards = [...forward].reverse();

async function observe(selection, detail, gear) {
  const b=await bike(selection,detail);
  const {draw,meshes,centers,body}=b;
  try {
    const drive=body.drive;
    assert.ok(drive.supported && drive.canFeed);
    const {ring,options}=drive.gearing;
    const teeth = gear ?? options[0];
    assert.equal(drive.setTeeth(37),false);
    assert.equal(drive.setTeeth(teeth),true);
    const pins=()=>centers(meshes[3]);
    const n=meshes[3].count;
    assert.equal(n,teeth===18 ? 108 : ring===32 ? 130 : 132);
    // Loading a saved, already-exploded view must consume a pending 45T
    // selection before previewing the feed, even without a prior ride draw.
    draw(.258);
    const loaded=centers(meshes[2]);
    assert.equal(pins().filter((v,i)=>v.distanceTo(loaded[i])>.001).length,2);
    draw();
    draw(.258);
    assert.ok(distance(loaded,centers(meshes[2]))<1e-7);
    // A direct jump must give the same coil and lifted loose pins as
    // arriving by the cached branch, in either direction, without drift.
    const instances=()=>meshes.map(m=>m.instanceMatrix.array.slice());
    for(const t of [.267,.288,.371,.91]){
      draw();draw(t);
      const expected=instances();
      draw(.34);draw(1);draw(t);
      assert.deepEqual(instances(),expected,"history-dependent open strand");
      draw(.02);draw(t);
      assert.deepEqual(instances(),expected,"stale strand after rethreading");
    }
    draw();
    const summary={detail,n,config:body.drivetrain.config,quick:body.drivetrain.quick,
      teeth,first:0,rewind:0,restore:0,openPitch:0,pitchError:0};
    // Verify actual roller seating on the selected cog, including the
    // re-clocked 45T path. A changed gear label is insufficient.
    function verifyPose() {
      const points=pins();
      assert.ok(distance(points,centers(meshes[2]))<1e-7);
      const seated=points.filter(p=>Math.abs(Math.hypot(p.x-REAR_X,p.y-AXLE_Y)-pitchRadius(teeth))<.0002 &&
        Math.abs(p.z-z-(teeth===45?.011:0))<1e-6);
      assert.ok(seated.length>teeth/4);
      for(let i=0;i<n;i++){
        const delta=Math.abs(points[i].distanceTo(points[(i+1)%n])-pitch);
        summary.pitchError=Math.max(summary.pitchError,delta);
      }
      checkGeometry(b);
    }
    for(let phase=0;phase<=8;phase++){
      if(phase){
        const angle=drive.sample?.phase.crankRad??0;
        draw(0,.05,true);
        assert.equal(drive.sample.chainStatus,"active");
        assert.equal(drive.sample.teeth,teeth);
        assert.ok(Math.abs(drive.sample.phase.crankRad-angle+Math.PI/10)<1e-8);
        assert.ok(Math.abs(drive.sample.rates.ratio-ring/teeth)<1e-8);
      }
      const moving=pins();
      draw();
      const rest=pins();
      if(phase)assert.ok(distance(moving,rest)<1e-8);
      verifyPose();
      const witness=new Map();
      const snapshot=()=>meshes.flatMap(m=>Array.from({length:n},(_,i)=>b.matrix(m,i)));
      const error=(a,c)=>{
        let max=0;
        for(let i=0;i<a.length;i++) for(let k=0;k<16;k++)
          max=Math.max(max,Math.abs(a[i].elements[k]-c[i].elements[k]));
        return max;
      };
      const installed=snapshot();
      const stopped=drive.sample?.phase.crankRad;
      for(const t of forward){
        draw(t);
        const current=snapshot();
        witness.set(t,current);
        if(t===forward[0])summary.first=Math.max(summary.first,error(installed,current));
        assert.equal(drive.sample?.phase.crankRad,stopped);
        // A single outer pair and its two pins leave together. The other
        // n-1 links must retain their roller spacing, even in the coil.
        const roller=centers(meshes[2]);
        const open=roller.map((v,i)=>Math.abs(v.distanceTo(roller[(i+1)%n])-pitch))
          .sort((a,b)=>b-a);
        summary.openPitch=Math.max(summary.openPitch,open[1]);
        if(t>=.258)assert.ok(open[0]>.20);
        if(t>=.018)assert.equal(pins().filter((v,i)=>v.distanceTo(roller[i])>.001).length,2);
        if(t===.04){draw(t); assert.ok(error(current,snapshot())<1e-8)}
        if(!phase && [.01,.105,.258].includes(t))checkGeometry(b,true);
      }
      for(const t of backwards){
        draw(t);
        summary.rewind=Math.max(summary.rewind,error(witness.get(t),snapshot()));
      }
      draw();
      summary.restore=Math.max(summary.restore,error(installed,snapshot()));
    }
    for(const rpm of [30,100]){
      drive.setCadence(rpm);
      const angle=drive.sample.phase.crankRad;
      draw(0,.017,true);
      assert.ok(Math.abs(drive.sample.phase.crankRad-angle+.017*rpm*Math.PI/30)<1e-8);
      verifyPose();
    }
    if(options.includes(45)){
      draw();
      const previous=pins(), {crankRad,wheelRad}=drive.sample.phase;
      for(const next of [teeth===45?51:45, teeth]){
        assert.ok(drive.setTeeth(next));
        draw();
        assert.equal(drive.sample.teeth,next);
        assert.equal(drive.sample.chainStatus,"active");
        assert.equal(drive.sample.phase.crankRad,crankRad);
        assert.equal(drive.sample.phase.wheelRad,wheelRad);
        checkGeometry(b);
      }
      assert.ok(distance(previous,pins())<1e-7);
    }
    console.log(summary);
    assert.ok(summary.first<1e-6);
    assert.ok(Math.max(summary.rewind,summary.restore)<1e-8);
    // The original even-count path resamples curved and straight sections.
    assert.ok(summary.pitchError<.001 && summary.openPitch<.001);
  } finally { b.close(); }
}

try {
  const runs=[];
  const axle="wheelset_29_boost_ta_tube";
  for(const detail of full ? ["low","high"] : ["low"]){
    for(const {selection} of fixtures){
      const setup=selection["slot.wheelset"]==="wheelset_275_qr_tube" ? {...selection,"slot.wheelset":axle}:selection;
      runs.push([setup,detail]);
      if (full) {
        for(const frame of ["hardtail_alloy_29","full_sus_horst_29"]){
          runs.push([{...selection,"slot.rear_frame":frame,"slot.wheelset":"wheelset_275_qr_tube"},detail]);
          if(frame!==setup["slot.rear_frame"])runs.push([{...setup,"slot.rear_frame":frame},detail]);
        }
      }
    }
    runs.push([defaultSelection,detail,45]);
  }
  assert.equal(runs.length,full?42:6);
  // Contiguous, one-based shards let independent workers share a dense run.
  const shard=process.argv.find(s=>s.startsWith("--shard="))?.slice(8)??"1/1";
  assert.match(shard,/^\d+\/\d+$/);
  const [k,total]=shard.split("/").map(Number);
  assert.ok(k>=1 && k<=total && total<=runs.length);
  const start=Math.floor((k-1)*runs.length/total),end=Math.floor(k*runs.length/total);
  for(let i=start;i<end;i++){
    const [selection,detail,teeth]=runs[i];
    console.log("case",i+1,"of",runs.length,selection["slot.rear_frame"],selection["slot.wheelset"]);
    await observe(selection,detail,teeth);
  }
  console.log({shard,passed:end-start,positions:forward.length});
} finally { await vite.close(); }

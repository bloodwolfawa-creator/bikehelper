import assert from "node:assert/strict";
import { Vector3 } from "three";
import { bike, fixtures, vite, load, REAR_X, AXLE_Y, pitchRadius, pitch, distance } from "./v4-chain-fixture.mjs";

const { releaseEnd }=await load("motion/drive/feed");
const TAU=2*Math.PI;
const near=(a,b,eps=1e-8)=>assert.ok(Math.abs(a-b)<eps,`${a} != ${b}`);

async function exercise(selection) {
  const b=await bike(selection);
  const {draw,body,centers,meshes}=b;
  const drive=body.drive, g=drive.gearing;
  const tick=(dt=1/60)=>draw(0,dt,true);
  const pins=()=>centers(meshes[3]);
  const phase=()=>drive.sample.phase;
  function healthy() {
    assert.equal(drive.fault,"");
    assert.equal(drive.symptom,"");
    assert.equal(drive.requestedTeeth,g.teeth);
    assert.equal(g.shifting,false);
    near(g.ratio,g.ring/g.teeth);
  }
  function finish() {
    let frames=0;
    while(g.shifting){
      assert.ok(++frames<1200);
      tick();
    }
    return frames;
  }
  try{
    tick();
    const rows=g.options, big=g.ring;
    healthy();
    if(rows.length===1){
      drive.setTuning({cableClamped:0,barrelTurns:2,bGapMm:0});
      tick(.41);
      healthy();
      assert.equal(g.teeth,18);
      assert.equal(drive.shiftTo(51),false);
      console.log(body.drivetrain.config,"unaffected");
      return;
    }
    const guide=body.drivetrain.units.find(u=>u.id==="rear_derailleur").mesh
      .getObjectByName("guide_pulley_group");
    const lane=()=>guide.getWorldPosition(new Vector3()).z;
    const radius=()=>Math.min(...pins().filter(v=>v.x<REAR_X).map(v=>Math.hypot(v.x-REAR_X,v.y-AXLE_Y)));
    const tune=params=>{drive.setTuning(params);draw()};
    const installed=phase();
    tune({barrelTurns:.25,bGapMm:12,gearIndex:0});
    healthy();
    assert.deepEqual(phase(),installed);
    assert.ok(drive.shiftTo(rows[1]));
    const normal=finish();
    healthy();
    assert.ok(drive.setTeeth(51));
    tune({barrelTurns:-.5});
    assert.match(drive.fault,/微调/);
    assert.ok(drive.shiftTo(rows[1]));
    assert.match(drive.symptom,/迟滞/);
    const delayed=finish();
    assert.ok(delayed>normal*1.4);
    assert.equal(g.teeth,rows[1]);

    // Inspect the rendered chain, actual pulley pivot and output phase.
    // Every transmission, including the shorter 26T cage window, must
    // lose one tooth while the crank advances by the full six pitches.
    let skips=0;
    for(const ring of big===36?[big,26]:[big]){
      for(const cog of rows.filter(t=>ring!==26 || t>=24)){
        assert.ok(drive.restoreGear(ring,cog));
        tune({barrelTurns:-1.5});
        const z=lane(), r=pitchRadius(cog);
        const gear=body.drivetrain.joints.find(j=>j.id==="drive.cog."+cog);
        assert.ok(z>gear.pivot[2]+.002,`untrimmed pulley ${ring}/${cog}`);
        near(radius(),r,.001);
        const before=phase();
        tick(.32+3/ring);
        assert.equal(g.shifting,false);
        assert.match(drive.symptom,/跳链/);
        assert.ok(g.ratio<.6*ring/cog);
        near(Math.abs(lane()-z),.003,1e-6);
        assert.ok(radius()>r+.009,`${ring}/${cog}: ${radius()-r}`);
        const raised=pins(), held=phase();
        for(let i=0;i<raised.length;i++)near(raised[i].distanceTo(raised[(i+1)%raised.length]),pitch,.001);
        if(skips===0){
          draw(0,.16,false);
          assert.deepEqual(phase(),held);
          if(b.motion.brake?.rear.chain){
            b.motion.setPressure("rear",1,0);
            tick(.1);
            assert.deepEqual(phase(),held);
            b.motion.setPressure("rear",0,50);
          }
          draw(releaseEnd);
          draw();
          assert.ok(distance(raised,pins())<1e-7);
          assert.deepEqual(phase(),held);
        }
        tick(3/ring+.01);
        near(radius(),r,.001);
        assert.equal(drive.symptom,"");
        const after=phase();
        const nominal=(after.crankRad-before.crankRad)*ring/cog;
        near(after.wheelRad-before.wheelRad,nominal+TAU/cog);
        near(after.cassetteRad-before.cassetteRad,nominal+TAU/cog);
        near(after.chainTravel-before.chainTravel,-nominal*cog*pitch/TAU);
        skips++;
      }
    }
    // A mid-skip command waits for re-engagement and still terminates.
    assert.ok(drive.restoreGear(big,51));
    tune();
    const normalGap=guide.getWorldPosition(new Vector3());
    tune({bGapMm:3});
    assert.ok(guide.getWorldPosition(new Vector3()).distanceTo(normalGap)>.001,"B gap motion");
    tick(.32+3/big);
    assert.match(drive.symptom,/打齿/);
    assert.ok(drive.shiftTo(rows[1]));
    assert.ok(g.shifting);
    assert.ok(finish()>normal);
    assert.equal(g.teeth,rows[1]);
    tune({bGapMm:15});
    assert.match(drive.fault,/过大/);
    tick(.32+3/big);
    assert.match(drive.symptom,/跳链/);
    tune({bGapMm:6,barrelTurns:-.25});
    healthy();
    near(radius(),pitchRadius(g.teeth),.001);
    const repaired=phase();
    for(let i=0;i<60;i++){tick();healthy()}
    near(phase().wheelRad-repaired.wheelRad,-TAU*big/g.teeth);

    tune({lowLimit:9});
    assert.ok(drive.shiftTo(51));
    assert.match(drive.fault,/L 限位/);
    assert.match(drive.symptom,/不到位/);
    assert.equal(g.shifting,false);
    assert.equal(g.teeth,rows[1]);
    assert.equal(drive.requestedTeeth,51);
    tune();
    healthy();
    assert.equal(g.teeth,51);
    tune({highLimit:2});
    assert.ok(drive.setTeeth(rows.at(-1)));
    assert.equal(g.teeth,rows.at(-3));
    assert.equal(drive.requestedTeeth,rows.at(-1));
    tune({highLimit:-1});
    tick(.32+3/big);
    assert.match(drive.symptom,/跳链/);
    tune({cableClamped:0,shiftInput:3});
    assert.match(drive.fault,/指拨卷线/);
    assert.ok(drive.shiftTo(51));
    assert.equal(g.teeth,rows.at(-1));
    assert.equal(g.shifting,false);
    assert.equal(drive.requestedTeeth,51);
    if(big===36){
      assert.ok(drive.restoreGear(26,51));
      assert.equal(g.teeth,24);
      assert.ok(drive.shiftRingTo(36));
      finish();
      assert.equal(g.teeth,rows.at(-1));
    }
    tune();
    healthy();
    assert.equal(g.teeth,51);
    // The tight and loose ends of B screw travel must leave enough slack
    // to return to 51T, including a double chainring's longest transfer.
    for(const barrelTurns of [-2,2])for(const bGapMm of [0,16]){
      tune({barrelTurns,bGapMm});
      tick(.32+3/big);
      assert.ok(radius()>pitchRadius(51)+.009);
      if(big===36){
        assert.ok(drive.shiftRingTo(26));
        finish();
        assert.equal(g.ring,26);
        assert.ok(drive.shiftRingTo(36));
        finish();
        assert.equal(g.ring,36);
      }
      assert.ok(drive.shiftTo(rows[2]));
      tick(.11);
      assert.ok(drive.shiftTo(51));
      finish();
      assert.equal(g.teeth,51);
    }
    tune();
    healthy();
    console.log(body.drivetrain.config,{skips,normal,delayed});
  }finally{b.close()}
}

try{
  for(const {selection} of fixtures)await exercise(selection);
}finally{await vite.close()}

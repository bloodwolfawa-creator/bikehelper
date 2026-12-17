import assert from "node:assert/strict";
import { bike, defaultSelection, vite, load } from "./v4-chain-fixture.mjs";

const rest = {angleDeg:0,compressionMm:0};
const command = {angleDeg:30,compressionMm:60};
const near = (a,b)=>assert.ok(Math.abs(a-b)<1e-8, a+" != "+b);

try {
  const {Motion} = await load("v4/integration/motion");
  const {compose} = await load("v4/foundation/frame");
  const {frontTune} = await load("v4/integration/frontTune");
  const {hydraulic,mechanical} = await load("data/assembly");
  const {solveDiscBrake} = await load("engine/simulators/discBrakeTuner");
  const {sampleBrake,initialBrake} = await load("motion/brake/index");
  const {advanceFront} = await load("motion/steer/index");
  const selection = {...defaultSelection,"slot.fork":"air_suspension_120mm_boost"};
  const neutral = {headset_threadless:{topCapPreload:0.5,stemClampLeft:1,stemClampRight:1,spacerHeightMm:15},
    air_suspension_fork:{lockout:0,_slow:0,compression:1},hydraulic_disc:{caliperOffset:0,leverTravel:1}};
  for(const settings of [{},neutral]){
    const normal=frontTune(settings,selection);
    assert.deepEqual(normal.faults,{});
    assert.equal(normal.brake,undefined);
    for(const pull of [0,0.5,1]) assert.equal(normal.resistance(pull),pull);
    assert.deepEqual(normal.pose(command,rest,0.05,true,false).target,command);
  }
  const lock={air_suspension_fork:{lockout:1}};
  for(const fork of ["coil_fork_100mm","rigid_carbon_fork"]){
    const tune=frontTune(lock,{...selection,"slot.fork":fork});
    assert.deepEqual(tune.faults,{});
  }
  const locked=frontTune(lock,selection);
  const underLoad=locked.pose(command,rest,0.05,false,false);
  near(underLoad.target.compressionMm,2.4);
  underLoad.commit();
  assert.equal(locked.easing,false);
  assert.ok(locked.symptom);
  const tight=frontTune({headset_threadless:{topCapPreload:0.4,effectivePreload:1},
    air_suspension_fork:{_slow:1}},selection);
  const initial={angleDeg:0,compressionMm:60}, target={angleDeg:30,compressionMm:0};
  const first=tight.pose(target,initial,0.1,false,false);
  assert.equal(tight.easing,false);
  assert.ok(first.target.angleDeg>0 && first.target.angleDeg<target.angleDeg);
  assert.ok(first.target.compressionMm>0 && first.target.compressionMm<initial.compressionMm);
  // Independent of the number of rendered frames, including camera-only previews.
  let pose=initial;
  for(let i=0;i<6;i++){
    const tick=tight.pose(target,pose,1/60,false,false);
    tick.commit();
    pose=tick.target;
  }
  near(pose.angleDeg,first.target.angleDeg);
  near(pose.compressionMm,first.target.compressionMm);
  assert.equal(tight.easing,true);
  for(let i=0;i<150 && tight.easing;i++){
    const tick=tight.pose(target,pose,1/60,false,false);
    tick.commit();
    pose=tick.target;
  }
  assert.deepEqual(pose,target);
  assert.equal(tight.easing,false);
  assert.equal(tight.symptom,"");
  for(const headset_threadless of [{effectivePreload:0},{spacerHeightMm:10},{stemClampRight:0}]){
    const loose=frontTune({headset_threadless},selection);
    const one=loose.pose(rest,rest,0.05,true,false);
    assert.notEqual(one.target.angleDeg,0);
    assert.deepEqual(loose.pose(rest,rest,0.05,true,false).target,one.target);
    one.commit();
    assert.ok(loose.symptom);
    const park=loose.pose(rest,one.target,0.05,true,true);
    assert.deepEqual(park.target,rest);
    park.commit();
    assert.equal(loose.symptom,"");
    assert.deepEqual(loose.pose(rest,rest,0.05,false,false).target,rest);
  }

  const pair=value=>({front:value,rear:value});
  const z=(offsets,id)=>offsets.get(id)?.elements[14]??0;
  for(const [brakeType,model] of [hydraulic,mechanical].entries()){
    const slots={...selection,"slot.brakes":model};
    const configure=params=>frontTune({hydraulic_disc:{brakeType,...params}},slots);
    assert.equal(configure({brakeType:1-brakeType,caliperOffset:0.5}).brake,undefined);
    assert.ok(configure({bleedPortOpen:1}).resistance(1)<0.5);
    if(brakeType){
      assert.ok(configure({fixedPadTurns:1}).resistance(0)>0);
      assert.ok(configure({fixedPadTurns:-1}).resistance(1)<0.5);
    }
    const b=await bike(slots);
    try{
      const frame=b.draw();
      const steering=advanceFront(frame,new Set(),{...underLoad.target,linesHidden:true},rest,{step:1});
      near(steering.actual.compressionMm,2.4);
      const seed=initialBrake(pair(-8));
      function coast(tune,pull,previous=seed,paused=false){
        return sampleBrake(previous,frame,new Set(),{dt:0.1,selection:slots,paused,
          pressure:pair(pull),source:pair({kind:"coast"}),tuning:tune.brake});
      }
      const clean=configure({caliperOffset:0});
      if(brakeType){
        const contact=configure({caliperOffset:0.3,fixedPadTurns:2});
        for(const pull of [0,1]){
          const {offsets,rear:{chain}}=coast(contact,pull);
          near(chain.innerGap+z(offsets,chain.caliper)+z(offsets,chain.inner),1e-6);
        }
      }
      for(const caliperOffset of [-0.6,-0.4,0.4,0.6]){
        const bad=configure({caliperOffset});
        const rub=coast(bad,0);
        assert.ok(bad.faults.hydraulic_disc);
        assert.ok(bad.resistance(0)>0);
        assert.equal(rub.state.rear.axis.pull,0);
        assert.ok(Math.abs(rub.state.rear.axis.omega)<8);
        const full=solveDiscBrake({brakeType,caliperOffset,leverTravel:1});
        assert.equal(coast(bad,1).state.rear.axis.omega===0,full.clamped);
        const corrected=coast(clean,0,rub.state);
        near(corrected.state.rear.axis.omega,rub.state.rear.axis.omega);
        for(const side of ["front","rear"]){
          const chain=rub[side].chain;
          assert.ok(chain);
          assert.equal(Math.sign(z(rub.offsets,chain.caliper)),Math.sign(caliperOffset));
          assert.equal(corrected.offsets.has(chain.caliper),false);
          assert.equal(coast(bad,0,seed,true).offsets.has(chain.caliper),false);
          for(const pull of [0,0.5,1]){
            const {offsets}=coast(bad,pull);
            const shift=z(offsets,chain.caliper);
            assert.ok(shift+z(offsets,chain.outer)<chain.outerGap);
            assert.ok(shift+z(offsets,chain.inner)>-chain.innerGap);
            assert.ok([...offsets.keys()].every(id=>!steering.offsets.has(id)));
          }
        }
      }
      // A single attenuated phase must drive crank, chain and rear wheel.
      // Lock, release, park and remount on this same body, then compare to
      // an identical clean bike at the default cadence.
      function tick(clock,dt=1/60,parking=false){
        const view=clock.sample(frame,new Map(),dt,true,command,parking);
        compose(view.presented,{explode:()=>view.explode,motion:view.motion});
        view.commit();
        return Math.abs(clock.brake.state.rear.axis.omega);
      }
      tick(b.motion);
      const base=tick(b.motion);
      assert.ok(base>0);
      const fault=new Motion(b.body,b.motion,undefined,false,{...lock,
        hydraulic_disc:{caliperOffset:0.4,brakeType},headset_threadless:{topCapPreload:0}});
      tick(fault,0);
      const expected=base*(1-fault.tuneFront.resistance(0));
      assert.ok(expected<base);
      near(tick(fault),expected);
      near(fault.actual.compressionMm,2.4);
      assert.notEqual(fault.actual.angleDeg,command.angleDeg);
      fault.setPressure("rear",1,0);
      near(tick(fault),0);
      fault.setPressure("rear",0,0);
      near(tick(fault),expected);
      tick(fault,1/60,true);
      assert.deepEqual(fault.actual,rest);
      assert.equal(fault.symptom,"");
      const fixed=new Motion(b.body,fault,undefined,false,neutral);
      tick(fixed,0);
      near(tick(fixed),base);
      assert.deepEqual(fixed.actual,command);
      assert.deepEqual(fixed.issues,{});
    }finally{b.close()}
  }
  console.log("Front tuning verified: preload, lockout, rebound, both disc brakes and recovery.");
} finally {
  await vite.close();
}

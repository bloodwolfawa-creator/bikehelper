import {sample,sim,specimen,close,assert} from "./sandbox-kit.mjs";
const {effects,thread,grip,operate,fresh,checkedState,ridingSetup,Trial,runsTrue,hostInTray,ringAt}=sim;
const no=r=>assert(!r.fault,JSON.stringify(r));
const refuses=r=>assert(r.fault,JSON.stringify(r));
{
  const {apply,lift,spin,install,w,s}=sample();
  const check=()=>effects(w,s);
  no(spin("capBolt",-13));no(lift("cap"));refuses(lift("stem"));refuses(lift("fork"));
  assert.equal(check().stop.length,0);
  no(spin("faceBolt0",-11,4));no(spin("postBolt",-12,4));
  no(install("postBolt","faceBolt0"));
  refuses(spin("faceBolt0",13,4));
  const q=thread(w,s,"faceBolt0");
  assert(q.clearance>0&&!q.load&&!q.held&&check().stop.length);
  no(install("postBolt"));
  refuses(spin("postBolt",12,4));
  assert.equal(thread(w,s,"postBolt").held,false);
  no(spin("postBolt",-15,4));no(spin("faceBolt0",-14,4));
  no(install("faceBolt0","postBolt"));no(install("faceBolt0"));
  no(spin("postBolt",11,4));no(spin("faceBolt0",12,4));assert.deepEqual(s.exchange,{});
  assert.equal(check().stop.length,0);
}
{
  const {apply,lift,spin,install,w,s}=sample();
  for(const side of ["left","right"]){
    const dir=side==="left"?1:-1;
    no(apply(side+"Pedal","wrench",dir*12,15));assert(s.tray[side+"Pedal"]);
    refuses(install(side+"Pedal",side==="left"?"rightPedal":"leftPedal"));
    no(install(side+"Pedal"));no(apply(side+"Pedal","wrench",-dir*12,15));
  }
  assert(!effects(w,s).lost);
  no(spin("armPinch0",-2));no(spin("armPinch1",-2));
  no(apply("preload","preload",-10));refuses(lift("leftArm"));
  no(apply("safetyPlate","hand",-1));no(lift("leftArm"));
  refuses(lift("crank"));no(apply("quickLink","pliers",-1));no(lift("crank"));
  assert.equal(hostInTray(w,s,"rightPedal"),"crank");assert.equal(hostInTray(w,s,"leftPedal"),"leftArm");
  no(apply("rightCup","bb",14));no(apply("leftCup","bb",-14));no(lift("bb"));
}
{
  const d=specimen(true,false,28);d.ring=50;
  const {apply,w,s}=sample({rings:[34,50]},d);
  assert.equal(w.rings[1],34);
  no(apply("leftShift","hand",-1));assert(s.small&&ringAt(w,s)===50);
  sim.pedal(w,s,.12);assert(ringAt(w,s)>34&&ringAt(w,s)<50);
  sim.pedal(w,s,.45);close(ringAt(w,s),34);
  const trial=new Trial(w.d,ridingSetup(w,s));
  close(trial.s.ring,34);trial.rolling=true;trial.front();trial.tick(.04);assert(trial.s.ring<50);
  trial.tick(3);close(trial.s.ring,50);assert(trial.travel>0);
  for(let i=0;i<150;i++){
    const old=trial.position;
    trial.target(i%2?0:w.d.cogs.length-1);close(old,trial.position);
    trial.tick(.023);assert(Number.isFinite(trial.f.v));
  }
}
console.log("thread handedness, unmatched screw lengths, safety plate, captive parts, continuous double chainring and uninterrupted reversals OK");

{
  const {apply,lift,spin,install,w,s}=sample();
  const hollow=()=>effects(w,s).stop.length>0;
  no(spin("capBolt",-12));no(lift("cap"));close(s.head,1);
  no(spin("stemPinch0",-1,4));close(s.head,1);
  no(spin("stemPinch1",-1,4));close(s.head,0);
  refuses(lift("stem"));
  for(let i=0;i<4;i++)no(spin("faceBolt"+i,-10,4));
  no(lift("face"));refuses(lift("bar"));
  for(const side of ["front","rear"])no(apply(side+"Union","wrench",-10,8));
  no(spin("clamp",-1,4));no(lift("shiftCable"));no(lift("bar"));
  assert.equal(hostInTray(w,s,"shifter"),"bar");no(lift("stem"));no(lift("spacers"));
  no(lift("headset"));no(lift("splitRing"));no(lift("fork"));assert(hollow());
  assert.equal(hostInTray(w,s,"frontRotor"),"fork");
  no(lift("lowerRace"));refuses(install("fork"));no(install("lowerRace"));no(install("fork"));
  no(install("splitRing"));no(install("headset"));no(install("spacers"));no(install("stem"));
  no(install("bar"));no(install("face"));no(install("cap"));no(install("capBolt"));
  no(spin("capBolt",13));close(s.head,1);
  for(let i=0;i<4;i++){no(install("faceBolt"+i));no(spin("faceBolt"+i,12,4))}
  for(let i=0;i<2;i++)no(spin("stemPinch"+i,3,4));
  no(install("shiftCable"));no(spin("clamp",2,4));
  for(const side of ["front","rear"]){
    no(install(side+"Union"));no(apply(side+"Union","wrench",10,8));
    assert(effects(w,s).losses[side]>.6);
    const c=side+"Caliper",l=side+"Lever";
    refuses(apply(c,"bleed",4));no(spin(side+"Axle",-12,6));no(lift(side+"Wheel"));
    no(spin(side+"PadPin",-9,3));no(lift(side+"Pads"));
    refuses(apply(c,"bleed",4));no(apply(c,"block"));refuses(install(side+"Pads"));
    refuses(apply(c,"bleed",4));no(apply(l,"bleed",1));
    no(apply(c,"bleed",4));no(apply(c,"block"));no(install(side+"Pads"));
    no(install(side+"PadPin"));no(spin(side+"PadPin",9,3));
    no(install(side+"Wheel"));no(install(side+"Axle"));no(spin(side+"Axle",10,6));
    assert(effects(w,s).stop.some(v=>v.includes("油杯")));no(apply(l,"bleed",-1));
    close(effects(w,s).losses[side],0);
  }
  assert(!hollow());assert.deepEqual(s.tray,{});
}
{
  const {apply,lift,spin,install,w,s}=sample();
  refuses(spin("leftFoot",-1));refuses(lift("lowers"));
  no(apply("airValve","hand",20));no(spin("leftFoot",-14));no(spin("rightFoot",-14));
  refuses(lift("lowers"));no(apply("frontUnion","wrench",-10,8));
  no(lift("lowers"));refuses(install("leftFoot"));assert.equal(hostInTray(w,s,"frontWheel"),"lowers");
  no(install("lowers"));no(install("leftFoot"));no(install("rightFoot"));
  no(spin("leftFoot",12));no(spin("rightFoot",12));
  no(spin("frontCaliper0",-10));no(spin("frontCaliper1",-10));no(lift("frontCaliper"));
  no(spin("frontPadPin",-8,3));no(lift("frontPads"));no(lift("frontPadSpring"));
  no(lift("frontInboard"));assert.equal(effects(w,s).losses.front,1);
  no(install("frontInboard"));no(install("frontPadSpring"));no(install("frontPads"));
  no(install("frontPadPin"));no(spin("frontPadPin",8,3));no(install("frontCaliper"));
  no(spin("rearAxle",-10,6));no(lift("rearWheel"));
  for(const k of ["shockEye","shockFoot","rockerPivot","rockerEye","swingEye"])no(spin(k,-10,6));
  no(lift("shock"));no(lift("link"));refuses(lift("rocker"));refuses(lift("leftLink"));
  refuses(install("swingEye"));assert(effects(w,s).stop.some(x=>x.includes("悬架")));
  no(spin("leftRockerEye",-10,6));refuses(lift("leftLink"));
  no(spin("leftSwingEye",-10,6));no(lift("leftLink"));no(lift("rocker"));
  for(const id of ["shock","rocker","link","leftLink"])no(install(id));
  for(const k of ["shockEye","shockFoot","rockerPivot","rockerEye","swingEye","leftRockerEye","leftSwingEye"]){no(install(k));no(spin(k,10,6))}
  assert(!effects(w,s).stop.some(x=>x.includes("悬架")));
}
{
  const {apply,lift,spin,install,w,s}=sample();
  const star=(i,t)=>apply("frontDiscBolt"+i,"star",t,25);
  no(spin("frontAxle",-10,6));no(lift("frontWheel"));
  for(const i of [0,3,1,4,2])no(star(i,-10));
  refuses(lift("frontRotor"));no(star(5,-10));no(lift("frontRotor"));refuses(install("frontDiscBolt0"));
  refuses(apply("frontBearingL","puller"));no(lift("frontEndR"));no(lift("frontEndL"));no(lift("frontSpindle"));
  no(apply("frontBearingL","puller"));refuses(install("frontBearingL"));no(apply("frontBearingL","press"));
  for(const id of ["frontSpindle","frontEndR","frontEndL","frontRotor"])no(install(id));
  for(const i of [0,3,1,4,2,5]){no(install("frontDiscBolt"+i));no(star(i,10))}
  no(apply("frontValve","hand",9));no(apply("frontTyre","lever",-1));no(lift("frontTube"));
  no(apply("frontTyre","lever",-1));no(lift("frontTyre"));
  refuses(lift("frontNipple6"));refuses(lift("frontSpoke6"));
  refuses(apply("frontNipple6","nipple",-4));const slack=runsTrue(w,"front",s.front);
  assert(slack>.3);refuses(lift("frontNipple6"));
  refuses(apply("frontNipple6","nipple",4-sim.engagedTurns));
  close(runsTrue(w,"front",s.front),slack);
  refuses(lift("frontNipple6"));no(lift("frontTape"));
  no(lift("frontNipple6"));no(lift("frontSpoke6"));refuses(install("frontNipple6"));
  no(install("frontSpoke6"));no(install("frontNipple6"));no(apply("frontSpoke6","nipple",sim.engagedTurns));
  close(runsTrue(w,"front",s.front),0);no(install("frontTape"));no(install("frontTyre"));no(apply("frontTyre","lever",1));
  no(install("frontTube"));no(apply("frontTyre","lever",1));no(apply("frontValve","pump",12));
  no(install("frontWheel"));no(install("frontAxle"));no(spin("frontAxle",10,6));
  assert.deepEqual(s.tray,{});assert.deepEqual(effects(w,s).stop,[]);
}
{
  const {apply,lift,install,w,s}=sample({quick:true,mechanical:true});
  no(apply("frontAxle","hand",-1));no(apply("frontNut","hand",-10));assert(s.tray.frontNut);
  no(lift("frontAxle"));refuses(install("frontNut"));no(install("frontAxle"));
  no(install("frontNut"));no(apply("frontNut","hand",8));no(apply("frontAxle","hand",1));
  assert.deepEqual(effects(w,s).stop,[]);
  refuses(apply("frontInPad","hex",2,5));assert(effects(w,s).rub>0);no(apply("frontInPad","hex",-2,5));
  close(effects(w,s).rub,0);refuses(apply("frontCaliper","bleed",2));
}
{
  const d={...specimen(),rack:"stay",load:12,frontLoad:25,balance:50};
  const {w,s,lift,install,spin}=sample({},d);
  const before=ridingSetup(w,s).payload.mass;
  assert(before>12);
  no(lift("leftBag"));assert(ridingSetup(w,s).payload.mass<before-4.5);
  no(spin("leftRackBolt",-12,4));no(spin("rightRackBolt",-12,4));no(lift("rack"));
  assert.equal(hostInTray(w,s,"rightBag"),"rack");assert(ridingSetup(w,s).payload.mass<before-9);
  no(install("leftBag"));assert.equal(hostInTray(w,s,"leftBag"),"rack");no(install("rack"));
  close(ridingSetup(w,s).payload.mass,before);
}
console.log("Steerer preload, fork, suspension links, hub press fit, spoke, hydraulic and mechanical brakes, six-bolt rotor, QR and loaded rack OK");

{
  const {w,s,apply,spin}=sample();
  const h=new sim.HandLoad();
  for(let i=0;i<70;i++)h.step(w,s,1/60,"front",1);
  const front=h.front.q;assert(front>.005&&front<.06);close(h.rear.q,0);
  for(let i=0;i<240;i++)h.step(w,s,1/60);
  close(h.front.q,0);assert(!h.moving);
  s.front.gas*=1.8;
  for(let i=0;i<70;i++)h.step(w,s,1/60,"front",1);
  assert(h.front.q<front*.8);h.clear();
  for(let i=0;i<70;i++)h.step(w,s,1/60,"rear",1);
  assert(h.rear.q>.003&&h.rear.q<=.12);close(h.front.q,0);
  no(spin("shockEye",-10,6));refuses(apply("shock"));h.step(w,s,.06,"rear",1);
  close(h.rear.q,0);
  const rigid=sample({},specimen(true,false,28));refuses(rigid.apply("fork"));
  console.log("Local hand pressure, rebound, rear leverage, disassembled and rigid suspension OK");
}

{
  const {w,s}=sample();
  s.aim=6;sim.pedal(w,s,.08);assert(s.guide>3&&s.guide<4);
  const trial=new Trial(w.d,ridingSetup(w,s));
  trial.seat(s.guide,s.aim,s.turns,s.travel,-s.front.wheel,-s.rear.wheel);
  close(trial.position,s.guide);close(trial.travel,s.travel);close(trial.f.turns,s.turns);
  trial.target(0);close(trial.position,s.guide);
  trial.target(5);close(trial.position,s.guide);
  trial.s.power=0;trial.tick(.5);close(trial.position,s.guide);
  trial.s.power=190;trial.s.disconnected=true;trial.tick(.5);close(trial.position,s.guide);
  trial.s.disconnected=false;trial.tick(3);close(trial.position,5);
  console.log("Cross-mode shift continuity, pause and disengaged load OK");
}

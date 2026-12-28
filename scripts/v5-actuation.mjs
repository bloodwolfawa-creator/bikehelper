import {sim,sample,assert,close} from "./sandbox-kit.mjs";
const {arm,lead,nominal,camDrive,padGaps,cableSpec,wireRate,gripRatio,maxPull}=sim;
let count=0;
for(const out of [0,.25,.65,1.34])for(const inside of [0,.2,.72,1.37])
for(const friction of [0,.14,.55])for(const hand of [0,5,20,50,95,140]){
  let last=0;
  for(let k=0;k<=50;k++){
    const a=k/50,f=camDrive({...nominal,friction,out,inside},hand,a);
    assert(f.lift>=0&&f.lift>=last-.0001);
    last=f.lift;count++;
    close(f.lift,lead*f.angle);close(f.cable,arm*f.angle+f.tension/wireRate);
    assert(f.cable<=maxPull*a+.0002&&f.tension<=gripRatio*hand*a+.0002);
    assert(f.bend<=inside&&f.force>=0&&f.force<=f.outer&&f.outer>=0);
    if(f.lift<=out)close(f.bend+f.force,0);
    if(f.force>0)close(f.bend,inside);
    if(f.lift>0){
      close(f.tension*.89*(1-friction)*arm,(5.5+27*f.angle)*arm+f.outer*lead,.0002);
    }
  }
}
const {w,s,apply}=sample({mechanical:true});
const grip=()=>camDrive(cableSpec(w,s,"front"),85);
const force=grip().force;
assert(force>1000);
const {out,inside}=padGaps(s,"front");
s.front.offset=.25;
close(padGaps(s,"front").out,out-.25);close(padGaps(s,"front").inside,inside+.25);
s.front.offset=0;
s.front.fixed=-1.48;assert(grip().force===0&&grip().state==="行程用尽");
assert(sim.effects(w,s).losses.front>.99);
assert(apply("frontLever").fault);
s.front.fixed=0;
s.life.front.inboard=.8;assert(grip().force<force*.9);
s.front.fixed=1.2;close(grip().force,force);
s.front.fixed=1.5;
assert(!apply("frontLever").fault);
s.tray.frontWheel=sim.position(0);
assert(!grip().force);apply("frontLever");close(s.front.travel,0);
s.tray.frontUnion=sim.position(1);
assert(grip().angle===0);
console.log("Ball-ramp equilibrium, cable compliance and force, wear and brake adjustment OK",count);

const {circuit,oilDrive,sealedBrake,fluidSpec}=sim;
const {master,slave,stroke,arm:handRatio,compliance,atmos}=circuit;
let cases=0;
for(const a of [0,.28,.48,.96])for(const b of [0,.34,.61,1.3])
for(const air of [0,65,250,470])for(const hand of [0,20,85,150]){
  let last=-1,distance=-1;
  for(let j=0;j<=56;j++){
    const f=oilDrive({...sealedBrake,out:a,inside:b},hand,air,j/56);
    assert(f.pressure>=0&&f.pressure<=hand*handRatio/master+1e-7);
    assert(f.outer>=0&&f.outer<=a&&f.inner>=0&&f.inner<=b);
    assert(f.pressure>=last-1e-7&&f.stroke>=distance-1e-7&&f.stroke<=1);
    close(f.stroke*master*stroke,f.displaced);
    close(f.displaced,slave*(f.outer+f.inner)+compliance*f.pressure+air-f.volume);
    close(f.volume*(atmos+f.pressure),air*atmos);
    if(f.pressure>1e-6){close(f.outer,a);close(f.inner,b)}
    if(f.outer<a&&f.inner<b)close(f.outer,f.inner);
    last=f.pressure;distance=f.stroke;cases++;
  }
}
{
  const {w,s,apply,lift,spin}=sample();
  const press=()=>oilDrive(fluidSpec(w,s,"front"),85,470*s.front.air);
  const full=press();assert(full.force>1200);
  s.front.funnel=true;close(press().force,0);assert(apply("frontLever").fault);
  s.front.funnel=false;s.lines.frontHose.fitted=false;
  close(press().outer,0);assert(apply("frontLever").fault);
  s.lines.frontHose.fitted=true;s.front.air=.75;
  assert(press().stroke===1&&press().force<full.force*.1);
  assert(sim.effects(w,s).losses.front>.9);
  s.front.air=0;s.front.offset=.24;assert(press().inner>press().outer);
  close(press().force,full.force);
  spin("frontAxle",-10,6);assert(!lift("frontWheel").fault);
  close(press().force,0);assert(press().inner>.6&&press().outer>.6);
  assert(!apply("frontCaliper","block").fault);assert(press().force>100);
  assert(!apply("frontLever").fault);close(s.front.travel,0);
}
console.log("Asymmetric hydraulic equilibrium, volume budget, bleed port, hose, rotor and spacers OK",cases);

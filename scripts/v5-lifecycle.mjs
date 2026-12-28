import {sample,sim,assert,close,specimen} from "./sandbox-kit.mjs";
const {replacePart,thread,effects,checkedState,fresh,cleanExposure,accrue,heatRotor,slipAt,
  RoadWear,ridingSetup,Trial,usedBike,inspectSpare,compatible,describe,operate,grip}=sim;
const good=a=>assert(!a.fault,a.message);
const refuse=a=>assert(a.fault,a.message);
const valid=(w,s)=>assert.deepEqual(checkedState(w,JSON.parse(JSON.stringify(s))),s);
function drive(w,s,seconds=25,adjust=()=>{}){
  const a=ridingSetup(w,s);
  a.route="plain";a.cog=w.d.cogs[s.gear];a.start=25;
  adjust(a);
  const t=new Trial(w.d,a,new RoadWear(w,s));
  t.s.front=a.front;t.s.rear=a.rear;t.rolling=true;t.tick(seconds);valid(w,s);
  return t;
}
{
  const {apply,w,s,spin,install}=sample();
  refuse(spin("faceBolt0",8,5));
  assert.equal(s.life.bolts.faceBolt0,undefined);
  for(let i=0;i<3;i++)refuse(spin("faceBolt0",-2.25,3));
  assert(s.life.bolts.faceBolt0.socket>=.8);
  refuse(spin("faceBolt0",-12,4));
  assert(thread(w,s,"faceBolt0").held);
  good(apply("faceBolt0","pullBolt",-12));
  assert(s.tray.faceBolt0);
  good(replacePart(w,s,"faceBolt0"));
  assert.equal(s.life.bolts.faceBolt0.socket,0);
  good(install("faceBolt0"));good(spin("faceBolt0",12,4));
  assert.deepEqual(effects(w,s).stop,[]);
  good(spin("faceBolt0",-12,4));good(replacePart(w,s,"faceBolt0",0));
  assert.equal(s.life.bolts.faceBolt0.socket,1);valid(w,s);
  // Damage and length follow the actual installed screw to a new hole.
  good(spin("faceBolt1",-12,4));good(install("faceBolt0","faceBolt1"));
  assert.equal(s.exchange.faceBolt1,"faceBolt0");
  refuse(spin("faceBolt1",12,4));
  good(apply("faceBolt1","pullBolt",-11));
  good(replacePart(w,s,"faceBolt1"));
  assert.equal(s.life.bolts.faceBolt0.socket,0);
}
{
  const {w,s,spin,apply,install}=sample();
  for(let i=0;i<2;i++)refuse(spin("faceBolt2",2,4));
  assert(s.life.holes.faceBolt2>.8);assert(!thread(w,s,"faceBolt2").held);
  assert(effects(w,s).stop.length);
  good(spin("faceBolt2",-13,4));good(replacePart(w,s,"faceBolt2"));
  good(install("faceBolt2"));refuse(spin("faceBolt2",13,4));
  assert(!thread(w,s,"faceBolt2").held);
  good(spin("faceBolt2",-13,4));good(apply("face","insert"));
  good(install("faceBolt2"));good(spin("faceBolt2",13,4));
  assert(!effects(w,s).stop.length);
  assert.equal(s.life.stock.insert,4);
  assert.equal(s.life.holes.faceBolt2,undefined);
  const original=thread(w,s,"faceBolt2").load;
  good(spin("faceBolt2",-13,4));good(apply("faceBolt2","grease"));
  good(install("faceBolt2"));good(spin("faceBolt2",13,4));
  assert(thread(w,s,"faceBolt2").load>original);
  good(spin("faceBolt1",-13,4));good(install("faceBolt1"));good(apply("faceBolt1","torque",15,4,undefined,undefined,undefined,5));
  close(thread(w,s,"faceBolt1").torque,5);
  assert(!s.life.bolts.faceBolt1);
}
console.log("Thread yield, stripped hole, extractor, old screw identity, inserts and friction OK");
{
  const {w,s,apply,install,lift}=sample();
  s.life.stretch=.96;s.life.sprockets[3]=.86;s.life.film=.07;s.life.dirt=.78;
  assert.match(apply("chain","chainGauge").message,/153\.86/);
  refuse(apply("chain","oil"));good(apply("chain","wash"));good(apply("chain","oil"));
  assert(s.life.film>.75);assert.equal(s.life.stretch,.96);
  refuse(replacePart(w,s,"chain"));
  refuse(apply("chain","breaker"));
  good(lift("chain"));good(replacePart(w,s,"chain"));assert.equal(s.life.stretch,0);
  assert(!s.cut);good(install("chain"));assert(s.open);good(apply("quickLink","pliers",1));
  assert(!s.open);
  assert(slipAt(s.life,3,s.inner)>.45);
  assert.equal(slipAt(s.life,1,s.inner),0);
  let n=0;
  const a=ridingSetup(w,s);a.cog=w.d.cogs[3];a.power=560;
  const t=new Trial(w.d,a,new RoadWear(w,s));t.rolling=true;
  for(let i=0;i<320;i++){t.tick(1/60);if(t.f.slipping)n++}
  assert(n>5);
  t.target(1);t.tick(1.8);assert.equal(t.gear,1);
  assert.equal(t.s.wear.skip,0);
  good(apply("chain","pliers",-1));good(lift("chain"));
  good(replacePart(w,s,"chain",0));assert(s.cut);close(s.life.stretch,.96);
  assert.equal(s.life.sprockets.length,w.d.cogs.length);
  valid(w,s);
}
{
  const {w,s,lift,apply,install,spin}=sample();
  const clean=structuredClone(s);
  refuse(apply("frontRotor","oil"));
  assert(effects(w,s).losses.front>.6);assert.equal(effects(w,s).losses.rear,0);
  good(apply("frontLever"));good(apply("frontRotor","wash"));refuse(apply("frontPads","wash"));
  assert(effects(w,s).losses.front>.6);
  const stop=state=>drive(w,state,15,a=>{a.start=33;a.route="stop";a.rear=0}).f.stopping;
  assert(stop(structuredClone(s))>stop(structuredClone(clean))*1.12);
  good(spin("frontAxle",-15,6));good(lift("frontWheel"));
  good(spin("frontPadPin",-9,3));good(lift("frontPads"));
  good(replacePart(w,s,"frontPads"));
  assert.equal(s.life.front.padOil,0);assert(!s.life.front.rotorOil);
  good(install("frontPads"));good(install("frontPadPin"));good(spin("frontPadPin",10,3));
  good(install("frontWheel"));good(install("frontAxle"));good(spin("frontAxle",13,6));
  close(stop(structuredClone(s)),stop(clean),.001);
  assert.equal(s.life.bin.length,1);
  assert(inspectSpare(w,s.life.bin[0]).life.front.padOil>.8);
  assert(compatible(describe(w,s,"rearPads"),s.life.bin[0]));
}
{
  const {w,s,apply,install,spin,lift}=sample();
  s.life.front.inboard=.34;s.life.front.outboard=.28;
  const first=apply("frontLever");
  assert(first.fault&&s.life.front.takeup>0&&s.life.front.takeup<1.23);
  for(let n=0;n<4;n++)apply("frontLever");
  good(apply("frontLever"));assert(s.life.front.takeup>3);
  refuse(apply("frontPads","caliper"));
  good(spin("frontAxle",-15,6));good(lift("frontWheel"));
  good(spin("frontPadPin",-9,3));good(lift("frontPads"));
  assert.match(apply("frontPads","caliper").message,/0\.28/);
  good(replacePart(w,s,"frontPads"));refuse(install("frontPads"));
  good(apply("frontCaliper","spreader",2));good(install("frontPads"));
}
console.log("Pitch gauge, gear-specific skip, interrupted drive, oil transfer, old pads, piston compensation and stopping distance OK");
{
  const {w,s,apply,spin,lift,install}=sample();
  s.rear.leak=.25;refuse(apply("rearTyre","patch"));
  good(spin("rearAxle",-11,6));good(lift("rearWheel"));good(apply("rearValve","hand",14));
  good(apply("rearTyre","lever",-1));good(lift("rearTube"));
  good(apply("rearTube","pump"));assert.match(apply("rearTube","leakTest").message,/气泡/);
  refuse(apply("rearTube","patch"));good(apply("rearTube","hand"));
  // Rotate the loose tube in the tray; vent it at the attached stem.
  good(apply("rearValve","hand"));good(apply("rearTube","patch"));
  good(apply("rearTube","pump"));assert.match(apply("rearTube","leakTest").message,/未见/);
  good(install("rearTube"));good(apply("rearTyre","lever",1));good(apply("rearValve","pump",10));
  good(install("rearWheel"));good(install("rearAxle"));good(spin("rearAxle",13,6));
  const p=s.rear.bar;drive(w,s,30);close(s.rear.bar,p,.001);assert.equal(s.life.stock.patch,5);
  assert(!effects(w,s).stop.length);
}
{
  const {w,s,apply}=sample({sealed:true});
  s.front.leak=.23;s.life.front.latex=0;
  refuse(apply("frontTyre","sealant"));good(apply("frontValve","hand",12));
  good(apply("frontTyre","lever",-1));good(apply("frontTyre","sealant"));
  good(apply("frontTyre","lever"));good(apply("frontValve","pump",14));
  assert(s.front.leak>0);drive(w,s,12);assert.equal(s.front.leak,0);
  s.front.leak=.8;drive(w,s,12);assert(s.front.leak>.5);
  s.front.bar=.257;const t=drive(w,s,20);
  assert(!t.rolling);assert(t.upkeep.halted&&effects(w,s).stop.length>0);
}
{
  const {w,s,apply,spin}=sample();
  s.hanger=1.05;
  refuse(apply("hanger","hangerGauge",0));
  good(spin("mountBolt",-14));refuse(apply("hanger","hangerGauge",0));
  good(spin("clamp",-2,4));good(apply("shiftCable","hand",1,undefined,"lift"));
  good(apply("chain","hand",1,undefined,"slide"));good(apply("derailleur","hand",1,undefined,"lift"));
  const r=apply("hanger","hangerGauge",0);good(r);close(s.hanger,1.05);
  good(apply("hanger","hangerGauge",-3));close(s.hanger,0);
}
{
  const {w,s}=sample();
  const {damperLoss,HandLoad}=sim,t=new HandLoad(),a=new HandLoad();
  const clean=structuredClone(s);
  s.life.front.seal=1;
  for(const rate of [-.08,.04])assert(damperLoss(w.base.frontDamper,rate,1)*rate>damperLoss(w.base.frontDamper,rate)*rate);
  t.step(w,s,.04,"front",.6);a.step(w,clean,.04,"front",.6);
  assert(t.front.q<a.front.q);
  assert.equal(ridingSetup(w,s).wear.sealF,1);
}
console.log("Puncture localization, removed-tube patch, sealant motion and limits, hanger datum, and pressure collapse OK");
{
  const {w,s}=sample();
  const a=structuredClone(s),b=structuredClone(s);
  const first=drive(w,a,4.2,p=>{p.front=.2;p.power=0});
  assert(first.f.frontBrake>=0);assert(first.f.heat>0);assert(a.life.front.inboard<2);
  assert.equal(a.life.rear.inboard,2);assert.equal(a.life.rear.temperature,20);
  close(a.life.km,first.f.x*.001,1e-9);assert.equal(a.life.stretch,0);
  const locked=drive(w,b,.35,p=>{p.rear=1;p.wet=true;p.power=0});
  assert(locked.f.lockR);assert(b.life.rear.tread<a.life.rear.tread);assert.equal(b.life.rear.temperature,20);
  close(locked.f.brake,locked.f.frontBrake+locked.f.rearBrake);
  const l=structuredClone(s.life.front),k=structuredClone(l);
  for(let i=0;i<300;i++)heatRotor(l,150,.1,6,true,false);
  heatRotor(k,45000,30,6,true,false);close(l.temperature,k.temperature,1e-8);
  assert(sim.brakeFade(k,false)>0);
  heatRotor(k,0,1000,0,true,false);assert(k.temperature<21);assert(k.heatMark>0);
}
{
  const {w,s}=sample();
  const a=structuredClone(s),b=structuredClone(s);
  const train=(s,steps)=>{
    const t=new Trial(w.d,ridingSetup(w,s),new RoadWear(w,s));
    t.s.wet=true;t.s.route="gravel";t.s.power=382;t.rolling=true;
    for(let i=0;i<steps;i++)t.tick(6/steps);
    return t;
  };
  const t=train(a,100),u=train(b,300);
  close(t.f.x,u.f.x,.12);close(a.life.km,b.life.km,.00012);
  assert(a.life.stretch>0&&a.life.dirt>0&&a.life.wetKm>0&&a.life.gritKm>0);
  assert(a.life.sprockets.filter(n=>n>0).length===1);
  const km=a.life.km,turns=t.f.turns;
  t.reset();close(t.f.turns,turns);close(a.life.km,km);close(t.f.x,0);
  const x={...cleanExposure(),seconds:140,distance:1000,work:26800,gear:3};
  x.front.force=340;x.rear.force=490;
  const p=structuredClone(s),q=structuredClone(s);
  for(let i=0;i<1024;i++){
    if(i%80===0){p.life.film=.98;p.life.dirt=.04}
    accrue(w,p,x);accrue(w,q,{...x,grit:true,wet:true});
  }
  valid(w,p);valid(w,q);
  assert(q.life.stretch>p.life.stretch*2&&q.life.rear.tread<p.life.rear.tread);
  assert(q.life.sprockets[3]>p.life.sprockets[3]);
}
{
  for(const build of [{},{mechanical:true,quick:true},{sealed:true},{rings:[50,34]}]){
    const {w,s}=sample(build);
    const old=structuredClone(s);delete old.life;
    assert.deepEqual(checkedState(w,old),s);
    for(let i=0;i<3;i++)valid(w,usedBike(w,i,s.gear));
    for(const change of [l=>l.front.tread=-1,l=>l.stock.oil=-1,l=>l.sprockets.push(0),l=>l.bolts.missing={},
      l=>l.holes.invalid=.4,l=>l.rear.temperature=NaN,l=>l.bin.push({id:"bogus",spec:"",values:[]})]){
      const copy=structuredClone(s);change(copy.life);assert(!checkedState(w,copy));
    }
  }
}
console.log("Per-axle braking energy and tyre skid, cooling, step partition, reset continuity, ageing, 12 used builds, legacy and invalid input OK");

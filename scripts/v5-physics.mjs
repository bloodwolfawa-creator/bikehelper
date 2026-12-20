import {build} from "esbuild";
import assert from "node:assert/strict";
const {outputFiles}=await build({stdin:{contents:'export * from "./src/v5/physics";export * from "./src/v5/suspension/kinematics"',resolveDir:process.cwd()},bundle:true,format:"esm",write:false});
const {advance,defaults,initial,rearPose,routes,simulate}=await import("data:text/javascript;base64,"+Buffer.from(outputFiles[0].contents).toString("base64"));
const link=n=>rearPose(n);
function run(p={},t=5){return simulate({...defaults,...p},link,t)}
for(const route of Object.keys(routes)){
  const {trace,end:f}=run({route});
  console.log(route,...[f.v,f.x,f.peakFront,f.peakRear,f.stopping].map(n=>n.toFixed(2)));
  for(const p of trace){
    assert(Object.values(p).every(n=>typeof n==="boolean"||Number.isFinite(n)));
    assert(p.front>=0&&p.front<=60&&p.rear>=0&&p.rear<=120);
    assert(p.rearLoad>=0&&p.frontLoad>=0&&p.v>=0);
  }
}
const stop=run({route:"stop"}), wet=run({route:"stop",wet:true});
assert.equal(stop.end.v,0);
assert(stop.end.stopping<wet.end.stopping);
const braking=stop.trace.filter(p=>p.v>0&&p.brake>0);
assert(braking.some(p=>p.frontLoad>stop.trace[0].frontLoad+100&&p.rearLoad<stop.trace[0].rearLoad-100));
assert(braking.some(p=>p.front>stop.trace[0].front+5));
const settled=stop.trace.find(p=>p.stoppedFor>=.7);
assert(settled&&settled.frontPull>0&&settled.rearPull>0);
assert.equal(settled.brake,0);
assert.equal(settled.roll,0);
assert.equal(settled.stopping,stop.end.stopping);
const idle={...defaults,route:"plain",start:0,power:0};
const parked=advance(initial(idle),idle,link,0);
const held=advance(initial(idle),{...idle,front:1,rear:1},link,0);
const sample=(pressure,frontPressure)=>advance(initial(idle),{...idle,pressure,frontPressure},link,0);
const pBase=sample(1.9,0),pFront=sample(1.9,1.1),pRear=sample(1.1,1.9);
assert.deepEqual(pBase,sample(1.9,1.9));
assert.equal(pBase.rearFlat,pFront.rearFlat);
assert(pFront.frontFlat>pBase.frontFlat&&pRear.rearFlat>pBase.rearFlat);
assert.equal(pRear.frontFlat,pBase.frontFlat);
// At low dry-road brake demand the traction ceiling need not bind.
// Compare a grip-limited stop and the independent rolling loss instead.
const stopNormal=run({route:"stop",wet:true}),stopLowFront=run({route:"stop",wet:true,frontPressure:.8});
console.log("Wet braking",stopNormal.end.stopping,stopLowFront.end.stopping);
assert(stopLowFront.end.stopping>stopNormal.end.stopping);
assert(run({route:"plain",frontPressure:.8}).end.roll>run({route:"plain"}).end.roll);
console.log("Dual pressure, contact deflection and braking loads OK");
assert.equal(held.frontLoad,parked.frontLoad);
assert.equal(held.rearLoad,parked.rearLoad);
assert.equal(held.front,parked.front);
assert.equal(held.rear,parked.rear);
assert(Math.abs(settled.rear-parked.rear)<.5);
assert(Math.abs(settled.front-parked.front)<.5);
const incline=route=>run({...idle,route,front:1,rear:1},1).end;
const up=incline("hill"),down=incline("down");
assert.equal(up.v+down.v,0);
assert(up.frontLoad<parked.frontLoad&&down.frontLoad>parked.frontLoad);
assert(Math.abs(up.brake-down.brake)<1e-6&&up.brake>0);
assert.equal(up.heat+down.heat,0);
advance(held,idle,link);
assert(held.stoppedFor>0);
advance(held,{...idle,power:200},link);
assert.equal(held.stoppedFor,0);
for(const mainMm of [-14,0,14])for(const rockerMm of [-14,0,14]){
  const pose=mm=>rearPose(mm,{mainMm,rockerMm});
  const f=advance(initial(defaults),defaults,pose,0);
  const other=advance({...f,rear:120,front:60,w:1,u:-1},defaults,pose,0);
  assert.equal(other.rear,f.rear);
  assert.equal(other.front,f.front);
  assert.equal(other.kick,pose(other.rear).kickbackDeg);
  assert.equal(other.w,0);
  assert.equal(other.u,0);
}
// Anti-squat relieves the rear spring without changing tyre loading.
const fixedRatio=antiSquat=>advance(initial(defaults),defaults,
  ()=>({leverage:2.7,kickbackDeg:0,antiSquat}),0);
const zero=fixedRatio(0),full=fixedRatio(100);
assert(zero.rear>full.rear);
assert.equal(zero.rearFlat,full.rearFlat);
assert(run({route:"hill"}).end.x<run({route:"plain"}).end.x);
assert(run({route:"down",power:0}).end.v>defaults.start/3.6);
assert(run({route:"plain",power:0}).end.v<defaults.start/3.6);
assert(run({route:"plain",slip:1}).end.v<run({route:"plain"}).end.v);
const bump=run(),rebound=run({rearDamper:{...defaults.rearDamper,rebound:95}});
assert(bump.trace.findIndex(p=>p.frontY>.02)<bump.trace.findIndex(p=>p.rearY>.02));
assert(bump.trace.some((p,i)=>Math.abs(p.rear-rebound.trace[i].rear)>4));
assert(run({soft:false,rigid:true}).trace.every(p=>p.front===0&&p.rear===0));
assert(run({frontDamper:{...defaults.frontDamper,locked:true}}).end.peakFront<bump.end.peakFront);
assert.deepEqual(run(),bump);
const f=initial(defaults);
for(let i=0;i<480;i++)advance(f,{...defaults,start:12,route:"gravel",pressure:1,sideWind:20},link);
assert(f.side>0);
// The latest drag reading refers to the speed on the same frame, including
// on the first paused frame before any posture change or control input.
const wind={...defaults,wind:12,sideWind:10};
const rolling=advance(initial(wind),wind,link);
assert.equal(rolling.drag,advance({...rolling},wind,link,0).drag);
console.log("V5 road, suspension, traction, slip and deterministic replay checks passed");

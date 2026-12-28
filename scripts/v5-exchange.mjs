import {assert,sim} from "./sandbox-kit.mjs";
import {deflateSync} from "node:zlib";
const {pack,bikeCode,unpack,bikeUrl,format,parseBike,limit,validated,realise,assemblies,problems,randomSet}=sim;
function baseFor(f){
  const plan=sim.factory(f),s=sim.bikeSetup(plan),fit={crank:170,stem:65,rise:5,saddle:700};
  const d=sim.starting({config:{s,plan,fit}}),w=sim.mountedWorld(plan,d,s);
  return {plan,s:sim.fresh(w),w};
}
let count=0;
for(const family of [...sim.families,"自由组车"]){
  const {plan,w,s}=baseFor(family);
  const j=realise(w,"装车",assemblies(w).map(v=>v.id),830);
  const k=realise(w,"故障",randomSet(problems(w),5,812),812);
  const custom={kind:"自拟",seed:0,brief:"后方响动\n自拟练习",ids:[]};
  for(const [v,o] of [[s],[j.state,j.order],[k.state,k.order],[k.state,custom]]){
    sim.service(v.life,"private","DO_NOT_EXPORT");
    const bike=pack(plan,w,v,family,o);
    assert.equal(bike.format,format);assert(!JSON.stringify(bike).includes("DO_NOT_EXPORT"));
    assert(!("body" in bike.base));assert(!("fit" in bike));
    assert.deepEqual(v.life.log.length,1);
    const code=await bikeCode(bike);
    assert(code.startsWith("BH62Z"));assert(code.length<3300);
    const text=JSON.stringify(bike);
    const plain="BH62U"+Buffer.from(text).toString("base64url");
    for(const x of [text,code,plain,bikeUrl(code)]){
      const restored=await unpack(x);assert.deepEqual(restored,bike);count++;
    }
    assert.deepEqual(parseBike(text),bike);
  }
}
const {w,plan,s}=baseFor("软尾山地车");
const file=pack(plan,w,s,"月季");
for(const mutate of [
 v=>v.base.frontDamper.negative=-100,
 v=>v.base.body=70,v=>v.label="x".repeat(90),v=>v.label="label\nname",
 v=>v.plan.kit.parts.tail="javascript:alert(1)",v=>v.plan.kit.color="toString",v=>v.plan.slots["slot.wheelset"]="wheelset_275_qr_tube",
 v=>v.drawing.color="ghost",v=>v.drawing.width=999,v=>v.drawing.cogs=[11,51,22],v=>v.state.front.spokes.length=1,
 v=>v.order={kind:"故障",seed:1,brief:"hello",ids:["missing"]},v=>v.state.life.bin=[{id:"ghost",values:[0],spec:"M5"}],
 v=>v.state.tray=[],v=>v.state.threads="x",v=>v.state.tray.foo={x:10,y:50,angle:1},v=>v.state.front.bar=Infinity,
 v=>v.state.exchange={nope:"faceBolt0"},v=>v.format="BikeHelper/8",v=>v.state.life.holes.unknown=1,
 v=>v.state.life.bolts.capBolt={thread:0,lubed:0,socket:3},v=>v.state.life.intervals=new Array(510).fill("x"),
 v=>v.label="test\\\u202eABC",v=>v.state.life.front.patches=2.5,
]){
  const b=structuredClone(file);mutate(b);assert(!validated(b),String(mutate));
}
assert.throws(()=>parseBike('{"__proto__": {"polluted":true}}'));
assert.equal(({}).polluted,undefined);
assert.throws(()=>parseBike("x".repeat(limit+5)),/过大/);
await assert.rejects(()=>unpack("BH62Z"+deflateSync(Buffer.alloc(limit*3)).toString("base64url")),/过大/);
for(const code of ["","BH62Zff","https://bad/#bh=not-bike","[]","BH62U/abcde"])await assert.rejects(()=>unpack(code));
console.log(count+" full-store round trips incl QR, double, orders, tray, privacy, invalid records and size caps OK");

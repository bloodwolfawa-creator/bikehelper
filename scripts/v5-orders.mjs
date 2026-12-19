import assert from "node:assert/strict";
import {defaultSelection,load,vite} from "./v4-chain-fixture.mjs";

try{
  const {roadSelection}=await load("data/road");
  const {checkRepair,orderConfig,correctValue,available,inspection,repeatConfig,reading,choiceOrder,legGap}=await load("v5/practice");
  const {orders}=await load("v5/orders");
  const {defaults,simulate}=await load("v5/physics");
  const {rearPose}=await load("v5/suspension/kinematics");
  const {defaultFit,riderCentre}=await load("v5/rider/fit");
  const {configure}=await load("v5/experiments");
  const {brakeType}=await load("rideTuning");
  const seen=new Set();
  assert.equal(orders.length,new Set(orders.map(o=>o.text)).size);
  assert.equal(new Set(orders.map(o=>o.route)).size,6);
  const run=c=>{
    const {s,fit}=c,centre=riderCentre(fit,s.road);
    Object.assign(s,{comX:centre.x,comY:centre.y,body:centre.mass,area:(s.road?.34:.46)*({seated:1,drops:.81,stand:1.22,descent:.83}[fit.pose])});
    const sim=simulate(s,n=>rearPose(n,c.design,s.ring,s.cog,s.comY*1000),s.route==="stop"?8:3);
    return sim.trace;
  };
  for(const [name,slots] of [["soft",{...defaultSelection,"slot.rear_frame":"full_sus_horst_29"}],["hard",defaultSelection],["road",roadSelection]]){
    const s=configure(slots,{});
    const list=orders.filter(o=>available(o,s,false,!!brakeType(slots)));
    console.log(name,list.length,"orders, initial leg gap",legGap({...defaultFit,saddle:830},s.road),"normal",legGap(defaultFit,s.road));
    for(const o of list){
      seen.add(o.id);
      assert.deepEqual(choiceOrder(o).slice().sort(),[0,1,2]);
      if(o.keys.includes("trim"))assert(!available(o,s,true,false));
      if(o.keys.includes("circuit"))assert(!available(o,s,false,true));
      const original=orderConfig(slots,o);
      assert.ok(checkRepair(o,{},original),o.name+" should start faulty");
      const fixed=structuredClone(original);
      fixed.fit={...defaultFit,pose:o.goal==="drops"?"drops":"seated"};
      Object.assign(fixed.s,{frontDamper:{...defaults.frontDamper},rearDamper:{...defaults.rearDamper},
        pressure:s.pressure,wind:0,sideWind:0,route:"plain",power:0,grade:13,wet:false});
      const edits=Object.fromEntries(o.keys.map(k=>[k,correctValue(o,k)]));
      for(const k of o.keys){
        const partial={...edits};delete partial[k];
        assert(checkRepair(o,partial,fixed),"missing "+k+" "+o.name);
      }
      if(o.goal!=="mechanic")assert(checkRepair(o,edits,original),"other problem should remain "+o.name);
      assert(!inspection(o,edits).bad.length);
      const trial=repeatConfig(o,original,fixed,edits);
      assert.equal(checkRepair(o,edits,trial),"",o.name);
      assert(checkRepair(o,{...edits,arm:-10},trial));
      for(const field of ["route","power","grade","wet","bump","start"])assert.equal(trial.s[field],original.s[field]);
      const before=run(original),after=run(trial);
      const last=after.at(-1);
      assert(last.x>=2&&last.t>=2.99&&Number.isFinite(last.v),o.name);
      if(o.input.power!==0)assert(last.turns>.5,o.name);
      if(o.route==="stop")assert(last.stoppedFor>.7&&before.at(-1).stoppedFor>.7);
      if(o.keys.includes("circuit"))assert(before.at(-1).stopping>last.stopping);
      if(o.keys.some(k=>["trim","hub"].includes(k)))assert(before.some(f=>f.slipping),o.name);
      assert(after.every(f=>!f.slipping));
      if(o.goal==="frontSlow"||o.goal==="rearSlow"){
        const key=o.goal==="frontSlow"?"front":"rear";
        assert(before.some((f,i)=>Math.abs(f[key]-after[i][key])>1));
      }
      const one=reading(o,original,before),two=reading(o,trial,after);
      assert.notEqual(one,two,o.name+" "+one);
      if(name==="soft")console.log(o.name,one,two);
    }
  }
  assert.equal(seen.size,orders.length);
  console.log("Every order was reproduced and resolved on all compatible bikes.");
}finally{await vite.close()}

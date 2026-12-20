import assert from "node:assert/strict";
import {load,vite} from "./v4-chain-fixture.mjs";

try{
  const {families,factory,compatible,proposal,bareMass,quick,tube,rigid,air,single,double,wide,equip}=await load("v5/equipment/plans");
  const {catalogue,emptyKit,normalize,install,conflict,load:pack,capacity,mounts,rackCapacity,weightOnRack,measure}=await load("v5/equipment/catalog");
  const {garageSelection}=await load("v4/integration/garage");
  const {simulate,combinedCentre,span,slope}=await load("v5/physics");
  const {configure}=await load("v5/experiments");
  const {rearPose,stockDesign}=await load("v5/suspension/kinematics");
  const {defaultFit,riderCentre}=await load("v5/rider/fit");
  const {reasonFor}=await load("v5/workshop/reason");
  const {SwappableSlotRegistry}=await load("data/assembly");
  const {roadOptions}=await load("data/road");
  const run=(plan,extra={})=>{
    const s=Object.assign(configure(plan.slots,{}),extra),f={...defaultFit};
    equip(s,f,plan);
    const cg=riderCentre(f,s.road);
    s.comX=cg.x;s.comY=cg.y;s.body=cg.mass;
    const v=simulate(s,n=>rearPose(n,stockDesign,s.ring,s.cog,s.comY*1000),4);
    for(const x of v.trace){
      for(const [k,a] of Object.entries(x))assert(typeof a==="boolean"||Number.isFinite(a),k);
      assert(Math.abs((x.frontLoad+x.rearLoad)-(s.body+s.mass)*9.81*Math.cos(slope(s)))<1e-6);
      assert(x.frontLoad>=0&&x.rearLoad>=0);
    }
    return {s,cg:combinedCentre(s),...v};
  };
  let count=0,checks=0,combinations=0;
  let state=0x34a7b931;
  const random=n=>((state=Math.imul(1664525,state)+1013904223>>>0)%n);
  for(const family of families){
    const plan=factory(family),{slots,kit}=plan;
    assert.deepEqual(garageSelection(slots),slots);
    assert.deepEqual(normalize(slots,kit),kit);
    assert.equal(compatible(slots),"");
    const base=run(plan);
    assert(Math.abs(base.s.mass-bareMass(slots)-measure(kit).mass)<1e-6);
    for(const route of ["plain","hill","gravel","bumps","stop","down"])run(plan,{route,sideWind:13,start:32,wet:route==="stop"});
    const options=base.s.road?Object.entries(roadOptions):
      SwappableSlotRegistry.filter(slot=>slot.slotId!=="slot.rear_frame").map(s=>[s.slotId,s.variants.map(v=>v.variantId)]);
    for(const [k,list] of options)for(const id of list){
      const {next}=proposal(plan,k,String(id));
      assert.deepEqual(garageSelection(next.slots),next.slots);
      assert.equal(compatible(next.slots),"");
      assert.deepEqual(normalize(next.slots,next.kit),next.kit);
      count++;
    }
    let edited=kit;
    for(let i=0;i<1300;i++){
      const k=mounts[random(mounts.length)],list=catalogue[k].choices;
      const id=list[random(list.length+1)]?.id??"";
      if(!conflict(slots,edited,k,id)){
        edited=install(edited,k,id);
        const kg=random(2)?random(50)*.25:-6;
        edited=pack(edited,k,kg);
        assert.deepEqual(normalize(slots,edited),edited,k+" @ "+family);
        assert(weightOnRack(edited)<=rackCapacity(edited)+1e-6);
        assert((edited.cargo[k]??0)<=capacity(edited,k));
        checks++;
      }
    }
    const out=normalize(slots,{color:"invalid",gripping:true,parts:{rack:"fake",bottle:"half",left:"large",unknown:"xxx"},cargo:{bottle:"x",left:999999}});
    assert.deepEqual(out.parts,{bottle:"half"});assert.equal(out.color,"amber");assert(!out.gripping);
    assert(Number.isFinite(measure(out).mass));
    console.log(family,"bare",bareMass(slots).toFixed(2),"loaded",base.s.mass.toFixed(2),"rear axle share",(1-base.cg.x/span).toFixed(2));
  }
  for(const k of mounts){
    for(const remove of [false,true]){
      const q=reasonFor({id:"gear."+k},remove,91);
      assert(q.why&&q.choices.filter(c=>c.correct).length===1);
    }
    combinations+=catalogue[k].choices.length;
  }
  const tour=factory("长途旅行车"),{slots,kit}=tour;
  assert(conflict(slots,kit,"rack",""));
  assert.equal(conflict(slots,kit,"extension","aero"),"");
  // Fit controls provide stand-offs and accessory carriers on every frame.
  for(const family of families){
    const {slots}=factory(family);
    for(const q of mounts)for(const item of catalogue[q].choices){
      const rack=["deck","left","right"].includes(q);
      const base=rack?install(emptyKit(),"rack","rails"):emptyKit();
      assert(!conflict(slots,base,q,item.id),family+" "+q+" "+item.id);
      assert.equal(install(base,q,item.id).parts[q],item.id);
    }
  }
  assert(conflict(slots,emptyKit(),"left","large"));
  const heavier=pack(kit,"left",7),loaded=run({...tour,kit:heavier},{route:"hill",sideWind:18});
  const zero=run({...tour,kit:emptyKit()},{route:"hill",sideWind:18});
  const move=pack(pack(kit,"left",0),"right",6);
  const side=run({...tour,kit:move},{route:"hill",sideWind:18});
  const balanced=run(tour,{route:"hill",sideWind:18});
  assert(Math.abs(side.s.mass-balanced.s.mass)<1e-8);
  assert(side.cg.z>balanced.cg.z&&balanced.cg.z>loaded.cg.z);
  assert(loaded.cg.x<zero.cg.x&&loaded.s.mass>zero.s.mass);
  assert(loaded.end.x<zero.end.x&&loaded.end.side>zero.end.side);
  assert(loaded.trace[0].rearLoad>zero.trace[0].rearLoad);
  const mtb=factory("软尾山地车");
  const qr=proposal(mtb,"slot.wheelset",quick);
  assert.equal(qr.next.family,"硬尾山地车");assert(qr.changes.length===2);
  assert.equal(proposal(qr.next,"slot.fork",air).next.slots["slot.wheelset"],tube);
  const singlespeed=factory("单速街车");
  assert.notEqual(proposal(singlespeed,"slot.drivetrain_front",double).next.slots["slot.drivetrain_rear"],single);
  assert.deepEqual(proposal(tour,"slot.drivetrain_rear",wide).next.slots,slots);
  assert.equal(slots["slot.fork"],rigid);
  console.log({families:families.length,mounts:mounts.length,combinations,mainChanges:count,checks});
  console.log("4 s climb, bare/loaded",zero.end.x.toFixed(2),loaded.end.x.toFixed(2),"rear N",zero.trace[0].rearLoad.toFixed(1),loaded.trace[0].rearLoad.toFixed(1),"side N",zero.end.side.toFixed(2),loaded.end.side.toFixed(2));
}finally{await vite.close()}

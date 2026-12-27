import {garage} from "./garage-harness.mjs";
import assert from "node:assert/strict";
const {p,errors,goto,settle,shot,browser,click}=await garage("v6-fit","free");
try{
  p.setDefaultTimeout(16000);
  await goto();await settle();
  await p.getByRole("combobox",{name:"选择车型"}).selectOption({label:"软尾山地车"});
  await p.waitForFunction(()=>studio.bench?.w.d.suspension==="full"&&studioStage.bike?.items.has("leftLink"));
  await settle();
  const result=await p.evaluate(()=>{
    const v=studioStage,m=v.bike,part=id=>m.items.get(id),V=part("frame").position.constructor;
    const pos=(base,id,x=0,y=0,z=0)=>part(base).worldToLocal(part(id).localToWorld(new V(x,y,z)));
    const initial=new Map();
    const bad=[];
    for(let mm=0;mm<=120;mm+=3){
      v.tools.before();
      m.pose(mm*.5,mm,mm*.02,Math.min(m.d.cogs.length-1,mm*.095),mm*.13,mm*.13);
      m.root.updateWorldMatrix(true,true);
      const pts=[["swing","hangerBolt"],["swing","rearCaliper0"],["swing","rearCaliper1"],
        ["swing","swingEye"],["swing","leftSwingEye"],["hanger","mountBolt"]];
      for(const [base,id] of pts){
        const q=pos(base,id);if(!mm)initial.set(id,q);
        if(q.distanceTo(initial.get(id))>1e-5)bad.push([mm,id,q.toArray()]);
      }
      for(const pair of [["swingEye","leftSwingEye"],["rockerEye","leftRockerEye"]]){
        const z=m.d.width/2+2;
        for(const [i,id] of pair.entries()){
          const end=pos("frame",id,0,0,-22);
          if((i?-1:1)*end.z<z)bad.push([mm,id,end.z]);
        }
      }
      const bore=pos("hanger","mountBolt");
      if(Math.hypot(bore.x+23,bore.y+27)>.002)bad.push("hanger axis");
    }
    v.place();
    return bad.slice(0,5);
  });
  assert.deepEqual(result,[]);
  await p.evaluate(()=>studio.bench.select("link",true));await settle();await shot("right-link");
  await p.evaluate(()=>studio.bench.select("leftLink",true));await settle();await shot("left-link");
  await p.evaluate(()=>{
    const b=studio.bench;
    for(const [id,tool,size,a,action] of [
      ["clamp","hex",4,-1],["shiftCable","hand",0,1,"lift"],["chain","hand",0,1,"slide"],
      ["mountBolt","hex",5,-14],["derailleur","hand",0,1,"lift"]
    ]){
      b.take(tool);if(size)b.size(size);b.stroke(id,a,action);
      if(b.result?.fault)throw Error(b.result.message);
    }
    b.take("hangerGauge");b.select("hanger",true);
  });
  await settle();
  for(let i=0;i<4;i++){
    const q=await p.evaluate(()=>{
      const v=studioStage,m=v.bike,h=v.tools.handle,vec=h.position.clone().setScalar(0);
      const a=h.getObjectByName("indicator"),b=m.items.get("rearValve");
      const ndc=h.getWorldPosition(vec.clone()).project(v.camera);
      const tip=m.root.worldToLocal(a.localToWorld(vec.clone()));
      const valve=m.root.worldToLocal(b.localToWorld(vec.clone()));
      const hub=m.items.get("rearWheel").position;
      const err=Math.abs(Math.hypot(tip.x-hub.x,tip.y-hub.y)-(m.d.rim*.5-4));
      const delta=Math.hypot(tip.x-valve.x,tip.y-valve.y);
      return [err,delta,ndc.x,ndc.y,m.d.depth];
    });
    assert(q[0]<.05&&Math.abs(q[1]-q[4]+4)<.055&&Math.abs(q[2])<1&&Math.abs(q[3])<1,JSON.stringify(q));
    if(!i)await shot("gauge");
    await click("转 90°");await settle();
  }
  await p.evaluate(()=>{
    const b=studio.bench;b.newBuild();b.take("bleed");b.select("frontLever",true);
  });await settle();
  await click("接油杯");await settle();await shot("lever-funnel");
  assert(await p.evaluate(()=>studio.bench.s.front.funnel&&studioStage.tools.cups[0].visible));
  await click("拆油杯");await settle();
  await p.evaluate(()=>{
    const b=studio.bench;
    for(const [id,tool,size,a,action] of [
      ["frontAxle","hex",6,-12],["frontWheel","hand",0,1,"lift"],
      ["frontPadPin","hex",3,-10],["frontPads","hand",0,1,"lift"],
      ["frontCaliper","block",0,1],["frontLever","bleed",0,1]
    ]){
      b.take(tool);if(size)b.size(size);b.stroke(id,a,action);
      if(b.result?.fault)throw Error(b.result.message);
    }
    b.select("frontCaliper",true);
  });await settle();await click("回抽");await settle();await shot("bleed");
  assert(await p.evaluate(()=>studio.bench.s.front.air>0&&studioStage.bike.items.get("frontBlock").scale.z>3));
  await click("推注");await settle();
  assert.equal(await p.evaluate(()=>studio.bench.s.front.air),0);
  assert.deepEqual(errors,[]);
  console.log("Rear carrier, bilateral short pins and brake caliper over 41 poses, four rim contacts, catch cup and bleed spacer OK");
}catch(e){await shot("failure");throw e}finally{await browser.close()}

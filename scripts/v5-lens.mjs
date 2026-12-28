import {garage} from "./garage-harness.mjs";
import assert from "node:assert/strict";
const mobile=process.argv.includes("--mobile");
const {browser,p,errors,shot,click,goto,settle}=await garage(mobile?"v6-lens-phone":"v6-lens","free");
const wait=async()=>{await settle();await settle()};
const tick=async name=>{await click(name);await settle()};
async function fit(){
  assert.deepEqual(await p.evaluate(()=>{
    const out=[];
    for(const el of document.querySelectorAll(".ex-lens button,.ex-toolbar button,.ex-strip button,.ex-grid button")){
      const r=el.getBoundingClientRect();
      if(!r.width||!r.height)continue;
      const hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
      if(!el.contains(hit))out.push([el.innerText,r.x,r.y,hit?.className]);
    }
    return out.slice(0,6);
  }),[]);
}
async function select(id,level=4){
  await p.evaluate(({id,level})=>studio.bench.exploded.focus(id,level),{id,level});await wait();
  assert.equal(await p.evaluate(()=>studioStage.plate.selected.part.id),id);
}
async function align(i){
  await wait();
  const {gap,angle}=await p.evaluate(i=>{
    const v=studioStage,b=v.bike,c=b.frontWheel.rays[i].nipple,h=v.tools.handle;
    const pos=c.position.clone().set(0,0,-6.85);
    const work=c.localToWorld(pos),grip=h.getWorldPosition(pos.clone());
    return {gap:work.distanceTo(grip)/v.modelRoot.scale.x,angle:c.getWorldQuaternion(c.quaternion.clone()).angleTo(h.getWorldQuaternion(c.quaternion.clone()))};
  },i);
  assert(gap<.001&&angle<.001,JSON.stringify({gap,angle}));
}
try{
  p.setDefaultTimeout(18000);
  if(mobile)await p.setViewportSize({width:390,height:844});
  await goto();await p.waitForFunction(()=>window.studio?.mode==="free");await wait();
  await p.getByLabel("选择车型").selectOption("软尾山地车");
  await p.waitForFunction(()=>window.studio?.b.config.plan.family==="软尾山地车"&&studio.mode==="free");
  await tick("配车");await tick("升降座管");
  await p.waitForFunction(()=>window.lab?.body?.selection["slot.seatpost"].includes("dropper"));
  await p.locator(".eq-zones").getByRole("button",{name:"车架",exact:true}).click();
  for(const [k,label] of [["座管水壶","750 ml"],["下管水壶","500 ml"]]){
    await p.getByRole("group",{name:k,exact:true}).getByRole("button",{name:label,exact:true}).click();await wait();
  }
  await tick("车库");await p.waitForFunction(()=>window.studio?.bench?.w?.build.dropper);await wait();
  await tick("多级分解");await wait();
  const before=await p.evaluate(()=>JSON.stringify(studio.bench.s));
  const check=await p.evaluate(()=>{
    const a=studioStage.plate,bad=[];
    for(const id of ["lowerCradle","upperCradle","saddleFrontBolt","post","fitReserveCage","fitBottleCage","postAdapter","dropWire","dropRemote"]){
      const q=a.units.get(id);
      if(!q?.surfaces.length||q.push.offset.length()<12)bad.push(id);
    }
    for(const id of ["fitReserve","fitBottle"]){
      const x=a.units.get(id),y=a.units.get(id+"Cage"),z=a.units.get(id+"CageBolt0");
      if(!(x.push.stage<z.push.stage&&z.push.stage<y.push.stage&&x.push.initial.length()>105&&z.push.initial.dot(z.axis)>15))bad.push("order "+id);
    }
    return bad;
  });
  assert.deepEqual(check,[]);
  for(const id of ["saddle","fitReserve","dropWire"]){
    await select(id,2);await fit();await shot(id);
    await tick("逐件视图");await fit();await shot(id+"-pieces");
  }
  for(const [id,keys] of [["frontSpoke5",["弯头","滚牙"]],["rearNipple1",["槽口"]],
    ["frontRim",["气门孔","辐条孔"]],["frontDiscBolt0",["梅花孔","螺纹"]],["frontAxle",["螺纹"]]]){
    await select(id,3);await fit();
    const name=await p.evaluate(()=>studio.bench.exploded.piece.name);
    await tick("放大"+name);await wait();
    await shot(id);
    for(const [i,k] of keys.entries()){
      await tick(k);await wait();await fit();
      assert(await p.evaluate(k=>{
        const c=studioStage.plate,b=c.selected.details.get(k);
        return c.atlas.detail===k&&c.origin.distanceTo(b.getCenter(c.origin.clone()))<.01&&c.root.visible&&Number.isFinite(c.size);
      },k));
      await shot(id+"-"+i);
    }
    await tick("全貌");await tick("分解翻面");await fit();
  }
  await tick("退出多级分解");await wait();
  assert.equal(await p.evaluate(()=>JSON.stringify(studio.bench.s)),before);
  for(const i of [0,7,14,23]){
    await p.evaluate(i=>{
      const b=studio.bench;
      b.take("nipple");b.select("frontNipple"+i,true);b.begin("frontNipple"+i);b.preview(-.22);
    },i);
    await align(i);
    await p.evaluate(()=>studio.bench.commit());await align(i);
    if(i===7)await shot("instrument");
    assert.equal(await p.evaluate(i=>studio.bench.s.front.spokes[i],i),-.22);
  }
  assert.deepEqual(errors,[]);
  console.log("Real contact, thread and elbow close-ups, plate navigation, reversible grouped travel OK");
}catch(e){await shot("failed");console.log(errors);throw e}finally{await browser.close()}

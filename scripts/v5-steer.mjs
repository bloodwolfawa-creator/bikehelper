import assert from "node:assert/strict";
import {garage} from "./garage-harness.mjs";
const mobile=process.argv.includes("--mobile"),{p,browser,errors,button,click,shot,goto,settle}=await garage(mobile?"v6-turn-phone":"v6-turn","free");
p.setDefaultTimeout(25000);
const state=()=>p.evaluate(()=>structuredClone(studio.bench.s));
const selected=()=>p.evaluate(()=>studio.bench.selected);
const wait=async()=>{await settle();await settle()};
const choose=(name,n)=>p.getByRole("combobox",{name,exact:true}).selectOption(String(n));
const pick=async name=>{await click("整车零件");await click("定位"+name);await settle()};
const tick=async name=>{await click(name);await settle()};
const tool=async name=>{await tick("拿取"+name)};
const close=async()=>{if(await button("收起抽屉").isVisible())await tick("收起抽屉")};
async function verify(){
  await wait();
  assert.deepEqual(await p.evaluate(()=>{
    const bad=[];
    for(const el of document.querySelectorAll(".fw-top,.fw-rail,.fw-pick,.fw-play,.fw-drawer,.fw-scroll,.fw-bottom")){
      if(el.scrollWidth>el.clientWidth+3)bad.push([el.className,el.scrollWidth,el.clientWidth]);
    }
    const selector=document.querySelector(".fw-drawer")?".fw-drawer>header button":".fw-top button,.fw-rail button,.fw-play button,.fw-pick button,.fw-pick select,.fw-toast,.fw-return";
    for(const el of document.querySelectorAll(selector)){
      const r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
      if(!el.contains(hit))bad.push([el.getAttribute("aria-label")||el.innerText,r.x,r.y,hit?.className]);
    }
    if(document.querySelectorAll("canvas").length!==1)bad.push("canvas leak");
    return bad;
  }),[]);
}
async function touchPoint(id,dx=0,dy=0){
  const coord=await p.evaluate(id=>{
    const v=studioStage,r=v.node.getBoundingClientRect(),a=v.tools.point(id);
    const [x,y]=v.project(a,v.scene);
    for(const k of [0,3,5,9,14,21,30,41])for(const t of [0,1,2,3,4,5,6,7]){
      const clientX=x+r.x+Math.cos(t*Math.PI/4)*k,clientY=y+r.y+Math.sin(t*Math.PI/4)*k;
      const el=document.elementFromPoint(clientX,clientY);
      if(el===v.node&&v.pick({clientX,clientY})?.id===id)return [clientX,clientY];
    }
  },id);
  assert(coord,"no hit on "+id);
  const [x,y]=coord;
  await p.mouse.move(x,y);await p.mouse.down();
  if(dx||dy)await p.mouse.move(x+dx,y+dy,{steps:6});
  await p.mouse.up();await settle();
}

const family=async name=>{
  await p.getByRole("combobox",{name:"选择车型"}).selectOption({label:name});
  await p.waitForFunction(name=>window.studio?.mode==="free"&&studio.b.config.plan.family===name,name);
  await wait();
};
async function check(){
  const errors=await p.evaluate(()=>{
    const v=studioStage,b=studio.bench,m=v.bike,w=m.frontWheel,errors=[];
    m.root.updateWorldMatrix(true,true);
    const world=(o,x=0,y=0,z=0)=>o.localToWorld(o.position.clone().set(x,y,z));
    const coord=(o,...point)=>m.root.worldToLocal(world(o,...point));
    const near=(a,b,label,err=.005)=>{if(a.distanceTo(b)>err)errors.push(label+" Δ "+a.distanceTo(b))};
    near(coord(w.caliper),coord(w.axle),"wheel/caliper");
    near(coord(w.fixed),coord(w.axle),"wheel/axle");
    near(coord(m.items.get("forkMount")),coord(w.axle),"wheel/arch");
    const centre=world(w.axle),normal=world(w.axle,0,0,1).sub(centre).normalize();
    const r=(m.g.r-m.d.width/2)*Math.sqrt(1-normal.y**2)+m.d.width/2;
    if(Math.abs(centre.y/v.modelRoot.scale.x-r)>.015)errors.push("front wheel above ground");
    near(coord(m.items.get("face")),coord(m.bars.handle),"face");
    for(const [id,{curve,frame}] of m.loom.arcs){
      const {seal}=m.loom.sockets.get(id);
      near(coord(seal),m.root.worldToLocal(frame.localToWorld(curve.v3.clone())),id+" seal");
      const p=frame.localToWorld(curve.getPoint(.51));
      near(v.tools.point(id),p,id+" pick",.00001);
      if(!Number.isFinite(curve.getLength()))errors.push(id+" invalid hose");
      if(m.d.bars==="flat"&&id.endsWith("Cable")){
        const key=id==="shiftCable"?"barrel":"leftBarrel";
        near(coord(m.items.get(key),0,0,8),curve.v0,id+" barrel");
      }
    }
    return errors;
  });
  assert.deepEqual(errors,[]);
}
try{
  if(mobile)await p.setViewportSize({width:390,height:844});
  await goto();await p.waitForFunction(()=>window.studio?.mode==="free");await wait();
  await pick("右把套");await verify();await check();await touchPoint("rightGrip",55,6);
  assert(Math.abs((await state()).steer)>4);await check();
  await tick("回正");await tick("左转");await tick("左转");await wait();await check();
  assert.equal((await state()).steer,44);
  await shot("01-turn");
  await tick("全景复位");await wait();await shot("02-whole");
  await p.reload();await p.waitForFunction(()=>window.studio?.mode==="free"&&studio?.bench?.s.steer===44);await wait();await check();
  await pick("横把");await tick("回正");await pick("后变速线");await wait();await check();await verify();
  await tick("收进");await tick("收进");await tick("收进");await wait();await verify();await shot("03-routing");
  assert((await state()).lines.shiftCable.feed< -38);
  await pick("右把套");await tick("左转");await tick("左转");await tick("左转");
  const s=await state();assert(s.steer>0&&s.steer<56);
  await tick("回正");await pick("后变速线");
  for(let i=0;i<3;i++)await tick("放出");
  await pick("横把");for(let i=0;i<3;i++)await tick("左转");
  assert.equal((await state()).steer,56);await check();await tick("回正");
  await pick("前刹车油管");await tick("压缩检查");
  await tick("工具箱");await p.locator(".fw-drawer").getByRole("button",{name:"制动",exact:true}).click();
  await tick("拿取油管切割压针器");await tick("裁切");await verify();
  assert.equal((await state()).lines.frontHose.trim,0);
  await shot("04-cutter");await tool("手");await tick("车库");
  await family("公路车");await pick("弯把");await tick("右转");await tick("右转");await check();await verify();await shot("05-drops");
  await tick("车库");await family("城市通勤车");
  if(await p.evaluate(()=>studio.bench.w.build.mechanical)){
    const gap=()=>p.evaluate(()=>{
      const wheel=studioStage.bike.frontWheel;
      const at=o=>o.getWorldPosition(o.position.clone());
      return [at(wheel.port).distanceTo(at(wheel.pinch)),...at(wheel.port).toArray()];
    });
    await pick("前刹把");await wait();const a=await gap();
    await p.evaluate(()=>{const b=studio.bench;b.begin("frontLever");b.preview(1);b.focus("frontCaliper")});await wait();
    const c=await gap();
    assert(c[0]<a[0]-.001);assert.deepEqual(c.slice(1),a.slice(1));
    await shot("06-pulled");
    await p.evaluate(()=>{const b=studio.bench;b.cancel();b.draw()});await wait();
    assert.deepEqual(await gap(),a);
  }
  assert.deepEqual(errors,[]);console.log("Handlebar dragging, housing length, steering lock, rotors, caliper stop, persistence and contact patch OK");
}catch(e){await shot("failed");console.log(errors);throw e}finally{await browser.close()}

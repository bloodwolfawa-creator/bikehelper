import assert from "node:assert/strict";
import {garage} from "./garage-harness.mjs";
const mobile=process.argv.includes("--mobile"),{p,browser,errors,button,click,shot,goto,settle}=await garage(mobile?"v6-wrap-phone":"v6-wrap","free");
p.setDefaultTimeout(14000);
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
async function insert(name){
  await click("零件盘");
  await p.getByRole("combobox",{name:"盘中零件"}).selectOption({label:name});
  await tick("装回原位");
}
const fault=()=>p.evaluate(()=>studio.bench.result.fault);
const wrap=async()=>+(await state()).wrap[1];
const item=async(id,tool)=>{await pick(id);if(tool)await tick("拿取"+tool);await wait();await verify()};
try{
  if(mobile)await p.setViewportSize({width:390,height:844});
  await goto();await p.waitForFunction(()=>window.studio?.mode==="free");await wait();
  await p.getByLabel("选择车型").selectOption("公路车");
  await p.waitForFunction(()=>window.studio?.b.config.plan.family==="公路车"&&studio.mode==="free");
  await item("右把带");
  await shot("01-wound");
  await tick("取下");assert(await fault());assert.equal(await wrap(),1);
  await touchPoint("rightGrip",-59,0);assert((await wrap())<1&&(await wrap())>.49);
  await tick("退绕");await wait();await shot("02-unwinding");
  const partial=await state();
  await p.reload();await p.waitForFunction(()=>window.studio?.mode==="free");await wait();
  if(await p.evaluate(()=>studio.b.config.plan.family)!=="公路车"){
    await p.getByLabel("选择车型").selectOption("公路车");
    await p.waitForFunction(()=>studio.b.config.plan.family==="公路车"&&studio.mode==="free");await wait();
  }
  assert.deepEqual((await state()).wrap,partial.wrap);
  await item("右把带");
  for(let i=0;i<4;i++)await tick("退绕");
  assert(await fault());assert.equal(await wrap(),.055);
  await item("右膨胀把堵");await tick("取下");assert(await fault());
  await item("右把堵膨胀螺栓","内六角");await choose("工具尺寸",3);
  await tick("逆时针");await wait();await shot("03-plug");
  await item("右膨胀把堵","手");await tick("取下");await close();
  assert((await state()).tray.rightPlug);
  await item("右把带");await tick("退绕");assert.equal(await wrap(),0);await tick("取下");await close();
  assert((await state()).tray.rightGrip);
  await item("后刹把夹环螺栓","内六角");await choose("工具尺寸",5);
  await tick("逆时针");assert(await fault());
  await item("右手变胶套","手");await tick("翻起");assert((await state()).hood[1]);
  await item("后刹把夹环螺栓","内六角");await tick("逆时针");await shot("04-clamp");
  assert((await state()).threads.rearLeverBolt<0);
  await tick("顺时针");await item("右手变胶套","手");await tick("扣回");assert(!(await state()).hood[1]);
  await insert("右把带");await close();await item("右把带");await tick("缠绕");assert((await wrap())>0);
  await insert("右膨胀把堵");await close();await item("右把堵膨胀螺栓","内六角");
  await choose("工具尺寸",3);await tick("顺时针");
  await item("右把带","手");for(let i=0;i<4;i++)await tick("缠绕");
  assert.equal(await wrap(),1);
  const saved=await state();
  assert.deepEqual(saved.tray,{});
  await tick("多级分解");await wait();
  await tick("总成视图");
  const frames=[];
  for(const t of [0,.27,.45,.65,1,0]){
    await p.evaluate(t=>{const a=studio.bench.exploded;a.spread=t;a.refresh()},t);
    await wait();
    const data=await p.evaluate(()=>{
      const a=studioStage.plate,m=studioStage.bike,t=m.bars.tapes[1],g=t.strip.geometry;
      const r=g.boundingBox.getSize(t.tip.clone());
      const total=t.centreline.slice(1).reduce((n,u,i)=>n+u.distanceTo(t.centreline[i]),0);
      return [r.length(),total,t.total,a.atlas.group];
    });
    assert.equal(data[3],"bar");assert(Math.abs(data[1]/data[2]-1)<.009);assert(data.slice(0,3).every(Number.isFinite));frames.push(data.slice(0,3).map(Math.round));
    if(t)await shot("stage-"+t);
  }
  assert.deepEqual(frames[0],frames.at(-1));
  assert(frames[0][0]>frames[4][0]+50);
  await tick("逐件视图");await wait();await shot("05-fittings");await tick("放大右把带");await wait();await shot("06-rolled");
  await tick("退出多级分解");await wait();
  assert.deepEqual(await state(),saved);
  assert.deepEqual(errors,[]);console.log("Bar wrapping and bracket service OK",frames);
}catch(e){await shot("failed");console.log(errors,await p.evaluate(()=>({id:studio.bench.selected,msg:studio.bench.result,wrap:studio.bench.s.wrap})));throw e}finally{await browser.close()}

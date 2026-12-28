import assert from "node:assert/strict";
import {garage} from "./garage-harness.mjs";
const mobile=process.argv.includes("--mobile"),{p,browser,errors,button,click,shot,goto,settle}=await garage(mobile?"v5-free-phone":"v5-free","free");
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
async function home(){
  await click("车库");await settle();assert.equal(await selected(),"");
}
try{
  if(mobile)await p.setViewportSize({width:390,height:844});
  await goto();await p.waitForFunction(()=>window.studio?.mode==="free");await verify();await shot("01-free");
  assert(!await p.locator(".ds-panel,.gr-dock,.mc-tools").count());
  await pick("座管夹螺栓");await tool("内六角");await tick("逆时针");await verify();
  assert.equal((await state()).threads.postBolt,undefined);assert(await p.getByText("为什么",{exact:true}).isVisible());
  await p.getByText("为什么",{exact:true}).click();await verify();await close();
  await choose("工具尺寸",4);await wait();
  await touchPoint("postBolt",-80,0);
  assert((await state()).threads.postBolt<0);
  await tick("撤销操作");assert.equal((await state()).threads.postBolt,undefined);await tick("重做操作");
  await tool("手");await pick("座管");await touchPoint("post",0,60);
  assert((await state()).post<0);
  await pick("座管夹螺栓");await tool("内六角");await choose("施力幅度",4);await tick("顺时针");
  await tick("整车快照");await p.getByLabel("快照名").fill("调整座高");await tick("保存快照");await close();
  const baseline=await state();
  await pick("后桶轴");await choose("工具尺寸",6);await tick("逆时针");await verify();
  assert((await state()).tray.rearAxle);await close();await tool("手");await pick("后轮");await tick("取下");await shot("02-tray");
  await tick("单独查看");await verify();await shot("03-rear");
  const wheelMarks=()=>p.evaluate(()=>{
    const m=studioStage.bike;
    const at=id=>m.items.get(id).getWorldPosition(m.root.position.clone());
    const c=at("rearWheel"),v=at("rearValve").sub(c);
    return {c:c.toArray(),r:v.length(),a:Math.atan2(v.y,v.x)};
  });
  const a=await wheelMarks();
  await tick("向右转动");await wait();
  const turn=await wheelMarks();
  assert((await state()).tray.rearWheel.angle>0);
  assert(a.c.every((n,i)=>Math.abs(turn.c[i]-n)<1e-5));
  assert(Math.abs(a.r-turn.r)<1e-5);
  assert(Math.abs(Math.cos(turn.a-a.a)-Math.cos((await state()).tray.rearWheel.angle*Math.PI/180))<1e-4);
  await tick("向左转动");await wait();
  assert.equal((await state()).tray.rearWheel.angle,0);
  assert(Math.abs(Math.cos((await wheelMarks()).a-a.a)-1)<1e-4);
  await pick("飞轮锁环");await tool("飞轮套筒");await tick("逆时针");await verify();
  assert((await state()).spin<0);assert(!(await state()).tray.lockring);
  await shot("04-socket");await tool("链鞭");await tick("顺时针");assert((await state()).whip);
  await tool("飞轮套筒");await tick("逆时针");await close();
  assert((await state()).tray.lockring);assert(!(await state()).whip);
  await tool("手");await pick("铆合片组");await tick("取下");assert(!(await state()).tray.carrier);
  await pick("11 T 齿片");await tick("取下");await close();
  assert((await state()).tray.cog0);
  await pick("13 T 齿片");await tick("取下");await close();
  await pick("第 1 垫圈");await tick("取下");await close();
  assert((await state()).tray.spacer1);
  await tick("车库");await tick("出库试骑");await verify();
  assert(await p.getByText("无法支承试骑",{exact:true}).count());await close();
  await p.reload();await p.waitForFunction(()=>window.studio?.mode==="free");await wait();
  assert((await state()).tray.spacer1);assert((await state()).post<0);
  await tick("整车快照");await tick("恢复调整座高");assert.deepEqual(await state(),baseline);
  await tick("撤销操作");assert((await state()).tray.cog0);await tick("重做操作");
  await pick("前桶轴");await tool("内六角");await choose("工具尺寸",6);await choose("施力幅度",4);await tick("逆时针");await close();
  await tool("手");await pick("前轮");await tick("取下");await close();await pick("前刹把");await tick("捏闸");assert((await state()).front.travel>=1);
  await insert("前轮");assert((await state()).tray.frontWheel);await shot("05-blocked");
  await pick("前液压夹器");await click("工具箱");await click("制动");await click("拿取活塞推片");await tick("施力");
  assert.equal((await state()).front.travel,0);
  await insert("前轮");await insert("前桶轴");await tool("内六角");await tick("顺时针");
  await tool("手");await pick("变速微调旋钮");await tick("逆时针");await tick("逆时针");
  assert((await state()).index>=3);
  await tick("出库试骑");await p.waitForFunction(()=>studio.riding);assert(await p.evaluate(()=>studio.trial.s.index>.7));
  await tick("开始试骑");await p.waitForFunction(()=>studio.trial.f.t>.38);await tick("暂停试骑");await shot("06-fault");
  await tick("车库");assert((await state()).index>0);
  await tick("整车快照");await tick("恢复调整座高");await tick("出库试骑");await wait();assert(await p.evaluate(()=>!studio.trial.s.index));
  await tick("车库");await tick("自由设计");await tick("回到自由维修");await tick("零件内部");await tick("回到自由维修");await verify();
  await tick("整车工作台");await p.locator(".gr-dock").waitFor();await tick("自由维修");await verify();
  assert.equal((await state()).post,baseline.post);
  for(const [width,height] of (mobile?[[320,568],[390,844],[844,390]]:[[1280,720],[1024,768],[912,800]])){
    await p.setViewportSize({width,height});await verify();
    await pick("后夹器上螺栓");await tool("内六角");await verify();await shot("07-"+width);await home();
  }
  assert.deepEqual(errors,[]);
  console.log("Free garage OK",mobile?"mobile":"desktop","physical grips, cassette, caliper, tray, snapshot, rollback, ride and re-entry");
}catch(e){await shot("fail");console.log(errors);throw e}finally{await browser.close()}

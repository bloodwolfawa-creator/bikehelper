import assert from "node:assert/strict";
import {garage} from "./garage-harness.mjs";
const mobile=process.argv.includes("--mobile"),{p,browser,errors,button,click,shot,goto,settle}=await garage(mobile?"v6-refit-phone":"v6-refit","free");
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

const groups=name=>p.locator(".ds-groups").getByRole("button",{name,exact:true}).click();
const drawing=()=>p.evaluate(()=>structuredClone(studio.drawing));
const stamp=()=>p.evaluate(()=>({drawing:studio.drawing,b:studio.bench.s,card:studio.bench.cards.length}));
async function ready(mode="free"){
  await p.waitForFunction(mode=>window.studio?.bench&&studio.mode===mode,mode);await wait();
}
const kit=async(name,label)=>{
  await p.locator(".eq-zones").getByRole("button",{name:"车架",exact:true}).click();
  await p.getByRole("group",{name,exact:true}).getByRole("button",{name:label,exact:true}).click();await wait();
};
try{
  if(mobile)await p.setViewportSize({width:390,height:844});
  await goto();await ready();
  await click("养护与翻新");await click("长期");await click("起伏山路");
  await p.getByLabel("行程天气").selectOption("wet");
  await click("对照模拟");await click("只骑行");await click("每周补气、清洁上油");await tick("将这个方案写入本车");await close();
  const ridden=await state();assert(ridden.life.km>10);
  await pick("变速微调旋钮");await tick("逆时针");await tick("逆时针");
  await tick("自由设计");await groups("车架");await tick("车架涂装4");await groups("传动");
  const kept=await stamp();assert(kept.b.index>0&&kept.b.life.stretch>0);
  await p.locator(".ds-options").getByRole("button",{name:"单速",exact:true}).click();await wait();
  assert.equal((await drawing()).cogs.length,1);assert.equal((await state()).life.stretch,0);
  await tick("撤销设计");assert.deepEqual(await stamp(),kept);
  await tick("重做设计");assert.equal((await drawing()).cogs.length,1);await tick("撤销设计");
  await tick("回到自由维修");await tick("车库");await pick("变速微调旋钮");
  await tick("顺时针");const gear=(await state()).index;
  await tick("自由设计");await tick("撤销设计");
  assert.equal((await state()).index,gear);
  await tick("重做设计");await tick("回到自由维修");await tick("车库");
  await tick("整车快照");await p.getByLabel("快照名").fill("保持车况");await tick("保存快照");await close();
  const before=await stamp();await shot("01-kept");
  await tick("配车");await kit("下管水壶","500 ml");await kit("座管水壶","750 ml");
  await tick("去试骑");await ready("ride");
  const a=await stamp();
  assert.equal(a.drawing.paint,before.drawing.paint);
  assert.equal(a.b.life.km,before.b.life.km);assert.equal(a.b.index,gear);assert(a.card>=1);
  assert(await p.evaluate(()=>studio.trial.s.index>0&&studio.bench.w.parts.has("fitReserve")));
  await shot("02-ride");await tick("车库");await ready();
  await pick("座管水壶");await tick("取下");await close();assert((await state()).tray.fitReserve);
  await tick("配车");await kit("下管水壶","750 ml");await p.reload();await ready();
  const second=await stamp();
  assert.equal(second.b.life.km,before.b.life.km);assert(second.b.tray.fitReserve);
  assert.equal(second.drawing.paint,before.drawing.paint);
  await tick("配车");await tick("升降座管");
  await p.waitForFunction(()=>window.lab?.body?.selection["slot.seatpost"].includes("dropper"));
  await tick("车库");await ready();const third=await stamp();
  assert.equal(third.b.life.km,before.b.life.km);assert(third.b.tray.fitReserve);
  assert.equal(third.b.index,gear);assert.equal(third.drawing.paint,before.drawing.paint);
  assert(await p.evaluate(()=>studio.bench.w.build.dropper));
  await click("整车快照");await tick("恢复保持车况");await close();
  assert(!(await state()).tray.fitReserve);assert.equal((await state()).life.km,before.b.life.km);
  await tick("配车");await tick("诊断");await ready();assert(await p.evaluate(()=>studio.bench.layer==="jobs"));await close();
  await shot("03-return");await verify();assert.deepEqual(errors,[]);
  console.log("Design history, alignment, stock, cross-fit wear, accessory-only reload and component change OK",before.b.life.km);
}catch(e){
  await shot("failed");
  console.log(errors,await p.evaluate(()=>({mode:window.studio?.mode,km:window.studio?.bench?.s?.life?.km,index:window.studio?.bench?.s?.index,cards:window.studio?.bench?.cards.length,changes:Object.keys(localStorage).filter(k=>k.includes("refit")).length})));
  throw e;
}finally{await browser.close()}

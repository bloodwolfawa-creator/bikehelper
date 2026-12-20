import assert from "node:assert/strict";
import {garage} from "./garage-harness.mjs";

const {browser,p,errors,button,click,shot,settle,goto,work}=await garage("workspace");
const wait=fn=>p.waitForFunction(fn);
const focus=()=>p.evaluate(()=>lab.selected);
const panel=p.locator(".gb-panel");
const label=async n=>{await settle();await shot("garage-"+n)};
const hold=async name=>{const b=await button(name).boundingBox();await p.mouse.move(b.x+b.width/2,b.y+b.height/2);await p.mouse.down()};
const ride=()=>p.evaluate(()=>JSON.stringify([lab.f,lab.s,lab.history.length,lab.cursor,lab.config.tune,lab.config.plan,lab.gear.teeth,lab.gear.ring]));
const same=async()=>assert(await p.evaluate(()=>window.original===lab&&document.querySelectorAll("canvas").length===1&&lab.canvas===window.originalCanvas));
const noSpills=async()=>assert.deepEqual(await p.evaluate(()=>{
  const bad=[];
  for(const el of document.querySelectorAll(".v5-bar,.v5-tabs,.gb-panel,.gb-scroll,.tb-side,.tb-spread,.gb-roller,.gr-dock")){
    if(el.scrollWidth>el.clientWidth+2)bad.push(el.className+" scroll "+(el.scrollWidth-el.clientWidth));
  }
  for(const el of document.querySelectorAll(".gb-rail button,.eq-orbit button,.gr-pins button,.gb-roller button,.gr-dock button,.tb-view button,.tb-spread button,.tb-pins button,.gb-precise-head button")){
    const r=el.getBoundingClientRect();if(!r.width||!r.height)continue;
    const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
    if(!el.contains(hit))bad.push([el.ariaLabel||el.textContent,hit?.className]);
  }
  return bad;
}),[]);
try{
  await goto();
  assert.equal(await button("结构与调校").count(),0);
  await p.evaluate(()=>{window.original=window.lab;window.originalCanvas=lab.canvas});
  const before=await ride();
  await label("home");await noSpills();
  await click("转动曲柄");await wait(()=>lab.f.rearAngle<-.15);
  await click("换大飞");await wait(()=>!lab.gear.shifting&&lab.gear.teeth>24);
  await hold("按住后刹");await wait(()=>lab.f.rearPull>.96);await p.mouse.up();
  await wait(()=>lab.f.rearPull===0);
  await click("复位传动");await settle();assert.equal(await ride(),before);
  const ground=()=>p.evaluate(()=>{
    const {rear,front}=lab.body.ground;
    const at=id=>lab.fittedWorld.get(id).elements[13];
    return [at(front.id)-front.radius,at(rear.id)-rear.radius,at("handlebar_grips")];
  });
  await click("检查前叉");await settle();const free=await ground();
  await hold("压前叉");await wait(()=>lab.f.front>3);await label("spring");
  const pressed=await ground();
  assert(Math.abs(pressed[0])<.002&&Math.abs(pressed[1])<.002&&pressed[2]<free[2],JSON.stringify([free,pressed]));
  await p.mouse.up();await wait(()=>lab.f.front<.1);await click("关闭项目");
  await click("检查碗组");await settle();await hold("转动车把");await wait(()=>lab.actual.angleDeg>8);
  await label("steering");await p.mouse.up();await wait(()=>Math.abs(lab.actual.angleDeg)<.1);await click("关闭项目");
  await click("检查碟刹");await settle();await click("转前轮");await wait(()=>lab.f.frontAngle<-.08);
  await hold("捏前刹");await wait(()=>lab.f.frontPull>.55);await label("front-brake");
  await wait(()=>document.querySelector(".gb-grips output").innerText.endsWith("· 0 rpm"));
  await p.mouse.up();await wait(()=>lab.f.frontPull<.01);await click("关闭项目");
  await same();assert.equal(await ride(),before);
  await click("检查后拨");await settle();await same();
  assert.equal(await focus(),"rear_derailleur");
  await label("derailleur");
  await click("透明");await click("剖切");await p.getByRole("slider",{name:"剖切位置"}).fill("67");
  assert.equal(await p.evaluate(()=>lab.inspect.get(lab.selected).section),67);
  await click("撤销");await click("撤销");
  assert(!await p.evaluate(()=>lab.inspect.changed));
  await click("沿轴移出");assert(await p.evaluate(()=>lab.inspect.detached));await click("沿轴归位");
  await click("局部");await wait(()=>lab.frame.level==="local");await label("drive");
  await click("单件");await wait(()=>lab.frame.level==="part");
  await p.waitForTimeout(410);
  assert.deepEqual(await p.evaluate(()=>lab.body.items.filter(i=>i.unit.mesh.visible).map(i=>i.part.partId)),["rear_derailleur"]);
  await label("isolated");
  await click("整车");await click("数值辅助");await same();
  await label("precision");const initial=await p.getByRole("slider",{name:"导轮间距"}).inputValue();
  await p.getByRole("slider",{name:"导轮间距"}).fill("7");
  await click("急救");await p.locator(".gb-safety .bh-safety-hub").waitFor();await label("aid");
  await p.keyboard.press("Escape");await p.locator(".gb-safety").waitFor({state:"detached"});
  assert.equal(await p.getByRole("slider",{name:"导轮间距"}).inputValue(),"7");
  await p.keyboard.press("Escape");await button("数值辅助").waitFor();
  await click("数值辅助");
  assert.equal(await p.getByRole("slider",{name:"导轮间距"}).inputValue(),initial);
  await click("退出精调");await click("关闭项目");
  assert.equal(await ride(),before);
  await click("分解整车");
  await p.getByRole("slider",{name:"整车分解"}).fill("65");await click("标注");
  assert.equal(await p.evaluate(()=>lab.frame.progress),.65);await label("explode");
  const tag=p.locator(".iv-labels button").first();const target=await tag.getAttribute("data-part");
  await tag.click();assert.equal(await focus(),target);
  await click("合拢整车");await click("车库");await button("检查后拨").waitFor();await same();
  await click("转动曲柄");await wait(()=>lab.f.rearAngle<-.15);await click("试骑");await settle();
  assert.equal(await ride(),before);
  await p.keyboard.press("Control+k");await p.getByRole("searchbox").fill("后拨");await label("search");
  await click("查看后拨链器（含尾钩）");await click("上一级");
  assert.equal(await p.getByRole("searchbox").inputValue(),"后拨");
  await p.getByRole("searchbox").fill("蹭碟");assert((await panel.locator('[aria-label^="接单"]').count())>0);
  await click("关闭项目");
  await click("整车配色");await click("车架");await click("熔岩橙");await label("paint");
  await click("原配");await click("关闭项目");
  await click("检修手册");await button("原理").click();await label("principle");
  await click("专题");await label("topics");
  await click("检查表");await label("checklist");await click("排故");
  await panel.getByRole("button",{name:/后变速异响/}).click();
  await p.locator(".gp-steps button").first().waitFor();
  await label("reference");
  const steps=p.locator(".gp-steps button");
  const count=await steps.count();assert(count>=2);
  let preset=false;
  for(let i=0;i<count;i++){
    await steps.nth(i).click();await settle();await same();
    if(await p.locator(".gb-precision").count()){
      preset=true;
      assert.equal(await button("应用到本车").count(),0);
      await label("reference-detail");
    }
  }
  assert(preset);
  await click("关闭项目");assert.equal(await ride(),before);
  await click("实用工具");await label("pressure");
  await click("座高与刹把");await click("在 3D 中显示标注");
  await p.locator(".bh-fit-label").first().waitFor();
  const readout=await p.locator(".bh-fit-label").first().innerText();
  assert(readout.includes(String(await p.evaluate(()=>lab.config.fit.saddle))));
  assert(await p.locator(".bh-fit-label").first().evaluate(e=>getComputedStyle(e).position==="absolute"&&e.getBoundingClientRect().y>145));
  await label("ruler");await click("关闭项目");
  assert.equal(await p.locator(".bh-fit-label").count(),0);
  for(const [width,height] of [[390,844],[320,700],[844,390],[768,1024],[1024,768],[1366,820]]){
    await p.setViewportSize({width,height});await click("定位全车");await settle();
    await label("home-"+width);await noSpills();
    await click("检查后拨");await label("part-"+width);await noSpills();
    await click("数值辅助");await label("precision-"+width);await noSpills();
    await click("退出精调");await click("关闭项目");await settle();
  }
  await p.getByRole("button",{name:/^调校本车/}).click();await click("动手调后拨");
  const current=await work();await click("数值辅助");
  await p.getByRole("slider",{name:"导轮间距"}).fill("7");
  await click("动手调校");assert.deepEqual(await work(),current);
  await click("数值辅助");await p.getByRole("slider",{name:"导轮间距"}).fill("7");
  await click("应用到本车");assert((await work()).live);
  await click("返回维修车库");
  await click("检查后拨");await click("数值辅助");assert.equal(await p.getByRole("slider",{name:"导轮间距"}).inputValue(),"7");
  await click("保存并试骑");await button("开始试骑").waitFor();await same();
  assert.deepEqual(errors,[]);
  console.log("One canvas, component views, preview/commit, emergency interruption, guide presets, tools, stand test, ride and six viewports OK");
}catch(e){
  console.log("Error list",errors,await p.evaluate(()=>[window.state?.getState().bench,window.lab?.selected]));
  await shot("workspace-failure");throw e;
}finally{await browser.close()}

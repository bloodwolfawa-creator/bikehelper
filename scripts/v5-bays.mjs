import {readFile} from "node:fs/promises";
import {garage} from "./garage-harness.mjs";
import assert from "node:assert/strict";
const mobile=process.argv.includes("--mobile");
const {p,goto,click,shot,button,browser,errors,settle}=await garage(mobile?"v6-bays-mobile":"v6-bays","free");
p.setDefaultTimeout(22000);
const drawer=p.locator(".fw-drawer");
const action=async name=>{await drawer.getByRole("button",{name,exact:true}).click();await settle()};
const state=()=>p.evaluate(()=>structuredClone(studio.bench.s));
const code=()=>p.evaluate(()=>studio.bench.guest?.id);
const ready=async visiting=>{
  await p.waitForFunction(v=>!!window.studio?.bench&&!!studio.bench.guest===v&&studio.mode==="free",visiting);
  await settle();await settle();
};
const check=async()=>{
  await settle();
  assert.deepEqual(await p.evaluate(()=>{
    const bad=[];
    for(const e of document.querySelectorAll(".fw-top,.fw-scroll,.fw-rail,.fw-drawer,.by-actions,.by-item,.v5-bar,.by-custom")){
      if(e.scrollWidth>e.clientWidth+3&&e.scrollWidth>0)bad.push([e.className,e.scrollWidth,e.clientWidth]);
    }
    if(document.querySelectorAll("canvas").length!==1)bad.push("canvas count");
    return bad;
  }),[]);
};
const pick=async t=>{await click("整车零件");await click("定位"+t);await settle()};
const file=async()=>{
  const [d]=await Promise.all([p.waitForEvent("download"),action("下载车辆文件")]);
  return JSON.parse(await readFile(await d.path(),"utf-8"));
};
try{
  if(mobile)await p.setViewportSize({width:390,height:844});
  await goto();await ready(false);
  await pick("变速微调旋钮");await click("逆时针");await click("逆时针");
  const own=await state();assert.equal(own.index,1);
  await click("诊断");await action("组合3项");await check();await shot("random");await action("随机接车");
  await ready(true);await check();assert.equal(await p.evaluate(()=>studio.bench.order.ids.length),3);
  await action("验收整车");assert(await p.getByText(/仍有 .* 项异常/).count());
  assert(!await p.locator(".by-cause").count());await action("查看原因");
  assert.equal(await p.locator(".by-cause").count(),3);await check();await shot("reasons");
  const active=await code();
  await click("回到我的车");await ready(false);assert.deepEqual(await state(),own);
  await click("诊断");await action("用本车出题");await p.getByLabel("工单名称").fill("周末送修");
  await p.getByLabel("车主描述").fill("重踩会响，变速也变慢了。");await check();await shot("compose");await action("存为独立挑战");
  await ready(true);assert.notEqual(await code(),active);
  await action("上手检修");await pick("变速微调旋钮");await click("顺时针");assert.equal((await state()).index,.5);
  const id=await code();
  await p.reload();await ready(true);assert.equal(await code(),id);assert.equal((await state()).index,.5);
  await action("上手检修");await pick("变速微调旋钮");await click("顺时针");assert.equal((await state()).index,0);
  await click("验收维修");await action("验收整车");assert(await p.getByText("验收通过",{exact:true}).count());await check();await shot("pass");
  await action("分享工单");const problem=await file();assert.equal(problem.state.index,1);assert.equal(problem.order.kind,"自拟");
  await action("当前车辆");const solved=await file();assert.equal(solved.state.index,0);assert(!solved.order);
  await click("回到我的车");await ready(false);assert.deepEqual(await state(),own);
  await click("装车");await action("前轮总成");await action("链条与快扣");await check();await shot("assembly");await action("生成挑战");await ready(true);
  assert((await state()).tray.frontWheel&&(await state()).tray.quickLink);
  await click("回到我的车");await ready(false);await click("车辆收藏");await check();await shot("shelf");
  await action("导入车辆");await p.getByLabel("车辆链接或分享码").fill('{"format":"BikeHelper/6.2"}');await action("读取车辆");
  await drawer.getByRole("alert").waitFor();await check();
  await p.getByLabel("车辆文件",{exact:true}).setInputFiles({name:"test.bikehelper.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(solved))});
  await drawer.getByText("作为新车打开").waitFor();assert.equal(await code(),undefined);
  await action("作为新车打开");await ready(true);assert.equal((await state()).index,0);
  await click("回到我的车");await ready(false);
  await p.getByLabel("选择车型").selectOption("公路车");
  await p.waitForFunction(()=>window.studio?.drawing.bars==="drop");await ready(false);
  await p.evaluate(()=>Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:async text=>{window._url=text}}}));
  await click("分享车辆");await action("复制车辆链接");const url=await p.evaluate(()=>window._url);assert.match(url,/^https:.*#bh=BH62/);
  await check();await shot("share");
  await click("收起抽屉");await p.getByLabel("选择车型").selectOption("软尾山地车");
  await p.waitForFunction(()=>window.studio?.drawing.suspension==="full");await ready(false);
  const orig=await state();
  await p.goto(p.url().split("#")[0]+"#"+url.split("#")[1]);await drawer.getByText("作为新车打开").waitFor();
  assert.equal(await code(),undefined);assert.deepEqual(await state(),orig);await check();await shot("read");
  await action("作为新车打开");await ready(true);
  assert.deepEqual(await p.evaluate(()=>[lab.s.road,studio.drawing.bars,lab.gear.rings,studio.bench.w.rings]),[true,"drop",[50,34],[50,34]]);
  await shot("imported-road");await click("回到我的车");await ready(false);
  assert.deepEqual(await state(),orig);assert(!await p.evaluate(()=>lab.s.road));
  await click("诊断");await action("情境诊断");await p.waitForFunction(()=>!!window.practice);
  assert.deepEqual(errors,[]);
  console.log("Bays, custom & blind repair, assembly, isolated reload, grading, download/upload, road link and own bike restore",mobile?"mobile":"desktop","OK");
}catch(e){console.log(errors);await shot("failure");throw e}finally{await browser.close()}

import assert from "node:assert/strict";
import {garage} from "./garage-harness.mjs";
const {browser,p,errors,button,click,shot,settle,work,goto,path}=await garage("roadside-shots");
const probe=async name=>{
  await click(name);await p.waitForFunction(()=>!document.querySelector(".pt-controls [role=status] span").textContent.includes("…"));
};
const state=()=>p.evaluate(()=>JSON.stringify([lab.f,lab.s,lab.cursor,lab.history,lab.config.fit,lab.config.tune]));
const checkTimeline=async()=>{
  await settle();
  const signal=await button("停车检修").boundingBox(),range=await p.getByRole("slider",{name:"试骑回放",exact:true}).boundingBox();
  assert(signal&&range&&signal.x>=range.x+range.width-1&&range.width>48,JSON.stringify({signal,range}));
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
};
try{
  await goto();await click("试骑");await click("山地碎石");
  await click("开始试骑");await p.waitForFunction(()=>lab.f.x>3.12);
  await shot("road");await click("停车检修");await settle();
  assert(!await p.evaluate(()=>lab.running));
  assert.match(await p.locator(".pt-header").innerText(),/山地碎石.*已暂停/s);
  await shot("stop");await probe("压后胆");await click("返回试骑");await settle();
  assert(await p.evaluate(()=>!lab.running&&lab.f.x>3&&lab.history.length>1));
  const before=await state();
  await click("停车检修");await settle();await probe("转曲柄");await probe("拨后挡");
  await click("返回试骑");await settle();assert.equal(await state(),before,"inspection changed original ride");
  await click("停车检修");await probe("测胎压");await click("调胎压");await settle();
  assert.equal((await work()).v.targetWheel,2);
  await path(["valve","tap","打气筒"],["pump","pump","打气筒"],["valve","right"],["tread","spin"],["valve","tap","打气筒"]);
  await click("保存本车调校");await settle();await probe("测胎压");await click("检查记录");
  const log=await p.locator(".pt-log").innerText();
  assert.match(log,/上次.*前胎 1\.9 bar · 后胎 1\.9 bar.*复查.*前胎 1\.9 bar · 后胎 2\.0 bar/s);
  await shot("before-after");await click("继续检查");await click("原路复骑");await settle();
  assert(await p.evaluate(()=>lab.s.route==="gravel"&&lab.s.frontPressure===1.9&&lab.s.pressure===2&&lab.f.x===0));
  await click("骑手");await click("动手调座高");assert.equal((await work()).job.station,"seat");await click("返回维修车库");
  await click("悬架");await click("动手调后胆");assert.equal((await work()).job.station,"shock");await click("返回维修车库");
  await click("悬架");await p.getByRole("combobox",{name:"观察视角"}).selectOption({label:"前叉"});
  await click("动手调气叉");assert.equal((await work()).job.station,"fork");await click("返回维修车库");
  await click("试骑");
  for(const [width,height] of [[1366,820],[390,844],[320,720],[844,390],[768,1024]]){
    await p.setViewportSize({width,height});await checkTimeline();
    if(width===320||width===390){
      await shot("width-"+width);await click("停车检修");await settle();await shot("stop-"+width);
      const covered=await p.evaluate(()=>{
        const edge=document.querySelector(".pt-header").getBoundingClientRect().bottom;
        return [...document.querySelectorAll(".pt-pins button:not([hidden])")].filter(e=>e.getBoundingClientRect().top<edge).map(e=>e.textContent);
      });
      assert.deepEqual(covered,[],"roadside labels cover the stop summary");
      await click("返回试骑");
    }
  }
  assert.deepEqual(errors,[]);
  console.log("Paused roadside capture, residual ride, inspection comparison, retest, rider and suspension tools, five responsive widths OK");
}catch(e){await shot("failure");console.log(errors,(await work())?.message);throw e}
finally{await browser.close()}

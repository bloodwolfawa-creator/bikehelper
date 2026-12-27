import {garage} from "./garage-harness.mjs";
import assert from "node:assert/strict";
const mobile=process.argv.includes("--mobile");
const {p,browser,errors,button,click,shot,goto,settle}=await garage(mobile?"v6-care-mobile":"v6-care","free");
p.setDefaultTimeout(18000);
const state=()=>p.evaluate(()=>structuredClone(studio.bench.s));
const tool=async(category,name)=>{
  await click("工具箱");await p.locator(".fw-tabs").getByRole("button",{name:category,exact:true}).click();
  await click("拿取"+name);await settle();
};
const part=async name=>{await click("整车零件");await click("定位"+name);await settle()};
const check=async()=>{
  await settle();
  const bad=await p.evaluate(()=>{
    const bad=[];
    for(const el of document.querySelectorAll(".fw-drawer,.fw-scroll,.fw-tabs,.fw-swap,.life-odo,.fw-top,.fw-rail,.fw-pick,.fw-play")){
      if(el.scrollWidth>el.clientWidth+3)bad.push([el.className,el.clientWidth,el.scrollWidth]);
    }
    const sel=document.querySelector(".fw-drawer")?".fw-drawer>header button":".fw-top button,.fw-rail button,.fw-play button,.fw-pick button,.fw-pick select,.fw-toast,.fw-return";
    for(const el of document.querySelectorAll(sel)){
      const r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
      if(!el.contains(hit))bad.push([el.getAttribute("aria-label")||el.innerText,r.x,r.y,hit?.className]);
    }
    return bad;
  });
  assert.deepEqual(bad,[]);
};
const close=()=>click("收起抽屉");
try{
  if(mobile)await p.setViewportSize({width:390,height:844});
  await goto();await p.waitForFunction(()=>!!window.studio?.bench);
  await click("养护与翻新");await check();
  await click("二手车");await check();await shot("01-receive");
  await button("接收这辆车").nth(1).click();await click("存快照并接车");
  const old=await state();assert.equal(old.life.km,5630);
  await part("链条");await tool("测量","链条尺");await click("测量");
  await check();await shot("02-measure");
  assert.match(await p.getByRole("status").last().innerText(),/1\.21/);
  await click("零件内部");await settle();
  assert.equal(await p.evaluate(()=>studio.params.wear),old.life.stretch);
  await click("回到自由维修");await tool("养护","清洗液");await click("使用");await check();
  const cleaned=await state();assert(cleaned.life.dirt<old.life.dirt);
  assert(cleaned.life.stock.wash<old.life.stock.wash);
  assert.equal(cleaned.life.stretch,old.life.stretch);
  await tool("养护","链条油");await click("使用");await check();await shot("03-oil");
  assert((await state()).life.film>.7);
  await click("拿取快扣钳");await click("打开");await click("拿取手");await click("取下");
  await click("交换备件");await check();await shot("04-exchange");
  const replaced=await state();assert.equal(replaced.life.stretch,0);
  assert.equal(replaced.life.bin[0].id,"chain");
  await p.getByLabel("备件来源").selectOption("0");await click("交换备件");
  assert.equal((await state()).life.stretch,1.21);
  await click("交换备件");await click("装回原位");await click("拿取快扣钳");await click("闭合");
  await click("养护与翻新");await click("旧件");await check();await shot("05-bin");
  await click("记录");await check();await shot("06-log");
  await close();await click("出库试骑");await click("开始试骑");
  await p.waitForFunction(()=>studio.bench.s.life.km>5630.002);
  await click("暂停试骑");
  const traveled=await state();
  assert(traveled.life.km>5630);assert(traveled.life.stretch>0);
  await click("回起点");await settle();
  assert.equal((await state()).life.km,traveled.life.km);
  await p.reload();await p.waitForFunction(()=>!!window.studio?.bench);
  assert.deepEqual((await state()).life,traveled.life);
  await click("整车快照");await click("恢复接车前 · 0.0 km");assert.equal((await state()).life.km,0);
  await click("撤销操作");assert.deepEqual((await state()).life,traveled.life);
  for(const [w,h] of mobile?[[320,670],[844,390]]:[[980,677],[1280,720]]){
    await p.setViewportSize({width:w,height:h});await settle();
    await click("养护与翻新");await click("耗材");await check();await shot("07-pantry-"+w);
    await click("取用装配脂");await part("座管夹螺栓");await check();
    await click("取消选取");await click("拿取手");
  }
  assert.deepEqual(errors,[]);
  console.log("Used builds, gauge, matching microscopic view, wash, relube, spare round trip, ride, refresh, recovery, old parts, "+(mobile?"mobile":"desktop")+" OK");
}catch(e){await shot("failure");console.log(errors);throw e}finally{await browser.close()}

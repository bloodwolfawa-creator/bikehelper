import assert from "node:assert/strict";
import {garage} from "./garage-harness.mjs";
const {browser,p,goto,errors,shot,settle,click,button}=await garage("v5-design");
p.setDefaultTimeout(13000);
const panel=p.locator(".ds-panel");
const state=()=>p.evaluate(()=>structuredClone(studio.drawing));
const check=async()=>assert.deepEqual(await p.evaluate(()=>{
  const bad=[];
  for(const n of document.querySelectorAll(".ds-panel,.ds-panel .gb-scroll,.ds-stage,.ds-motion,.ds-groups,.gb-rail")){
    if(n.scrollWidth>n.clientWidth+2)bad.push([n.className,n.scrollWidth,n.clientWidth]);
  }
  for(const button of document.querySelectorAll(".ds-cam button,.ds-motion button,.ds-groups button,.ds-panel>header button,.ds-panel>footer button,.gb-rail button,.ds-markers button")){
    const r=button.getBoundingClientRect();
    if(!r.width||!r.height)continue;
    const at=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
    if(!button.contains(at))bad.push([button.getAttribute("aria-label")||button.innerText,at?.className,r.x,r.y]);
  }
  return bad;
}),[]);
async function set(label,v){
  const f=p.getByRole("spinbutton",{name:label+"数值",exact:true});
  await f.fill(String(v));await f.press("Enter");await settle();
}
const range=async(label,n)=>{
  await p.getByRole("slider",{name:label,exact:true}).evaluate((el,n)=>{
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(el,n);
    el.dispatchEvent(new Event("input",{bubbles:true}));
  },n);await settle();
};
async function drag(label,dx,dy){
  const r=await button(label).boundingBox();
  const x=r.x+r.width/2,y=r.y+r.height/2;
  await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+dx/2,y+dy/2);
  // A slow drag remains a single operation even across a layout stall.
  await p.waitForTimeout(625);await p.mouse.move(x+dx,y+dy,{steps:4});await p.mouse.up();
  await settle();
}
try{
  await goto();await check();
  const base=await p.evaluate(()=>JSON.stringify([lab.s,lab.f,lab.config.tune,lab.config.plan,lab.history.length]));
  await click("自由设计");await settle();
  assert(await panel.isVisible());await check();
  const original=await state();
  await shot("01-blueprint");
  await drag("拖动五通",0,-10);
  assert((await state()).bb>original.bb);
  await click("撤销设计");await settle();
  assert.equal((await state()).bb,original.bb);
  await click("重做设计");await settle();assert((await state()).bb>original.bb);
  await set("轴距",820);
  assert(await button("存在干涉").isDisabled());
  await click("试骑");await settle();assert.equal(await p.evaluate(()=>studio.mode),"design");
  await click("设计方案");await click("恢复初始设计");await click("上一级");
  await click("操控");await set("车把宽度",660);await set("把立长度",92);
  await click("轮组");await set("辐条数",36);await set("框高",41);
  await click("传动");await click("林道");await set("牙盘",36);
  await panel.getByLabel("自定义飞轮齿数").fill("11 18 18");assert(await button("应用齿组").isDisabled());
  await panel.getByLabel("自定义飞轮齿数").fill("11 13 15 17 22 26 31 38 44");await click("应用齿组");
  await click("局部放大");await settle();await shot("02-transmission");
  await click("全景复位");await panel.getByRole("button",{name:"悬架",exact:true}).click();await set("摇臂长度",81);await range("悬架行程",70);
  const compressed=await p.evaluate(()=>[studio.stroke,studioStage.bike.frontWheel.axle.position.y,studioStage.bike.rearWheel.axle.position.y]);
  assert.equal(compressed[0],.7);assert(compressed[2]>compressed[1]);
  await range("悬架行程",0);
  await click("装载");await click("后叉支撑");await set("总载荷",12);await set("后包右侧占比",75);
  await click("设计方案");await panel.getByLabel("方案名").fill("山地驮行");await click("存入方案");
  await click("上一级");await settle();
  const designed=await state();
  assert.deepEqual([designed.bar,designed.crank,designed.ring,designed.load,designed.cogs.length],[660,original.crank,36,12,9]);
  await shot("03-load");
  await click("试骑");await click("开始试骑");
  await p.waitForFunction(()=>studio.trial.f.x>1);
  await click("设计车轻一挡");await click("设计车轻一挡");await click("设计车轻一挡");
  await p.waitForFunction(()=>studio.trial.gear===studio.trial.request&&studio.trial.f.cog>=38);
  await shot("04-trial");
  const speed=await p.evaluate(()=>studio.trial.f.v);
  const brake=await button("前刹").boundingBox();
  await p.mouse.move(brake.x+7,brake.y+9);await p.mouse.down();
  await p.waitForFunction(()=>studio.trial.s.front>.6&&studio.trial.f.brake>0);await p.mouse.up();
  assert(await p.evaluate(v=>studio.trial.s.front===0&&studio.trial.f.v<v,speed));
  await click("暂停试骑");await click("零件内部");await settle();
  for(const [j,title] of ["塔基","液压刹车","避震器","轴承","链条"].entries()){
    await panel.locator(".ds-groups button").nth(j).click();await settle();
    await p.waitForFunction(()=>studio.info.readings.length===3);
    if(await button("暂停剖视").isVisible())await click("暂停剖视");
    await range("剖视时间",1050);await range("剖面展开",25);
    await shot("0"+(5+j)+"-"+title);
    const before=await p.evaluate(()=>studio.clock);
    await click("剖视单步");await settle();
    assert(Math.abs((await p.evaluate(()=>studio.clock))-before-.01)<1e-6);
    assert.equal(await p.locator(".ds-label").count(),4);
    await p.getByLabel("剖视速度").selectOption("0.01");
    await click("播放剖视");await p.waitForFunction(x=>studio.clock>x+.011,before);
    await click("暂停剖视");assert((await p.evaluate(()=>studio.clock))<before+.085);
  }
  await click("自由设计");await settle();
  for(const [width,height] of [[320,658],[390,844],[844,390],[1024,590],[1366,820]]){
    await p.setViewportSize({width,height});await settle();
    await click("车架");await settle();await check();
    if(width<=844)await shot("10-layout-"+width);
  }
  await click("返回整车工作台");await settle();await check();
  assert.equal(await p.evaluate(()=>JSON.stringify([lab.s,lab.f,lab.config.tune,lab.config.plan,lab.history.length])),base);
  assert(await p.evaluate(()=>!lab.workDisplay&&lab.scope&&lab.road.group.parent===lab.scene&&document.querySelectorAll("canvas").length===1));
  await p.reload();await p.waitForFunction(()=>window.lab?.scope);
  await click("自由设计");await settle();assert.deepEqual(await state(),designed);
  await click("设计方案");assert(await panel.getByText("山地驮行",{exact:false}).count());
  await click("车库");await click("检查飞轮");await click("塔基内部");await settle();
  assert.equal(await p.evaluate(()=>studio.cut),"hub");
  await p.keyboard.press("Escape");await settle();
  assert(await button("塔基内部").isVisible());
  await click("车库");
  for(const name of ["硬尾山地车","公路车","砾石公路车","城市通勤车","长途旅行车","计时公路车","单速街车","软尾山地车"]){
    await p.getByRole("combobox",{name:"选择车型"}).selectOption({label:name});
    await p.waitForFunction(name=>window.lab?.scope&&lab.config.plan?.family===name,name);
    await click("自由设计");await settle();
    const review=await p.evaluate(()=>studio.review);
    assert(review.closed,name+JSON.stringify(review.issues));
    await click("试骑设计");await settle();await click("开始试骑");
    await p.waitForFunction(()=>studio.trial.f.t>.09);await click("返回整车工作台");await settle();
  }
  assert.deepEqual(errors,[]);
  console.log("Eight builds, direct controls, geometry, custom cogs, ride, braking, 5 interiors, 0.01x, persistence, rejoin and 5 viewports OK");
} catch (e){await shot("failure");console.log(errors);throw e}
finally{await browser.close()}

import assert from "node:assert/strict";
import {garage} from "./garage-harness.mjs";
const {browser,p,errors,button,click,shot,settle,work,goto,take,stroke,operate,path}=await garage("live-shots");
const wait=fn=>p.waitForFunction(fn,null,{timeout:30000});
const open=async name=>{
  await p.getByRole("button",{name:/^调校本车/}).click();
  await click("动手调"+name);await settle();
};
const stage=()=>p.evaluate(()=>({s:structuredClone(lab.s),t:structuredClone(lab.config.tune),n:lab.history.length,step:service?.work?.v.step}));
const testTicket=async (id)=>{
  await p.getByRole("combobox",{name:"选择报修单"}).selectOption(String(id));
  await click("复现并采样");await wait(()=>practice.before||practice.note);
  const o=await p.evaluate(()=>practice.order);
  await click(o.choices[0]);await click("拿工具进车库");await settle();
  const w=await work();assert.equal(w.job.station,id===0?"shift":"disc");
  if(id===0){
    await path(["paddle","down"],["gauge","tap","量规"]);
    for(let i=0;i<3;i++)await operate("barrel","turn");
    await path(["paddle","down"],["paddle","up"]);
  }else{
    await path(["disk","spin"],["axle","rock"],["mount0","ccw","内六角"],["mount1","ccw","内六角"],
      ["brake","down"],["mount0","cw","扭力扳手"],["mount1","cw","扭力扳手"],["brake","down"],["disk","spin"]);
  }
  await click(w.job.why[1]);await click("带回报修单验收");
  await wait(()=>practice.done||!practice.run&&practice.note);
  assert(await p.evaluate(()=>practice.done),await p.evaluate(()=>practice.note));
  console.log("Diagnostic handoff OK",o.name);
};
try{
  await goto();
  await open("后拨");await path(["paddle","down"],["gauge","tap","量规"]);
  const originalCog=(await stage()).s.cog;
  await operate("upOne","tap");
  const nextCog=(await work()).v.testCog;
  assert(nextCog>originalCog);await operate("downOne","tap");
  assert.equal((await work()).v.testCog,originalCog);
  await operate("upOne","tap");await shot("live-cassette");
  // Free adjustment on the user's bike. The axis can be deliberately mis-set.
  for(let i=0;i<3;i++)await operate("barrel","turn");
  await click("试骑当前状态");
  assert.equal((await stage()).s.index,1);assert.equal((await stage()).s.cog,nextCog);
  await click("开始试骑");await wait(()=>lab.f.slipping||lab.history.some(p=>p.frame.slipping));
  await click("暂停");await shot("slip");
  await p.reload();await wait(()=>window.lab?.body&&lab.history.length);
  assert.equal((await stage()).s.index,1);
  await open("后拨");await path(["paddle","down"],["gauge","tap","量规"]);
  for(let i=0;i<3;i++)await operate("barrel","turn","手",-1);
  await path(["paddle","down"],["paddle","up"]);await click("保存本车调校");
  assert.equal((await stage()).s.index,0);
  await click("试骑");await click("开始试骑");await wait(()=>lab.f.t>1.3);
  assert(!await p.evaluate(()=>lab.history.some(p=>p.frame.slipping)));await click("暂停");
  await click("车库");
  await open("碟刹");await path(["disk","spin"],["axle","rock"],["mount0","ccw","内六角"],["mount1","ccw","内六角"]);
  await take("手");await stroke("caliper","right");await stroke("caliper","right");
  assert(await button("试骑当前状态").isDisabled());assert(await button("保存本车调校").isDisabled());
  await click("试骑");assert.equal((await stage()).s.rub,0);
  await click("返回维修现场");assert.equal((await work()).v.offset,2);
  await path(["mount0","cw","扭力扳手"],["mount1","cw","扭力扳手"],["brake","down"]);
  await click("试骑当前状态");assert.ok((await stage()).s.rub>.6);
  await click("返回维修现场");
  await operate("disk","spin","手",1,true);
  await path(["mount0","ccw","内六角"],["mount1","ccw","内六角"],["brake","down"],["mount0","cw","扭力扳手"],["mount1","cw","扭力扳手"],["brake","down"],["disk","spin"]);
  await click("保存本车调校");assert.equal((await stage()).s.rub,0);
  await open("气叉");await path(["seal","down"],["crown","down"],["scale","tap","量规"],["air","tap","高压气筒"],["pump","plunge","高压气筒"],["air","up"]);
  await click("试骑当前状态");assert.equal((await stage()).s.frontDamper.psi,91);
  await p.reload();await wait(()=>window.lab?.history.length);assert.equal((await stage()).s.frontDamper.psi,91);
  await open("胎压");await shot("tyres");
  await path(["valve","tap","打气筒"],["pump","pump","打气筒"]);
  assert(await button("试骑当前状态").isDisabled());
  await path(["valve","right"],["tread","spin"],["valve","tap","打气筒"]);
  await click("保存，换到前轮");
  assert.equal((await stage()).s.pressure,2);assert.equal((await stage()).s.frontPressure,1.9);
  await path(["valve","tap","打气筒"],["release","press","打气筒"],["valve","right"],["tread","spin"],["valve","tap","打气筒"]);
  await click("保存并试骑");assert.equal((await stage()).s.pressure,2);assert.equal((await stage()).s.frontPressure,1.8);
  assert.equal(await p.getByRole("slider",{name:"前胎压",exact:true}).inputValue(),"1.8");
  assert.equal(await p.getByRole("slider",{name:"后胎压",exact:true}).inputValue(),"2");
  await p.reload();await wait(()=>window.lab?.history.length);
  assert.equal((await stage()).s.pressure,2);assert.equal((await stage()).s.frontPressure,1.8);assert.equal((await stage()).s.frontDamper.psi,91);
  const original=await stage();
  await click("诊断");await testTicket(0);await testTicket(1);
  await click("结束练习，恢复原车");
  assert.deepEqual((await stage()).t,original.t);assert.equal((await stage()).s.frontDamper.psi,91);
  await click("装车");
  await p.locator('button[data-job="cassette"]').click();
  await click("实操 · 拆装卡式飞轮");await settle();
  assert.equal((await work()).job.id,"hg");await click("返回维修车库");await p.locator(".ws").waitFor();
  await click("车库");await open("后拨");await click("数值辅助");await p.locator(".tb-switch").waitFor();
  await shot("auxiliary");await click("动手调校");await p.locator(".mc-touch").waitFor();
  assert.equal((await work()).live,true);
  assert.deepEqual(errors,[]);console.log("Live drivetrain slip and recovery, brake rub, fork pressure, persistence, work order, workshop and numeric desk OK");
}catch(e){await shot("failure");console.log(errors,(await work())?.v,(await work())?.message);throw e}finally{await browser.close()}

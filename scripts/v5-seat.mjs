import assert from "node:assert/strict";
import {garage} from "./garage-harness.mjs";
const {browser,p,errors,button,click,shot,settle,work,goto,operate,path}=await garage("seat-shots");
const original=()=>p.evaluate(()=>({
  recording:JSON.parse(JSON.stringify(lab.history)),cursor:lab.cursor,
  s:structuredClone(lab.s),f:structuredClone(lab.f),fit:structuredClone(lab.config.fit),
  teeth:lab.gear.teeth,ring:lab.gear.ring,target:lab.gear.target,
  storage:{...localStorage}
}));
const open=async()=>{
  await click("检查座高");await click("动手调座高");await settle();
  assert.equal((await work()).job.station,"seat");assert((await work()).live);
};
const key=(name,key)=>p.getByRole("slider",{name,exact:true}).press(key);
const release=async()=>{
  await operate("crank","spin");await shot("measure");
  await path(["seat","tap","量规"],["clamp","ccw","内六角"]);
  assert(await button("保存本车调校").isDisabled());
};
try{
  await goto();await click("试骑");await key("逆风","ArrowRight");
  await click("开始试骑");await p.waitForFunction(()=>lab.f.x>2.75);await click("暂停");await click("车库");await settle();
  const base=await original();
  await open();await release();await operate("seat","up");
  const raised=(await work()).v.height;
  assert(raised>base.fit.saddle);await shot("raised");
  await click("撤回一步");assert.equal((await work()).v.height,base.fit.saddle);
  await operate("seat","up");await click("试骑");await settle();
  assert.deepEqual(await original(),base,"unfinished work altered paused ride");
  await click("返回维修现场");await settle();assert.equal((await work()).v.height,raised);
  await click("返回维修车库");await settle();assert.deepEqual(await original(),base);
  await click("骑手");await key("座高","End");await click("车库");await open();
  assert.equal((await work()).v.height,830);
  await click("返回维修车库");await click("本车上架");await click("试座高");
  await p.waitForFunction(()=>lab.seatCheck&&lab.currentLegGap>65);
  await shot("gap");await p.waitForFunction(()=>!lab.seatCheck);
  assert.match(await p.locator(".pt-controls [role=status] span").innerText(),/最大触及缺口/);
  await click("结束本车检查");await open();await release();assert((await work()).v.startGap>1);
  await path(["seat","down"],["seat","down"]);await shot("current");
  const target=(await work()).v.height;
  assert(target>690&&target<740);
  await path(["nose","tap"],["clamp","cw","扭力扳手"],["seat","rock"],["crank","spin"]);
  await click("保存并试骑");await settle();
  assert.equal(await p.evaluate(()=>lab.config.fit.saddle),target);
  await click("骑手");await key("座高","ArrowRight");await click("车库");await settle();
  assert.equal((await work()).v.height,target+1);
  assert.equal((await work()).v.step,0);await click("返回维修车库");
  await p.reload();await p.waitForFunction(()=>window.lab?.history.length);await settle();
  assert.equal(await p.evaluate(()=>lab.config.fit.saddle),target);
  assert.notEqual(await p.evaluate(()=>lab.s.wind),base.s.wind,"saved unrelated road inputs");
  await p.getByRole("button",{name:/^调校本车/}).click();await click("动手调胎压");await settle();
  await operate("otherValve","tap","打气筒");assert.equal((await work()).v.targetWheel,1);
  await click("试骑");await click("分开调压");await key("前胎压","ArrowRight");
  const bar=await p.evaluate(()=>Math.round(lab.s.frontPressure*10));
  await click("返回维修现场");await settle();assert.equal((await work()).v.step,0);
  assert.equal((await work()).v.targetWheel,1);await operate("valve","tap","打气筒");
  assert.equal((await work()).v.bar,bar);
  assert.deepEqual(errors,[]);
  console.log("Seat & gauge, undo, original paused ride, height "+target+" mm only, cross-editor changes and front valve synchronization OK");
}catch(e){await shot("failure");console.log(errors,(await work())?.v,(await work())?.message);throw e}
finally{await browser.close()}

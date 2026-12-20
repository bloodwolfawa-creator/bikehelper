// The service mat and build box share the same transaction. Exercise it
// through projected model contacts, including a cancelled removal.
import assert from "node:assert/strict";
import {garage} from "./garage-harness.mjs";
const {browser,p,errors,button,click,shot,settle,work,goto,operate,path}=await garage("tray-shots");
const job=id=>p.locator(".ws-parts button[data-job='"+id+"']");
const count=async()=>Number((await p.locator(".ws-gap strong").first().innerText()).match(/\d+/)[0]);
const budget=async()=>Number((await p.locator(".ws-budget strong").innerText()).match(/\d+/)[0]);
const reason=part=>p.locator(".ws-reason button").filter({hasText:part}).click();
const benchState=async(mode,n,points)=>{
  await p.locator(".ws").waitFor();await settle();
  assert.equal(await button(mode).getAttribute("aria-pressed"),"true");
  assert.equal(await count(),n);
  if(points!==undefined)assert.equal(await budget(),points);
};
const cassette=async remove=>{
  await job("cassette").click();
  await reason(remove?"解除锁环对齿片的轴向约束":"让齿片在塔基上定位并轴向固定");
  await p.locator(".ws-overlay [data-pin=job]").click();
  await p.locator(".mc-touch").waitFor();await settle();
  const w=await work();
  assert.equal(w.job.transfer,remove?"remove":"install");assert.equal(w.v.step,remove?6:11);
};
async function mount(){
  for(let i=4;i>=0;i--){
    const piece=await operate("tray"+i,"tap");
    if(piece.v.key)await operate("loose","turn","手",piece.v.key);
    await operate("loose",i?"left":"cw");
  }
  await path(["ring","tap","锁环套筒"],["ring","cw","扭力扳手"],["sprocket","rock"],["sprocket","spin"]);
  const w=await work();assert(w.done);
  await click(w.job.why[1]);await click("装到当前车轮");await settle();
}
try{
  await goto();
  await p.getByRole("combobox",{name:"选择车型"}).selectOption({label:"硬尾山地车"});
  await p.waitForFunction(()=>window.lab?.history.length&&!lab.s.soft);
  await click("装车");await p.locator(".ws").waitFor();
  for(const mode of ["从零装车","预算挑战"]){
    const paid=mode==="预算挑战";
    await click(mode);await benchState(mode,0);
    await job("rearRim").click();await reason("把轮圈和花鼓放到对应勾爪之间");
    await p.locator(".ws-tools button").filter({hasText:"徒手"}).click();
    await p.locator(".ws input[type=range]").fill("100");
    await p.locator(".ws-action").click();
    await p.waitForFunction(()=>document.querySelector(".ws-gap strong")?.textContent.includes("已装 1 /"));
    const initial=paid?await budget():undefined;
    await cassette(false);await shot("inventory");await mount();await benchState(mode,2);
    const spent=paid?await budget():undefined;
    if(paid)assert(spent<=initial);
    await shot("mounted");
    await cassette(true);
    await operate("sprocket","ccw");await click("返回维修车库");
    await benchState(mode,2,spent);
    assert(await p.locator(".ws-learned").isVisible(),"Returning from a cancelled removal lost the reason");
    await p.locator(".ws-action").click();await settle();assert.equal((await work()).v.step,6);
    await path(["sprocket","ccw"],["ring","tap","锁环套筒"],["sprocket","tap","链鞭"],["ring","ccw","活动扳手"]);
    for(let i=0;i<5;i++)await operate("outer","right");
    const w=await work();assert(w.done);await click(w.job.why[1]);await click("放入零件箱");
    await benchState(mode,1,initial);await click("撤销操作");await benchState(mode,2,spent);
    await click("撤销操作");await benchState(mode,1,initial);
    await click("撤销操作");await benchState(mode,0);
    assert(!await p.evaluate(()=>service.results.has("hg")),"partial stage credited as a full cassette job");
    console.log(mode,"physical install, cancellation, removal, inventory, modal reason, cost and 3 undos OK");
  }
  assert.deepEqual(errors,[]);
}catch(e){await shot("failure");console.log(errors,(await work())?.v,(await work())?.message);throw e}
finally{await browser.close()}

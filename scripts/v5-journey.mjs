// Exercise the published single-file build with a fresh, offline browser.
// Only the ?test observer is read. All edits and transitions are real UI input.
import {chromium} from "playwright-core";
import {mkdir} from "node:fs/promises";
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";
import assert from "node:assert/strict";

const file=pathToFileURL(resolve(process.env.BIKE_LAB_FILE||"dist-preview/BikeHelper-V5.html")).href;
const out=process.env.V5_SCREENSHOTS||"dist-preview/lab-shots";
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||"msedge",headless:true});
const desktop={width:1366,height:820},phone={width:390,height:844};
const short=process.argv.includes("--packing");
const p=await browser.newPage({viewport:desktop,offline:true});
p.setDefaultTimeout(18000);
const errors=[];
p.on("pageerror",e=>errors.push(e.message));
p.on("console",m=>{if(m.type()==="error")errors.push(m.text().slice(0,600))});
const button=name=>p.getByRole("button",{name,exact:true}),click=name=>button(name).click();
const select=(name,value)=>p.getByRole("combobox",{name,exact:true}).selectOption(value);
const set=(name,value)=>p.getByRole("slider",{name,exact:true}).fill(String(value));
const wait=fn=>p.waitForFunction(fn);
const shot=async name=>{await p.waitForTimeout(180);await p.screenshot({path:out+"/"+name+".png"})};
const panel=()=>p.evaluate(()=>{const el=document.querySelector(".v5-panel");return el.scrollWidth<=el.clientWidth+2});
const adjust=async key=>{
 const [label,n]={
   trim:["后拨微调",-1.5],disc:["卡钳横移",-.55],arm:["左曲柄贴合补偿",70],
   hub:["棘爪啮合补偿",85],rim:["左侧辐条帽",-1.5],head:["碗组预紧补偿",90],circuit:["油路密封",100],
 }[key];
 await click(label);
 if(key==="circuit")await click("恢复密封模拟");else await set("补偿量",n);
};
async function service(){
 const job=()=>p.locator(".ws-job strong").textContent();
 const why=match=>p.locator(".ws-reason button").filter({hasText:match}).click();
 async function act(){
   await p.locator(".ws-action").click();
   await p.locator(".ws[data-busy=false]").waitFor();
 }
 const saved=()=>p.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith("bikehelper.v5.workshop")).map(k=>localStorage[k]));
 const origin=await saved();
 await click("卡钳横移");await click("进工坊拆检");
 await p.locator(".ws").waitFor();
 assert.equal(await job(),"后卡钳");
 await act();assert.equal(await job(),"刹把与管线");
 await why("解除控制端");await click("内六角");await act();assert.equal(await job(),"后卡钳");
 await click("返回诊断");
 assert(await button("复跑验收").isDisabled());
 await click("继续拆检");await p.locator(".ws").waitFor();assert.equal(await job(),"后卡钳");
 await why("解除制动控制连接");await click("内六角");await act();
 await why("两侧间隙");await click("扭力扳手");await set("扳手行程",69);await shot("10-service");await act();
 await why("手部输入传给");await click("内六角");await act();
 assert.equal(await p.evaluate(()=>practice.draft.build.selected),"rearBrake");
 await click("减小拆检补偿");
 assert.equal(await p.getByRole("slider",{name:"拆检补偿"}).inputValue(),"-0.05");
 await set("拆检补偿",-.55);await shot("11-correction");
 await click("带回并复跑");assert.deepEqual(await saved(),origin);
}
async function exercise(id){
 const phoneCase=[3,10,13,18,22,25].includes(id);
 if(phoneCase)await p.setViewportSize(phone);
 await select("选择报修单",String(id));
 await click("复现并采样");
 await wait(()=>window.practice?.before||window.practice?.note);
 const o=await p.evaluate(()=>window.practice.order);
 assert.equal(o.id,id);assert(await panel(),o.name+" overflows sampler");
 assert(await p.evaluate(()=>!!window.practice.before),o.name+" did not sample");
 if(id===6||id===18)await shot("12-reason-"+id);
 await click(o.choices[0]);
 if(id===1)await service();
 else if(o.goal==="stow"||o.goal==="balance"){
   const before=await p.evaluate(()=>lab.s.mass);
   if(o.goal==="stow"){
     await click("复跑验收");
     await wait(()=>!!practice.note||practice.done);
     assert(!await p.evaluate(()=>practice.done),"cannot pass without moving the weight");
   }
   await p.locator(".v5-jump").click();
   await p.locator(".eq-training").waitFor();
   const k=o.goal==="stow"?"上管包":"右侧驮包";
   await click("点选"+k);await click("撤销配车");
   assert.equal(await p.evaluate(()=>lab.s.mass),before);
   if(o.goal==="stow"){
     await click("点选上管包");await click("移入上管包");
     assert(await button("移入上管包").isDisabled(),"filled bag cannot take more");
     await click("移入坐垫尾包");await click("移入坐垫尾包");
   }else{
     await click("1 kg");await click("移入右侧驮包");await click("翻到另一侧");
     await click("点选右侧驮包");
   }
   assert(Math.abs(await p.evaluate(()=>lab.s.mass)-before)<1e-7);
   assert(await panel(),o.name+" overflows cargo");
   await shot("26-order-"+id);
   await click("带回并复跑");
 }
 else{
   for(const key of o.keys)await adjust(key);
   if(o.goal!=="mechanic"){
     const target=o.goal.startsWith("front")||o.goal.startsWith("rear")?"悬架":
        ["height","drops","aero","aerobar"].includes(o.goal)?"骑手":"试骑";
     await p.locator(".v5-jump").click();
     assert.equal(await button(target).getAttribute("aria-pressed"),"true");
     switch(o.goal){
       case "side":await set("侧风",0);break;
       case "wind":await set("逆风",0);break;
       case "low":case "high":await set("胎压",1.9);break;
       case "frontLock":case "rearLock":await click("已锁死");break;
       case "frontSlow":await set("前叉回弹阻尼",44);break;
       case "rearSlow":await set("后胆回弹阻尼",44);break;
       case "frontAir":await set("前叉气压",76);break;
       case "rearAir":await set("后胆气压",172);break;
       case "aero":await click("坐姿");break;
       case "aerobar":await click("握休息把");break;
       case "drops":await click("下把");break;
       case "height":await set("座高",710);break;
       default:throw Error(o.goal);
     }
     assert(await panel(),o.name+" overflows settings");
     await click("返回诊断");
   }
   await click("复跑验收");
 }
 await wait(()=>!!window.practice?.done||!!window.practice?.note);
 const result=await p.evaluate(()=>({passed:practice.done,note:practice.note,before:practice.before,after:practice.after}));
 assert(result.passed,o.name+" "+result.note);
 assert.notEqual(result.after,result.before,o.name);
 assert(await panel(),o.name+" overflows result");
 if(id===1||id===6||id===15||id===18)await shot("13-pass-"+id);
 if(id===12||id===22||id===25){
   const previous=await p.evaluate(()=>[lab.f.t,lab.f.x,lab.history.length]);
   await click("对照修前");await set("对照时刻",2.5);await wait(()=>lab.ghost?.t>2.4);
   await shot("14-before-after-"+id);assert(await panel(),"comparison overflow");
   await click("返回诊断");assert.deepEqual(await p.evaluate(()=>[lab.f.t,lab.f.x,lab.history.length]),previous);
 }
 console.log("passed",id+1,o.name);
 if(phoneCase)await p.setViewportSize(desktop);
}
try{
 await p.goto(file+"?test&workbench");await wait(()=>window.lab?.history.length);await click("试骑");
 await click("开始试骑");await wait(()=>lab.f.x>6);await click("暂停");
 await set("试骑回放",7);
 const initial=await p.evaluate(()=>[lab.f.t,lab.f.x,lab.history.length,lab.cursor,lab.s.power]);
 await click("诊断");
 const ids=await p.evaluate(()=>practice.list.map(o=>o.id));assert.equal(ids.length,24);
 for(const id of short?[24]:ids)await exercise(id);
 assert.equal(await p.evaluate(()=>practice.passed.size),short?1:24);
 await click("结束练习，恢复原车");
 assert.deepEqual(await p.evaluate(()=>[lab.f.t,lab.f.x,lab.history.length,lab.cursor,lab.s.power]),initial);
 await select("选择车型",{label:"公路车"});await wait(()=>window.lab?.s.road&&lab.history.length);
 await click("诊断");assert.equal(await p.evaluate(()=>practice.list.length),18);
 if(!short)await exercise(20);
 await exercise(26);
 await click("结束练习，恢复原车");assert.equal(await p.evaluate(()=>lab.additional.size),0);
 await select("选择车型",{label:"长途旅行车"});
 await wait(()=>window.lab?.additional.size===11&&lab.history.length);
 const original=await p.evaluate(()=>[lab.config.plan.kit,lab.s.mass,lab.s.bikeZ,lab.f.frontLoad,lab.f.rearLoad]);
 await click("诊断");await exercise(25);
 await click("结束练习，恢复原车");
 assert.deepEqual(await p.evaluate(()=>[lab.config.plan.kit,lab.s.mass,lab.s.bikeZ,lab.f.frontLoad,lab.f.rearLoad]),original);
 await p.reload();await wait(()=>window.lab?.history.length);
 assert(await p.evaluate(()=>lab.config.plan.family==="长途旅行车"&&lab.additional.size===11),"remember the last bike, not the practice state");
 await select("选择车型",{label:"软尾山地车"});await wait(()=>window.lab?.s.soft&&lab.history.length);
 await click("诊断");
 assert.equal(await p.evaluate(()=>practice.passed.size),short?1:24,"progress persisted for the MTB after a reload");
 assert.deepEqual(errors,[]);
 console.log(short?"All three equipment orders passed":"All 27 offline scenarios passed through the UI including real workshop assembly, repeat controls and progress.");
}catch(e){
 console.log("state",(await p.locator("body").innerText()).slice(0,480),errors.slice(0,3));
 await shot("journey-failed");throw e;
}finally{await browser.close()}

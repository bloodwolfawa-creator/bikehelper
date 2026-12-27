// Real mouse travel on the wrench, keyboard fallback, and concurrent touch.
// Geometry is taken from projected contacts. No writing of training state.
import assert from "node:assert/strict";
import {chromium} from "playwright-core";
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";
import {mkdir} from "node:fs/promises";
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||"msedge",headless:true});
const p=await browser.newPage({offline:true,hasTouch:true,viewport:{width:1366,height:820}});
const out=process.env.V5_SCREENSHOTS||"dist-preview/contact-shots";
const file=pathToFileURL(resolve(process.env.BIKE_LAB_FILE||"dist-preview/BikeHelper-V5.html")).href;
const shot=s=>p.screenshot({path:out+"/"+s+".png"});
await mkdir(out,{recursive:true});
const errors=[];
p.on("pageerror",e=>errors.push(e.message));
p.on("console",m=>{if(m.type()==="error")errors.push(m.text().slice(0,256))});
p.setDefaultTimeout(6000);
const session=await p.context().newCDPSession(p);
const touch=(type,...points)=>session.send("Input.dispatchTouchEvent",{type,
  touchPoints:points.map(([x,y],i)=>({x,y,id:i+1}))});
const btn=name=>p.getByRole("button",{name,exact:true});
const click=name=>btn(name).click();
const tool=name=>click("拿取"+name);
const settle=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
const work=()=>p.evaluate(()=>{const w=service.work;return w&&{id:w.job.id,step:w.v.step,live:w.live,tool:w.tool,
  attempts:w.attempts,counter:w.counter,angle:w.v.angle,message:w.message,locked:w.v.fixed,held:w.v.held}});
const pin=id=>p.locator('[data-contact="'+id+'"]');
const support=p.locator("[data-support]");
const run=async(...steps)=>{
  for(const step of steps){
    if(Array.isArray(step)){await tool(step[0]);continue}
    const before=await work();
    await pin(step).press("Enter");await settle();
    const after=await work();
    assert(after.counter>before.counter,"No key activation "+step);
    assert.equal(after.attempts,before.attempts,"Keyboard "+step+" "+after.message.text);
  }
};
const tips=loc=>loc.evaluate(el=>{
  const {x,y}=el.parentElement.getBoundingClientRect();
  return {anchor:[x+Number(el.dataset.anchorX),y+Number(el.dataset.anchorY)],pivot:[x+Number(el.dataset.pivotX),y+Number(el.dataset.pivotY)]};
});
const unfasten=async()=>{
  await p.getByRole("button",{name:/^全部维修/}).click();await p.getByRole("button",{name:"拆装飞轮",exact:true}).click();await settle();
  if(await btn("双手操作").getAttribute("aria-pressed")!=="true")await click("双手操作");
  await run("shifter",["内六角"],"axle","axle","cage","wheel",["运输垫块"],"caliper","sprocket",
    ["锁环套筒"],"ring",["链鞭"],"sprocket",["活动扳手"]);
  assert.equal((await work()).step,9);
  await support.waitFor();await click("操作引导");await settle();
};
const handle=async()=>{
  const {pivot:[x,y]}=await tips(pin("ring")),{anchor:brace}=await tips(support);
  const length=brace[0]-x,angle=3.85;
  const path=t=>[x+length*.61*Math.cos(angle+t),y+length*.61*Math.sin(angle+t)];
  return {x,y,path,brace};
};
async function arc(delta,end){
  const {path}=await handle();
  await p.mouse.move(...path(0));await p.mouse.down();
  for(let i=1;i<=7;i++)await p.mouse.move(...path(i*delta/7));
  if(end)await end();
  await p.mouse.up();await settle();
}
async function mouse(){
  await unfasten();await shot("hold");
  const start=await work();
  await arc(-.13);
  assert.equal((await work()).counter,start.counter,"very small arc must not open the lockring");
  await arc(-.77);const slipped=await work();
  assert.equal(slipped.step,9);assert(slipped.angle>start.angle,JSON.stringify(slipped));
  assert.match(slipped.message.text,/空转/);
  await p.keyboard.down("Space");
  await arc(.76);
  const wrong=await work();assert.equal(wrong.step,9);assert.match(wrong.message.text,/反/);
  await arc(-.76,async()=>{await p.keyboard.up("Space");await p.waitForTimeout(180)});
  assert.equal((await work()).step,9,"premature brace release");
  await arc(-.79,async()=>{await p.keyboard.down("Space")});
  assert.equal((await work()).step,9,"gripping after slip must not undo the slip");
  await arc(-.79,async()=>{await p.keyboard.up("Space");await p.keyboard.down("Space")});
  assert.equal((await work()).step,9,"regripping must not restore torque mid-stroke");
  await p.keyboard.up("Space");
  await p.keyboard.down("Space");
  const braced=await work();
  await arc(-.81,async()=>p.evaluate(()=>window.dispatchEvent(new Event("blur"))));
  assert.deepEqual(await work(),braced,"focus loss committed a wrench stroke");
  assert.equal(await support.getAttribute("aria-pressed"),"false");
  await p.keyboard.up("Space");
  await click("操作引导");await p.keyboard.down("Space");await settle();
  assert.equal(await support.getAttribute("aria-pressed"),"true");
  await shot("counterhold");await click("操作引导");
  await arc(-.76);await p.keyboard.up("Space");assert.equal((await work()).step,10);
  await p.keyboard.press("Control+z");await settle();
  assert.equal((await work()).step,9,"undo must restore both tools and the carrier");
  await click("操作引导");await click("返回维修车库");
  console.log("Keyboard, physical off-axis wrench, short stroke, counterforce, reversal, early release and undo OK");
}
async function fingers(){
  await p.setViewportSize({width:390,height:844});await settle();await unfasten();
  const initial=await handle(),before=await work();
  const a=[initial.x-40,initial.y+48],b=[initial.x+40,initial.y-48];
  await touch("touchStart",a,b);
  await touch("touchMove",[a[0]-38,a[1]+20],[b[0]+32,b[1]-16]);await touch("touchEnd");await settle();
  assert.deepEqual(await work(),before,"camera pinch triggered an operation");
  const zoomed=await handle();
  assert(await support.isHidden()||zoomed.brace[0]-zoomed.x>1.32*(initial.brace[0]-initial.x),"pinch did not zoom");
  await click("复位零件视角");await settle();
  const {brace,path}=await handle();
  await touch("touchStart",brace);
  await settle();assert.equal(await support.getAttribute("aria-pressed"),"true");
  await touch("touchStart",brace,path(0));
  for(let i=1;i<=9;i++)await touch("touchMove",brace,path(-i*.105));
  await settle();await shot("touch");
  await touch("touchEnd");await settle();
  assert.equal((await work()).step,10,"two-finger simultaneous release");
  await click("操作引导");await click("返回维修车库");
  console.log("Phone pinch, simultaneous finger brace and turning a real tool OK");
}
async function clamp(){
  await p.setViewportSize({width:1366,height:820});await settle();
  await p.getByRole("button",{name:/^调校本车/}).click();await click("动手调碟刹");
  await run("disk","axle",["内六角"],"mount0","mount1","brake",["扭力扳手"]);
  assert.equal((await work()).step,5);await support.waitFor();
  await pin("mount0").press("Enter");await settle();
  assert(!(await work()).locked);assert.match((await work()).message.text,/刹把/);
  await p.keyboard.down("Space");await run("mount0");
  assert.equal((await work()).locked,1);await shot("caliper");
  await run("mount1");await p.keyboard.up("Space");
  assert.equal((await work()).step,6);
  assert(await btn("试骑当前状态").isDisabled());
  await run("brake");assert(await btn("试骑当前状态").isEnabled());
  await click("返回维修车库");
  console.log("Dual-hand hydraulic centering, alternating bolts, hold and release interlock OK");
}
try{
  await p.goto(file+"?test&workbench");await p.waitForFunction(()=>window.lab?.history.length&&lab.body);await settle();
  await mouse();await fingers();await clamp();
  assert.deepEqual(errors,[]);
}catch(e){await shot("failure");console.log(errors,await work());throw e}
finally{await session.detach();await browser.close()}

import assert from "node:assert/strict";
import {garage} from "./garage-harness.mjs";

const {browser,p,button,click,errors,goto,settle,shot}=await garage("crank");
const handle=button("手转脚踏");
const info=()=>handle.evaluate(el=>{
  const r=el.getBoundingClientRect(),q=el.parentElement.getBoundingClientRect();
  const phase=lab.body.drive.sample.phase;
  return {x:r.left+r.width/2,y:r.top+r.height/2,cx:q.left+Number(el.dataset.cx),cy:q.top+Number(el.dataset.cy),
    sign:el.dataset.side==="left"?-1:1,wheel:lab.f.rearAngle,crank:phase.crankRad};
});
const bike=()=>p.evaluate(()=>JSON.stringify([lab.f,lab.history.length,lab.cursor,lab.config.tune,lab.config.plan]));
let touch;
async function arc(name){
  await handle.waitFor();await settle();
  const a=await info(),dx=a.x-a.cx,dy=a.y-a.cy;
  // Follow the 3D pedal arc in an oblique close-up. The projected
  // path is an ellipse, not a screen-space circle.
  const detail=await p.evaluate(()=>{
    if(lab.frame.level!=="local")return;
    const matrix=lab.fittedWorld.get("pedals"),rect=lab.canvas.getBoundingClientRect();
    const axis=lab.camera.position.clone().set(0,0,1);
    return Array.from({length:11},(_,i)=>{
      const pt=axis.clone().set(.23,-.23,.29).applyAxisAngle(axis,-i*.105).applyMatrix4(matrix).project(lab.camera);
      return [rect.x+rect.width*(1+pt.x)/2,rect.y+rect.height*(1-pt.y)/2];
    });
  });
  const path=(type,x,y)=>touch.send("Input.dispatchTouchEvent",{type,touchPoints:x===undefined?[]:[{x,y}]});
  if(touch)await path("touchStart",a.x,a.y);
  else{await p.mouse.move(a.x,a.y);await p.mouse.down()}
  for(let i=1;i<=10;i++){
    const theta=i*a.sign*.105;
    const x=detail?detail[i][0]:a.cx+dx*Math.cos(theta)-dy*Math.sin(theta);
    const y=detail?detail[i][1]:a.cy+dy*Math.cos(theta)+dx*Math.sin(theta);
    if(touch)await path("touchMove",x,y);
    else await p.mouse.move(x,y);
  }
  const b=await info();
  console.log(name,a.sign,Number((a.crank-b.crank).toFixed(3)),Number((a.wheel-b.wheel).toFixed(3)));
  assert(a.crank-b.crank>.55&&a.crank-b.crank<1.8,JSON.stringify([a,b]));
  if(detail){
    assert(Math.abs(a.crank-b.crank-1.05)<.09);
    assert(Math.hypot(a.cx-b.cx,a.cy-b.cy)<1,"Crank pivot must remain fixed");
    assert(Math.hypot(b.x-detail[10][0],b.y-detail[10][1])<3);
  }
  assert(a.wheel-b.wheel>.28);
  assert(Math.hypot(a.x-b.x,a.y-b.y)>8,"Pedal did not track the stroke");
  await shot("pedal-"+name);
  if(touch)await path("touchEnd");else await p.mouse.up();
  await click("复位传动");
}
try{
  await goto();const saved=await bike();
  await click("检查后拨");await arc("right");
  await click("翻到另一侧");await p.waitForTimeout(510);
  assert.equal((await info()).sign,-1);await arc("left");
  await click("翻到另一侧");await click("局部");await p.waitForTimeout(540);
  await arc("detail");
  await handle.click();await p.waitForFunction(()=>lab.body.drive.sample.phase.crankRad<-1.54);
  await click("复位传动");
  await click("换大飞");await p.waitForFunction(()=>!lab.gear.shifting&&lab.gear.teeth>24);
  await click("转动曲柄");await shot("pedal-shift");await click("复位传动");
  await click("单件");assert.equal(await handle.count(),0);
  await click("整车");await click("关闭项目");
  assert.equal(await bike(),saved);
  touch=await p.context().newCDPSession(p);
  await touch.send("Emulation.setTouchEmulationEnabled",{enabled:true});
  await p.setViewportSize({width:390,height:844});
  await p.locator('[data-station="crank"]').click();
  await p.waitForTimeout(440);await arc("touch");
  await click("关闭项目");assert.equal(await bike(),saved);
  assert.deepEqual(errors,[]);
}catch(e){
  console.error(errors);await shot("pedal-failure");throw e;
}finally{await browser.close()}

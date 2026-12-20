// Drive the rendered contacts using real input. No model or work-order
// mutations. Exercise the moving frames as well as the committed steps.
import assert from "node:assert/strict";
import {garage} from "./garage-harness.mjs";

const {browser,p,errors,click,settle,shot,goto,take,contact,operate,work,phone,bare}=await garage("motion-shots");
const point=id=>contact(id).evaluate(el=>{
  const r=el.parentElement.getBoundingClientRect();
  return [r.x+Number(el.dataset.anchorX),r.y+Number(el.dataset.anchorY)];
});
const drag=async(id)=>{
  const [x,y]=await point(id);
  const {width}=await p.locator(".mc-touch").boundingBox();
  const span=Math.max(41,Math.min(77,.092*width));
  await p.mouse.move(x,y);await p.mouse.down();
  return async(dx,dy)=>{
    await p.mouse.move(x+span*dx,y+span*dy,{steps:4});
    await settle();
  };
};
const release=async()=>{await p.mouse.up();await settle()};
const same=(p,q)=>assert(Math.hypot(p[0]-q[0],p[1]-q[1])<1,"contact jumped "+p+" -> "+q);
const snapshot=async()=>{const w=await work();return [w.counter,w.tool,w.v]};
const img=name=>shot("motion-"+(phone?"mobile-":"wide-")+name);
try{
  if(phone)await p.setViewportSize({width:390,height:844});
  await goto();
  await p.getByRole("button",{name:/^全部维修/}).click();await p.getByRole("button",{name:"拆装飞轮",exact:true}).click();await settle();
  if(bare)await click("操作引导");
  await operate("shifter","down");
  await operate("axle","ccw","内六角");
  await take("手");await settle();
  const fixed=await point("axle");
  const start=await snapshot();
  for(const interrupt of ["short","escape","blur"]){
    const move=await drag("axle");
    await move(interrupt==="short"?.34:.91,0);
    if(interrupt==="escape")await p.keyboard.press("Escape");
    if(interrupt==="blur")await p.evaluate(()=>window.dispatchEvent(new Event("blur")));
    await release();
    assert.deepEqual(await snapshot(),start,"interrupted axle stroke "+interrupt);
    same(fixed,await point("axle"));
  }
  const reverse=await drag("axle");
  await reverse(-1,0);
  same(fixed,await point("axle"));await release();
  assert.equal((await work()).v.step,2,"wrong way must not remove the axle");
  const pull=await drag("axle");
  await pull(.24,0);
  same(fixed,await point("axle"));
  await pull(.43,0);await img("withdraw");
  await pull(.67,0);await img("tray");
  await release();assert.equal((await work()).v.step,3);
  await operate("cage","left");
  const wheel=await point("wheel"),prior=await snapshot();
  const move=await drag("wheel");
  await move(0,.37);await img("drop");
  const low=await point("wheel");
  assert(low[1]>wheel[1]+25,"wheel has not dropped");
  await move(0,.83);
  await release();assert.deepEqual(await snapshot(),prior,"partial wheel stroke committed");
  same(wheel,await point("wheel"));
  await operate("wheel","down");await settle();
  await img("wheel");
  assert.equal((await work()).v.step,5);
  await take("运输垫块");await settle();
  const intact=await snapshot(),orbit=await drag("caliper");
  await orbit(.82,.24);await orbit(0,0);await release();
  assert.deepEqual(await snapshot(),intact,"orbit was misread as block installation");
  await operate("caliper","tap","运输垫块");
  assert.equal((await work()).v.step,6);
  await img("caliper");
  assert.deepEqual(errors,[]);
  console.log(phone?"Mobile":"Desktop","passed short stroke, Escape, blur, reversal, wheel drop, release threshold and orbit vs tap");
}finally{await browser.close()}

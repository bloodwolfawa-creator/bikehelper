import {garage} from "./garage-harness.mjs";
import assert from "node:assert/strict";
const {p,browser,goto,click,errors,shot,settle}=await garage("v6-shifts","free");
p.setDefaultTimeout(15000);
const near=(x,y)=>assert(Math.abs(x-y)<1e-6,x+" vs "+y);
try{
  await goto();
  // Pull the cable, feed a fraction of a pitch into the next ratio then
  // move the same drive from the stand into and back out of the ride.
  const start=await p.evaluate(()=>{
    const b=studio.bench;
    b.shift(b.s.gear<3?b.s.gear+2:b.s.gear-2);
    b.stroke("rightArm",.19);
    return structuredClone(b.s);
  });
  assert(Math.abs(start.guide-Math.round(start.guide))>.01);
  await click("出库试骑");await settle();
  near(await p.evaluate(()=>studio.trial.position),start.guide);
  near(await p.evaluate(()=>studio.trial.travel),start.travel);
  await p.getByLabel("设计车飞轮").selectOption("0");await settle();
  near(await p.evaluate(()=>studio.trial.position),start.guide);
  await click("回到自由维修");await settle();
  near(await p.evaluate(()=>studio.bench.s.guide),start.guide);
  assert.equal(await p.evaluate(()=>studio.bench.s.aim),0);
  await click("出库试骑");await click("开始试骑");
  await p.waitForFunction(g=>studio.trial.position<g-.04,start.guide);
  await click("暂停试骑");const actual=await p.evaluate(()=>studio.trial.position);
  await click("回到自由维修");await settle();
  near(await p.evaluate(()=>studio.bench.s.guide),actual);
  await p.reload();
  await p.waitForFunction(()=>window.studio?.mode==="free");
  near(await p.evaluate(()=>studio.bench.s.guide),actual);
  assert.deepEqual(errors,[]);console.log("Stand to road: partial shift, pause, reversal, return, reload OK");
}catch(e){await shot("failed");console.log(errors);throw e}finally{await browser.close()}

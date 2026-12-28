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
  // Exercise the slow-frame branch deterministically, independent of GPU speed.
  // A busy animator must give input a chance without dropping a requested paint.
  await click("出库试骑");await settle();
  const load=await p.evaluate(async()=>{
    const ready=async()=>{
      const deadline=performance.now()+12000;
      while(studioStage.waiting){
        if(performance.now()>deadline)throw Error("render timeout");
        await new Promise(requestAnimationFrame);
      }
    };
    await ready();
    const view=studioStage,ride=studio.trial,redraw=view.redraw,now=performance.now();
    let calls=0;
    const frame=()=>view.presented;
    const at=frame(),t=ride.f.t;
    cancelAnimationFrame(view.frame);view.frame=0;
    view.redraw=()=>{calls++};
    try{
      ride.rolling=true;view.start=now;view.pending=view.dirty=false;
      view.draw(now+280);view.draw(now+296);
      const held=ride.f.t===t&&frame()===at&&calls===2;
      view.draw(now+312);await ready();
      const advance=ride.f.t-t;
      view.draw(now+560);
      view.orbitChanged();
      view.draw(now+576);await ready();
      const orbit=frame()===at+2;
      view.draw(now+840);
      ride.rolling=false;
      const stopped=ride.f.t;
      view.draw(now+856);await ready();
      return {held,advance,orbit,paused:frame()===at+3&&ride.f.t===stopped&&view.start===0};
    }finally{view.redraw=redraw;ride.rolling=false;view.start=0;redraw()}
  });
  assert(load.held&&load.orbit&&load.paused&&load.advance>.11&&load.advance<=.125,JSON.stringify(load));
  assert.deepEqual(errors,[]);console.log("Slow frame pacing, priority orbit and pause OK",load);
  console.log("Stand to road: partial shift, pause, reversal, return, reload OK");
}catch(e){await shot("failed");console.log(errors);throw e}finally{await browser.close()}

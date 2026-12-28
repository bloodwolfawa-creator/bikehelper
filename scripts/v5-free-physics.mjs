import {sample,sim,specimen,close,assert} from "./sandbox-kit.mjs";
const {effects,thread,grip,operate,fresh,checkedState,ridingSetup,Trial,runsTrue}=sim;
{
  const {apply,install,lift,spin,w,s}=sample();
  const read=()=>effects(w,s);
  assert.deepEqual(read().stop,[]);assert.deepEqual(read().notes,[]);
  assert(apply("saddle","hand",1).fault);assert.equal(s.post,0);
  assert(spin("postBolt",-1,5).fault);assert.equal(thread(w,s,"postBolt").q,.17);
  spin("postBolt",-2,4);apply("post","hand",-1);
  assert.equal(s.post,-22);assert(read().stop.length);
  apply("postBolt","torque",5,4,undefined,undefined,undefined,5);
  close(thread(w,s,"postBolt").torque,5);assert(!read().stop.length);
  spin("frontCaliper0",-2);apply("frontCaliper");
  assert(s.front.tilt&&!s.front.offset);
  spin("frontCaliper1",-2);apply("frontCaliper","hand",2);
  assert(read().rub>0);apply("frontLever");assert.equal(read().rub,0);
  spin("frontCaliper0",4);spin("frontCaliper1",4);
  assert(!read().notes.length);assert(lift("frontWheel").fault);
  spin("frontAxle",-7,6);assert(thread(w,s,"frontAxle").engagement>0);assert(lift("frontWheel").fault);
  spin("frontAxle",-.25,6);assert(!lift("frontWheel").fault);assert(read().stop.length);
  apply("frontLever");assert(s.front.travel>=1);
  assert(install("frontWheel").fault);
  apply("frontCaliper","spreader");apply("frontCaliper","block");apply("frontLever");
  assert.equal(s.front.travel,0);assert(install("frontWheel").fault);
  apply("frontBlock","block");assert(!install("frontWheel").fault);
  install("frontAxle");spin("frontAxle",9,6);assert(!read().stop.length);
  spin("rearAxle",-8,6);lift("rearWheel");
  assert.equal(apply("lockring","socket",-3).feel,"spin");
  close(thread(w,s,"lockring").torque,40);assert(s.spin<0);
  apply("cassette","whip");apply("lockring","socket",-6);assert(s.tray.lockring);
  assert(lift("carrier").fault);
  assert.deepEqual(w.outer.slice(0,4),["cog0","cog1","cog2","spacer2"]);
  for(const id of w.outer.slice(0,4))assert(!lift(id).fault);
  assert(s.tray.spacer2);install("cog2");install("cog1");install("cog0");
  install("lockring");apply("lockring","socket",7);install("rearWheel");install("rearAxle");spin("rearAxle",8,6);
  assert(read().play>0&&read().slip>.5&&read().stop.length===0);assert(!s.whip);
  apply("barrel","hand",-4);apply("frontCaliper","bleed",-2);apply("frontValve","hand",1.4);apply("rearSpokes","nipple",1,3.23);
  assert(read().index>.6&&read().losses.front>0&&read().losses.rear===0&&read().runout>.3);
  const trial=new Trial(w.d,ridingSetup(w,s));trial.rolling=true;
  let skips=0;
  for(let i=0;i<320;i++){trial.tick(.02);if(trial.f.slipping)skips++}
  assert(skips>0&&trial.f.roll>0&&trial.s.frontPressure<trial.s.pressure);
  apply("quickLink","pliers",-1);assert(read().lost);
  const coast=new Trial(w.d,ridingSetup(w,s));coast.tick(.35);
  assert.equal(coast.f.push,0);assert(coast.f.turns>0);
  assert(apply("quickLink","pliers",1).fault);apply("quickLink","hand",1);assert(read().lost);
  apply("quickLink","pliers",1);assert(!read().lost);
}
{
  const {apply,install,lift,w,s}=sample({quick:true,mechanical:true});
  assert(apply("frontAxle","hex",-1,6).fault);apply("frontAxle","hand",-1);assert(lift("frontWheel").fault);
  apply("frontNut","hand",-2);lift("frontWheel");assert(s.tray.frontWheel&&!s.tray.frontAxle);
  assert.equal(sim.hostInTray(w,s,"frontAxle"),"frontWheel");
  apply("frontLever");assert.equal(s.front.travel,0);
  assert(apply("frontCaliper","spreader").fault);
  assert(apply("frontTyre","lever",-1).fault);apply("frontValve","hand",4);
  apply("frontTyre","lever",-1);assert(!lift("frontTube").fault);
  install("frontTube");apply("frontTyre","lever");apply("frontValve","pump",10);
  assert(s.front.bar>0);install("frontWheel");assert(apply("frontAxle").fault);apply("frontNut","hand",2);apply("frontAxle");
  assert(!effects(w,s).stop.length);
}
{
  const {w}=sample(),g=grip("hand");
  const s=fresh(w);
  assert(!checkedState(w,{...s,tray:{evil:{x:0,y:0,angle:0}}}));
  assert(!checkedState(w,{...s,stack:s.stack.slice(1)}));
  assert(!checkedState(w,{...s,gear:NaN}));
  let seed=79;
  const rng=n=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return Math.floor(seed/2**32*n)};
  const ids=[...w.parts.keys()],all=Object.keys(sim.tools);
  for(let i=0;i<4500;i++){
    const id=ids[rng(ids.length)],act=rng(12),tool=act<4?g:grip(all[rng(all.length)]);
    operate(w,s,id,tool,{amount:(rng(80)-40)/4,action:act===0?"lift":act===1?"install":"use",source:id,spoke:rng(64)});
    assert(checkedState(w,s),"invalid state after "+i+" "+id);
    assert(Number.isFinite(effects(w,s).rub+runsTrue(w,'front',s.front)));
  }
}
{
  const {w,s}=sample();
  const hold=s.gear;
  s.aim=w.d.cogs.length-1;
  sim.pedal(w,s,0);assert.equal(s.guide,hold);
  sim.pedal(w,s,-.12);assert.equal(s.guide,hold);assert.equal(s.rear.wheel,0);
  sim.pedal(w,s,.044);
  const middle=s.guide;assert(middle>hold&&middle<hold+1);
  s.aim=0;sim.pedal(w,s,.01);assert(s.guide<middle&&s.guide>hold);
  for(let i=0;i<120;i++){
    const a=s.rear.wheel;
    sim.pedal(w,s,.01);assert(s.rear.wheel>a&&s.rear.wheel-a<.22);
  }
  assert.equal(s.gear,0);
  const old=[s.rear.wheel,s.travel];s.open=true;sim.pedal(w,s,.25);
  assert.deepEqual([s.rear.wheel,s.travel],old);
}
console.log("Interleaved hardware, axle and piston clearance, counterhold, stack order, ride losses and 4500 arbitrary contacts OK");

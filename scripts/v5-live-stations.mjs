import assert from "node:assert/strict";
import {garage} from "./garage-harness.mjs";
const {browser,p,errors,button,click,shot,work,settle,goto,path,operate}=await garage("workstand-shots");
const open=async name=>{
  await p.getByRole("button",{name:/^调校本车/}).click();
  await click("动手调"+name);await settle();
  assert((await work()).live);
};
const reload=async()=>{
  await p.reload();await p.waitForFunction(()=>window.lab?.history.length&&lab.body);await settle();
};
const stage=()=>p.evaluate(()=>({s:structuredClone(lab.s),t:structuredClone(lab.config.tune)}));
const guard=async()=>{
  assert(await button("保存本车调校").isDisabled());
  assert(await button("试骑当前状态").isDisabled());
};
const save=async()=>{
  const done=(await work()).done;
  await click("保存本车调校");
  if(!done)await click("返回维修车库");
  await settle();
};
const preload=async (head,fix)=>{
  await open(head?"碗组":"曲柄中轴");
  await path(["arm","rock"],["motion","spin"],["bolt0","ccw","内六角"]);
  await guard();await operate("bolt1","ccw","内六角");
  if(!head)await operate("pin","up");
  await operate("cap","turn",head?"内六角":"预紧盖工具",fix?1:-1);
  await guard();
  if(head)await operate("align","right");
  else await operate("pin","down");
  for(let i=0;i<2;i++)await path(["bolt0","cw","扭力扳手"],["bolt1","cw","扭力扳手"]);
  if(fix)await path(["arm","rock"],["motion","spin"]);
  await save();
  const error=(await stage()).s[head?"head":"loose"];
  assert(fix?error<.01:error>.2,"unexpected preload "+error);
};
const wheel=async fix=>{
  await open("轮组");await path(["rim","spin"],["spoke","rock"],["gauge","tap","量规"]);
  await operate("left","turn","辐条扳手",fix?-1:1);await guard();
  await operate("gauge","tap","量规");if(fix)await operate("rim","spin");await save();
  const error=(await stage()).s.runout;
  assert(fix?error<.01:error>.2,"unexpected runout "+error);
};
const seed=async(id,slots,fields)=>{
  // Model settings saved by the detailed editor in an isolated browser.
  await p.evaluate(({id,slots,fields})=>{
    const owner=JSON.parse(localStorage.getItem("bikehelper.v5.garage.garage")||"{}").activeBikeId??null;
    const key=[id,...slots.map(s=>lab.config.plan.slots["slot."+s])].join("/");
    const prefix=lab.s.road?"road/":"";
    localStorage.setItem("bikehelper.v5.tuning."+JSON.stringify([owner,prefix+key]),JSON.stringify(fields));
  },{id,slots,fields});
};
const shift=async sign=>{
  await open("后拨");await path(["paddle","down"],["gauge","tap","量规"]);
  await operate("barrel","turn","手",sign);await save();
};
try{
  await goto();
  await preload(true,false);await preload(false,false);await wheel(false);await reload();
  const bad=(await stage()).s;assert(bad.head>.2&&bad.loose>.2&&bad.runout>.2);
  await preload(true,true);await preload(false,true);await wheel(true);
  await seed("rear_hub_freehub",["wheelset","drivetrain_rear"],{pawlSlip:1});
  await seed("hydraulic_disc",["brakes"],{brakeType:0,caliperOffset:.16,bleedPortOpen:1});
  await reload();
  const s=(await stage()).s;
  assert(s.head<.01&&s.loose<.01&&s.runout<.01);
  assert.equal(s.slip,1);assert(s.brakeLoss>.7);
  console.log("Headset, crank and rim, fault, block, save, reload and restore OK");
  await open("花鼓");
  await path(["hub","cw"],["hub","ccw"],["end","right"],["hub","right"]);
  await guard();
  await path(["pawl","press"],["pawl","scrub","清洁布"],["hub","tap","备件"],["pawl","tap","指定润滑剂"],
    ["hub","left"],["end","left"],["hub","cw"],["hub","ccw"]);await save();
  assert.equal((await stage()).s.slip,0);
  await open("碟刹");await guard();
  await path(["lever","press"],["joint","tap","清洁布"],["tag","down"],["unit","tap"]);
  await guard();await path(["lever","press"],["joint","tap","清洁布"]);await save();
  const other=await stage();
  assert.equal(other.s.brakeLoss,0);assert.equal(other.t.hydraulic_disc.caliperOffset,.16);
  assert(other.s.rub>.1);
  await open("碟刹");
  await path(["disk","spin"],["axle","rock"],["mount0","ccw","内六角"],["mount1","ccw","内六角"],
    ["brake","down"],["mount0","cw","扭力扳手"],["mount1","cw","扭力扳手"],["brake","down"],["disk","spin"]);
  await save();assert.equal((await stage()).s.rub,0);
  await open("后胆");
  await path(["seal","down"],["crown","down"],["scale","tap","量规"],["air","tap","高压气筒"],["pump","plunge","高压气筒"]);
  await guard();await operate("air","up");await save();await reload();
  assert.equal((await stage()).s.rearDamper.psi,202);
  assert.equal((await stage()).s.slip,0);assert.equal((await stage()).s.brakeLoss,0);
  await seed("wheel_truing",["wheelset"],{rimDeformed:1});
  await reload();await open("轮组");await guard();
  await path(["rim","spin"],["spoke","rock"],["tag","down"]);
  assert(await button("保存本车调校").count()===0);await click("回到车库");
  assert.equal((await stage()).t.wheel_truing.rimDeformed,1);
  console.log("Hub, dual hydraulic fault, rear suspension and wheel quarantine OK");
  await p.getByRole("combobox",{name:"选择车型"}).selectOption({label:"公路车"});
  await p.waitForFunction(()=>window.lab?.history.length&&lab.s.road);await settle();
  await seed("drivetrain_shift",["drivetrain_rear"],{barrelTurns:0,lowLimit:11,highLimit:0,bGapMm:10.3,cableClamped:1});
  await reload();assert.equal((await stage()).t.drivetrain_shift.bGapMm,10.3);
  for(const sign of [1,-1]){
    await shift(sign);await reload();
    const {s,t}=await stage();const shiftTune=t.drivetrain_shift;
    assert.equal(shiftTune.lowLimit,10);assert.equal(shiftTune.bGapMm,10.3);
    assert(sign>0?s.index>.2:s.index<.01);
  }
  console.log("Road cassette L limit and fine B gap survived two manual tuning sessions");
  await p.addInitScript(()=>{Object.defineProperty(window,"localStorage",{get(){throw new DOMException("Unavailable","SecurityError")}})});
  await reload();await shift(1);assert((await stage()).s.index>.2);
  await click("诊断");await click("车库");await open("后拨");
  assert.equal((await work()).v.index,-1);assert.deepEqual(errors,[]);
  console.log("In-memory adjustment survived a ticket under denied storage");
}catch(e){await shot("failure");console.log(errors,(await work())?.v,(await work())?.message,await stage());throw e}
finally{await browser.close()}

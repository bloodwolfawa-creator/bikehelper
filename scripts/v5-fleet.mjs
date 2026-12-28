// Exercise the public controls of the standalone file without a server.
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {chromium} from "playwright-core";

const file=pathToFileURL(resolve(process.env.BIKE_LAB_FILE||"dist-preview/BikeHelper-V5.html")).href;
const out=process.env.V5_SCREENSHOTS||"dist-preview/lab-shots";
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||"msedge",headless:true});
const p=await browser.newPage({viewport:{width:1366,height:820},offline:true});
const errors=[];
p.on("pageerror",e=>errors.push(String(e.stack).slice(0,430)));
p.on("console",m=>{if(m.type()==="error")errors.push(m.text().slice(0,260))});
p.setDefaultTimeout(23000);
const button=(name,scope=p)=>scope.getByRole("button",{name,exact:true});
const click=name=>button(name).click();
const choose=(name,label)=>p.getByRole("combobox",{name,exact:true}).selectOption({label});
const part=(area,name)=>button(name,p.getByRole("group",{name:area,exact:true})).click();
const set=(name,value)=>p.getByRole("slider",{name,exact:true}).fill(String(value));
const zone=name=>button(name,p.locator(".eq-zones")).click();
const wait=(fn,arg)=>p.waitForFunction(fn,arg);
const ready=()=>wait(()=>window.lab?.history.length&&lab.body&&!lab.error);
const settle=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
const shot=async name=>{await p.mouse.move(8,5);await settle();await p.screenshot({path:out+"/"+name+".png"})};
const bike=async name=>{
  await choose("选择车型",name);
  await wait(n=>window.lab?.history.length&&lab.config.plan?.family===n,name);
  await settle();
};
const start=async()=>{await click("开始试骑");await wait(()=>lab.f.t>.66);await click("暂停")};
const state=()=>p.evaluate(()=>{
  const b=lab;
  return {family:b.config.plan?.family,options:b.config.plan?.kit,parts:b.additional.size,
    x:b.f.x,t:b.f.t,cursor:b.cursor,history:b.history.length,cog:b.s.cog,ring:b.s.ring,
    mass:b.s.mass,z:b.s.bikeZ,front:b.f.frontLoad,rear:b.f.rearLoad,drag:b.f.drag,
    wheel:b.body.selection["slot.wheelset"],fork:b.body.selection["slot.fork"]};
});
async function tapExtra(where,id){
  const hit=await p.evaluate(([where,id])=>{
    const b=window[where],extra=b.additional.get(id),m=extra.mesh,box=extra.box;
    const r=b.canvas.getBoundingClientRect();
    const c=box.min.clone().lerp(box.max,.5).applyMatrix4(m.matrixWorld).project(b.camera);
    const x=(1+c.x)*.5*r.width,y=(1-c.y)*.5*r.height;
    for(const i of [0,-10,10,-21,21,-35,35])for(const j of [0,12,-12,28,-28]){
      const px=x+i,py=y+j;
      if(b.pick(px,py)===id&&document.elementFromPoint(px+r.left,py+r.top)===b.canvas)return [px+r.left,py+r.top];
    }
  },[where,id]);
  assert(hit,"pick "+id+" in "+where);
  await p.mouse.click(...hit);
}
async function inspectSize(width,height){
  await p.setViewportSize({width,height});await p.waitForTimeout(330);await settle();
  assert.deepEqual(await p.evaluate(()=>{
    const bad=[];
    for(const q of [".v5-tabs",".v5-bar",".v5-panel",".eq-dock",".eq-editor"]){
      const el=document.querySelector(q);if(!el||el.scrollWidth>el.clientWidth+2)bad.push(q);
    }
    for(const el of document.querySelectorAll(".eq-orbit button,.eq-pins button,.eq-actions button,.eq-zones button")){
      const r=el.getBoundingClientRect();
      if(r.width>0&&!el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)))bad.push(el.outerHTML.slice(0,120));
    }
    return bad;
  }),[],"overflow or covered controls at "+width+"x"+height);
  if([390,320,844].includes(width))await shot("24-fit-"+width);
}
async function beat(){
  await wait(()=>document.querySelector(".ws")?.dataset.busy==="false");
}
const flag=process.argv[2];
try{
  await p.goto(file+"?test&workbench");await ready();await click("试骑");
  if(!flag||flag==="--parts"){
    await click("配车");await click("快拆 QR");
    await p.getByRole("alert").filter({hasText:"硬尾快拆后叉"}).waitFor();
    await click("取消");assert.equal((await state()).family,"软尾山地车");
    await click("快拆 QR");await click("确认更换");
    await wait(()=>window.lab?.history.length&&lab.s.coil&&!lab.s.soft&&lab.fitting);
    const qr=await state();assert(qr.wheel.includes("_qr_"));
    await shot("15-qr");
    const qrPose=()=>p.evaluate(()=>{
      const root=role=>lab.body.items.find(({anchor})=>anchor.partId.endsWith("/"+role)&&anchor.wheel==="front")?.unit.mesh||
        lab.body.items.find(({unit})=>unit.mesh.userData.role===role&&unit.mesh.userData.wheel==="front").unit.mesh;
      const axle=root("axle"),lever=axle.getObjectByName("lever");
      return {cam:lever.matrix.elements[10],shaft:axle.matrix.elements[14],nut:root("nut").matrix.elements[14],
        sleeve:root("mount").matrix.elements[13],rim:root("body").matrix.elements[13]};
    });
    await click("去试骑");await settle();
    const restRide=await qrPose();
    await click("装车");await p.locator(".ws").waitFor();
    const front=p.locator('[data-job="frontAxle"]');
    assert((await front.innerText()).includes("快拆"));
    const press=async()=>{await p.locator(".ws-action").click();await beat()};
    await front.click();await click("徒手");
    const reason=phrase=>p.locator(".ws-reason button").filter({hasText:phrase}).click();
    const fixed=await qrPose(),size=await p.locator(".ws").getAttribute("data-count");
    await reason("像拧螺栓");await press();assert.deepEqual(await qrPose(),fixed);
    await reason("打开手柄");await press();
    const opened=await qrPose();assert(opened.cam<0&&opened.nut===fixed.nut&&opened.shaft===fixed.shaft);
    await shot("15-quick-release");
    await press();const loose=await qrPose();
    assert(loose.nut>fixed.nut+.1&&loose.shaft===fixed.shaft);
    await press();const pulled=await qrPose();assert(pulled.shaft<fixed.shaft-.4&&pulled.rim===fixed.rim);
    await press();assert.equal(+(await p.locator(".ws").getAttribute("data-count")),+size-1);
    const lowered=await qrPose();assert(lowered.sleeve<fixed.sleeve-.15&&Math.abs(lowered.rim-lowered.sleeve)<1e-8);
    await reason("合上手柄");await set("快拆行程",76);
    assert((await qrPose()).cam<0);await set("快拆行程",100);await press();
    assert.equal(await p.locator(".ws").getAttribute("data-count"),size);
    assert.deepEqual(await qrPose(),fixed);
    await reason("打开手柄");await set("快拆行程",31);await click("试骑");
    await settle();assert.deepEqual(await qrPose(),restRide);
    await click("配车");await click("气压叉");await click("确认更换");
    await wait(()=>window.lab?.history.length&&!lab.s.coil&&lab.s.tyreRadius>.359&&lab.fitting);
    assert((await state()).wheel.includes("_ta_"));
    await click("真空胎");await wait(()=>window.lab?.history.length&&lab.body.selection["slot.wheelset"].includes("tubeless"));
    await click("单速");await wait(()=>window.lab?.history.length&&lab.s.cog===18&&lab.s.ring===32);
    await click("36/26T 双盘");await click("确认更换");
    await wait(()=>window.lab?.history.length&&lab.s.ring===36&&lab.gear.options.length===11);
    await click("12 速");await wait(()=>window.lab?.history.length&&lab.gear.options.length===12);
    await click("机械碟刹");await wait(()=>window.lab?.history.length&&lab.body.selection["slot.brakes"].startsWith("mechanical"));
    await click("升降座管");await wait(()=>window.lab?.history.length&&lab.body.selection["slot.seatpost"].includes("dropper"));
    await zone("车尾");await click("座管货架");assert.equal((await state()).options.parts.rack,"beam");
    await click("去试骑");await start();
    await click("回到起点");await click("开始试骑");
    await click("前 36T");await wait(()=>lab.gear.ring===26&&!lab.shifting);
    const gears=await p.evaluate(()=>lab.gear.options.slice(3,6));
    for(const teeth of gears)await choose("后飞轮",teeth+"T");
    await wait(n=>!lab.shifting&&lab.gear.teeth===n,gears.at(-1));await click("暂停");
    await click("配车");await bike("公路车");assert(await button("快拆 QR").isDisabled());
    for(const label of ["38C","440 mm","11–30T","60 mm"]){
      await click(label);await wait(()=>window.lab?.history.length&&lab.fitting);await settle();
    }
    assert.deepEqual(await p.evaluate(()=>[lab.s.width,lab.s.bar,lab.gear.options[0],lab.s.rim]),[38,440,30,60]);
    await click("去试骑");await start();
    console.log("QR, thru axle, fork, tyre, 1x/2x, cassette, brakes, seatpost and 700C swaps passed");
  }
  if(!flag||flag==="--cargo"){
    await bike("长途旅行车");
    const tour=await state();assert.equal(tour.parts,11);
    await click("配车");await click("车尾挂点");await shot("16-tour");
    await click("卸下后货架");await p.getByText(/连同架上行李一起卸下/).waitFor();await click("取消");
    assert.deepEqual(await state(),tour);
    await click("工具尾包");const withTail=await state();assert.equal(withTail.options.parts.saddle,"mini");
    await click("卸下后货架");await click("确认更换");
    const unloaded=await state();
    for(const k of ["rack","deck","left","right"])assert(!unloaded.options.parts[k]);
    for(const k of ["saddle","tail"])assert.equal(unloaded.options.parts[k],withTail.options.parts[k]);
    await click("撤销配车");assert.deepEqual(await state(),withTail);
    await click("撤销配车");assert.deepEqual(await state(),tour);
    await set("左侧驮包载重",6);const bias=await state();assert(bias.z<tour.z&&bias.rear>tour.rear);
    await click("撤销配车");assert.deepEqual(await state(),tour);
    await set("左侧驮包载重",6);await click("看载重");await shot("17-loading");
    await click("均分两侧货物");const centred=await state();
    assert(Math.abs(centred.z)<Math.abs(bias.z));assert(Math.abs(centred.mass-bias.mass)<1e-5);
    await click("翻到另一侧");await tapExtra("lab","gear.left");
    await button("拆装左侧驮包").waitFor();
    await click("拆装左侧驮包");await p.locator(".ws-reason").waitFor();
    assert(await p.evaluate(()=>lab.camera.position.z<0));
    await shot("18-pannier");
    const total=+(await p.locator(".ws").getAttribute("data-total"));assert.equal(total,41);
    await p.locator(".ws-reason button").filter({hasText:"解除下钩"}).click();
    await p.locator(".ws-action").click();
    await wait(n=>+document.querySelector(".ws").dataset.count===n-1,total);await beat();
    assert(!await p.evaluate(()=>lab.additional.get("gear.left").mesh.visible&&lab.additional.get("gear.left").mesh.material.opacity===1));
    await click("撤销操作");await beat();await click("完成并试骑");await ready();
    assert.deepEqual(await state(),centred);
    await click("对比");await click("爬坡");await click("B 卸货留包");await set("对照时刻",12);
    await wait(()=>lab.ghost&&lab.ghost.x>lab.f.x+.1);await shot("19-light");
    await click("B 拆下全部附件");await settle();
    assert(await p.evaluate(()=>lab.ghost.x>lab.f.x));
    await click("试骑");assert.deepEqual(await state(),centred);
    await start();const ridden=await state();
    await click("诊断");await wait(()=>window.practice&&lab.additional.size===0);
    await click("结束练习，恢复原车");assert.deepEqual(await state(),ridden);
    await click("车库");await wait(()=>window.lab?.scope&&lab.additional.size===11);await settle();
    if(await p.evaluate(()=>lab.otherSide)){await click("翻到另一侧");await settle()}
    await tapExtra("lab","gear.right");await button("拆装右侧驮包").waitFor();
    await click("试骑");assert.deepEqual(await state(),ridden);
    await click("配车");await click("看载重");
    for(const [w,h] of [[390,844],[320,650],[844,390],[1024,768],[1366,820]])await inspectSize(w,h);
    await p.reload();await ready();const saved=await state();
    assert.deepEqual(saved.options,centred.options);assert.equal(saved.t,0);
    console.log("rack, panniers, centre, mass, real picking, service, comparison, practice, structure, replay, mobile and persistence passed");
  }
  if(!flag||flag==="--garage"){
    await bike("城市通勤车");await click("配车");await shot("20-city");
    const city=await state();
    await p.locator(".eq-garage summary").click();await p.getByRole("textbox",{name:"车辆名称"}).fill("菜场");
    await click("保存为新车");await wait(()=>window.lab?.fitting&&document.querySelector(".eq-garage summary")?.textContent.includes("菜场"));
    await zone("车尾");await click("卸下架顶行李");await click("卸下后货架");
    await click("卷口尾包");await click("桑葚红");
    const red=await state();assert.equal(red.options.color,"plum");assert(!red.options.parts.rack);
    await zone("主件");await p.locator(".eq-garage summary").click();
    await p.getByRole("textbox",{name:"车辆名称"}).fill("轻装");await click("保存为新车");
    await wait(()=>window.lab?.fitting&&document.querySelector(".eq-garage summary")?.textContent.includes("轻装"));
    await p.locator(".eq-garage summary").click();await p.getByTitle("恢复 菜场",{exact:true}).click();
    await wait(()=>window.lab?.fitting&&lab.config.plan?.kit.parts.deck==="basket");
    assert.deepEqual((await state()).options,city.options);
    await p.locator(".eq-garage summary").click();await p.getByTitle("恢复 轻装",{exact:true}).click();
    await wait(()=>window.lab?.fitting&&lab.config.plan?.kit.parts.saddle==="roll");
    assert.deepEqual((await state()).options,red.options);
    await p.reload();await ready();assert.deepEqual((await state()).options,red.options);
    console.log("same-frame named garage builds and reload passed");
  }
  if(!flag||flag==="--rides"){
    await click("试骑");await bike("计时公路车");
    assert(await p.evaluate(()=>lab.config.fit.extension==="aero"&&!lab.metrics.armGap));
    const aero=await state();await shot("21-aero");
    await click("配车");await zone("车把");await click("防水横包");assert.equal((await state()).options.parts.front,"roll");assert.equal((await state()).options.parts.extension,"aero");
    await click("原握位");await click("去试骑");const base=await state();assert(base.drag>aero.drag);
    await click("配车");await zone("车把");await click("握休息把");
    await click("去试骑");await choose("观察视角","第一视角");await settle();await shot("21-bars");
    await start();const crouched=await state();
    await click("骑手");await click("原握位");const normal=await state();
    assert(normal.drag>crouched.drag&&normal.t===crouched.t&&normal.x===crouched.x&&normal.history>crouched.history);
    await click("握休息把");assert.equal((await state()).drag,crouched.drag);
    await click("站姿");assert(!await p.evaluate(()=>lab.config.fit.extension));
    await click("握休息把");assert(await p.evaluate(()=>lab.config.fit.pose==="seated"&&lab.config.fit.extension==="aero"));
    await click("试骑");
    await bike("砾石公路车");await click("配车");await zone("车架");
    await click("半框包");assert.equal((await state()).options.parts.triangle,"half");
    await part("下管水壶","500 ml");await click("半框包");await shot("22-gravel");
    await click("去试骑");await start();await shot("22-trail");
    assert(await p.evaluate(()=>Math.abs(lab.f.x+lab.f.rearAngle*lab.s.tyreRadius)<1e-6&&
      Math.abs(lab.s.tyreRadius*2*.758/.622-lab.body.ground.rear.radius)<1e-6));
    await bike("单速街车");assert.equal((await state()).cog,18);
    assert(await button("轻一挡").isDisabled()&&await button("重一挡").isDisabled());
    await start();await shot("23-street");
    await bike("软尾山地车");await click("配车");await zone("车尾");
    await click("双层货架");assert.equal((await state()).options.parts.rack,"rails");
    await click("座管货架");await click("架顶包");await click("长条尾灯");
    await zone("车架");await part("前挡泥板","短挡泥板");await part("后挡泥板","短挡泥板");
    await click("前角包");await click("补给包");await part("下管水壶","500 ml");
    await zone("车把");await click("左侧");await click("副把角");assert.equal((await state()).options.parts.mirror,"left");assert.equal((await state()).options.parts.extension,"horn");
    await click("双透镜灯");await click("黄铜铃");await click("前置方包");
    await click("去试骑");await click("连续减速带");await set("凸起高度",83);
    await click("开始试骑");await wait(()=>lab.f.x>7);await click("暂停");
    const heavy=await state();assert(heavy.parts>=11&&heavy.t>0);
    const pose=()=>p.evaluate(()=>Array.from(lab.additional.values(),r=>r.mesh.matrixWorld.elements));
    assert((await pose()).flat().every(Number.isFinite));
    const old=await pose();
    await set("试骑回放",0);await set("试骑回放",heavy.cursor);await settle();
    const next=await pose();assert(old.flat().every((a,i)=>Math.abs(a-next.flat()[i])<.0001));
    await shot("25-equipped");
    await click("制动试验场");await click("开始试骑");await wait(()=>!lab.running&&lab.f.stoppedFor>=.65);
    assert(await p.evaluate(()=>lab.f.stopping>0&&lab.f.frontLoad>=0));
    console.log("aero reach, accessory dependencies, single speed, expanded tyres, bumpy replay and loaded brake passed");
  }
  assert.deepEqual(errors,[]);
  console.log("Standalone build passed",flag||"full fleet");
}catch(e){
  // Preserve the actual interaction error if the diagnostic page is unresponsive.
  console.log((await p.locator("body").innerText({timeout:2500}).catch(()=>"")).slice(0,525),errors.slice(0,2));
  await p.screenshot({path:out+"/fleet-failed.png",timeout:8000}).catch(()=>{});throw e;
}finally{await browser.close()}

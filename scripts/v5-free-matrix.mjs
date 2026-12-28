import assert from "node:assert/strict";
import {garage} from "./garage-harness.mjs";
const {p,button,click,goto,shot,errors,browser,settle}=await garage("free-fleet","free");
p.setDefaultTimeout(12000);
async function model(name){
  await p.getByRole("combobox",{name:"选择车型"}).selectOption({label:name});
  await p.waitForFunction(name=>window.studio?.mode==="free"&&studio.b.config.plan.family===name,name);
  await settle();
}
async function hit(name){
  await click("整车零件");await click("定位"+name);await settle();
}
async function close(){await click("收起抽屉");await settle()}
async function check(){
  assert.deepEqual(await p.evaluate(()=>{
    const missing=[],bad=[];
    const b=studio.bench,v=studioStage;
    for(const [id,part] of b.w.parts){
      if(!v.tools.point(id))missing.push(id);
      let n=part,seen=new Set();
      while(n?.host){
        if(seen.has(n.host)||!b.w.parts.has(n.host)){bad.push([id,n.host]);break}
        seen.add(n.host);n=b.w.parts.get(n.host);
      }
    }
    const m=v.bike;
    for(const side of ["front","rear"]){
      const wheel=side==="front"?m.frontWheel:m.rearWheel,a=wheel.spec;
      const local=(parent,id)=>parent.worldToLocal(m.items.get(id).getWorldPosition(m.items.get(id).position.clone()));
      const endpoint=letter=>local(wheel.axle,side+"End"+letter).z;
      const width=endpoint("R")-endpoint("L"),quick=b.w.build.quick;
      if(Math.abs(width-a.width)>.0001)bad.push(["wrong OLD",width,a.width]);
      if(Math.abs(local(wheel.axle,side+"Rotor").z-wheel.block.position.z)>.0001)bad.push(["disc plane",side]);
      if(!quick&&b.w.bolts.get(side+"Axle").diameter!==a.diameter)bad.push(["diameter",a]);
      if(!m.items.get(side+"Axle").localToWorld(m.root.position.clone().set(0,0,a.head)).toArray().every(Number.isFinite))bad.push("axle");
    }
    return {missing,bad,blocked:b.notices.stop};
  }),{missing:[],bad:[],blocked:[]});
}
try{
  await goto();await settle();
  const list=["软尾山地车","硬尾山地车","公路车","砾石公路车","长途旅行车","计时公路车","单速街车","城市通勤车"];
  for(const name of list){
    await model(name);await check();
    await click("踩踏");await p.waitForFunction(()=>studio.turns>.04);await click("停止踩踏");
    await shot(name);
    await click("出库试骑");await p.waitForFunction(()=>studio.riding);await click("开始试骑");
    await p.waitForFunction(()=>studio.trial.f.t>.15);await click("车库");await settle();
    await check();
  }
  await hit("前快拆杆");await click("掀起");await hit("前轮");await click("取下");await settle();
  assert(!await p.evaluate(()=>!!studio.bench.s.tray.frontWheel));
  await hit("前快拆调节螺母");await click("逆时针");await click("逆时针");await hit("前轮");await click("取下");await settle();
  assert(await p.evaluate(()=>!!studio.bench.s.tray.frontWheel&&!studio.bench.s.tray.frontAxle));
  await click("单独查看");await settle();await shot("qr");
  await click("装回");await hit("前快拆调节螺母");await click("顺时针");await click("顺时针");await hit("前快拆杆");await click("合拢");await settle();await check();
  await click("反馈设置");await click("显示错误原因");await close();await hit("座管");await click("上提");
  assert.equal(await p.locator(".fw-toast").count(),0);
  await p.addInitScript(()=>{for(const op of ["getItem","setItem","removeItem"])Object.defineProperty(Storage.prototype,op,{value(){throw new Error("private")}})});
  await p.reload();await p.waitForFunction(()=>window.studio?.mode==="free");await settle();
  await hit("座管夹螺栓");await click("拿取内六角");
  await p.getByRole("combobox",{name:"工具尺寸"}).selectOption("4");await click("逆时针");
  assert(await p.evaluate(()=>!studio.bench.written&&studio.bench.s.threads.postBolt<0));
  await click("撤销操作");assert(await p.evaluate(()=>studio.bench.s.threads.postBolt===undefined));
  assert.deepEqual(errors,[]);
  console.log("All models mounted, whole/ride round-trip, quick-release clearance, quiet mode and denied storage OK");
}catch(e){console.log(errors);await shot("failed").catch(cause=>console.warn(cause.message));throw e}finally{await browser.close()}

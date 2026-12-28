import assert from "node:assert/strict";
import {garage} from "./garage-harness.mjs";
const mobile=process.argv.includes("--mobile"),{p,browser,errors,button,click,shot,goto,settle}=await garage(mobile?"v6-contact-phone":"v6-contact","free");
p.setDefaultTimeout(14000);
const state=()=>p.evaluate(()=>structuredClone(studio.bench.s));
const selected=()=>p.evaluate(()=>studio.bench.selected);
const wait=async()=>{await settle();await settle()};
const choose=(name,n)=>p.getByRole("combobox",{name,exact:true}).selectOption(String(n));
const pick=async name=>{await click("整车零件");await click("定位"+name);await settle()};
const tick=async name=>{await click(name);await settle()};
const tool=async name=>{await tick("拿取"+name)};
const close=async()=>{if(await button("收起抽屉").isVisible())await tick("收起抽屉")};
async function verify(){
  await wait();
  assert.deepEqual(await p.evaluate(()=>{
    const bad=[];
    for(const el of document.querySelectorAll(".fw-top,.fw-rail,.fw-pick,.fw-play,.fw-drawer,.fw-scroll,.fw-bottom")){
      if(el.scrollWidth>el.clientWidth+3)bad.push([el.className,el.scrollWidth,el.clientWidth]);
    }
    const selector=document.querySelector(".fw-drawer")?".fw-drawer>header button":".fw-top button,.fw-rail button,.fw-play button,.fw-pick button,.fw-pick select,.fw-toast,.fw-return";
    for(const el of document.querySelectorAll(selector)){
      const r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
      if(!el.contains(hit))bad.push([el.getAttribute("aria-label")||el.innerText,r.x,r.y,hit?.className]);
    }
    if(document.querySelectorAll("canvas").length!==1)bad.push("canvas leak");
    return bad;
  }),[]);
}
async function touchPoint(id,dx=0,dy=0){
  const coord=await p.evaluate(id=>{
    const v=studioStage,r=v.node.getBoundingClientRect(),a=v.tools.point(id);
    const [x,y]=v.project(a,v.scene);
    for(const k of [0,3,5,9,14,21,30,41])for(const t of [0,1,2,3,4,5,6,7]){
      const clientX=x+r.x+Math.cos(t*Math.PI/4)*k,clientY=y+r.y+Math.sin(t*Math.PI/4)*k;
      const el=document.elementFromPoint(clientX,clientY);
      if(el===v.node&&v.pick({clientX,clientY})?.id===id)return [clientX,clientY];
    }
  },id);
  assert(coord,"no hit on "+id);
  const [x,y]=coord;
  await p.mouse.move(x,y);await p.mouse.down();
  if(dx||dy)await p.mouse.move(x+dx,y+dy,{steps:6});
  await p.mouse.up();await settle();
}
async function insert(name){
  await click("零件盘");
  await p.getByRole("combobox",{name:"盘中零件"}).selectOption({label:name});
  await tick("装回原位");
}
async function fixture(name,label){
  await p.getByRole("group",{name,exact:true}).getByRole("button",{name:label,exact:true}).click();await wait();
}
const mass=()=>p.evaluate(()=>studio.bench.setup.payload.mass);
const act=async name=>{await tick("工具箱");await p.locator(".fw-drawer").getByRole("button",{name:"制动",exact:true}).click();await tool(name)};
async function contact(id,press=false){
  await wait();
  assert.deepEqual(await p.evaluate(({id,press})=>{
    const b=studio.bench,v=studioStage,m=v.bike,t=v.tools;
    const c=t.handle,l=t.loose,at=o=>o.getWorldPosition(m.root.position.clone());
    const vec=(o,i)=>o.localToWorld(m.root.position.clone().set(...i)).sub(at(o)).normalize();
    const tip=b.isolated===id?l.end:m.loom.tips.get(id);
    const out=[];
    if(!c.visible)out.push("invisible implement");
    if(at(c).distanceTo(at(tip))>.001)out.push("off tube end");
    const dir=vec(c,press?[1,0,0]:[0,0,1]).dot(vec(tip,[0,0,1]));
    if(dir<.9999)out.push(["alignment",dir,press,b.amount,b.s.lines[id]]);
    if(b.isolated===id){
      const line=l.sleeve.geometry.parameters.path;
      if(!l.root.visible||line.mm<440||line.mm>2600||Math.abs(line.getLength()-line.mm)>4)out.push(["length",line.mm,line.getLength()]);
      if(l.insert.visible!==b.s.lines[id].fitted)out.push("wrong barb");
      if(!l.end.position.equals(line.getPoint(1)))out.push("endpoint");
    }
    return out;
  },{id,press}),[]);
}
try{
  if(mobile)await p.setViewportSize({width:390,height:844});
  await goto();await p.waitForFunction(()=>window.studio?.mode==="free");await wait();
  await pick("前桶轴");await tool("内六角");await choose("工具尺寸",6);await wait();
  assert(await p.evaluate(()=>{
    const v=studioStage,m=v.bike,c=v.tools.handle;
    return m.root.worldToLocal(v.camera.position.clone()).z<0&&c.position.z<0;
  }));
  await shot("01-axle");
  await pick("前油管接头");await tool("开口扳手");await choose("工具尺寸",8);await choose("施力幅度",4);
  await tick("逆时针");await close();assert((await state()).tray.frontUnion);
  await pick("前刹车油管");await act("油管切割压针器");await contact("frontHose");await verify();await shot("02-port");
  await tool("手");await tick("取下");await tick("单独查看");await verify();await shot("03-coil");
  await act("油管切割压针器");await contact("frontHose");
  const mm=()=>p.evaluate(()=>studioStage.tools.loose.sleeve.geometry.parameters.path.mm);
  const before=await mm();
  await tick("裁切");await wait();
  assert.equal((await state()).lines.frontHose.fitted,false);
  assert.equal(before-await mm(),10);
  await shot("04-insert");await contact("frontHose",true);
  await tick("压入衬芯");await wait();
  assert.equal((await state()).lines.frontHose.fitted,true);
  await tool("手");await tick("向右转动");await wait();await shot("05-loop");
  await tick("装回");await wait();
  assert.equal((await state()).tray.frontHose,undefined);
  await insert("前油管接头");await close();assert(!(await state()).tray.frontUnion);
  await tick("配车");await p.locator(".eq-zones").getByRole("button",{name:"车架",exact:true}).click();
  await fixture("座管水壶","750 ml");await fixture("下管水壶","500 ml");
  await tick("车库");await p.waitForFunction(()=>window.studio?.mode==="free");await wait();
  await shot("06-bottles");
  const loaded=await mass();
  await pick("后置壶架螺钉 1");await tool("内六角");await choose("工具尺寸",4);await choose("施力幅度",4);
  await tick("逆时针");assert.equal((await state()).threads.fitReserveCageBolt0,undefined);
  assert(await p.evaluate(()=>studio.bench.result.fault));
  await shot("07-blocked");
  await tool("手");await pick("座管水壶");await tick("取下");await close();
  const partial=await mass();assert(loaded>partial);
  await pick("后置壶架");await wait();await shot("08-carrier");await tick("取下");
  assert(!(await state()).tray.fitReserveCage);
  await tool("内六角");
  for(const i of [1,2]){
    await pick("后置壶架螺钉 "+i);await choose("工具尺寸",4);await choose("施力幅度",4);
    for(let j=0;j<2;j++){
      await tick("逆时针");await close();if((await state()).tray["fitReserveCageBolt"+(i-1)])break;
    }
  }
  await tool("手");await pick("后置壶架");await tick("取下");await close();
  assert((await state()).tray.fitReserveCage);
  assert(Math.abs(partial-await mass()-.042)<1e-6);
  await pick("座杆后置转接架");await shot("09-bracket");
  await verify();assert.deepEqual(errors,[]);
  console.log("Axle access, end fixtures, coiling, insert, bottle clearance, load transfer and cage fasteners OK",loaded,partial);
}catch(e){await shot("failed");console.log(errors);throw e}finally{await browser.close()}

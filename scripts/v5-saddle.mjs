import assert from "node:assert/strict";
import {garage} from "./garage-harness.mjs";
const mobile=process.argv.includes("--mobile"),{p,browser,errors,button,click,shot,goto,settle}=await garage(mobile?"v6-saddle-phone":"v6-saddle","free");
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

const setup=()=>p.evaluate(()=>studio.bench.setup);
async function seating(){
  await wait();
  const r=await p.evaluate(()=>{
    const m=studioStage.bike,s=studio.bench.s;
    m.root.updateWorldMatrix(true,true);
    const a=m.items.get("saddle"),bearing=m.perch.rock;
    const local=(o,p)=>o.worldToLocal(p.clone());
    const at=(o,x=0,y=0,z=0)=>o.localToWorld(o.position.clone().set(x,y,z));
    const coord=(o,x,y,z)=>local(m.root,at(o,x,y,z)).toArray();
    const z=local(a,at(bearing,0,10,21.5));
    const rails=a.children.filter(o=>o.name==="rail"),errors=[];
    if(rails.length!==2)errors.push(rails.length+" rails");
    for(const v of rails){
      const axis=v.geometry.parameters.path;
      const target=z.clone();target.z=Math.sign(axis.getPoint(.5).z)*21.5;
      // Test the line between samples. The long straight clamping area
      // has deliberately few spline control points.
      const pts=axis.getPoints(288);
      const gap=goal=>Math.min(...pts.slice(1).map((q,i)=>{
        const p=pts[i],u=q.clone().sub(p);
        const t=Math.max(0,Math.min(1,goal.clone().sub(p).dot(u)/u.lengthSq()));
        return p.clone().addScaledVector(u,t).distanceTo(goal);
      }));
      for(const x of [0,-18,18]){
        const distance=gap(target.clone().setX(target.x+x));
        if(distance>.15)errors.push(["jaw",distance,z.toArray(),x]);
      }
    }
    const v=coord(a),dy=s.post-s.drop;
    if(Math.abs(s.pitch)<.0001&&Math.abs(s.slide)<.0001&&Math.abs(v[1]-m.g.saddle[1]-dy*Math.sin(m.g.seat))>.03)
      errors.push(["seat",v[1],m.g.saddle[1],dy]);
    return {errors,hub:coord(m.rearWheel.axle),head:coord(bearing),seat:v};
  });
  assert.deepEqual(r.errors,[]);return r;
}
async function top(id,dx,dy,dz){
  await p.evaluate(([id,dx,dy,dz])=>{
    const v=studioStage,c=v.camera,o=v.orbit.target;
    const view=c.position.clone().set(dx,dy,dz).normalize();
    const target=v.tools.point(id);
    c.position.copy(view.multiplyScalar(c.position.distanceTo(o)*.93).add(target));o.copy(target);
    c.lookAt(target);v.orbit.update();v.redraw();
  },[id,dx,dy,dz]);await wait();
}
try{
  if(mobile)await p.setViewportSize({width:390,height:844});
  await goto();await p.waitForFunction(()=>window.studio?.mode==="free");await wait();
  await pick("坐垫");await verify();await seating();await shot("01-side");
  await top("saddle",-.9,1.75,.71);await shot("02-top");
  await pick("座弓夹紧螺栓");await tool("内六角");await choose("工具尺寸",5);await tick("逆时针");await shot("03-head");
  await tool("手");await pick("坐垫");await touchPoint("saddle",48,0);await wait();
  assert((await state()).slide>4);
  await tick("抬高鼻头");await tick("抬高鼻头");assert((await state()).pitch>=2);await seating();
  await shot("04-adjusted");
  await p.getByLabel("选择车型").selectOption("公路车");await p.waitForFunction(()=>studio.b.config.plan.family==="公路车"&&studio.mode==="free");
  await pick("坐垫");await seating();await top("saddle",.26,1.5,.7);await shot("05-short");
  await p.getByLabel("选择车型").selectOption("软尾山地车");await p.waitForFunction(()=>studio.b.config.plan.family==="软尾山地车"&&studio.mode==="free");
  await tick("配车");await tick("升降座管");await p.waitForFunction(()=>window.lab?.body?.selection["slot.seatpost"].includes("dropper"));
  await tick("车库");await p.waitForFunction(()=>window.studio?.bench?.w?.build.dropper);
  await pick("内走线升降座管");await shot("06-extended");await verify();
  const a=await seating(),nominal=await setup();
  await pick("升降座管线控");await verify();await shot("07-remote");
  await touchPoint("dropRemote",52,4);await wait();
  const low=(await state()).drop;
  assert(low>24);
  await pick("内走线升降座管");await wait();
  await p.waitForFunction(()=>!studio.bench.active);
  const b=await seating();assert.deepEqual(b.hub,a.hub);
  assert(b.head[1]<a.head[1]-20);
  assert((await setup()).saddleSet.drop>nominal.saddleSet.drop);
  await shot("08-dropped");
  await pick("坐垫");await tick("联按升座");await tick("联按升座");
  await p.waitForFunction(()=>!studio.bench.active);await seating();await verify();
  assert.equal((await state()).drop,0);
  await pick("座弓后螺栓");await tool("内六角");await choose("工具尺寸",5);await tick("逆时针");await shot("09-clamp");
  await pick("升降线控压线螺钉");await choose("工具尺寸",3);await tick("逆时针");await close();
  await tool("手");await pick("升降座管线控");await tick("按住压座");
  assert(await p.evaluate(()=>studio.bench.result.fault));assert.equal((await state()).drop,0);
  await verify();assert.deepEqual(errors,[]);
  console.log("Two saddle shells, rail clamps, moving support, dropper, disconnected cable OK",low);
}catch(e){await shot("failed");console.log(errors);throw e}finally{await browser.close()}

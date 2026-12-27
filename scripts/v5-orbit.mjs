// Exercise real mouse, pan, wheel and resize. Reconstruct CSS leader ends
// independently of the camera controller and compare them to the 3D anchors.
import assert from "node:assert/strict";
import {chromium} from "playwright-core";
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";
import {mkdir} from "node:fs/promises";
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||"msedge",headless:true});
const p=await browser.newPage({offline:true,hasTouch:true,viewport:{width:1366,height:820}});
const output=process.env.V5_SCREENSHOTS||"dist-preview/orbit-shots";
await mkdir(output,{recursive:true});
const errors=[],issues=[];
p.on("pageerror",e=>errors.push(e.message));
p.on("console",m=>{if(m.type()==="error")errors.push(m.text().slice(0,320))});
const file=pathToFileURL(resolve(process.env.BIKE_LAB_FILE||"dist-preview/BikeHelper-V5.html")).href;
const button=name=>p.getByRole("button",{name,exact:true});
const click=name=>button(name).click();
const shot=name=>p.screenshot({path:output+"/"+name+".png"});
const settle=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
const rect=()=>p.locator(".v5-stage canvas:visible").last().boundingBox();
async function drag(dx,dy,key=false,steps=12){
  const {x,y,width,height}=await rect();
  const a=x+.44*width-dx/2,b=y+.49*height-dy/2;
  await p.mouse.move(a,b);
  if(key)await p.keyboard.down("Shift");
  await p.mouse.down();await p.mouse.move(a+dx,b+dy,{steps});await p.mouse.up();
  if(key)await p.keyboard.up("Shift");
  await settle();
}
async function pinch(){
  const {x,y,width,height}=await rect();
  const cx=x+width/2,cy=y+height*.49;
  const start=await p.evaluate(()=>lab.camera.position.distanceTo(lab.target));
  const session=await p.context().newCDPSession(p);
  const contact=(type,size,dy=0)=>session.send("Input.dispatchTouchEvent",{type,
    touchPoints:size?[-1,1].map((d,i)=>({x:cx+d*size,y:cy+dy,id:i+1})):[]});
  await contact("touchStart",29);
  for(let i=1;i<=9;i++)await contact("touchMove",29+i*5,-i*6);
  await contact("touchEnd",0);await session.detach();await settle();
  assert(await p.evaluate(d=>lab.camera.position.distanceTo(lab.target)<d*.82,start),"two-finger gesture must zoom");
}
async function watch(pins=false){
  await p.waitForFunction(()=>window.lab?.body&&lab.history.length>0||window.lab?.shop&&lab.body);
  await p.evaluate(pins=>{
    const b=window.lab;
    window._end?.();
    // Read the same composed matrices as the renderer. Never reassign a
    // placement callback after its scene has unmounted.
    if(pins)b.draw();
    const data=window.metrics={samples:0,points:0,gap:0,low:100,minY:100,seams:0,overlaps:0};
    const render=b.render;
    b.render=function(...a){
      const result=render.apply(this,a);
      const {camera:c,canvas}=b;
      const y=c.position.y,x=c.position.x+1.35,s=b.s;
      const grade=b.fitting||b.shop?0:s.route==="hill"?s.grade/100:s.route==="down"?-s.grade/100:0;
      const far=Math.max(0,Math.abs(x)-4);
      const terrain=grade*(x-Math.sign(x)*(far-3.7*(1-Math.exp(-far/3.7))));
      const top=b.fitting||b.shop?0:s.route==="bumps"?s.bump*.00244:s.route==="gravel"?.049*s.bump/55:0;
      data.minY=Math.min(y,data.minY);
      data.low=Math.min(data.low,y-terrain-top);
      data.samples++;
      if(!pins)return result;
      const world=b.fittedWorld;
      const nodes=[...document.querySelectorAll(".eq-pins button")];
      const rear=b.body.ground.rear.id,front=b.body.ground.front.id;
      const anchors={飞轮:rear,后拨:rear,"曲柄 · 链条":"frame.bottom_bracket_shell",碗组:"handlebar_grips",
        前叉:front,碟刹:front,轮胎:rear,装载:rear,座高:"saddle"};
      const ids=[rear,"saddle","frame.bottom_bracket_shell","handlebar_grips"];
      const rects=[];
      nodes.forEach((node,i)=>{
        if(node.hidden||!node.offsetWidth)return;
        data.points++;
        const label=node.getAttribute("aria-label")?.replace(/^检查/,"");
        const id=pins==="garage"?anchors[label]:ids[i];
        if(!world.has(id))throw Error("Unknown anchor "+label+" at "+id);
        const v=c.position.clone().setFromMatrixPosition(world.get(id));
        if(pins==="garage"){
          if(label==="后拨")v.add(v.clone().set(-.055,-.278,.18));
          if(label==="前叉")v.lerp(v.clone().setFromMatrixPosition(world.get("handlebar_grips")),.47);
          if(label==="装载"){
            const rack=b.additional.get("gear.rack");
            if(rack)rack.box.getCenter(v).applyMatrix4(rack.mesh.matrixWorld);
            else v.y+=b.body.ground.rear.radius;
          }
          if(label==="轮胎")v.add(v.clone().set(-b.body.ground.rear.radius*.89,-b.body.ground.rear.radius*.38,0));
        }
        v.project(c);
        const px=(v.x+1)*canvas.clientWidth/2,py=(1-v.y)*canvas.clientHeight/2;
        const s=node.style,d=parseFloat(s.getPropertyValue("--d")),a=parseFloat(s.getPropertyValue("--a"));
        const x=parseFloat(s.left)+d*Math.cos(a),y=parseFloat(s.top)+d*Math.sin(a);
        data.gap=Math.max(data.gap,Math.hypot(px-x,py-y));
        const box=node.getBoundingClientRect();
        for(const r of rects)if(box.left<r.right-2&&box.right>r.left+2&&box.top<r.bottom-2&&box.bottom>r.top+2)data.overlaps++;
        rects.push(box);
      });
      return result;
    };
    window._end=()=>{b.render=render;delete window._end};
  },pins);
}
async function report(label,pins=false){
  const result=await p.evaluate(()=>{window._end();return window.metrics});
  console.log(label,result);
  if(!result.samples||result.low<.035||result.minY<.03||pins&&(result.points<10||result.gap>.2||result.overlaps))issues.push(label);
}
try{
  await p.goto(file+"?test&workbench");
  await p.waitForFunction(()=>window.lab?.history.length);
  if(await p.locator(".gr-pins").count()){
    await watch("garage");await drag(97,-169);await drag(145,0);await settle();await shot("garage-orbit");
    await click("定位全车");await pinch();await report("garage",true);await click("定位全车");
    for(const width of [390,320]){
      await p.setViewportSize({width,height:width===320?720:844});await settle();
      await click("定位全车");await settle();
      assert.equal(await p.locator(".gr-pins button b:visible").count(),9);
      await shot("garage-"+width);await watch("garage");
      await drag(75,-98);await drag(-88,60);await shot("garage-orbit-"+width);
      await report("phone-garage-"+width,true);await click("定位全车");
    }
    await p.setViewportSize({width:1366,height:820});await settle();
  }
  await click("配车");await watch(true);
  await drag(144,0);await shot("end-on");
  await drag(153,-135);await shot("floor");
  await drag(-106,-72);await drag(0,95);
  await p.mouse.wheel(0,-174);await settle();await drag(-38,29,true);
  await click("翻到另一侧");await drag(-246,33);
  await report("desktop-fitting",true);
  if(!process.argv.includes("--short")){
    await p.setViewportSize({width:390,height:844});await settle();
    await click("定位全车");await watch(true);await drag(166,-120);await drag(66,13);await shot("mobile-orbit");
    await click("定位全车");await pinch();await report("phone-fitting",true);
    await p.setViewportSize({width:1366,height:820});await settle();await click("去试骑");
    for(const route of ["连续减速带","山地碎石","连续爬坡","下坡滑行"]){
      await click(route);await watch();
      await drag(-201,-209);await drag(369,-34);await drag(0,-155,true);await shot("low-"+route);
      await click("开始试骑");await p.waitForFunction(()=>lab.f.x>1);await click("暂停");
      await report(route);await click("看全车");
    }
    if(await p.evaluate(()=>!!window.service)){
      await click("配车");await click("选件");await click("预装20 L 驮包");await click("安装到左侧驮包");
      await click("车库");await settle();
      assert(await p.evaluate(()=>lab.additional.has("gear.rack")));
      await watch("garage");await drag(-118,69);await click("翻到另一侧");await drag(122,-109);
      await shot("rack-orbit");await report("garage-loaded",true);
    }
    await click("装车");await p.locator(".ws").waitFor();await watch();
    await drag(148,-205);await shot("low-shop");await report("shop");
  }
  assert.deepEqual(errors,[]);assert.deepEqual(issues,[]);
}finally{await browser.close()}

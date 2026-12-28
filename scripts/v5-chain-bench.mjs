import assert from "node:assert/strict";
import {garage} from "./garage-harness.mjs";
const mobile=process.argv.includes("--mobile"),{p,browser,errors,button,click,shot,goto,settle}=await garage(mobile?"v6-chain-phone":"v6-chain","free");
p.setDefaultTimeout(14000);
const state=()=>p.evaluate(()=>structuredClone(studio.bench.s));
const selected=()=>p.evaluate(()=>studio.bench.selected);
const wait=async()=>{await settle();await settle()};
const pick=async name=>{await click("整车零件");await click("定位"+name);await settle()};
const tick=async name=>{await click(name);await settle()};
const tool=async name=>{await tick("拿取"+name)};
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
async function ends(onBike=true){
  const hit=await p.evaluate(()=>{
    const v=studioStage,r=v.node.getBoundingClientRect(),drive=v.bike.drive;
    return drive.ends.map(n=>{
      const a=n.localToWorld(n.position.clone().set(5.2,0,0));
      const [x,y]=v.project(a,v.scene);
      for(const d of [0,1,-1,2,-2,3,-3,4,-4])for(const z of [0,1,-1,2,-2,3,-3]){
        const clientX=Math.round(x+r.x+d),clientY=Math.round(y+r.y+z);
        const el=document.elementFromPoint(clientX,clientY);
        if(el===v.node&&v.pick({clientX,clientY})?.id==="quickLink")return {clientX,clientY};
      }
      return {x,y,over:document.elementFromPoint(x+r.x,y+r.y)?.className};
    });
  });
  for(const point of hit){
    assert(point.clientX,"inaccessible half "+JSON.stringify(hit));
    if(onBike){
      await p.mouse.click(point.clientX,point.clientY);await settle();
      assert.equal(await selected(),"quickLink");
    }
  }
}
async function count(){
  const [n,pl,ro,pins,open,cut]=await p.evaluate(()=>{
    const c=studioStage.bike.drive.chain,{open,cut}=studio.bench.s;
    return [studio.drawing.links,...["plates","rollers","pins"].map(k=>c.getObjectByName("chain."+k).count),open,cut];
  });
  assert.equal(pl,2*(n-1-Number(cut)));assert.equal(ro,n);
  assert.equal(pins,n-2-2*Number(cut));
}
try{
  if(mobile)await p.setViewportSize({width:390,height:844});
  await goto();await p.waitForFunction(()=>window.studio?.mode==="free");
  await pick("链条");await count();await tool("快扣钳");
  assert.equal(await selected(),"chain");
  await wait();await shot("01-clamp");await verify();
  await touchPoint("quickLink",-66,0);assert((await state()).open);
  await wait();await shot("02-open");await verify();await count();await tool("手");await ends();
  await tool("快扣钳");await tick("闭合");assert((await state()).open);
  await tool("手");await tick("对接两端");assert((await state()).staged);
  await verify();await shot("02-seated");
  const spacing=()=>p.evaluate(()=>{
    const [a,b]=studioStage.bike.drive.ends;
    return a.position.distanceTo(b.position);
  });
  assert(Math.abs(await spacing()-9.55)<.14);
  await tick("分开两端");assert(!(await state()).staged);await ends();
  await tick("取下");await tick("单独查看");await wait();await verify();
  await shot("03-lock");await ends(false);
  await tick("装回");assert(!(await state()).tray.quickLink);
  await pick("链条");await tick("取下");await tick("单独查看");await verify();await shot("04-spiral");
  await tick("装回");
  await pick("快扣");const before=(await state()).life.clips;await tool("快扣钳");await tick("闭合");
  const saved=await state();assert(!saved.open);assert(Math.abs(await spacing()-12.7)<.14);
  assert.equal(saved.life.clips,before-Number(await p.evaluate(()=>studio.drawing.cogs.length===1||studio.drawing.cogs.length>=10)));
  await tick("撤销操作");await verify();assert((await state()).open);await count();
  await tick("重做操作");await verify();assert(!(await state()).open);await count();
  await pick("链条");await tick("工具箱");
  await p.locator(".fw-drawer").getByRole("button",{name:"传动",exact:true}).click();
  await tool("截链器");await tick("施力");assert((await state()).cut);
  await verify();await count();await shot("05-pin");
  await tool("快扣钳");await tick("打开");assert((await state()).open);
  await verify();await count();await shot("06-double");
  await tick("闭合");assert((await state()).open);
  assert.deepEqual(errors,[]);console.log("Both chain ends, pliers, spare lock, tray, break, undo OK",mobile);
}catch(e){await shot("failed");console.log(errors);throw e}finally{await browser.close()}

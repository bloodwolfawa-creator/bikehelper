// Run against an embedded build with the application's diagnostic handles.
// Usage: node scripts/v5-performance.mjs [orbit,pedal,ride,parts,...] [samples] [output].
import { chromium } from "playwright-core";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { writeFile, mkdir } from "node:fs/promises";
import assert from "node:assert/strict";

const activities=(process.argv[2]||"orbit,pedal,ride,parts,explode,detail,inside,design,switch").split(",");
const samples=Math.max(5,+(process.argv[3]||40)),label=process.argv[4]||"perf";
const dst=resolve("dist-preview/"+label);await mkdir(dst,{recursive:true});
const b=await chromium.launch({channel:process.env.BROWSER_CHANNEL||"msedge",headless:true});
const [width,height,dpr=1]=(process.env.BIKE_SIZE||"1366,820,1").split(",").map(Number);
const file=process.env.BIKE_URL||pathToFileURL(resolve(process.env.BIKE_LAB_FILE||"dist-preview/BikeHelper-V5.html")).href;
const result={width,height,dpr,activities,samples,scenes:{},file};
const p=await b.newPage({viewport:{width,height},deviceScaleFactor:dpr,offline:!process.env.BIKE_URL});
const snap=async name=>{if(process.env.BIKE_SHOTS==="1")await p.screenshot({path:dst+"/"+name+".png",timeout:40000})};
const errors=[];p.on("console",m=>{if(m.type()==="error"&&/shader error|invalid operation|WebGLProgram|context lost/i.test(m.text()))errors.push(m.text().slice(0,640))});
p.on("pageerror",e=>errors.push(e.message));p.setDefaultTimeout(50000);
// Hold a real pointer capture on the bottom bracket. Sample distinct
// dimensions and wait until each has reached the scene, not just React.
async function design(){
  await click("自由设计");
  if(await p.evaluate(()=>studio.zone!=="frame"))await click("车架");
  const handle=p.getByRole("button",{name:"拖动五通",exact:true});
  const bounds=await handle.boundingBox();
  assert(bounds,"bottom bracket handle");
  const x=bounds.x+bounds.width/2,y=bounds.y+bounds.height/2;
  const before=await p.evaluate(()=>({bb:studio.drawing.bb,n:studio.history.length}));
  await p.mouse.move(x,y);await p.mouse.down();
  const data=await p.evaluate(async({x,y,samples})=>{
    const v=studioStage,a=studio,info=lab.renderer.info.render;
    const target=document.querySelector('[data-dimension="bb"]');
    const frame=()=>new Promise(requestAnimationFrame);
    const time=()=>performance.now();
    const d=v.drag;
    if(!d)throw Error("No dimension drag");
    const trace=[];
    let last=time();
    for(let i=0;i<samples+3;i++){
      const start=time(),bb=a.drawing.bb,cnt=v.presented??info.frame;
      const q=4+4*Math.abs((i%24)-12);
      target.dispatchEvent(new PointerEvent("pointermove",{pointerId:1,isPrimary:true,pointerType:"mouse",
        clientX:x+d.a*q,clientY:y+d.b*q,buttons:1,bubbles:true,cancelable:true}));
      const elapsed=time()-start;
      do{
        await frame();
        if(time()-start>14000)throw Error("No dimension update at sample "+i);
      }while((v.presented??info.frame)===cnt||a.drawing.bb===bb);
      const t=time();
      trace.push({ms:t-last,cpu:elapsed,bb:a.drawing.bb,mode:v.fit?.root.visible?"drag":"full"});
      last=t;
    }
    const f=trace.slice(3);
    const stat=key=>{
      const a=f.map(x=>x[key]).sort((a,b)=>a-b),v=n=>+a[Math.ceil(samples*n)-1].toFixed(2);
      return [v(.5),v(.95)];
    };
    return {trace,summary:{ms:stat("ms"),cpu:stat("cpu")},path:v.raster?"cpu":"webgl",
      fps:+(1000*samples/f.reduce((s,v)=>s+v.ms,0)).toFixed(2),start:Math.round(trace[0].ms)};
  },{x,y,samples});
  await snap("design");
  const t=performance.now();
  await p.mouse.up();await settle();
  await p.waitForFunction(()=>!studioStage.waiting&&!studio.temporary&&studio.drawing===studioStage.bike.d);
  data.untilRest=Math.round(performance.now()-t);
  const end=await p.evaluate(()=>({bb:studio.drawing.bb,n:studio.history.length}));
  assert.notEqual(end.bb,before.bb);
  assert.equal(end.n,before.n+1);
  console.log("design",data.fps,data.summary,data.untilRest,"ms refit");
  result.scenes.design=data;await save();await snap("refit");
  await click("撤销设计");
  assert.equal(await p.evaluate(()=>studio.drawing.bb),before.bb);
  await click("回到自由维修");
}
const save=async()=>writeFile(dst+"/stats.json",JSON.stringify({...result,errors},null,2));
const settle=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
const click=async name=>{await p.getByRole("button",{name,exact:true}).click();await settle()};
async function profile(name,action){
 const data=await p.evaluate(async({name,action,samples})=>{
   const v=window.studioStage,s=window.studio,r=s.b.renderer,canvas=r.domElement;
   const pause=()=>new Promise(r=>requestAnimationFrame(r));
   const stamp=()=>performance.now();
   const trace=[],restore=[],tally={};
   const wrap=(obj,key,tag)=>{
     if(!obj||typeof obj[key]!=="function")return;
     const fn=obj[key];obj[key]=function(...args){
       const a=stamp();const value=fn.apply(this,args);
       tally[tag]=(tally[tag]||0)+(stamp()-a);return value;
     };restore.push(()=>obj[key]=fn);
   };
   const a0=stamp();let last=0,complete=false;
   wrap(v,"overlay","overlay");wrap(v,"place","pose");wrap(v,"assemble","rebuild");
   wrap(v.surfaces,"sync","submit");wrap(v.raster,"sync","submit");wrap(v.raster,"draw","render");wrap(v.tools,"before","restore");wrap(v.tools,"after","tools");wrap(v.tools?.bundles,"sync","batches");
   wrap(v.tools?.finish,"sync","finish");wrap(v.bike?.loom,"set","routing");wrap(v.bike,"pose","bike");
   wrap(v.bike?.drive,"place","drive");wrap(v.plate,"update","plates");
   wrap(v.road,"update","scenery");wrap(r,"render","render");wrap(s,"tick","physics");
   const old=v.draw,spot=v.orbit.target.clone(),at=v.camera.position.clone(),up=v.camera.up.clone();
   const offset=at.clone().sub(spot),amt=action==="orbit"?.017:0;
   const steps=samples+Math.min(8,Math.max(2,Math.ceil(samples/8)));
   let began=0,mainTime=0;
   // Timestamp actual deliveries, including asynchronous software tiles.
   // A request while work is outstanding is never counted as a frame.
   const delivered=(t,cpu)=>{
     const info=r.info.render,soft=v.raster;
     trace.push({ms:last?t-last:null,cpu,...tally,tri:soft?.triangles??info.triangles,draws:soft?null:info.calls,
       tiled:!!soft?.tiled,ratio:soft?soft.canvas.width/v.width:r.getPixelRatio(),time:t-a0});
     last=t;
   };
   const present=v.present;
   if(present){
     v.present=function(...args){
       if(began)delivered(stamp(),mainTime||stamp()-began);
       began=0;
       return present.apply(v,args);
     };
     restore.push(()=>v.present=present);
   }
   v.draw=function(time){
     if(v.waiting)return old(time);
     if(action==="spread"&&!complete)s.bench.exploded.spread=(1-Math.cos((trace.length+1)*.075))*.5;
     if(amt&&!complete){v.camera.position.copy(offset).applyAxisAngle(up,amt*(trace.length+1)).add(spot);v.camera.lookAt(spot);v.pending=true}
     for(const k in tally)tally[k]=0;
     began=stamp();mainTime=0;old(time);
     if(began){
       mainTime=stamp()-began;
       if(!present&&(tally.render||tally.overlay))delivered(stamp(),mainTime);
     }
   };
   let first=s.riding?s.trial.f.x:s.turns;
   let stopped,transition,full;
   try{
     if(action==="run")s.toggle();
     else if(action==="spread"){s.bench.exploded.spread=.01;s.paint()}
     else v.redraw();
     while(trace.length<steps){
       await pause();
       if(stamp()-a0>95000)throw Error("Frame timeout "+name+" "+trace.length);
       if(action==="orbit")v.redraw();
       if(action==="spread")v.redraw();
       if(action==="run"&&!s.running)throw Error("Animation stopped "+name);
     }
     const last=s.riding?s.trial.f.x:s.turns;
     const t=stamp();complete=true;
     if(action==="run")s.toggle();
     else if(action==="orbit"){v.camera.position.copy(at);v.camera.lookAt(spot);v.orbit.update();v.redraw()}
     else {s.bench.exploded.spread=1;v.redraw()}
     await pause();await pause();
     while((v.waiting||v.dirty||v.queued)&&stamp()-t<30000)await pause();
     stopped=stamp()-t;transition=last-first;
      while(v.waiting||v.dirty||v.queued||v.settle||v.frame){
        if(stamp()-t>30000)throw Error("Did not settle "+name);
        await pause();
      }
      full=stamp()-t;
   }finally{v.draw=old;for(const fn of restore)fn()}
   const measured=trace.slice(steps-samples,steps);
   const summary={};
   for(const k of ["ms","cpu","tri","draws","ratio","render","overlay","physics","pose","bike","tools","restore","routing","submit","batches","finish","drive","plates","scenery"]){
     const values=measured.map(q=>q[k]||0).sort((a,b)=>a-b);
     if(!values.at(-1))continue;
     const value=i=>+values[Math.max(0,Math.ceil(i*samples)-1)].toFixed(2);
     summary[k]=[value(.5),value(.95)];
   }
   const fps=1000*samples/measured.reduce((a,b)=>a+b.ms,0);
   return {summary,fps:+fps.toFixed(2),untilRest:Math.round(stopped),untilFull:Math.round(full),delta:transition,
     start:Math.round(trace[0]?.time||0),path:v.raster?measured.some(x=>x.tiled)?"workers":"cpu":"webgl",canvas:v.raster?[v.raster.canvas.width,v.raster.canvas.height]:[canvas.width,canvas.height],trace};
 },{name,action,samples});
 result.scenes[name]=data;
 const {summary:m}=data;console.log(name,data.fps,data.path,JSON.stringify(m),data.untilRest,"ms stop");
 await save();await snap(name);
 if(action==="run"&&name!=="inside")assert(data.delta>0,name+" did not move");
}
try{
 const t=performance.now();await p.goto(file+(file.includes("?")?"&":"?")+"test",{waitUntil:"domcontentloaded"});
 await p.waitForFunction(()=>!!window.studioStage?.bike&&!!window.studio?.bench);
 await settle();result.startup=Math.round(performance.now()-t);
 result.initial=await p.evaluate(async()=>{
   const r=studio.b.renderer,gl=r.getContext(),ext=gl.getExtension("WEBGL_debug_renderer_info");
   const times=[];for(let i=0;i<12;i++)times.push(await new Promise(requestAnimationFrame));
   const raf=times.slice(1).map((t,i)=>t-times[i]).sort((a,b)=>a-b)[5];
   return {title:document.title,version:r.info.render.frame,vertices:r.info.render.triangles,calls:r.info.render.calls,shadows:r.shadowMap.enabled,msaa:gl.getParameter(gl.SAMPLES),gpu:ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),raf};
 });
 console.log(result.startup,JSON.stringify(result.initial));await save();await snap("initial");
 for(const action of activities){
   if(action==="orbit")await profile(action,"orbit");
   if(action==="pedal")await profile(action,"run");
   if(action==="detail"){
     await click("整车零件");await click("定位变速微调旋钮");await settle();await profile(action,"orbit");
     await p.evaluate(()=>{studio.bench.resetSelection();studio.camera("whole")});await settle();
   }
   if(action==="ride"){
     await click("出库试骑");await settle();await profile(action,"run");await click("回到自由维修");await settle();
   }
   if(action==="parts"||action==="explode"){
     await click("多级分解");
     if(action==="parts"){await p.getByLabel("分解总成").selectOption("shift");await settle()}
     await profile(action,"spread");await click("退出多级分解");
   }
   if(action==="inside"){
     await click("零件内部");await p.waitForFunction(()=>studio.mode==="inside"&&!!studioStage.inside);await settle();
     if(await p.evaluate(()=>studio.running))await p.evaluate(()=>studio.toggle());
     await profile(action,"run");await click("回到自由维修");
   }
   if(action==="design")await design();
   if(action==="switch"){
     const times=[];
     for(const family of ["公路车","硬尾山地车","软尾山地车"]){
       await p.evaluate(()=>{window.oldStudy=window.studioStage});
       const begin=performance.now();
       await p.getByLabel("选择车型").selectOption(family);
       await p.waitForFunction(()=>window.studioStage&&window.studioStage!==window.oldStudy&&!!window.studioStage.bike);
       await settle();await p.evaluate(()=>{delete window.oldStudy});times.push(Math.round(performance.now()-begin));
     }
     result.switches=times;console.log(action,times);
   }
 }
 await save();assert.deepEqual(errors,[]);
}catch(e){console.log(errors.slice(0,4));await save();await snap("failure").catch(()=>{});throw e}finally{await b.close()}

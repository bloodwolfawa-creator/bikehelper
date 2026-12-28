// Exercise real pointer and display lifecycles on the shipped single file.
// Each mode owns a separate browser. No cross-origin isolation is required.
import assert from "node:assert/strict";
import {chromium} from "playwright-core";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
const option=name=>process.argv.includes("--"+name);
const soft=option("software")||option("serial");
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||"msedge",
  headless:true,args:soft?["--enable-unsafe-swiftshader","--use-angle=swiftshader"]:[]});
const url=process.env.BIKE_URL||pathToFileURL(resolve(process.env.BIKE_LAB_FILE||"dist-preview/BikeHelper-V5.html")).href;
const p=await browser.newPage({viewport:{width:1366,height:820},offline:!process.env.BIKE_URL});
p.setDefaultTimeout(45000);
const errors=[];
p.on("pageerror",e=>errors.push(e.message));
p.on("console",m=>{if(m.type()==="error"&&/shader error|WebGLProgram|invalid operation|context lost/i.test(m.text()))errors.push(m.text().slice(0,230))});
if(option("serial"))await p.addInitScript(()=>{window.Worker=class {constructor(){throw Error("No workers")}}});
if(option("compat"))await p.addInitScript(()=>{window.WebAssembly=undefined});
const button=name=>p.getByRole("button",{name,exact:true});
const idle=()=>p.waitForFunction(()=>{
  const v=window.studioStage;
  return v?.presented&&!v.frame&&!v.dirty&&!v.waiting&&!v.queued&&!v.settle&&!studio.running&&v.node.isConnected;
});
const click=async n=>{await button(n).click();await idle()};
const matrices=async()=>assert.equal(await p.evaluate(()=>{
  const v=studioStage;
  let n=0;
  v.scene.traverseVisible(o=>{
    if(!o.parent||!o.matrixWorldAutoUpdate)return;
    const a=o.matrix.clone();
    if(o.matrixAutoUpdate)a.compose(o.position,o.quaternion,o.scale);
    a.premultiply(o.parent.matrixWorld);
    const dst=o.matrixWorld.elements;
    if(a.elements.some((q,i)=>!Number.isFinite(q+dst[i])||Math.abs(q-dst[i])>1e-8))n++;
    if(o.isInstancedMesh&&o.count>o.instanceMatrix.count)n++;
  });
  return n;
}),0,"Stale visible transform or instance overflow");
const begin=async(name,delta=1)=>{
  const el=p.getByRole("slider",{name,exact:true});
  await el.scrollIntoViewIfNeeded();
  const a=await el.evaluate(e=>{
    const b=e.getBoundingClientRect(),q=(+e.value-e.min)/(e.max-e.min);
    return {x:b.left+9+q*(b.width-18),y:b.top+b.height/2,sign:q>.63?-1:1};
  });
  await p.mouse.move(a.x,a.y);await p.mouse.down();
  await p.mouse.move(a.x+delta*a.sign*31,a.y,{steps:5});
  await p.waitForFunction(()=>studio.temporary&&studioStage.fit?.root.visible&&!studioStage.bike.root.visible);
};
const log=async()=>p.evaluate(()=>({bb:studio.drawing.bb,n:studio.history.length,stored:studio.data.draft.bb,
  canvas:document.querySelectorAll("canvas").length,stage:lab.canvas===window.screenNode&&lab.renderer===window.sameRenderer,
  full:studioStage.bike.d===studio.drawing&&!studioStage.fit?.root.visible&&studioStage.bike.root.visible,
  software:lab.softwareDisplay}));
try{
  await p.goto(url+(url.includes("?")?"&":"?")+"test");
  await idle();
  await p.evaluate(()=>{window.screenNode=lab.canvas;window.sameRenderer=lab.renderer});
  const initial=await log();
  if(soft)assert(initial.software);
  if(option("compat"))assert(!initial.software);
  assert(initial.full&&initial.stage&&initial.canvas===1);
  await matrices();
  const presented=await p.evaluate(()=>studioStage.presented);
  await p.waitForTimeout(245);
  assert.equal(await p.evaluate(()=>studioStage.presented),presented,"idle self repaint");
  await p.evaluate(()=>studio.toggle());
  await p.waitForFunction(n=>studioStage.presented>n+7&&studio.turns>.015,presented);
  const layers=await p.evaluate(()=>({tiled:studioStage.raster?.tiled,tri:studioStage.raster?.triangles??lab.renderer.info.render.triangles}));
  if(option("serial"))assert.equal(layers.tiled,false);
  assert(layers.tri>1500);
  await p.evaluate(()=>studio.toggle());await idle();await matrices();
  await click("自由设计");
  const home=await log();
  await begin("五通高度");
  let mid=await log();
  assert.notEqual(mid.bb,home.bb);assert.equal(mid.stored,home.bb);assert.equal(mid.n,home.n);
  await matrices();
  // Release outside both the rail and the slider. Native pointer capture
  // must commit the last sample exactly once.
  await p.mouse.move(570,490,{steps:4});
  await p.mouse.up();await idle();
  const changed=await log();
  assert.notEqual(changed.bb,home.bb);assert.equal(changed.bb,changed.stored);
  assert.equal(changed.n,home.n+1);assert(changed.full);await matrices();
  await click("撤销设计");assert.deepEqual(await log(),home);
  await click("重做设计");assert.deepEqual(await log(),changed);
  await click("撤销设计");
  // Every design group uses the same transaction, including rounded steps.
  for(const [zone,field] of [["车架","五通高度"],["轮组","辐条数"],["传动","牙盘"],["悬架","摇臂长度"],["操控","车把宽度"],["装载","货架净高"]]){
    await p.locator(".ds-groups").getByRole("button",{name:zone,exact:true}).click();await idle();
    if(zone==="装载")await click("后叉支撑");
    const saved=await p.evaluate(()=>[JSON.stringify(studio.data.draft),studio.history.length]);
    await begin(field);
    await idle();await matrices();
    assert.equal(await p.evaluate(()=>studio.data.draft===studio.drawing),false);
    if(zone==="操控")await p.evaluate(()=>window.dispatchEvent(new Event("blur")));
    else await p.evaluate(()=>window.dispatchEvent(new PointerEvent("pointercancel",{pointerId:1,pointerType:"mouse",isPrimary:true})));
    await p.mouse.up();await idle();
    assert.deepEqual(await p.evaluate(()=>[JSON.stringify(studio.drawing),studio.history.length]),saved,zone);
    assert((await log()).full);await matrices();
  }
  await click("撤销设计");
  await click("回到自由维修");
  await p.setViewportSize({width:1030,height:729});await idle();await matrices();
  for(const label of ["公路车","硬尾山地车","软尾山地车"]){
    await p.evaluate(()=>{window.old=window.studioStage});
    await p.getByLabel("选择车型").selectOption({label});
    await p.waitForFunction(()=>window.studioStage&&studioStage!==window.old&&window.old.close);
    await idle();const detail=await log();
    assert(detail.full&&detail.stage&&detail.canvas===1);await matrices();
    await p.evaluate(()=>{delete window.old});
  }
  assert.equal((await log()).bb,home.bb);
  await p.reload();await idle();await matrices();assert.equal((await log()).bb,home.bb);
  assert.deepEqual(errors,[]);
  console.log("Display OK",process.argv.slice(2),layers);
}catch(e){
  console.log(errors.slice(0,4),await log().catch(()=>null));
  throw e;
}finally{await browser.close()}

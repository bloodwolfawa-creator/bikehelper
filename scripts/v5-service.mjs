import assert from "node:assert/strict";
import {garage} from "./garage-harness.mjs";
const {browser,p,errors,button,click,shot,settle,work,goto,take,contact,stroke}=await garage("service-shots");
async function touch(id,k,t="手",dir=1,tip=false){
  const old=await work();
  const grab=button("拿取"+t);
  if(process.argv.includes("--bare")&&k==="tap"&&t!=="手"){
    const r=await grab.boundingBox();
    const [x,y]=await contact(id).evaluate(el=>{const a=el.parentElement.getBoundingClientRect();return [a.x+Number(el.dataset.anchorX),a.y+Number(el.dataset.anchorY)]});
    await p.mouse.move(r.x+r.width/2,r.y+r.height/2);await p.mouse.down();
    await p.mouse.move(x,y,{steps:8});await p.mouse.up();await settle();
  }else{
    if(await grab.getAttribute("aria-pressed")!=="true")await take(t);
    await stroke(id,k,dir,tip);
  }
  const fresh=await work();
  assert(fresh.counter>old.counter,id+" "+k+" "+JSON.stringify(fresh.message));
  return fresh;
}
const patrol=process.argv.includes("--patrol");
const oldWheel=process.argv.includes("--thread"),extra=process.argv.includes("--spacer")||patrol;
const inspect=async name=>{
  await click(name);await p.waitForFunction(()=>!document.querySelector(".pt-controls [role=status] span").textContent.includes("…"));
};
const run=async(...moves)=>{for(const args of moves)await touch(...args)};
try{
  if(process.argv.includes("--mobile"))await p.setViewportSize({width:390,height:844});
  await goto();await shot("00-reception");
  if(patrol){
    await p.getByRole("button",{name:/^押后接车/}).click();
    await click("接车换轮前一晚");await inspect("推摇轮轴");
    await click("拿工具维修");await click("维修换轮后整组晃");
    assert.equal(await work(),undefined);
    const parts=()=>p.evaluate(()=>[...lab.fittedWorld].filter(([id])=>id.startsWith("cassette")).map(([,m])=>m.elements[14]));
    const base=await parts();assert(base.length>0,"no cassette on stand");
    const pins=()=>p.evaluate(()=>{
      const meshes=lab.body.items.map(i=>i.unit).filter(i=>i.mesh.isInstancedMesh&&/^chain_(1x|12s)$/.test(i.id));
      const pin=meshes[3].mesh;
      return Array.from({length:pin.count},(_,i)=>pin.instanceMatrix.array[16*i+14]);
    });
    const initial=await pins();
    const r=await button("摇飞轮").boundingBox();
    await p.mouse.move(r.x+r.width/2,r.y+r.height/2);await p.mouse.down();
    await p.mouse.move(r.x+r.width/2+85,r.y+r.height/2,{steps:7});await settle();
    const moved=(await parts()).map((pos,i)=>pos-base[i]);
    const travel=Math.max(...moved),offsets=(await pins()).map((v,i)=>v-initial[i]);
    const mm=2*.758/622;
    assert(travel>mm*.75&&travel<mm*1.5,"stack clearance "+travel/mm+" mm");
    assert(moved.every(delta=>Math.abs(delta-travel)<1e-6),"disconnected sprockets");
    assert(Math.abs(Math.max(...offsets)-travel)<1e-6,"engaged chain didn't follow sprockets");
    assert(Math.abs(Math.min(...offsets))<1e-6,"chainring side was pulled off");
    await shot("loose-stack");await p.mouse.up();
    await p.waitForFunction(()=>service.call.tested.has("stack"));
    assert.deepEqual(await parts(),base);
    assert.deepEqual(await pins(),initial);
    await click("拿工具维修");await click("维修换轮后整组晃");await settle();
  }else{
  await p.getByRole("button",{name:/^全部维修/}).click();await shot("01-cases");if(oldWheel||extra)await click(oldWheel?"接单辨认旧式飞轮":"接单换轮后整组晃");
  else {await click("关闭项目");await p.getByRole("button",{name:/^拆装飞轮/}).click()}}await settle();await shot("02-axle");
  if(process.argv.includes("--bare"))await click("操作引导");
  await touch("shifter","down");
  if(oldWheel)await touch("lever","up");else{
  const wrong=await touch("axle","ccw");assert.equal(wrong.v.step,1);
  await touch("axle","ccw","内六角");await shot("03-loose");
  await touch("axle","right")}
  await run(["cage","left"],["wheel","down"],["caliper","tap","运输垫块"]);
  if(oldWheel)await run(["nut","ccw"],["skewer","left"]);
  await shot("04-identify");
  await touch("sprocket","ccw");
  if(oldWheel){
    await run(["ring","tap","旋飞套筒"],["skewer","right"],["ring","ccw","活动扳手"]);
    await shot("05-retainer");await run(["nut","ccw"],["ring","ccw"]);
  }
  else{
  const bad=await touch("ring","tap","旋飞套筒");assert.equal(bad.v.step,7);
  await touch("ring","tap","锁环套筒");
  const spin=await touch("ring","ccw","活动扳手");assert.equal(spin.v.step,8);
  await shot("05-free");
  const held=await touch("sprocket","tap","链鞭");assert.equal(held.tool,"hand");
  await take("活动扳手");await settle();await shot("06-whip");await touch("ring","ccw","活动扳手");await shot("07-stack");}
  for(let i=0;i<(oldWheel?1:5);i++)await touch("outer","right");
  await shot("08-tray");if(oldWheel)await touch("threads","tap","指定润滑剂");if(!oldWheel){await touch("tray0","tap");assert.equal((await work()).v.selected??0,0);}
  for(let i=oldWheel?0:extra?5:4;i>=0;i--){
    const pick=await touch("tray"+i,"tap");
    if(i===4){
      await shot("09-spline");
      const wrong=await touch("loose","turn","手",-1);
      assert(wrong.v.key>pick.v.key&&wrong.v.out===pick.v.out&&wrong.message.kind==="wrong");
      await click("撤回一步");await settle();
      await stroke("loose","turn",1,false,.36);
      const part=await work();
      assert(part.v.key>0&&part.v.key<pick.v.key&&part.v.out===pick.v.out,"a short turn should retain its angle");
    }
    if(pick.v.key){
      const aligned=await touch("loose","turn","手",pick.v.key);
      assert.equal(aligned.v.key,0);
      if(i===4)await shot("09-aligned");
    }
    await touch("loose",i?"left":"cw");
  }
  if(oldWheel)await run(["ring","tap"],["sprocket","cw","链鞭"]);
  else await run(["ring","tap","锁环套筒"],["ring","cw","扭力扳手"]);
  await run(["sprocket","rock"],["sprocket","spin"],...oldWheel?[["skewer","right"],["nut","cw"]]:[],
    ["caliper","right"],["wheel","up"],...oldWheel?[["axle","cw"],["lever","down"]]:[["axle","left"],["axle","cw","扭力扳手"]],["wheel","rock"],["wheel","spin"],["brake","down"],["shifter","up"]);
  assert((await work()).done);
  await shot("10-why");await click((await work()).job.why[2]);assert(!(await work()).answered);
  await click((await work()).job.why[1]);
  if(patrol){
    await click("带回整车复查");assert(!await p.evaluate(()=>service.call.ready));
    await inspect("摇飞轮");assert(await p.evaluate(()=>service.call.ready));
    assert.match(await p.locator(".pt-controls [role=status] span").innerText(),/未见相对移动/);
    await click("交接判断");await click("交回领队复核");await click("回到车库");
    console.log("Intake, measured stack movement, spacer, check after repair and handoff OK");
  }else{
  await click("试骑验证");
  await click("开始试骑");await p.waitForFunction(()=>lab.f.x>1);await click("返回维修现场");await click("回到车库");
  await click("结构与调校");await button("分解整车").waitFor();await settle();await shot("11-structure");
  await click("试骑");await button("开始试骑").waitFor();await click("车库");await p.getByRole("button",{name:/^全部维修/}).click();await settle();
  }
  assert.equal(await p.evaluate(k=>service.results.has(k),oldWheel?"thread":extra?"spacer":"hg"),true);
  assert.deepEqual(errors,[]);console.log("Cassette, incorrect tool, freewheel, spacer order, torque, axle, brake, test, shared shell OK");
}catch(e){await shot("failure");console.log(errors,(await work())?.v,(await work())?.message);throw e}finally{await browser.close()}

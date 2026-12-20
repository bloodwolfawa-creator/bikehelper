import assert from "node:assert/strict";
import {garage} from "./garage-harness.mjs";
const {browser,p,errors,button,click,shot,settle,work,goto,take,stroke,operate,path,phone,params,bare,patrol,tickets}=await garage("repair-shots");
const names={reach:"下止点够不着",thorn:"补完又漏气",tape:"轮圈侧的小孔",pinch:"压坑后双孔",cut:"胎侧鼓起",
  leak:"刹把一直往里走",airHigh:"路面震得手麻",airLow:"胎压低还是慢漏",lock:"前叉突然很硬",rearAir:"后胆容易到底",rearLock:"后轮发跳",rearSlow:"车尾越压越低",
  sag:"下沉太深",pack:"连续冲击越压越低",true:"轮圈左右摆",spoke:"断辐后偏摆",pawl:"起步空踩",link:"链条每周弹一下",strap:"驮包带拍轮",
  play:"刹车点头咔嗒",bind:"车把不肯回正",loose:"脚下横向晃动",
  index:"升档迟疑",gap:"大飞顶导轮",hanger:"越调越偏",high:"回不到最小片",low:"大飞前停住",cable:"指拨动了车不换挡",
  axle:"装轮后一直蹭",center:"单侧持续摩擦",rotor:"一圈只响一次",keeper:"制动片异响"};
async function run(id){
  if(tickets){
    await click("拿工具进车库");await settle();id=(await work()).job.id;
  }else if(!patrol){
    await p.getByRole("button",{name:/^全部维修/}).click();
    await click("接单"+names[id]);await settle();
  }else{
    await click("拿工具维修");await click("维修"+names[id]);await settle();
  }
  if(bare&&await button("操作引导").getAttribute("aria-pressed")==="true")await click("操作引导");
  const w=await work();
  if(id==="reach"){
    await shot("post-pedal");
    await path(["crank","spin"],["seat","tap","量规"]);
    await take("内六角");await shot("post-tight");await operate("clamp","ccw","内六角");
    assert((await work()).v.open);await shot("post-open");
    for(let i=0;i<3&&(await work()).v.height>722;i++)await operate("seat","down");
    assert((await work()).v.height<=722);
    await operate("nose","tap");await take("扭力扳手");await shot("post-low");
    await path(["clamp","cw","扭力扳手"],["seat","rock"],["crank","spin"]);await shot("post-done");
  }
  if(w.v.regulate){
    await operate("valve","tap","打气筒");
    for(let i=0;i<2;i++)await operate(id==="airHigh"?"release":"pump",id==="airHigh"?"press":"pump","打气筒");
    await path(["valve","right"],["tread","spin"],["valve","tap","打气筒"]);
  }else if(w.job.station==="tube"){
    await operate("tread","spin");
    if(id==="cut")await path(["injury","tap","量规"],["tag","down"]);
    else{
      await path(["valve","press"],["bead","down"],["bead","up","撬胎棒"],["tube","right"],["valve","pump","打气筒"]);
      if(id==="thorn"){
        await shot("tube");
        await path(["valve","tap","备用内胎"],["tube","left"],["bead","down"],["valve","pump","打气筒"]);
        assert.equal((await work()).v.again,1);await operate("valve","pump","打气筒");
      }
      await operate("sector"+({thorn:1,tape:3,pinch:0}[id]),"scrub","检胎布");
      if(id==="thorn")await operate("injury","right","尖嘴钳");
      if(id==="tape")await operate("injury","tap","衬带");
      if(id==="pinch")await operate("valve","tap","备用内胎");
      else await path(["hole","scrub","检胎布"],["hole","press","补片"]);
      await path(["tube","left"],["bead","down"],["valve","pump","打气筒"],["tread","spin"]);
    }
  }
  if(w.job.station==="fork"||w.job.station==="shock"){
    if(w.v.lock)await operate("lock","tap");
    const sag=async()=>path(["seal","down"],["crown","down"],["scale","tap","量规"]);
    await sag();
    if(id==="sag"||id==="rearAir"){
      await operate("air","tap","高压气筒");await shot(id);
      await path(["pump","plunge","高压气筒"],["pump","plunge","高压气筒"],["air","up"]);await sag();
    }else if(!w.v.lock)await path(["crown","pump"],["dial","turn","手",-1],["dial","turn","手",-1]);
    await path(["crown","pump"],["crown","pump"]);
  }
  if(w.job.station==="rim"){
    await path(["rim","spin"],["spoke","rock"]);
    if(id==="spoke")await operate("tag","down");
    else{
      await operate("gauge","tap","量规");await shot("spoke");
      for(let i=0;i<Math.abs(w.v.runout);i++){
        await operate(i%2?"right":"left","turn","辐条扳手",(i%2?-1:1)*Math.sign(w.v.runout));
      }
      await path(["gauge","tap","量规"],["rim","spin"]);
    }
  }
  if(id==="pawl"){
    await path(["hub","cw"],["hub","ccw"],["end","right"],["hub","right"]);
    await shot("hub");await path(["pawl","press"],["pawl","scrub","清洁布"],["hub","tap","备件"],["pawl","tap","指定润滑剂"],
      ["hub","left"],["end","left"],["hub","cw"],["hub","ccw"]);
  }
  if(id==="link"){
    await path(["pulley","spin"],["link","rock"],["link","left","魔术扣钳"],["spare","tap","新扣"]);
    await shot("link");await path(["spare","spin"],["link","down"],["link","right","魔术扣钳"],["link","rock"],["pulley","spin"]);
  }
  if(id==="strap"){
    await shot("strap");await path(["bag","rock"],["hook","up"],["end","up"],["loop","tap","束带"],["bag","down"],["bag","rock"],["wheel","spin"]);
  }
  if(w.job.station==="headset"||w.job.station==="crank"){
    const head=id!=="loose";
    await path(["arm","rock"],["motion","spin"],["bolt0","ccw","内六角"],["bolt1","ccw","内六角"]);
    if(!head)await operate("pin","up");
    await shot(id);
    const displacement=head?-w.v.preload:w.v.loose;
    for(let i=0;i<Math.abs(displacement);i++)await operate("cap","turn",head?"内六角":"预紧盖工具",Math.sign(displacement));
    if(head)await stroke("align","right");
    else await operate("pin","down");
    if(head&&(await work()).v.step===4){await take("手");await stroke("align","right")}
    await operate("bolt0","cw","扭力扳手");
    await operate("bolt0","cw","扭力扳手");assert.equal((await work()).v.tight0,1);
    await path(["bolt1","cw","扭力扳手"],["bolt0","cw","扭力扳手"],["bolt1","cw","扭力扳手"],["arm","rock"],["motion","spin"]);
  }
  if(w.job.station==="shift"){
    await path(["paddle","down"],["gauge","tap","量规"]);
    if(id==="hanger")await operate("tag","down");
    else{
      if(id==="index")await shot("shift");
      if(id==="cable")await path(["clamp","ccw","内六角"],["cable","right","调线钳"],["clamp","cw","扭力扳手"]);
      else for(let i=0;i<Math.abs(w.v[id]);i++)await operate(({index:"barrel",gap:"B",low:"L",high:"H"})[id],"turn",id==="index"?"手":"螺丝刀",id==="index"?Math.sign(w.v.index):id==="gap"?1:-1);
      await path(["paddle","down"],["paddle","up"]);
    }
  }
  if(id==="leak"){
    await path(["lever","press"],["joint","tap","清洁布"],["tag","down"],["unit","tap"],["lever","press"],["joint","tap","清洁布"]);
  }else if(w.job.station==="disc"){
    await path(["disk","spin"],["axle","rock"]);
    if(id==="rotor")await path(["warp","tap","量规"],["tag","down"]);
    else{
      if(id==="axle")await path(["axle","ccw","内六角"],["axle","up"],["axle","cw","扭力扳手"],["axle","rock"]);
      if(id==="keeper")await path(["keeper","rock"],["keeper","tap","保险销"],["keeper","rock"]);
      if(id==="center"){
        await path(["mount0","ccw","内六角"],["mount1","ccw","内六角"]);await shot("center");
        await path(["brake","down"],["mount0","cw","扭力扳手"],["mount1","cw","扭力扳手"]);
      }
      await path(["brake","down"],["disk","spin"]);
    }
  }
  assert.equal((await work()).done,true,id);
  await click(w.job.why[1]);await click(tickets?"带回报修单验收":patrol?"带回整车复查":"回到车库");
  assert(await p.evaluate(id=>service.results.has(id),id));
  console.log(id,"passed");
}
const snapshot=()=>p.evaluate(()=>JSON.stringify([lab.history.length,lab.cursor,lab.s,lab.f,lab.config.tune]));
async function repairTickets(){
  const only=params.filter(a=>/^\d+$/.test(a)).map(Number);
  const wait=fn=>p.waitForFunction(fn,null,{timeout:25000});
  const passed=[];
  for(const bike of ["硬尾山地车","软尾山地车"]){
    if(bike.startsWith("软")){
      await p.getByRole("combobox",{name:"选择车型"}).selectOption({label:bike});
      await wait(()=>window.lab?.s.soft&&lab.history.length);
    }
    const before=await snapshot();
    await click("诊断");await wait(()=>window.practice?.list.length);
    const orders=await p.evaluate(()=>practice.list.filter(o=>o.id<17||o.goal==="height"));
    for(const o of orders){
      if(passed.includes(o.id)||only.length&&!only.includes(o.id))continue;
      await p.getByRole("combobox",{name:"选择报修单"}).selectOption(String(o.id));
      console.log("Ticket",o.id,o.name);
      await click("复现并采样");await wait(()=>practice.before||practice.note);
      await click(o.choices[0]);
      for(let i=0;i<Math.max(1,o.keys.length);i++){
        await run();
        if(i<o.keys.length-1){
          const state=await p.evaluate(()=>[practice.run,practice.done,Object.keys(practice.edit).length]);
          assert.deepEqual(state,[undefined,false,i+1],"One subsystem must not clear two faults");
        }
      }
      await wait(()=>practice.done||!practice.run&&practice.note);
      const checked=await p.evaluate(()=>({after:practice.after,done:practice.done,note:practice.note}));
      assert(checked.after&&checked.done,JSON.stringify(checked));
      console.log("Verified",o.name,checked.after);
      passed.push(o.id);
    }
    await click("结束练习，恢复原车");
    assert.equal(await snapshot(),before,"diagnosis overwrote original bike");
    await click("车库");
  }
  assert.equal(passed.length,only.length||18);
  console.log("Verified "+passed.length+" tickets with tools and measured reruns");
}
async function checkCase(name,items,stop=false){
  const before=await snapshot();
  await p.getByRole("button",{name:/^押后接车/}).click();await click("接车"+name);await settle();
  const probe=async title=>{
    await click(title);
    await p.waitForFunction(()=>!document.querySelector(".pt-controls [role=status] span").textContent.includes("…"));
  };
  if(name==="大巴卸车"){
    await shot("patrol");await click("交接判断");await click("交回领队复核");
    assert(!await p.evaluate(()=>service.call.released));
    await click("拿工具维修");await click("维修装轮后一直蹭");
    assert.equal(await work(),undefined);
    await click("试骑");assert.equal(await snapshot(),before);
    await click("返回接车现场");await settle();
  }
  for(const [id,repeat,...criteria] of items){
    for(const title of criteria)await probe(title);
    if(name==="大巴卸车"&&id==="axle"){
      await click("检查记录");await shot("notes");await click("继续检查");
      await click("拿工具维修");await click("维修单侧持续摩擦");
      assert.equal(await work(),undefined);
    }
    await run(id);
    if(!stop){
      assert(!await p.evaluate(()=>service.call.ready));
      await probe(repeat);
    }
  }
  assert(await p.evaluate(()=>service.call.ready));
  if(stop){
    await click("交接判断");await click("交回领队复核");
    assert(!await p.evaluate(()=>service.call.released));
  }
  await click("交接判断");await click(stop?"停用并送修":"交回领队复核");
  await button("回到车库").waitFor();assert(await p.evaluate(()=>service.call.released));
  if(name==="大巴卸车"||stop)await shot("handoff-"+(stop?"stop":"ok"));
  await click("回到车库");await settle();
  assert.equal(await snapshot(),before,"garage leaky session "+name);
  console.log(name,"patrol passed");
}
async function fleet(){
  await click("试骑");await click("开始试骑");await p.waitForFunction(()=>lab.f.x>1.5);await click("暂停");
  await click("车库");await settle();
  const axle=["axle","拨后轮","拨后轮","推摇轮轴"],index=["index","拨后挡","转曲柄","拨后挡"],head=["play","推拉车头","捏刹把","推拉车头"];
  if(!params.includes("--short")||params.includes("--new")){
    await checkCase("借车集合",[["reach","试座高","转曲柄","试座高"]]);
    await checkCase("石阶尽头",[["rearSlow","压后胆","压后胆","压前叉"]]);
    await checkCase("长坡折返",[["lock","压前叉","压前叉","测胎压"]]);
    if(params.includes("--new"))return;
  }
  await checkCase("大巴卸车",[axle,index]);
  await checkCase("林道弯后",[["rotor",null,"拨后轮","推摇轮轴"]],true);
  await checkCase("补给点",[["thorn","测胎压","测胎压"],head]);
  if(params.includes("--short"))return;
  await checkCase("红灯起步",[["pawl","转曲柄","拨后轮","转曲柄"]]);
  await checkCase("雨后收队",[["link","转曲柄","拨后轮","转曲柄"]]);
  await checkCase("隧道口",[["center","拨后轮","拨后轮","推摇轮轴"]]);
  await checkCase("出谷碎石",[["pack","压前叉","压前叉","推拉车头"]]);
  await checkCase("坡顶集合",[["leak","捏刹把","捏刹把"]]);
  await checkCase("营地出发",[axle]);
  await checkCase("垭口前",[index]);
  await checkCase("广场集合",[head]);
  await checkCase("出发前复查",[["airLow","测胎压","测胎压"]]);
  assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem("bikehelper.patrol.v1")).length),15);
}
try{
  if(phone)await p.setViewportSize({width:390,height:844});
  await goto();await shot(phone?"garage-mobile":"garage");
  if(tickets)await repairTickets();
  else if(patrol)await fleet();
  else for(const id of Object.keys(names))if(!params.filter(a=>!a.startsWith("--")).length||params.includes(id))await run(id);
  assert.deepEqual(errors,[]);
}catch(e){await shot("failure");console.log(errors,(await work())?.v,(await work())?.message);throw e}finally{await browser.close()}

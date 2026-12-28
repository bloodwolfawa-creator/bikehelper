import assert from "node:assert/strict";
import {garage} from "./garage-harness.mjs";
const mobile=process.argv.includes("--mobile"),{p,browser,errors,button,click,shot,goto,settle}=await garage(mobile?"v6-headstock-phone":"v6-headstock","free");
p.setDefaultTimeout(25000);
const wait=async()=>{await settle();await settle()};
const pick=async name=>{await click("整车零件");await click("定位"+name);await settle()};
const tick=async name=>{await click(name);await settle()};
const family=async name=>{
  await p.getByRole("combobox",{name:"选择车型"}).selectOption({label:name});
  await p.waitForFunction(name=>window.studio?.mode==="free"&&studio.b.config.plan.family===name,name);
  await wait();
};
const range=async(label,n)=>{
  await p.getByRole("slider",{name:label,exact:true}).evaluate((el,n)=>{
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(el,n);
    el.dispatchEvent(new Event("input",{bubbles:true}));
  },n);await settle();
};
const inside=async id=>{
  await pick(id);await tick("零件内部");await wait();
  if(await button("暂停剖视").isVisible())await tick("暂停剖视");
  await range("剖视时间",1500);await wait();
};
const labels=()=>p.locator(".ds-label").allTextContents();
async function view(name){
  await wait();await shot(name);
  const bad=await p.evaluate(()=>{
    const v=studioStage,s=studio,bad=[];
    if(!s.info.readings.every(([,v])=>Number.isFinite(Number(v))))bad.push(s.info.readings);
    for(const el of document.querySelectorAll(".ds-groups,.ds-panel,.ds-panel .gb-scroll,.ds-motion,.ds-stats,.ds-stage")){
      if(el.scrollWidth>el.clientWidth+2)bad.push(el.className);
    }
    v.inside.root.traverseVisible(o=>{if(!o.matrixWorld.elements.every(Number.isFinite))bad.push(o.name+" nonfinite")});
    const tags=[...document.querySelectorAll(".ds-label")].filter(e=>!e.hidden);
    if(tags.length<4)bad.push("only "+tags.length+" visible labels");
    return bad;
  });
  assert.deepEqual(bad,[]);
}
try{
  if(mobile)await p.setViewportSize({width:390,height:844});
  await goto();await p.waitForFunction(()=>window.studio?.mode==="free");
  for(const [i,name] of ["软尾山地车","公路车"].entries()){
    if(await p.evaluate(()=>studio.b.config.plan.family)!==name)await family(name);
    const r=await p.evaluate(()=>{
      const m=studioStage.bike,g=m.g;
      const s=g.top,c=g.crown,d=Math.hypot(s[0]-c[0],s[1]-c[1]);
      const point=(id,z=0)=>{
        const n=m.items.get(id),a=m.root.worldToLocal(n.localToWorld(n.position.clone().set(0,0,z)));
        const x=a.x-s[0],y=a.y-s[1];
        return [-x*Math.cos(g.head)+y*Math.sin(g.head),x*Math.sin(g.head)+y*Math.cos(g.head),a.z];
      };
      const checks=[];
      const expect=(p,v)=>p.forEach((a,j)=>{if(Math.abs(a-v[j])>.001)checks.push([p,v])});
      expect(point("upperRace"),[-3,0,0]);expect(point("lowerRace"),[-d+3.25,0,0]);
      expect(point("cap"),[64,0,0]);expect(point("capBolt",-25),[42.7,0,0]);
      for(const [j,q] of [-1,1].entries())expect(point("stemPinch"+j,-13.6),[48-q*7.7,-21.3,0]);
      const parts=new Set();
      m.items.get("fork").traverse(o=>{if(o.userData.inspect)parts.add(o.userData.inspect)});
      if(!parts.has("下冠座")||!parts.has("锥形舵管"))checks.push("missing fork parts");
      return {checks,plug:parts.has("膨胀套"),nut:parts.has("太阳花弹片")};
    });
    assert.deepEqual(r,{checks:[],plug:!!i,nut:!i});
    await inside(i?"下碗组轴承":"顶盖");await view(i?"05-plug":"01-stack");
    assert((await labels()).includes(i?"膨胀塞":"太阳花"));
    const readings=()=>p.evaluate(()=>studio.info.readings.map(v=>Number(v[1])));
    const home=await readings();assert(home[0]>0);
    await range("顶盖收紧量",0);assert.deepEqual(await readings(),home);
    await tick("把立已松开");assert.deepEqual(await readings(),[0,17,0,0]);
    await range("前叉轴向力",350);assert.deepEqual(await readings(),[0,17,0,350]);
    await tick("下冠座");await view(i?"06-lower":"02-lower");
    await range("前叉轴向力",-300);assert.deepEqual(await readings(),[0,17,300,0]);
    await range("顶盖收紧量",88);
    await tick("压紧环");await view(i?"07-ring":"03-ring");const locked=await readings();
    assert.equal(locked[2]-locked[3],300);
    await tick("把立已夹紧");await range("顶盖收紧量",0);assert.deepEqual(await readings(),locked);
    await range("剖面展开",100);await view(i?"08-open":"04-open");
    await tick("中轴 · 内圈转");await range("径向游隙",25);
    await tick("碗组 · 转向");assert.deepEqual(await readings(),home);
    await tick("回到自由维修");assert.equal(await p.evaluate(()=>studio.bench.s.head),1);
  }
  await inside("左脚踏");
  assert((await labels()).includes("外侧 17 颗"));
  await range("脚踏压力",680);await range("距曲柄外侧",54);await view("09-pedal");
  const load=()=>p.evaluate(()=>studio.info.readings.map(v=>Number(v[1])));
  assert.deepEqual(await load(),[340,340,36.7,31]);
  await range("距曲柄外侧",100);await range("剖面展开",100);await view("10-endcap");
  assert.deepEqual(await load(),[-120,800,68,31]);
  await tick("回到自由维修");
  for(const [id,tool,z] of [["rightCup","bb",0],["leftCup","bb",0],["leftPedal","wrench",3.36],["rightPedal","wrench",3.36],["preload","preload",0]]){
    await p.evaluate(([id,t])=>{const b=studio.bench;b.take(t);b.select(id,true)},[id,tool]);await wait();
    const pair=await p.evaluate(([id,z])=>{
      const v=studioStage,m=v.bike,n=m.items.get(id),h=v.tools.handle;
      const q=n.getWorldQuaternion(n.quaternion.clone()),r=h.getWorldQuaternion(n.quaternion.clone());
      const tip=h.getWorldPosition(n.position.clone());
      return [q.angleTo(r),n.worldToLocal(tip).distanceTo(n.position.clone().set(0,0,z))];
    },[id,z]);
    assert(Math.max(...pair)<.001,id+" misaligned "+pair);
    if(id==="rightPedal")await shot("11-spanner");
  }
  await p.evaluate(()=>{studio.bench.take("hand");studio.bench.resetSelection()});await wait();
  await tick("多级分解");await wait();
  for(const [id,level] of [["crank",2],["leftArm",3],["leftArm",4],["safetyPlate",4],["leftPedal",4],["preload",4]]){
    await p.evaluate(([id,l])=>studio.bench.exploded.focus(id,l),[id,level]);await wait();
    await shot(id+level);
  }
  assert.deepEqual(errors,[]);console.log("IS42/52, crown and compression ring, preload lock, captive and plug anchors OK",mobile);
}catch(e){await shot("failed");console.log(errors);throw e}finally{await browser.close()}

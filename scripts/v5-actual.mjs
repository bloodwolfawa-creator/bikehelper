import assert from "node:assert/strict";
import {garage} from "./garage-harness.mjs";
const mobile=process.argv.includes("--mobile"),{p,browser,errors,button,click,shot,goto,settle}=await garage(mobile?"v6-actual-phone":"v6-actual","free");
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
  await family("城市通勤车");await inside("前机械夹器");
  assert.deepEqual(await labels(),["拉线摇臂","滚珠斜坡","活动片","固定片"]);
  assert.equal(await p.evaluate(()=>studio.params.side),"front");
  await view("01-cable");
  await range("剖面展开",100);await view("02-cam");
  await range("固定片间隙",1.92);
  assert.equal(await p.evaluate(()=>studio.info.state),"行程用尽");
  await tick("后刹");assert.equal(await p.evaluate(()=>studio.params.side),"rear");
  await tick("回到自由维修");await family("软尾山地车");await inside("后液压夹器");
  assert.deepEqual(await labels(),["主缸","油路","活塞","来令片"]);
  await view("03-fluid");
  await range("剖面展开",100);await range("管路气泡",390);await view("03-open");
  assert.equal(await p.evaluate(()=>studio.info.state),"行程用尽");
  await tick("回到自由维修");
  await inside("叉肩与内管");
  assert.deepEqual(await labels(),["正气室","负气室","压缩阀","回弹活塞"]);
  await range("压缩幅度",120);await range("剖视时间",1900);await view("04-air");
  assert.equal(await p.evaluate(()=>studioStage.inside.root.getObjectByName("oneLowerCasting").position.y),120);
  await range("剖面展开",95);await range("剖视时间",2800);await view("05-fork");
  await tick("后胆");assert.deepEqual(await labels(),["正气室","负气室","主活塞与阀片","浮动活塞"]);
  await range("剖视时间",1100);await view("06-rear");
  await range("剖视时间",0);
  const travel=()=>p.evaluate(()=>{
    const y=key=>{const o=studioStage.inside.items.get(key);return o.localToWorld(o.position.clone().set(0,0,0)).y};
    return [y("rod"),y("shimStack"),y("sealHead"),y("floating"),y("damperBody")];
  });
  const atRest=await travel();
  await range("压缩幅度",67);await range("剖视时间",1900);await view("06-max");
  const [stem,shims,seal,ifp,barrel]=(await travel()).map((x,i)=>x-atRest[i]);
  assert.equal(stem,0);assert.equal(shims,0);assert(barrel>ifp&&ifp>0&&Math.abs(seal-barrel)<1e-5);
  await tick("回到自由维修");await family("公路车");await inside("前叉");
  assert.deepEqual(await labels(),["上碗轴承","下碗轴承","整体叉肩","贯通轴"]);
  await view("07-rigid");await range("剖面展开",90);
  await range("制动力",480);await range("轮轴载荷",620);await view("08-races");
  assert.equal(await p.getByRole("slider",{name:"初始表压"}).count(),0);
  await tick("回到自由维修");await family("城市通勤车");await inside("前叉");
  assert.equal((await labels()).at(-1),"快拆杆");
  await tick("回到自由维修");await family("硬尾山地车");
  await tick("配车");await tick("弹簧叉");
  if(await button("确认更换").isVisible())await tick("确认更换");
  await p.waitForFunction(()=>window.lab?.s?.coil||document.querySelector(".eq-choose button[aria-pressed=true]")&&[...document.querySelectorAll(".eq-choose button[aria-pressed=true]")].some(e=>e.textContent==="弹簧叉"));
  await tick("车库");await p.waitForFunction(()=>window.studio?.mode==="free");await wait();
  await inside("叉肩与内管");assert.equal((await labels())[0],"主弹簧");
  await range("弹簧预压",10);await range("压缩幅度",100);await range("剖视时间",450);await view("09-coil");
  await range("剖视时间",1900);await view("10-bottom");
  await tick("回到自由维修");
  assert.deepEqual(errors,[]);console.log("Caliper drive, cam travel, fork, shock and headset sections OK",mobile);
}catch(e){await shot("failed");console.log(errors);throw e}finally{await browser.close()}

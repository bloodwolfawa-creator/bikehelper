import assert from "node:assert/strict";
import {garage} from "./garage-harness.mjs";
const mobile=process.argv.includes("--mobile"),{p,browser,errors,button,click,shot,goto,settle}=await garage(mobile?"v6-ratchet-phone":"v6-ratchet","free");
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
  await inside("塔基");await view("01-ratchet");
  assert.deepEqual(await labels(),["棘爪","内齿圈","弹片","内轴"]);
  await tick("踩踏啮合");await range("输入扭矩",82);await view("02-drive");
  assert.equal(await p.evaluate(()=>studio.info.state),"承力啮合");
  await range("棘爪磨损",95);
  assert.equal(await p.evaluate(()=>studio.info.state),"失去啮合");
  await range("棘爪磨损",0);await range("剖面展开",100);await view("03-open");
  await tick("回到自由维修");await inside("前花鼓");
  assert.equal(await p.evaluate(()=>studio.params.outer),true);
  await range("径向载荷",1550);await view("04-hub-bearing");
  await tick("中轴 · 内圈转");await range("径向游隙",36);await range("等效游隙压减",2);
  await range("剖视时间",1200);await view("05-bb");
  await range("剖面展开",100);await view("06-seal");
  assert.equal(await p.evaluate(()=>studio.params.outer),false);
  await tick("回到自由维修");
  assert.deepEqual(errors,[]);console.log("Pawl contact, coasting, overload, cage and shaft motion OK",mobile);
}catch(e){await shot("failed");console.log(errors);throw e}finally{await browser.close()}

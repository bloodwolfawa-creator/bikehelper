import assert from "node:assert/strict";
import {garage} from "./garage-harness.mjs";

const {browser,p,errors,click,shot,settle,goto}=await garage("reference");
const reader=p.locator(".gb-reader");
const ids=reader.locator("[data-guide]");
const choose=id=>reader.locator('[data-guide="'+id+'"]').click();
const bicycle=()=>p.evaluate(()=>JSON.stringify([lab.config.plan,lab.config.fit,lab.config.tune,
  lab.history.length,state.getState().slotSelection]));
let current="",count=0,steps=0,previews=0;
const model=p.getByRole("combobox",{name:"选择车型"});
const inspect=async name=>{
  if(name){
    await click("关闭项目");
    await model.selectOption({label:name});
    await p.waitForFunction(()=>window.lab?.scope&&lab.body);
    await settle();
  }
  await click("检修手册");
  // Both sources define brake_failure. The safety pack owns that entry.
  await ids.nth(38).waitFor({state:"attached"});
  await p.evaluate(()=>{window.referenceBike=lab;window.referenceCanvas=lab.canvas});
};
try{
  await goto();await inspect();
  const before=await bicycle();
  const guides=await ids.evaluateAll(els=>els.map(el=>el.dataset.guide));
  assert.equal(new Set(guides).size,39);
  const city="repair.mechanical_disc_cable_centering";
  const double=["repair.front_derailleur_setup","repair.multispeed_chain_length_drop"];
  await choose(city);
  await reader.getByText(/保留原配置/).waitFor();
  assert.equal(await reader.locator(".gp").count(),0);
  await shot("garage-incompatible");
  await reader.getByRole("button",{name:/查看本车指南/}).click();
  await reader.locator(".gp").waitFor();
  assert.equal(await p.evaluate(()=>state.getState().guide),"repair.disc_brake_rub");
  await click("全部指南");assert.equal(await bicycle(),before);
  for(const [name,list] of [[null,guides.filter(id=>id!==city&&!double.includes(id))],["长途旅行车",double],["城市通勤车",[city]]]){
    if(name)await inspect(name);
    const saved=await bicycle();
    for(const id of list){
      current=id;await choose(id);
      const rows=reader.locator(".gp-steps button");
      await rows.first().waitFor({state:"attached"});
      const n=await rows.count();assert(n>0,id);
      for(let i=0;i<n;i++){
        const row=rows.nth(i);
        await row.click();assert.equal(await row.getAttribute("aria-current"),"step");
        assert.equal(await reader.locator(".gp-step h3").count(),1);
        const preview=await p.evaluate(id=>{
          const v=state.getState();
          if(lab!==window.referenceBike||lab.canvas!==window.referenceCanvas||
             document.querySelectorAll(".v5-stage canvas").length!==1||v.guide!==id||
             document.querySelector(".gb-commit")||!lab.camera.position.toArray().every(Number.isFinite))
            throw new Error("Guide left the current workstand "+id);
          return !!v.bench;
        },id);
        if(preview)previews++;
        steps++;
      }
      await click("全部指南");assert.equal(await bicycle(),saved,id);count++;
    }
    console.log(name||"默认车型",count,"guides,",steps,"steps,",previews,"demonstrations");
  }
  assert.equal(count,39);assert.equal(steps,231);assert(previews>0);
  current="原理";
  await click(current);
  const principles=reader.locator(".part-list button");
  assert.equal(await principles.count(),11);
  for(let i=0;i<11;i++){
    await principles.nth(i).click();
    const heading=await reader.locator("h2").textContent();
    await click("在模型上查看");await settle();
    if(await p.locator(".gb-precision").count())await click("退出精调");
    assert.equal(await reader.locator("h2").textContent(),heading);
    assert.equal(await principles.nth(i).getAttribute("aria-pressed"),"true");
  }
  current="专题";await click(current);
  const topics=reader.locator(".topic-card");
  assert.equal(await topics.count(),9);
  for(let i=0;i<9;i++){
    const title=await topics.nth(i).locator("strong").textContent();
    await topics.nth(i).click();await reader.locator(".back").waitFor();
    assert.equal(await reader.locator("h2").first().textContent(),title);
    await reader.locator(".back").click();
    assert.equal(await p.evaluate(()=>state.getState().filter),"");
  }
  current="检查表";await click(current);
  const menu=reader.getByLabel("检车场景");
  const options=await menu.locator("option").allTextContents();
  let checked=0;
  for(const label of options){
    await menu.selectOption({label});await settle();
    const items=reader.locator(".check,.bh-safety-item");
    await items.first().waitFor();
    checked+=await items.count();
    const targets=reader.locator(".check button,.bh-safety-item__actions button").filter({hasNotText:/打开流程/});
    for(let i=0;i<await targets.count();i++)await targets.nth(i).click();
  }
  console.log("11 principles, 9 topics,",options.length,"lists,",checked,"items");
  assert.equal(checked,53);assert.deepEqual(errors,[]);
} catch(e){
  console.error(current,count,steps,errors);
  await shot("reference-failure");throw e;
} finally{await browser.close()}

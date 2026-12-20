import assert from "node:assert/strict";
import {garage} from "./garage-harness.mjs";

const {browser,p,errors,button,click,shot,settle,goto}=await garage("workspace-fleet");
const selector=p.getByRole("combobox",{name:"选择车型"});
const check=async()=>assert.deepEqual(errors,[]);
const station=key=>p.locator('[data-station="'+key+'"]');
try{
  await goto();
  const models=(await selector.locator("option").allTextContents()).filter(n=>n!=="自由组车");
  assert.equal(models.length,8);
  for(const name of models){
    if(name!==await selector.inputValue()){
      await selector.selectOption({label:name});await p.waitForFunction(()=>window.lab?.scope&&lab.body);
    }
    await settle();
    const current=()=>p.evaluate(()=>JSON.stringify([lab.config.plan,lab.config.fit,lab.config.tune,lab.history.length,lab.f]));
    const before=await current();
    const setup=await p.evaluate(()=>[lab.s.rigid,lab.s.soft,lab.gear?.rings.length,lab.body.drivetrain.config,lab.s.coil]);
    const [rigid,soft,rings,drive,coil]=setup;
    await shot("fleet-"+name);
    if(rings>1){
      const from=await p.evaluate(()=>lab.gear.ring);
      await click("切换前盘");await p.waitForFunction(from=>lab.gear.ring!==from&&!lab.gear.shifting,from);
      await click("复位传动");
    }
    if(drive==="single_speed"){
      assert.equal(await button("换大飞").count(),0);
      assert.equal(await button("检查张紧器").count(),1);
    }
    await click("搜索零件与故障");const size=await p.locator(".gb-list button").count();assert(size>=65);
    await click("关闭项目");
    const parts=[];
    for(const key of ["cassette","shift","crank","headset","fork","disc","tube","rack","seat"]){
      await station(key).click();await settle();
      const display=await p.locator(".gb-part h2").innerText();
      parts.push(display);
      if(key==="fork"){
        assert.equal(await button("压前叉").count(),rigid?0:1,name);
        if(rigid||coil)assert.equal(await button("气压").count(),0,name);
        assert.equal(await button("动手调气叉").count(),rigid||coil?0:1,name);
        assert.equal(await button("动手调后胆").count(),soft?1:0,name);
      }
      if(key==="shift"&&drive==="single_speed")assert.equal(await button("动手调后拨").count(),0);
      if(key==="disc"){
        await click("数值辅助");await p.locator('.gb-precise-orbit[data-bench="hydraulic_disc"]').waitFor();
        await click("退出精调");
      }
      if(key!=="rack"){
        await click("单件");await settle();
        const count=await p.evaluate(()=>lab.body.items.filter(i=>i.unit.mesh.visible).length+lab.model.units.filter(u=>u.mesh.visible).length);
        assert(count>0,name+key+" empty part");
        if(count>4)console.log("Multi-root",name,key,count);
        await click("整车");
      }
      await click("关闭项目");await settle();
    }
    console.log(name,size,parts.join(" / "));
    assert.equal(await current(),before);
    await check();
  }
  await selector.selectOption({label:"单速街车"});await p.waitForFunction(()=>window.lab?.scope&&lab.body.drivetrain.config==="single_speed");
  const before=await p.evaluate(()=>JSON.stringify(lab.config.plan));
  await click("检修手册");await p.getByRole("button",{name:/后变速异响/}).click();
  await p.locator(".gb-reader [role=status]").waitFor();await shot("unavailable-steps");await click("关闭项目");
  assert.equal(await p.evaluate(()=>JSON.stringify(lab.config.plan)),before);
  await check();console.log("All eight configurations inspected with no implicit change to the bike.");
}catch(e){
  console.log(await selector.inputValue(),await p.evaluate(()=>[lab.selected,lab.gear?.ring]),errors);
  await shot("fleet-workspace-failure");throw e;
}finally{await browser.close()}

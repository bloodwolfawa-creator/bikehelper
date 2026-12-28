import assert from "node:assert/strict";
import {chromium} from "playwright-core";
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";
import {mkdir} from "node:fs/promises";
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||"msedge",headless:true});
const p=await browser.newPage({offline:true,viewport:{width:1366,height:820}});
const output=process.env.V5_SCREENSHOTS||"dist-preview/route-shots";
await mkdir(output,{recursive:true});
const errors=[],issues=[];
p.on("pageerror",e=>errors.push(e.message));
p.on("console",m=>{if(m.type()==="error")errors.push(m.text().slice(0,320))});
const file=pathToFileURL(resolve(process.env.BIKE_LAB_FILE||"dist-preview/BikeHelper-V5.html")).href;
const button=name=>p.getByRole("button",{name,exact:true});
const click=name=>button(name).click();
const shot=name=>p.screenshot({path:output+"/"+name+".png"});
const settle=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
const rect=()=>p.locator(".v5-stage canvas:visible").last().boundingBox();

p.setDefaultTimeout(17000);
const pick=(name,label)=>p.getByRole("combobox",{name,exact:true}).selectOption({label});
const camera=l=>pick("观察视角",l),scene=l=>pick("沿途风景",l);
const picture=async name=>{await settle();await p.waitForTimeout(160);await shot(name)};
try{
  await p.goto(file+"?test&workbench");await p.waitForFunction(()=>window.lab?.history.length);await click("试骑");
  await camera("第一视角");await picture("bumps");
  await click("山地碎石");await click("开始试骑");await p.waitForFunction(()=>lab.f.x>3);await click("暂停");await picture("gravel");
  await click("平直公路");await scene("雪山湖畔");await picture("lake");
  const data=()=>p.evaluate(()=>[lab.history.length,lab.f.x,lab.s.route,lab.f.turns]);
  const base=await data();
  await scene("海角灯塔");await picture("cape");
  await scene("樱花河堤");await picture("blossom");
  await camera("侧面");await picture("banks");
  await click("夕照");await camera("跟随");await picture("sunset");
  await click("晴昼");await camera("第一视角");
  assert.deepEqual(await data(),base);
  if(!process.argv.includes("--short")){
    await click("干路");await picture("rain");
    await click("湿路");await click("连续爬坡");await scene("云杉林道");await picture("uphill");
    await camera("侧面");await picture("woods");
    await scene("樱花河堤");await click("下坡滑行");await picture("bloom-hill");
    await camera("跟随");await click("开始试骑");
    await p.waitForFunction(()=>lab.f.x>36);await click("暂停");await picture("blossom-fast");
    await click("制动试验场");await camera("第一视角");await picture("test-track");
  }
  assert.deepEqual(errors,[]);console.log("Road materials and scenic changes OK");
}catch(e){console.log(errors);await shot("failure").catch(()=>{});throw e}finally{await browser.close()}

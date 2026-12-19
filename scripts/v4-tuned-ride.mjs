// Operate only through the shipped UI. Read the mounted model to distinguish
// physical response from labels, including the ordinary close / reload path.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { mkdir } from "node:fs/promises";

const url=pathToFileURL(resolve("dist-preview/BikeHelper-V5.html")).href+"?test&structure";
const dir=process.env.V4_SCREENSHOTS;
if(dir)await mkdir(dir,{recursive:true});
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||"msedge",headless:true,
  args:process.argv.includes("--native")?[]:["--enable-unsafe-swiftshader","--use-angle=swiftshader"]});
const ids=["hydraulic_disc","drivetrain_shift","headset_threadless","wheel_truing","rear_hub_freehub","bottom_bracket_crank","air_suspension_fork"];
const names=["碟刹","后拨","碗组","调圈","花鼓","中轴","前叉"];
try{
  for(const width of [1366,390]){
    const mobile=width===390;
    const page=await browser.newPage({viewport:{width,height:mobile?844:820},hasTouch:mobile,isMobile:mobile,offline:true});
    const errors=[];
    page.on("pageerror",e=>{errors.push(e.message);console.error(e)});
    page.on("console",m=>{if(m.type()==="error"&&/WebGL|shader/i.test(m.text()))errors.push(m.text())});
    page.on("request",r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
    page.setDefaultTimeout(12000);
    const button=name=>page.getByRole("button",{name,exact:true});
    const click=name=>mobile?button(name).tap():button(name).click();
    const slider=(name,n)=>page.getByRole("slider",{name,exact:true}).fill(String(n));
    const snap=async k=>{if(dir)await page.screenshot({path:dir+"/"+width+"-ride-"+k+".png"})};
    const tools=()=>click("踩踏与换挡");
    const close=()=>click("关闭面板");
    const next=async key=>{await click("更多");await page.locator('[data-to="'+key+'"]').click()};
    const bike=()=>page.waitForFunction(()=>window.i1?.motion&&!window.i1.busy&&!window.i1.error);
    const issues=()=>page.evaluate(()=>Object.keys(window.i1.motion.issues).sort());
    const desk=i=>page.locator('canvas[data-bench="'+ids[i]+'"][data-frame]').waitFor();
    const switchTo=async i=>{await page.locator(".tb-switch button").nth(i).click();await desk(i)};
    const tune=async i=>{await next("tuning");await desk(0);if(i)await switchTo(i)};
    const back=async i=>{await click(i===3?"去调圈":"调"+names[i]);await desk(i)};
    const ride=async (i,expected=[i],trial=false)=>{
      await click(trial?"应用并试骑":"回整车试骑");
      await page.waitForFunction(id=>window.i1?.rideBench===id&&window.i1.riding&&window.i1.body.drive.sample,ids[i]);
      await page.locator(".iv-ride").waitFor();
      assert.deepEqual(await issues(),expected.map(j=>ids[j]).sort());
      assert.deepEqual(errors,[]);
      assert.ok(await page.locator(".iv-panel").evaluate(el=>el.scrollWidth-el.clientWidth<=2));
    };
    const repair=async i=>{
      await back(i);await click("复位参数");await ride(i,[]);
      assert.equal(await page.locator(".iv-ride strong").innerText(),"调校正常");
      console.log(width,names[i],"restored");
      await close();
    };
    try{
      await page.goto(url);
      await bike();assert.deepEqual(await issues(),[]);
      await tune(1);
      await click("45T");
      await slider("拉线旋钮",1.5);
      await ride(1);
      assert.equal(await page.evaluate(()=>window.i1.body.drive.requestedTeeth),45);
      await click("试骑音效");
      assert.equal(await button("试骑音效").getAttribute("aria-pressed"),"true");
      await page.waitForFunction(()=>window.i1.body.drive.symptom.includes("跳链"));
      await snap(1);
      await page.getByLabel("飞轮齿位",{exact:true}).selectOption("24");
      await page.waitForFunction(()=>window.i1.body.drive.symptom==="换挡迟滞");
      await page.waitForFunction(()=>!window.i1.shifting&&window.i1.body.drive.requestedTeeth===24);
      await back(1);
      assert.equal(await page.locator("#quick-barrelTurns").inputValue(),"1.5");
      await click("微调回中");await ride(1,[]);
      await page.getByLabel("飞轮齿位",{exact:true}).selectOption("21");
      await page.waitForFunction(()=>!window.i1.shifting&&window.i1.body.drive.gearing.teeth===21);
      assert.equal(await page.evaluate(()=>window.i1.motion.symptom),"");
      await snap("fixed");await close();
      console.log(width,"skipping, delayed shift, re-indexing and normal shift passed");
      if(mobile)continue;

      await tune(0);await slider("卡钳偏移",.55);await slider("保持闸程",1);
      await ride(0);await page.waitForFunction(()=>window.i1.motion.symptom.includes("拖滞"));
      assert.equal(await page.evaluate(()=>window.i1.motion.pressure.rear),0);
      await slider("试捏后刹",100);
      await page.waitForFunction(()=>!window.i1.motion.brake.state.rear.axis.omega);
      await slider("试捏后刹",0);
      await page.waitForFunction(()=>Math.abs(window.i1.motion.brake.state.rear.axis.omega)>0);
      await snap(0);await repair(0);

      await tune(2);await click("松开双钉");await slider("顶盖预压",.05);await click("夹紧双钉");
      await ride(2);await page.waitForFunction(()=>Math.abs(window.i1.actual.angleDeg)>1);
      await snap(2);await repair(2);
      await tune(3);await slider("左侧圈数",1.5);await ride(3);
      await page.waitForFunction(()=>window.i1.motion.rolling.symptom==="后轮左右摆动"&&Math.cos(window.i1.motion.brake.state.rear.axis.angle)>.94);
      await snap(3);await repair(3);
      await tune(4);await slider("棘爪打滑",1);await ride(4);
      await page.waitForFunction(()=>window.i1.motion.rolling.symptom.includes("滑脱"));
      await snap(4);await repair(4);
      await tune(5);await slider("左臂贴合",.1);await ride(5);
      await page.waitForFunction(()=>window.i1.motion.rolling.symptom.includes("晃动"));
      await snap(5);await repair(5);
      await tune(6);await click("锁死前叉");await ride(6);await slider("试压前叉",60);
      await page.waitForFunction(()=>Math.abs(window.i1.actual.compressionMm-2.4)<.01);
      assert.ok(await page.evaluate(()=>{
        const b=window.i1,tyres=b.body.wheels.units.filter(u=>u.mesh.userData.role==="tyre");
        return tyres.length===2&&Math.abs(tyres[0].mesh.matrixWorld.elements[13]-tyres[1].mesh.matrixWorld.elements[13])<1e-7;
      }),"locked fork lifted a wheel under test load");
      await snap(6);await repair(6);

      await tune(1);await click("开始练习");await close();await bike();
      assert.deepEqual(await issues(),[]);
      await tune(1);await click("开始练习");await ride(1,[1],true);
      await back(1);await switchTo(6);await click("锁死前叉");await close();await bike();
      assert.deepEqual(await issues(),[ids[6],ids[1]]);
      await page.reload();await bike();
      assert.deepEqual(await issues(),[ids[6],ids[1]]);
      await tools();await back(1);await click("复位参数");await ride(1,[6]);await close();
      await next("utilities");await click("我的爱车");
      await page.getByLabel("车辆名称").fill("同配置新车");await click("保存为新车");
      await close();await bike();assert.deepEqual(await issues(),[]);
      await tune(1);await slider("拉线旋钮",1);await close();await bike();
      await next("utilities");await click("我的爱车");
      await page.getByLabel("车辆名称").fill("二号车");await click("保存为新车");
      await close();await bike();assert.deepEqual(await issues(),[]);
      await next("utilities");await click("我的爱车");
      await page.locator(".bh-garage-card").filter({hasText:"同配置新车"}).getByText("设为当前").click();
      await close();await bike();assert.deepEqual(await issues(),[ids[1]]);
      assert.deepEqual(errors,[]);
      console.log("practice, multi-fault, close, refresh, per-bike isolation passed");
    } catch(error){
      console.error(await page.evaluate(()=>({status:document.querySelector(".iv-ride")?.innerText,
        bench:window.state?.getState().bench,ride:window.i1?.rideBench,moving:window.i1?.riding,
        issues:window.i1?.motion?.issues,error:window.i1?.error})));
      await snap("failed");throw error;
    } finally{await page.close()}
  }
}finally{await browser.close()}

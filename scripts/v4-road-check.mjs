import { chromium } from "playwright-core";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
const native=process.argv.includes("--native");
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||"msedge",headless:true,
  args:native?[]:["--enable-unsafe-swiftshader","--use-angle=swiftshader"]});
const file=pathToFileURL(resolve("dist-preview/BikeHelper-V5.html")).href;
const dir=process.env.V4_SCREENSHOTS;
if(dir)await mkdir(dir,{recursive:true});
try{
  for(const width of [1366,390]){
    const mobile=width===390;
    const page=await browser.newPage({viewport:{width,height:mobile?844:820},hasTouch:mobile,isMobile:mobile,offline:true});
    const errors=[];
    page.on("pageerror",e=>{errors.push(e.message);console.error(e.stack?.slice(0,500))});
    page.on("console",m=>{if(m.type()==="error"){errors.push(m.text());console.error(m.text(),m.location())}});
    page.on("request",r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
    page.setDefaultTimeout(12000);
    const button=name=>page.getByRole("button",{name,exact:true});
    const click=name=>mobile?button(name).tap():button(name).click();
    const slider=(name,n)=>page.getByRole("slider",{name,exact:true}).fill(String(n));
    const snap=async k=>{if(dir)await page.screenshot({path:dir+"/"+width+"-road-"+k+".png"})};
    const close=()=>click("关闭面板");
    const next=async key=>{await click("更多");await page.locator('[data-to="'+key+'"]').click()};
    const ready=async (road=true)=>{
      await page.waitForFunction(road=>window.i1?.body&&!window.i1.busy&&!window.i1.error&&
        (window.i1.body.selection["bike.type"]==="road")===road&&window.i1.renderer.info.render.calls>0,road);
      assert.deepEqual(errors,[]);
    };
    try{
      await page.goto(file+"?test&structure");
      await ready(false);
      await snap("mtb");
      await click("公路车");await ready();
      await snap("bike");
      assert.ok(await page.evaluate(()=>{
        const b=window.i1;
        return b.body.drive.supported&&!b.motion.brake.status.front.gap&&!b.motion.brake.status.rear.gap;
      }));
      await click("踩踏与换挡");
      await click("演示踩踏");
      await click("看弯把");
      await snap("hoods");
      assert.equal(await page.evaluate(()=>window.i1.detail),"low");
      const gears=[34,30,27,24,21,19,17,15,14,13,12,11];
      const gear=page.getByLabel("飞轮齿位",{exact:true});
      const ring=page.getByLabel("前盘齿位",{exact:true});
      assert.deepEqual(await gear.locator("option").evaluateAll(os=>os.map(o=>Number(o.value))),gears);
      assert.deepEqual(await ring.locator("option").evaluateAll(os=>os.map(o=>Number(o.value))),[50,34]);
      const settled=(f,r)=>page.waitForFunction(([front,rear])=>{
        const b=window.i1,d=b.body.drive;
        return !b.shifting&&d.gearing.teeth===rear&&d.gearing.ring===front&&d.sample?.teeth===rear;
      },[f,r]);
      await slider("踏频",90);
      await gear.selectOption("17");
      await page.waitForFunction(()=>window.i1.shifting);
      await settled(50,17);
      await ring.selectOption("34");await settled(34,17);
      assert.match(await page.getByLabel("理论车速").innerText(),/23\.1/);
      await click("看牙盘");await snap("gears");
      await ring.selectOption("50");await settled(50,17);
      await click("看飞轮");await gear.selectOption("11");await settled(50,11);
      assert.match(await page.getByLabel("理论车速").innerText(),/52\.6/);
      await snap("cassette");
      await slider("后刹",1);
      await page.waitForFunction(()=>window.i1.motion.brake.state.rear.axis.omega===0);
      await slider("后刹",0);
      await page.waitForFunction(()=>window.i1.motion.brake.state.rear.axis.omega!==0);
      await click("停止踩踏并滑行");
      await page.waitForFunction(()=>window.i1.coasting);
      await click("停止滑行");await click("看全车");
      await slider("转向角度",28);
      await page.waitForFunction(()=>window.i1.actual.angleDeg===28);
      assert.equal(await page.getByLabel("气叉压缩",{exact:true}).count(),0);
      await click("回正");await close();
      await slider("分解进度",55);
      await page.waitForFunction(()=>window.i1.frame.progress===.55);
      await snap("exploded");await click("一键合拢");
      await page.waitForFunction(()=>window.i1.frame.progress===0);
      await click("找零件");
      await page.getByLabel("搜索零件").fill("弯把");
      await page.locator(".u2-results button").filter({hasText:"公路弯把"}).first().click();
      await page.waitForFunction(()=>window.i1.detail==="high"&&!window.i1.busy&&window.i1.selected==="handlebar_grips");
      await click("近看单件");await snap("bar");
      await click("返回整车");await ready();
      assert.deepEqual(errors,[]);
      console.log(width,"12s shift, chainrings, braking, steering, coast, disassembly and drop bar passed");

      const desk=i=>page.locator(".tb-switch button").nth(i);
      const enter=async i=>{
        await next("tuning");
        await desk(0).waitFor();
        assert.equal(await desk(6).isDisabled(),true);
        if(i)await desk(i).click();
        await page.locator("canvas[data-bench][data-frame]").waitFor();
      };
      await enter(1);
      assert.equal(await page.locator(".tb-gears button").count(),12);
      await click("34T");await slider("拉线旋钮",1.5);await snap("tune");
      await click("精细调校");
      await page.locator(".bh-dt-gears button").first().waitFor();
      assert.equal(await page.locator(".bh-dt-gears button").count(),12);
      assert.equal(await page.getByLabel("L 限位档位",{exact:true}).inputValue(),"11");
      await click("动手调");await click("回整车试骑");
      await ready();
      await page.waitForFunction(()=>window.i1.riding&&window.i1.body.drive.symptom.includes("跳链"));
      await snap("fault");await close();
      await click("山地车");await ready(false);
      assert.deepEqual(await page.evaluate(()=>window.i1.motion.issues),{});
      assert.equal(await page.evaluate(()=>window.i1.body.drive.gearing.ring),32);
      await click("公路车");await ready();
      assert.match(await page.evaluate(()=>window.i1.body.drive.fault),/微调/);
      await click("踩踏与换挡");await click("调后拨");await click("微调回中");await click("回整车试骑");
      await ready();await page.waitForFunction(()=>window.i1.riding);
      assert.equal(await page.evaluate(()=>window.i1.body.drive.fault),"");
      await close();
      console.log(width,"12-cog bench, skipping, model isolation and repair passed");
      if(!mobile){
        for(const [i,id,label,n] of [
          [0,"hydraulic_disc","卡钳偏移",.55],[2,"headset_threadless","顶盖预压",.05],
          [3,"wheel_truing","左侧圈数",1.5],[4,"rear_hub_freehub","棘爪打滑",.9],[5,"bottom_bracket_crank","左臂贴合",.1],
        ]){
          await enter(i);
          if(i===2)await click("松开双钉");
          await slider(label,n);
          if(i===2)await click("夹紧双钉");
          await snap("bench-"+i);
          await click("回整车试骑");await ready();
          await page.waitForFunction(id=>window.i1.riding&&window.i1.motion.issues[id]&&
            (id==="headset_threadless"?Math.abs(window.i1.actual.angleDeg)>1:window.i1.motion.symptom),id);
          await close();await enter(i);await click("复位参数");await close();await ready();
          assert.deepEqual(await page.evaluate(()=>window.i1.motion.issues),{});
        }
        await next("slots");await page.locator(".iv-road-kit button").first().waitFor();
        await page.locator(".iv-road-kit button").filter({hasText:"50 / 34T"}).click();
        await page.waitForFunction(()=>window.i1.selected==="crankset_2x"&&!window.i1.busy);
        await click("返回整车");
        await next("utilities");await click("齿比");
        assert.match(await page.locator(".bh-tools__lead").first().innerText(),/50\/34T.+700C/);
        const field=name=>page.locator("label.bh-calc-input").filter({has:page.getByText(name,{exact:true})}).locator("select");
        const cog=field("飞轮"),chainring=field("牙盘");
        await cog.selectOption("0");
        await page.getByText("大牙盘 + 最大飞轮",{exact:true}).waitFor();
        await chainring.selectOption("1");
        assert.equal(await page.getByText("大牙盘 + 最大飞轮",{exact:true}).count(),0);
        await cog.selectOption("11");
        await page.getByText("小牙盘 + 最小飞轮",{exact:true}).waitFor();
        await click("我的爱车");await page.getByLabel("车辆名称").fill("弯把样车");await click("保存为新车");
        await close();await ready();await page.reload();await ready();
        await click("山地车");await ready(false);await click("工具");await page.getByText("快速换件与定位",{exact:true}).click();
        await page.getByLabel("前叉",{exact:true}).selectOption("coil_fork_100mm");
        await page.waitForFunction(()=>window.i1.body.selection["slot.fork"]==="coil_fork_100mm"&&!window.i1.busy);
        await close();await click("公路车");await ready();
        await click("山地车");await ready(false);
        assert.equal(await page.evaluate(()=>window.i1.body.selection["slot.fork"]),"coil_fork_100mm");
        await next("utilities");await click("我的爱车");await click("恢复车型");await close();await ready();
        console.log("all six benches, gear tool, road profile reload and MTB return passed");
      }
      assert.deepEqual(errors,[]);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    } catch(err){
      await snap("failed");
      console.error(await page.evaluate(()=>({status:document.body.innerText.slice(0,450),model:window.i1?.body?.selection,issue:window.i1?.error})));
      throw err;
    }finally{await page.close()}
  }
}finally{await browser.close()}

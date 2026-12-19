import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { preview } from "vite";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { mkdir } from "node:fs/promises";

const file=process.env.V4_FILE;
const server=file?null:await preview({preview:{host:"127.0.0.1",port:0}});
const url=file?pathToFileURL(file).href:server.resolvedUrls.local[0];
const directory=process.env.V4_SCREENSHOTS;
let browser;
try{
  if(directory)await mkdir(directory,{recursive:true});
  browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||"msedge",headless:true,
    args:process.argv.includes("--native")?[]:["--enable-unsafe-swiftshader","--use-angle=swiftshader"]});
  const page=await browser.newPage({viewport:{width:1366,height:820}});
  page.setDefaultTimeout(45000);
  const errors=[];
  page.on("pageerror",err=>{errors.push(err.message);console.error(err)});
  page.on("console",m=>{if(m.type()==="error")errors.push(m.text())});
  const btn=name=>page.getByRole("button",{name,exact:typeof name==="string"});
  const click=name=>btn(name).click();
  const shot=async name=>directory&&page.screenshot({path:join(directory,name+".png")});
  const close=()=>click("关闭面板");
  const ready=()=>btn("分解整车").waitFor();
  try{
    const start=Date.now();
    await page.goto(url+"?test&structure");
    await ready();
    console.log("ready ms",Date.now()-start);
    await shot("desktop");
    for(const [width,height] of [[320,640],[390,844],[768,1024],[1024,768],[1366,820]]){
      await page.setViewportSize({width,height});
      await page.waitForFunction(w=>window.i1?.layout.viewport.width===w,width);
      const result=await page.evaluate(()=>{
        const r=document.querySelector("canvas").getBoundingClientRect();
        return {overflow:document.documentElement.scrollWidth-innerWidth,canvas:[r.width,r.height]};
      });
      console.log(width,result);
      assert.ok(result.overflow<=1&&result.canvas[1]>160);
      if(width===390)await shot("phone");
    }
    await click("全屏鉴赏");await click("退出鉴赏");
    await page.waitForFunction(()=>!document.fullscreenElement);
    await click("全屏鉴赏");await click("工具");
    await page.waitForFunction(()=>!document.fullscreenElement);
    await close();
    await click("切换标注");
    await page.locator(".iv-labels span").first().waitFor();
    await shot("labels");
    await click("自由观察");
    await page.getByLabel("当前观察件").selectOption("g1.faceBolt0L");
    await page.waitForFunction(()=>window.i1.detail==="high"&&!window.i1.busy);
    await click("透明");await click("局部剖切");
    await page.getByLabel("剖面深度",{exact:true}).fill("72");
    await click("沿轴移出");
    assert.ok(await page.evaluate(()=>window.i1.inspect.detached));
    await shot("inspect");
    await click("回装选件");await click("撤销");
    assert.ok(await page.evaluate(()=>window.i1.inspect.detached));
    await click("重置观察");
    await click("隐藏");await click("显示");
    await close();await click("返回整车");await ready();
    console.log("inspection passed");
    await click("整车配色");await click("熔岩橙");await click("对照原始材质");await click("返回自选配色");
    await shot("paint");await click("深海青");
    await click("换件");
    const variant=label=>page.locator(".iv-compare").getByLabel(label);
    await variant("前传动").selectOption({index:1});
    await variant("后传动").selectOption("single_speed_kit");
    assert.ok(await btn("预览 B").isDisabled());
    await click("取消对比");
    await variant("后三角").selectOption("full_sus_horst_29");
    await variant("制动").selectOption("mechanical_disc_single_piston");
    await click("预览 B");await btn("查看 A").waitFor();
    assert.ok(await page.evaluate(()=>window.i1.body.selection["slot.rear_frame"]==="full_sus_horst_29"&&
      window.state.getState().slotSelection["slot.rear_frame"]==="hardtail_alloy_29"));
    await shot("compare");await click("查看 A");await btn("预览 B").waitFor();
    await click("预览 B");await btn("查看 A").waitFor();
    await click("应用 B");
    await click("联动");
    const brakeCycle=async()=>{
      const rear=page.getByLabel("后刹",{exact:true});
      await rear.fill("0.75");
      await page.waitForFunction(()=>window.i1.motion.brake.status.rear.actual>.7);
      await rear.fill("0");
      await page.waitForFunction(()=>window.i1.motion.brake.status.rear.actual===0);
    };
    await brakeCycle();
    await click("换件");
    await click("撤销换件");await btn("预览 B").waitFor();
    await page.waitForFunction(()=>window.i1.body.selection["slot.rear_frame"]==="hardtail_alloy_29"&&!window.i1.busy);
    console.log("compare and undo passed");
    await click("联动");
    await brakeCycle();
    const cog=page.getByLabel("飞轮齿位");
    await cog.selectOption("45");
    await page.waitForFunction(()=>window.i1.body.drive.sample?.teeth===45);
    await page.getByLabel("踏频",{exact:true}).fill("75");
    await click("演示踩踏");
    assert.ok(await cog.isEnabled());
    const seated=teeth=>page.waitForFunction(n=>{
      const d=window.i1.body.drive;
      return !d.gearing.shifting && d.gearing.teeth===n && d.sample?.teeth===n;
    },teeth);
    await page.getByLabel("踏频",{exact:true}).fill("30");
    await click("看飞轮");
    await cog.selectOption("11");
    await page.waitForFunction(()=>window.i1.shifting&&window.i1.body.drive.gearing.progress>0);
    await click("停止踩踏");
    const progress=()=>page.evaluate(()=>window.i1.body.drive.gearing.progress);
    const frozen=await progress();
    assert.ok(frozen>0&&frozen<1);
    await page.waitForTimeout(130);assert.equal(await progress(),frozen);
    assert.ok(await btn("分解整车").isDisabled());
    await shot("shifting");
    await click("看链路");
    await click("继续踩踏");
    const brake=page.getByLabel("后刹",{exact:true});
    await brake.fill("1");
    await page.waitForFunction(()=>window.i1.motion.brake.status.rear.actual>=.99);
    const held=await progress();
    await page.waitForTimeout(180);assert.equal(await progress(),held);
    await brake.fill("0");
    await page.getByLabel("踏频",{exact:true}).fill("100");
    await cog.selectOption("24");await seated(24);
    await click("重一挡");await seated(21);
    await click("轻一挡");await seated(24);
    await cog.selectOption("11");await seated(11);
    await cog.selectOption("51");await seated(51);
    console.log("continuous shifts, retarget, brake, pause and resume passed");
    await shot("drive");await click("看全车");
    await click("停止踩踏并滑行");await click("停止滑行");
    await cog.selectOption("51");
    await page.waitForFunction(()=>window.i1.body.drive.sample?.teeth===51);
    await click("换件");
    await variant("前传动").selectOption({index:1});
    await variant("后传动").selectOption("cassette_12s_10_51t_rd");
    await variant("前叉").selectOption("coil_fork_100mm");
    await click("预览 B");await btn("查看 A").waitFor();await click("应用 B");
    await click("联动");
    const ring=page.getByLabel("前盘齿位");
    assert.equal(await ring.inputValue(),"36");
    await page.getByLabel("弹簧叉压缩").fill("35");
    await page.waitForFunction(()=>window.i1.actual.compressionMm===35);
    await click("回正");
    await click("演示踩踏");
    await click("看牙盘");
    await ring.selectOption("26");
    await page.waitForFunction(()=>window.i1.body.drive.gearing.ring===26&&!window.i1.shifting);
    await cog.selectOption("24");await seated(24);
    await shot("double");await click("看全车");
    await ring.selectOption("36");
    await page.waitForFunction(()=>window.i1.body.drive.gearing.ring===36&&!window.i1.shifting);
    await cog.selectOption("10");await seated(10);
    assert.ok(await ring.isDisabled());
    await click("停止踩踏");
    await click("换件");await click("撤销换件");await btn("预览 B").waitFor();
    await page.waitForFunction(()=>window.i1.body.selection["slot.drivetrain_rear"]!=="cassette_12s_10_51t_rd"&&!window.i1.busy);
    await click("联动");
    await cog.selectOption("45");await seated(45);
    await cog.selectOption("51");await seated(51);
    console.log("front shift, 12s and coil fork passed");
    await page.getByLabel("转向角度",{exact:true}).fill("22");
    await page.getByLabel("气叉压缩",{exact:true}).fill("60");
    await page.waitForFunction(()=>window.i1.actual.compressionMm===60&&window.i1.actual.angleDeg===22);
    await shot("steer");await click("回正");
    await close();
    for(const value of [15,30,50,100,0]){
      await page.getByLabel("分解进度",{exact:true}).fill(String(value));
      await page.waitForFunction(p=>window.i1.frame.progress===p,value/100);
      await page.waitForFunction(()=>!window.i1.restingFrame);
      // Test the live instance centres. Authoring bounds describe only the
      // installed chain and can miss the long strand under the rear wheel.
      const fit=await page.evaluate(()=>{
        const b=window.i1,p=b.target.clone();
        let count=0,out=0;
        for(const {unit} of b.body.items){
          const mesh=unit.mesh;
          if(!mesh.isInstancedMesh||!unit.id.startsWith("chain_"))continue;
          const m=mesh.matrix.clone();
          for(let i=0;i<mesh.count;i++){
            mesh.getMatrixAt(i,m);count++;
            p.setFromMatrixPosition(m).applyMatrix4(mesh.matrixWorld).project(b.camera);
            if(Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z))>1)out++;
          }
        }
        return {count,out};
      });
      assert.deepEqual(fit,{count:520,out:0});
      await shot("assembly-"+value);
    }
    await click("找零件");
    await page.getByRole("searchbox").fill("后拨");
    await click(/^后拨链器/);
    await click("零件知识");
    await btn("打开部件百科").waitFor();
    await shot("knowledge");
    await click("打开部件百科");
    await click(/^在整车定位/);
    await click("返回部件百科");
    await btn(/^在整车定位/).waitFor();
    await close();
    await btn("返回整车").waitFor();await click("返回整车");await ready();
    assert.deepEqual(errors,[]);
    console.log("drive and knowledge passed");
    if(file){
      // Open the exact deliverable, without test hooks or an HTTP origin.
      const mobile=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
      await mobile.context().setOffline(true);
      const requested=[];
      mobile.on("request",req=>{if(/^https?:/.test(req.url()))requested.push(req.url())});
      mobile.on("pageerror",e=>errors.push(e.message));
      const tap=name=>mobile.getByRole("button",{name,exact:true}).tap();
      await mobile.goto(url+"?structure");
      await tap("分解整车");
      const slider=mobile.getByLabel("分解进度",{exact:true});
      await mobile.waitForFunction(()=>Number(document.querySelector('[aria-label="分解进度"]').value)>=3);
      await tap("暂停");
      await slider.fill("20");
      await tap("反向");
      await mobile.waitForFunction(()=>Number(document.querySelector('[aria-label="分解进度"]').value)<18);
      await mobile.getByRole("button",{name:"分解整车",exact:true}).waitFor();
      assert.equal(await slider.inputValue(),"0");
      await tap("踩踏与换挡");
      await tap("演示踩踏");
      await tap("看飞轮");
      await tap("重一挡");
      await mobile.locator('output[aria-label="实时传动比"]').filter({hasText:/45T/}).waitFor();
      await mobile.waitForFunction(()=>!document.querySelector('[aria-label="分解进度"]').disabled);
      await tap("停止踩踏");
      if(directory)await mobile.screenshot({path:join(directory,"phone-shift.png")});
      await tap("看全车");await tap("关闭面板");
      await tap("整车配色");await tap("群青蓝");
      if(directory)await mobile.screenshot({path:join(directory,"phone-paint.png")});
      await tap("关闭面板");await tap("找零件");
      await mobile.getByRole("searchbox").fill("后拨");
      await mobile.getByRole("button",{name:/^后拨链器/}).tap();
      await tap("近看单件");
      await mobile.getByRole("button",{name:"查看局部",exact:true}).waitFor();
      await tap("零件知识");
      await mobile.getByRole("button",{name:"打开部件百科",exact:true}).waitFor();
      if(directory)await mobile.screenshot({path:join(directory,"phone-part.png")});
      assert.ok(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      assert.deepEqual(requested,[]);
      assert.deepEqual(errors,[]);
      console.log("portable offline touch, reverse and part reading passed");
      await mobile.context().close();
    }
  }catch(e){
    console.error((await page.locator("body").innerText({timeout:1000}).catch(()=>"")).slice(0,950),errors.slice(0,3));
    await shot("error");throw e;
  }
}finally{await browser?.close();await server?.close()}

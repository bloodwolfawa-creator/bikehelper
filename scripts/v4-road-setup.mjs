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

      async function stable(){
        const result=await page.evaluate(async()=>{
          const b=window.i1,read=()=>[...b.camera.position.toArray(),...b.target.toArray()];
          const base=read(),initial=b.motion.brake.state.rear.axis.angle;
          let max=0,phase=0;
          const end=performance.now()+1200;
          do{
            await new Promise(requestAnimationFrame);
            max=Math.max(max,...read().map((v,i)=>Math.abs(v-base[i])));
            phase=Math.max(phase,Math.abs(b.motion.brake.state.rear.axis.angle-initial));
          }while(performance.now()<end);
          return {max,phase};
        });
        assert.ok(result.phase>.2,"wheel should still turn");
        assert.ok(result.max<1e-7,"whole-bike camera moved: "+JSON.stringify(result));
      }
      for(const road of [false,true]){
        if(road){await click("公路车");await ready()}
        await click("踩踏与换挡");await click("演示踩踏");
        await click("看飞轮");await click("看全车");await stable();
        await click("重一挡");await stable();
        await click("停止踩踏并滑行");await stable();
        await click("停止滑行");await close();
        console.log(width,road?"road":"MTB","steady through pedalling, shift and coast");
      }
      const rendered=async (cassette,rim,tyre,bar,preview=false)=>{
        await page.waitForFunction(([c,r,t,w,pre])=>{
          const b=window.i1,s=b?.body?.selection;
          return s&&!b.busy&&b.comparing===pre&&!b.error&&b.detail!=="builtin"&&
            b.body.drive.gearing.options[0]===c&&+s["road.rim"]===r&&+s["road.width"]===t&&+s["road.bar"]===w;
        },[cassette,rim,tyre,bar,preview]);
        assert.deepEqual(errors,[]);
      };
      await click("公路车配置");
      await page.locator(".iv-road-build").waitFor();
      await snap("options");
      const canvasSize=()=>page.locator(".u2-stage canvas").evaluate(c=>[c.clientWidth,c.clientHeight]);
      const size=await canvasSize();
      await click("平路");
      await rendered(30,60,25,380,true);
      assert.equal(await page.evaluate(()=>window.state.getState().slotSelection["road.rim"]),"45");
      assert.deepEqual(await canvasSize(),size,"A/B comparison must not resize the stage");
      await snap("preview");
      await click("近看把宽");
      const eye=()=>page.evaluate(()=>window.i1.camera.position.toArray());
      const closeup=await eye();
      await click("查看 A");await rendered(34,45,30,400);
      assert.deepEqual(await eye(),closeup);
      await click("预览 B");await rendered(30,60,25,380,true);
      assert.deepEqual(await eye(),closeup);
      await click("看全车");await click("应用 B");await rendered(30,60,25,380);
      await click("撤销换件");await rendered(34,45,30,400);
      await click("爬坡");await rendered(34,30,28,400,true);await close();await rendered(34,45,30,400);
      await next("slots");await click("长途");await rendered(32,30,32,420,true);
      const choose=async (name,n)=>{
        const control=page.getByRole("group",{name,exact:true}).getByRole("button",{name:n,exact:true});
        await (mobile?control.tap():control.click());
      };
      await choose("把宽","440");await rendered(32,30,32,440,true);
      await choose("飞轮","11–30");await rendered(30,30,32,440,true);
      await choose("框高","60");await rendered(30,60,32,440,true);
      await choose("胎宽","28");await rendered(30,60,28,440,true);
      await snap("custom");
      await click("应用并试骑");await rendered(30,60,28,440);
      await page.waitForFunction(()=>window.i1.riding);
      await slider("踏频",90);
      const gear=page.getByLabel("飞轮齿位",{exact:true});
      await gear.selectOption("16");
      await page.waitForFunction(()=>window.i1.body.drive.gearing.teeth===16&&!window.i1.shifting);
      const value=(Math.PI*.678*50/16*90*.06).toFixed(1);
      assert.ok((await page.getByLabel("理论车速").innerText()).includes(value));
      await snap("custom-ride");await close();
      await click("山地车");await ready(false);await click("公路车");await ready();
      await rendered(30,60,28,440);
      await next("tuning");await page.locator(".tb-switch button").nth(1).click();
      await click("16T");await slider("拉线旋钮",1.5);
      assert.equal(await button("34T").count(),0);
      await click("回整车试骑");await ready();
      await page.waitForFunction(()=>window.i1.riding&&window.i1.body.drive.symptom.includes("跳链"));
      await close();
      await click("公路车配置");await click("原厂");await rendered(34,45,30,400,true);
      assert.equal(await page.evaluate(()=>window.i1.body.drive.fault),"");
      await close();await rendered(30,60,28,440);
      assert.ok(await page.evaluate(()=>window.i1.body.drive.fault));
      await next("utilities");await click("齿比");
      assert.match(await page.locator(".bh-tools__lead").first().innerText(),/30–11T/);
      await click("我的爱车");
      await page.getByLabel("车辆名称").fill("公路自选");await click("保存为新车");
      await close();await ready();await page.reload();await ready();await rendered(30,60,28,440);
      await click("公路车配置");await click("原厂");await rendered(34,45,30,400,true);
      await click("应用 B");await close();await rendered(34,45,30,400);
      await next("utilities");await click("我的爱车");await click("恢复已存配置");
      await close();await ready();await rendered(30,60,28,440);
      console.log(width,"preset, A/B, apply, undo, custom kit, ride, tuning isolation and garage passed");
      assert.deepEqual(errors,[]);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    } catch(err){
      await snap("setup-failed");
      console.error(await page.evaluate(()=>({status:document.body.innerText.slice(0,450),model:window.i1?.body?.selection,issue:window.i1?.error})));
      throw err;
    }finally{await page.close()}
  }
}finally{await browser.close()}

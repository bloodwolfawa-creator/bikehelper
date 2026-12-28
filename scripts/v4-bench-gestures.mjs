// Open the same standalone page users receive. No fixture or injected state.
import { chromium } from "playwright-core";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { mkdir } from "node:fs/promises";
import assert from "node:assert/strict";
const file=pathToFileURL(resolve(process.env.BIKE_LAB_FILE||"dist-preview/BikeHelper-V5.html"));
file.search="?structure";
const shots=process.env.V4_SCREENSHOTS||process.env.V5_SCREENSHOTS;
if(shots)await mkdir(shots,{recursive:true});
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||"msedge",headless:true,
  args:process.argv.includes("--native")?[]:["--enable-unsafe-swiftshader","--use-angle=swiftshader"]});
try{
  for(const width of [390,1366]){
    const mobile=width===390;
    const page=await browser.newPage({viewport:{width,height:mobile?844:820},hasTouch:mobile,isMobile:mobile,offline:true});
    const errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    page.on("request",r=>{if(r.url().startsWith("http"))errors.push(r.url())});
    page.setDefaultTimeout(8000);
    const button=name=>page.getByRole("button",{name,exact:true});
    const click=async name=>{
      if(!mobile)return button(name).click();
      const b=button(name);
      await b.scrollIntoViewIfNeeded();
      // Let compositor scrolling settle before issuing a physical touch at the new location.
      await page.waitForTimeout(55);
      const box=await b.boundingBox();
      const x=box.x+box.width/2,y=box.y+box.height/2;
      await session.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y}]});
      await page.waitForTimeout(70);
      await session.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
      await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
      if(name==="开始练习")await button("重新练习").waitFor();
    };
    const pin=key=>page.locator(".tb-pin[data-action="+key+"]");
    const read=key=>pin(key).locator("small").innerText();
    const snap=async name=>{if(shots)await page.screenshot({path:shots+"/"+width+"-"+name+".png"})};
    const session=await page.context().newCDPSession(page);
    const drag=async (locator,x,y,down,point)=>{
      const b=await locator.boundingBox();
      const a=point??[b.x+b.width/2,b.y+b.height/2];
      const touch=(type,k)=>session.send("Input.dispatchTouchEvent",{type,touchPoints:k===null?[]:[{x:a[0]+x*k,y:a[1]+y*k}]});
      if(mobile)await touch("touchStart",0);
      else {await page.mouse.move(...a);await page.mouse.down()}
      for(let n=1;n<=8;n++){
        if(mobile)await touch("touchMove",n/8);
        else await page.mouse.move(a[0]+x*n/8,a[1]+y*n/8);
      }
      if(down){await page.waitForTimeout(60);await down()}
      if(mobile)await touch("touchEnd",null);else await page.mouse.up();
    };
    const surfaces=["hydraulic_disc","drivetrain_shift","headset_threadless","wheel_truing","rear_hub_freehub","bottom_bracket_crank","air_suspension_fork"];
    const ready=async i=>{
      if(i)await click("退出精调");
      const actuator=["碟刹","后拨","碗组","轮组","花鼓","曲柄中轴","气叉"][i];
      await click(actuator+"数值辅助");
      const canvas=page.locator('.gb-precise-orbit[data-bench="'+surfaces[i]+'"][data-frame]');
      await canvas.waitFor();
      const box=await canvas.boundingBox();
      assert.ok(box.height>(mobile?235:500),JSON.stringify(box));
      const overflow=await page.locator(".tb-side").evaluate(el=>el.scrollWidth-el.clientWidth);
      assert.ok(overflow<=2,"overflow "+overflow);
      assert.deepEqual(errors,[]);
      console.log(width,surfaces[i],Math.round(box.width),Math.round(box.height));
      await snap("bench-"+i);
    };
    const goal=()=>page.getByText("练习完成",{exact:true}).waitFor();
    const slider=(name,value)=>page.getByRole("slider",{name,exact:true}).fill(String(value));
    try{
      await page.goto(file.href);
      await click("合拢整车");
      await page.getByRole("button",{name:/^调校本车/}).click();
      await ready(0);
      await click("开始练习");
      await drag(pin("caliperOffset"),48,0);
      assert.notEqual(await read("caliperOffset"),"-0.4 mm");
      await click("移到中心");assert.equal(await read("caliperOffset"),"0 mm","center button");
      await drag(pin("leverTravel"),0,165,async()=>assert.match(await page.locator(".tb-metrics").innerText(),/已夹紧/));
      await goal();
      await click("机械音效");
      assert.equal(await button("机械音效").getAttribute("aria-pressed"),"true");
      await ready(1);
      // Start on the actual cassette mesh, away from the label. A real drag must shift, not orbit.
      const canvas=page.locator(".gb-precise-orbit"),dot=await page.locator(".tb-dot").first().boundingBox();
      const at=[dot.x+5,dot.y+5-(mobile?40:80)];
      await drag(canvas,-75,0,null,at);
      assert.notEqual(await read("gearIndex"),"51T","drag the cassette mesh");
      await click("开始练习");await click("24T");await slider("导轮间距",9);await goal();
      await click("暂停踩踏");
      await click("机械音效");
      assert.equal(await button("机械音效").getAttribute("aria-pressed"),"false");
      await click("放大画布");await click("还原画布");
      await ready(2);
      await click("开始练习");
      await drag(pin("topCapPreload"),mobile?54:90,0);
      await click("转向测试");await goal();
      await ready(3);
      await click("开始练习");
      await drag(pin("rimAngle"),-72,0);
      const t=await read("rimAngle");await page.waitForTimeout(130);
      assert.notEqual(t,await read("rimAngle"),"rim inertia");
      await click("回到测点");await slider("左侧圈数",1);await goal();
      await ready(4);
      await click("开始练习");await click("切到滑行");await goal();
      await drag(pin("hub_phase"),85,0);
      assert.notEqual(await read("hub_phase"),"0°");
      await ready(5);
      await click("开始练习");
      await drag(pin("crank_phase"),87,0);
      assert.notEqual(await read("crank_phase"),"0°");
      await slider("左臂贴合",1);await slider("设定转速",50);await click("旋转曲柄");await goal();
      await ready(6);
      await click("开始练习");await click("解除锁死");
      const box=await canvas.boundingBox();
      await drag(pin("compression"),0,-Math.round(Math.min(170,box.height*.29)*.46),async()=>{
        const mm=parseInt(await page.locator(".tb-metrics b").first().innerText());assert.ok(mm>=50&&mm<=70, "fork should be within the target travel");await snap("fork");
      });
      await goal();assert.equal(await read("compression"),"0%");
      await click("锁死前叉");
      await drag(pin("compression"),0,-115,async()=>assert.match(await page.locator(".tb-metrics b").first().innerText(),/^[0-5] mm$/));
      await click("复位参数");
      const hold=await button("按住压缩").boundingBox();
      const hx=hold.x+hold.width/2,hy=hold.y+hold.height/2;
      if(mobile)await session.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:hx,y:hy}]});
      else{await page.mouse.move(hx,hy);await page.mouse.down()}
      await page.waitForTimeout(100);
      assert.equal(await read("compression"),"100%");
      if(mobile)await session.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
      else await page.mouse.up();
      await page.waitForTimeout(650);
      assert.equal(await read("compression"),"0%");
      await click("显示操作点");assert.equal(await pin("compression").isVisible(),false);
      await click("显示操作点");
      if(mobile){
        for(const [w,h] of [[320,640],[768,1024],[844,390]]){
          await page.setViewportSize({width:w,height:h});
          await page.waitForTimeout(120);
          const rect=await canvas.boundingBox();
          console.log("resized",w,rect);
          assert.ok(rect.width<=w&&rect.height>140&&rect.y+rect.height<=h+1);
          await snap("resize-"+w);
        }
      }
      await click("退出精调");await click("关闭项目");
      await button("分解整车").waitFor();
      assert.deepEqual(errors,[]);
      console.log(width,"all 7 exercises passed");
    }catch(err){console.error(errors,await page.locator(".gb-precision-panel").innerText({timeout:500}).catch(()=>""));await snap("failure");throw err}
    await page.close();
  }
}finally{await browser.close()}

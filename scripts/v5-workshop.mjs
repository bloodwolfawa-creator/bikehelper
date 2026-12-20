// In-memory isolated workshop using the production Bike assets and renderer.
// Does not replace the user's build, write a fixture into src or use a server.
import { build } from "vite";
import { chromium } from "playwright-core";
import { resolve } from "node:path";
import { mkdir } from "node:fs/promises";
import assert from "node:assert/strict";

const entry=`
import {createElement} from "react";
import {createRoot} from "react-dom/client";
import {Bike} from "/src/v4/integration/Bike";
import {patch} from "/src/state";
import {defaultSelection} from "/src/data/assembly";
import {roadSelection} from "/src/data/road";
import {observeU3} from "/src/ui/shell/u3";
import {Workshop,applyWorkshop} from "/src/v5/workshop";
import {inventory} from "/src/v5/workshop/mount";
import {stock,balance} from "/src/v5/workshop/assembly";
import {reasonFor} from "/src/v5/workshop/reason";
const type=location.hash.slice(1);
patch({slotSelection:type==="road"?roadSelection:{...defaultSelection,
  ...type==="single"?{"slot.drivetrain_rear":"single_speed_kit"}:{},
  ...type==="soft"?{"slot.rear_frame":"full_sus_horst_29"}:{}}});
class Stand extends Bike{
  render(){if(this.body)applyWorkshop(this);super.render()}
}
const root=createRoot(document.querySelector('aside'));
const b=window.bench=new Stand(document.querySelector("canvas"),undefined,{},true,true);
let ready=false;
b.change=()=>{
  if(b.error)throw Error(b.error);
  if(!b.body||ready)return;
  ready=true;b.draw();
  window.inv=inventory(b);
  window.stock=stock;
  window.card=()=>{
    const k="bikehelper.v5.workshop."+window.inv.signature;
    const state=JSON.parse(localStorage.getItem(k+"."+localStorage.getItem(k)));
    const job=window.inv.jobs.find(j=>j.id===state.selected);
    return reasonFor(job,Object.hasOwn(state.fitted,job.id),state.seed);
  };
  window.balance=balance;
  root.render(createElement(Workshop,{bike:b,onComplete:()=>window.done=true}));
};
observeU3(b.canvas,b.layoutChanged);
`;
const {output}=await build({
  configFile:false,publicDir:false,logLevel:"error",
  resolve:{alias:{"virtual:h1-assets":resolve("src/v4/integration/assets.json")}},
  plugins:[{name:"fixture",resolveId:id=>id==="fixture"?"\\0fixture":undefined,
    load:id=>id==="\\0fixture"?entry:undefined}],
  build:{write:false,cssCodeSplit:false,rollupOptions:{input:"fixture",output:{inlineDynamicImports:true}}},
});
const js=output.find(x=>x.type==="chunk"&&x.isEntry).code;
const css=output.find(x=>x.type==="asset"&&x.fileName.endsWith(".css")).source;
const html='<!doctype html><meta charset="utf-8"><style>'+css+
`*{box-sizing:border-box}body{margin:0;display:grid;grid-template-columns:minmax(0,1fr) 320px;height:100vh;font-family:sans-serif}
main{position:relative;min-width:0;background:#eaf2f5}canvas{display:block;width:100%;height:100%;position:absolute;touch-action:none}
aside{overflow:auto;padding:12px}@media(max-width:700px){body{grid-template-columns:1fr;grid-template-rows:44vh 56vh}}</style>
<main><canvas></canvas></main><aside></aside><script type=module>`+js.replace(/<\/script/gi,"<\\/script")+"</script>";
const dir=process.env.V5_SCREENSHOTS;
if(dir)await mkdir(dir,{recursive:true});
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||"msedge",headless:true});
const errors=[];
try{
  for(const [type,width,height] of [["soft",1366,820],["road",390,844],["single",1100,760]]){
    const page=await browser.newPage({viewport:{width,height}});
    page.setDefaultTimeout(12000);
    page.on("pageerror",e=>{console.error(e.message.slice(0,200));errors.push(e.message)});
    await page.route("**/*",r=>r.fulfill({body:html,contentType:"text/html"}));
    const click=name=>page.getByRole("button",{name,exact:true}).click();
    const step=async()=>{
      await page.locator(".ws-action").click();
      await page.waitForSelector('.ws[data-busy=false]');
    };
    const guided=async(id,exercise=false)=>{
      const choices=page.locator(".ws-reason button");
      await choices.first().waitFor();
      const right=await page.evaluate(()=>window.card().choices.findIndex(c=>c.correct));
      if(exercise){
        const n=await count();
        await choices.nth((right+1)%3).click();await step();
        assert.equal(await count(),n,"wrong explanation must not fit part");
      }
      await choices.nth(right).click();
      if(id==="faceBolts"||id==="pinch"){
        const bolt=n=>page.getByRole("button",{name:"车上螺栓 "+n,exact:true});
        const ordered=id==="pinch"?[2,1]:[2,4,1,3];
        for(const n of ordered){
          await bolt(n).click();await page.waitForSelector(".ws[data-busy=false]");
          if(n===2&&id==="faceBolts"){
            await bolt(1).click();
            assert.match(await page.locator(".ws-hint").textContent(),/相邻/);
          }
        }
        return;
      }
      const slider=page.locator(".ws-effort input");
      if(await slider.count()){
        if(id==="preload"){
          await slider.fill("98");const n=await count();await step();
          assert.equal(await count(),n,"too tight must not count");
          await slider.fill("50");
        }else await slider.fill(await slider.getAttribute("aria-label")==="推入位置"?"95":["bb","cassette"].includes(id)?"80":"70");
      }
      await step();
    };
    const snap=async n=>{if(dir)await page.screenshot({path:resolve(dir,"workshop-"+type+"-"+n+".png")})};
    const part=k=>page.locator('[data-job="'+k+'"]').click();
    const count=async()=>Number(await page.locator(".ws").getAttribute("data-count"));
    const active=()=>page.locator(".ws-job strong").textContent();
    await page.goto("http://workshop.test/#"+type);
    await page.waitForSelector(".ws");
    const size=await count();
    assert.ok(size>23);
    await snap("start");
    await click("分步练习 开");
    // Pick the actual saddle in projected canvas coordinates. No route or
    // slider trigger is allowed to substitute for a real object hit.
    const seat=await page.evaluate(()=>{
      const row=inv.rows.find(r=>r.id==="saddle.shell_rear");
      const v=row.box.min.clone().lerp(row.box.max,.5).applyMatrix4(row.rest).project(bench.camera);
      const rect=bench.canvas.getBoundingClientRect();
      return [rect.left+(v.x+1)*.5*rect.width,rect.top+(1-v.y)*.5*rect.height];
    });
    await page.mouse.click(...seat);
    assert.equal(await active(),"坐垫");
    await part("rearRim");
    await step();assert.match(await active(),/^后(桶轴|快拆杆)$/);
    await step();
    assert.equal(await count(),size,"must disconnect chain before removing rear axle");
    assert.equal(await active(),"链条与快扣");
    await click("徒手");
    await step();
    assert.equal(await count(),size,"wrong tool");
    await click("快扣钳");
    await page.locator('[data-pin="job"]').click();
    await page.waitForSelector('.ws[data-busy=false]');
    assert.equal(await count(),size-1);
    await snap("thread");
    await page.locator('[data-pin="飞轮"]').click();
    assert.match(await page.getByRole("status").textContent(),/顺序不对/);
    for(const tag of type==="single"?["牙盘","飞轮","张力轮"]:["牙盘","飞轮","导轮","张力轮"]){
      await page.locator('[data-pin="'+tag+'"]').click();
    }
    await step();
    assert.equal(await count(),size);
    await part("frontAxle");
    await click("内六角");
    await step();
    const hubHeight=()=>page.evaluate(()=>inv.rows.find(r=>r.key==="frontRim").root.matrix.elements[13]);
    const lowered=await hubHeight();
    await part("frontRim");await click("徒手");
    await step();assert.equal(await count(),size-4,"remove complete wheel on bench");
    await page.reload();await page.waitForSelector(".ws");
    assert.equal(await count(),size-4,"restore removed wheel as bundle");
    await click("分步练习 开");
    await step();assert.equal(await count(),size-1);
    await part("frontAxle");await click("内六角");
    await step();assert.equal(await count(),size);
    assert.ok((await hubHeight())>lowered+.1);
    await part("faceBolts");
    await click("内六角");
    await click("近看");
    await snap("bolt");
    const pin=page.locator('[data-pin="job"]'),xy=await pin.boundingBox();
    assert.ok(xy);
    const x=xy.x+xy.width/2,y=xy.y+xy.height/2;
    await page.mouse.move(x,y);await page.mouse.down();
    await page.mouse.move(x,y-40,{steps:4});
    const shift=()=>page.evaluate(()=>window.inv.rows.filter(r=>r.key==="faceBolts"&&!r.root.matrix.equals(r.rest)).length);
    assert.ok(await shift()>0);
    await page.mouse.move(x,y-86,{steps:3});await page.mouse.up();
    await page.waitForSelector('.ws[data-busy=false]');
    assert.equal(await count(),size-1);
    await click("撤销操作");assert.equal(await count(),size);
    await click("预算挑战");assert.equal(await count(),0);
    assert.equal(await page.evaluate(()=>bench.frame.camera),"auto");
    await snap("budget");
    const priceCheck=await page.evaluate(()=>{
      for(let seed=0;seed<30;seed++){
        const c=stock(inv.jobs,seed);
        const {left,reserve}=balance(c,{fitted:{}});
        if(!c.free.size||left<reserve)return false;
      }
      return true;
    });
    assert.equal(priceCheck,true);
    await click("从零装车");
    assert.equal(await count(),0);
    await guided("bearing",true);
    assert.equal(await count(),1);
    await page.reload();await page.waitForSelector(".ws");
    assert.equal(await count(),1);
    await snap("build");
    if(type==="soft"||process.argv.includes("--full")){
      for(let i=1;i<size;i++){
        const [id,tool]=await page.evaluate(()=>{
          const j=window.inv.jobs.find(k=>document.querySelector('[data-job="'+k.id+'"]').getAttribute("aria-pressed")==="true");
          return [j.id,j.install];
        });
        if(id==="chain"){
          for(const label of type==="single"?["牙盘","飞轮","张力轮"]:["牙盘","飞轮","导轮","张力轮"])
            await page.locator('.ws-route').getByRole("button",{name:label,exact:true}).click();
        }
        await click(tool);await guided(id);
        assert.equal(await count(),i+1,id+" should fit");
      }
      assert.match(await page.locator(".ws-bar").textContent(),new RegExp((size-1)+" / "+size));
      await click("完成并试骑");assert.equal(await page.evaluate(()=>window.done),true);
      assert.ok(await page.evaluate(()=>inv.rows.every(r=>r.root.visible&&r.root.matrix.equals(r.rest))));
    }
    assert.equal(await page.evaluate(()=>document.querySelector("aside").scrollWidth<=document.querySelector("aside").clientWidth),true);
    console.log(type,size,"groups, tools, constraints, chain, drag, restore and crate passed");
    await page.close();
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}

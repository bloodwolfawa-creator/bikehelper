// Real offline browser contexts with disposable storage, never a user's browser profile.
import assert from "node:assert/strict";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {chromium} from "playwright-core";
const file=pathToFileURL(resolve(process.env.BIKE_LAB_FILE||"dist-preview/BikeHelper-V5.html")).href;
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||"msedge",headless:true});
const flag=process.argv[2];
let failed=0;
async function exercise(mode){
  const p=await browser.newPage({offline:true,viewport:{width:1280,height:800}});
  p.setDefaultTimeout(17000);
  const errors=[];
  p.on("pageerror",e=>errors.push(e.stack.slice(0,300)));
  p.on("console",m=>{
    if(m.type()==="error"||/Too many active WebGL contexts/i.test(m.text()))errors.push(m.text().slice(0,300));
  });
  const button=name=>p.getByRole("button",{name,exact:true});
  const click=name=>button(name).click();
  const wait=(fn,arg)=>p.waitForFunction(fn,arg);
  const ready=()=>wait(()=>window.lab?.history.length&&lab.body&&!lab.error);
  const family=async name=>{
    await p.getByRole("combobox",{name:"选择车型"}).selectOption({label:name});
    await wait(n=>window.lab?.history.length&&lab.config.plan?.family===n,name);
  };
  const ride=()=>p.evaluate(()=>[lab.config.plan.family,lab.f.x,lab.f.t,lab.cursor,lab.s.mass,lab.config.plan.kit,lab.s.ring,lab.s.cog,lab.additional.size]);
  const settle=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const saveAs=async name=>{
    await p.locator(".eq-garage summary").click();
    await p.getByRole("textbox",{name:"车辆名称"}).fill(name);
    await click("保存为新车");await ready();await settle();
    const label=await p.locator(".eq-garage summary").innerText();
    assert(label.includes(name),mode+" lost named build: "+label);
  };
  try{
    if(mode==="blocked"||mode==="quota"||mode==="snapshot"){
      await p.addInitScript(mode=>{
        if(mode==="blocked"){
          Object.defineProperty(window,"localStorage",{configurable:true,get(){throw new DOMException("Disabled","SecurityError")}});
          return;
        }
        const write=Storage.prototype.setItem;
        Storage.prototype.setItem=function(k,v){
          // Permit the capability probe, then reject the actual payload.
          if(mode==="quota"?k==="bikehelper.v5.garage.garage":k.includes("fitting/"))
            throw new DOMException("Store full","QuotaExceededError");
          return write.call(this,k,v);
        };
      },mode);
    }
    await p.goto(file+"?test&workbench");await ready();await click("试骑");
    if(mode==="bad-data"){
      await family("长途旅行车");await click("保存试验设置");await click("装车");
      await p.locator(".ws").waitFor();
      const changed=await p.evaluate(()=>{
        const touched=[];
        for(const name of Object.keys(localStorage)){
          if(name.includes("fitting/长途旅行车")){
            const plan=JSON.parse(localStorage[name]);
            plan.kit.parts.ghost="unknown";plan.kit.parts.deck="gone";
            plan.kit.cargo.left=1e10;plan.kit.cargo.right=-5;plan.kit.color="missing";
            localStorage[name]=JSON.stringify(plan);touched.push("fit");
          }
          if(name.includes("ride/")){
            localStorage[name]=JSON.stringify({pose:"length",route:"length",mass:"ab",pressure:1e10,stem:-500});
            touched.push("ride");
          }
          if(name.startsWith("bikehelper.v5.workshop.")){
            localStorage[name]="broken";touched.push("workshop");
          }
        }
        localStorage["bikehelper.v5.garage.garage"]="{broken";
        return touched;
      });
      for(const k of ["fit","ride","workshop"])assert(changed.includes(k));
      await p.reload();await ready();await click("试骑");
      assert(await p.evaluate(()=>{
        const k=lab.config.plan.kit;
        return !k.parts.ghost&&!k.parts.deck&&k.cargo.left<=7&&k.cargo.right===0&&lab.s.pressure<4&&
          lab.config.fit.mass===70&&lab.config.fit.pose==="seated"&&lab.s.route==="hill";
      }));
      await click("装车");await p.locator(".ws").waitFor();
      assert(await p.evaluate(()=>{const e=document.querySelector(".ws");return e.dataset.count===e.dataset.total}));
      await click("试骑");await family("软尾山地车");
    }else if(mode==="cycles"){
      await family("长途旅行车");await click("开始试骑");await wait(()=>lab.f.t>.3);await click("暂停");
      const original=await ride();
      const memory=()=>p.evaluate(()=>[lab.renderer.info.memory.geometries,lab.renderer.info.memory.textures,lab.renderer.info.programs.length]);
      let first;
      for(let i=0;i<5;i++){
        // Interrupt an animated stand check, then alternate between a
        // detached assembly, a mounted jig and the regular bike renderer.
        const before=await ride();
        await click("车库");await click("本车上架");await click("试座高");
        await wait(()=>lab.seatCheck);await click("结束本车检查");
        await p.getByRole("button",{name:/^全部维修/}).click();await p.getByRole("button",{name:"拆装飞轮",exact:true}).click();await settle();
        await button("操作后指拨").press("ArrowDown");await settle();await click("返回维修车库");
        await click("检查座高");await click("动手调座高");await settle();
        await click("返回维修车库");await click("试骑");await ready();await settle();
        assert.deepEqual(await ride(),before,"a garage visit changed the recording");
        assert(await p.evaluate(()=>!lab.seatCheck&&!lab.seatView&&!lab.fitting&&lab.renderer.autoClear));
        assert.equal(await p.locator(".mc-head,.pt-pins,.mc-status").count(),0);
        await click("配车");await click("看载重");
        await p.getByRole("slider",{name:"左侧驮包载重"}).fill(i%2?"4":"6");
        await click("撤销配车");
        await click("去试骑");await click("装车");await p.locator(".ws").waitFor();
        await p.locator('[data-job="gear.right"]').click();await click("试骑");await ready();
        await click("诊断");await wait(()=>window.practice&&lab.additional.size===0);
        await click("对比");await wait(()=>lab.ghost);await click("悬架");
        await click("结束练习，恢复原车");await click("对比");await wait(()=>lab.ghost);
        await click("试骑");await ready();await settle();
        const now=await ride();
        if(i===0){
          assert.equal(now[0],original[0]);assert.deepEqual(now.slice(4),original.slice(4));first=await memory();
        }
        assert.deepEqual(now.slice(4),original.slice(4));
        assert.equal(await p.locator(".ws-overlay,.eq-pins").count(),0);
        assert(await p.evaluate(()=>Object.values(lab.f).every(v=>typeof v==="boolean"||Number.isFinite(v))&&
          !lab.renderer.getContext().isContextLost()&&lab.scene.children.filter(o=>o.name.startsWith("gear.")).length===lab.additional.size));
      }
      const final=await memory();console.log("renderer resources (meshes/textures/programs)",first,final);
      assert(final.every((v,i)=>v<=first[i]+2),"renderer growth on tab cycles");
    }else{
      await family("城市通勤车");await click("配车");
      const city=await ride();assert(city[8]>2);
      await saveAs("骑去车站");assert.deepEqual((await ride()).slice(4),city.slice(4));
      assert.match(await p.locator(".eq-banner").innerText(),/仅本次有效/);
      await click("去试骑");await family("长途旅行车");await family("城市通勤车");
      assert.deepEqual((await ride()).slice(4),city.slice(4));
      if(mode==="snapshot"){
        await p.reload();await ready();await click("试骑");
        assert.deepEqual(await ride(),city,"the named build must survive even when automatic edit storage fails");
      }
      await click("开始试骑");await wait(()=>lab.f.t>.3);await click("暂停");
      if(mode==="blocked"){
        await click("保存试验设置");await p.getByText(/浏览器限制存储/).waitFor();
        await click("装车");await p.getByText("仅本次有效",{exact:true}).waitFor();
        await click("诊断");await wait(()=>window.practice);await click("结束练习，恢复原车");await ready();
      }
    }
    assert.deepEqual(errors,[]);
    console.log(mode,"passed");
  }catch(e){
    failed++;console.error(mode,e.message.slice(0,320),errors.slice(0,2));
  }finally{await p.close()}
}
try{
  for(const mode of flag?[flag]:["blocked","quota","snapshot","bad-data","cycles"])await exercise(mode);
}finally{await browser.close()}
assert.equal(failed,0,"offline session failures");

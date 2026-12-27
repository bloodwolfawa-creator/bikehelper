import {chromium} from "playwright-core";
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";
import assert from "node:assert/strict";
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||"msedge",headless:true});
const file=pathToFileURL(resolve(process.env.BIKE_LAB_FILE||"dist-preview/BikeHelper-V5.html")).href;
try{
  const p=await browser.newPage({offline:true,viewport:{width:1366,height:820}});
  const errors=[];
  p.on("pageerror",e=>errors.push(e.message));
  p.on("console",m=>{if(m.type()==="error")errors.push(m.text().slice(0,480))});
  await p.goto(file+"?test&workbench");
  await p.waitForFunction(()=>window.lab?.history.length);
  await p.getByRole("button",{name:"试骑",exact:true}).click();
  if(process.argv.includes("--loaded")){
    const press=name=>p.getByRole("button",{name,exact:true}).click();
    await p.getByRole("combobox",{name:"选择车型"}).selectOption({label:"长途旅行车"});
    await p.waitForFunction(()=>window.lab?.history.length&&lab.additional.size===11);
    await press("配车");await press("看载重");
    await p.getByRole("slider",{name:"左侧驮包载重"}).fill("6");
    await press("去试骑");
    await p.waitForFunction(()=>!lab.fitting&&lab.s.mass>28);
  }
  if(process.argv.includes("--bloom"))await p.getByRole("combobox",{name:"沿途风景"}).selectOption("bloom");
  for(const [route,lens] of [["bumps","侧面"],["gravel","跟随"],["plain","第一视角"]]){
    const data=await p.evaluate(async([route,lens])=>{
      const b=window.lab,renderer=b.renderer;
      b.s.route=route;b.reset();b.viewAt(lens);b.toggle();
      const frames=[],cpu=[],calls=[],tris=[];
      const tick=()=>new Promise(r=>requestAnimationFrame(r));
      for(let i=0;i<14;i++)await tick();
      const draw=b.draw;
      b.draw=function(...args){
        const t=performance.now(),v=draw.apply(this,args);
        cpu.push(performance.now()-t);
        return v;
      };
      let start=performance.now(),last=start;
      let i=0;
      while(performance.now()-start<3400||i<32){
        await tick();
        const t=performance.now();
        frames.push(t-last);last=t;
        calls.push(renderer.info.render.calls);tris.push(renderer.info.render.triangles);
        if(i%16===0&&i<96){
          const g=b.gear;
          b.body.drive.shiftTo(g.options[i%32?Math.floor(g.options.length*.66):Math.floor(g.options.length*.36)]);
        }
        i++;
      }
      b.draw=draw;b.pause();b.publish();
      const q=(v,n)=>Number(v.sort((a,b)=>a-b)[Math.floor(v.length*n)].toFixed(2));
      const seen=new Map();
      b.scene.traverseVisible(o=>{
        if(!o.isMesh)return;
        const title=o.name||o.parent?.name||o.material?.name||o.material?.type||"-";
        const triangles=(o.geometry.index?.count??o.geometry.attributes.position.count)/3*(o.isInstancedMesh?o.count:1);
        seen.set(title,(seen.get(title)||0)+triangles);
      });
      return {lens,landscape:b.road.landscape,accessories:b.additional.size,kg:+b.s.mass.toFixed(2),frames:i,fps:Number((i*1000/(last-start)).toFixed(1)),p50:q(frames,.5),p95:q(frames,.95),
        draw:q(cpu,.5),calls:q(calls,.5),triangles:q(tris,.5),ratio:renderer.getPixelRatio(),gears:[...new Set(b.history.map(point=>point.frame.cog))],
        meshes:[...seen.entries()].sort((a,b)=>b[1]-a[1]).slice(0,6)};
    },[route,lens]);
    console.log(JSON.stringify(data));
    if(process.argv.includes("--loaded"))assert.equal(data.accessories,11);
    assert(data.gears.length>=2);
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}

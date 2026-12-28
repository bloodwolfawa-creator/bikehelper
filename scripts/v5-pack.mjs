import {garage} from "./garage-harness.mjs";
import assert from "node:assert/strict";
const mobile=process.argv.includes("--mobile");
const {browser,p,errors,shot,click,goto,settle}=await garage(mobile?"v6-pack-phone":"v6-pack","free");
const wait=async()=>{await settle();await settle()};
const tick=async name=>{await click(name);await settle()};
async function fit(){
  assert.deepEqual(await p.evaluate(()=>{
    const out=[];
    for(const el of document.querySelectorAll(".ex-lens button,.ex-toolbar button,.ex-strip button,.ex-grid button")){
      const r=el.getBoundingClientRect();
      if(!r.width||!r.height)continue;
      const hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
      if(!el.contains(hit))out.push([el.innerText,r.x,r.y,hit?.className]);
    }
    return out.slice(0,6);
  }),[]);
}
async function select(id,level=4){
  await p.evaluate(({id,level})=>studio.bench.exploded.focus(id,level),{id,level});await wait();
  assert.equal(await p.evaluate(()=>studioStage.plate.selected.part.id),id);
}
try{
  p.setDefaultTimeout(25000);
  if(mobile)await p.setViewportSize({width:390,height:844});
  await goto();await p.waitForFunction(()=>window.studio?.mode==="free");await wait();
  for(const fam of ["软尾山地车","公路车","单速街车"]){
    await p.getByLabel("选择车型").selectOption(fam);
    await p.waitForFunction(f=>window.studio?.b.config.plan.family===f&&studio.mode==="free",fam);
    await wait();
    if(fam==="软尾山地车"){
      await tick("自由设计");await tick("传动");await tick("林道");await tick("回到自由维修");await wait();
    }
    await tick("多级分解");await wait();
    await select("driver",3);await fit();
    const first=p.locator(".ex-grid button").first();
    await first.hover();await wait();await shot(fam+"-all");
    const skin=await first.evaluate(e=>getComputedStyle(e).backgroundColor);
    assert(skin==="transparent"||skin==="rgba(0, 0, 0, 0)","Hover occluded the mesh: "+skin);
    await p.mouse.move(2,2);
    const names=await p.evaluate(()=>studio.bench.w.outer);
    for(const id of ["driver","rearHub","cog0","lockring",...(names.includes("carrier")?["carrier"]:[])]){
      await select(id,3);await fit();
      const name=await p.evaluate(()=>studio.bench.exploded.piece.name);
      await tick("放大"+name);await wait();await fit();
      if(fam!=="软尾山地车"&&id==="rearHub")continue;
      await shot(fam+"-"+id);
      const list=await p.evaluate(()=>Array.from(studioStage.plate.selected.details.keys()));
      if(id==="driver")assert(list.includes("棘爪与簧片")&&list.includes("花键"));
      if(id==="lockring")assert(list.includes("十二槽")&&list.includes("螺纹"));
      for(const k of list){
        await tick(k);await wait();await fit();
        if(k==="内齿圈"&&id==="rearHub"){
          const clear=await p.evaluate(()=>{
            const plate=studioStage.plate,unit=plate.selected,scope=unit.details.get("内齿圈");
            const centre=unit.node.localToWorld(scope.getCenter(plate.origin.clone()).sub(unit.home));
            const ray=studioStage.ray.clone?.()??studioStage.ray;
            const axis=centre.clone().set(0,0,1).transformDirection(unit.node.matrixWorld);
            const contact=(a,r)=>{
              const point=centre.clone().set(r*Math.cos(a),r*Math.sin(a),0);
              point.applyQuaternion(unit.node.quaternion).multiplyScalar(unit.node.scale.x).add(centre);
              ray.set(point.addScaledVector(axis,5),axis.clone().negate());
              const hit=ray.intersectObject(unit.node,true).find(h=>h.object.isMesh&&h.object.visible);
              return hit?.object.geometry.type==="ExtrudeGeometry"&&hit.object.geometry.parameters.options.depth===16;
            };
            let band=0,teeth=0,hidden=0;
            // Below 16.4 mm the opening is clear. At 17.2 each of 24
            // ramps crosses the ray. 18.1 is on the metal land beyond
            // the deepest ramp and inside the raised rim at 18.7 mm.
            let before=contact(-Math.PI/120,17.2);
            for(let j=0;j<240;j++){
              const a=2*Math.PI*j/240,now=contact(a,17.2);
              if(now&&!before)teeth++;
              if(contact(a,18.1))band++;
              if(contact(a,16.1))hidden++;
              before=now;
            }
            return {band,teeth,hidden};
          });
          assert.deepEqual(clear,{band:240,teeth:24,hidden:0},"Drive-side access to all ratchet teeth");
        }
        if(fam==="软尾山地车"||id==="driver"&&k==="花键")await shot(fam+"-"+id+k);
      }
    }
    await tick("退出多级分解");await wait();
    console.log(fam,names);
  }
  assert.deepEqual(errors,[]);
}catch(e){console.log(errors);await shot("failed").catch(()=>{});throw e}finally{await browser.close()}

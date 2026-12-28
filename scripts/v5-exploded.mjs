import assert from "node:assert/strict";
import {garage} from "./garage-harness.mjs";
const {p,click,goto,shot,errors,browser,settle}=await garage("v6-plates","free");
p.setDefaultTimeout(18000);
const tap=async name=>{await click(name);await settle()};
const choose=async k=>{await p.getByLabel("分解总成").selectOption(k);await settle()};
const saved=()=>p.evaluate(()=>JSON.stringify(studio.bench.s));
async function check(){
  // Check the bounds and both end states directly in world coordinates.
  // Sample the intervening motion as well, including the staged release.
  const report=await p.evaluate(()=>{
    const c=studioStage.plate,a=c.atlas,bad=[],ids=new Set();
    const old=a.part,copy=v=>v.clone(),before=JSON.stringify(a.b.s);
    for(const [id,count,r] of c.bounds)if(!count||!Number.isFinite(r)||r<=0)bad.push(["bad geometry",id,count,r]);
    if(a.list.length!==c.units.size)bad.push("lost inventory");
    for(const group of [null,...a.sections]){
      if(group){a.part=a.list.find(x=>x.plate===group).id;a.level=2}else a.level=1;
      a.spread=0;c.update();
      const eye=copy(c.camera.position),rotation=c.camera.quaternion.clone();
      const units=group?a.items:a.list;
      for(const f of [1,.68,.31,.01,0,1,0]){
        a.spread=f;c.update();
        if(eye.distanceTo(c.camera.position)>1e-7||Math.abs(rotation.dot(c.camera.quaternion))<.999999)bad.push(["camera",group]);
        for(const {id} of units){
          const u=c.units.get(id),v=u.node.position.clone().divideScalar(c.size).add(c.origin);
          const d=v.clone().sub(u.home);
          if(!u.node.visible||!Number.isFinite(d.length())||!f&&d.length()>1e-5)bad.push(["drift",group,id,f]);
          if(f===1&&group&&d.distanceTo(u.push.offset)>1e-5)bad.push(["axis",group,id,d.length()]);
          const b=a.b.w.bolts.get(id);
          if(group&&b){
            const {initial,offset,stage}=u.push;
            if(initial.length()+1e-6<b.length||initial.dot(u.axis)<initial.length()-.0001)
              bad.push(["bolt",id,initial.toArray(),u.axis.toArray()]);
            if(id.endsWith("Axle")&&offset.z>=0)bad.push(["exit",id]);
            const t=(f-stage*.207)/.379;
            if(t<.355&&d.clone().cross(u.axis).length()>1e-4)bad.push(["oblique",id]);
          }
        }
      }
      if(!group)continue;
      a.level=3;
      for(let i=0;i<a.count;i++){
        a.page=i;c.update();
        for(const {id} of a.cells){
          const u=c.units.get(id),center=u.node.position.clone().project(c.camera);
          if(ids.has(id)||!u.node.visible||!Number.isFinite(u.node.scale.x)||u.node.scale.x<=0||
              ![center.x,center.y,center.z].every(x=>Math.abs(x)<1))bad.push(["unreadable",group,id]);
          // Every mesh, including off-axis parts, should stay inside its
          // own card. Measure the real projected corners at default zoom.
          const {columns,rows,pad,top,bottom}=a.grid,x=a.cells.findIndex(it=>it.id===id);
          const w=(c.width-pad*2)/columns,h=(c.height-top-bottom)/rows;
          const sx=pad+(x%columns+.5)*w,sy=top+(Math.floor(x/columns)+.5)*h-12;
          for(const {mesh} of u.surfaces){
            const {min,max}=mesh.isInstancedMesh?mesh.boundingBox:mesh.geometry.boundingBox;
            for(const xx of [min.x,max.x])for(const yy of [min.y,max.y])for(const z of [min.z,max.z]){
              const pos=copy(min).set(xx,yy,z).applyMatrix4(mesh.matrixWorld).project(c.camera);
              const dx=Math.abs((1+pos.x)*c.width*.5-sx),dy=Math.abs((1-pos.y)*c.height*.5-sy);
              if(!Number.isFinite(dx+dy)||dx>w*.5-14||dy>h*.5-15)bad.push(["cell",id,dx,dy,w,h]);
            }
          }
          ids.add(id);
        }
      }
    }
    a.page=0;a.spread=1;a.level=1;a.part=old;c.update();a.refresh();
    if(ids.size!==a.list.length||JSON.stringify(a.b.s)!==before)bad.push("missing part or live state changed");
    return {count:ids.size,sections:a.sections.length,bad:bad.slice(0,6)};
  });
  assert.deepEqual(report.bad,[]);assert(report.count>100);
  await settle();return report;
}
async function fit(){
  assert.deepEqual(await p.evaluate(()=>{
    const outside=[],all=document.querySelectorAll(".ex-toolbar button,.ex-toolbar select,.ex-strip button,.ex-strip select,.ex-grid button");
    for(const elem of all){
      const r=elem.getBoundingClientRect();if(!r.width||!r.height)continue;
      if(r.x<-.5||r.y<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5)
        outside.push([elem.ariaLabel||elem.innerText,r.x,r.y,r.right,r.bottom]);
    }
    return outside.slice(0,5);
  }),[]);
}
try{
  await goto();await settle();
  const stats={};
  for(const name of ["软尾山地车","硬尾山地车","公路车","砾石公路车","长途旅行车","计时公路车","单速街车","城市通勤车"]){
    await p.getByRole("combobox",{name:"选择车型"}).selectOption({label:name});
    await p.waitForFunction(name=>window.studio?.mode==="free"&&studio.b.config.plan.family===name,name);await settle();
    if(name==="软尾山地车"){
      for(const [id,key] of [["fork","front"],["shock","rear"]]){
        await p.evaluate(id=>{const b=studio.bench;b.begin(id);b.preview(1)},id);
        await p.waitForFunction(k=>studio.bench.deflection[k].q>.002,key);
        assert.deepEqual(await p.evaluate(key=>{
          const v=studioStage,m=v.bike,b=studio.bench,q=b.deflection;
          const ok=[m.frontWheel,m.rearWheel].every(x=>
            Math.abs(x.axle.getWorldPosition(x.axle.position.clone()).y/v.modelRoot.scale.y-m.g.r)<1e-5);
          return [ok,q[key==="front"?"rear":"front"].q];
        },key),[true,0]);
        await shot("press-"+id);await p.evaluate(()=>studio.bench.commit());
        await p.waitForFunction(k=>!studio.bench.active&&studio.bench.deflection[k].q<.0001,key);
        await p.evaluate(()=>studio.bench.resetSelection());await settle();
      }
    }
    const state=await saved();
    await tap("多级分解");
    stats[name]=await check();
    if(name==="软尾山地车"){
      await shot("whole");
      for(const k of ["shift","frontBrake","driver","fork","cranks","shock","front","cables"]){
        await choose(k);await fit();await shot(k);
        await tap("查看结构来源");
        const links=p.locator(".ex-source details[open] a");
        assert(await links.count()>=1);
        assert(await links.evaluateAll(all=>all.every(x=>x.href.startsWith("https://")&&x.rel.includes("noopener"))));
        await tap("关闭结构来源");await tap("逐件视图");await fit();await shot(k+"-pieces");
        if(k==="front"){await tap("下一项");await tap("上一项")}
        await tap("总成视图");
      }
    }
    if(name==="公路车"){await choose("bar");await tap("逐件视图");await shot("levers")}
    if(name==="单速街车"){await choose("shift");await shot("single")}
    await tap("退出多级分解");assert.equal(await saved(),state);
  }
  await tap("整车工作台");await tap("分解整车");await tap("多级分解");
  await choose("driver");await tap("逐件视图");await tap("放大飞轮锁环");
  for(const [w,h] of [[390,844],[320,568],[844,390],[720,840],[1366,820]]){
    await p.setViewportSize({width:w,height:h});await settle();
    for(const [i,label] of ["整车视图","总成视图","逐件视图","单件视图"].entries()){
      await tap(label);await fit();if(w!==720)await shot(w+"-"+i);
    }
  }
  await tap("回车操作");
  assert.equal(await p.evaluate(()=>studio.bench.selected),"lockring");
  assert.deepEqual(errors,[]);console.log(stats);
}catch(e){await shot("failed");console.log(errors);throw e}finally{await browser.close()}

// Keep the emergency primitives independent of both main detail levels.
import { readFileSync, writeFileSync } from "node:fs";
import { createServer } from "vite";
import assert from "node:assert/strict";
import { Scene, Matrix4, Vector3 } from "three";

const file = "src/v4/integration/assets.json";
const assets=JSON.parse(readFileSync(file,"utf8"));
// Colour conversions involving Math.pow can differ in the final bit across
// JS engines. Retain twelve decimal places and compare the complete descriptor.
const portable=value=>JSON.parse(JSON.stringify(value,(_,x)=>
  typeof x==="number" ? Number(x.toFixed(12)) : x));
const server=await createServer({server:{middlewareMode:true,ws:false,watch:null},
  optimizeDeps:{noDiscovery:true,include:[]}});
const load=path=>server.ssrLoadModule("/src/"+path+".ts");
try {
  const {createHead}=await load("assets/head/geometry/index");
  const {defaultSelection,SwappableSlotRegistry}=await load("data/assembly");
  const forks=SwappableSlotRegistry.find(a=>a.slotId==="slot.fork").variants;
  const {applyShockSag}=await load("assets/systems/frame/suspension");
  const {loadBody}=await load("v4/integration/body");
  const {planBike}=await load("v4/integration/plan");
  const {planHead}=await load("engine/explode/index");
  const {compose}=await load("v4/foundation/frame");
  const {controlLines}=await load("v4/integration/controlLines");
  const {Hoses}=await load("v4/integration/hoses");
  const hoses=new Hoses(), scene=new Scene();
  const {solveFront}=await load("motion/steer/index");
  let builds=0, controls=0, sag=0;
  for(const {variantId:fork} of forks)for(const detail of ["low","high","builtin"]){
    const base={...defaultSelection,"slot.fork":fork};
    const head=await createHead(detail,base);
    try {
      if(process.argv.includes("--write"))assets[fork][detail]=head.asset;
      else assert.deepEqual(portable(head.asset),portable(assets[fork][detail]),"Stale head descriptor");
      assert(!head.units.some(u=>u.id.startsWith("brake_levers")));
      for(const key of ["fork","steerer","legL","legR","upper","lower","stem","bar"])
        assert(head.units.some(u=>u.id===head.keys[key]),key);
      const rigid=fork==="rigid_carbon_fork";
      const headPlan=planHead({...head.frame,level:"part",progress:1,selectedId:"g1.faceBolt0L"});
      assert.ok(!headPlan.fault,headPlan.fault);
      if(detail!=="builtin")assert.ok(Math.abs(headPlan.offsets.get("g1.faceBolt0L").elements[12]-.074)<1e-8);
      assert.equal(!!head.keys.arch,!rigid);
      for(const [selection,n] of [[base,1],[{...base,"slot.drivetrain_rear":"single_speed_kit"},0],
        [{...base,"slot.seatpost":"dropper_post_internal","slot.drivetrain_front":"crankset_2x_36_26t",
          "slot.rear_frame":"full_sus_horst_29","slot.wheelset":"wheelset_275_qr_tube"},3]]){
        const body=await loadBody(selection,new AbortController().signal,head,detail==="high"?"high":"low");
        try{
          assert.ok(body.a);
          assert.deepEqual(body.stats(),{starts:2,releases:0,refs:2});
          assert.ok(body.items.some(i=>i.unit.id==="frame.down_tube"));
          assert.equal(body.items.some(i=>i.unit.id==="frame.dropout_left"),selection["slot.rear_frame"]==="full_sus_horst_29");
          const rear=body.items.find(i=>i.unit.id==="rear_shock");
          assert.equal(!!rear,selection["slot.rear_frame"]==="full_sus_horst_29");
          if(rear){
            const {unit,anchor}=rear;
            const ring=unit.mesh.getObjectByName("rear_shock/sag-ring");
            assert.equal(body.pick(ring),"rear_shock");
            const rest=ring.position.clone(),pivot=unit.mesh.position.clone();
            applyShockSag(unit,1);
            const stop=ring.position.clone(),delta=rest.clone().sub(stop);
            assert.ok(delta.length()>.03);
            assert.ok(delta.normalize().distanceTo(new Vector3(...anchor.axisLocal))<1e-7);
            for(const u of [.2,.35,3,-1,NaN,0]){
              applyShockSag(unit,u);
              const pos=rest.clone().lerp(stop,Math.max(0,Math.min(1,u||0)));
              assert.ok(pos.distanceTo(ring.position)<1e-7);
              assert.deepEqual(pivot,unit.mesh.position);
            }
            sag++;
          }
          const lines=controlLines(body);
          for(const {from} of lines){
            const host=body.knowledge.get(from);
            for(const level of ["local","part"]){
              const plan=planBike({...head.frame,level,progress:1},body,host);
              assert.ok(plan.visible.has(from) && plan.focus.has(from));
              assert.equal(plan.visible.has("handlebar_grips"),level==="local");
            }
          }
          assert.equal(lines.length,n);
          const {frame,visible}=planBike({...head.frame,level:"assembly",progress:0},body,"");
          for(const angleDeg of detail==="builtin"?[0]:[-40,0,40]){
            const compressionMm=rigid || detail==="builtin"?0:30;
            const pose=solveFront(frame,new Set(),{angleDeg,compressionMm,linesHidden:true});
            assert.deepEqual(pose.actual,{angleDeg,compressionMm},pose.limits.join());
            const {world}=compose(frame,{motion:()=>pose.offsets});
            body.display(world,visible,"");
            hoses.update(scene,body,world,true);
            assert.equal(scene.children.filter(o=>o.visible).length,n+2);
            for(const {from,to,start,end,points,side} of lines) {
              assert.ok(world.has(to)&&world.has(from));
              const item=body.items.find(i=>i.anchor.partId===from);
              assert.ok(item.unit.mesh.visible);
              assert.equal(body.pick(item.unit.mesh),item.part.partId);
              assert.ok(points.flat().every(Number.isFinite));
              const moved=new Vector3().setFromMatrixPosition(world.get(from));
              assert.equal(moved.distanceTo(new Vector3(...start))>.005,!!angleDeg);
              const mesh=scene.getObjectByName("control-line-"+side);
              const path=mesh.geometry.parameters.path;
              assert.ok(mesh.visible);
              for(const [u,key,rest,port] of [[0,from,start,points[0]],[1,to,end,points.at(-1)]]) {
                const offset=world.get(key).clone().multiply(new Matrix4().makeTranslation(...rest.map(k=>-k)));
                assert.ok(path.getPoint(u).distanceTo(new Vector3(...port).applyMatrix4(offset))<1e-7);
              }
              assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite));
              controls++;
            }
          }
          hoses.update(scene,body,new Map(),false);
          assert(!scene.children.some(o=>o.visible));
          builds++;
        }finally{
          body.close();body.close();
          assert.deepEqual(body.stats(),{starts:2,releases:2,refs:0});
        }
      }
    }finally{head.release()}
  }
  if(process.argv.includes("--write"))writeFileSync(file,JSON.stringify(assets)+"\n");
  if(!process.argv.includes("--write")){
    const {openSlot}=await load("v4/head/model");
    for(const {variantId:fork} of forks) {
      const slot=openSlot(fork,{x:0,y:0,width:800,height:500},"both");
      const choice=await slot.select("high");
      assert.equal(choice.detail,"builtin");
      assert.equal(choice.failures.length,2);
      assert.equal(choice.model.asset.assetId,assets[fork].builtin.assetId);
      slot.clear();
    }
  }
  hoses.release();
  assert.equal(scene.children.length,0);
  console.log({builds,controls,sag});
}finally{await server.close()}

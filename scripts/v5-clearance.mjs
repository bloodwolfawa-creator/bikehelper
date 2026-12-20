// Exercise actual fitted geometry with the ride's armature and absolute wheel poses.
// Samples screen for intersections with the swept tyre envelope, not certification.
import assert from "node:assert/strict";
import {Scene,Vector3,Box3,Matrix4} from "three";
import {load,vite} from "./v4-chain-fixture.mjs";

try{
  const {createHead}=await load("assets/head/geometry/index");
  const {loadBody}=await load("v4/integration/body");
  const {Motion}=await load("v4/integration/motion");
  const {compose}=await load("v4/foundation/frame");
  const {planBike}=await load("v4/integration/plan");
  const {mm}=await load("engine/frameDatums");
  const {roadBar}=await load("data/road");
  const {defaultFit}=await load("v5/rider/fit");
  const {RiderRig}=await load("v5/rider/Rig");
  const {applySuspension,restoreSuspension}=await load("v5/suspension/articulation");
  const {Equipment,extraKey}=await load("v5/equipment/Equipment");
  const {families,factory,presets,sealed,quick,coil}=await load("v5/equipment/plans");
  const {catalogue,mounted,mounts,normalize,capacity,travel,slide,load:pack}=await load("v5/equipment/catalog");
  const fixture=[
    {rack:"rails",deck:"basket",saddle:"roll",left:"large",right:"large",tail:"wide",front:"basket",extension:"aero",
      forkLeft:"dry",forkRight:"large",rearGuard:"arc",frontGuard:"arc",triangle:"half",top:"long",bottle:"large",reserve:"large",stand:"leg"},
    {forkLeft:"large",forkRight:"half",rack:"rails",deck:"trunk",saddle:"mini",front:"roll",extension:"aero",tail:"wide",mirror:"right"},
    {forkLeft:"half",forkRight:"dry",rack:"beam",saddle:"roll",front:"box",extension:"aero",head:"beam",tail:"post",rearGuard:"arc"},
    {rack:"rails",deck:"basket",left:"large",right:"large",tail:"wide",triangle:"wedge",top:"long",
      bottle:"large",reserve:"large",frontGuard:"arc",rearGuard:"arc",stand:"leg",extension:"horn",front:"box",head:"twin",bell:"brass"},
    {rack:"rails",deck:"trunk",left:"small",right:"small",tail:"post",triangle:"half",top:"zip",
      bottle:"half",reserve:"half",frontGuard:"short",rearGuard:"short",front:"roll",head:"beam",bell:"alloy",mirror:"right"},
    {rack:"beam",deck:"trunk",frontGuard:"short",rearGuard:"short",extension:"aero",mirror:"left"},
    {saddle:"mini",tail:"wide",reserve:"half",front:"box",rearGuard:"short",mirror:"left"},
    {saddle:"roll",tail:"post",front:"roll",rearGuard:"arc"},
    {tail:"post",rearGuard:"short",frontGuard:"short"},
  ];
  const cases=[
    {saddle:675,offset:-30,frame:-25,stem:125,rise:-18,front:60,rear:120,angle:0},
    {saddle:675,offset:-30,frame:25,stem:45,rise:-18,front:60,rear:120,angle:-12},
    {saddle:830,offset:30,frame:25,stem:125,rise:30,front:0,rear:0,angle:12},
    {front:24,rear:54,angle:0},
    {saddle:675,offset:30,frame:-25,stem:75,rise:-18,front:60,rear:120,angle:18,axis:14},
    {saddle:675,offset:-30,frame:-25,stem:125,rise:-18,front:60,rear:120,angle:-18,axis:-14},
  ];
  const seen=new Set(),minimum={},problems=[];
  let count=0,frames=0;
  const xyz=new Vector3(),relative=new Matrix4(),extents=new Box3();
  const examples=families.map(factory);
  for(const [family,patch] of [
    ["软尾山地车",{"slot.wheelset":sealed}],
    ["硬尾山地车",{"slot.wheelset":quick,"slot.fork":coil}],
    ["公路车",{"road.width":"32","road.bar":"380"}]
  ]){
    const spec=factory(family);Object.assign(spec.slots,patch);examples.push(spec);
  }
  for(const {slots,kit,family} of examples){
    const soft=slots["slot.rear_frame"]==="full_sus_horst_29";
    const head=await createHead("low",{...slots,"slot.rear_frame":"hardtail_alloy_29"});
    const body=await loadBody(slots,new AbortController().signal,head,"low");
    const scene=new Scene(),rig=new RiderRig(scene),motion=new Motion(body);
    const bike={body,additional:new Map()},gear=new Equipment(scene,bike,false);
    const wheels=["front","rear"].map(side=>{
      const ground=body.ground[side],box=new Box3();
      for(const obj of ground.tyre.children){
        obj.geometry.computeBoundingBox();box.union(obj.geometry.boundingBox);
      }
      return {side,id:ground.id,outer:ground.radius,half:Math.max(-box.min.z,box.max.z)};
    });
    try{
      const plan=planBike({...head.frame,progress:0,level:"assembly",selectedId:null,camera:"auto",
        safeArea:{x:0,y:0,width:1200,height:750},occlusions:[]},body,"");
      for(const parts of [kit.parts,...fixture])for(const end of [0,1,2]){
        let test=normalize(slots,{parts});
        if(end)for(const k of mounted(test))if(travel[k])test=slide(test,k,travel[k][end]);
        for(const k of mounted(test))test=pack(test,k,capacity(test,k));
        gear.sync({family,slots,kit:test});
        assert.equal(bike.additional.size,mounted(test).length);
        for(const [id,entry] of bike.additional){
          const key=extraKey(id),tag=key+"/"+entry.variant;
          if(!seen.has(tag)){
            const {position,normal,color}=entry.mesh.geometry.attributes;
            assert(position.count>12&&color.count===position.count&&normal.count===position.count,tag);
            for(const attr of [position,color,normal])assert(attr.array.every(Number.isFinite),tag+" invalid vertex");
            seen.add(tag);
          }
        }
        for(const cfg of cases){
          const fit={...defaultFit,...presets[family].fit,...cfg,barWidth:roadBar(slots)};
          const sample=motion.sample(plan.frame,plan.offsets,1/48,true,
            {angleDeg:cfg.angle,compressionMm:slots["slot.fork"].includes("rigid")?0:cfg.front},false);
          const {world}=compose(sample.presented,{explode:()=>sample.explode,motion:sample.motion});
          if(soft)applySuspension(body,world,cfg.rear,{mainMm:cfg.axis??0,rockerMm:-(cfg.axis??0)});
          rig.update(world,body,fit,new Set(plan.visible));
          gear.place(world,fit);
          for(const [id,{mesh,box,variant}] of bike.additional){
            assert(mesh.matrix.elements.every(Number.isFinite),id);
            const attr=mesh.geometry.attributes.position,tag=id+"/"+variant;
            for(const {id:key,side,outer,half} of wheels){
              relative.copy(world.get(key)).invert().multiply(mesh.matrix);
              extents.copy(box).applyMatrix4(relative);
              if(extents.min.z>half||extents.max.z< -half)continue;
              let gap=Infinity;
              for(let i=0;i<attr.count;i++){
                xyz.fromBufferAttribute(attr,i).applyMatrix4(relative);
                if(Math.abs(xyz.z)>half)continue;
                const r=Math.hypot(xyz.x,xyz.y);
                if(r>outer-.16)gap=Math.min(gap,(r-outer)/mm(1));
              }
              if(!Number.isFinite(gap))continue;
              minimum[tag]=Math.min(minimum[tag]??Infinity,gap);
              // The rear mudguard occupies the first 15.6 mm above the
              // tread in this model. Keep the bags and lights above it.
              const guard=side==="rear"&&test.parts.rearGuard&&["gear.tail","gear.saddle"].includes(id);
              if(gap<(guard?16:-.05))problems.push([family,tag,side,end,cfg.saddle,cfg.stem,gap.toFixed(1)]);
            }
            count++;
          }
          frames++;sample.commit();
        }
      }
      gear.sync(undefined);assert.equal(bike.additional.size,0);
    }finally{
      gear.dispose();rig.dispose();restoreSuspension(body);motion.rolling.dispose();body.close();head.release();
    }
    assert.equal(scene.children.length,0,family+" left temporary meshes");
  }
  const expected=mounts.flatMap(k=>catalogue[k].choices.map(item=>k+"/"+item.id));
  assert.deepEqual(expected.filter(k=>!seen.has(k)),[]);
  console.log({frames,count,options:seen.size,closest:Object.entries(minimum).sort((a,b)=>a[1]-b[1]).slice(0,10)});
  if(problems.length)console.log("tyre overlap",problems.slice(0,20));
  assert.equal(problems.length,0);
}finally{await vite.close()}

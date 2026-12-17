// Inspect the road frame, tyre envelopes and wheel motion at both detail
// levels. MTB and road share hubs and pivots, never a mutable geometry.
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { MeshBVH } from "three-mesh-bvh";
import { load, vite, defaultSelection } from "./v4-chain-fixture.mjs";

const { roadSelection, ROAD_WIDTH }=await load("data/road");
const { createFrame }=await load("assets/systems/frame/index");
const { createWheels }=await load("assets/systems/wheels/index");
const { createHead }=await load("assets/head/geometry/index");
const { RollingTune }=await load("v4/integration/rollingTune");
const { initialBrake }=await load("motion/brake/index");
const { RIM, mm }=await load("engine/frameDatums");
const near=(a,b,eps=1e-6)=>assert.ok(Math.abs(a-b)<eps,a+" != "+b);
function envelope(mesh){
  const p=mesh.geometry.attributes.position;
  let inner=Infinity,outer=0,width=0;
  for(let i=0;i<p.count;i++){
    const radius=Math.hypot(p.getX(i),p.getY(i));
    inner=Math.min(radius,inner);outer=Math.max(radius,outer);
    width=Math.max(width,Math.abs(p.getZ(i)));
  }
  return {inner,outer,width};
}

try{
  for(const detail of ["low","high"]){
    const head=await createHead(detail,roadSelection);
    const road=createFrame(detail,roadSelection,head);
    const mtb=createFrame(detail,defaultSelection);
    const variant=roadSelection["slot.wheelset"];
    const wheels=createWheels(variant,detail,true);
    const regular=createWheels(variant,detail);
    const tune=new RollingTune();
    const find=(w,name,side="rear")=>w.units.filter(u=>u.mesh.userData.wheel===side)
      .flatMap(u=>u.mesh.children).find(m=>m.name===name);
    try{
      assert.notEqual(mtb.asset.assetId,road.asset.assetId);
      assert.notEqual(regular.asset.assetId,wheels.asset.assetId);
      const frame=id=>road.units.find(u=>u.id===id);
      assert.ok(road.datums.SEAT[1]-mtb.datums.SEAT[1]>.3);
      assert.ok(road.datums.SEAT[1]-frame("frame.seatstay_left").origin[1]>.25);
      assert.equal(road.pick(frame("road.bottle_cage").mesh),"road.bottle_cage");
      const top=new Vector3(...road.datums.SEATPOST_TOP);
      assert.ok(frame("saddle.shell_nose").origin[0]>top.x);
      assert.ok(frame("saddle.shell_rear").origin[0]<top.x);
      for(const u of [...road.units,...wheels.units])u.mesh.traverse(mesh=>{
        if(!mesh.isMesh)return;
        for(const attr of Object.values(mesh.geometry.attributes))assert.ok(attr.array.every(Number.isFinite),mesh.name);
      });
      const trees=road.units.map(({mesh})=>new MeshBVH(mesh.geometry.clone()));
      for(const side of ["front","rear"]){
        const get=name=>find(wheels,name,side);
        const casing=envelope(get("casing")),tread=envelope(get("tread")),rim=envelope(get("rim"));
        near(2*casing.width,mm(ROAD_WIDTH));
        near(tread.outer,RIM+mm(ROAD_WIDTH));
        near(casing.inner,rim.outer);
        near(rim.outer-rim.inner,mm(45));
        near(rim.outer,RIM);
        assert.ok(tread.outer<envelope(find(regular,"tread",side)).outer);
        assert.ok(get("casing").userData.roadTyre);
        assert.ok(!find(regular,"casing",side).userData.roadTyre);
        assert.ok(envelope(get("push-cap")).outer<rim.inner);
        for(const suffix of ["left","right"]){
          const tip=envelope(get("spokes-"+suffix)).outer;
          assert.ok(tip>=rim.inner&&tip<=rim.inner+.005);
        }
        // The wheel in its installed pose must turn freely inside the frame.
        for(const tyre of [get("tread"),get("casing"),get("rim")]){
          tyre.updateWorldMatrix(true,false);
          const bounds=new MeshBVH(tyre.geometry.clone());
          for(const [i,u] of road.units.entries()){
            const other=u.mesh;
            const matrix=tyre.matrixWorld.clone().invert().multiply(other.matrixWorld);
            assert.ok(!bounds.intersectsGeometry(trees[i].geometry,matrix),[side,tyre.name,u.id].join(" / "));
          }
        }
      }
      const rim=find(wheels,"rim");
      const original=rim.geometry;
      const axes=initialBrake();
      const body={wheels,selection:roadSelection};
      const apply=()=>tune.apply(body,axes,{state:axes,rear:{}},new Map(),0,false,false);
      tune.setTuning({wheel_truing:{lateralRunout:.5}});
      apply();
      assert.notEqual(rim.geometry,original);
      assert.ok(envelope(rim).width>envelope({geometry:original}).width+.005);
      tune.setTuning({});
      apply();
      assert.equal(rim.geometry,original);
      console.log("road",detail,"frame, seat, 700C envelope, deep rim, truing and restoration passed");
    }finally{
      tune.dispose();wheels.release();regular.release();mtb.release();road.release();head.release();
    }
  }
}finally{await vite.close()}

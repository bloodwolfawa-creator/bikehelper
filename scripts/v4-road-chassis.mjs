// Inspect the road frame, tyre envelopes and wheel motion at both detail
// levels. MTB and road share hubs and pivots, never a mutable geometry.
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { MeshBVH } from "three-mesh-bvh";
import { load, vite, defaultSelection } from "./v4-chain-fixture.mjs";

const { roadSelection, roadOptions, roadRollout }=await load("data/road");
const { createFrame }=await load("assets/systems/frame/index");
const { createWheels }=await load("assets/systems/wheels/index");
const { createHead }=await load("assets/head/geometry/index");
const { RollingTune }=await load("v4/integration/rollingTune");
const { initialBrake }=await load("motion/brake/index");
const { AssemblyResolver }=await load("data/assembly");
const { systems }=await load("v4/integration/systems");
const { RIM, AXLE_Y, mm }=await load("engine/frameDatums");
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

const find=(w,name,side="rear")=>w.units.filter(u=>u.mesh.userData.wheel===side)
  .flatMap(u=>u.mesh.children).find(m=>m.name===name);

function verifyWheels({wheels,selection,parts},regular,obstacles,depth,width){
  assert.notEqual(regular.asset.assetId,wheels.asset.assetId);
  for(const u of wheels.units)u.mesh.traverse(mesh=>{
    if(!mesh.isMesh)return;
    for(const attr of Object.values(mesh.geometry.attributes))assert.ok(attr.array.every(Number.isFinite),mesh.name);
  });
  for(const side of ["front","rear"]){
    const get=name=>find(wheels,name,side);
    const casing=envelope(get("casing")),tread=envelope(get("tread")),rim=envelope(get("rim"));
    near(2*casing.width,mm(width));
    near(tread.outer,RIM+mm(width));
    near(tread.outer*2*Math.PI/mm(1000),roadRollout(selection));
    near(casing.inner,rim.outer);
    near(rim.outer-rim.inner,mm(depth));
    near(rim.outer,RIM);
    const tyre=wheels.anchors.find(a=>a.wheel===side&&a.role==="tyre");
    near(tyre.visibleBox.min[1], AXLE_Y-tread.outer);
    assert.ok(parts.find(p=>p.partId===tyre.partId).nameZh.includes("700×"+width+"C"));
    assert.ok(tread.outer<envelope(find(regular,"tread",side)).outer);
    assert.ok(get("casing").userData.roadTyre);
    assert.ok(!find(regular,"casing",side).userData.roadTyre);
    assert.ok(envelope(get("push-cap")).outer<rim.inner);
    for(const suffix of ["left","right"]){
      const tip=envelope(get("spokes-"+suffix)).outer;
      assert.ok(tip>=rim.inner&&tip<=rim.inner+.005);
      const stripe=envelope(get(suffix+"-lip"));
      assert.ok(stripe.inner>rim.inner&&stripe.inner<rim.outer-mm(depth/2));
    }
    // Check against the blades and crown as well as the frame stays.
    for(const tyre of [get("tread"),get("casing"),get("rim")]){
      tyre.updateWorldMatrix(true,false);
      const bounds=new MeshBVH(tyre.geometry.clone());
      const local=tyre.matrixWorld.clone().invert();
      for(const {mesh,geometry} of obstacles){
        const matrix=local.clone().multiply(mesh.matrixWorld);
        assert.ok(!bounds.intersectsGeometry(geometry,matrix),
          [depth,width,side,tyre.name,mesh.name].join(" / "));
      }
    }
  }
}

function verifyTruing(tune,body){
  const rim=find(body.wheels,"rim");
  const original=rim.geometry;
  const axes=initialBrake();
  const apply=()=>tune.apply(body,axes,{state:axes,rear:{}},new Map(),0,false,false);
  tune.setTuning({wheel_truing:{lateralRunout:.5}});
  apply();
  assert.notEqual(rim.geometry,original);
  assert.ok(envelope(rim).width>envelope({geometry:original}).width+.005);
  tune.setTuning({});
  apply();
  assert.equal(rim.geometry,original);
}

try{
  for(const detail of ["low","high"]){
    const head=await createHead(detail,roadSelection);
    const road=createFrame(detail,roadSelection,head);
    const mtb=createFrame(detail,defaultSelection);
    const regular=createWheels(roadSelection["slot.wheelset"],detail);
    const tune=new RollingTune();
    try{
      assert.notEqual(mtb.asset.assetId,road.asset.assetId);
      const frame=id=>road.units.find(u=>u.id===id);
      assert.ok(road.datums.SEAT[1]-mtb.datums.SEAT[1]>.3);
      assert.ok(road.datums.SEAT[1]-frame("frame.seatstay_left").origin[1]>.25);
      assert.equal(road.pick(frame("road.bottle_cage").mesh),"road.bottle_cage");
      const top=new Vector3(...road.datums.SEATPOST_TOP);
      assert.ok(frame("saddle.shell_nose").origin[0]>top.x);
      assert.ok(frame("saddle.shell_rear").origin[0]<top.x);
      const fork=head.nodes.filter(({mesh})=>["blade","crown"].includes(mesh.name));
      assert.ok(fork.length>=3);
      const obstacles=[...road.units,...fork].map(({mesh})=>{
        for(const attr of Object.values(mesh.geometry.attributes))assert.ok(attr.array.every(Number.isFinite),mesh.name);
        // Reuse both acceleration trees when checking many different wheels.
        const geometry=mesh.geometry.clone();
        geometry.boundsTree=new MeshBVH(geometry);
        return {mesh,geometry};
      });
      const ids=new Set();
      for(const depth of roadOptions["road.rim"])for(const width of roadOptions["road.width"]){
        const selection={...roadSelection,"road.rim":String(depth),"road.width":String(width)};
        const body=systems(head,selection,AssemblyResolver(selection),detail);
        try{
          ids.add(body.wheels.asset.assetId);
          verifyWheels(body,regular,obstacles,depth,width);
          verifyTruing(tune,body);
        }finally{tune.dispose();body.release()}
      }
      assert.equal(ids.size,12);
      console.log("road",detail,"frame, seat, 12 rim/tyre pairs, fork clearance, truing and restoration passed");
    }finally{
      regular.release();mtb.release();road.release();head.release();
    }
  }
}finally{await vite.close()}

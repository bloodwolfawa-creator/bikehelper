import assert from "node:assert/strict";
import { Matrix4, PerspectiveCamera, Scene, Vector3 } from "three";
import { defaultSelection, vite, load } from "./v4-chain-fixture.mjs";

const point=(x,y,z)=>new Vector3(x,y,z);
const near=(a,b,e=1e-7)=>assert.ok(Math.abs(a-b)<e,a+" != "+b);
try {
  const {createHead}=await load("assets/head/geometry/index");
  const {loadBody}=await load("v4/integration/body");
  const {Motion}=await load("v4/integration/motion");
  const {compose}=await load("v4/foundation/frame");
  const {planBike}=await load("v4/integration/plan");
  const {roadSelection,roadBar}=await load("data/road");
  const {mm,HEAD}=await load("engine/frameDatums");
  const {defaultFit,skeleton,grip,riderCentre,stemOffset,aeroPad}=await load("v5/rider/fit");
  const {presets}=await load("v5/equipment/plans");
  let contacts=0;
  for(const preset of [{},presets["计时公路车"].fit])for(const arm of [52,60,67,74,83]){
    const fit={...defaultFit,...preset,arm,extension:"aero"};
    const bar=stemOffset(fit).add(point(.89,HEAD[1]+.19,0));
    const pose=skeleton(fit,true,0);
    near(pose.metrics.padGap,0);
    for(const {shoulder,elbow,hand,side} of pose.sides){
      near(shoulder.distanceTo(elbow),mm(arm*10)*.482);
      near(hand.distanceTo(elbow),mm(arm*10)*.518);
      const from=elbow.clone().sub(bar),to=hand.clone().sub(bar);
      const u=Math.max(0,(aeroPad.x-from.x)/(to.x-from.x));
      const contact=from.lerp(to,u);
      assert(Math.abs(contact.x-aeroPad.x)<.1075);
      assert(Math.abs(contact.z-side*aeroPad.z)<.1025);
      near(contact.y-.089,aeroPad.y+aeroPad.depth/2,.005);
      contacts++;
    }
  }
  console.log(contacts,"forearm contacts over both pads and two cockpit setups passed");
  let lifted=0;
  for(const road of [true,false])for(const height of [145,175,205])for(const saddle of [675,710,830])for(let i=0;i<48;i++){
    const fit={...defaultFit,height,saddle};
    const pose=skeleton(fit,road,i*Math.PI/24,undefined,undefined,true);
    const previous=skeleton(fit,road,i*Math.PI/24);
    near(pose.metrics.legGap,previous.metrics.legGap);
    for(const [j,leg] of pose.sides.entries()){
      near(leg.knee.distanceTo(leg.hip),mm(fit.thigh*10));
      near(leg.knee.distanceTo(leg.ankle),mm(fit.shank*10));
      near(leg.foot.distanceTo(leg.pedal),leg.legGap);
      near(leg.pedal.distanceTo(previous.sides[j].foot),0);
      if(leg.legGap>mm(1))lifted++;
    }
  }
  assert(lifted>0);console.log("Measured seat reach, rigid limb lengths, independent pedal path and",lifted,"separations passed");
  const {rearPose,pivotRange}=await load("v5/suspension/kinematics");
  const {RiderRig}=await load("v5/rider/Rig");
  const scene=new Scene(),rig=new RiderRig(scene);
  let frames=0;
  for(const sel of [defaultSelection,{...defaultSelection,"slot.rear_frame":"full_sus_horst_29"},
    roadSelection,{...roadSelection,"road.bar":"440"}]){
    const road=sel["bike.type"]==="road",soft=sel["slot.rear_frame"]==="full_sus_horst_29";
    const head=await createHead("low",{...sel,"slot.rear_frame":"hardtail_alloy_29"});
    const body=await loadBody(sel,new AbortController().signal,head,"low");
    const motion=new Motion(body);
    const cg=pose=>riderCentre({...defaultFit,pose},road);
    assert.ok(cg("descent").x<cg("seated").x&&cg("seated").x<cg("stand").x);
    assert.ok(cg("stand").y>cg("seated").y);
    if(road)assert.ok(cg("drops").y<cg("seated").y);
    try {
      const plan=planBike({...head.frame,progress:0,level:"assembly",selectedId:null,camera:"auto",
        safeArea:{x:0,y:0,width:1200,height:750},occlusions:[]},body,"");
      for(const pose of (road?["seated","stand","descent","drops"]:["seated","stand","descent"])){
        const eye=new PerspectiveCamera(107,1.2,.01,96);
        for(let i=0;i<48;i++) {
          const f={...defaultFit,pose,joints:i%2===0};
          const theta=2*Math.PI*i/48;
          const s=skeleton(f,road,theta);
          for(const leg of s.sides){
            near(leg.hip.distanceTo(leg.knee),mm(f.thigh*10));
            near(leg.knee.distanceTo(leg.ankle),mm(f.shank*10));
            near(leg.shoulder.distanceTo(leg.elbow)+leg.elbow.distanceTo(leg.hand),mm(f.arm*10));
          }
          const sample=motion.sample(plan.frame,plan.offsets,1/48,true,
            {angleDeg:12*Math.cos(theta),compressionMm:road?0:24+20*Math.sin(theta)},false);
          const {world}=compose(sample.presented,{explode:()=>sample.explode,motion:sample.motion});
          const pitch=new Matrix4().makeRotationZ(-.12).setPosition(.02,.1,0);
          for(const key of world.values())key.premultiply(pitch);
          const visible=new Set(plan.visible);
          const backup=i===0?new Map(Array.from(world,([id,m])=>[id,m.clone()])):null;
          const metrics=rig.update(world,body,f,visible);
          const stem=world.get("stem"),bars=world.get("handlebar_grips");
          near(new Vector3().setFromMatrixPosition(stem).distanceTo(new Vector3().setFromMatrixPosition(bars)),mm(f.stem));
          assert.ok(metrics.knee>60&&metrics.knee<170&&metrics.lookAt.x>metrics.eye.x);
          near(metrics.legGap,0);
          near(metrics.armGap,0);
          eye.position.copy(metrics.eye);eye.lookAt(metrics.lookAt);eye.updateMatrixWorld();
          assert.equal(visible.has("frame.seat_tube"),!soft);
          scene.updateMatrixWorld(true);
          const origin=name=>scene.getObjectByName(name).getWorldPosition(new Vector3());
          for(const [side,name] of [[1,"Right"],[-1,"Left"]]){
            const shaft=point(mm(f.crank)/Math.SQRT2*side,-mm(f.crank)/Math.SQRT2*side,.29*side)
              .applyMatrix4(world.get("pedals"));
            near(origin(name+" / shoe").distanceTo(shaft),0);
            const bar=point(...body.anchors.find(a=>a.partId==="handlebar_grips").world.slice(12));
            const hand=grip(f,road,side,roadBar(sel)).sub(bar).applyMatrix4(world.get("handlebar_grips"));
            near(origin(name+" / glove").distanceTo(hand),0);
            const projected=hand.project(eye);
            assert.ok(Math.abs(projected.x)<1&&Math.abs(projected.y)<1,"rider view misses "+name+" hand");
          }
          const plate=origin("Pedal platform");
          near(plate.distanceTo(origin("Right / shoe")),0);
          const post=world.get("seatpost.post");
          assert.ok(post.determinant()>0);
          if(soft){
            const tube=scene.getObjectByName("V5 / split seat tube");
            const pos=tube.geometry.attributes.position;
            if(i===0&&pose==="seated"){
              const eyes=[];
              for(const rockerMm of [-pivotRange,0,pivotRange])for(const mainMm of [-pivotRange,pivotRange])
                for(let t=0;t<=120;t+=3)eyes.push(rearPose(t,{mainMm,rockerMm}).eye);
              let clearance=Infinity,outer=0;
              for(let j=0;j<pos.count;j++){
                const x=pos.getX(j),y=pos.getY(j),z=pos.getZ(j);
                if(y<1||y>1.6)continue;
                outer=Math.max(outer,Math.abs(z));
                for(const p of eyes)clearance=Math.min(clearance,Math.hypot(x-p.x,y-p.y));
              }
              assert(clearance>.018,"moving eye intersects frame at "+clearance);
              assert(outer<.161-.015,"rocker cheek hits frame at "+outer);
              console.log("Shock eye and rocker clearances",clearance-.018,.161-.015-outer);
            }
            for(let j=0;j<pos.count;j++){
              const distance=Math.hypot(pos.getX(j)+1.27,pos.getY(j)-1.163);
              if(Math.abs(pos.getZ(j))<.065)assert.ok(distance>.89023,"tyre clearance "+distance);
            }
          }
          if(i===0){
            const a=origin("Right / glove"),shoe=origin("Right / shoe"),seat=world.get("saddle").clone();
            const w=backup;
            const changed={...f,frame:25,saddle:740,offset:15,crank:175,stem:100,rise:19};
            rig.update(w,body,changed,new Set(plan.visible));
            near(new Vector3().setFromMatrixPosition(w.get("stem")).distanceTo(new Vector3().setFromMatrixPosition(w.get("handlebar_grips"))),mm(changed.stem));
            scene.updateMatrixWorld(true);
            assert.ok(origin("Right / glove").distanceTo(a)>mm(20));
            near(origin("Right / shoe").distanceTo(shoe),mm(5));
            assert.ok(new Vector3().setFromMatrixPosition(seat).distanceTo(new Vector3().setFromMatrixPosition(w.get("saddle")))>mm(23));
            assert.ok(w.get("frame.top_tube").determinant()>0);
            rig.hide();
            assert.ok(!rig.head.parent.visible);
          }
          sample.commit();
          frames++;
        }
      }
      console.log(road?"road "+roadBar(sel):soft?"full suspension":"hardtail","contact, fit and motion passed");
    }finally{motion.rolling.dispose();body.close();head.release()}
  }
  rig.dispose();assert.equal(scene.children.length,0);
  console.log(frames,"poses passed");
}finally{await vite.close()}

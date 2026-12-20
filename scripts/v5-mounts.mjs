import assert from "node:assert/strict";
import { Matrix4, Vector3 } from "three";
import { vite,load,defaultSelection } from "./v4-chain-fixture.mjs";
const {createHead}=await load("assets/head/geometry/index");
const {loadBody}=await load("v4/integration/body");
const {Motion}=await load("v4/integration/motion");
const {planBike}=await load("v4/integration/plan");
const {compose}=await load("v4/foundation/frame");
const {applySuspension,restoreSuspension}=await load("v5/suspension/articulation");
const {mountBrakes}=await load("v5/brackets");
const {inventory}=await load("v5/workshop/mount");
const {calibrationPreview}=await load("v5/workshop/calibration");
const {roadSelection}=await load("data/road");
const {quick,cable,rigid}=await load("v5/equipment/plans");
const {mm}=await load("engine/frameDatums");
const origin=m=>new Vector3().setFromMatrixPosition(m);
const near=(a,b,e=1e-6)=>assert(Math.abs(a-b)<e,a+" != "+b);
const same=(a,b)=>a.elements.forEach((v,j)=>near(v,b.elements[j]));
let count=0;
async function check(sel){
  const head=await createHead("low",{...sel,"slot.rear_frame":"hardtail_alloy_29"});
  const body=await loadBody(sel,new AbortController().signal,head,"low");
  const motion=new Motion(body);
  const release=mountBrakes(body);
  const bracket=side=>body.items.map(i=>i.unit.mesh.getObjectByName("lab.mount."+side)).find(Boolean);
  const front=bracket("front"),rear=bracket("rear");
  assert(front&&rear);
  try{
    const plan=planBike({...head.frame,progress:0,level:"assembly",selectedId:null,camera:"auto",
      safeArea:{x:0,y:0,width:1200,height:750},occlusions:[]},body,"");
    let relation,frontRadius;
    for(let i=0;i<=24;i++){
      const t=i/24;
      const sample=motion.sample(plan.frame,plan.offsets,1/60,true,{angleDeg:30*Math.sin(t*Math.PI*2),compressionMm:60*t},false);
      const {world}=compose(sample.presented,{explode:()=>sample.explode,motion:sample.motion});
      applySuspension(body,world,120*t);
      body.display(world,plan.visible,"");
      sample.displayChain();
      for(const {unit} of body.items)unit.mesh.updateMatrixWorld(true);
      sample.commit();
      const fixed=world.get("frame.dropout_left")??world.get("frame.bottom_bracket_shell");
      const relative=fixed.clone().invert().multiply(rear.matrixWorld);
      if(!relation)relation=relative;else same(relative,relation);
      const dist=origin(world.get(body.ground.front.id)).distanceTo(origin(front.matrixWorld));
      if(!frontRadius)frontRadius=dist;else near(dist,frontRadius);
      near(dist,Math.hypot(.115,.14,.116));
      count++;
    }
    restoreSuspension(body);
    // A loose cassette can be probed without pedalling. Reload every
    // virtual carrier and pin from the same paused pose on each sample.
    const still=motion.sample(plan.frame,plan.offsets,0,false,{angleDeg:0,compressionMm:0},false);
    const rest=compose(still.presented,{explode:()=>still.explode,motion:still.motion}).world;
    const chains=body.items.map(i=>i.unit).filter(u=>u.mesh.isInstancedMesh&&/^chain_(1x|12s)$/.test(u.id));
    const pins=chains[3].mesh.instanceMatrix.array,base=pins.slice();
    const cassette=body.anchors.filter(a=>/^(cassette|cassette_12s)$/.test(a.hostId??a.partId));
    assert(cassette.length);
    for(const d of [.08,-1.35,1.35,-.44,.06,0]){
      const world=new Map([...rest].map(([id,m])=>[id,m.clone()]));
      applySuspension(body,world,0,undefined,mm(d));
      for(const {partId} of cassette)near(world.get(partId).elements[14]-rest.get(partId).elements[14],mm(d));
      const shifts=Array.from({length:pins.length/16},(_,j)=>pins[16*j+14]-base[16*j+14]);
      near(Math.max(...shifts),Math.max(0,mm(d)));near(Math.min(...shifts),Math.min(0,mm(d)));
    }
    assert.deepEqual(pins,base);restoreSuspension(body);
    const {rows}=inventory({body,model:head,additional:new Map()});
    const preview=calibrationPreview(body,rows);
    const groups=key=>rows.filter(r=>r.key===key);
    const root=k=>groups(k)[0].root;
    const barrel=root("rd").getObjectByName("drive.adjuster");
    assert(barrel,"missing cable adjuster");
    const originals=new Map();
    for(const row of rows)row.root.traverse(m=>{if(m.isMesh)originals.set(m,m.geometry)});
    const matrix0=barrel.matrix.clone(),brake0=rear.matrixWorld.clone();
    const paint=(id,v)=>{
      for(const r of rows)r.root.matrix.copy(r.rest);
      preview.apply(id,v);
      for(const r of rows)r.root.updateMatrixWorld(true);
    };
    for(const key of ["rd","rearBrake","crank","rearRim","cassette","brakeLevers","preload"]){
      assert(groups(key).length>0,"missing "+key);
      for(const v of [-1,.25,1,-.5,1.65,0]){
        paint(key,v);
        const before=rows.map(r=>r.root.matrix.clone());
        paint(key,v);
        for(const [i,r] of rows.entries()){
          same(r.root.matrix,before[i]);
          const permitted=key==="cassette"?["rearRim","rearTyre","rearDisc"]:["rearBrake","brakeLevers","preload"].includes(key)?[key]:[];
          if(!permitted.includes(r.key))same(r.root.matrix,r.rest);
        }
        if(key==="rd")near(origin(barrel.matrix).distanceTo(origin(matrix0)),mm(Math.abs(v)));
        if(key==="rearBrake"){
          same(rear.matrixWorld,brake0);
          const d=rear.parent.matrix.elements[14]-brake0.elements[14];
          assert(d>=-.001201&&d<=.002301);
          if(v)assert(d*v>0);
        }
        if(key==="cassette"){
          for(const r of groups("rearRim"))near(origin(r.root.matrix).distanceTo(origin(r.rest)),0);
          if(v)assert(groups("rearRim").some(r=>!r.root.matrix.equals(r.rest)));
        }
        if((key==="rearRim"||key==="crank")&&v){
          let max=0;
          for(const [m,g] of originals){
            if(m.geometry===g)continue;
            const a=m.geometry.attributes.position,b=g.attributes.position;
            for(let j=0;j<a.count;j++){
              const dist=Math.abs(a.getZ(j)-b.getZ(j));
              if(key==="rearRim"?b.getY(j)<.11:b.getZ(j)>-.09)near(dist,0);
              max=Math.max(max,dist);
            }
          }
          near(max,Math.abs(v)*mm(key==="rearRim"?2:1.25));
        }
      }
      paint("",0);same(barrel.matrix,matrix0);
      for(const [m,g] of originals)assert(m.geometry===g,"leaked preview geometry");
      for(const r of rows)same(r.root.matrix,r.rest);
    }
    preview.clear();
    console.log(body.frameId,body.drivetrain.config,sel["slot.wheelset"],"seven installed calibration assemblies passed");
  }finally{
    release();assert(!bracket("front")&&!bracket("rear"));
    restoreSuspension(body);motion.rolling.dispose();body.close();head.release();
  }
}
try{
  for(const sel of [defaultSelection,{...defaultSelection,"slot.rear_frame":"full_sus_horst_29"},
      {...defaultSelection,"slot.wheelset":quick,"slot.brakes":cable,"slot.fork":rigid},roadSelection])await check(sel);
  console.log(count,"steering, fork and dropout attachment poses passed");
}finally{await vite.close()}

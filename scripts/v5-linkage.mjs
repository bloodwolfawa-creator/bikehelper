import assert from "node:assert/strict";
import { Vector3 } from "three";
import { vite, load, defaultSelection, fixtures, pitch, AXLE_Y, REAR_X } from "./v4-chain-fixture.mjs";

const {createHead}=await load("assets/head/geometry/index");
const {loadBody}=await load("v4/integration/body");
const {Motion}=await load("v4/integration/motion");
const {planBike}=await load("v4/integration/plan");
const {compose}=await load("v4/foundation/frame");
const {mm}=await load("engine/frameDatums");
const {applySuspension,restoreSuspension}=await load("v5/suspension/articulation");
const {rearPose,stockDesign,maxTravel,pivotRange,axle,horst,fixedEye,seatStay,movingEye}=await load("v5/suspension/kinematics");
const {advance,initial,defaults}=await load("v5/physics");
const near=(a,b,eps=1e-7)=>assert(Math.abs(a-b)<eps,`${a} != ${b}`);
const gap=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const point=new Vector3();
const corners=[stockDesign,...[-pivotRange,pivotRange].flatMap(mainMm=>[-pivotRange,pivotRange].map(rockerMm=>({mainMm,rockerMm})))];

function sweep(){
  let poses=0;
  for(let mainMm=-pivotRange;mainMm<=pivotRange;mainMm+=2)
    for(let rockerMm=-pivotRange;rockerMm<=pivotRange;rockerMm+=2){
      const design={mainMm,rockerMm};
      const z=rearPose(0,design);
      near(z.x,REAR_X);near(z.y,AXLE_Y);
      near(z.shockMm,0);near(z.chainGrowthMm,0);
      let previous=z;
      for(let t=1;t<=maxTravel;t++){
        const p=rearPose(t,design);
        poses++;
        near(p.y,AXLE_Y+mm(t));
        near(gap(p.main,p.horst),gap(z.main,horst));
        near(gap(p.horst,p.seatStay),gap(horst,seatStay));
        near(gap(p.rocker,p.seatStay),gap(z.rocker,seatStay));
        near(gap(p.horst,p),gap(horst,axle));
        near(gap(p.eye,p.rocker),gap(movingEye,z.rocker));
        near(gap(p.eye,p.seatStay),gap(movingEye,seatStay));
        near(gap(p.eye,fixedEye),p.shockLength);
        assert(p.shockMm>previous.shockMm&&p.shockLength>.20);
        assert(p.chainGrowthMm>previous.chainGrowthMm);
        assert(Number.isFinite(p.antiSquat)&&p.kickbackDeg>0);
        assert(p.leverage>1&&p.leverage<5);
        near((p.shockMm-previous.shockMm),1/rearPose(t-.5,design).leverage,.00008);
        previous=p;
      }
    }
  const sample=d=>{
    const f=initial(defaults);
    for(let i=0;i<300;i++)advance(f,defaults,t=>rearPose(t,d));
    return f.rear;
  };
  assert(Math.abs(sample(stockDesign)-sample(corners[1]))>1);
  assert.notEqual(rearPose(40,stockDesign,32,11).antiSquat,rearPose(40,stockDesign,32,51).antiSquat);
  console.log(poses,"four-bar poses and dynamic feedback passed");
}

let worstSag=0;
function checkStrands(original,pins) {
  // The installed upper and return runs span the front and rear clusters.
  // Ignore the wrap and its two neighbouring links at each end.
  const n=pins.length/16;
  const x=i=>original[16*((i+n)%n)+12];
  const y=i=>original[16*((i+n)%n)+13];
  let strands=0;
  for(let i=0;i<n;i++){
    if((x(i)+.75)*(x(i+1)+.75)>0||x(i+1)===-.75)continue;
    const straight=j=>Math.abs((x(j)-x(j-1))*(y(j+1)-y(j))-(x(j+1)-x(j))*(y(j)-y(j-1)))<pitch**2*.008;
    let a=i,b=i+1;
    while(a>i-n&&straight(a))a--;
    while(b<i+n&&straight(b))b++;
    if(b-a<14)continue;
    strands++;a+=3;b-=3;
    const point=(j,k)=>pins[16*((j+n)%n)+12+k];
    const dx=point(b,0)-point(a,0),dy=point(b,1)-point(a,1);
    for(let j=a+1;j<b;j++){
      const gap=Math.abs((point(j,0)-point(a,0))*dy-(point(j,1)-point(a,1))*dx)/Math.hypot(dx,dy);
      worstSag=Math.max(worstSag,gap);
      assert(gap<.001,`bowed strand between links ${a} and ${b} at link ${j}, sag ${gap}`);
    }
  }
  assert.equal(strands,2);
}
function chain(meshes) {
  const pins=meshes[3].instanceMatrix.array,n=meshes[3].count;
  for(let i=0;i<n;i++){
    const k=16*i,j=16*((i+1)%n);
    const plate=meshes[i%2?0:1].instanceMatrix.array;
    const d=Math.hypot(pins[k+12]-pins[j+12],pins[k+13]-pins[j+13],pins[k+14]-pins[j+14]);
    near(d,pitch,.0018);
    for(let c=12;c<=13;c++){
      const pair=16*(i-i%2)+c;
      near((plate[pair]+plate[pair+16])*.5,(pins[k+c]+pins[j+c])*.5,.00001);
    }
  }
}

async function exercise(selection,detail){
  const head=await createHead(detail,{...defaultSelection,"slot.fork":selection["slot.fork"]});
  const body=await loadBody(selection,new AbortController().signal,head,detail);
  const motion=new Motion(body);
  const meshes=body.items.map(i=>i.unit.mesh).filter(m=>m.isInstancedMesh);
  const unit=id=>body.a.units.find(u=>u.id===id).mesh;
  const plan=planBike({...head.frame,progress:0,level:"assembly",selectedId:null,camera:"auto",safeArea:{x:0,y:0,width:1200,height:750},occlusions:[]},body,"");
  const mounted=id=>body.items.find(i=>i.unit.id===id).anchor.partId;
  function tick(){
    const sample=motion.sample(plan.frame,plan.offsets,1/60,true,{angleDeg:0,compressionMm:0},false);
    const {world}=compose(sample.presented,{explode:()=>sample.explode,motion:sample.motion});
    return {world,sample};
  }
  try{
    if(body.frameId!=="frame_full_sus"){
      const {world}=tick(),before=world.get(body.ground.rear.id).clone();
      assert.equal(applySuspension(body,world,100),undefined);
      assert(before.equals(world.get(body.ground.rear.id)));
      return;
    }
    let frames=0;
    const gears=body.drive.gearing.options;
    const caliper=body.brake.anchors.find(a=>a.side==="rear"&&a.role==="caliper").partId;
    for(const cog of gears){
      body.drive.setTeeth(cog);
      for(const design of corners){
        for(const t of [0,30,60,90,120,48]){
          const {world,sample}=tick();
          const original=meshes[3].instanceMatrix.array.slice();
          const p=applySuspension(body,world,t,design);
          body.display(world,plan.visible,"");
          sample.displayChain();
          for(const {unit} of body.items)unit.mesh.updateMatrixWorld(true);
          sample.commit();
          frames++;
          const check=(id,source,dest)=>{
            const q=point.set(source.x,source.y,0).applyMatrix4(world.get(id));
            near(q.x,dest.x);near(q.y,dest.y);
          };
          const origin={x:0,y:0};
          check(body.ground.rear.id,origin,p);
          check("brake_rotor_rear",origin,p);
          check(mounted(selection["slot.drivetrain_rear"]==="single_speed_kit"?"single_speed_cog":
            selection["slot.drivetrain_rear"].includes("12s")?"cassette_12s":"cassette"),axle,p);
          near(gap(point.setFromMatrixPosition(world.get(caliper)),p),Math.hypot(.115,.14));
          check("frame.seatstay_right",origin,p.seatStay);
          check("frame.chainstay_left",origin,p.main);
          check("frame.dropout_right",origin,p);
          check("rear_shock",origin,p.eye);
          check("rear_shock",{x:p.shockLength,y:0},fixedEye);
          near(gap(point.setFromMatrixPosition(unit("rear_shock").getObjectByName("lab.barrel").matrixWorld),fixedEye),0);
          chain(meshes);
          checkStrands(original,meshes[3].instanceMatrix.array);
          if(t===48){
            restoreSuspension(body);
            assert.deepEqual(meshes[3].instanceMatrix.array,original);
            assert.equal(unit("rear_shock").geometry.drawRange.count,Infinity);
            assert.equal(unit("frame_full_sus").getObjectByName("lab.rocker"),undefined);
          }
        }
      }
    }
    if(gears.length>1){
      const g=body.drive.gearing;
      body.drive.setCadence(98);
      let count=0,maxJump=0,maxError=0,prev;
      // Shift through the entire cassette and back while compressing.
      // Simultaneously rock the loose stack. This catches lost pin identity
      // across a shift, crossing a link seam or changing the direction of travel.
      for(const target of [gears[0],gears.at(-1),gears[0]]){
        if(g.teeth===target)continue;
        assert(body.drive.shiftTo(target));
        while(g.shifting){
          assert(++count<2400,"shift never finished");
          const {world,sample}=tick();
          const t=60+59*Math.sin(count*.067);
          applySuspension(body,world,t,stockDesign,mm(1.35)*Math.sin(count*.31));
          body.display(world,plan.visible,"");sample.displayChain();sample.commit();
          const now=meshes[3].instanceMatrix.array;
          const n=meshes[3].count;
          for(let i=0;i<n;i++){
            const k=16*i+12,j=16*((i+1)%n)+12;
            const err=Math.abs(Math.hypot(now[k]-now[j],now[k+1]-now[j+1],now[k+2]-now[j+2])-pitch);
            maxError=Math.max(err,maxError);
            if(prev)maxJump=Math.max(maxJump,Math.hypot(now[k]-prev[k],now[k+1]-prev[k+1],now[k+2]-prev[k+2]));
          }
          prev=now.slice();
        }
        assert.equal(g.teeth,target);
      }
      console.log("Moving shift sweep",count,"frames",maxError,"max pitch error",maxJump,"max pin displacement");
      assert(maxError<.0018&&maxJump<.12);
    }
    console.log(body.drivetrain.config,detail,frames,"moving rear, brake, shock, drivetrain and restoration passed");
  }finally{
    restoreSuspension(body);body.close();head.release();
  }
}

try {
  sweep();
  for(const n of [0,1,2])await exercise({...fixtures[n].selection,"slot.rear_frame":"full_sus_horst_29"},n===2?"high":"low");
  await exercise(defaultSelection,"low");
  console.log('Max strand error',worstSag,'scene units');
}finally{await vite.close()}

import assert from "node:assert/strict";
import { createServer } from "vite";
import { Matrix4, Scene, Vector3 } from "three";

const vite=await createServer({server:{middlewareMode:true,ws:false,watch:null},
  optimizeDeps:{noDiscovery:true,include:[]}});
const load=id=>vite.ssrLoadModule("/src/"+id+".ts");
try {
  const {roadSelection,roadOptions,roadBar}=await load("data/road");
  const {openSlot}=await load("v4/head/model");
  const {loadBody}=await load("v4/integration/body");
  const {planBike}=await load("v4/integration/plan");
  const {solveFront}=await load("motion/steer/index");
  const {sampleBrake,initialBrake}=await load("motion/brake/index");
  const {compose}=await load("v4/foundation/frame");
  const {Hoses}=await load("v4/integration/hoses");
  const {AXLE_Y,FRONT_X,RIM,mm}=await load("engine/frameDatums");
  const {roadShiftPaddles}=await load("v4/integration/controlLines");
  const p=new Vector3();
  const spans=new Map();
  for(const detail of ["low","high","builtin"])for(const width of roadOptions["road.bar"]){
    const selection={...roadSelection,"road.bar":String(width)};
    const slot=openSlot(selection["slot.fork"],{x:0,y:0,width:1200,height:750},detail==="builtin"?"both":"",true,roadBar(selection));
    const choice=await slot.select(detail==="builtin"?"low":detail);
    assert.equal(choice.detail,detail,choice.failures.join());
    const head=choice.model;
    const bar=head.units.find(u=>u.id==="handlebar_grips");
    const size=bar.box.getSize(p);
    const extra=mm(width-400);
    assert.ok(size.z-extra>=1 && size.z-extra<1.2 && size.y>.34 && size.x>(detail==="builtin"?.35:.36),"drop-bar envelope "+size.toArray());
    if(!spans.has(detail))spans.set(detail,size.z-extra);
    assert.ok(Math.abs(size.z-extra-spans.get(detail))<.001,"drop ends move with nominal width");
    for(const mesh of bar.mesh.children)assert.equal(head.pick(mesh),bar.id);
    const w=mm(15),centre=RIM+w;
    let clearance=Infinity;
    for(const {mesh} of head.nodes){
      assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite));
      if(mesh.name!=="blade"&&mesh.name!=="crown")continue;
      const a=mesh.geometry.attributes.position;
      for(let i=0;i<a.count;i++){
        p.fromBufferAttribute(a,i).applyMatrix4(mesh.matrixWorld);
        const r=Math.hypot(p.x-FRONT_X,p.y-AXLE_Y);
        clearance=Math.min(clearance,Math.hypot(r-centre,p.z)-w);
      }
    }
    if(detail!=="builtin")assert.ok(clearance>.01,"tyre clearance "+clearance);
    console.log("road head",width,detail,detail==="builtin"?"fallback":"tyre clearance "+clearance);
    const body=await loadBody({...selection},new AbortController().signal,head,detail==="high"?"high":"low");
    const hoses=new Hoses(),scene=new Scene();
    try{
      const {frame,visible}=planBike(head.frame,body,"");
      const lever="brake_levers_hoses", sides=[lever,lever+"/left"];
      const controls=["control/shifter_cable","control/shifter_left_cable"];
      const byId=k=>body.items.find(i=>i.anchor.partId===k);
      for(const [i,id] of controls.entries()){
        const item=byId(id),sign=i===0?1:-1;
        for(const [part,z] of [[id,.438],[sides[i],.479],[sides[i]+"/blade",.466]]){
          const actual=byId(part).unit.origin[2];
          assert.ok(Math.abs(sign*actual-z-extra/2)<1e-7,part+" offset "+actual);
        }
        assert.equal(body.pick(item.unit.mesh),item.unit.id);
        assert.ok(item.unit.origin[0]>1.15,"paddle on road hood");
        const zoom=planBike({...head.frame,level:"local",progress:.7},body,item.unit.id);
        assert.ok(zoom.visible.has(id)&&zoom.visible.has("handlebar_grips"));
      }
      for(const front of [true,false]){
        const offsets=new Map();
        roadShiftPaddles({drive:{gearing:{shifting:true,ring:50,ringTarget:front?34:50,progress:.28}}},offsets);
        assert.deepEqual([...offsets.keys()],[controls[front?1:0]]);
        const deflection=p.set(0,-.105,0).applyMatrix4(offsets.values().next().value).z;
        assert.ok((front?1:-1)*deflection>.03);
      }
      for(const angleDeg of [-45,0,45]){
        const target=solveFront(frame,new Set(),{angleDeg,compressionMm:45,linesHidden:true});
        assert.deepEqual(target.actual,{angleDeg,compressionMm:0},target.limits.join());
        for(const pull of [0,1]){
          let brakes;
          for(let i=0;i<13;i++)brakes=sampleBrake(brakes?.state??initialBrake(),frame,new Set(),{
            dt:.1,pressure:{front:pull,rear:pull},selection,
            source:{front:{kind:"coast"},rear:{kind:"coast"}}});
          assert.ok(brakes.front.chain && brakes.rear.chain,brakes.front.gap??brakes.rear.gap);
          const pose=new Map([...target.offsets,...brakes.offsets]);
          const {world}=compose(frame,{motion:()=>pose});
          body.display(world,visible,"");
          for(const key of sides){
            const id=key+"/blade";
            const blade=byId(id).unit.mesh.children[0];
            assert.equal(body.pick(blade),id);
            const onBar=world.get("handlebar_grips").clone().invert().multiply(world.get(key));
            const expected=(key===lever?1:-1)*(.479+extra/2);
            assert.ok(Math.abs(onBar.elements[14]-expected)<1e-6,"lever attached during steering");
            const relative=world.get(key).clone().invert().multiply(world.get(id));
            const back=relative.elements[4];
            assert.ok(Math.abs(back-Math.sin(.3*pull))<1e-6,"blade swing "+back);
          }
          hoses.update(scene,body,world,true);
          assert.equal(scene.children.length,4);
          for(const hose of scene.children){
            assert.ok(hose.visible && hose.geometry.attributes.position.array.every(Number.isFinite));
            const first=hose.geometry.parameters.path.getPoint(0);
            const barLocal=first.applyMatrix4(new Matrix4().copy(world.get("handlebar_grips")).invert());
            assert.ok(Math.abs(barLocal.z)<.22&&Math.abs(barLocal.y)<.05);
          }
        }
      }
    }finally{hoses.release();body.close();slot.clear()}
  }
  console.log("Road hoods, lever pull, shift paddles, steering, hoses and geometry passed");
}finally{await vite.close()}

import { Box3, CylinderGeometry, Group, Matrix4, Mesh, MeshStandardMaterial, Vector3, type Material, type Object3D } from "three";
import type { Bike } from "../../v4/integration/Bike";
import { bolts } from "../../v4/integration/plan";
import { BB, REAR_X, AXLE_Y, CHAIN_Z } from "../../engine/frameDatums";
import { catalogue, grouping, installed, tools, type Build, type Job, type Tool } from "./assembly";
import {catalogue as accessories,mounts,option,type Mount} from "../equipment/catalog";

type Row = {
  key:string;
  id:string;
  root:Object3D;
  rest:Matrix4;
  box:Box3;
};
export function inventory(bike:Bike){
  const body=bike.body!;
  const keys=new Map<string,string>(), rows:Row[]=[];
  function add(root:Object3D,box:Box3,key:string,id:string) {
    if(!key)return;
    keys.set(id,key);
    rows.push({root,box,key,id,rest:root.matrix.clone()});
  }
  for(const {mesh,id,box} of bike.model.units){
    if(!id.startsWith("brake_levers"))add(mesh,box,grouping(id),id);
  }
  for(const {unit,anchor} of body.items) {
    const w=body.wheels.anchors.find(a=>a.partId===anchor.partId);
    const key=grouping(unit.id,w?.wheel,w?.role);
    add(unit.mesh,unit.box,key,anchor.partId);
    if(!w&&key)keys.set(unit.id,key);
  }
  const jobs=catalogue(new Set(keys.values()),body.selection);
  // Accessories are real pickable scene roots. Register them in dependency
  // order so a rack cannot leave the bench carrying installed panniers.
  const needs:Partial<Record<Mount,string>>={
    rack:bike.additional?.get("gear.rack")?.variant==="beam"?"post":"",
    left:"gear.rack",right:"gear.rack",deck:"gear.rack",saddle:bike.additional?.has("gear.rack")?"gear.rack":"saddle",bottle:"cage",forkLeft:"fork",forkRight:"fork",
    frontGuard:"fork",tail:bike.additional?.has("gear.saddle")?"gear.saddle":bike.additional?.has("gear.rack")?"gear.rack":"post",
    extension:"faceBolts",bell:"faceBolts",mirror:"faceBolts",head:"faceBolts",front:"faceBolts",
  };
  let signature=Object.keys(body.selection).sort().map(k=>body.selection[k]).join(".");
  for(const k of mounts){
    const id="gear."+k,part=bike.additional?.get(id);if(!part)continue;
    const {mesh,box,variant}=part;
    add(mesh,box,id,id);
    const method=k==="extension"?tools[2]:["rack","frontGuard","rearGuard","stand","mirror","bell","reserve","forkLeft","forkRight"].includes(k)?tools[1]:tools[0];
    const spec=option(k,variant)!;
    jobs.push({id,title:accessories[k].title+" · "+spec.label,section:"附件",install:method,
      remove:method===tools[2]?tools[1]:method,price:Math.ceil(spec.mass*118+20),
      requires:(needs[k]??"").split(" ").filter(v=>jobs.some(j=>j.id===v)),
      delta:k==="left"||k==="forkLeft"?[0,0,-.41]:k==="right"||k==="forkRight"?[0,0,.41]:k==="front"?[.341,0,0]:[0,.28,0]});
    signature+="."+id+"-"+variant;
  }
  return {jobs,rows,keys,signature,single:body.drivetrain.config==="single_speed"};
}

type Inventory=ReturnType<typeof inventory>;
type Painting={build:Build;job:Job;blocked:boolean;travel:number;active:boolean;path:number;pack:string[];sequence?:number[];calibration?:{error:number;aligned:boolean}};
const painters=new WeakMap<Bike,()=>void>();
export function applyWorkshop(bike:Bike){painters.get(bike)?.()}
const Z=new Vector3(0,0,1);

function makeTool(){
  const steel=new MeshStandardMaterial({color:0x95a8b9,metalness:.72,roughness:.31});
  const blue=new MeshStandardMaterial({color:0x024942,metalness:.21,roughness:.5});
  const orange=new MeshStandardMaterial({color:0xffa71e,metalness:.1,roughness:.6});
  const group=new Group();
  group.name="Workshop tool";
  const stem=(radius:number,height:number,x:number,z:number,tilt=0,mat=steel,n=16)=>{
    const obj=new Mesh(new CylinderGeometry(radius,radius,height,n),mat);
    obj.position.set(x,0,z);
    obj.rotation.set(Math.PI/2,0,tilt);
    group.add(obj);
    return obj;
  };
  const bit=stem(.009,.18,0,.09,0,steel,6);
  const socket=stem(.034,.065,0,.0325);
  const bend=stem(.009,.19,.09,.18,-Math.PI/2,steel,6);
  const grip=stem(.015,.11,.14,.18,-Math.PI/2,blue);
  const handle=stem(.017,.31,.155,.18,-Math.PI/2);
  const end=stem(.026,.14,.29,.18,-Math.PI/2,blue);
  const gauge=stem(.027,.015,.22,.18,-Math.PI/2,orange);
  const head=stem(.034,.045,0,.18);
  const hinge=stem(.021,.025,0,.095);
  const ratchet=[
    stem(.033,.008,0,.206,0,blue,32),stem(.016,.009,0,.214,0,steel,12),
    stem(.008,.004,0,.22,0,orange,6),stem(.028,.021,.21,.18,-Math.PI/2,steel),
    stem(.024,.02,.369,.18,-Math.PI/2,orange),
  ];
  for(let i=0;i<8;i++){
    ratchet.push(stem(.027,.005,.236+i*.015,.18,-Math.PI/2,i===0?orange:steel));
    const tick=stem(.002,.011,.086+i*.012,.196,0,blue);
    tick.position.y=.004;ratchet.push(tick);
  }
  const rings=[stem(.035,.004,0,.041,0,blue),stem(.036,.007,0,.02,0,orange)];
  const endCap=stem(.016,.014,.197,.18,-Math.PI/2,orange);
  const pliers=[-1,1].map(sign=>({
    sign,
    arm:stem(.009,.22,0,.14,0),
    handle:stem(.015,.115,0,.218,0,orange),
  }));
  function setup(tool:Tool,amount:number){
    const link=tool===tools[3],hex=tool===tools[1];
    bit.visible=!link;socket.visible=tool===tools[4]||tool===tools[5];
    bend.visible=grip.visible=hex;
    head.visible=gauge.visible=end.visible=handle.visible=!hex&&!link;
    hinge.visible=link;
    for(const obj of ratchet)obj.visible=head.visible;
    endCap.visible=hex;
    for(const obj of rings)obj.visible=socket.visible;
    for(const {sign,arm,handle} of pliers){
      const t=sign*(.12+.27*(1-amount));
      arm.visible=handle.visible=link;
      arm.rotation.z=handle.rotation.z=-t;
      arm.position.x=.045*Math.sin(t);handle.position.x=.123*Math.sin(t);
    }
  }
  function dispose(){
    group.removeFromParent();
    group.children.forEach(o=>(o as Mesh).geometry.dispose());
    [steel,blue,orange].forEach(m=>m.dispose());
  }
  return {group,setup,dispose};
}

const corners=["g1.faceBolt0L","g1.faceBolt0R","g1.faceBolt2R","g1.faceBolt2L","g1.rearBolt1","g1.rearBolt2"];
const threadOrder=["g1.faceBolt0L","g1.faceBolt2R","g1.faceBolt0R","g1.faceBolt2L",
  "g1.rearBolt1","g1.rearBolt2"];
const clamp=(x:number)=>Math.min(1,Math.max(0,x));
const centre=(row:Row)=>row.box.getCenter(new Vector3()).applyMatrix4(row.rest);
const rear=(k:string)=>["rearDisc","rearRim","rearTyre","cassette"].includes(k);
const front=(k:string)=>["frontDisc","frontRim","frontTyre"].includes(k);
const shoe=(k:string)=>k==="frontAxle"||k==="rearAxle";

/** An absolute pose layer. Render/pick/orbit operate on the same meshes.
 * All overlays are detached and every material is restored on exit. */
export function mount(bike:Bike,inv:Inventory,overlay:HTMLElement) {
  const {rows}=inv;
  const body=bike.body!;
  const tool=makeTool();
  // The lever geometry is baked in hub coordinates. Rotate only its handle
  // about the cam. Keep the stock node intact for the next ride or bench.
  const levers=rows.flatMap(({key,root})=>{
    if(!shoe(key))return [];
    const lever=root.getObjectByName("lever");
    if(!(lever instanceof Mesh))return [];
    const c=lever.geometry.userData.cam;
    if(!c)return [];
    const pivot=new Vector3(0,0,c.z),axis=new Vector3(-c.y,c.x,0).normalize();
    const rest=lever.matrix.clone(),auto=lever.matrixAutoUpdate;
    return [{key,open(turn:number){
      lever.matrixAutoUpdate=turn?false:auto;
      if(turn){
        const r=lever.matrix.makeRotationAxis(axis,turn*2.22);
        r.setPosition(pivot.clone().sub(pivot.clone().applyMatrix4(r)));
        r.multiply(rest);
      }else lever.matrix.copy(rest);
      lever.matrixWorldNeedsUpdate=true;
    }}];
  });
  const tint=(color:number,opacity:number)=>new MeshStandardMaterial({
    color,emissive:color,emissiveIntensity:.24,transparent:opacity<1,opacity,
    depthWrite:opacity===1,metalness:.45,roughness:.4,
  });
  const highlight=tint(0x008279,1),ghost=tint(0x069d89,.36),blocked=tint(0xcf6814,.56);
  const sources=new Map<Mesh,Material|Material[]>();
  const restore=()=>{
    sources.forEach((material,m)=>m.material=material);
    sources.clear();
  };
  const cables=bike.scene.children.filter(o=>/^(control-line|brake-hose)-/.test(o.name));
  const bodyBox=(key:string)=>{
    const box=new Box3();
    for(const r of rows)if(r.key===key)box.union(r.box.clone().applyMatrix4(r.rest));
    return box;
  };
  const points=()=>{
    const at=(id:string,backup:Vector3)=>{
      const node=body.drivetrain.units.flatMap(u=>u.subParts??[]).find(p=>p.id===id)?.object;
      return node?.getWorldPosition(new Vector3())??backup;
    };
    return {"牙盘":new Vector3(BB[0],BB[1],CHAIN_Z),"飞轮":new Vector3(REAR_X,AXLE_Y,CHAIN_Z),
      "导轮":at("guide_pulley_group",new Vector3(-1.37,.55,.1)),
      "张力轮":at(inv.single?"drive.single.pulley":"tension_pulley_group",new Vector3(-1.29,.31,.1))};
  };
  const camera={mode:bike.frame.camera,position:bike.camera.position.clone(),target:bike.target.clone()};
  function zoom(id:string){
    if(!id){
      bike.frame.camera=camera.mode;
      bike.camera.position.copy(camera.position);
      bike.target.copy(camera.target);
    }else{
      bike.frame.camera="manual";
      const box=bodyBox(id),size=box.getSize(new Vector3());
      const target=id==="chain"?new Vector3(-.85,.64,.1):box.getCenter(new Vector3());
      const angle=id==="faceBolts"||id==="face"?new Vector3(1,.23,.44):
        id==="chain"?new Vector3(0,.1,1):
        id.startsWith("gear.")?new Vector3(id==="gear.tail"?-.95:.32,.22,target.z<-.02?-1:1):
        new Vector3(.38,.32,/Brake|Disc|Axle/.test(id)?-1:1);
      const height=id==="chain"?Math.max(1.22,1.85/bike.camera.aspect):
        Math.max(.52,Math.max(size.x,size.z)/Math.min(1,bike.camera.aspect)*1.48,size.y*1.55);
      bike.target.copy(target);
      bike.camera.position.copy(target).addScaledVector(angle.normalize(),
        height/(2*Math.tan(bike.camera.fov*Math.PI/360)));
    }
    bike.camera.lookAt(bike.target);
    bike.draw();
  }
  function tag(key:string,location:Vector3,slot?:[number,number]){
    const node=overlay.querySelector<HTMLElement>('[data-pin="'+key+'"]');
    if(!node)return;
    const canvas=bike.canvas,w=canvas.clientWidth,h=canvas.clientHeight;
    const v=location.clone().project(bike.camera);
    const x=(v.x+1)*.5*w,y=(1-v.y)*.5*h;
    const pin=key==="job",mx=pin?(node.classList.contains("ws-adjustment")?116:70):27,my=23;
    const dx=pin?(x>w*.66?-82:82):key==="张力轮"?-22:0;
    const dy=pin?(y<h*.4?52:-52):key==="张力轮"?22:key==="导轮"?4:-22;
    const px=slot?.[0]??Math.max(mx,Math.min(x+dx,w-mx)),py=slot?.[1]??Math.max(my,Math.min(y+dy,h-my));
    node.hidden=Math.abs(v.z)>1||x<0||y<0||x>w||y>h;
    node.style.left=(px+canvas.offsetLeft)+"px";
    node.style.top=(py+canvas.offsetTop)+"px";
    node.style.setProperty("--arm",Math.hypot(px-x,py-y)+"px");
    node.style.setProperty("--dir",Math.atan2(y-py,x-px)+"rad");
  }

  let state:Painting|undefined;
  let feeding=false,threadTick=0,feedProgress=0,disposed=false;
  bike.scene.add(tool.group);
  function render(){
    if(disposed||!state||body!==bike.body)return;
    restore();
    const {build:b,job:j,travel:t,active,path}=state;
    const selected=j.id,removing=installed(b,selected);
    const amount=removing?1-t:t;
    for(const l of levers)l.open(l.key===selected?clamp((1-amount)/.24):0);
    const showTool=!state.calibration&&b.tool!==tools[0]&&!state.blocked&&b.tool===(removing?j.remove:j.install)&&path<=0;
    const actual=rows.filter(r=>r.key===selected);
    const twist=actual.filter(r=>bolts.has(r.id)).sort((a,b)=>threadOrder.indexOf(a.id)-threadOrder.indexOf(b.id));
    const corner=(row:Row)=>corners.indexOf(row.id)%4;
    const sequence=state.sequence;
    const screw=sequence?twist.find(row=>corner(row)===sequence.at(-1)):
      twist[Math.min(twist.length-1,Math.floor(twist.length*amount))];
    const socket=new Vector3(...j.delta).normalize();
    const center=selected==="chain"?new Vector3(-.91,.47,.066):bodyBox(selected).getCenter(new Vector3());
    const tip=center.clone();
    let rot=0;
    for(const row of rows){
      const picked=row.key===selected||state.pack.includes(row.key),m=row.root;
      m.visible=installed(b,row.key)||picked&&!state.blocked;
      if(!m.visible)continue;
      const wheel=front(row.key)?"frontAxle":rear(row.key)?"rearAxle":"";
      // Seat the wheel before the axle moves across the dropout. On the
      // way out the wheel remains supported until the axle is fully clear.
      const lower=wheel===""?0:selected===wheel?1-clamp(amount/.35):installed(b,wheel)?0:1;
      m.matrix.copy(row.rest);
      m.matrixWorldNeedsUpdate=true;
      m.matrix.elements[13]-=lower*.18;
      if(!picked)continue;
      const axis=new Vector3(...j.delta).normalize();
      const bolt=bolts.get(row.id);
      const order=sequence?.indexOf(corner(row))??-1;
      const travel=order<0?0:clamp(t*twist.length-order);
      // Complete a QR installation in four phases. Seat the wheel, insert
      // the shaft, bring the opposite spring and nut home, then close the cam.
      const nut=j.quick&&row.id.endsWith("/nut");
      const far=j.quick&&(nut||row.id.endsWith("/springR"));
      if(far)axis.negate();
      const turns=j.quick?far?clamp((amount-.58)/.18):clamp((amount-.35)/.23):
        bolt&&sequence?(removing?1-travel:travel):bolt?clamp(amount*twist.length-twist.indexOf(row)):
        shoe(selected)?clamp((amount-.35)/.65):amount;
      const advance=(1-turns)*(far?nut?.155:.096:new Vector3(...j.delta).length());
      const position=centre(row);
      const angle=(1-turns)*Math.PI*(bolt?6:2);
      if(bolt||nut||shoe(selected)&&!j.quick||selected==="bb"||selected==="cassette"||!state.pack.length&&row.id.includes("/bolt-")){
        const R=new Matrix4().makeRotationAxis(axis,angle);
        R.setPosition(position.clone().sub(position.clone().applyMatrix4(R)));
        m.matrix.premultiply(R);
      }
      if(selected!=="chain")m.matrix.premultiply(new Matrix4().makeTranslation(...axis.clone().multiplyScalar(advance).toArray()));
      if(row===screw||!screw&&row===actual[0]){
        tip.y-=lower*.18;
        if(bolt)tip.copy(position);
        if(selected!=="chain")tip.addScaledVector(axis,advance);
        if(shoe(selected))tip.addScaledVector(axis,.2);
        rot=angle;
      }
      if(state.calibration){
        const v=state.calibration.error;
        if(selected==="preload")m.matrix.elements[13]-=v*.018;
        else if(selected!=="brakeLevers")m.matrix.elements[14]+=v*(selected==="rd"?.04:.015);
      }
      if(!active||t===0){
        m.traverse(o=>{
          if(!(o instanceof Mesh))return;
          sources.set(o,o.material);
          o.material=state!.calibration?(state!.calibration.aligned?highlight:blocked):state!.blocked?blocked:removing?highlight:ghost;
        });
      }
    }
    for(const cable of cables){
      const owner=cable.name.startsWith("brake-")?"brakeLevers":cable.name.endsWith("dropper")?"remote":"shifters";
      cable.visible=installed(b,owner)&&!(owner===selected&&t>0);
    }
    if(selected==="chain"&&!state.blocked&&(path!==0||active)){
      feeding=true;
      body.drive.release(feedProgress*(1-amount));
    }else if(feeding){body.drive.release(0);feeding=false}
    tool.group.visible=showTool&&(active||bike.camera.position.distanceTo(bike.target)<3.8);
    if(tool.group.visible){
      tool.setup(b.tool,amount);
      tool.group.position.copy(tip);
      tool.group.quaternion.setFromUnitVectors(Z,socket);
      tool.group.rotateZ(rot);
    }
    bike.camera.updateMatrixWorld();
    tag("job",tip);
    if(sequence&&twist.length){
      // Reserve a separate screen quadrant for each hit target. Attaching
      // labels directly to the heads can overlap on a phone or after a turn.
      const w=bike.canvas.clientWidth,h=bike.canvas.clientHeight;
      const projected=bodyBox(selected).getCenter(new Vector3()).project(bike.camera);
      const x=Math.max(80,Math.min(w-80,(1+projected.x)*w/2));
      const y=Math.max(89,Math.min(h-67,(1-projected.y)*h/2));
      const left=centre(twist[0]).project(bike.camera).x<=centre(twist[2]??twist[1]).project(bike.camera).x?-1:1;
      const high=centre(twist[0]).project(bike.camera).y>=centre(twist[1]).project(bike.camera).y?-1:1;
      for(const row of twist){
        const n=corner(row),two=twist.length===2;
        const px=x+left*(n===0||n===3?54:-54);
        const py=y+high*((two?n===0:n<2)?42:-42);
        tag("bolt"+n,row.box.getCenter(new Vector3()).applyMatrix4(row.root.matrix),[px,py]);
      }
    }
    if(path>0)for(const [key,location] of Object.entries(points()))tag(key,location);
  }
  // A scene unmount can destroy the Bike before the child panel's React
  // cleanup runs. The first head root detaches before either lease closes.
  // Release temporary materials and any live chain preview at that point.
  const head=bike.model.units[0].mesh;
  function dispose(){
    if(disposed)return;
    disposed=true;
    head.removeEventListener("removed",dispose);
    painters.delete(bike);
    cancelAnimationFrame(threadTick);
    tool.dispose();
    for(const l of levers)l.open(0);
    restore();
    [highlight,ghost,blocked].forEach(m=>m.dispose());
    if(body===bike.body&&body.stats().refs>0){
      if(feeding)body.drive.release(0);
      for(const {root,rest} of rows){root.visible=true;root.matrix.copy(rest);root.matrixWorldNeedsUpdate=true}
      for(const cable of cables)cable.visible=bike.hoses.shown;
      bike.frame.camera=camera.mode;
      bike.camera.position.copy(camera.position);
      bike.target.copy(camera.target);
      bike.camera.lookAt(bike.target);
    }
    state=undefined;
  }
  head.addEventListener("removed",dispose);
  painters.set(bike,render);
  return {
    zoom,
    axis(){
      if(!state)return [0,-1];
      const {job,build}=state;
      const mid=bodyBox(job.id).getCenter(new Vector3());
      const end=mid.clone().addScaledVector(new Vector3(...job.delta),installed(build,job.id)?1:-1).project(bike.camera);
      const start=mid.project(bike.camera);
      const x=(end.x-start.x)*bike.canvas.clientWidth,y=(start.y-end.y)*bike.canvas.clientHeight;
      const d=Math.hypot(x,y);
      return d>.1?[x/d,y/d]:[0,-1];
    },
    paint(value:Painting){
      if(disposed)return;
      const prev=state;
      state=value;
      cancelAnimationFrame(threadTick);
      const from=feedProgress,to=value.path>0?value.path*.245:.018;
      const started=performance.now();
      // Route taps advance a strand along the live drive path. A quick
      // second tap starts where the first left off, without queuing work.
      if(prev?.path&&value.path&&from>to&&!value.active){
        const step=(now:number)=>{
          const p=clamp((now-started)/240);
          feedProgress=from+(to-from)*p*(2-p);
          bike.moving();bike.render();
          if(p<1)threadTick=requestAnimationFrame(step);
        };
        threadTick=requestAnimationFrame(step);
      }else{
        feedProgress=value.path===0?.245:to;
        if(value.active)bike.moving();
        bike.render();
      }
    },
    dispose
  };
}

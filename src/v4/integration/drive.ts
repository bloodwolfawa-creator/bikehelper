import { buildDrive, configs } from "../../assets/systems/drive";
import frozen from "../../assets/systems/drive/rest.json";
import { rearHalfWidthFor, REAR_HALF_WIDTH, QR_REAR_HALF_WIDTH } from "../../engine/frameDatums";
import type { AssemblyPart } from "../../data/assembly";
import { InstancedMesh, Matrix4 } from "three";
import { createA11Drive } from "../../motion/drive/formal";
import { prepareFeed } from "../../motion/drive/feed";
import { createDrive } from "../../motion/drive";
import { FRONT, REAR } from "../../motion/drive/solve";
import { RD_B, RD_B_AXIS } from "../../engine/bike";
import { BB, CHAIN_Z, REAR_X, AXLE_Y } from "../../engine/frameDatums";
import type { Vec3 } from "../../data/schema";
import type { Interaction, Part } from "../foundation/contracts";
import type { Item } from "./systems";

// Rear width and wheel ID must agree before binding the QR drive.
export async function equipment(selection:Record<string,string>,parts:AssemblyPart[],detail:"low"|"high"){
  const width=rearHalfWidthFor(parts[0].geometryHints);
  const quick=width===QR_REAR_HALF_WIDTH && selection["slot.wheelset"]==="wheelset_275_qr_tube" &&
    ["full_sus_horst_29","hardtail_alloy_29"].includes(selection["slot.rear_frame"]);
  if(width!==REAR_HALF_WIDTH && !quick)return;
  const key=configs.find(k=>frozen[k].every(a=>!a.variantId || selection[a.slotId]===a.variantId));
  return key ? buildDrive(key,detail,quick) : undefined;
}

// B0 draw roots are baked. Expose the measured mechanical pivots as parents
// and preserve every child's original world matrix, including all four chains.
export function registerDrive(selection:Record<string,string>,items:Item[],anchors:Part[],
  mount:(child:string,parent:string)=>void,recipe?:readonly Part[]){
  if(recipe){
    const active=recipe.filter(p=>p.partId!=="frame_main");
    for(const p of active)anchors.push({...p,mates:[]});
    for(const p of active){
      mount(p.partId,p.parentId??"frame_main");
      for(const i of items)if(i.unit.id===p.partId)mount(i.anchor.partId,p.partId);
    }
    return;
  }
  if(selection["slot.drivetrain_front"]!==FRONT || selection["slot.drivetrain_rear"]!==REAR)return;
  function pivot(id:string,parent:string,centre:Vec3,variant:string,axis:Vec3=[0,0,1]){
    const roots=items.filter(i=>i.unit.id===id);
    if(!roots.length)throw Error("Missing drive draw root "+id);
    anchors.push({...roots[0].anchor,partId:id,axisLocal:axis,variantId:variant,mates:[],
      world:new Matrix4().makeTranslation(...centre).toArray()});
    mount(id,parent);
    for(const i of roots)mount(i.anchor.partId,id);
  }
  pivot("bottom_bracket","frame_main",BB,FRONT);
  pivot("crankset_1x","bottom_bracket",BB,FRONT);
  pivot("pedals","crankset_1x",BB,FRONT);
  pivot("cassette","frame_main",[REAR_X,AXLE_Y,CHAIN_Z],REAR);
  pivot("chain_1x","frame_main",[BB[0],BB[1],CHAIN_Z],REAR);
  pivot("rear_derailleur","frame_main",RD_B,REAR,RD_B_AXIS);
}

type Equipment=Awaited<ReturnType<typeof equipment>>;
const recipes:Record<string,[number,string]>={
  default_11s_1x:[130,"32T / 51T · 1×11"],
  front_2x:[132,"36T / 51T · 2×11"],
  rear_12s:[130,"32T / 51T · 1×12"],
  front_2x_rear_12s:[132,"36T / 51T · 2×12"],
  single_speed:[108,"32T / 18T · 单速"]
};
export function driveFor(selection:Record<string,string>,items:Item[],lease:Equipment,assembled:Interaction){
  const drive=lease?createA11Drive(lease, { mounted: true }):createDrive();
  const config=lease?.config??"default_11s_1x";
  const recipe=recipes[config];
  const chains=items.filter(i=>["chain_1x","chain_12s"].includes(i.unit.id)).map(i=>i.unit.mesh)
    .filter((m):m is InstancedMesh=>m instanceof InstancedMesh)
    .map(mesh=>({mesh,rest:Array.from({length:mesh.count},(_,i)=>{
      const m=new Matrix4();mesh.getMatrixAt(i,m);return m;
    })}));
  let supported=!!recipe && (!!lease || selection["slot.drivetrain_front"]===FRONT &&
    selection["slot.drivetrain_rear"]===REAR) && chains.length===4 && chains.every(c=>c.rest.length===recipe[0]);
  const joints=(lease?.units??[]).flatMap(u=>(u.subParts??[]).map(({id,object})=>{
    if(object.matrixAutoUpdate)object.updateMatrix();
    object.matrixAutoUpdate=false;
    return {id,object,rest:object.matrix.clone()};
  }));
  const tmp=new Matrix4();
  let moved=false, cadenceRpm=60, reseat=false;
  const ring=config.includes("front_2x")?36:32, primary=config==="single_speed"?18:51;
  let teeth=primary;
  function update(dt:number,running:boolean){
    drive.update({selection,dt,mode:running?"run":"paused",cadenceRpm,
      params:config==="default_11s_1x"?{gearIndex:teeth===45?9:10,highLimit:0,lowLimit:10,bGapMm:9}:{}});
  }
  // Check the actual combined tree, including the two hidden shifter
  // anchors. A nominal part count cannot establish a closed working loop.
  if(lease && supported){
    update(0,false);
    drive.motion({...assembled,progress:0,level:"assembly",selectedId:null},new Set());
    supported=drive.sample?.status==="ok" && drive.sample.chainStatus==="active";
  }
  let started=false;
  function motion(frame:Interaction,blocked:ReadonlySet<string>,dt:number,running:boolean){
    if(!supported)return new Map<string,Matrix4>();
    started=true;
    reseat=false;
    update(dt,running);
    const paused=frame.progress>0?new Set([...blocked,config.includes("12s")?"chain_12s":"chain_1x"]):blocked;
    const offsets=new Map(drive.motion(frame,paused));
    const sample=drive.sample,chain=sample?.chain;
    const deltas=sample && "joints" in sample ? sample.joints : undefined;
    applyJoints(deltas);
    applyChain(chain);
    return offsets;
  }
  function applyJoints(deltas?:ReadonlyMap<string,Matrix4>){
    for(const {id,object,rest} of joints){
      const delta=deltas?.get(id);
      object.matrix.copy(rest);
      if(delta)object.matrix.multiply(delta);
      object.matrixWorldNeedsUpdate=true;
    }
  }
  function applyChain(chain?:NonNullable<typeof drive.sample>["chain"]){
    if(chain || moved){
      for(const [k,{mesh,rest}] of chains.entries()){
        for(const [i,m] of rest.entries())
          mesh.setMatrixAt(i,chain?tmp.multiplyMatrices(chain.deltas[k][i],m):m);
        mesh.instanceMatrix.needsUpdate=true;
      }
    }
    moved=!!chain;
  }
  const canFeed = supported && "feed" in drive;
  let feed: ReturnType<typeof prepareFeed> | undefined;
  function release(p:number) {
    if (!canFeed || !("feed" in drive)) return;
    if (p<=0) {
      if (feed) {
        const sample=drive.sample;
        applyJoints(sample?.joints);
        applyChain(sample?.chain);
        for (const {mesh} of chains) mesh.computeBoundingSphere();
        feed=undefined;
      }
      return;
    }
    feed??=prepareFeed(chains.map(({mesh,rest})=>rest.map((_,i)=>{
      const m=new Matrix4();mesh.getMatrixAt(i,m);return m;
    })));
    const preview=drive.feed(feed.travel(p));
    if (!preview) return;
    applyJoints(preview.joints);
    const track=chains.map(({rest},k)=>rest.map((m,i)=>
      new Matrix4().multiplyMatrices(preview.track.deltas[k][i],m)));
    feed.layOut(p,track);
    for (const [k,{mesh}] of chains.entries()){
      track[k].forEach((m,i)=>mesh.setMatrixAt(i,m));
      mesh.instanceMatrix.needsUpdate=true;
      mesh.computeBoundingSphere();
    }
    return preview;
  }
  const dual = "secondReady" in drive && drive.secondReady && selection["slot.rear_frame"]==="hardtail_alloy_29";
  const options:readonly number[] = dual?[primary,45]:[primary];
  const gearing=supported?{ring,get teeth(){return teeth},options}:undefined;
  return {legacyChain:!lease,supported,motion,gearing,canFeed,release,
    get label(){return teeth===45?"32T / 45T · 1×11":recipe?.[1]},
    get reseat(){return reseat},
    setTeeth(value:number){
      if(!supported || !options.includes(value))return false;
      if(teeth!==value){teeth=value;reseat=true}
      return true;
    },
    get cadenceRpm(){return cadenceRpm},
    setCadence(rpm:number){
      if(Number.isFinite(rpm))cadenceRpm=Math.max(30,Math.min(100,Math.round(rpm)));
    },
    get sample(){return started?drive.sample:undefined}};
}

import { isRoad, roadCogs, ROAD_RINGS } from "../../data/road";
import { ROAD_LINKS } from "../../engine/variants/drivetrainRoad";
import { buildDrive, configs } from "../../assets/systems/drive";
import frozen from "../../assets/systems/drive/rest.json";
import { rearHalfWidthFor, REAR_HALF_WIDTH, QR_REAR_HALF_WIDTH } from "../../engine/frameDatums";
import type { AssemblyPart } from "../../data/assembly";
import { InstancedMesh, Matrix4 } from "three";
import { createA11Drive } from "../../motion/drive/formal";
import { prepareFeed } from "../../motion/drive/feed";
import { poseFrontDerailleur } from "../../engine/variants/drivetrainFront";
import type { Interaction, Part } from "../foundation/contracts";
import type { Item } from "./systems";

// Rear width and wheel ID must agree before binding the QR drive.
export async function equipment(selection:Record<string,string>,parts:AssemblyPart[],detail:"low"|"high"){
  const width=rearHalfWidthFor(parts[0].geometryHints);
  const quick=width===QR_REAR_HALF_WIDTH && selection["slot.wheelset"]==="wheelset_275_qr_tube" &&
    ["full_sus_horst_29","hardtail_alloy_29"].includes(selection["slot.rear_frame"]);
  if(width!==REAR_HALF_WIDTH && !quick)throw Error("Unsupported V4 rear axle width");
  const key=configs.find(k=>frozen[k].every(a=>!a.variantId || selection[a.slotId]===a.variantId));
  if(!key)throw Error("Missing V4 drivetrain anchors");
  const road=isRoad(selection);
  return buildDrive(key,detail,quick,road,road?roadCogs(selection)[0]:undefined);
}

// Each visible piece uses the same pivot as the chain solver.
export function registerDrive(_selection:Record<string,string>,items:Item[],anchors:Part[],
  mount:(child:string,parent:string)=>void,recipe?:readonly Part[]){
  if(!recipe)throw Error("Missing V4 drive recipe");
  const active=recipe.filter(p=>p.partId!=="frame_main");
  for(const p of active)anchors.push({...p,mates:[]});
  for(const p of active){
    mount(p.partId,p.parentId??"frame_main");
    for(const i of items)if(i.unit.id===p.partId)mount(i.anchor.partId,p.partId);
  }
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
  const drive=createA11Drive(lease,{mounted:true});
  const config=lease.config;
  const recipe:[number,string]=lease.road?[ROAD_LINKS,"50T / "+lease.roadCassette+"T · 2×12"]:recipes[config];
  const chains=items.filter(i=>["chain_1x","chain_12s"].includes(i.unit.id)).map(i=>i.unit.mesh)
    .filter((m):m is InstancedMesh=>m instanceof InstancedMesh)
    .map(mesh=>({mesh,rest:Array.from({length:mesh.count},(_,i)=>{
      const m=new Matrix4();mesh.getMatrixAt(i,m);return m;
    })}));
  let supported=!!recipe && chains.length===4 && chains.every(c=>c.rest.length===recipe[0]);
  const joints=lease.units.flatMap(u=>(u.subParts??[]).map(({id,object})=>{
    if(object.matrixAutoUpdate)object.updateMatrix();
    object.matrixAutoUpdate=false;
    return {id,object,rest:object.matrix.clone()};
  }));
  const tmp=new Matrix4();
  let moved=false, cadenceRpm=60, reseat=false;
  const ring=lease.road?ROAD_RINGS[0]:config.includes("front_2x")?36:32;
  const primary=lease.roadCassette??(config==="single_speed"?18:51);
  const transmission=drive.transmission;
  const frontCage=items.find(i=>i.unit.id==="front_derailleur")?.unit.mesh;
  const gearing=supported?(transmission?.gearing??{
    ring,rings:[ring],teeth:primary,options:[primary],shifting:false,from:primary,to:primary,target:primary,
    progress:1,ringProgress:1,ringTarget:ring,frontTravel:0,ratio:ring/primary
  }):undefined;
  function update(dt:number,running:boolean){
    drive.update({selection,dt,mode:running?"run":"paused",cadenceRpm,
      params:config==="default_11s_1x"?{gearIndex:10,highLimit:0,lowLimit:10,bGapMm:9}:{}});
  }
  // Check the actual combined tree, including the two hidden shifter
  // anchors. A nominal part count cannot establish a closed working loop.
  if(supported){
    update(0,false);
    drive.motion({...assembled,progress:0,level:"assembly",selectedId:null},new Set());
    supported=drive.sample?.status==="ok" && drive.sample.chainStatus==="active";
  }
  let started=false;
  function motion(frame:Interaction,blocked:ReadonlySet<string>,dt:number,running:boolean){
    if(!supported)return new Map<string,Matrix4>();
    started=true;
    installed=undefined;
    wound=undefined;
    reseat=false;
    update(dt,running);
    const paused=frame.progress>0?new Set([...blocked,config.includes("12s")?"chain_12s":"chain_1x"]):blocked;
    const offsets=new Map(drive.motion(frame,paused));
    const sample=drive.sample,chain=sample?.chain;
    const deltas=sample && "joints" in sample ? sample.joints : undefined;
    applyJoints(deltas);
    if(frontCage && gearing)poseFrontDerailleur(frontCage,gearing.frontTravel);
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
  const canFeed = supported;
  let feed: ReturnType<typeof prepareFeed> | undefined;
  // The first disassembly can use the existing installation matrices.
  // After any riding/gear update, read back the new seated positions instead.
  let installed=canFeed?prepareFeed(chains.map(c=>c.rest)):undefined;
  const track=chains.map(c=>c.rest.map(()=>new Matrix4()));
  type Feed=ReturnType<typeof prepareFeed>;
  type Pose=NonNullable<ReturnType<typeof drive.feed>>;
  function layOut(f:Feed,p:number,pose:Pose,output:Matrix4[][]){
    for(let k=0;k<chains.length;k++){
      const {rest}=chains[k];
      for(let i=0;i<rest.length;i++)output[k][i].multiplyMatrices(pose.track.deltas[k][i],rest[i]);
    }
    f.layOut(p,output);
  }
  // The free strand has a fixed shape once the last link clears the
  // sprockets. Compile it with the installation. Moving the pedals or
  // changing gear invalidates it, zooming or reversing the slider does not.
  function endPose(f:Feed){
    const pose=drive.feed(f.travel(f.woundAt));
    if(!pose)return;
    const coil=chains.map(c=>c.rest.map(()=>new Matrix4()));
    layOut(f,f.woundAt,pose,coil);
    return {pose,coil};
  }
  let wound=installed && endPose(installed);
  function release(p:number) {
    if(!canFeed)return;
    if(p<=0){
      if(feed){
        const sample=drive.sample;
        applyJoints(sample?.joints);
        applyChain(sample?.chain);
        for(const {mesh} of chains)mesh.computeBoundingSphere();
        feed=undefined;
      }
      return;
    }
    feed??=installed??prepareFeed(chains.map(({mesh,rest})=>rest.map((_,i)=>{
      const m=new Matrix4();mesh.getMatrixAt(i,m);return m;
    })));
    const complete=p>=feed.woundAt;
    if(complete)wound??=endPose(feed);
    const preview=complete?wound?.pose:drive.feed(feed.travel(p));
    if(!preview)return;
    applyJoints(preview.joints);
    if(!complete)layOut(feed,p,preview,track);
    const {strand,hardware,out}=feed.translation(p);
    for(let k=0;k<chains.length;k++){
      const mesh=chains[k].mesh;
      for(let i=0;i<mesh.count;i++){
        if(!complete){mesh.setMatrixAt(i,track[k][i]);continue}
        tmp.copy(wound!.coil[k][i]);
        tmp.elements[13]+=feed.loose(k,i)?hardware:strand;
        tmp.elements[14]+=out;
        mesh.setMatrixAt(i,tmp);
      }
      mesh.instanceMatrix.needsUpdate=true;
      mesh.computeBoundingSphere();
    }
    return preview;
  }
  function restoreGear(front:number,rear:number){
    if(!gearing || gearing.shifting)return false;
    if(front===gearing.ring && rear===(transmission?.requestedTeeth??gearing.teeth))return true;
    if(!transmission)return false;
    if(feed)release(0);
    reseat=transmission.restore(front,rear);
    return reseat;
  }
  return {supported,motion,gearing,canFeed,release,restoreGear,
    checkpoint(){
      const restore=drive.checkpoint();
      return ()=>{restore();reseat=true};
    },
    setTuning(params?:Record<string,number>){
      if(!transmission)return;
      if(feed)release(0);
      if(transmission.setTuning(params))reseat=true;
    },
    get fault(){return transmission?.fault??""},
    get symptom(){return transmission?.symptom??""},
    get requestedTeeth(){return transmission?.requestedTeeth??gearing?.teeth},
    get label(){return gearing?gearing.ring+"T / "+gearing.teeth+"T · "+recipe[1].split(" · ")[1]:recipe?.[1]},
    get reseat(){return reseat},
    setTeeth(value:number){return restoreGear(gearing?.ring??ring,value)},
    setRing(value:number){return restoreGear(value,transmission?.frontSelection(value)??primary)},
    shiftTo(value:number){return !!gearing && !!transmission?.request(gearing.ring,value)},
    shiftRingTo(value:number){return !!gearing && !!transmission?.request(value,transmission.frontSelection(value))},
    get cadenceRpm(){return cadenceRpm},
    setCadence(rpm:number){
      if(Number.isFinite(rpm))cadenceRpm=Math.max(30,Math.min(100,Math.round(rpm)));
    },
    get sample(){return started?drive.sample:undefined}};
}

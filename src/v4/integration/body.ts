import { driveFor, equipment } from "./drive";
import { prepareLegacyFrame } from "../../assets/systems/frame/fitP0";
import { trialBridge } from "./batch1/bridge";
import { rearHalfWidthFor } from "../../engine/frameDatums";
import { systems, type Item } from "./systems";
import type { Model } from "../head/model";
import { Box3, InstancedMesh, Matrix4, Mesh, Vector3, type Object3D } from "three";
import { AssemblyResolver, type AssemblyPart } from "../../data/assembly";
import { ProceduralBikeAdapter } from "../../engine/bike";
import { createAssetLibrary } from "../../engine/assets";
import { pickDetail, updateHighlight } from "../../engine/subsystems/interaction";
import { release, type Unit } from "../../engine/sceneTypes";
import { builtIn } from "../foundation/bridge";
import { isHead, sourceFor, type NodeBinding } from "../foundation/head";
import type { Part } from "../foundation/contracts";

// The frame's custom shader cannot be cloned by L1. Keep its own lease.
// The other V3 recipes transfer their sole build to L1, without rebuilding
// geometry to discover slots. No binary cache for these procedural assets.
async function borrow(units: Unit[], signal: AbortSignal) {
  // All optional V3 systems may have been replaced by A1 leases.
  if(!units.length)return {units,release(){},stats:()=>({starts:0,releases:0,refs:0})};
  const nodes: NodeBinding[] = [];
  units.forEach((u,i) => {
    function visit(obj: Object3D, path: string) {
      if (obj instanceof Mesh) nodes.push({mesh:obj, path, partId:pickDetail(obj,u.id)});
      obj.children.forEach((child,j) => visit(child,path+"/"+j));
    }
    visit(u.mesh,u.id+"/"+i);
  });
  let transferred=false;
  try {
    const asset=builtIn("bike",nodes);
    const library=createAssetLibrary([{asset,build:() => {
      transferred=true;
      return units;
    }}]);
    const lease=await library.open(asset.assetId,signal,"redistribute");
    return {...lease, stats:library.stats};
  } finally {
    if (!transferred) release(units);
  }
}

export const cable=(id:string) => ["shifter_cable","shifter_left_cable","dropper_remote"].includes(id);
export const seat=(p:AssemblyPart) => p.baseId==="seatpost_clamp" || p.baseId==="saddle";
export async function loadBody(selection:Record<string,string>,signal:AbortSignal,model:Model,detail:"low"|"high") {
  const hosts=AssemblyResolver(selection);
  const parts=hosts.filter(p=>
    (!isHead(p) || p.baseId==="frame_main" || p.systemId==="braking") && !cable(p.partId));
  const frameId=parts.find(p=>p.baseId==="frame_main")!.partId;
  const add=systems(model,selection,hosts,detail);
  const legacy=parts.filter(p=>!add.takes(p));
  let drivetrain:Awaited<ReturnType<typeof equipment>>;
  let frame:Unit[]=[];
  let restoreHorst:(()=>void)|undefined;
  let items:Item[]=[];
  let lease:Awaited<ReturnType<typeof borrow>>|undefined;
  let live=true;
  let previous="";
  const restore:(()=>void)[]=[];
  function highlightGroup(key:string){
    if(previous===key)return;
    restore.splice(0).forEach(f=>f());
    previous=key;
    if(!key)return;
    const u=add.items.find(i=>i.anchor.partId===key)?.unit;
    if(!u)return;
    for(const m of u.mesh.children)if(m instanceof Mesh){
      const original=m.material,copy=original.clone();
      copy.emissive.setHex(0x087896);
      m.material=copy;
      restore.push(()=>{m.material=original;copy.dispose()});
    }
  }
  function close(){
    if (!live) return;
    live=false;
    highlightGroup("");
    for(const {unit} of items)unit.mesh.removeFromParent();
    drivetrain?.release();
    add.release();
    lease?.release();
    restoreHorst?.();
    release(frame);
  }
  try {
    drivetrain=await equipment(selection,hosts,detail);
    const raw=await new ProceduralBikeAdapter().load(legacy.filter(p=>!drivetrain || p.systemId!=="drivetrain"));
    prepareLegacyFrame(raw,selection["slot.wheelset"],rearHalfWidthFor(hosts[0]?.geometryHints),selection);
    frame=raw.filter(u=>u.id===frameId);
    const horst=frame.find(u=>u.id==="frame_full_sus");
    // A1 d11 owns both the pins and the rigid/dropper seat relief.
    // Apply the independent bridge once, after A1 has consumed B0.
    const rigidSeatRelief=!!horst?.mesh.userData.fit93 &&
      selection["slot.seatpost"]==="rigid_seatpost_alloy" &&
      selection["slot.wheelset"]==="wheelset_29_boost_ta_tubeless";
    if(horst)restoreHorst=trialBridge(horst).restore;
    lease=await borrow(raw.filter(u=>u.id!==frameId),signal);
    signal.throwIfAborted();
    const byId=new Map(parts.map(p=>[p.partId,p]));
    const owners=new WeakMap<Object3D,string>();
    const included=drivetrain?.units.filter(u=>!cable(u.id))??[];
    const old=[...frame,...lease.units,...included].map((unit,i)=>{
      const part=byId.get(unit.id)!;
      const mesh=unit.mesh;
      mesh.traverse(o=>owners.set(o,unit.id));
      mesh.position.fromArray(unit.origin);
      mesh.updateMatrixWorld(true);
      // buildChain already unions every pin into geometry.boundingBox.
      // Re-applying every instance transform doubles the path and shifts framing.
      const box=mesh instanceof InstancedMesh ? unit.box.clone().applyMatrix4(mesh.matrixWorld) :
        new Box3().setFromObject(mesh);
      const rest=mesh.matrix.toArray();
      mesh.matrixAutoUpdate=false;
      // A tire pair or an instanced chain has several draw roots, one learning ID.
      const anchor:Part={partId:"body/"+i+"/"+unit.id,hostId:unit.id,parentId:null,
        assembly:part.systemId,slotId:part.slotId,variantId:part.variantId??null,space:"bike",
        local:rest,rest,world:rest,pivotLocal:[0,0,0],axisLocal:new Vector3(...unit.major).lengthSq() ?
          new Vector3(...unit.major).normalize().toArray():[0,0,1],mates:[],dependsOn:[],
        visibleBox:{min:box.min.toArray(),max:box.max.toArray()},source:sourceFor("bike")};
      return {part,unit,anchor};
    });
    if(legacy.some(p=>!old.some(i=>i.part===p)))throw Error("Missing legacy unit");
    items=[...old,...add.items];
    for(const {unit,anchor} of add.items)unit.mesh.traverse(o=>owners.set(o,anchor.partId));
    const binding=add.bind(old,drivetrain?.frame.anchors);
    const drive=driveFor(selection,old,drivetrain,{...model.frame,anchors:binding.anchors,order:binding.order});
    const host=binding.anchors.find(a=>a.partId===binding.rearHost);
    if(horst?.mesh.userData.axleSeat===selection["slot.wheelset"] && host?.hostId==="frame_full_sus" &&
       drive.supported && drivetrain && drivetrain.quick===(selection["slot.wheelset"]==="wheelset_275_qr_tube")){
      Object.assign(host,{rearFit:selection["slot.wheelset"]});
    }
    return {...add,...binding,drivetrain,drive,items,parts:[...parts,...add.parts],frameId,rigidSeatRelief,close,stats:lease.stats,
      pick:(o:Object3D)=>add.a?.pick(o)??owners.get(o),
      display(world:Map<string,Matrix4>,visible:Set<string>,id:string){
        for(const {anchor,unit} of old){
          const mesh=unit.mesh;
          mesh.visible=visible.has(anchor.partId);
          if(!mesh.visible)continue;
          mesh.matrix.copy(world.get(anchor.partId)!);
          mesh.matrixWorldNeedsUpdate=true;
          updateHighlight(unit,id==="rear_derailleur"?"":id,"",false);
        }
        // A1 units are flat draw roots. Shared wheel materials stay immutable.
        highlightGroup(add.findWheel(id)?.partId??add.brake.byId(id)?.partId??"");
        add.brake.brakes.syncGuides(world,false);
        for(const {anchor,unit} of add.items){
          const mesh=unit.mesh;
          mesh.visible=visible.has(anchor.partId);
          if(!mesh.visible)continue;
          mesh.matrix.copy(world.get(anchor.partId)!);
          mesh.matrixWorldNeedsUpdate=true;
          if(anchor.assembly!=="wheelset" && anchor.assembly!=="braking")updateHighlight(unit,id,"",false);

        }
      }};
  }catch(e){close();throw e}
}
export type Body=Awaited<ReturnType<typeof loadBody>>;

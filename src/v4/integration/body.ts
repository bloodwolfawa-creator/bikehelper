import { groundSupport } from "./ground";
import { driveFor, equipment } from "./drive";
import { cable } from "./controlLines";
export { cable } from "./controlLines";
import { systems, type Item } from "./systems";
import type { Model } from "../head/model";
import { Box3, InstancedMesh, Matrix4, Mesh, Vector3, type Object3D } from "three";
import { AssemblyResolver, type AssemblyPart } from "../../data/assembly";
import { updateHighlight } from "../../engine/subsystems/interaction";
import { isHead } from "../foundation/head";
import type { Part } from "../foundation/contracts";

export const seat=(p:AssemblyPart) => p.baseId==="seatpost_clamp" || p.baseId==="saddle";
export async function loadBody(selection:Record<string,string>,signal:AbortSignal,model:Model,detail:"low"|"high") {
  const hosts=AssemblyResolver(selection);
  const parts=hosts.filter(p=>
    !isHead(p) || p.baseId==="frame_main" || p.systemId==="braking");
  const frameId=parts.find(p=>p.baseId==="frame_main")!.partId;
  const add=systems(model,selection,hosts,detail);
  const driveParts=parts.filter(p=>!add.takes(p));
  let drivetrain:Awaited<ReturnType<typeof equipment>>|undefined;
  let items:Item[]=[];
  let live=true;
  // One frame/wheel/brake assembly lease and one drive lease. They own
  // different meshes. A second close must never dispose either twice.
  let starts=1,releases=0;
  const stats=()=>({starts,releases,refs:starts-releases});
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
    if(drivetrain){drivetrain.release();releases++}
    add.release();
    releases++;
  }
  try {
    signal.throwIfAborted();
    const kit=await equipment(selection,hosts,detail);
    drivetrain=kit;
    starts++;
    signal.throwIfAborted();
    const horst=add.a.units.find(u=>u.id==="frame_full_sus");
    const rigidSeatRelief=!!horst && selection["slot.seatpost"]==="rigid_seatpost_alloy" &&
      selection["slot.wheelset"]==="wheelset_29_boost_ta_tubeless";
    const byId=new Map(driveParts.map(p=>[p.partId,p]));
    const owners=new WeakMap<Object3D,string>();
    const mounted=kit.units.filter(u=>!cable(u.id)).map((unit,i)=>{
      const part=byId.get(unit.id);
      if(!part)throw Error("Unexpected mounted part "+unit.id);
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
        visibleBox:{min:box.min.toArray(),max:box.max.toArray()},source:kit.asset.source};
      return {part,unit,anchor};
    });
    if(driveParts.some(p=>!mounted.some(i=>i.part===p)))throw Error("Missing mounted drive part");
    items=[...mounted,...add.items];
    for(const {unit,anchor} of add.items)unit.mesh.traverse(o=>owners.set(o,cable(unit.id)?unit.id:anchor.partId));
    const binding=add.bind(mounted,kit.frame.anchors);
    const drive=driveFor(selection,mounted,kit,{...model.frame,anchors:binding.anchors,order:binding.order});
    const host=binding.anchors.find(a=>a.partId===binding.rearHost);
    if(horst?.mesh.userData.axleSeat===selection["slot.wheelset"] && host?.hostId==="frame_full_sus" &&
       drive.supported && kit.quick===(selection["slot.wheelset"]==="wheelset_275_qr_tube")){
      Object.assign(host,{rearFit:selection["slot.wheelset"]});
    }
    return {...add,...binding,ground:groundSupport(add.wheels),drivetrain:kit,drive,items,parts:[...parts,...add.parts],frameId,rigidSeatRelief,close,stats,
      pick:(o:Object3D)=>add.a.pick(o)??owners.get(o),
      display(world:Map<string,Matrix4>,visible:Set<string>,id:string){
        for(const {anchor,unit} of mounted){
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

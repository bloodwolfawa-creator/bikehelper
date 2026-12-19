import { brakeSet } from "./brakes";
import { roadBar, roadRim, roadWidth } from "../../data/road";
import { cable, controlItem } from "./controlLines";
import { release as dispose } from "../../engine/sceneTypes";
import { registerDrive } from "./drive";
import { Box3, Matrix4, Mesh, Vector3 } from "three";
import { createFrame, replaces } from "../../assets/systems/frame";
import { createWheels, variants } from "../../assets/systems/wheels";
import type { AssemblyPart } from "../../data/assembly";
import type { Unit } from "../../engine/sceneTypes";
import type { Part } from "../foundation/contracts";
import { orderParts } from "../foundation/frame";
import type { Model } from "../head/model";

type Detail="low"|"high";
export type Item={unit:Unit,anchor:Part,part:AssemblyPart};
const roles:Record<string,string>={body:"轮圈与花鼓",tyre:"轮胎",cap:"气嘴帽",axle:"轮轴",
  springL:"左锥簧",springR:"右锥簧",nut:"调节螺母"};

// Keep the original business IDs for knowledge. A draw root on a specific
// wheel has a distinct selection and motion key, even for a shared tyre ID.
export function systems(model:Model, selection:Record<string,string>, hosts:AssemblyPart[], detail:Detail) {
  const variant=variants.find(v=>v===selection["slot.wheelset"]);
  if(!variant)throw Error("Unknown wheelset");
  const road=selection["bike.type"]==="road";
  const a=createFrame(detail,selection,model);
  if(!a)throw Error("Missing V4 frame");
  const brake=brakeSet(selection,detail,hosts);
  let w:ReturnType<typeof createWheels>|undefined;
  const controls:Item[]=[];
  const release=()=>{a.release();w?.release();brake.brakes.release();dispose(controls.map(i=>i.unit))};
  try{
    const wheels=w=createWheels(variant,detail,road,selection);
    const items:Item[]=[],parts:AssemblyPart[]=[];
    const byId=new Map(hosts.map(p=>[p.partId,p]));
    const knowledge=new Map<string,string>();
    const details=new Map<string,Part["visibleBox"]>();
    const child=(id:string,nameZh:string,owner:string)=>{
      const host=byId.get(owner);
      if(!host)throw Error("Unresolved A1 host "+owner);
      const part={...host,partId:id,nameZh,nameEn:host.nameEn+" "+id};
      parts.push(part);
      knowledge.set(id,owner);
      return part;
    };
    {
      for(const anchor of a.anchors){
        const id=anchor.partId;
        const unit=a.units.find(u=>u.id===id);
        if(replaces.some(k=>k===id)){
          if(unit)items.push({anchor,unit,part:byId.get(id)!});
          continue;
        }
        const part=child(id,a.labels[id],anchor.parentId!);
        if(unit)items.push({anchor,part,unit});
      }
    }
    for(const anchor of wheels.anchors){
      const {role,partId,wheel,existingPartId}=anchor;
      const unit=wheels.units.find(u=>u.mesh.name===partId)!;
      let part=byId.get(existingPartId)!;
      if(role!=="mount"){
        const label=road && role==="body"?roadRim(selection)+" mm 轮圈与花鼓":
          road && role==="tyre"?"700×"+roadWidth(selection)+(roadWidth(selection)>=38?"C 碎石胎":"C 光胎"):
          role==="axle" && variant===variants[1]?"快拆杆":roles[role];
        part=child(partId,(wheel==="front"?"前轮":"后轮")+label,existingPartId);
      }
      if(role==="body"){
        // The hub/valve is a small part of the same wheel draw group.
        // Use its actual bounds for detail fitting without splitting its ID.
        const box=new Box3();
        const names=variant===variants[2]?["valve","valve-tip","stem-relief","locknut"]:["shell"];
        for(const m of unit.mesh.children)if(m instanceof Mesh && names.includes(m.name)){
          m.geometry.computeBoundingBox();
          box.union(m.geometry.boundingBox!);
        }
        if(box.isEmpty())throw Error("Missing wheel focus geometry");
        box.translate(new Vector3(...unit.origin));
        details.set(partId,{min:box.min.toArray(),max:box.max.toArray()});
      }
      items.push({anchor,part,unit});
    }
    for(const part of hosts.filter(p=>cable(p.partId))) {
      const control=controlItem(part,road,roadBar(selection));
      controls.push(control);
      knowledge.set(control.anchor.partId,part.partId);
    }
    items.push(...brake.items,...controls);
    parts.push(...brake.parts);
    for(const {anchor,unit} of brake.items)knowledge.set(anchor.partId,unit.id);
    items.forEach(({unit})=>unit.mesh.matrixAutoUpdate=false);
    const takes=(p:AssemblyPart)=>cable(p.partId) || p.systemId==="braking" || p.slotId==="slot.wheelset" || replaces.some(id=>id===p.partId);
    const findWheel=(id:string)=>wheels.anchors.find(p=>p.partId===id) ??
      wheels.anchors.find(p=>p.existingPartId===id && (p.role==="body"||p.role==="tyre"));
    const joint=a.frame;
    function bind(mounted:Item[],recipe:readonly Part[]){
      // Copy mates so a fork swap or a fallback never mutates an input manifest.
      const anchors=[...joint.anchors,...mounted.map(i=>i.anchor),...wheels.anchors]
        .map(p=>({...p,mates:[...p.mates]}));
      const get=(id:string)=>anchors.find(p=>p.partId===id)!;
      const fork=model.keys.fork;
      // The cockpit's frame_main is also the drive reference. It is not
      // the load-bearing frame on a Horst bike. Use the actual draw root.
      const soft=selection["slot.rear_frame"]==="full_sus_horst_29";
      const frames=items.filter(({unit,anchor,part})=>unit.id==="frame_full_sus" &&
        part.partId===unit.id && anchor.hostId===unit.id && anchor.space==="bike" &&
        anchor.slotId==="slot.rear_frame" && anchor.variantId===selection["slot.rear_frame"]);
      if(soft && frames.length!==1)throw Error("Missing or ambiguous Horst frame");
      const rear=soft?frames[0].anchor.partId:"frame_main";
      function mountAt(id:string,parentId:string){
        const parent=get(parentId),child=get(id);
        if(child.parentId && child.parentId!==parentId){
          const old=get(child.parentId);
          if(old)old.mates=old.mates.filter(k=>k!==id);
          child.mates=child.mates.filter(k=>k!==child.parentId);
        }
        const rest=new Matrix4().fromArray(parent.world).invert().multiply(new Matrix4().fromArray(child.world));
        child.parentId=parent.partId;
        child.dependsOn=[parent.partId];
        child.rest=rest.toArray();
        child.local=rest.toArray();
        if(!child.mates.includes(parent.partId))child.mates.push(parent.partId);
        if(!parent.mates.includes(id))parent.mates.push(id);
      }
      for(const mount of wheels.anchors.filter(b=>b.role==="mount")){
        mountAt(mount.partId,mount.wheel==="front"?fork:rear);
      }
      anchors.push(...brake.anchors.map(p=>({...p,mates:[...p.mates]})));
      const split=fork==="suspension_fork" || fork==="fork_coil";
      const frontSupport=split?"g1.legL":fork;
      for(const b of brake.anchors){
        if(b.role==="rotor")mountAt(b.partId,wheels.anchors.find(k=>k.role==="body" && k.wheel===b.side)!.partId);
        if(b.role==="lever")mountAt(b.partId,"handlebar_grips");
        if(b.role==="caliper")mountAt(b.partId,b.side==="rear"?rear:frontSupport);
      }
      registerDrive(selection,mounted,anchors,mountAt,recipe);
      for(const {anchor} of controls){
        anchors.push({...anchor,mates:[]});
        mountAt(anchor.partId,"handlebar_grips");
      }
      return {anchors,order:orderParts(anchors),rearHost:rear};
    }
    return {a,brake,wheels,selection,parts,items,details,knowledge,bind,takes,findWheel,release};
  }catch(e){release();throw e}
}

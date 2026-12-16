import { brakeSet } from "./brakes";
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
  const a="keys" in model ? createFrame(detail,selection,model) : null;
  const brake=brakeSet(selection,detail,hosts);
  let w:ReturnType<typeof createWheels>|undefined;
  const release=()=>{a?.release();w?.release();brake.brakes.release()};
  try{
    const wheels=w=createWheels(variant,detail);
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
    if(a){
      for(const anchor of a.anchors){
        const id=anchor.partId;
        if(replaces.some(k=>k===id))continue;
        const part=child(id,a.labels[id],anchor.parentId!);
        const unit=a.units.find(u=>u.id===id);
        if(unit)items.push({anchor,part,unit});
      }
    }
    for(const anchor of wheels.anchors){
      const {role,partId,wheel,existingPartId}=anchor;
      const unit=wheels.units.find(u=>u.mesh.name===partId)!;
      let part=byId.get(existingPartId)!;
      if(role!=="mount"){
        const label=role==="axle" && variant===variants[1]?"快拆杆":roles[role];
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
    items.push(...brake.items);
    parts.push(...brake.parts);
    for(const {anchor,unit} of brake.items)knowledge.set(anchor.partId,unit.id);
    items.forEach(({unit})=>unit.mesh.matrixAutoUpdate=false);
    const takes=(p:AssemblyPart)=>p.systemId==="braking" || p.slotId==="slot.wheelset" || !!a && replaces.some(id=>id===p.partId);
    const findWheel=(id:string)=>wheels.anchors.find(p=>p.partId===id) ??
      wheels.anchors.find(p=>p.existingPartId===id && (p.role==="body"||p.role==="tyre"));
    function bind(legacy:Item[],recipe?:readonly Part[]){
      const joint=a?.frame??model.frame;
      // Copy mates so a fork swap or a fallback never mutates an input manifest.
      const anchors=[...joint.anchors,...legacy.map(i=>i.anchor),...wheels.anchors]
        .map(p=>({...p,mates:[...p.mates]}));
      const get=(id:string)=>anchors.find(p=>p.partId===id)!;
      const fork="keys" in model?model.keys.fork:hosts.find(p=>p.baseId==="suspension_fork")!.partId;
      // The cockpit's frame_main is also the drive reference. It is not
      // the load-bearing frame on a Horst bike. Use the actual draw root.
      const soft=selection["slot.rear_frame"]==="full_sus_horst_29";
      const frames=legacy.filter(({unit,anchor,part})=>unit.id==="frame_full_sus" &&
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
      // D2 replaces the old G2 placeholder. E98 and E99 share these IDs.
      const retain=(id:string)=>!id.startsWith("brake_levers");
      for(let i=anchors.length-1;i>=0;i--){
        const p=anchors[i];
        if(!retain(p.partId)){anchors.splice(i,1);continue}
        p.mates=p.mates.filter(retain);
        p.dependsOn=p.dependsOn.filter(retain);
      }
      anchors.push(...brake.anchors.map(p=>({...p,mates:[...p.mates]})));
      // The built-in air fork has no separate lower leg. E98 and E99 also validate
      // the stationary front axle carrier as a support (never the spinning hub).
      const air=fork==="suspension_fork";
      const carrier=air && !("keys" in model)
        ? wheels.anchors.find(w=>w.role==="mount" && w.wheel==="front")?.partId
        : undefined;
      const frontSupport=air && get("g1.legL")?"g1.legL":carrier??fork;
      for(const b of brake.anchors){
        if(b.role==="rotor")mountAt(b.partId,wheels.anchors.find(k=>k.role==="body" && k.wheel===b.side)!.partId);
        if(b.role==="lever")mountAt(b.partId,"handlebar_grips");
        if(b.role==="caliper")mountAt(b.partId,b.side==="rear"?rear:frontSupport);
      }
      registerDrive(selection,legacy,anchors,mountAt,recipe);
      return {anchors,order:orderParts(anchors),rearHost:rear};
    }
    return {a,brake,wheels,selection,parts,items,details,knowledge,bind,takes,findWheel,release};
  }catch(e){release();throw e}
}

import { lever } from "./brakes";
import travel from "./travel.json";
import { Matrix4, Vector3 } from "three";
import { releaseEnd } from "../../motion/drive/feed";
import { planHead } from "../../engine/explode";
import type { Interaction } from "../foundation/contracts";
import { phase, planRide } from "../../engine/explode/whole";
import type { Body } from "./body";
import { applyDeparture } from "./batch1/departure";

export const bolts=new Map(travel.map(t=>[t.id,t]));
export function opening(f:Interaction){
  const plan=planHead(f);
  if(plan.fault)throw Error("Missing joint "+plan.fault);
  return plan;
}

// Use the motion families from X2 with the current A1 business IDs.
const family:Record<string,string>={
  cassette_12s:"cassette",single_speed_cog:"cassette",chain_12s:"chain_1x",
  chain_tensioner:"rear_derailleur",crankset_2x:"crankset_1x"
};
const vector=(m:Matrix4)=>new Vector3().setFromMatrixPosition(m);
function basis(v:Vector3,m:Matrix4){
  return v.applyMatrix4(m).sub(vector(m));
}
function slide(v:Vector3){
  return new Matrix4().makeTranslation(...v.toArray());
}

export function planBike(head:Interaction,body:Body,selected:string){
  if (head.level!=="assembly" || !body.drive.canFeed) return planAt(head,body,selected);
  const progress=Math.max(0,(head.progress-releaseEnd)/(1-releaseEnd));
  const plan=planAt({...head,progress},body,selected);
  plan.frame.progress=head.progress;
  return plan;
}

function planAt(head:Interaction,body:Body,selected:string){
  const {progress:p,level}=head;
  const whole=level==="assembly";
  const items=body.items.map(i=>{
    const {part,anchor}=i;
    const brake=body.brake.byId(anchor.partId);
    // The two official brake sets supply their own tracks. Only consume
    // X2's scope and side filter for them, never its legacy whole roots.
    const baseId=brake?"binding_"+brake.side:family[part.partId]??part.baseId;
    return {...i,part:{partId:part.partId,baseId}};
  });
  const alias=selected==="frame.head_tube"?body.frameId:selected;
  const key=body.findWheel(alias)?.partId??body.items.find(i=>body.knowledge.get(i.anchor.partId)===alias)?.anchor.partId??alias;
  const plan=planRide(head,{items,x2:{anchors:body.anchors,wheels:body.wheels,tracks:body.a.tracks}},key);
  const {visible,focus,offsets,topic}=plan;
  const hide=(id:string)=>{visible.delete(id);focus.delete(id)};
  for(const w of body.wheels.anchors)if(w.role==="mount")hide(w.partId);
  if(!whole && key.startsWith("control/")){
    // Keep the installed clamp as the focus, including on a dropper
    // remote whose business slot otherwise selects the faraway seat.
    visible.clear();
    focus.clear();
    visible.add(key);
    focus.add(key);
    if(level==="local"){
      visible.add("handlebar_grips");
      for(const item of body.items)if(item.anchor.partId.startsWith("control/"))
        visible.add(item.anchor.partId);
    }
  }
  // Frame the cap together with the real stem, not the entire rim.
  if(plan.valve){
    const rim=body.wheels.anchors.find(w=>w.wheel===topic && w.role==="body");
    const stem=rim && body.details.get(rim.partId);
    if(rim && stem){
      focus.add(rim.partId);
      plan.frame.anchors=plan.frame.anchors.map(a=>a.partId===rim.partId?{...a,visibleBox:stem}:a);
    }
  }
  if(!whole && level==="part" && topic==="frame" && selected){
    const id=selected==="frame.head_tube"?"frame_main":selected;
    if(visible.has(id)){focus.clear();focus.add(id)}
  }
  if(level==="part" && selected==="rear_derailleur"){
    const target=items.find(i=>i.unit.id===selected)?.anchor.partId;
    if(target && visible.has(target)){focus.clear();focus.add(target)}
  }
  const brake=body.brake.byId(selected);
  if(!whole && brake){
    const zoom=level==="part" && brake.role==="bolt";
    for(const b of body.brake.anchors){
      if(lever(b)!==lever(brake) || b.side!==brake.side || (zoom && b.role!=="bolt" && b.role!=="rotor"))hide(b.partId);
    }
    if(zoom){focus.clear();focus.add(selected)}
  }
  if(!focus.size)for(const id of visible)focus.add(id);
  if(!p)return plan;
  // Collapse the four chain instance roots to one target. The crank's
  // displacement is relative to the BB. Pedals inherit it as a rigid set.
  const targets=new Map<string,Vector3>();
  const parts=new Map(body.anchors.map(a=>[a.partId,a]));
  for(const {anchor,unit} of items){
    if(anchor.assembly!=="drivetrain" || !parts.has(unit.id))continue;
    const m=offsets.get(anchor.partId);
    offsets.delete(anchor.partId);
    if(unit.id==="pedals" || !m || targets.has(unit.id))continue;
    targets.set(unit.id,basis(vector(m),new Matrix4().fromArray(anchor.world)));
  }
  // The A1 cassette stays seated on the 29" hub in the whole-bike
  // view. Route the one X2 mount vector to its independent E97 pivot.
  // Local and part views still use X2's axial cassette separation.
  if(whole){
    const rear=body.wheels.anchors.find(w=>w.wheel==="rear" && w.role==="mount")!;
    const shift=offsets.get(rear.partId);
    for(const id of ["cassette","cassette_12s"]){
      if(!parts.has(id))continue;
      targets.delete(id);
      if(shift)targets.set(id,basis(vector(shift),new Matrix4().fromArray(rear.world)));
    }
  }
  for(const [id,target] of targets){
    const a=parts.get(id)!;
    const parent=targets.get(a.parentId??"");
    const relative=target.clone();
    if(parent)relative.sub(parent);
    offsets.set(id,slide(basis(relative,new Matrix4().fromArray(a.world).invert())));
  }
  if(whole || (brake && !lever(brake))){
    for(const track of body.brake.brakes.travel){
      const {id,delta,level:tier}=track;
      if(!whole && body.brake.byId(id)?.side!==brake?.side)continue;
      // Disengage the caliper before wheel separation, or pad removal.
      // The rotor moves with its own wheel. No independent wheel offset.
      const u=tier==="assembly" && level!=="part"?phase(p,0,whole ? .16 : .35):
        tier===level?phase(level==="local"?(p-.35)/.65:p,...track.phase):0;
      if(u>0){
        const v=new Vector3(...delta).multiplyScalar(u);
        offsets.set(id,(offsets.get(id)??new Matrix4()).multiply(slide(v)));
      }
    }
  }
  if(whole)applyDeparture(plan,body);
  return plan;
}

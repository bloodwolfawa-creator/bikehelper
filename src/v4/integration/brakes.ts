import { createBrakes, variants, type Binding } from "../../assets/systems/brake";
import { roadBar } from "../../data/road";
import type { AssemblyPart } from "../../data/assembly";
import type { Item } from "./systems";

const labels:Record<string,string>={
  bolt:"盘钉",lever:"刹把座",blade:"刹把片",rotor:"碟片",caliper:"卡钳",
  inner:"内来令片",outer:"外来令片",arm:"驱动臂",adjuster:"调节件",
  union:"油管接头",stop:"止挡",start:"管线起端",end:"管线末端",barrel:"调节筒",master:"主缸"
};
export const lever=(p:Binding)=>p.existingPartId.startsWith("brake_levers");
export function brakeSet(selection:Record<string,string>,detail:"high"|"low",hosts:AssemblyPart[]){
  const variant=variants.find(v=>v===selection["slot.brakes"]);
  if(!variant)throw Error("Unknown brake variant");
  const brakes=createBrakes(variant,detail,selection["bike.type"]==="road",roadBar(selection));
  const anchors=brakes.anchors;
  const parts:AssemblyPart[]=[],items:Item[]=[];
  const map=new Map(anchors.map(p=>[p.partId,p]));
  for(const [i,b] of anchors.entries()){
    if(b.role==="guide")continue;
    const host=hosts.find(h=>h.partId===b.existingPartId)!;
    const name=(b.side==="front"?"前":"后")+(b.integrated?"刹手变座":labels[b.role])+(b.role==="bolt"?Number(b.partId.at(-1))+1:"");
    const part={...host,partId:b.partId,nameZh:name,nameEn:host.nameEn+" "+b.partId};
    if(b.partId!==host.partId)parts.push(part);
    items.push({part:b.partId===host.partId?host:part,anchor:b,unit:brakes.units[i]});
  }
  return {brakes,anchors,items,parts,byId:(id:string)=>map.get(id)};
}

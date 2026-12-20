import {adjustable,catalogue,conflict,dye,install,load,mounts,offset,option,rails,slide,
  type Loadout,type Mount,type Option} from "./catalog";
import type {Plan} from "./plans";

export type Product=Option&{sites:Mount[];key:string;name:string};
function stock(){
  const all:Product[]=[];
  for(const k of mounts)for(const o of catalogue[k].choices){
    const shared=all.find(p=>p.id===o.id&&p.label===o.label);
    if(shared){shared.sites.push(k);continue}
    const name=k==="left"?o.label+" 驮包":k==="bottle"?o.label+" 水壶":k==="mirror"?o.label+"后视镜":o.label;
    all.push({...o,sites:[k],key:k+"/"+o.id,name});
  }
  return all;
}
export const products=stock();
export const findPiece=(k:Mount,id:string)=>products.find(p=>p.id===id&&p.sites.includes(k))!;
export function prepare(plan:Plan,k:Mount,id:string){
  let kit=plan.kit;
  const support=!!id&&rails.some(q=>q===k)&&(!kit.parts.rack||kit.parts.rack==="beam"&&(k!=="deck"||id==="basket"));
  if(support)kit=install(kit,"rack","rails");
  const error=conflict(plan.slots,kit,k,id);
  return {kit:error?plan.kit:install(kit,k,id),support,error};
}
// A transfer moves a physical piece. Colour and contents travel with it,
// while the target's rail travel limits still apply.
export function relocate(kit:Loadout,from:Mount,to:Mount){
  const id=kit.parts[from],other=kit.parts[to];
  if(!id||from===to||!findPiece(from,id).sites.includes(to))return;
  if(other&&!findPiece(to,other).sites.includes(from))return;
  let next=install(install(kit,from,""),to,"");
  function move(source:Mount,target:Mount){
    const item=kit.parts[source]!;
    next=install(next,target,item);
    if(option(target,item)!.capacity)next=load(next,target,kit.cargo[source]??0);
    if(kit.colors?.[source])next=dye(next,target,kit.colors[source]);
    if(adjustable(target)&&adjustable(source))next=slide(next,target,offset(kit,source));
  }
  move(from,to);
  if(other)move(to,from);
  return next;
}

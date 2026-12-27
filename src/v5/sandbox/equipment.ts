import {catalogue,emptyKit,isFork,mounted,offset,option,swatches,type Loadout,type Mount} from "../equipment/catalog";
import {loads} from "../design/analysis";
import {datums,type Design} from "../design/geometry";
import type {Inventory} from "./kit";

const idAfter:Partial<Record<Mount,string>>={left:"leftBag",right:"rightBag",front:"frontBag",deck:"deckBag",saddle:"seatBag"};
export const kitId=(mount:Mount)=>idAfter[mount]??"fit"+mount[0].toUpperCase()+mount.slice(1);
export const unitColor=(k:Loadout,id:Mount)=>swatches[k.colors?.[id]??k.color]?.[1]??"#a15a35";
export const mountedHere=(d:Design,k:Mount)=>d.rack!=="none"||!["rack","left","right","deck"].includes(k);

export function baggageLoads(d:Design,kit:Loadout=emptyKit()){
  const basic=loads(d);
  const {parts:p,cargo}=kit;
  const frontPair=(cargo.forkLeft??0)+(cargo.forkRight??0);
  const barShare=(cargo.front??0)+(frontPair||p.front?0:1);
  const front=basic.front*barShare/Math.max(.001,frontPair+barShare);
  const share=(cargo.left??0)+(cargo.right??0);
  const top=p.deck?(share?(cargo.deck??0)/Math.max(.001,share+(cargo.deck??0)):1):0;
  return {front,back:basic.back,deck:basic.back*top,left:basic.left*(1-top),right:basic.right*(1-top)};
}
export function extras(d:Design,k:Loadout=emptyKit()){
  const more=mounted(k).filter(v=>v!=="rack"&&mountedHere(d,v));
  const load=baggageLoads(d,k);
  for(const key of ["left","right","front"] as const)if(load[key]&&!more.includes(key))more.push(key);
  return more;
}
export function hostFor(k:Mount,d:Design){
  if(isFork(k)||k==="frontGuard")return "lowers";
  if(k==="rearGuard"||k==="stand")return "swing";
  if(k==="saddle")return "saddle";
  if(k==="tail")return d.rack==="none"?"post":"rack";
  if(k==="deck"||k==="left"||k==="right")return "rack";
  return catalogue[k].group==="车把"?"bar":"frame";
}
export function inventoryExtras(parts:Inventory,d:Design,kit:Loadout=emptyKit()){
  for(const k of extras(d,kit)){
    const id=kitId(k),spec=option(k,kit.parts[k]),name=catalogue[k].title;
    parts.set(id,{id,zone:"rack",name,host:hostFor(k,d),size:spec?.label??"定制",family:"kit",mount:k});
  }
}
// Include each bag and its share of the drawing payload once. A carrier
// on the parts tray takes its load with it without mutating the blueprint.
export function mounting(d:Design,k:Loadout=emptyKit(),fitted:(id:string)=>boolean=()=>true){
  let mass=0,wind=0,side=0,mx=0,my=0,mz=0;
  const g=datums(d),load=baggageLoads(d,k),fork=loads(d).front-load.front;
  const total=(k.cargo.forkLeft??0)+(k.cargo.forkRight??0);
  function add(kg:number,x:number,y:number,z:number,drag=0,proj=0){
    mass+=kg;mx+=kg*x;my+=kg*y;mz+=kg*z;
    wind+=drag;side+=proj;
  }
  if(d.rack!=="none"&&fitted("rack"))
    add((d.rack==="post"?.47:.79)*d.rackLength/342,d.rackX*.001,g.deck[1]*.001,0,.004,.012);
  for(const key of extras(d,k)){
    if(!fitted(kitId(key)))continue;
    const it=option(key,k.parts[key]),where=catalogue[key];
    const cargo=key==="left"||key==="right"||key==="deck"||key==="front"?load[key]:
      isFork(key)?fork*(k.cargo[key]??0)/Math.max(.001,total):k.cargo[key]??0;
    const kg=(it?.mass??.42)+cargo;
    let x=where.x,y=where.y,z=where.z;
    const shift=offset(k,key)*.001;
    if(key==="deck"||key==="left"||key==="right"){
      x=g.deck[0]*.001+(key==="deck"?0:shift);
      y=g.deck[1]*.001+(key==="deck"?.08:-.12);
    }else if(where.group==="车把"){
      x=g.bar[0]*.001+(key==="front"?.08:0);y=g.bar[1]*.001+(key==="front"?-.096:.025);
      z=key==="mirror"?(it?.id==="left"?-.5:.5)*(.001*d.bar+.218):z+shift;
    }else if(isFork(key)){
      x=d.wheelbase*.001-(.19+shift)*Math.cos(g.head);y=g.r*.001+(.19+shift)*Math.sin(g.head);
    }else if(key==="saddle"){x=g.saddle[0]*.001-.113;y=g.saddle[1]*.001-.08}
    else x+=shift;
    add(kg,x,y,z,it?.drag??.02,it?.side??.025);
  }
  return {mass,wind,side,mx,my,mz};
}

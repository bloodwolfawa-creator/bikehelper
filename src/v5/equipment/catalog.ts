import type {Slots} from "../experiments";
import {mm} from "../../engine/frameDatums";
import {clamp} from "../physics";

// Positions in metres from the rear contact patch. All weights, bag limits
// and attachment combinations belong to the simulated equipment below.
export const zones=["传动与轮组","车尾","车架","车把","载重"] as const;
export type Zone=typeof zones[number]|"选件";
type Group=Exclude<Zone,"传动与轮组"|"载重"|"选件">;
export type Option={id:string;label:string;mass:number;capacity:number;drag:number;side:number};
function item(id:string,label:string,mass:number,capacity=0,drag=0,side=0):Option{
  return {id,label,mass,capacity,drag,side};
}
function mount(group:Group,title:string,x:number,y:number,z:number,...choices:Option[]){
  return {group,title,x,y,z,choices};
}
const bags=[item("small","12 L",.66,4,.012,.069),item("large","20 L",.91,7,.023,.11)];
const bottles=[item("half","500 ml",.105,.5,.001,.009),item("large","750 ml",.132,.75,.002,.014)];
const cages=[item("dry","防水叉包",.282,2,.012,.042),...bottles];
export const catalogue={
  rack:mount("车尾","后货架",.008,.651,0,item("rails","双层货架",.84,0,.004,.012),item("beam","座管货架",.57,0,.003,.01)),
  deck:mount("车尾","架顶行李",-.045,.843,0,item("trunk","架顶包",.52,5,.012,.047),item("basket","后车筐",.81,6,.027,.054)),
  left:mount("车尾","左侧驮包",-.066,.574,-.145,...bags),
  right:mount("车尾","右侧驮包",-.066,.574,.145,...bags),
  saddle:mount("车尾","坐垫尾包",.072,.864,0,item("mini","工具尾包",.14,.75,.001,.009),item("roll","卷口尾包",.39,2.5,.008,.045)),
  tail:mount("车尾","尾灯",.065,.864,0,item("post","后灯",.065),item("wide","长条尾灯",.093)),
  triangle:mount("车架","三角包",.477,.624,0,item("wedge","前角包",.19,1,.002,.027),item("half","半框包",.31,2,.004,.06)),
  top:mount("车架","上管包",.724,.888,0,item("zip","补给包",.105,.5,.002,.013),item("long","长途包",.205,1,.003,.028)),
  bottle:mount("车架","下管水壶",.55,.548,0,...bottles),
  reserve:mount("车架","座管水壶",.42,.547,0,...bottles),
  forkLeft:mount("车架","左前叉挂架",1.046,.528,-.137,...cages),
  forkRight:mount("车架","右前叉挂架",1.046,.528,.137,...cages),
  frontGuard:mount("车架","前挡泥板",1.081,.586,0,item("arc","长挡泥板",.23,0,.004,.012),item("short","短挡泥板",.093,0,.002,.005)),
  rearGuard:mount("车架","后挡泥板",.011,.59,0,item("arc","长挡泥板",.285,0,.004,.016),item("short","短挡泥板",.135,0,.002,.006)),
  stand:mount("车架","脚撑",.151,.318,-.07,item("leg","后置脚撑",.345)),
  extension:mount("车把","辅助车把",1.028,1.005,0,item("horn","副把角",.132,0,.003,.003),item("aero","休息把",.46,0,.006,.019)),
  front:mount("车把","车把包",.993,.931,0,item("roll","防水横包",.34,3,.036,.03),item("box","前置方包",.52,3.5,.045,.047),item("basket","前车筐",.69,3.5,.052,.055)),
  head:mount("车把","前灯",.995,1.011,0,item("beam","筒灯",.128,0,.001),item("twin","双透镜灯",.196,0,.002)),
  bell:mount("车把","车铃",.9,1.009,-.127,item("brass","黄铜铃",.056),item("alloy","黑铝铃",.033)),
  mirror:mount("车把","后视镜",.887,1.045,0,item("left","左侧",.104,0,.004,.005),item("right","右侧",.104,0,.004,.005)),
};
export type Mount=keyof typeof catalogue;
export const mounts=Object.keys(catalogue) as Mount[];
export const swatches={amber:["琥珀橙","#e79532"],river:["湖水蓝","#258395"],pine:["苔藓绿","#668855"],slate:["石墨灰","#465366"],plum:["桑葚红","#b54554"]} as const;
export type Swatch=keyof typeof swatches;
export type Loadout={parts:Partial<Record<Mount,string>>;cargo:Partial<Record<Mount,number>>;color:Swatch;gripping:boolean;shift?:Partial<Record<Rail,number>>;colors?:Partial<Record<Mount,Swatch>>};
export const emptyKit=():Loadout=>({parts:{},cargo:{},color:"amber",gripping:false});
export const option=(k:Mount,id?:string)=>catalogue[k].choices.find(v=>v.id===id);
export const mounted=(kit:Loadout)=>mounts.filter(k=>!!option(k,kit.parts[k]));
export const isFork=(k:Mount)=>k==="forkLeft"||k==="forkRight";
export const isBottle=(k:Mount,id?:string)=>k==="bottle"||k==="reserve"||isFork(k)&&(id==="half"||id==="large");
export const rails=["deck","left","right"] as const;
export const rackCapacity=(kit:Loadout)=>kit.parts.rack==="rails"?14:kit.parts.rack==="beam"?4:0;
export const weightOnRack=(kit:Loadout,skip?:Mount)=>rails.reduce((w,k)=>w+(k===skip?0:(option(k,kit.parts[k])?.mass??0)+(kit.cargo[k]??0)),0);
export function capacity(kit:Loadout,k:Mount){
  const it=option(k,kit.parts[k]);
  if(!it)return 0;
  if(!rails.some(id=>id===k))return it.capacity;
  return Math.max(0,Math.min(it.capacity,Math.floor((rackCapacity(kit)-weightOnRack(kit,k)-it.mass)*4+.00001)/4));
}
// Independent per-piece adjustments. Positions are measured in millimetres
// along the actual mounting rail, not screen pixels.
export const travel={
  rack:["平台升高",0,55],left:["左包前后",-65,30],right:["右包前后",-65,30],
  deck:["架顶前后",-45,20],top:["上管包前后",-105,15],
  forkLeft:["左架升高",-45,38],forkRight:["右架升高",-45,38],
  head:["灯座横移",-25,24],bell:["铃座横移",-24,25],
} as const;
export type Rail=keyof typeof travel;
export const adjustable=(k:Mount):k is Rail=>Object.hasOwn(travel,k);
export function offset(kit:Loadout,k:Mount){
  if(!adjustable(k))return 0;
  const v=kit.shift?.[k],rule=travel[k];
  return v&&Number.isFinite(v)?clamp(Math.round(v),rule[1],rule[2]):0;
}
export function slide(kit:Loadout,k:Rail,value:number){
  const next=structuredClone(kit);
  (next.shift??={})[k]=value;
  const safe=offset(next,k);
  if(safe)next.shift[k]=safe;
  else delete next.shift[k];
  if(!Object.keys(next.shift).length)delete next.shift;
  return next;
}
export function dye(kit:Loadout,k:Mount,color?:Swatch){
  const next=structuredClone(kit);
  if(color)(next.colors??={})[k]=color;
  else if(next.colors)delete next.colors[k];
  if(next.colors&&!Object.keys(next.colors).length)delete next.colors;
  return next;
}
export const individual=(k:Mount)=>!!catalogue[k].choices.some(o=>o.capacity);
export function conflict(_slots:Slots,kit:Loadout,k:Mount,id:string){
  const p=kit.parts;
  if(k==="rack"&&id!==p.rack){
    if(!id&&rails.some(q=>p[q]))return "先取下货架上的驮包、架顶包或车筐。";
    if(id==="beam"&&(p.left||p.right||p.deck==="basket"||weightOnRack(kit)>4))
      return "座管货架只支持轻量架顶包，不能挂侧包、车筐或超出 4 kg。";
  }
  if(!id)return "";
  if(!option(k,id))return "此配件不在当前目录中。";
  if(rails.some(q=>q===k)){
    if(!p.rack)return "先安装后货架。";
    if((k!=="deck"||id==="basket")&&p.rack!=="rails")return "需要带侧轨的双层货架。";
    if(weightOnRack(kit,k)+option(k,id)!.mass>rackCapacity(kit))return "货架余量不足，请先减载。";
  }
  return "";
}
export function install(kit:Loadout,k:Mount,id:string){
  const next=structuredClone(kit);
  if(!id){
    delete next.parts[k];delete next.cargo[k];
    if(adjustable(k)&&next.shift)delete next.shift[k];
    if(next.shift&&!Object.keys(next.shift).length)delete next.shift;
    if(next.colors)delete next.colors[k];
    if(next.colors&&!Object.keys(next.colors).length)delete next.colors;
  }
  else{
    next.parts[k]=id;
    const max=capacity(next,k);
    if(max>0)next.cargo[k]=isBottle(k,id)?max:Math.min(max,next.cargo[k]??0);
    else delete next.cargo[k];
  }
  if(k==="extension")next.gripping=!!id;
  return next;
}
export function load(kit:Loadout,k:Mount,kg:number){
  const next=structuredClone(kit),limit=capacity(kit,k);
  if(option(k,kit.parts[k])?.capacity)next.cargo[k]=clamp(Number.isFinite(kg)?Math.round(kg*4)/4:0,0,limit);
  return next;
}
// Validate even data produced by an older version. Only use known mounts,
// and resolve dependencies and limits in the same order as a fresh build.
export function normalize(slots:Slots,raw?:Partial<Loadout>){
  let kit=emptyKit();
  if(raw?.color&&Object.hasOwn(swatches,raw.color))kit.color=raw.color;
  for(const k of mounts){
    const id=raw?.parts?.[k];
    if(!id||conflict(slots,kit,k,id))continue;
    kit=install(kit,k,id);
    if(adjustable(k)&&typeof raw?.shift?.[k]==="number")kit=slide(kit,k,raw.shift[k]!);
    const shade=raw?.colors?.[k];
    if(individual(k)&&typeof shade==="string"&&Object.hasOwn(swatches,shade))kit=dye(kit,k,shade);
    const amount=raw?.cargo?.[k];
    if(amount!==undefined)kit=load(kit,k,amount);
  }
  kit.gripping=!!kit.parts.extension&&raw?.gripping===true;
  return kit;
}
export const rackGeometry=(suspended:boolean,beam:boolean)=>({
  aft:suspended?(beam?.244:.395):beam?.118:0,
  lift:beam?(suspended?.466:.177):.112,
});
export function measure(kit:Loadout,suspended=false){
  const {aft,lift}=rackGeometry(suspended,kit.parts.rack==="beam");
  let dry=0,load=0,mx=0,my=0,mz=0,drag=0,side=0;
  const items=mounted(kit);
  for(const k of items){
    const it=option(k,kit.parts[k])!,p=catalogue[k],cargo=kit.cargo[k]??0;
    const mass=it.mass+cargo;
    dry+=it.mass;load+=cargo;drag+=it.drag;side+=it.side;
    const v=offset(kit,k)/1000;
    const rail=!!kit.parts.rack&&(k==="rack"||k==="left"||k==="right"||k==="deck"||k==="tail"||k==="saddle");
    const tail=rail&&(k==="tail"||k==="saddle");
    const along=k==="top"||k==="left"||k==="right"||k==="deck";
    const raised=rail?offset(kit,"rack")/1000+(lift-.112)/mm(1000):0;
    mx+=mass*((tail?k==="tail"&&kit.parts.saddle?-.345:-.218:p.x)+(along?v:isFork(k)?-.29*v:0)-(rail?aft/mm(1000):0));
    my+=mass*((tail?.76:p.y)+raised+(isFork(k)?.957*v:k==="top"?.2*v:0));
    mz+=mass*((k==="mirror"?(it.id==="left"?-.29:.29):p.z)+(k==="bell"||k==="head"?v:0));
  }
  return {dry,load,mass:dry+load,mx,my,mz,drag,side,count:items.length};
}

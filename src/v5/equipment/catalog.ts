import {isRoad} from "../../data/road";
import type {Slots} from "../experiments";
import {clamp} from "../physics";

// Positions in metres from the rear contact patch. All weights, bag limits
// and attachment combinations belong to the simulated equipment below.
export const zones=["传动与轮组","车尾","车架","车把","载重"] as const;
export type Zone=typeof zones[number];
type Group=Exclude<Zone,"传动与轮组"|"载重">;
export type Option={id:string;label:string;mass:number;capacity:number;drag:number;side:number};
function item(id:string,label:string,mass:number,capacity=0,drag=0,side=0):Option{
  return {id,label,mass,capacity,drag,side};
}
function mount(group:Group,title:string,x:number,y:number,z:number,...choices:Option[]){
  return {group,title,x,y,z,choices};
}
const bags=[item("small","12 L",.66,4,.012,.069),item("large","20 L",.91,7,.023,.11)];
const bottles=[item("half","500 ml",.105,.5,.001,.009),item("large","750 ml",.132,.75,.002,.014)];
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
  frontGuard:mount("车架","前挡泥板",1.081,.586,0,item("arc","长挡泥板",.23,0,.004,.012),item("short","短挡泥板",.093,0,.002,.005)),
  rearGuard:mount("车架","后挡泥板",.011,.59,0,item("arc","长挡泥板",.285,0,.004,.016),item("short","短挡泥板",.135,0,.002,.006)),
  stand:mount("车架","脚撑",.151,.318,-.07,item("leg","后置脚撑",.345)),
  extension:mount("车把","辅助车把",1.028,1.005,0,item("horn","副把角",.132,0,.003,.003),item("aero","休息把",.46,0,.006,.019)),
  front:mount("车把","车把包",.993,.931,0,item("roll","防水横包",.34,3,.036,.03),item("box","前置方包",.52,3.5,.045,.047)),
  head:mount("车把","前灯",.995,1.011,0,item("beam","筒灯",.128,0,.001),item("twin","双透镜灯",.196,0,.002)),
  bell:mount("车把","车铃",.9,1.009,-.127,item("brass","黄铜铃",.056),item("alloy","黑铝铃",.033)),
  mirror:mount("车把","后视镜",.887,1.045,0,item("left","左侧",.104,0,.004,.005),item("right","右侧",.104,0,.004,.005)),
};
export type Mount=keyof typeof catalogue;
export const mounts=Object.keys(catalogue) as Mount[];
export const swatches={amber:["琥珀橙","#e79532"],river:["湖水蓝","#258395"],pine:["苔藓绿","#668855"],slate:["石墨灰","#465366"],plum:["桑葚红","#b54554"]} as const;
export type Swatch=keyof typeof swatches;
export type Loadout={parts:Partial<Record<Mount,string>>;cargo:Partial<Record<Mount,number>>;color:Swatch;gripping:boolean};
export const emptyKit=():Loadout=>({parts:{},cargo:{},color:"amber",gripping:false});
export const option=(k:Mount,id?:string)=>catalogue[k].choices.find(v=>v.id===id);
export const mounted=(kit:Loadout)=>mounts.filter(k=>!!option(k,kit.parts[k]));
export const isBottle=(k:Mount)=>k==="bottle"||k==="reserve";
export const rails=["deck","left","right"] as const;
export const rackCapacity=(kit:Loadout)=>kit.parts.rack==="rails"?14:kit.parts.rack==="beam"?4:0;
export const weightOnRack=(kit:Loadout,skip?:Mount)=>rails.reduce((w,k)=>w+(k===skip?0:(option(k,kit.parts[k])?.mass??0)+(kit.cargo[k]??0)),0);
export function capacity(kit:Loadout,k:Mount){
  const it=option(k,kit.parts[k]);
  if(!it)return 0;
  if(!rails.some(id=>id===k))return it.capacity;
  return Math.max(0,Math.min(it.capacity,Math.floor((rackCapacity(kit)-weightOnRack(kit,k)-it.mass)*4+.00001)/4));
}
export function conflict(slots:Slots,kit:Loadout,k:Mount,id:string){
  const p=kit.parts,soft=slots["slot.rear_frame"]==="full_sus_horst_29",road=isRoad(slots);
  const moving=slots["slot.seatpost"]==="dropper_post_internal";
  if(k==="rack"&&id!==p.rack&&rails.some(q=>p[q]))return "先取下货架上的驮包、架顶包或车筐。";
  if(!id)return "";
  if(!option(k,id))return "此配件不在当前目录中。";
  if(k==="rack"){
    if(id==="rails"&&soft)return "这副货架需要固定后叉挂点。软尾可试直座管与座管货架。";
    if(id==="beam"&&moving)return "此夹环需要直座管，会占用升降行程。";
    if(p.saddle==="roll"||p.saddle&&id==="beam")return "尾包占用了货架支撑空间。";
  }
  if(rails.some(q=>q===k)){
    if(!p.rack)return "先安装后货架。";
    if((k!=="deck"||id==="basket")&&p.rack!=="rails")return "需要带侧轨和下支撑的双层货架。";
    if(k==="deck"&&p.saddle)return "架顶行李与尾包共用后部空间。";
    if(weightOnRack(kit,k)+option(k,id)!.mass>rackCapacity(kit))return "货架余量不足，请先减载。";
  }
  if(k==="saddle"){
    if(p.deck||p.rack==="beam"||id==="roll"&&p.rack)return "请先腾出尾包的固定位置。";
    if(id==="roll"&&(soft||moving))return "这只长尾包会占用后轮或升降座管的活动空间。";
  }
  if(k==="triangle"&&id==="half"&&(soft||p.reserve||p.bottle==="large"))
    return "半框包需要腾出后胆、座管水壶和大水壶占用的空间。";
  if(k==="bottle"&&id==="large"&&p.triangle==="half")return "半框包下方只能放短水壶。";
  if(k==="reserve"&&(soft||p.triangle==="half"))return "座管侧被连杆或半框包占用。";
  if(k==="rearGuard"&&id==="arc"&&soft)return "这副长挡泥板需要固定后叉。短挡泥板随轮移动。";
  if(k==="stand"&&soft)return "后撑夹座仅匹配此处的固定后叉。";
  if(k==="extension"){
    if(id==="horn"&&road)return "这对把角需要平把两端的直管。";
    if(id==="aero"&&p.front)return "中部夹位已装车把包，请先卸包。";
    if(id==="horn"&&p.mirror)return "把角与后视镜占用同一个把端。";
  }
  if(k==="front"&&p.extension==="aero")return "中部夹位已装休息把，请先卸下。";
  if(k==="mirror"&&p.extension==="horn")return "把端已装副把角。";
  return "";
}
export function install(kit:Loadout,k:Mount,id:string){
  const next=structuredClone(kit);
  if(!id){delete next.parts[k];delete next.cargo[k]}
  else{
    next.parts[k]=id;
    const max=capacity(next,k);
    if(max>0)next.cargo[k]=isBottle(k)?max:Math.min(max,next.cargo[k]??0);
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
    const amount=raw?.cargo?.[k];
    if(amount!==undefined)kit=load(kit,k,amount);
  }
  kit.gripping=!!kit.parts.extension&&raw?.gripping===true;
  return kit;
}
export function measure(kit:Loadout){
  let dry=0,load=0,mx=0,my=0,mz=0,drag=0,side=0;
  const items=mounted(kit);
  for(const k of items){
    const it=option(k,kit.parts[k])!,p=catalogue[k],cargo=kit.cargo[k]??0;
    const mass=it.mass+cargo;
    dry+=it.mass;load+=cargo;drag+=it.drag;side+=it.side;
    const tail=k==="tail"&&kit.parts.rack;
    mx+=mass*(tail?-.18:p.x);my+=mass*(tail?.76:p.y);
    mz+=mass*(k==="mirror"?(it.id==="left"?-.29:.29):p.z);
  }
  return {dry,load,mass:dry+load,mx,my,mz,drag,side,count:items.length};
}

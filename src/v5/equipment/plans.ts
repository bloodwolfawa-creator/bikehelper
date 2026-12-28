import {defaultSelection} from "../../data/assembly";
import {isRoad,ROAD_RINGS,roadSelection,roadWidth,roadRim} from "../../data/road";
import {loadGarage,readComponent,saveComponent,type BikeProfile} from "../../utils/garageStorage";
import {garageSelection} from "../../v4/integration/garage";
import type {Slots} from "../experiments";
import type {Setup} from "../physics";
import {riderCentre,type RiderFit} from "../rider/fit";
import {catalogue,measure,normalize,type Loadout} from "./catalog";

export const families=["软尾山地车","硬尾山地车","公路车","砾石公路车","城市通勤车","长途旅行车","计时公路车","单速街车"] as const;
export const free="自由组车";
export const platforms=["软尾山地车","硬尾山地车","公路车"] as const;
export type Platform=typeof platforms[number];
type Recipe=typeof families[number];
export type Family=Recipe|typeof free;
export type Plan={family:Family;slots:Slots;kit:Loadout};
type Spec={note:string;slots:Slots;kit?:Partial<Loadout>;fit?:Partial<RiderFit>;start?:Partial<Setup>};
export const quick="wheelset_275_qr_tube",tube="wheelset_29_boost_ta_tube",sealed="wheelset_29_boost_ta_tubeless";
export const air="air_suspension_120mm_boost",coil="coil_fork_100mm",rigid="rigid_carbon_fork";
export const one="crankset_1x_32t_narrow_wide",double="crankset_2x_36_26t",single="single_speed_kit";
export const stockRings=(slots:Slots)=>isRoad(slots)?[...ROAD_RINGS]:slots["slot.drivetrain_front"]===double?[36,26]:[32];
export const wide="cassette_12s_10_51t_rd",cable="mechanical_disc_single_piston";
export const soft="full_sus_horst_29";
export const presets:Record<Recipe,Spec>={
  软尾山地车:{note:"四连杆后悬架，试一段连续起伏。",slots:{...defaultSelection,"slot.rear_frame":soft}},
  硬尾山地车:{note:"单盘广域飞轮，搭配气压前叉。",slots:{...defaultSelection}},
  公路车:{note:"弯把、双盘与 700C 轮组。",slots:{...roadSelection}},
  砾石公路车:{
    note:"38C 细齿胎、浅框与宽弯把。试试碎石上的胎压变化。",
    slots:{...roadSelection,"road.width":"38","road.rim":"30","road.bar":"440"},
    kit:{parts:{top:"zip",bottle:"large",saddle:"mini"},color:"pine"},
    fit:{stem:65,rise:10},start:{route:"gravel",pressure:3.1,bump:43},
  },
  城市通勤车:{
    note:"平把、快拆轮组、硬叉，搭配后筐、双灯与挡泥板。",
    slots:{...defaultSelection,"slot.fork":rigid,"slot.wheelset":quick,"slot.brakes":cable},
    kit:{parts:{rack:"rails",deck:"basket",tail:"wide",head:"twin",bell:"brass",stand:"leg",frontGuard:"arc",rearGuard:"arc"},
      color:"river",cargo:{deck:1.5}},
    fit:{stem:50,rise:30,saddle:693},start:{route:"plain",start:14,power:120},
  },
  长途旅行车:{
    note:"双盘、固定后叉和两侧驮包。试试偏载与迎风爬坡。",
    slots:{...defaultSelection,"slot.drivetrain_front":double,"slot.fork":rigid,"slot.wheelset":sealed,"slot.drivetrain_rear":wide},
    kit:{parts:{rack:"rails",left:"large",right:"large",deck:"trunk",extension:"horn",front:"roll",bottle:"large",reserve:"half",tail:"post",head:"beam",stand:"leg"},
      cargo:{left:3,right:3,deck:1.5,front:1},color:"amber"},
    fit:{stem:65,rise:21},start:{route:"hill",grade:4,start:16},
  },
  计时公路车:{
    note:"深框轮组、短齿比间隔飞轮与休息把。切换握位看风阻。",
    slots:{...roadSelection,"road.width":"25","road.rim":"60","road.bar":"380","road.cassette":"30"},
    kit:{parts:{extension:"aero",bottle:"half"},gripping:true,color:"plum"},
    fit:{stem:80,rise:-10,offset:24,saddle:722},start:{route:"plain",start:33,power:270,pressure:5.7},
  },
  单速街车:{
    note:"轻装硬叉与单速自由轮，只靠踏频改变速度。",
    slots:{...defaultSelection,"slot.drivetrain_rear":single,"slot.fork":rigid,"slot.wheelset":quick,"slot.brakes":cable},
    kit:{parts:{saddle:"mini",bell:"alloy"},color:"slate"},fit:{stem:57,rise:7},start:{route:"plain",start:16,power:145},
  },
};
export const baseType=(s:Slots):Platform=>isRoad(s)?"公路车":s["slot.rear_frame"]===soft?"软尾山地车":"硬尾山地车";
export function factory(family:Family):Plan{
  const {slots,kit}=presets[family===free?"硬尾山地车":family];
  return {family,slots:{...slots},kit:normalize(slots,kit)};
}
export const signature=(s:Slots)=>JSON.stringify(Object.entries(s).sort(([a],[b])=>a.localeCompare(b)));
const last="fitting/active",store=(f:Family)=>"fitting/"+f;
export const recipe=(plan:Plan)=>presets[plan.family===free?baseType(plan.slots):plan.family];
const known=(f:unknown):f is Family=>f===free||families.some(name=>name===f);
export function storedPlan(f:Family):Plan|undefined{
  const record=readComponent(store(f)) as Plan|undefined;
  if(!record||record.family!==f||!record.slots||typeof record.slots!=="object")return;
  const slots=garageSelection(record.slots);
  if(!slots||f!==free&&baseType(slots)!==baseType(presets[f].slots))return;
  return {family:f,slots,kit:normalize(slots,record.kit)};
}
export const recall=(f:Family):Plan=>storedPlan(f)??factory(f);
// Copy the whole kit, including sliders and per-piece colour. Switching a
// frame never loads a factory loadout or writes over another preset's slot.
export function reframe(plan:Plan,platform:Platform):Plan{
  const old=baseType(plan.slots);
  let slots={...plan.slots};
  if(old!==platform){
    if(platform==="公路车"||old==="公路车")slots={...presets[platform].slots};
    else{
      slots["slot.rear_frame"]=presets[platform].slots["slot.rear_frame"];
      if(platform==="软尾山地车"&&slots["slot.wheelset"]===quick)slots["slot.wheelset"]=tube;
    }
  }
  return {family:free,slots,kit:normalize(slots,plan.kit)};
}
function recent(){
  const a=readComponent(last) as {family?:Family;origin?:string}|undefined;
  const garage=loadGarage(),saved=garage.bikes.find(b=>b.id===garage.activeBikeId);
  if(!a?.family||!known(a.family)||a.origin!==(saved?signature(saved.slotSelection):"")||
    !readComponent(store(a.family)))return saved?.fitting?namedBuild(saved):undefined;
  return recall(a.family);
}
export function resumeBuild(){return recent()?.slots}
export function forSelection(slots:Slots):Plan{
  const current=recent();
  const best=current&&(current.family===free||baseType(current.slots)===baseType(slots))?current:recall(baseType(slots));
  return {...best,slots,kit:normalize(slots,best.kit)};
}
export function remember(plan:Plan){
  const state=loadGarage(),bike=state.bikes.find(b=>b.id===state.activeBikeId);
  const ok=saveComponent(store(plan.family),plan);
  return saveComponent(last,{family:plan.family,origin:bike?signature(bike.slotSelection):""})&&ok;
}
export function namedBuild(bike:BikeProfile):Plan|undefined{
  const slots=garageSelection(bike.slotSelection);
  if(!slots)return;
  const family=bike.fitting?.family;
  if(known(family)&&(family===free||baseType(presets[family].slots)===baseType(slots))){
    return {family,slots,kit:normalize(slots,bike.fitting?.kit)};
  }
  return {family:baseType(slots),slots,kit:normalize(slots)};
}
export function compatible(s:Slots){
  if(isRoad(s))return "";
  if(s["slot.wheelset"]===quick){
    if(s["slot.rear_frame"]===soft)return "这款软尾采用桶轴后叉，快拆套件配硬尾车架。";
    if(s["slot.fork"]===air)return "这支气叉采用桶轴叉脚，快拆套件配弹簧叉或硬叉。";
  }
  if(s["slot.drivetrain_rear"]===single&&s["slot.drivetrain_front"]!==one)return "本套单速张链器需要搭配单盘。";
  return "";
}
// Assemble a matched *kit*. A skewer alone never turns a thru-axle hub
// or through-bore fork into a QR one. No rules apply to unrelated models.
export function proposal(plan:Plan,key:string,value:string){
  const slots={...plan.slots,[key]:value};
  const changes:string[]=[];
  let family=plan.family;
  if(!isRoad(slots)){
    if(key==="slot.wheelset"&&value===quick){
      if(slots["slot.rear_frame"]===soft){slots["slot.rear_frame"]=defaultSelection["slot.rear_frame"];if(family!==free)family="硬尾山地车";changes.push("硬尾快拆后叉")}
      if(slots["slot.fork"]===air){slots["slot.fork"]=coil;changes.push("快拆弹簧叉")}
    }
    if(key==="slot.fork"&&value===air&&slots["slot.wheelset"]===quick){slots["slot.wheelset"]=tube;changes.push("29 英寸桶轴轮组与后叉端")}
    if(key==="slot.drivetrain_rear"&&value===single&&slots["slot.drivetrain_front"]!==one){slots["slot.drivetrain_front"]=one;changes.push("32T 单盘")}
    if(key==="slot.drivetrain_front"&&value===double&&slots["slot.drivetrain_rear"]===single){
      slots["slot.drivetrain_rear"]=defaultSelection["slot.drivetrain_rear"];changes.push("11 速飞轮及后拨");
    }
  }
  const kit=normalize(slots,plan.kit);
  for(const k of Object.keys(plan.kit.parts) as (keyof Loadout["parts"])[]){
    if(!kit.parts[k])changes.push("卸下"+catalogue[k].title);
  }
  return {next:{family,slots,kit},changes};
}
export function bareMass(s:Slots){
  if(isRoad(s))return 8.1+(roadWidth(s)-30)*.025+(roadRim(s)-45)*.009;
  const wheel=s["slot.wheelset"],fork=s["slot.fork"],drive=s["slot.drivetrain_rear"];
  return (s["slot.rear_frame"]===soft?14.2:12.4)+(wheel===quick?-.29:wheel===sealed?-.19:0)
    +(fork===rigid?-1.12:fork===coil?.52:0)+(s["slot.drivetrain_front"]===double?.33:0)
    +(drive===single?-.64:drive===wide?.08:0)+(s["slot.seatpost"].includes("dropper")?.29:0)
    +(s["slot.brakes"]===cable?.09:0);
}
export function equip(s:Setup,fit:RiderFit,plan?:Plan){
  const kit=plan?.kit,addon=kit&&measure(kit,plan?.slots["slot.rear_frame"]===soft);
  fit.extension=kit?.gripping&&fit.pose==="seated"?kit.parts.extension:undefined;
  fit.barWidth=s.bar;
  if(!addon||!plan)return;
  const total=bareMass(plan.slots)+addon.mass;
  s.mass=total;
  s.bikeX=.5+(addon.mx-.5*addon.mass)/total;
  s.bikeY=.43+(addon.my-.43*addon.mass)/total;
  s.bikeZ=addon.mz/total;
  s.bagDrag=addon.drag;s.bagSide=addon.side;
  s.gravelTyre=s.road&&s.width>=38;
}
// One contact, mass and drag calculation for real rides and controlled repeats.
export function applyFit(s:Setup,fit:RiderFit,plan?:Plan){
  equip(s,fit,plan);
  const centre=riderCentre(fit,s.road);
  s.comX=centre.x;s.comY=centre.y;s.body=centre.mass;
  s.area=(s.road?.34:.46)*({seated:1,drops:.81,stand:1.22,descent:.83}[fit.pose])*(fit.height/175)**1.6;
  if(fit.extension==="aero")s.area*=.72;
  if(fit.extension==="horn")s.area*=.94;
}

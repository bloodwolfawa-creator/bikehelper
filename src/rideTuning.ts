import { isRoad,roadCogs,roadRim } from "./data/road";
import { mechanical } from "./data/assembly";
import { L2SubsystemRegistry, type L2Params, type L2SubsystemDefinition } from "./engine/subsystems";
import { readComponent, saveComponent } from "./utils/garageStorage";

type Slots=Record<string,string>;
export type RideTune=Partial<Record<string,L2Params>>;

// Only settings that remain after releasing the controls belong on a bike.
// A different cassette, for instance, leaves a trued wheel intact.
const schemas:Record<string,{slots:string[];keys:string[]}> = {
  drivetrain_shift:{slots:["drivetrain_rear"],keys:["barrelTurns","highLimit","lowLimit","bGapMm","cableClamped","shiftInput"]},
  hydraulic_disc:{slots:["brakes"],keys:["brakeType","caliperOffset","fixedPadTurns","movingPadTurns","bleedPortOpen"]},
  headset_threadless:{slots:["fork"],keys:["stemClampLeft","stemClampRight","topCapPreload","spacerHeightMm","effectivePreload","violation","lockedPreload"]},
  wheel_truing:{slots:["wheelset"],keys:["leftNippleTurns","rightNippleTurns","lateralRunout","radialRunout","brokenSpoke","rimDeformed"]},
  rear_hub_freehub:{slots:["wheelset","drivetrain_rear"],keys:["pawlSlip"]},
  bottom_bracket_crank:{slots:["drivetrain_front"],keys:["bb_preload"]},
  air_suspension_fork:{slots:["fork"],keys:["lockout","_slow"]},
};

function component(id:string,slots:Slots){
  const parts=[id,...schemas[id].slots.map(k=>slots["slot."+k])];
  if(!isRoad(slots))return parts.join("/");
  // Default equipment keeps its original storage keys. Tyre and bar width
  // do not replace a trued wheel, freehub, headset or indexed cassette.
  if(id==="drivetrain_shift"&&roadCogs(slots)[0]!==34)parts.push("11-"+roadCogs(slots)[0]);
  if((id==="wheel_truing"||id==="rear_hub_freehub")&&roadRim(slots)!==45)parts.push("rim-"+roadRim(slots));
  return "road/"+parts.join("/");
}
const limits:Record<string,[number,number]>={
  highLimit:[-1.5,12.5],lowLimit:[-1.5,12.5],barrelTurns:[-2,2],bGapMm:[0,16],shiftInput:[0,100],
  caliperOffset:[-.6,.6],fixedPadTurns:[-1,2],movingPadTurns:[-1,2],
  spacerHeightMm:[5,15],lockedPreload:[-1,1],leftNippleTurns:[-2,2],rightNippleTurns:[-2,2],
};
function settings(id:string,data:unknown){
  if(!data || typeof data!=="object")return;
  const p:L2Params={};
  for(const key of schemas[id].keys){
    const value=(data as L2Params)[key];
    const [min,max]=limits[key]??[0,1];
    if(Number.isFinite(value)&&value>=min&&value<=max)p[key]=value;
  }
  return Object.keys(p).length?p:undefined;
}
export const brakeType=(slots:Slots)=>Number(slots["slot.brakes"]===mechanical);
export function matchesBike(id:string,p:L2Params,slots:Slots){
  return id!=="hydraulic_disc" || p.brakeType===brakeType(slots);
}
export function neutral(d:L2SubsystemDefinition,slots:Slots):L2Params{
  const defaults=Object.fromEntries(d.controls.map(c=>[c.key,c.initial]));
  switch(d.id){
    case "drivetrain_shift":return isRoad(slots)?{...defaults,_road:1,_roadCassette:roadCogs(slots)[0],gearIndex:11,lowLimit:11}:defaults;
    case "hydraulic_disc":return {...defaults,brakeType:brakeType(slots),caliperOffset:0};
    case "headset_threadless":return {...defaults,topCapPreload:.5,stemClampLeft:1,stemClampRight:1,spacerHeightMm:15};
    case "wheel_truing":return {...defaults,lateralRunout:0,radialRunout:0};
    case "air_suspension_fork":return {...defaults,lockout:0,_slow:0};
    default:return defaults;
  }
}
export function savedBench(id:string,slots:Slots){
  return settings(id,readComponent(component(id,slots)));
}
export function readTuning(slots:Slots){
  const result:RideTune={};
  for(const d of L2SubsystemRegistry){
    if(!schemas[d.id]||!d.availableWhen(slots))continue;
    const p=savedBench(d.id,slots);
    if(!p || !matchesBike(d.id,p,slots))continue;
    // Mounted drive measures the L stop relative to the 11-speed teaching scale.
    if(d.id==="drivetrain_shift"&&isRoad(slots))p.lowLimit=(p.lowLimit??11)-1;
    result[d.id]=p;
  }
  return result;
}
export function saveBench(id:string,slots:Slots,p?:L2Params,prev?:L2Params){
  if(!p){saveComponent(component(id,slots));return}
  if(!matchesBike(id,p,slots)||prev&&schemas[id].keys.every(key=>p[key]===prev[key]))return;
  const data=settings(id,p)!;
  if(id==="headset_threadless"){
    const r=L2SubsystemRegistry.find(d=>d.id===id)!.evaluateState!(p).readings;
    data.effectivePreload=r.forcePct/100;
    data.violation=r.violation;
    data.lockedPreload=r.lockedPreload;
  }
  return saveComponent(component(id,slots),data);
}

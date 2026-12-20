import {correctValue,inspection,type Practice} from "../practice";
import {type Fault} from "../orders";
import {bench,lookup} from "./jobs";
import type {Station} from "./model";
import {L2SubsystemRegistry} from "../../engine/subsystems";
import {limit,type Work} from "./model";
import {psi} from "./suspension";
import {tyreBar} from "./checks";
import type {TestBike} from "../runtime";

export const repairFor:Record<Fault,string>={trim:"index",disc:"center",hub:"pawl",arm:"loose",rim:"true",circuit:"leak",head:"play"};
export const routeFor:Partial<Record<Practice["order"]["goal"],string>>={
  height:"reach",low:"airLow",high:"airHigh",frontLock:"lock",frontAir:"sag",frontSlow:"pack",rearAir:"rearAir",rearLock:"rearLock",rearSlow:"rearSlow"
};
export const stationForPart:Record<string,string>={
  saddle:"reach",post:"reach",cassette:"hg",rearAxle:"pawl",rearTyre:"thorn",frontTyre:"thorn",rearRim:"true",frontRim:"true",brakeLevers:"leak",
  crank:"loose",bb:"loose",headset:"play",stem:"play",pinch:"play",preload:"play",bearing:"play",cap:"play",
  rearBrake:"center",frontBrake:"center",rearDisc:"rotor",frontDisc:"rotor",rd:"index",chain:"link",fork:"sag",shock:"rearAir",
  shifters:"cable","gear.rack":"strap","gear.left":"strap","gear.right":"strap",
};
// Use the same part vocabulary on the whole bike, road and assembly stand.
export function partStation(key:string):Station|undefined{
  const id=stationForPart[key];
  if(id)return lookup(id).station;
  if(key==="pedals")return "crank";
  if(key==="frontAxle")return "rim";
  if(key==="gear.deck")return "rack";
  return;
}
export function canTune(s:Station,b:TestBike){
  if(s==="tube"||s==="seat")return true;
  if(s==="shock")return b.s.soft;
  if(s==="fork"&&(b.s.coil||b.s.rigid))return false;
  if(s==="shift"&&b.body!.drivetrain.config==="single_speed")return false;
  return L2SubsystemRegistry.some(d=>d.id===bench[s]&&d.availableWhen(b.body!.selection));
}
// Use the residual on the current ticket, including the sign of a prior
// manual correction. No secondary fault may disappear when one is fixed.
export function orderSpec(p:Practice,key?:Fault){
  const id=key?repairFor[key]:routeFor[p.order.goal];
  if(!id)return;
  const job=lookup(id);
  if(!key)return job;
  const residual=inspection(p.order,p.edit).residual(key);
  const scale=(step:number)=>Math.sign(residual)*limit(Math.round(Math.abs(residual)/step),1,3);
  const fault={...job.fault};
  if(key==="trim")fault.index=scale(.5);
  if(key==="disc")fault.offset=scale(.2);
  if(key==="hub")fault.slip=Number(!!residual);
  if(key==="arm")fault.loose=Math.abs(scale(33));
  if(key==="rim")fault.runout=scale(.5);
  if(key==="head")fault.preload=scale(33);
  if(key==="circuit")fault.leaking=Number(!!residual);
  return {...job,brief:p.order.text,fault};
}
export function handBack(b:TestBike,p:Practice,w:Work,key?:Fault){
  if(!w.done||!w.answered)return;
  const v=w.v;
  if(key){
    // The physical exercise certifies the inspected subsystem only after
    // the final load/release checks. Keep the rest of the ticket intact.
    if(p.linked===key){p.linked=undefined;p.draft={}}
    p.change(key,correctValue(p.order,key));
  }else{
    if(w.job.station==="seat")b.config.fit.saddle=v.height;
    else if(v.regulate){b.s.pressure=tyreBar(w);b.s.frontPressure=0}
    else{
      const damper=w.job.station==="shock"?b.s.rearDamper:b.s.frontDamper;
      Object.assign(damper,{psi:psi(w),locked:!!v.lock,rebound:limit(44+24*v.slow,0,100)});
    }
    b.refresh();
  }
  const next=inspection(p.order,p.edit).bad[0];
  p.picked=next;
  if(!next&&!p.linked)p.start("verify");
  else {p.note="当前部件已复查，其他部件仍需排查。";b.publish()}
}

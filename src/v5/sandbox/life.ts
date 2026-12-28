import {clamp} from "../physics";
import type {World} from "./state";
import {sides} from "./kit";

// All duration and distance are *simulated*. No wall-clock ageing while
// inspecting a part, pausing, browsing or leaving an offline file closed.
export const ambient=20;
export const supplies={
  oil:["链条油","mL",60],wash:["清洗液","mL",300],grease:["装配脂","g",80],
  patch:["自粘补片","枚",6],sealant:["补胎液","mL",250],insert:["修复衬套","枚",5],
} as const;
export type Supply=keyof typeof supplies;
export const fluids=Object.keys(supplies) as Supply[];
export const supply=(k:string):k is Supply=>Object.hasOwn(supplies,k);
export type Interval={name:string;km:number;day:number;wear:number;rubber:number;lining:number;run:number;peak:number};
export type RecordEntry={km:number;action:string;item:string};
export type Spare={id:string;spec:string;values:number[]};
export const freshBrake=2, freshRotor=1.8, minPad=.5, minRotor=1.5;
export const stretchLimit=(n:number)=>n===1?1:n<11?.75:.5;
export const unit=(x:number)=>clamp(x,0,1);
export function reservoir(width:number){return width>=48?85:width>=35?65:40}
function corner(w:World){
  return {
    inboard:freshBrake,outboard:freshBrake,rotor:freshRotor,temperature:ambient,
    // Oil on a rotor can be removed. Oil absorbed by lining follows the pads.
    takeup:0,padOil:0,rotorOil:0,heatMark:0,cable:0,
    tread:1,tear:0,patches:0,latex:w.build.sealed?reservoir(w.d.width):0,
    bearingL:0,bearingR:0,seal:0,grease:1,
  };
}
export type Wear=ReturnType<typeof corner>;
export type Damage={socket:number;thread:number;lubed:number};
export type Life=ReturnType<typeof unused>;
export function unused(w:World){
  return {
    clips:5,cycles:0,km:0,seconds:0,wetKm:0,gritKm:0,days:0,intervals:[] as Interval[],
    stretch:0,film:.94,dirt:0,driver:0,cable:0,leftCup:0,rightCup:0,upperRace:0,lowerRace:0,
    sprockets:w.d.cogs.map(()=>0),rings:w.rings.map(()=>0),
    front:corner(w),rear:corner(w),bolts:{} as Record<string,Damage>,holes:{} as Record<string,number>,
    stock:Object.fromEntries(fluids.map(k=>[k,supplies[k][2]])) as Record<Supply,number>,
    bin:[] as Spare[],log:[] as RecordEntry[],
  };
}
export const blankBolt=():Damage=>({socket:0,thread:0,lubed:0});
export function service(l:Life,action:string,item:string){
  const first=l.log[0];
  if(first?.action===action&&first.item===item&&first.km===l.km)return;
  l.log.unshift({km:l.km,action:action.slice(0,64),item:item.slice(0,48)});
  if(l.log.length>48)l.log.pop();
}
const record=(o:unknown)=>o&&typeof o==="object"&&!Array.isArray(o);
const text=(v:unknown,n:number)=>typeof v==="string"&&v.length<=n&&!/[\x00-\x1f]/.test(v);
const between=(v:number,max=1,min=0)=>Number.isFinite(v)&&v>=min&&v<=max;
export function checkedLife(w:World,raw:unknown){
  if(!record(raw))return;
  const src=raw as Life,out=unused(w);
  for(const k of ["km","seconds","wetKm","gritKm","stretch","film","dirt","driver","cable","leftCup","rightCup","upperRace","lowerRace"] as const){
    const v=src[k];
    if(!between(v,k==="km"?1e8:k==="seconds"?1e11:k==="stretch"?3:k==="wetKm"||k==="gritKm"?out.km:1))return;
    out[k]=v;
  }
  if(src.clips!==undefined||src.cycles!==undefined){
    if(!between(src.clips,5)||!Number.isInteger(src.clips)||!between(src.cycles,3)||!Number.isInteger(src.cycles))return;
    out.clips=src.clips;out.cycles=src.cycles;
  }
  if(src.days!==undefined){
    if(!between(src.days,1e8)||!Number.isInteger(src.days)||!Array.isArray(src.intervals)||src.intervals.length>36)return;
    out.days=src.days;
    for(const e of src.intervals){
      if(!record(e)||!text(e.name,30)||!between(e.km,out.km)||!Number.isInteger(e.day)||!between(e.day,out.days)||
         !between(e.wear,3)||!between(e.rubber)||!between(e.lining,2)||!between(e.run,10000)||!between(e.peak,700,ambient))return;
      out.intervals.push({name:e.name,km:e.km,day:e.day,wear:e.wear,rubber:e.rubber,lining:e.lining,run:e.run,peak:e.peak});
    }
  }
  for(const k of ["rings","sprockets"] as const){
    const a=src[k];
    if(!Array.isArray(a)||a.length!==out[k].length||!a.every(n=>between(n)))return;
    out[k]=a.slice();
  }
  for(const side of sides){
    const c=src[side];
    if(!record(c))return;
    for(const key of Object.keys(out[side]) as (keyof Wear)[]){
      const v=c[key];
      if(!between(v,key==="temperature"?700:key==="rotor"?freshRotor:key==="inboard"||key==="outboard"?freshBrake:
        key==="takeup"?6:key==="patches"?99:key==="latex"?200:1,key==="temperature"?ambient:0))return;
      out[side][key]=v;
    }
    if(!Number.isInteger(c.patches))return;
  }
  if(!record(src.stock)||!record(src.bolts)||!record(src.holes))return;
  for(const k of fluids){
    if(!between(src.stock[k],supplies[k][2])||(k==="patch"||k==="insert")&&!Number.isInteger(src.stock[k]))return;
    out.stock[k]=src.stock[k];
  }
  for(const [id,d] of Object.entries(src.bolts)){
    if(!w.bolts.has(id)||!record(d)||!between(d.thread)||!between(d.socket)||!between(d.lubed))return;
    out.bolts[id]={thread:d.thread,socket:d.socket,lubed:d.lubed};
  }
  for(const [id,d] of Object.entries(src.holes)){
    if(!w.bolts.has(id)||!between(d))return;
    out.holes[id]=d;
  }
  if(!Array.isArray(src.log)||src.log.length>48||!Array.isArray(src.bin)||src.bin.length>32)return;
  for(const e of src.log){
    if(!record(e)||!text(e.item,48)||!text(e.action,64)||!between(e.km,out.km))return;
    out.log.push({km:e.km,item:e.item,action:e.action});
  }
  for(const p of src.bin){
    if(!record(p)||!w.parts.has(p.id)||!text(p.spec,80)||!Array.isArray(p.values)||p.values.length>32||
        !p.values.every(n=>between(n,700)))return;
    out.bin.push({id:p.id,spec:p.spec,values:p.values.slice()});
  }
  return out;
}
// Dimensions are retained where a gauge can be used. Condition indices
// without a universal wear limit are separate dimensionless model inputs.
export const wearGap=(c:Wear)=>Math.max(0,2*freshBrake-c.inboard-c.outboard+freshRotor-c.rotor);
export const thickness=(c:Wear)=>Math.min(c.inboard,c.outboard);
export const playAt=(c:Wear)=>Math.max(c.bearingL,c.bearingR);
export const resistance=(c:Wear)=>.5*(c.bearingL**2+c.bearingR**2);
export function brakeFade(c:Wear,mechanical:boolean){
  const thermal=unit((c.temperature-215)/230)*.77;
  const oil=unit(Math.max(c.padOil,c.rotorOil*.88))*.87;
  const linings=unit((minPad-thickness(c))/.48);
  const worn=unit((minRotor-c.rotor)/.27);
  return 1-(1-thermal)*(1-oil)*(1-linings)*(1-worn)*(1-(mechanical?c.cable*.58:0));
}
export const slipAt=(l:Life,k:number,inner:number)=>{
  const tooth=l.sprockets[k]??0,ring=l.rings[+!!(inner>.5)]??0;
  // Worn teeth and worn pins sometimes run together until a fresh chain
  // no longer seats in the worn valleys. This is gear and load dependent.
  const profile=Math.max(tooth,ring*.92);
  return unit(Math.max(0,l.stretch-.76)*.85+Math.max(0,profile-.49-Math.min(l.stretch,.8)*.24)*2.3+
    Math.max(0,l.driver-.57)*2.3);
};

// Store an exchange as an independent bike with its own drawing, work
// state and snapshots. Remember the open bay only within this tab.
import {backup,safeRead,safeWrite,remove} from "./storage";
import {limit,parseBike,type BikeFile} from "./portable";
export type Bay={id:string;origin:BikeFile;time:number;complete?:number};
export type Access={
  saveRide?:()=>boolean;
  visiting?:Bay;switchBike:(bay?:Bay)=>void;classic:(t:"装车"|"诊断")=>void;
};
const key="BikeHelper/bay/v1/",here=key+"active";
const valid=(id:string)=>/^[0-9a-f]{24}$/.test(id);
const ids=new Set<string>();
let current:string|undefined;
export function localOnly(b:Bay){return backup.has(key+b.id)}
export const projectOf=(id:string)=>"BikeHelper/draw/v1/bay/"+id;
export const stateOf=(id:string)=>"BikeHelper/bench/v1/bay/"+id;
export function newId(){
  const a=crypto.getRandomValues(new Uint8Array(12));
  return [...a].map(b=>b.toString(16).padStart(2,"0")).join("");
}
export const seed=()=>crypto.getRandomValues(new Uint32Array(1))[0];
export function addBike(origin:BikeFile){
  const bay:Bay={id:newId(),origin:structuredClone(origin),time:Date.now()};
  ids.add(bay.id);safeWrite(key+bay.id,JSON.stringify(bay));return bay;
}
export function markSolved(b:Bay){
  if(b.complete)return;
  b.complete=Date.now();safeWrite(key+b.id,JSON.stringify(b));
}
function open(id:string){
  if(!valid(id))return;
  try{
    const text=safeRead(key+id);
    if(!text||text.length>limit+256)return;
    const r=JSON.parse(text) as Bay;
    if(r?.id!==id||!Number.isFinite(r.time)||r.time<0||r.time>8640000000000000)return;
    const origin=parseBike(JSON.stringify(r.origin));
    return {id,time:r.time,origin,complete:Number.isFinite(r.complete)?r.complete:undefined};
  }catch{return}
}
export function listBikes(){
  const keys=new Set(ids);
  try{
    for(let i=0;i<localStorage.length;i++){
      const k=localStorage.key(i);
      if(k?.startsWith(key))keys.add(k.slice(key.length));
    }
  }catch{/* Memory-only */}
  const out:Bay[]=[];
  for(const id of keys){const b=open(id);if(b)out.push(b)}
  return out.sort((a,b)=>b.time-a.time);
}
export function forgetBike(b:Bay){
  if(!valid(b.id)||b.id===current)return;
  ids.delete(b.id);
  for(const k of [key+b.id,stateOf(b.id),projectOf(b.id)])remove(k);
}
export function inBay(b?:Bay){
  current=b?.id??"";
  try{if(current)sessionStorage.setItem(here,current);else sessionStorage.removeItem(here)}catch{/* Memory-only */}
}
export function resumeBay(){
  try{current??=sessionStorage.getItem(here)??""}catch{current??=""}
  return open(current);
}

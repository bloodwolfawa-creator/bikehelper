import {systemNames} from "../../data/catalog";
import {grouping} from "../workshop/assembly";
import {inventory} from "../workshop/mount";
import {partStation} from "./dispatch";
import {host,installedId} from "./scope";
import type {TestBike} from "../runtime";
import type {Station} from "./model";

export const targets:Record<Station,string>={
  cassette:"cassette",shift:"rd",crank:"crank",headset:"bearing",fork:"fork",disc:"frontBrake",
  tube:"rearTyre",rack:"gear.rack",seat:"saddle",shock:"shock",hub:"rearAxle",rim:"rearRim",chain:"chain",
};
const systemFor=(key:string)=>partStation(key)??(
  ["bar","face","faceBolts"].includes(key)?"headset":key==="fd"?"shift":undefined);
export function related(s:Station|undefined,soft:boolean){
  const groups:Partial<Record<Station,Station[]>>={
    cassette:["hub"],tube:["rim"],crank:["chain"],fork:soft?["shock"]:[],chain:["shift"],hub:["cassette"],rim:["hub"],
  };
  return s?[s,...groups[s]??[]]:[];
}
export type Picked={id:string;key:string;name:string;section:string;term?:string;station?:Station;spec?:string};
export function bikeIndex(b:TestBike){
  const inv=inventory(b);
  const all=new Map<string,Picked>();
  for(const p of b.parts){
    const id=p.partId;
    const key=inv.keys.get(id)??inv.keys.get(host(b,id))??(grouping(id)||grouping(p.baseId));
    all.set(id,{id,key,name:p.nameZh,term:p.nameEn?.replace(/\s+[a-z][\w.]*_[a-z0-9_./-]+$/i,""),section:systemNames[p.systemId],spec:p.spec,station:systemFor(key)});
  }
  for(const job of inv.jobs)if(b.additional.has(job.id)){
    const key=job.id;
    all.set(key,{id:key,key,name:job.title,section:"附件",station:systemFor(key)});
  }
  const items=[...all.values()];
  // Hits from the renderer may be anchors, grouped workshop jobs, or
  // individual geometry IDs. Always keep the most precise match.
  function resolve(raw:string){
    const key=inv.keys.get(raw)??raw;
    const row=inv.rows.find(r=>r.key===key);
    const id=all.has(raw)?raw:all.has(b.inspect.of(raw))?b.inspect.of(raw):
      (row&&all.has(b.inspect.of(row.id))?b.inspect.of(row.id):installedId(b,raw));
    const found=all.get(id)??items.find(p=>p.key===key);
    if(found)return found;
    const job=inv.jobs.find(j=>j.id===key);
    if(job)return {id:"",key,name:job.title,section:job.section,station:systemFor(key)} as Picked;
    if(key==="gear.rack")return {id:"",key,name:"后货架",section:"附件 · 未安装",station:"rack"} as Picked;
  }
  return {items,resolve,inv};
}
export type BikeIndex=ReturnType<typeof bikeIndex>;

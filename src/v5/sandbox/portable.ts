import {mechanical} from "../../data/assembly";
import {garageSelection} from "../../v4/integration/garage";
import {type Design} from "../design/geometry";
import {checked} from "../design/project";
import {normalize} from "../equipment/catalog";
import {baseType,compatible,coil,stockRings,families,free,presets,quick,recipe,sealed,type Plan} from "../equipment/plans";
import {configure} from "../experiments";
import type {Damper,Setup} from "../physics";
import type {Order} from "./missions";
import {assemblies,problems} from "./missions";
import {checkedState,world,type State,type World} from "./state";

export const format="BikeHelper/6.2";
export const limit=192*1024;
type SetupCard=Pick<Setup,"pressure"|"frontPressure"|"frontDamper"|"rearDamper">;
export type BikeFile={format:typeof format;label:string;plan:Plan;base:SetupCard;drawing:Design;state:State;order?:Order};
const plain=(o:unknown):o is Record<string,unknown>=>!!o&&typeof o==="object"&&!Array.isArray(o)&&Object.getPrototypeOf(o)===Object.prototype;
const clean=(v:unknown,limit:number)=>typeof v==="string"&&v.length<=limit&&!/[\x00-\x09\x0b-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(v);
const inRange=(v:unknown,a:number,b:number)=>typeof v==="number"&&Number.isFinite(v)&&v>=a&&v<=b;
const encoder=new TextEncoder();
function shape(v:unknown,depth=0):boolean{
  if(depth>12)return false;
  if(Array.isArray(v))return v.length<=512&&v.every(x=>shape(x,depth+1));
  if(plain(v))return Object.entries(v).every(([k,x])=>clean(k,64)&&!["__proto__","constructor","prototype"].includes(k)&&shape(x,depth+1));
  return typeof v==="boolean"||typeof v==="number"&&Number.isFinite(v)||clean(v,2048);
}
function same(a:unknown,b:unknown):boolean{
  if(a===b)return true;
  if(Array.isArray(a))return Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>same(v,b[i]));
  if(plain(a)&&plain(b))return Object.keys(a).length===Object.keys(b).length&&Object.entries(a).every(([k,v])=>Object.hasOwn(b,k)&&same(v,b[k]));
  return false;
}
export function baseCard(s:Setup):SetupCard{
  const copy=(d:Damper):Damper=>({psi:d.psi,negative:d.negative,low:d.low,high:d.high,rebound:d.rebound,locked:d.locked});
  return {pressure:s.pressure,frontPressure:s.frontPressure,frontDamper:copy(s.frontDamper),rearDamper:copy(s.rearDamper)};
}
export function planOf(p:Plan):Plan|undefined{
  if(!plain(p)||!plain(p.slots)||!plain(p.kit)||typeof p.kit.color!=="string"||
    p.family!==free&&!families.includes(p.family)||Object.values(p.slots).some(k=>typeof k!=="string"))return;
  const family=p.family,slots=garageSelection(p.slots);
  if(!slots||compatible(slots)||family!==free&&baseType(slots)!==baseType(presets[family].slots))return;
  const plan={family,slots,kit:normalize(slots,p.kit)};
  if(same(plan,p))return plan;
}
function fits(b:SetupCard){
  return plain(b)&&inRange(b.pressure,.1,12)&&(b.frontPressure===0||inRange(b.frontPressure,.1,12))&&
    [b.frontDamper,b.rearDamper].every(c=>plain(c)&&inRange(c.psi,1,340)&&inRange(c.negative,0,180)&&
      inRange(c.low,0,100)&&inRange(c.high,0,100)&&inRange(c.rebound,0,100)&&typeof c.locked==="boolean");
}
export function bikeSetup(plan:Plan,saved?:SetupCard):Setup{
  return Object.assign(configure(plan.slots,{}),recipe(plan).start,saved?structuredClone(saved):{});
}
export function mountedWorld(plan:Plan,d:Design,setup:Setup):World{
  const {slots,kit}=plan;
  return world(d,setup,{kit,dropper:slots["slot.seatpost"]==="dropper_post_internal",quick:slots["slot.wheelset"]===quick,sealed:slots["slot.wheelset"]===sealed,
    mechanical:slots["slot.brakes"]===mechanical,coil:slots["slot.fork"]===coil,
    rings:stockRings(slots)});
}
function checkOrder(w:World,j:Order){
  if(!plain(j)||!["故障","装车","自拟"].includes(j.kind)||!clean(j.brief,1600)||!j.brief.trim()||
    !Number.isInteger(j.seed)||!inRange(j.seed,0,4294967295)||!Array.isArray(j.ids)||j.ids.length>50||new Set(j.ids).size!==j.ids.length)return;
  const jobs=j.kind==="故障"?problems(w):j.kind==="装车"?assemblies(w):[];
  if((j.kind==="自拟")!==!j.ids.length||!j.ids.every(id=>jobs.some(p=>p.id===id)))return;
  return {kind:j.kind,brief:j.brief,seed:j.seed,ids:j.ids.slice()};
}
export function validated(input:unknown):BikeFile|undefined{
  try{
    if(!plain(input)||!shape(input))return;
    const f=input as BikeFile;
    if(f.format!==format||!clean(f.label,48)||!f.label.trim()||f.label.includes("\n")||!fits(f.base))return;
    const plan=planOf(f.plan),drawing=plan&&checked(f.drawing,plan.slots["slot.wheelset"]===quick,stockRings(plan.slots));
    if(!plan||!drawing)return;
    const setup=bikeSetup(plan,f.base),base=baseCard(setup),w=mountedWorld(plan,drawing,setup);
    const state=checkedState(w,f.state);
    if(!state)return;
    const order=f.order&&checkOrder(w,f.order);
    if(f.order!==undefined&&!order)return;
    const result:BikeFile={format,label:f.label,plan,drawing,base,state,...order?{order}:{}};
    if(same(result,f))return result;
  }catch{/* Invalid or newer schema. No user data has been written. */}
}
// Only the one bike, its onboard components, and optional assignment.
// No riding profile, named snapshots, repair log or route history.
export function pack(plan:Plan,w:World,s:State,label:string,order?:Order):BikeFile{
  const state=structuredClone(s);
  state.life.log=[];state.life.intervals=[];
  const file=validated({format,label:label.trim().slice(0,48)||plan.family,plan,drawing:w.d,base:baseCard(w.base),state,...order?{order}:{}});
  if(!file)throw Error("车辆配置或装配状态无法完整保存，请检查配件和图纸。");
  return file;
}
const bad="未能读取车辆，文件可能损坏或版本不匹配。";
const large="车辆文件过大，请用单辆车的分享文件。";
export function parseBike(text:string){
  if(text.length>limit||encoder.encode(text).length>limit)throw Error(large);
  let f:BikeFile|undefined;
  try{f=validated(JSON.parse(text))}catch{/* handled below */}
  if(!f)throw Error(bad);
  return f;
}
function binary(bytes:Uint8Array){
  let b="";
  for(let i=0;i<bytes.length;i+=8192)b+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(b).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
}
async function collect(stream:ReadableStream<Uint8Array>){
  const reader=stream.getReader(),data=new Uint8Array(limit);
  let n=0;
  try{
    for(;;){
      const r=await reader.read();
      if(r.done)return data.subarray(0,n);
      if(n+r.value.byteLength>limit){await reader.cancel();throw Error(large)}
      data.set(r.value,n);n+=r.value.byteLength;
    }
  }finally{reader.releaseLock()}
}
export async function bikeCode(f:BikeFile){
  const bytes=encoder.encode(JSON.stringify(f));
  if(bytes.length>limit)throw Error(large);
  if(typeof CompressionStream==="function"){
    const stream=new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate"));
    return "BH62Z"+binary(await collect(stream));
  }
  return "BH62U"+binary(bytes);
}
export const bikeUrl=(code:string)=>"https://bloodwolfawa-creator.github.io/bikehelper/#bh="+code;
export async function unpack(input:string){
  if(input.length>2*limit)throw Error(large);
  const raw=input.trim();
  if(raw.startsWith("{"))return parseBike(raw);
  const code=raw.includes("#bh=")?raw.slice(raw.indexOf("#bh=")+4):raw;
  if(!/^BH62[ZU][a-zA-Z0-9_-]+$/.test(code))throw Error(bad);
  if(code[4]==="Z"&&typeof DecompressionStream!=="function")throw Error("当前浏览器无法解压分享码，请改用车辆文件。");
  try{
    const bytes=Uint8Array.from(atob(code.slice(5).replace(/-/g,"+").replace(/_/g,"/")),c=>c.charCodeAt(0));
    const data=code[4]==="U"?bytes:await collect(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate")));
    return parseBike(new TextDecoder("utf-8",{fatal:true}).decode(data));
  }catch(e){if(e instanceof Error&&e.message===large)throw e;throw Error(bad)}
}

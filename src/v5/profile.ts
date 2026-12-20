import { readComponent, saveComponent } from "../utils/garageStorage";
import type { Config } from "./runtime";
import type { Slots } from "./experiments";
import { routes } from "./physics";

// Each garage vehicle has separate profiles for its fitted equipment.
// No held buttons, transient wheel phases, faults or practice data are saved.
const key=(slots:Slots,variant="")=>"ride/"+variant+JSON.stringify(Object.entries(slots).sort(([a],[b])=>a.localeCompare(b)));
const poses=["seated","stand","descent","drops"] as const;
const keys=Object.keys(routes) as Array<keyof typeof routes>;
function fields(c:Config,record?:Record<string,number>){
  const out:Record<string,number>={};
  function numeric<T extends object>(obj:T,name:keyof T,min:number,max:number,prefix=""){
    const code=prefix+String(name);
    const value=record?.[code];
    if(typeof value==="number"&&Number.isFinite(value)&&value>=min&&value<=max)obj[name]=value as T[keyof T];
    out[code]=Number(obj[name]);
  }
  const {s,design,fit,tune}=c;
  const options={power:[0,600],start:[0,55],pressure:s.road?[2,8]:[.8,3.8],wind:[-30,45],sideWind:[-40,40],grade:[1,18],bump:[10,95]};
  for(const [name,[min,max]] of Object.entries(options))numeric(s,name as keyof typeof options,min,max);
  if(record?.frontPressure!==undefined){
    const value=record.frontPressure,[min,max]=options.pressure;
    s.frontPressure=Number.isFinite(value)&&value>=min&&value<=max?value:0;
  }
  out.frontPressure=s.frontPressure;
  if(record&&Number.isInteger(record.route)&&keys[record.route])s.route=keys[record.route];
  out.route=keys.indexOf(s.route);
  if(record?.wet!==undefined)s.wet=record.wet===1;
  out.wet=Number(s.wet);
  numeric(design,"mainMm",-14,14);numeric(design,"rockerMm",-14,14);
  const measurements={height:[145,205],mass:[40,125],inseam:[67,99],thigh:[32,55],shank:[32,55],arm:[52,83],
    shoulder:[30,52],torso:[42,70],saddle:[675,830],frame:[-25,25],stem:[45,125],rise:[-18,30],offset:[-30,30],crank:[150,180]};
  for(const [name,[min,max]] of Object.entries(measurements))numeric(fit,name as keyof typeof measurements,min,max);
  if(record&&Number.isInteger(record.pose)&&poses[record.pose]&&(s.road||record.pose!==3))fit.pose=poses[record.pose];
  out.pose=poses.indexOf(fit.pose);
  const fork=tune.air_suspension_fork;
  const signature=Number(!!fork?.lockout)+Number(!!fork?._slow)*2;
  out.fork=signature;
  for(const which of ["frontDamper","rearDamper"] as const){
    const d=s[which],rear=which==="rearDamper";
    numeric(d,"psi",rear?85:35,rear?280:145,which);
    numeric(d,"negative",65,115,which);
    for(const param of ["low","high"] as const)numeric(d,param,0,100,which);
    // A later bench change to the fork overrides stale trial values.
    if(record&&!rear&&record.fork!==signature)continue;
    numeric(d,"rebound",0,100,which);
    if(record?.[which+"Lock"]!==undefined)d.locked=record[which+"Lock"]===1;
    out[which+"Lock"]=Number(d.locked);
  }
  return out;
}
export function loadProfile(slots:Slots,c:Config,variant=""){
  const saved=readComponent(key(slots,variant));
  if(saved&&typeof saved==="object"&&!Array.isArray(saved))fields(c,saved as Record<string,number>);
  return c;
}
export const saveProfile=(slots:Slots,c:Config,variant="")=>saveComponent(key(slots,variant),fields(c));
// A maintenance adjustment must not save a held brake or overwrite the
// rider's unsaved route, weather or posture edits.
export function saveSaddle(slots:Slots,c:Config,variant:string){
  const id=key(slots,variant),raw=readComponent(id);
  const existing=raw&&typeof raw==="object"&&!Array.isArray(raw)?raw:{};
  return saveComponent(id,{...existing,saddle:c.fit.saddle});
}
export function savePressure(slots:Slots,c:Config,variant:string){
  const id=key(slots,variant),raw=readComponent(id);
  const previous=raw&&typeof raw==="object"&&!Array.isArray(raw)?raw:{};
  return saveComponent(id,{...previous,pressure:c.s.pressure,frontPressure:c.s.frontPressure});
}
export function saveSuspension(slots:Slots,c:Config,variant:string,rear:boolean){
  const id=key(slots,variant),raw=readComponent(id);
  const previous:Record<string,number>=raw&&typeof raw==="object"&&!Array.isArray(raw)?{...raw as Record<string,number>}:{};
  const values=fields(c);
  const which=rear?"rearDamper":"frontDamper";
  for(const field of ["psi","rebound","Lock"])previous[which+field]=values[which+field];
  if(!rear)previous.fork=values.fork;
  return saveComponent(id,previous);
}

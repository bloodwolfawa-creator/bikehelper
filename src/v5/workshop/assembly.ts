/** The bench is a separate, reversible teaching exercise for one mounted bike.
 * Prices and stock are fictional. A row can own several drawing roots. */
export const tools = ["徒手","内六角","扭力扳手","快扣钳","锁环套筒","中轴工具"] as const;
export type Tool = typeof tools[number];
export const modes = ["自由拆修","从零装车","预算挑战"] as const;
export type Mode = typeof modes[number];
type XYZ = [number,number,number];
export type Job = {
  id:string;
  title:string;
  section:string;
  install:Tool;
  remove:Tool;
  price:number;
  requires:string[];
  delta:XYZ;
  quick?:boolean;
};
export type Route = "牙盘" | "飞轮" | "导轮" | "张力轮";
export interface Build {
  selected:string;
  fitted:Record<string,number>;
  tool:Tool;
  route:Route[];
  seed:number;
  errors:number;
  packs?:Record<string,string[]>;
  checks?:Record<string,0|1>;
}

// Snapshot passed into the garage. Until the user completes the work
// and hands it back, neither the inventory nor the budget has changed.
export type BenchVisit={
  signature:string;mode:Mode;build:Build;history:Build[];teaching:boolean;hint:boolean;
  close:boolean;filter:string;answer?:number;miss:boolean;fine:boolean;
  next?:Build;direction?:"remove"|"install";
};
export function receiveParts(visit:BenchVisit,accepted:boolean,mistakes:number):BenchVisit{
  if(!accepted||!visit.next)return visit;
  return {...visit,build:{...visit.next,errors:visit.next.errors+mistakes},
    history:[...visit.history.slice(-49),visit.build],answer:undefined,miss:false,fine:false,next:undefined};
}
export function grouping(id:string, wheel?:string, role?:string) {
  if(wheel) {
    if(role==="mount")return wheel+"Rim";
    const kind=role==="body"?"Rim":role==="tyre"||role==="cap"?"Tyre":"Axle";
    return wheel+kind;
  }
  if(id.startsWith("brake_levers"))return "brakeLevers";
  if(id.startsWith("brake_rotor_"))return id.includes("front")?"frontDisc":"rearDisc";
  if(id.startsWith("brake_caliper_"))return id.includes("front")?"frontBrake":"rearBrake";
  if(id.startsWith("seatpost."))return "post";
  if(id.startsWith("saddle."))return "saddle";
  if(id==="rear_shock")return "shock";
  if(id==="road.bottle_cage")return "cage";
  if(id.startsWith("frame"))return "";
  if(id==="handlebar_grips")return "bar";
  if(id==="stem"||id==="g1.back")return "stem";
  if(id==="g1.cap")return "cap";
  if(id==="g1.preload")return "preload";
  if(id.startsWith("g1.rearBolt"))return "pinch";
  if(id.startsWith("g1.faceBolt"))return "faceBolts";
  if(id==="g1.face")return "face";
  if(/^(headset_assembly|g1\.(bottom|middle|top|lower|race))$/.test(id))return "bearing";
  if(/^(g1\.|suspension_fork|fork_)/.test(id))return "fork";
  if(id.startsWith("crankset"))return "crank";
  if(id==="pedals")return "pedals";
  if(id==="bottom_bracket")return "bb";
  if(id.startsWith("cassette")||id==="single_speed_cog")return "cassette";
  if(id==="rear_derailleur"||id==="chain_tensioner")return "rd";
  if(id==="front_derailleur")return "fd";
  if(id==="dropper_remote")return "remote";
  if(id.startsWith("shifter_"))return "shifters";
  if(id.startsWith("chain_"))return "chain";
  return "";
}

export function catalogue(available:ReadonlySet<string>, config:Record<string,string>):Job[] {
  const road=config["bike.type"]==="road";
  const qr=config["slot.wheelset"]?.includes("_qr_");
  const single=config["slot.drivetrain_rear"]?.includes("single");
  const [hand,hex,torque,link,lock,bb]=tools;
  const jobs:Job[]=[];
  let section="转向";
  function add(id:string,title:string,tool:Tool,price:number,requires:string,delta:XYZ,remove?:Tool){
    if(!available.has(id))return;
    jobs.push({id,title,section,install:tool,remove:remove??(tool===torque?hex:tool),
      price,quick:!!qr&&id.endsWith("Axle"),requires:requires.split(" ").filter(k=>available.has(k)),delta});
  }
  const up:XYZ=[-.095,.19,0],side:XYZ=[0,0,.25];
  add("bearing","碗组",hand,85,"",up);
  add("fork",road?"碳纤硬叉":"前叉",hand,610,"bearing",[.14,-.28,0]);
  add("stem","把立",hand,95,"fork",up);
  add("cap","顶盖",hand,10,"stem",up);
  add("preload","顶盖螺栓",hex,8,"cap",[-.04,.08,0]);
  add("pinch","把立夹紧螺栓 ×2",torque,15,"preload",[0,0,.11]);
  add("bar",road?"弯把":"车把",hand,125,"stem",[.28,0,0]);
  add("face","把立面盖",hand,25,"bar",[.13,0,0]);
  add("faceBolts","面盖螺栓 ×4",torque,18,"face",[.09,0,0]);
  section="车身";
  add("shock","后避震器",torque,460,"",side);
  add("post","座管与座夹",torque,100,"",[-.13,.37,0]);
  add("saddle","坐垫",torque,130,"post",[0,.26,0]);
  add("remote","升降拨杆",hex,50,"post bar",up);
  add("cage","水壶架",hex,30,"",[-.15,.15,0]);
  section="传动";
  add("bb","中轴",bb,95,"",side);
  add("crank","牙盘与曲柄",torque,285,"bb",side);
  add("pedals","脚踏",hex,95,"crank",side);
  add("rd",single?"张链器":"后拨",torque,175,"",side);
  add("fd","前拨",hex,90,"crank",side);
  add("shifters",road?"变速拨片":"指拨",hex,110,"bar rd fd",up);
  for(const side of ["front","rear"]){
    const front=side==="front", s=front?"前":"后";
    section=s+"轮";
    add(side+"Rim",s+"轮圈与花鼓",hand,285,front?"fork":"shock",[0,-.38,0]);
    add(side+"Tyre",s+"胎",hand,105,side+"Rim",[0,0,.32]);
    add(side+"Disc",s+"碟片与盘钉",torque,85,side+"Rim",[0,0,-.22]);
    if(!front)add("cassette",single?"单速齿片":"飞轮",lock,175,"rearRim",[0,0,.3]);
    add(side+"Axle",s+(qr?"快拆杆":"桶轴"),qr?hand:hex,45,
      side+"Tyre "+side+"Disc"+(front?"":" cassette"),[0,0,-.48]);
  }
  section="收尾";
  add("frontBrake","前卡钳",torque,115,"fork",[0,0,-.24]);
  add("rearBrake","后卡钳",torque,115,"", [0,0,-.24]);
  add("brakeLevers",road?"手变座与管线":"刹把与管线",hex,180,"bar frontBrake rearBrake",up);
  add("chain","链条与快扣",link,98,"crank fd rd rearAxle cassette",[0,0,.12]);
  return jobs;
}

export function begin(jobs:Job[],mode:Mode,seed=Date.now()>>>0):Build{
  const service=mode===modes[0];
  const first=(service&&jobs.find(j=>j.id==="chain"))||jobs[0];
  return {selected:first.id,tool:service?first.remove:first.install,route:[],seed,errors:0,
    fitted:service?Object.fromEntries(jobs.map(j=>[j.id,0])):{}};
}
export const installed=(b:Build,k:string)=>Object.hasOwn(b.fitted,k);
export function blocking(jobs:Job[],b:Build,id:string){
  if(installed(b,id))return jobs.filter(j=>installed(b,j.id)&&j.requires.includes(id));
  const req=jobs.find(j=>j.id===id)!.requires;
  return jobs.filter(j=>!installed(b,j.id)&&req.includes(j.id));
}
// In service mode a complete wheel can leave as one unit with its own
// tyre, rotor and cassette. Removing any one of those first also works.
export function wheelPack(jobs:Job[],b:Build,id:string,service:boolean){
  if(!service||!["frontRim","rearRim"].includes(id))return [];
  const keys=installed(b,id)?blocking(jobs,b,id).map(j=>j.id):b.packs?.[id]??[];
  return keys.length?[id,...keys]:[];
}
export function nextJob(jobs:Job[],b:Build){
  return jobs.find(j=>!installed(b,j.id)&&!blocking(jobs,b,j.id).length);
}

export function stock(jobs:Job[],seed:number) {
  // Same bike + seed gives the same crate. The budget can always cover a
  // complete build. Premium choices compete for a limited surplus.
  let n=seed|0;
  const rand=()=>((n=(Math.imul(n,1664525)+1013904223)|0)>>>0)/4294967296;
  const free=new Set(jobs.map(j=>({j,t:rand()})).sort((a,b)=>a.t-b.t)
    .slice(0,Math.ceil(jobs.length*.2)).map(x=>x.j.id));
  const prices=new Map(jobs.map(j=>{
    const price=Math.ceil(j.price*(.85+.3*rand()));
    return [j.id,free.has(j.id)?[0]:[price,Math.ceil(price*1.56)]];
  }));
  const base=Array.from(prices.values()).reduce((a,p)=>a+p[0],0);
  const limit=Math.ceil(base*1.14/10)*10;
  const upgrades=Array.from(prices.values()).filter(p=>p.length===2)
    .map(([base,star])=>star-base).sort((a,b)=>a-b);
  let remainder=limit-base,maxStars=0;
  for(const cost of upgrades){
    if(remainder<cost)break;
    remainder-=cost;maxStars++;
  }
  return {free,prices,limit,base,maxStars};
}
export type Crate = ReturnType<typeof stock>;
export function balance(c:Crate,b:Build){
  let spent=0,reserve=0,stars=0;
  c.prices.forEach(([standard,fine],id)=>{
    if(!installed(b,id)){reserve+=standard;return}
    if(b.fitted[id]===1){spent+=fine;stars++}
    else spent+=standard;
  });
  return {spent,reserve,stars,left:c.limit-spent};
}
export const chainPath=(single:boolean):Route[]=>single?["牙盘","飞轮","张力轮"]:["牙盘","飞轮","导轮","张力轮"];

export function readBuild(jobs:Job[],mode:Mode,key:string){
  const fallback=()=>begin(jobs,mode);
  try{
    const value=localStorage.getItem(key);
    if(!value)return fallback();
    const raw=JSON.parse(value) as Build;
    if(!Number.isSafeInteger(raw.seed)||!Number.isSafeInteger(raw.errors)||raw.errors<0||
      !tools.includes(raw.tool)||!jobs.some(j=>j.id===raw.selected)||!raw.fitted||
      !Array.isArray(raw.route)||typeof raw.fitted!=="object"||Array.isArray(raw.fitted))return fallback();
    if(raw.checks){
      const checked=Object.entries(raw.checks).filter(([k,v])=>
        (v===0||v===1)&&jobs.some(job=>k==="out/"+job.id||k==="in/"+job.id));
      raw.checks=Object.fromEntries(checked);
    }
    if(raw.packs)for(const [key,pack] of Object.entries(raw.packs)){
      if(mode!==modes[0]||!["frontRim","rearRim"].includes(key)||installed(raw,key)||!Array.isArray(pack)||
        pack.some(id=>!jobs.find(j=>j.id===id)?.requires.includes(key)))return fallback();
    }
    const c=stock(jobs,raw.seed);
    for(const [id,v] of Object.entries(raw.fitted)){
      const row=jobs.find(j=>j.id===id);
      if(!row||v!==0&&(v!==1||mode!==modes[2]||!c.prices.get(id)?.[1])||
        row.requires.some(k=>!installed(raw,k)))return fallback();
    }
    const {left,reserve}=balance(c,raw);
    if(mode===modes[2]&&left<reserve)return fallback();
    if(raw.selected!=="chain"||installed(raw,"chain")||
      ![true,false].some(single=>raw.route.every((label,i)=>chainPath(single)[i]===label)))raw.route=[];
    return raw;
  }catch{return fallback()}
}

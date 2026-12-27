import {clamp,tyrePressure,type Setup} from "../physics";
import {cluster,inventory,sides,type Inventory,type Part,type Build,type Side} from "./kit";
import {joints,jointState,type Joint} from "./joints";
import type {Design} from "../design/geometry";

export type Position={x:number;y:number;angle:number};
export type Corner={
  bar:number;qr:boolean;nut:number;travel:number;offset:number;tilt:number;air:number;block:boolean;
  seat:number;spokes:number[];gas:number;wheel:number;leak:number;
};
export type State={
  tray:Record<string,Position>;threads:Record<string,number>;
  front:Corner;rear:Corner;stack:string[];post:number;pitch:number;
  high:number;low:number;gap:number;index:number;hanger:number;gear:number;aim:number;guide:number;travel:number;
  open:boolean;cut:boolean;turns:number;spin:number;whip:boolean;
};
export type World={
  d:Design;build:Build;parts:Inventory;bolts:Map<string,Joint>;
  outer:string[];base:Setup;
};
export function world(d:Design,base:Setup,build:Build):World{
  const parts=inventory(d,build),bolts=joints(parts,d,build);
  return {d,base,build,parts,bolts,outer:cluster(d).outer};
}
export function fresh(w:World,gear=0):State{
  const corner=(side:Side):Corner=>({
    bar:tyrePressure(w.base,side==="rear"),qr:true,nut:0,travel:0,offset:0,tilt:0,air:0,block:false,
    seat:1,spokes:Array.from({length:w.d.spokes},()=>0),gas:w.base[side==="rear"?"rearDamper":"frontDamper"].psi,
    wheel:0,leak:0,
  });
  return {tray:{},threads:{},front:corner("front"),rear:corner("rear"),stack:w.outer.slice(),
    post:0,pitch:0,high:0,low:0,gap:0,index:0,hanger:0,gear,aim:gear,guide:gear,travel:0,open:false,cut:false,
    turns:0,spin:0,whip:false};
}
export const position=(i:number):Position=>({x:13+(i%4)*24,y:17+(Math.floor(i/4)%3)*32,angle:0});
export const parked=(s:State,id:string)=>Object.hasOwn(s.tray,id);
export const thread=(w:World,s:State,id:string)=>jointState(w.bolts.get(id)!,s.threads[id]);
export const held=(w:World,s:State,id:string)=>!parked(s,id)&&thread(w,s,id).held;
export function hostInTray(w:World,s:State,id:string){
  let part:Part|undefined=w.parts.get(id);
  while(part){
    if(parked(s,part.id))return part.id;
    part=part.host?w.parts.get(part.host):undefined;
  }
}
export function inPlace(w:World,s:State,id:string){return w.parts.has(id)&&!hostInTray(w,s,id)}
export function runsTrue(c:Corner){
  const a=c.spokes;
  let max=0;
  for(let i=0;i<a.length;i++)max=Math.max(max,Math.abs(deflection(c,i)));
  return max;
}
export function deflection(c:Corner,i:number){
  const a=c.spokes,n=a.length;
  let sum=0;
  for(let j=-3;j<=3;j++){
    const k=(i+j+n)%n;
    sum+=(k%2?1:-1)*a[k]*[.62,.49,.28,.12][Math.abs(j)];
  }
  return sum;
}
export const gapAt=(s:State,side:Side)=>{
  const c=s[side];
  return .36-Math.abs(c.offset)-Math.abs(c.tilt)*.23-c.travel*.5;
};
export function lateral(w:World,s:State,gear=s.gear){
  const atH=clamp(1-gear,0,1),atL=clamp(gear-w.d.cogs.length+2,0,1);
  return s.index*.69+s.hanger+Math.max(s.high,0)*atH-Math.max(s.low,0)*atL;
}
export function driverPlay(w:World,s:State){
  return (parked(s,"lockring")?8:thread(w,s,"lockring").clearance)+
    w.outer.filter(id=>!s.stack.includes(id)).reduce((n,id)=>n+(id==="carrier"?8:id.startsWith("spacer")?1.7:2),0);
}
export const uncoupled=(w:World,s:State)=>s.open||s.cut||!s.stack.length||
  ["chain","quickLink","cassette","driver","derailleur","crank","chainring","rearWheel"].some(id=>!inPlace(w,s,id));
export function pedal(w:World,s:State,turns:number){
  s.turns+=turns;
  if(uncoupled(w,s))return;
  const {d}=w;
  const old=s.guide,ratio=d.ring;
  // The cable can be pulled at rest. Only forward chain travel moves
  // rollers across ramps. Reversing a request continues from that fraction.
  if(turns>0){
    const selected=d.cogs.length>1&&!held(w,s,"clamp")?0:s.aim;
    const distance=turns*ratio/(5.2+Math.abs(lateral(w,s))*2.74);
    const last=d.cogs.length-1,missHigh=Math.min(last,Math.floor(Math.max(s.high,0)/1.25)),
      missLow=Math.max(missHigh,last-Math.floor(Math.max(s.low,0)/1.25));
    const target=clamp(selected,missHigh,missLow);
    s.guide+=clamp(target-old,-distance,distance);
    s.gear=Math.round(s.guide);
  }
  s.travel+=turns;
  if(turns<=0)return;
  const mid=(old+s.guide)/2,part=mid%1;
  const teeth=(1-part)*d.cogs[Math.floor(mid)]+part*d.cogs[Math.ceil(mid)];
  s.rear.wheel+=turns*(2*Math.PI)*ratio/teeth;
}
export function effects(w:World,s:State){
  const {build,d}=w;
  const stop:string[]=[],notes:string[]=[];
  let rub=0,runout=0;
  const losses={front:0,rear:0};
  for(const side of sides){
    const label=side==="front"?"前":"后",c=s[side];
    if(!inPlace(w,s,side+"Wheel"))stop.push(label+"轮离车，轮轴缺少支撑");
    else if(parked(s,side+"Axle")||(build.quick?!c.qr||c.nut>.28:!held(w,s,side+"Axle")))stop.push(label+"轮轴没有夹紧");
    else if(parked(s,side+"Tyre")||parked(s,side+"Tube")||c.seat<1||c.bar<.23)stop.push(label+"轮胎无法支承载荷");
    const brake=side+"Caliper",bad=!inPlace(w,s,brake)||!inPlace(w,s,side+"Pads")||
      !inPlace(w,s,side+"Rotor")||!inPlace(w,s,side+"Lever")||s[side].block;
    const free=Number(!held(w,s,brake+"0"))+Number(!held(w,s,brake+"1"));
    const squeeze=bad?0:clamp(-gapAt(s,side)*1.9,0,1);
    rub+=squeeze;
    losses[side]=bad?1:clamp(.35*free+c.air,0,1);
    if(squeeze>.02)notes.push(label+"碟蹭片");
    if(losses[side]>.14)notes.push(label+"制动衰减");
    const wobble=runsTrue(c);
    runout+=wobble;
    if(wobble>.29)notes.push(label+"轮偏摆 "+wobble.toFixed(1)+" mm");
    if(c.bar<tyrePressure(w.base,side==="rear")*.72)notes.push(label+"胎下沉");
  }
  if(parked(s,"post")||parked(s,"saddle")||!held(w,s,"postBolt"))stop.push("座垫支撑未固定");
  const play=driverPlay(w,s),drive=d.cogs.length>1;
  const mismatch=w.outer.filter((v,i)=>s.stack[i]&&s.stack[i]!==v&&!v.startsWith("spacer")).length;
  const error=drive?Math.abs(lateral(w,s))+Math.abs(s.gap)*.19+(!held(w,s,"clamp")?3:0):0;
  const index=clamp(error/2.5+play*.19+mismatch*.45,0,1);
  const slip=clamp(play*.45+mismatch*.52+Math.max(0,error-1.3)*.74,0,1);
  const lost=uncoupled(w,s);
  if(lost)notes.push("传动断开 · 仅滑行");
  else if(play||mismatch)notes.push(play?"飞轮轴向松旷":"齿片间距异常");
  if(index>.32&&!lost)notes.push("拨链偏移");
  if(!parked(s,"saddle")&&!held(w,s,"saddleBolt"))notes.push("座弓松动");
  return {notes,stop,losses,rub,runout,slip,lost,index,play};
}
export function ridingSetup(w:World,s:State){
  const q=effects(w,s),b=w.base;
  return {...b,pressure:Math.max(.1,s.rear.bar),frontPressure:Math.max(.1,s.front.bar),
    frontDamper:{...b.frontDamper,psi:s.front.gas},rearDamper:{...b.rearDamper,psi:s.rear.gas},
    frontLoss:q.losses.front,rearLoss:q.losses.rear,disconnected:q.lost,
    rub:b.rub+q.rub,index:Math.max(b.index,q.index),slip:Math.max(b.slip,q.slip),runout:b.runout+q.runout};
}

// Validate persisted or imported state against a freshly generated parts
// list. Never revive object prototypes, invisible parts or arbitrary keys.
export function checkedState(w:World,raw:unknown){
  if(!raw||typeof raw!=="object")return;
  const src=raw as State;
  const out=fresh(w);
  const number=(n:number,min:number,max:number)=>Number.isFinite(n)&&n>=min&&n<=max;
  if(!src.tray||!src.threads||!Array.isArray(src.stack)||src.stack.length>w.outer.length)return;
  for(const [id,p] of Object.entries(src.tray)){
    if(!w.parts.has(id)||!p||!number(p.x,0,100)||!number(p.y,0,100)||!number(p.angle,-360,360))return;
    out.tray[id]={x:p.x,y:p.y,angle:p.angle};
  }
  for(const [id,q] of Object.entries(src.threads)){
    const bolt=w.bolts.get(id);
    if(!bolt||!number(q,-bolt.threads,1))return;
    out.threads[id]=q;
  }
  if(w.outer.some(id=>src.stack.filter(i=>i===id).length!==Number(!parked(out,id))))return;
  if(src.stack.some(i=>!w.outer.includes(i)))return;
  out.stack=src.stack.slice();
  for(const side of sides){
    const c=src[side],v=out[side];
    if(!c||!Array.isArray(c.spokes)||c.spokes.length!==w.d.spokes||!c.spokes.every(x=>number(x,-5,5)))return;
    v.spokes=c.spokes.slice();
    for(const key of ["qr","block"] as const){if(typeof c[key]!=="boolean")return;v[key]=c[key]}
    if(!number(c.nut??0,0,7))return;v.nut=c.nut??0;
    for(const key of ["travel","offset","tilt","air","seat","gas","bar","wheel","leak"] as const){
      if(!number(c[key],-1e9,1e9))return;
      v[key]=c[key];
    }
    if(!number(v.travel,0,4)||!number(v.bar,0,15)||!number(v.gas,0,380)||!number(v.seat,0,1)||
      !number(v.air,0,1)||!number(v.tilt,-2,2)||!number(v.offset,-3,3)||!number(v.leak,0,1))return;
  }
  for(const k of ["open","cut","whip"] as const){if(typeof src[k]!=="boolean")return;out[k]=src[k]}
  for(const k of ["post","pitch","index","high","low","gap","hanger","gear","turns","spin"] as const){
    if(!number(src[k],-1e8,1e8))return;
    out[k]=src[k];
  }
  out.aim=src.aim??out.gear;out.guide=src.guide??out.gear;out.travel=src.travel??out.turns;
  if(!number(out.aim,0,w.d.cogs.length-1)||!Number.isInteger(out.aim)||!number(out.guide,0,w.d.cogs.length-1)||!number(out.travel,-1e8,1e8))return;
  if(!number(out.post,-180,180)||!number(out.pitch,-25,25)||!Number.isInteger(out.gear)||!number(out.gear,0,w.d.cogs.length-1)||
    [out.index,out.low,out.high,out.gap,out.hanger].some(x=>Math.abs(x)>12))return;
  return out;
}

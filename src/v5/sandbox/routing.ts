import {Vector3} from "three";
import {axleSpec} from "../design/standards";
import {clamp} from "../physics";
import {along,datums,forkLength,rad,ray,type Design,type Datums} from "../design/geometry";
import type {World,State} from "./state";

export const leads=["frontHose","rearHose","shiftCable","fdCable"] as const;
export type Lead=typeof leads[number];
export const isLead=(id:string):id is Lead=>leads.some(k=>k===id);
export type RouteChoice={feed:number;cross:boolean;trim:number;fitted:boolean};
export type Harness=Record<Lead,RouteChoice>;
export const neutral=():Harness=>({
  frontHose:{feed:0,trim:0,fitted:true,cross:false},rearHose:{feed:0,trim:0,fitted:true,cross:true},
  shiftCable:{feed:0,trim:0,fitted:true,cross:false},fdCable:{feed:0,trim:0,fitted:true,cross:false},
});
export const steeringHand=(id:string)=>["bar","leftGrip","rightGrip","stem"].includes(id);
export const lock=56;
export const maxFeed=145;
export const steerAxis=(g:Datums)=>new Vector3(-Math.cos(g.head),Math.sin(g.head),0);
type P=[number,number,number];
export const sideOfLine=(id:Lead)=>id==="frontHose"||id==="fdCable"?-1:1;
// Fixed stop on the left lower or the left rigid blade. Expressed in
// axle coordinates, so the whole run below it travels with the caliper.
export function clip(d:Design,g:Datums):P{
  const {hand,slider}=forkLength(d,g);
  const dx=hand[0]-g.front[0],dy=hand[1]-g.front[1];
  const span=axleSpec(d,false,true).shoulder;
  return d.suspension==="rigid"?[dx*.61-8,dy*.61,-span-22]:[...ray([0,0],-g.head,-Math.max(26,slider-48)),-span-26];
}
// Inclining the steering axis makes the contact patch migrate. Resolve
// pitch about the rear contact until the tilted front casing also rests
// on the same plane. The tyre is a torus, not a zero-thickness disc.
export function groundPitch(d:Design,g:Datums,back:[number,number],nose:[number,number],deg:number){
  if(!deg)return -Math.atan2(nose[1]-back[1],nose[0]-back[0]);
  const axis=steerAxis(g),o=new Vector3(...g.top,0);
  const c=new Vector3(...nose,0).sub(o).applyAxisAngle(axis,deg*rad).add(o);
  const axle=new Vector3(0,0,1).applyAxisAngle(axis,deg*rad);
  const x=c.x-back[0],y=c.y-back[1],long=Math.max(1,Math.hypot(x,y));
  const phi=Math.atan2(y,x);
  let q=-phi;
  for(let i=0;i<5;i++){
    const tilt=axle.x*Math.sin(q)+axle.y*Math.cos(q);
    const drop=(g.r-d.width/2)*(1-Math.sqrt(Math.max(0,1-tilt*tilt)));
    q=-phi-Math.asin(Math.min(1,drop/long));
  }
  return q;
}
export function shifterZ(d:Design){return Math.max(68,d.bar/2-141)}
export function brakeZ(d:Design){return Math.max(87,d.bar/2-122)}
// Both the actual ferrules and the service check use these same datums.
export function startAt(d:Design,id:Lead):P{
  const k=sideOfLine(id),shift=id.endsWith("Cable");
  if(d.bars==="drop")return shift?[9,-24,k*77]:[2,-16,k*94];
  if(!shift)return [27,14,k*(brakeZ(d)-17)];
  return [-13+65*Math.cos(.48),-7,k*(shifterZ(d)-65*Math.sin(.48))];
}
export function entry(d:Design,g:Datums,id:Lead,cross:boolean):P{
  if(id==="frontHose")return clip(d,g);
  const k=sideOfLine(id)*(cross?-1:1),t=id==="rearHose"?.973:id==="shiftCable"?.95:.929;
  return [...along(g.bb,g.down,t),k*(id==="rearHose"?37:33)];
}
type Pair={a:Vector3;b:Vector3;u:Vector3;v:Vector3};
function anchors(d:Design,g:Datums,id:Lead,cross:boolean,deg:number,stroke:number):Pair{
  const k=sideOfLine(id),shift=id.endsWith("Cable"),front=id==="frontHose";
  const a=new Vector3(...startAt(d,id)).add(new Vector3(...g.bar,0));
  const b=new Vector3(...entry(d,g,id,cross));
  const drop=d.bars==="drop";
  const u=drop?new Vector3(.84,front?-.5:shift?-.35:-.105,-k*.3):new Vector3(.88,shift?-.56:front?-.31:-.125,-k*.49);
  // Housing leaves the handlebar forward. At a port on the far side it
  // has to wrap around the front of the head, then turn into the ferrule.
  const v=cross?new Vector3(1,drop?.1:1.86,-k*(drop?.24:.65)):new Vector3(1,drop?.36:.53,k*(drop?.44:.15));
  if(drop&&id==="fdCable"&&!cross)v.set(1,.21,-1.25);
  const pivot=new Vector3(...g.top,0),axis=steerAxis(g);
  const turn=(p:Vector3)=>p.sub(pivot).applyAxisAngle(axis,deg*rad).add(pivot);
  turn(a);u.applyAxisAngle(axis,deg*rad);
  if(front){
    b.add(new Vector3(...g.front,0)).addScaledVector(axis,stroke);
    turn(b);
    // A suspension guide points forward in the plane of the lower,
    // avoiding a tight lateral S at the end of a full compression.
    v.set(.94,1,d.suspension==="rigid"?-.48:0).applyAxisAngle(axis,deg*rad);
  }
  u.normalize();v.normalize();
  return {a,b,u,v};
}
function controls(points:Pair,arm:number,out:Vector3,last:Vector3){
  out.copy(points.a).addScaledVector(points.u,arm);
  last.copy(points.b).addScaledVector(points.v,arm);
}
const p=new Vector3(),q=new Vector3();
function arc(p0:Vector3,p1:Vector3,p2:Vector3,p3:Vector3,n=40){
  // Chord quadrature on a cubic; no per-sample allocations.
  let x=p0.x,y=p0.y,z=p0.z,len=0;
  for(let i=1;i<=n;i++){
    const t=i/n,h=1-t,a=h*h*h,b=3*t*h*h,c=3*t*t*h,d=t*t*t;
    const u=a*p0.x+b*p1.x+c*p2.x+d*p3.x,v=a*p0.y+b*p1.y+c*p2.y+d*p3.y,w=a*p0.z+b*p1.z+c*p2.z+d*p3.z;
    len+=Math.sqrt((u-x)**2+(v-y)**2+(w-z)**2);x=u;y=v;z=w;
  }
  return len;
}
function lengthAt(h:Pair,arm:number){
  controls(h,arm,p,q);
  return arc(h.a,p,q,h.b);
}
function minimum(h:Pair){return lengthAt(h,Math.min(68,h.a.distanceTo(h.b)*.31))}
// Resolve a lower bound on length from the sweep of the fork crown and
// head tube. Sampling in the frame fixes the ports while the fork rotates.
// The limit lookup is built once for a geometry and re-used during a drag.
function sweptMinimum(d:Design,g:Datums,h:Pair,angle:number,length:number){
  const rigid=d.suspension==="rigid",a=new Vector3(...g.top,0),axis=steerAxis(g);
  const {hand,shoulder}=forkLength(d,g);
  const tip=(p:[number,number],z=0)=>new Vector3(...p,z).sub(a).applyAxisAngle(axis,angle*rad).add(a);
  const caps:{a:Vector3;ab:Vector3;inv:number;r2:number}[]=[];
  function tube(p:Vector3,q:Vector3,r:number){
    const ab=q.sub(p);
    caps.push({a:p,ab,inv:1/Math.max(.01,ab.lengthSq()),r2:(r+3.4)**2});
  }
  tube(a,tip(g.crown),27);
  // Check both the QR and the wider through-axle fork envelopes.
  const span=axleSpec(d,false,true).shoulder;
  tube(tip(g.crown),tip(hand),19);tube(tip(hand,-span),tip(hand,span),22);
  for(const z of [-span,span]){
    tube(tip(hand,z),tip(rigid?g.front:shoulder,z),rigid?16:22);
    if(!rigid)tube(tip(shoulder,z),tip(g.front,z),18);
  }
  const v=new Vector3(),e=new Vector3();
  function clear(arm:number){
    controls(h,arm,p,q);
    for(let i=1;i<32;i++){
      const t=i/32,s=1-t;
      v.copy(h.a).multiplyScalar(s**3).addScaledVector(p,3*s*s*t).addScaledVector(q,3*s*t*t).addScaledVector(h.b,t**3);
      for(const c of caps){
        e.subVectors(v,c.a);
        e.addScaledVector(c.ab,-clamp(c.ab.dot(e)*c.inv,0,1));
        if(e.lengthSq()<c.r2)return false;
      }
    }
    return true;
  }
  let lo=Math.min(68,h.a.distanceTo(h.b)*.31),hi=length;
  if(clear(lo))return lengthAt(h,lo);
  for(let i=0;i<12;i++){
    const t=(lo+hi)/2;
    if(lengthAt(h,t)<length)lo=t;else hi=t;
  }
  if(!clear(hi))return length+1;
  lo=0;
  for(let i=0;i<11;i++){const t=(lo+hi)/2;if(clear(t))hi=t;else lo=t}
  return Math.max(minimum(h),lengthAt(h,hi));
}
const layouts=new WeakMap<Design,Map<string,ReturnType<typeof envelope>>>();
function envelope(d:Design,id:Lead,cross:boolean){
  const g=datums(d),poses:Pair[]=[];
  for(let angle=-lock;angle<=lock;angle+=4)poses.push(anchors(d,g,id,cross,angle,0));
  const front=id==="frontHose";
  const measured=Math.round(Math.max(...poses.map(minimum))+(front?30:cross?(d.bars==="drop"?79:94):38));
  const sweep=poses.map((h,i)=>front?minimum(h):sweptMinimum(d,g,h,i*4-lock,measured));
  return {most:Math.max(...sweep),centre:sweep[lock/4],measured,sweep,g};
}
function template(d:Design,id:Lead,cross:boolean){
  let all=layouts.get(d);if(!all){all=new Map();layouts.set(d,all)}
  const key=id+(cross?"1":"0");
  let value=all.get(key);if(!value){value=envelope(d,id,cross);all.set(key,value)}
  return value;
}
export function budget(d:Design,id:Lead,choice:RouteChoice){
  const stock=template(d,id,neutral()[id].cross),ref=template(d,id,choice.cross);
  const length=stock.measured+choice.feed;
  return {...ref,length,reserve:length-ref.most};
}
export function turnRoom(d:Design,id:Lead,choice:RouteChoice,angle:number){
  const {length,sweep}=budget(d,id,choice),where=(lock+clamp(angle,-lock,lock))/4;
  const i=Math.floor(where),u=where-i;
  return length-(sweep[i]*(1-u)+sweep[Math.ceil(where)]*u);
}
export function connected(w:World,s:State,id:Lead){
  for(let p=w.parts.get(id);p;p=p.host?w.parts.get(p.host):undefined)if(s.tray[p.id])return false;
  if(!w.parts.has(id))return false;
  return !s.tray[id==="frontHose"?"frontUnion":id==="rearHose"?"rearUnion":id==="shiftCable"?"clamp":"fdAnchor"];
}
export function steering(w:World,s:State,next:number){
  const dir=Math.sign(next);
  let allowed=Math.min(lock,Math.abs(next)),caught:Lead|undefined;
  for(const id of leads){
    if(id==="frontHose"||!connected(w,s,id))continue;
    const choice=s.lines[id],r=budget(w.d,id,choice);
    if(r.reserve>=0)continue;
    for(let z=0;z<=Math.ceil(allowed/4);z++){
      const angle=Math.min(allowed,z*4);
      if(turnRoom(w.d,id,choice,dir*angle)>=0)continue;
      let a=Math.max(0,angle-4),b=angle;
      for(let k=0;k<12;k++){const q=(a+b)/2;if(turnRoom(w.d,id,choice,dir*q)<0)b=q;else a=q}
      caught=id;allowed=a;break;
    }
  }
  return {angle:dir*Math.floor(allowed*10+1e-7)/10||0,caught};
}
export function routeRange(d:Design,id:Lead,c:RouteChoice){
  const r=budget(d,id,c);
  const min=Math.max(-maxFeed,Math.ceil(r.centre-r.length+c.feed));
  // Up to 32 mm of idle housing can be drawn back out of the internal
  // run. A fixed lower-leg clip has no such internal reserve.
  const max=(id==="frontHose"?0:32)-c.trim;
  return {min,max};
}
export function dragAt(w:World,s:State,id:Lead){
  const c=s.lines[id];
  if(!w.parts.has(id)||!c.feed&&c.cross===neutral()[id].cross)return 0;
  const radius=curveReading(followLine(w.d,id,c,s.steer,0)).radius;
  return clamp((28-radius)/19,0,1);
}
// Solve for a fixed amount of exposed housing. The end fittings and their
// tangent axes are constraints, not control handles in screen coordinates.
export function followLine(d:Design,id:Lead,c:RouteChoice,deg:number,stroke:number,actual?:Vector3[]){
  const {length,g}=budget(d,id,c);
  const h=anchors(d,g,id,c.cross,deg,stroke);
  if(actual){h.a.copy(actual[0]);h.b.copy(actual[3])}
  let lo=0,hi=length;
  for(let i=0;i<17;i++){
    const mid=(lo+hi)*.5;
    if(lengthAt(h,mid)<length)lo=mid;else hi=mid;
  }
  const a=h.a,b=h.b,c1=actual?.[1]??new Vector3(),c2=actual?.[2]??new Vector3();
  controls(h,(lo+hi)/2,c1,c2);
  return [a,c1,c2,b];
}
export function curveReading(points:Vector3[]){
  const [a,b,c,d]=points;
  const x=b.clone().sub(a),y=c.clone().sub(b),z=d.clone().sub(c);
  const u=x.clone(),v=y.clone(),f=x.clone().sub(y),l=y.clone().sub(z);
  let radius=1e6;
  for(let i=0;i<=32;i++){
    const t=i/32,h=1-t;
    u.copy(x).multiplyScalar(h*h).addScaledVector(y,2*t*h).addScaledVector(z,t*t);
    v.copy(f).multiplyScalar(h).addScaledVector(l,t);
    radius=Math.min(radius,1.5*u.length()**3/Math.max(.001,v.cross(u).length()));
  }
  return {radius,arc:arc(a,b,c,d,64)};
}

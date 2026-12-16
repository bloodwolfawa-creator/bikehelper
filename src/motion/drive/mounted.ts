import { Matrix4 } from "three";
import { RING_SPACING } from "../../engine/variants/drivetrainFront";
import { CHAIN_PITCH } from "../../engine/frameDatums";
import { jointDeltas } from "./alignment";
import type { FormalInput, FormalSample } from "./formal";
import type { Profile } from "./geometry";
import { travel } from "./route";
import { blend, stationSolver, type Station } from "./stations";
import { TAU, driveRates } from "./solve";

const ratio=(a:Station)=>a.ring/a.teeth;
const w=(t:number)=>Math.max(0,Math.min(1,(t-.26)/.48));
const smooth=(t:number)=>w(t)**2*(3-2*w(t));
const integral=(t:number)=>.48*w(t)**3*(1-.5*w(t))+Math.max(0,t-.74);
const closest=(a:number,b:number,period:number)=>b+Math.round((a-b)/period)*period;

// The riding clock is measured in crank revolutions. A shift completes on
// chain travel, independent of frame rate. The wheel and cassette receive
// the same angular increment, including the smooth valley-phase correction.
export function mountedDrive(p:Profile) {
  const {gears,transfer}=stationSolver(p);
  const initial=gears.get(p.ring)?.[0];
  if(!initial)return;
  let seated:Station=initial, target=seated, pose=seated;
  let turns=0,links=0,cassette=0,wheel=0;
  const rows=(ring:number)=>gears.get(ring)??[];
  const find=(ring:number,teeth:number)=>rows(ring).find(g=>g.teeth===teeth);
  const match=(gear:Station,pins:number,angle:number)=>
    closest(angle,gear.cogAngle-pins*TAU/gear.teeth,TAU/gear.teeth);
  function begin(next:Station) {
    const front=seated.ring!==next.ring;
    const span=front ? 1.04 : Math.max(16,.54*Math.max(seated.teeth,next.teeth))/seated.ring;
    const finish=turns+span;
    const amount=span*(seated.ring+next.ring)/2;
    const snap=closest(links+amount,finish*next.ring,1)-(links+amount);
    const nominal=cassette-span*TAU*(ratio(seated)+ratio(next))/2;
    const correction=match(next,links+amount+snap,nominal)-nominal;
    return {next,span,turns,links,cassette,snap,correction,progress:0};
  }
  let hop:ReturnType<typeof begin>|undefined;
  function enqueue(){
    if(hop || seated===target)return;
    const row=rows(seated.ring);
    const i=row.indexOf(seated),j=row.indexOf(target);
    hop=begin(j<0 ? target : row[i+Math.sign(j-i)]);
  }
  function request(ring:number,teeth:number){
    const goal=find(ring,teeth);
    if(!goal || (hop && (ring!==seated.ring || hop.next.ring!==seated.ring)))return false;
    target=goal;
    enqueue();
    return true;
  }
  function restore(ring:number,teeth:number){
    const goal=find(ring,teeth);
    if(!goal || hop)return false;
    seated=target=pose=goal;
    links=closest(links,turns*ring,1);
    cassette=match(goal,links,cassette);
    return true;
  }
  function advance(delta:number) {
    const initialCassette=cassette;
    while(hop && delta>0) {
      const a=hop;
      const remaining=Math.max(0,a.turns+a.span-turns);
      const finished=delta>=remaining-1e-12;
      turns+=Math.min(delta,remaining);
      delta=Math.max(0,delta-remaining);
      const t=a.progress=finished?1:Math.max(0,(turns-a.turns)/a.span);
      const u=integral(t), w=smooth(t);
      links=a.links+a.span*(seated.ring*t+(a.next.ring-seated.ring)*u)+w*a.snap;
      cassette=a.cassette-TAU*a.span*(ratio(seated)*t+(ratio(a.next)-ratio(seated))*u)+w*a.correction;
      if(seated.ring!==a.next.ring)
        cassette=a.cassette-(links-a.links)*TAU/seated.teeth+w*(a.next.cogAngle-seated.cogAngle);
      if (finished) {
        pose=seated=a.next;
        hop=undefined;
        enqueue();
      } else {
        const path=transfer(seated,a.next,t);
        if(!path)throw Error("Unresolved transfer");
        pose=path;
      }
    }
    turns+=delta;
    links+=delta*seated.ring;
    cassette-=delta*TAU*ratio(seated);
    wheel+=cassette-initialCassette;
  }
  const gearing={
    get ring(){return seated.ring},
    get rings(){return [...gears.keys()].filter(r=>!!find(r,seated.teeth))},
    get teeth(){return seated.teeth},
    get options(){return rows(seated.ring).map(r=>r.teeth)},
    get shifting(){return !!hop},
    get from(){return seated.teeth},
    get to(){return hop?.next.teeth??seated.teeth},
    get target(){return target.teeth},
    get progress(){return hop?.progress??1},
    get ringTarget(){return target.ring},
    get ringProgress(){return target.ring!==seated.ring?this.progress:1},
    get frontTravel(){return Math.max(0,Math.min(1,(p.plane-pose.frontZ)/RING_SPACING))},
    get ratio(){
      if(!hop)return ratio(seated);
      const t=w(hop.progress);
      const slope=6*t*(1-t)/(.48*hop.span);
      const correction=seated.ring===hop.next.ring ? -hop.correction/TAU
        : hop.snap/seated.teeth-(hop.next.cogAngle-seated.cogAngle)/TAU;
      return blend(ratio(seated),ratio(hop.next),smooth(hop.progress))+slope*correction;
    }
  };
  function project(extra:number) {
    const crankRad=-turns*TAU-extra*TAU/seated.ring;
    const angle=-extra*TAU/seated.teeth;
    const offsets=new Map([
      [p.crank,new Matrix4().makeRotationZ(crankRad)],
      [p.cog,new Matrix4().makeRotationZ(cassette+angle)]
    ]);
    return {offsets,angle,joints:jointDeltas(p,pose.joint,-(links+extra)*TAU/p.ring,pose),
      track:travel(p,pose.path,links+pose.shift+extra)};
  }
  function step(input:FormalInput,elapsed:number){
    const dt=input.mode==="run" && Number.isFinite(elapsed) && elapsed>0?elapsed:0;
    if(dt)advance(input.cadenceRpm*dt/60);
    const frame=project(0);
    const rates=driveRates(input,seated.ring,seated.ring/gearing.ratio)??undefined;
    const sample:FormalSample={
      status:"ok",chainStatus:"active",teeth:seated.teeth,
      phase:{crankRad:-turns*TAU,cassetteRad:cassette,wheelRad:wheel,chainTravel:links*CHAIN_PITCH},
      rates,joints:frame.joints,chain:frame.track,guideTargetZ:pose.rearZ
    };
    return {sample,offsets:frame.offsets};
  }
  return {gearing,request,restore,step,project};
}

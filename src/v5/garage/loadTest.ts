import {mm} from "../../engine/frameDatums";
import type {TestBike} from "../runtime";
import {staticFork} from "../physics";
import {limit} from "./model";
import type {Probe} from "./calls";

// Optical play for this training fixture, in the same scale as the axle.
// The hand may travel across the entire screen but the stack stays captive.
export const stackStroke=(loose:boolean,amount:number)=>mm((loose?1.35:.08)*limit(amount,-1,1));
export const handTests={
  brake:"向下捏住，观察阻力能否维持",
  spring:"向下压前叉，松手观察复位",
  shock:"向下压车尾，松手观察复位",
  head:"左右轻摇，观察把立和头管",
  stack:"左右推拉，观察片组与轴肩"
};
type Contact=keyof typeof handTests;
export const directProbe=(id:Probe):id is Contact=>id in handTests;

// Normalize the pointer stroke, not the suspension travel. The latter
// comes from the bike's actual spring curve. On release only the time
// envelope is prescribed. No input is written into the test ride.
export function pressTravel(b:TestBike,rear:boolean,amount:number){
  const d=rear?b.s.rearDamper:b.s.frontDamper;
  return staticFork((rear?1180:900)*amount,d,rear);
}
export class LoadTest{
  readonly spring:boolean;
  readonly back:boolean;
  readonly horizontal:boolean;
  readonly range:number;
  amount=0;
  peak=0;
  private start=0;
  private release=0;
  private load=0;
  private prior=0;
  private touched=false;
  private cancelled=false;
  constructor(readonly key:Contact,readonly pointer:number,readonly x:number,readonly y:number,width:number){
    this.back=key==="shock";
    this.spring=key==="spring"||this.back;
    this.horizontal=key==="head"||key==="stack";
    this.range=limit(width*.09,52,97);
  }
  change(x:number,y:number){
    if(this.release)return;
    const delta=this.horizontal?x-this.x:y-this.y;
    this.amount=limit(delta/this.range,this.horizontal?-1:0,1);
    this.peak=Math.max(this.peak,Math.abs(this.amount));
    this.touched=this.touched||Math.hypot(x-this.x,y-this.y)>6;
    if(!this.start&&this.peak>.055)this.prior=this.start=performance.now();
  }
  get moved(){return this.touched}
  get once(){return this.release!==0}
  finish(cancelled=false){
    this.cancelled=cancelled;
    this.release=performance.now();this.load=this.amount;
  }
  tick(b:TestBike,loose:boolean,leak:boolean,play:boolean){
    const now=performance.now(),d=this.back?b.s.rearDamper:b.s.frontDamper;
    const duration=this.spring?90+720*Math.pow(d.rebound/100,1.85):158;
    const k=this.release?limit((now-this.release)/duration,0,1):0;
    const amount=this.release?this.load*(1-k)*(1-k):this.amount;
    const force=Math.abs(amount),dt=limit((now-this.prior)/1000,0,.05);
    const elapsed=this.start?(now-this.start)/1000:0;
    this.prior=now;
    const spring=this.spring&&force?pressTravel(b,this.back,force):0;
    const brake=this.key==="brake"?force:0;
    const holding=brake*(leak?1-.85*limit(elapsed/1.25,0,1):1);
    const rock=this.key==="head"?force:0;
    b.stackPlay=this.key==="stack"?stackStroke(loose,amount):0;
    b.probe(dt,0,0,brake,this.back?0:spring+rock*(play?12:4),this.back?spring:0,rock?1:0);
    const label=this.spring?(this.back?"后轮 ":"前叉 ")+spring.toFixed(1)+" mm":
      this.key==="brake"?"阻力 "+Math.round(holding*100)+"%":
      this.key==="head"?(play?"碗口有相对位移":"对照头管"):(loose?"窜动 "+(b.stackPlay/mm(1)).toFixed(2)+" mm":"对照轴肩");
    return {label,progress:force,complete:k===1,record:!this.cancelled&&this.peak>=.48};
  }
}

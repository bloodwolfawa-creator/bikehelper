import { Vector3, type Camera } from "three";
import { isRoad,roadRim,roadWidth,roadBar } from "../data/road";
import type { RideTune } from "../rideTuning";
import { clamp, defaults, type Setup, type Frame } from "./physics";

export type Slots=Record<string,string>;
export type Fault="trim"|"disc"|"hub"|"arm"|"rim";
export const cases:{text:string;keys:Fault[]}[]=[
  {text:"上坡用力踩，有时突然咔一下，脚下也会一空。",keys:["trim"]},
  {text:"松脚滑行时每转一圈都有擦声，感觉滑不远。",keys:["disc"]},
  {text:"起步发力会踩空，换到其他挡位也一样。",keys:["hub"]},
  {text:"脚下周期性敲击，后面还有擦声，停踩只消失一种。",keys:["arm","disc"]},
  {text:"从车后看轮圈晃，踩踏时还偶尔跳一下。",keys:["rim","trim"]},
];
export const repairs={
  trim:{label:"后拨微调",unit:"圈",range:2,step:.1,offset:1.5,tol:.22,focus:"链路"},
  disc:{label:"卡钳横移",unit:"mm",range:.6,step:.05,offset:.55,tol:.08,focus:"后轮"},
  hub:{label:"棘爪啮合补偿",unit:"%",range:100,step:5,offset:-85,tol:8,focus:"后轮"},
  arm:{label:"左曲柄贴合补偿",unit:"%",range:100,step:5,offset:-70,tol:8,focus:"链路"},
  rim:{label:"左侧辐条帽",unit:"圈",range:2,step:.1,offset:1.5,tol:.25,focus:"后轮"},
};
export const faults=Object.keys(repairs) as Fault[];
export const noChanges={trim:0,disc:0,hub:0,arm:0,rim:0};
export type Corrections=typeof noChanges;
export function inspectCase(id:number,c:Corrections){
  const diff=(k:Fault)=>c[k]+(cases[id].keys.includes(k)?repairs[k].offset:0);
  const bad=faults.filter(k=>Math.abs(diff(k))>repairs[k].tol);
  const offset=(k:Fault)=>bad.includes(k)?diff(k):0;
  const tune:RideTune={
    drivetrain_shift:{barrelTurns:clamp(offset("trim"),-2,2)},
    hydraulic_disc:{caliperOffset:clamp(offset("disc"),-.6,.6)},
    rear_hub_freehub:{pawlSlip:Math.min(1,Math.abs(offset("hub"))/100)},
    bottom_bracket_crank:{bb_preload:Math.max(0,1-Math.abs(offset("arm"))/100)},
    wheel_truing:{leftNippleTurns:clamp(offset("rim"),-2,2),lateralRunout:0,radialRunout:0},
  };
  return {tune,bad};
}
export function configure(slots:Slots,tune:RideTune){
  const road=isRoad(slots),soft=slots["slot.rear_frame"]==="full_sus_horst_29";
  const wheel=slots["slot.wheelset"];
  const s:Setup={...defaults,soft,road,coil:slots["slot.fork"].includes("coil"),rigid:slots["slot.fork"].includes("rigid"),
    frontDamper:{...defaults.frontDamper},rearDamper:{...defaults.rearDamper},
    mass:road?8.1:soft?14.2:12.4,pressure:road?4.7:1.9,route:road?"plain":"bumps",
    tyreRadius:road?.311+roadWidth(slots)/1000:wheel.includes("275")?.350:.366,
    rim:road?roadRim(slots):30,width:road?roadWidth(slots):58,bar:road?roadBar(slots):740,
    area:road?.34:.46,ring:road?50:32,cog:road?21:24};
  return tuneSetup(s,tune);
}
export function tuneSetup(s:Setup,tune:RideTune){
  const shift=tune.drivetrain_shift,disc=tune.hydraulic_disc,crank=tune.bottom_bracket_crank,
    rim=tune.wheel_truing,head=tune.headset_threadless,fork=tune.air_suspension_fork;
  const z=(x=0)=>clamp(Math.abs(x),0,1);
  const gap=shift?.bGapMm??9;
  s.index=z(Math.max(Math.abs(shift?.barrelTurns??0)/1.5,6-gap,gap-12));
  s.rub=clamp((Math.abs(disc?.caliperOffset??0)-.1)/.44,0,1);
  s.brakeLoss=disc?.bleedPortOpen?.72:0;
  s.loose=z(1-(crank?.bb_preload??1));
  s.runout=z((rim?.leftNippleTurns??0)-(rim?.rightNippleTurns??0))||z(rim?.lateralRunout)||z(rim?.radialRunout)||z(rim?.brokenSpoke);
  s.head=head?z(((head.effectivePreload??.5)-.5)*2):0;
  s.slip=z(tune.rear_hub_freehub?.pawlSlip);
  if(fork){s.frontDamper.locked=!!fork.lockout;s.frontDamper.rebound=fork._slow?96:44}
  return s;
}

// World-space positions in model units, sampled at the listener's camera.
// Short synthesised transients follow mechanical phases, never a wall clock.
export class Sound {
  private audio?:AudioContext;
  private last?:Frame;
  private channel?:GainNode;
  enabled=false;
  async toggle(){
    if(!window.AudioContext)return;
    const ctx=this.audio??=new AudioContext();
    if(!this.channel){this.channel=ctx.createGain();this.channel.connect(ctx.destination)}
    if(!this.enabled)await ctx.resume();
    this.enabled=!this.enabled;
    this.channel.gain.setTargetAtTime(this.enabled?.54:0,ctx.currentTime,.005);
    this.last=undefined;
  }
  sample(f:Frame,s:Setup,camera:Camera){
    const ctx=this.audio;
    if(!ctx||!this.enabled)return;
    const last=this.last;
    this.last={...f};
    if(!last||last.t>=f.t)return;
    const pulse=(x:number,y:number,hz:number,volume:number,duration=.045,wave:OscillatorType="triangle")=>{
      const point=new Vector3(x,y,0).applyMatrix4(camera.matrixWorldInverse);
      const p=ctx.createPanner(),gain=ctx.createGain(),tone=ctx.createOscillator();
      p.panningModel="equalpower";p.refDistance=2.4;p.rolloffFactor=.48;
      p.positionX.value=point.x*3;p.positionY.value=point.y;p.positionZ.value=point.z;
      tone.type=wave;tone.frequency.value=hz;
      const t=ctx.currentTime;
      gain.gain.setValueAtTime(volume,t);gain.gain.exponentialRampToValueAtTime(.0001,t+duration);
      tone.connect(gain).connect(p).connect(this.channel!);
      tone.start(t);tone.stop(t+duration);
    };
    const edge=(a:number,b:number,n=1)=>Math.floor(a*n)!==Math.floor(b*n);
    const spin=-f.rearAngle/(2*Math.PI),prev=-last.rearAngle/(2*Math.PI);
    if(!f.rpm&&edge(spin,prev,20))pulse(-1.35,.88,2700,.049,.016);
    if(f.rpm&&edge(f.turns,last.turns,4))pulse(-.3,.71,510,.019,.035);
    if(s.rub&&edge(spin,prev))pulse(-1.28,.88,1240,.17*s.rub,.21,"sawtooth");
    if(s.runout&&edge(spin,prev))pulse(-1.58,.25,335,.24*s.runout,.11);
    if(s.loose&&edge(f.turns,last.turns))pulse(-.3,.71,164,.5*s.loose,.12,"square");
    if((f.slipping&&!last.slipping)||f.cog!==last.cog||f.ring!==last.ring)pulse(-1.35,.68,830,.36,.085,"square");
    if(f.skid&&!last.skid)pulse(1.32,.2,850,.16,.22,"sawtooth");
    if(f.impact&&!last.impact)pulse(f.front>59?1.2:-1.35,.75,90,.5,.16);
    if(s.head>.55&&Math.abs(f.u)>.25&&Math.abs(last.u)<=.25)pulse(.78,2,225,.26);
  }
  dispose(){void this.audio?.close()}
}

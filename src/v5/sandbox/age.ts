import {clamp,type Frame,type Setup} from "../physics";
import type {State,World} from "./state";
import {sides,type Side} from "./kit";
import {ambient,brakeFade,reservoir,resistance,slipAt,thickness,unit,wearGap,type Wear} from "./life";

// The road solver and accelerated distance runs debit the very same parts.
// Loads are N, work J, distance m, time s and temperature degrees C.
export type AxleWork={force:number;heat:number;skid:number};
export type Exposure={
  seconds:number;distance:number;work:number;wet:boolean;grit:boolean;
  gear:number;inner:number;front:AxleWork;rear:AxleWork;
};
export const cleanExposure=():Exposure=>({
  seconds:0,distance:0,work:0,wet:false,grit:false,gear:0,inner:0,
  front:{force:0,heat:0,skid:0},rear:{force:0,heat:0,skid:0},
});
export function deposit(c:Wear){
  const oil=Math.max(c.padOil,c.rotorOil);
  if(oil>0){
    c.padOil=Math.max(c.padOil,c.rotorOil*.91);
    c.rotorOil=Math.max(c.rotorOil,c.padOil*.41);
  }
}
// Rotor, pads and exposed carrier are one heat capacity. Exact solution
// for constant work rate during a segment, including cooling at rest.
export function heatRotor(c:Wear,work:number,dt:number,speed:number,large:boolean,wet:boolean){
  if(dt<=0)return;
  const capacity=(large?109:82)*(.35+.65*c.rotor/1.8);
  const conductance=(large?1.13:1)*(.82+.66*Math.sqrt(speed))*(wet?1.55:1);
  const k=conductance*dt/capacity;
  const value=(c.temperature-ambient)*Math.exp(-k)+(work/capacity)*(-Math.expm1(-k)/k);
  c.temperature=clamp(ambient+value,ambient,700);
  c.heatMark=Math.max(c.heatMark,unit((c.temperature-260)/130));
}
function roll(w:World,s:State,x:Exposure,side:Side,km:number,speed:number){
  const a=x[side],e=s[side],c=s.life[side],dt=x.seconds;
  const heavy=side==="rear",wet=+x.wet,grit=+x.grit;
  const brakeWork=a.heat;
  const heat=c.temperature;
  heatRotor(c,brakeWork,dt,speed,w.d.width>38,x.wet);
  if(brakeWork>0){
    deposit(c);
    // Work, rather than lever time, removes material. The fixed pad of
    // a cable caliper and misaligned faces need not wear symmetrically.
    const scrub=(1+.86*wet+1.4*grit*wet+.003*Math.max(0,(heat+c.temperature)*.5-165));
    const bevel=clamp(.15*e.offset+.13*e.tilt+(w.build.mechanical?.10:0),-.53,.53);
    const erosion=brakeWork*scrub/7.7e6;
    c.inboard=Math.max(0,c.inboard-erosion*(1+bevel));
    c.outboard=Math.max(0,c.outboard-erosion*(1-bevel));
    c.rotor=Math.max(0,c.rotor-brakeWork*scrub*(thickness(c)<=.03?9:1)/1.85e8);
    if(!w.build.mechanical)c.takeup=Math.max(c.takeup,wearGap(c));
  }
  if(km>0){
    const load=clamp(a.force/420,0,3);
    const low=unit(1-e.bar/((w.d.bars==="drop"?136:105)/w.d.width));
    c.tread=unit(c.tread-(km*(1+.79*grit+1.78*low*low)*load*(heavy?1.22:.83)+a.skid*.095)/5000);
    // Casing wear and air loss remain distinct; a slow puncture in a
    // good tyre need not ruin its carcass. Pressure decays exponentially.
    if(c.tread<=0)c.tear=unit(c.tear+km/55);
    if(c.tear>.55)e.leak=Math.max(e.leak,.14);
    const bearingLoad=km*(1+1.6*grit+1.35*wet+5*(1-c.grease))*load**1.48/36000;
    c.bearingL=unit(c.bearingL+bearingLoad);
    c.bearingR=unit(c.bearingR+bearingLoad*(heavy?1.21:1.02));
    c.grease=unit(c.grease-km*(1+grit+2*wet)/12000);
    if(w.build.mechanical)c.cable=unit(c.cable+km*(1+wet+grit)/15400);
    if(heavy?w.d.suspension==="full":w.d.suspension!=="rigid")
      c.seal=unit(c.seal+dt*(1+1.63*grit+wet)/1.08e6);
  }
  if(w.build.sealed){
    // Small punctures can seal as liquid is carried around the casing.
    if(c.latex>6&&e.leak>0&&e.leak<.35&&c.tear<.3&&x.distance>0){
      const last=e.leak;
      e.leak=Math.max(0,last-x.distance*.006);
      c.latex=Math.max(0,c.latex-(last-e.leak)*19);
    }
    // Storage time and active mileage both dry the simulated sealant.
    c.latex=Math.max(0,c.latex-reservoir(w.d.width)*(dt/(150*86400)+km/2900));
  }
  if(e.bar>0)e.bar=Math.max(0,e.bar*Math.exp(-dt*(e.leak/68+1/11.4e6)));
}
export function accrue(w:World,s:State,x:Exposure){
  const l=s.life,t=x.seconds,km=x.distance*.001;
  if(!(t>0)||!(km>=0))return;
  const v=x.distance/t;
  l.seconds=Math.min(1e11,l.seconds+t);
  l.km=Math.min(1e8,l.km+km);
  if(x.grit)l.gritKm=Math.min(l.km,l.gritKm+km);
  if(x.wet)l.wetKm=Math.min(l.km,l.wetKm+km);
  for(const side of sides)roll(w,s,x,side,km,v);
  if(km<=0)return;
  const muck=1+1.9*+x.grit+1.3*+x.wet;
  l.dirt=unit(1-(1-l.dirt)*Math.exp(-km*muck/600));
  l.film=unit(l.film-km*(1+1.26*+x.grit+2.77*+x.wet)/400);
  if(w.d.cogs.length>1)l.cable=unit(l.cable+km*muck/11000);
  const steer=km*muck*(1+Math.max(0,s.head-1.35))/30000;
  l.upperRace=unit(l.upperRace+steer*.68);l.lowerRace=unit(l.lowerRace+steer);
  if(x.work<=0)return;
  const gear=clamp(Math.round(x.gear),0,l.sprockets.length-1),ring=Number(l.rings.length>1&&x.inner>.5);
  const cycles=x.work/28500;
  const dry=1+1.56*(1-l.film)**2+1.36*l.dirt+.45*+x.grit;
  const pitchPenalty=1+5*unit((l.stretch-.36)/.66);
  const line=l.sprockets.length===1?0:Math.abs(gear/(l.sprockets.length-1)-(l.rings.length>1?ring:.5));
  l.stretch=Math.min(3,l.stretch+cycles*dry*(1+.28*line)/6200);
  l.sprockets[gear]=unit(l.sprockets[gear]+cycles*dry*pitchPenalty*clamp(21/w.d.cogs[gear],.48,1.7)/4450);
  l.rings[ring]=unit(l.rings[ring]+cycles*dry*pitchPenalty/27700);
  l.driver=unit(l.driver+cycles*(1+.48*+x.grit)/42800);
  l.leftCup=unit(l.leftCup+cycles*muck/33400);
  l.rightCup=unit(l.rightCup+cycles*muck/31000);
}

// Changes which affect an instantaneous force are kept separate from
// permanent assembly faults. Re-reading must not compound the same loss.
export function refreshWear(a:Setup,s:State,gear:number,inner:number){
  const p=a.wear;
  if(!p)return;
  const l=s.life;
  p.sealF=l.front.seal;p.sealR=l.rear.seal;
  const effective=(side:Side,base:number)=>1-(1-base)*(1-brakeFade(l[side],p.cable));
  a.frontLoss=effective("front",p.front);
  a.rearLoss=effective("rear",p.rear);
  const grip=(c:Wear)=>1-c.tear*.26-unit((.55-c.tread)/.55)*(a.wet?.45:a.route==="gravel"?.37:.09);
  p.gripF=grip(l.front);p.gripR=grip(l.rear);
  p.drag=3.5*(resistance(l.front)+resistance(l.rear))+.8*(l.rightCup+l.leftCup);
  p.loss=.048*(1-l.film)**2+.061*l.dirt+.021*l.stretch+.038*(l.rightCup+l.leftCup);
  p.skip=slipAt(l,Math.round(gear),inner);
  a.pressure=Math.max(.1,s.rear.bar);a.frontPressure=Math.max(.1,s.front.bar);
}

// Measured brake forces are resolved by axle after weight transfer. A
// locked wheel scrubs the tyre, it cannot keep feeding energy to a stopped
// rotor. Bearing drag and rubbing discs are accounted for separately.
export class RoadWear{
  private readonly x=cleanExposure();
  halted="";
  constructor(private w:World,private s:State){}
  run(a:Setup,f:Frame,t:number,dx:number,j:number,gear:number,inner:number){
    if(!a.wear)return;
    const x=this.x;
    x.gear=gear;x.inner=inner;x.wet=a.wet;x.grit=a.route==="gravel"||a.route==="bumps";
    x.seconds=t;x.distance=dx;x.work=j;
    x.front.force=f.frontLoad;x.rear.force=f.rearLoad;
    x.front.skid=f.lockF?dx:0;x.rear.skid=f.lockR?dx:0;
    x.front.heat=f.lockF?0:(f.frontBrake+a.wear.rubF*23)*dx;
    x.rear.heat=f.lockR?0:(f.rearBrake+a.wear.rubR*23)*dx;
    accrue(this.w,this.s,x);
    refreshWear(a,this.s,gear,inner);
    for(const side of sides)if(this.s[side].bar<.23){
      this.halted=(side==="front"?"前":"后")+"轮失压，无法继续支承";return;
    }
  }
}

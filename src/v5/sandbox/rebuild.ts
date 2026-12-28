import type {RideTune} from "../../rideTuning";
import {clamp} from "../physics";
import {seatSpec} from "../design/seat";
import {sides} from "./kit";
import {fresh,interchangeable,type World,type State} from "./state";

const same=(a:number[],b:number[])=>a.length===b.length&&a.every((n,i)=>n===b[i]);

// Convert an existing calibration to editable faults once. Repeatedly
// adding the old test-rig penalties on top of the new contacts would
// leave a brake rubbing even after its pads were perfectly centred.
export function initialBuild(w:World,gear:number,tune:RideTune){
  const s=fresh(w,gear),shift=tune.drivetrain_shift,disc=tune.hydraulic_disc;
  const value=(x:number,max:number)=>Number.isFinite(x)?clamp(x,-max,max):0;
  if(shift&&w.d.cogs.length>1){
    s.index=value(shift.barrelTurns??0,6);
    s.gap=value(((shift.bGapMm??9)-9)/1.75,6);
  }
  if(disc&&!w.build.mechanical){
    s.front.offset=value(disc.caliperOffset??0,2);
    if(disc.bleedPortOpen)s.front.air=.72;
  }
  if(w.base.head>0){
    s.head=clamp(2*(tune.headset_threadless?.effectivePreload??.5),0,4);
    s.threads.capBolt=s.head*.17;
  }
  if(w.base.loose>0){s.bbDraw=1-w.base.loose;s.threads.preload=s.bbDraw*.17}
  if(w.base.runout>0){
    const run=tune.wheel_truing;
    s.rear.spokes[1]=run?.brokenSpoke?-4:value((run?.leftNippleTurns??0)-(run?.rightNippleTurns??0)||w.base.runout*1.62,4);
  }
  if(w.base.slip>0)s.life.driver=.57+w.base.slip*.42;
  return s;
}

// Carry the physical history of retained parts. Replacing the brake
// system cannot install a loose axle, mend a puncture or reset mileage.
export function refit(before:World,w:World,state:State,gear:number,changed=new Set<string>()){
  const s=structuredClone(state),l=s.life,d=w.d,stock=fresh(w,gear);
  const replaced=new Set<string>(),renew=(pattern:RegExp)=>{
    for(const id of before.parts.keys())if(pattern.test(id))replaced.add(id);
  };
  const cassette=!same(d.cogs,before.d.cogs)||changed.has("slot.drivetrain_rear");
  const crank=!same(w.rings,before.rings)||changed.has("slot.drivetrain_front");
  if(before.d.bars!==d.bars){
    s.wrap=[1,1];s.hood=[false,false];
    renew(/(Grip|Plug|Band|Hood|Lever)(Bolt)?$/);
  }
  s.drop=Math.min(s.drop,seatSpec(d,w.build.dropper).stroke);
  if(d.links!==before.d.links||d.cogs.length!==before.d.cogs.length){
    l.stretch=0;l.film=.94;l.dirt=0;l.cycles=0;
    if(changed.has("slot.drivetrain_rear")){
      renew(/^(chain|quickLink)$/);
      s.open=s.staged=s.cut=s.unshipped=false;
    }
  }
  l.rings=w.rings.map(n=>l.rings[before.rings.indexOf(n)]??0);
  l.sprockets=d.cogs.map(n=>l.sprockets[before.d.cogs.indexOf(n)]??0);
  if(changed.has("slot.drivetrain_rear")){
    l.sprockets=stock.life.sprockets;l.cable=0;
    s.low=s.high=s.gap=s.index=0;
    s.lines.shiftCable=stock.lines.shiftCable;
    renew(/^(derailleur|cage|clamp|mountBolt|innerPlate|shifter|triggerBolt|shiftCable|lowerBolt|upperBolt|upperPulley|lowerPulley)$/);
  }
  if(changed.has("slot.drivetrain_front")){
    l.rings=stock.life.rings;s.fdHigh=s.fdLow=0;s.tab=true;s.bbDraw=1;
    s.lines.fdCable=stock.lines.fdCable;
    renew(/^(crank|leftArm|chainring|innerRing|armPinch\d|ringBolt\d|safetyPlate|preload|fd.*|leftShift|leftTriggerBolt)$/);
  }
  if(crank||w.rings.length===1){s.inner=stock.inner;s.small=stock.small}
  if(cassette){
    s.stack=w.outer.slice();
    s.gear=s.aim=s.guide=gear;s.whip=false;
    for(const k of [...before.outer,"cassette","lockring"])replaced.add(k);
  }
  if(changed.has("slot.wheelset")){
    renew(/^(front|rear)(Tyre|Tube|Spoke.*|Rim|Valve|Wheel|Nipple.*|End[LR]|Hub|Nut|Axle|Cone[LR]|Spindle|Bearing[LR])$|^driver$/);
    l.driver=0;
    for(const side of sides){
      const a=s[side],b=stock[side],u=l[side],v=stock.life[side];
      for(const key of ["leak","bar","seat","wheel","nut"] as const)a[key]=b[key];
      a.qr=true;a.spokes=b.spokes;
      for(const key of ["bearingL","bearingR","tread","tear","patches","latex","grease","seal"] as const)u[key]=v[key];
    }
  }
  if(changed.has("slot.brakes")){
    renew(/^(front|rear)(Lever.*|Caliper.*|Hose|Union|Block|Pad.*|Inboard|Outboard)$/);
    s.lines.frontHose=stock.lines.frontHose;s.lines.rearHose=stock.lines.rearHose;
    for(const side of sides){
      const a=s[side],u=l[side],v=stock.life[side];
      a.fixed=a.tilt=a.offset=a.travel=a.air=0;a.block=a.funnel=false;
      for(const key of ["inboard","outboard","cable","padOil","takeup","heatMark"] as const)u[key]=v[key];
    }
  }
  if(changed.has("slot.fork")){
    renew(/^(fork.*|lowers|airValve|leftFoot|rightFoot)$/);
    const {gas,locked,rebound,preload}=stock.front;
    Object.assign(s.front,{gas,locked,rebound,preload});
  }
  if(changed.has("slot.seatpost")){
    renew(/^(post|saddle.*Bolt|upperCradle|lowerCradle|jaw[LR]|drop.*|remoteBolt|postAdapter.*)$/);
    s.drop=s.post=s.pitch=s.slide=0;
  }
  for(const p of before.parts.values()){
    if(p.mount&&before.build.kit?.parts[p.mount]!==w.build.kit?.parts[p.mount])replaced.add(p.id);
  }
  if(d.spokes!==before.d.spokes)for(const side of sides)
    s[side].spokes=Array.from({length:d.spokes},(_,i)=>s[side].spokes[i]??0);
  const retired=(id:string)=>!w.bolts.has(id)||replaced.has(id);
  for(const map of [l.bolts,l.holes,s.threads])for(const id of Object.keys(map))if(retired(id))delete map[id];
  l.bin=l.bin.filter(part=>w.parts.has(part.id)&&!replaced.has(part.id));
  for(const k of Object.keys(s.exchange))if(retired(k)||retired(s.exchange[k])||
    !interchangeable(w.bolts.get(k),w.bolts.get(s.exchange[k]))){
    s.exchange={};break;
  }
  for(const k of Object.keys(s.tray))if(!w.parts.has(k)||replaced.has(k))delete s.tray[k];
  return s;
}

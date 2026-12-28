import {clamp} from "../physics";

// The drawing is enlarged. A drawing unit spans 0.24 mm on this example
// carrier. Positive travel below is clockwise as seen from the drive side.
export const freewheel={count:24,pitch:Math.PI/12,pivot:54,arm:29,low:68.4,high:74.3,land:.12,mm:.24};
const {pitch,pivot,arm,low,high,land,mm}=freewheel;
export const leafOutline:[number,number][]=[[4,-3.82],[11,-2.96],[23,-1.17],[29,0],[25,2.8],[18,4.1],[12,3.8],[7,4.2],[4,3.82]];
export function lift(r:number){
  return Math.acos(clamp((r*r-pivot*pivot-arm*arm)/(2*pivot*arm),-1,1));
}
const lead=(r:number)=>Math.asin(arm*Math.sin(lift(r))/r);
const down=lead(low),crest=lead(high);
export const lockedPhase=crest;
export const rampRadius=(fraction:number)=>low+(high-low)*clamp((fraction-land)/(1-land),0,1);

// Solve r = R(azimuth of pawl tip). The tooth on which the tip rests
// changes only after the tip clears the low land, not once per integer
// increment in the carrier angle. A short recovery interval models the
// unloaded leaf spring after it passes the edge.
export function pawlAt(phase:number,reach=high,fromLock=false){
  const u=(down-phase)/pitch;
  let x=u-Math.floor(u);
  if(fromLock&&u>-1+1e-10)x=u+1;
  else if(Math.min(x,1-x)<1e-10)x=0;
  const recover=clamp((1-x)/.12,0,1);
  const cap=fromLock&&u>-1+1e-10?reach:low+(reach-low)*Math.sin(recover*Math.PI/2);
  let a=low,b=cap;
  const q=(r:number)=>x+(lead(r)-down)/pitch;
  if(rampRadius(q(b))>=b)return b;
  for(let i=0;i<25;i++){
    const r=(a+b)*.5;
    if(r<rampRadius(q(r)))a=r;else b=r;
  }
  return a;
}
export function freeContact(t:number,torque:number,wear:number,pedalling:boolean){
  const drive=pedalling&&torque>0;
  const damage=clamp(wear*.01,0,1);
  const capacity=136*(1-damage)**1.45;
  const slip=drive&&torque>capacity;
  const limit=high-5.7*damage;
  const driver=drive?-t*(slip?3*pitch:.52):0;
  const hub=(drive?(slip?0:driver):-6*t*pitch)-lead(limit);
  const phase=driver-hub;
  const radius=slip?low-.65:drive?limit:pawlAt(phase,limit,true);
  const angle=lift(radius),azimuth=lead(radius);
  const transmitted=drive&&!slip?torque:0;
  const leverMM=radius*mm;
  const tangential=transmitted*1000/(3*leverMM);
  return {radius,angle,azimuth,driver,hub,phase,drive,slip,capacity,transmitted,leverMM,tangential,tooth:pitch,pivot,blade:arm,
    liftDeg:(lift(low)-angle)*180/Math.PI};
}

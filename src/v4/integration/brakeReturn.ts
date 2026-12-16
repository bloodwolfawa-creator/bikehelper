import {advanceAxis,initialAxis,type Side} from "../../motion/brake/state";

// Only the uncommanded return travels between canvases of one vehicle.
// Never keep a request, wheel phase, mesh, or a reference to the old scene.
type Slots = Readonly<Record<string,string>>;
type Release = {at:number; pull:number; wheel:string; brake:string; support:string};
export type Returns = Partial<Record<Side,Release>>;
export const sides = ["front","rear"] as const;

export function support(slots:Slots, side:Side){
  return slots[side==="front"?"slot.fork":"slot.rear_frame"];
}

export function released(slots:Slots,side:Side,pull:number,at:number):Release{
  return {at,pull,wheel:slots["slot.wheelset"],brake:slots["slot.brakes"],support:support(slots,side)};
}

// Once replaced, a part cannot regain its old stroke on an A -> B -> A trip.
export function discardReplaced(returns:Returns,slots:Slots){
  for(const side of sides){
    const r=returns[side];
    if(r && (r.wheel!==slots["slot.wheelset"] || r.brake!==slots["slot.brakes"] ||
      r.support!==support(slots,side)))delete returns[side];
  }
}

export function remaining(r:Release,now:number){
  // Reuse the display solver's threshold and step horizon. Only read pull.
  // A long absence ends the loop as soon as the solver reaches exact zero.
  if(!Number.isFinite(now-r.at) || now<r.at || !(r.pull>0 && r.pull<=1))return 0;
  let axis={...initialAxis(),pull:r.pull};
  for(let left=(now-r.at)/1000; left>0 && axis.pull>0; left-=.1){
    axis=advanceAxis(axis,{dt:Math.min(left,.1),pressure:0,pause:false,source:{kind:"coast"}}).state;
  }
  return axis.pull;
}

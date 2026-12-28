import {clamp,type Setup} from "../physics";

export type Screws={high:number;low:number;fdHigh:number;fdLow:number;gap:number;index:number;hanger:number};
// Counts are cassette indices, small sprocket first. A fractional amount
// of lost stroke first misaligns a pulley, then rules out an entire cog.
export function limits(q:Screws,last:number){
  const min=clamp(Math.floor(q.high/1.25),0,last),max=clamp(last-Math.floor(Math.max(0,q.low)/1.25),min,last);
  return {min,max,outer:q.fdHigh<=2.1,inner:q.fdLow<=2.1};
}
export function alignment(q:Screws,last:number,gear:number){
  if(!last)return 0;
  const atH=clamp(1-gear,0,1),atL=clamp(gear-last+1,0,1);
  // An inclined hanger changes the lateral error as the parallelogram
  // translates. The barrel contributes a common offset at every cog.
  return q.index*.69+q.hanger*(.62+.76*gear/last)+Math.max(q.high,0)*atH-Math.max(q.low,0)*atL;
}
export type Selector=ReturnType<typeof limits>&Screws&{
  last:number;double:boolean;slack:number;misplaced:number;broken:boolean;friction:number;
};
export function signal(q:Selector,gear:number,inner:number){
  const scrape=q.double?Math.abs(inner>.5?q.fdLow:q.fdHigh):0;
  const e=q.last?Math.abs(alignment(q,q.last,gear))+Math.abs(q.gap)*.19+scrape*.39+(q.broken?3:0):0;
  return {scrape,index:clamp(e/2.5+q.slack*.19+q.misplaced*.45+(q.last?q.friction*.64:0),0,1),
    slip:clamp(q.slack*.45+q.misplaced*.52+Math.max(0,e-1.3)*.74,0,1)};
}
export function rearTarget(a:Setup,k:number,last:number){
  return clamp(a.canShiftRear===false?0:k,a.selector?.min??0,a.selector?.max??last);
}
export function frontTarget(a:Setup,target:number,position:number){
  if(a.ringSet?.length!==2)return 0;
  const moving=a.canShiftFront===false?1:target;
  const q=a.selector;
  if(!q)return moving;
  if(!q.inner&&!q.outer)return +!!(position>.5);
  return !q.inner?0:!q.outer?1:moving;
}

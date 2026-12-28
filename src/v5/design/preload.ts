// Integrated IS42 / IS52. All axial stations measured up from the top
// face of the head tube in mm. The two rings face opposite directions.
export const headFit={
  upper:{bore:15.25,od:20.9,depth:6.5,angle:36,ball:1.42,count:24},
  lower:{bore:20,od:25.9,depth:7,angle:45,ball:1.55,count:30},
  cap:64,steerer:61,spacers:[10,10,5.5],cover:6.5,clamp:32,reach:25
};
export function seatHeight(span:number,top:boolean){
  const spec=top?headFit.upper:headFit.lower;
  return (top?1:-1)*(.25-spec.depth/2)-(top?0:span);
}
export const drawOf=(head:number)=>Math.min(240,Math.round(60*Math.max(0,head)));
export const gapOf=(upper:number,lower:number)=>Math.round(17+24*(upper+lower));
export type HeadTest={focus?:"all"|"upper"|"lower";span:number;plug:boolean;locked:boolean;retained:number;turn:number};
export const travelOf=(test:HeadTest,takeUp:number)=>test.locked?test.retained:takeUp;
export function lockHead(test:HeadTest,takeUp:number,lock:boolean){
  if(!test.locked&&lock)test.retained=takeUp;
  test.locked=lock;
}
// Illustrative angular-contact pair. Contact angle inside the bearing is
// independent of the seat chamfers. Positive external force lifts the fork
// into the lower bearing. Contact can carry compression only.
// f(z) = n K sin(a) [z sin(a)]^(3/2), z in microns, f in newtons.
const a=40*Math.PI/180;
export function orbitRatio(top:boolean){
  const spec=top?headFit.upper:headFit.lower;
  return (1-2*spec.ball*Math.cos(a)/(spec.bore+spec.od))/2;
}
const law=(n:number)=>n*.42*Math.sin(a)**2.5;
const up=law(headFit.upper.count),lo=law(headFit.lower.count);
export function preloaded(takeUp:number,clearance:number,force=0){
  const d=takeUp-clearance,play=Math.max(-d,0);
  // The sum of the two axial approaches is set by the top cap or stem.
  // Solve the unloaded branches exactly so free play doesn't gain a
  // fictitious restoring stiffness at zero external load.
  let z=0;
  if(force>=lo*Math.max(d,0)**1.5)
    z=force===0?d/2:(force/lo)**(2/3);
  else if(force<=-up*Math.max(d,0)**1.5)
    z=d-(-force/up)**(2/3);
  else if(!force)z=d/(1+(lo/up)**(2/3));
  else{
    let low=0,high=d;
    for(let i=0;i<42;i++){
      const mid=.5*(low+high);
      if(lo*mid**1.5-up*(d-mid)**1.5<force)low=mid;else high=mid;
    }
    z=(low+high)/2;
  }
  const lower=lo*Math.max(0,z)**1.5,upper=up*Math.max(0,d-z)**1.5;
  const neutral=d<=0?d/2:d/(1+(lo/up)**(2/3));
  const preload=lo*Math.max(0,neutral)**1.5;
  return {upper,lower,play,preload,shift:z-neutral,topGap:Math.max(0,z-d),baseGap:Math.max(0,-z),
    bind:Math.max(0,(preload-770)/600)};
}

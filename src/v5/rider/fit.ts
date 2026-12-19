import { Vector3 as V } from "three";
import { AXLE_Y, BB, REAR_X, HEAD, SEAT, CROWN, mm } from "../../engine/frameDatums";

export type RiderPose = "seated" | "stand" | "descent" | "drops";
export interface RiderFit {
  visible:boolean;
  joints:boolean;
  pose:RiderPose;
  mass:number; // kg
  height:number; // anthropometry in cm
  inseam:number;
  thigh:number;
  shank:number;
  torso:number;
  arm:number;
  shoulder:number;
  frame:number; // change in seat tube length, mm
  saddle:number; // from BB along the post axis, mm
  offset:number; // positive moves the saddle towards the bars
  stem:number; // mm
  rise:number; // stem angle in degrees
  crank:number; // mm
}
export const defaultFit:RiderFit={
  visible:true,joints:false,pose:"seated",mass:70,height:175,inseam:82,
  thigh:43,shank:42,torso:56,arm:67,shoulder:40,
  frame:0,saddle:710,offset:0,stem:75,rise:23,crank:170,
};
export const bb=new V(...BB);
export const seatAxis=new V(...SEAT).sub(bb).normalize();
export const rad=Math.PI/180;
export const clamp=(x:number,l:number,h:number)=>Math.min(h,Math.max(l,x));
const cm=(x:number)=>mm(x*10);
export function saddlePoint(f:RiderFit){
  return bb.clone().addScaledVector(seatAxis,mm(f.saddle)).add(new V(mm(f.offset),0,0));
}
// V4 stem azimuth follows the steerer. Measure reach from its centre
// rather than inferring the rise from a nominal stock angle.
const stemRoot=new V(...HEAD).addScaledVector(new V(...HEAD).sub(new V(...CROWN)).normalize(),.133);
export function stemOffset(f:RiderFit){
  const a=rad*f.rise;
  return new V(stemRoot.x+mm(f.stem)*Math.cos(a)-.89,
    stemRoot.y+mm(f.stem)*Math.sin(a)-HEAD[1]-.19,0);
}
export function grip(f:RiderFit,road:boolean,side:number,width=400){
  const z=side*mm((width-400)/2);
  return !road?new V(.807,HEAD[1]+.239,side*.552):
    f.pose==="drops"?new V(.976,HEAD[1]-.079,z+side*.502):
      new V(1.097,HEAD[1]+.185,z+side*.469);
}
export function shoeAngle(phase:number) {
  // Ankle arcs through plantar flexion near the bottom of the stroke.
  return (-8+6*Math.sin(phase)-4*Math.cos(phase))*rad;
}
function articulation(start:V,end:V,a:number,b:number,normal:V) {
  const axis=end.clone().sub(start),d=Math.max(1e-6,axis.length());
  axis.divideScalar(d);
  const reachable=d<=a+b && d>=Math.abs(a-b);
  const projection=reachable?(a*a+d*d-b*b)/(2*d):d*a/(a+b);
  const radius=reachable?Math.sqrt(Math.max(0,a*a-projection*projection)):0;
  normal.addScaledVector(axis,-normal.dot(axis)).normalize();
  return {point:start.clone().addScaledVector(axis,projection).addScaledVector(normal,radius),
    gap:Math.max(0,d-a-b,Math.abs(a-b)-d)};
}
const angle=(a:V,b:V,c:V)=>a.clone().sub(b).angleTo(c.clone().sub(b))/rad;
export function skeleton(f:RiderFit,road:boolean,phase:number,grips?:V[],leftDrift?:V) {
  const stand=f.pose==="stand",back=f.pose==="descent",drops=road&&f.pose==="drops";
  const scale=f.height/175;
  const hips=saddlePoint(f).add(new V(.102,.197,0).multiplyScalar(scale));
  if(stand)hips.add(new V(.49+.035*Math.sin(phase*2),.148+.032*Math.cos(phase*2),.075*Math.cos(phase)));
  else if(back)hips.add(new V(-.255,-.019,0));
  // The ball of the foot sits on the spindle, never the heel. The upstroke
  // and downstroke solve independently and therefore mirror half a turn apart.
  const supports=[1,-1].map((side,i)=>{
    const theta=phase+i*Math.PI;
    const foot=bb.clone().add(new V(Math.cos(theta)*mm(f.crank),Math.sin(theta)*mm(f.crank),.29*side));
    if(side===-1&&leftDrift)foot.add(leftDrift);
    const shoe=shoeAngle(theta);
    const ankle=new V(-.275,.188,0).multiplyScalar(scale)
      .applyAxisAngle(new V(0,0,1),shoe).add(foot);
    const hand=grips?.[i]??grip(f,road,side).add(stemOffset(f));
    return {foot,ankle,shoe,hand,side};
  });
  const hipWidth=scale*.193,thigh=cm(f.thigh),shank=cm(f.shank);
  // A standing rider can lower the pelvis as the pedal travels away from
  // the hip. Keep the saddle datum fixed for seated fit measurements.
  if(stand){
    for(const {side,ankle} of supports){
      const d=(thigh+shank)*.978;
      const y=Math.sqrt(Math.max(0,d*d-(hips.x-ankle.x)**2-(hips.z+side*hipWidth-ankle.z)**2));
      hips.y=Math.min(hips.y,ankle.y+y);
    }
  }
  // Solve the back angle from the reach triangle to keep the hands on the
  // rotating handlebar. A small elbow reserve allows both arms to flex.
  const centre=supports[0].hand.clone().lerp(supports[1].hand,.5).sub(hips);
  const span=Math.hypot(centre.x,centre.y),torso=cm(f.torso),arm=cm(f.arm);
  const reach=arm*(drops?.784:stand?.91:back?.895:.866);
  const lean=clamp(Math.atan2(centre.y,centre.x)+Math.acos(clamp(
    (torso*torso+span*span-reach*reach)/(2*torso*span),-1,1)),12*rad,74*rad);
  const trunk=new V(Math.cos(lean),Math.sin(lean),0);
  const upper=hips.clone().addScaledVector(trunk,torso);
  const neck=upper.clone().add(new V(.112,.117,0).multiplyScalar(scale));
  const head=neck.clone().add(new V(.167,.232,0).multiplyScalar(scale));
  const eye=head.clone().add(new V(.248,.031,0).multiplyScalar(scale));
  const sides=supports.map(s=>{
    const {ankle,hand,side}=s;
    const hip=hips.clone().add(new V(0,0,hipWidth*side));
    const shoulder=upper.clone().add(new V(0,0,side*cm(f.shoulder)*.45));
    const knee=articulation(hip,ankle,thigh,shank,new V(1,.3,.083*side));
    const elbow=articulation(shoulder,hand,.482*arm,.518*arm,new V(-1,-.47,.53*side));
    return {...s,hip,shoulder,knee:knee.point,elbow:elbow.point,legGap:knee.gap,armGap:elbow.gap};
  });
  // Approximate segment fractions, normalised across both sides. Centre of
  // gravity drives the axle load calculation even when the rider is hidden.
  const cg=hips.clone().lerp(upper,.45).multiplyScalar(.504).addScaledVector(head,.08);
  for(const s of sides){
    cg.addScaledVector(s.hip.clone().lerp(s.knee,.43),.105);
    cg.addScaledVector(s.knee.clone().lerp(s.ankle,.43),.047);
    cg.addScaledVector(s.foot,.014);
    cg.addScaledVector(s.shoulder.clone().lerp(s.elbow,.45),.024);
    cg.addScaledVector(s.elbow.clone().lerp(s.hand,.54),.018);
  }
  const r=sides[0];
  const metrics={
    knee:angle(r.hip,r.knee,r.ankle), hip:angle(r.shoulder,r.hip,r.knee),
    elbow:angle(r.shoulder,r.elbow,r.hand),back:lean/rad,
    legGap:Math.max(...sides.map(s=>s.legGap))/mm(1),
    armGap:Math.max(...sides.map(s=>s.armGap))/mm(1),
    // Keep the horizon and hands in the same view. A standing rider
    // is further forward above the bars, so the gaze tilts down a bit.
    eye,lookAt:eye.clone().add(new V(3,stand?-2.84:-2.34,0)),centre:cg
  };
  return {hips,upper,neck,head,sides,metrics,scale};
}
export type Skeleton=ReturnType<typeof skeleton>;
export type RiderMetrics=Skeleton["metrics"];

// Average a full crank revolution, independent of display FPS. The
// presentation layer changes the fit object on edits, not on every pedal.
let savedKey="",saved={x:0,y:0,mass:0};
export function riderCentre(f:RiderFit,road:boolean) {
  const key=[road,f.pose,f.height,f.mass,f.saddle,f.offset,f.stem,f.rise,f.crank,
    f.thigh,f.shank,f.torso,f.shoulder,f.arm].join("/");
  if(key!==savedKey){
    const cg=new V();
    for(let i=0;i<12;i++)cg.add(skeleton(f,road,i*Math.PI/6).metrics.centre);
    cg.divideScalar(12);
    saved={x:(cg.x-REAR_X)/mm(1000),y:(cg.y-AXLE_Y)/mm(1000)+(road?.341:.36),mass:f.mass};
    savedKey=key;
  }
  return saved;
}

import type {Wheel} from "../garage/train";
import type {XYZ} from "../garage/rig";
import type {XY} from "./geometry";

// The centre of the P-knuckle is not the centre of the upper pulley.
// Coordinates are measured in the outer plate, +X from guide to tension.
export const platePin:XY=[-12,31];
export const plateDepth=22;
export const pulleyWidth=(single:boolean)=>single?2.5:1.71;
export const armLengths=(largest:number):XY=>largest>51?[78,92]:largest>34?[67,79]:[55,66];
export function cageArm(angle:number,tilt:number,single=false):XYZ{
  const [u,v]=single?[0,0]:platePin;
  const x=u*Math.cos(angle)-v*Math.sin(angle);
  return [x*Math.cos(tilt)+plateDepth*Math.sin(tilt),u*Math.sin(angle)+v*Math.cos(angle),
    plateDepth*Math.cos(tilt)-x*Math.sin(tilt)];
}
export function cageAngle(g:XY,j:XY,tilt:number){
  return Math.atan2(j[1]-g[1],(j[0]-g[0])/Math.cos(tilt));
}

// Each side of the parallelogram has an actual projected length, not
// its nominal length scaled in screen space. Project to the annulus only
// if a damaged hanger or an extreme custom build goes past a hard stop.
export function jointPose(h:XY,mount:number,G:XY,J:XY,z:number,tilt:number,largest:number){
  const [a,b]=armLengths(largest),angle=cageAngle(G,J,tilt);
  const v=cageArm(angle,tilt),dz=Math.max(-b,Math.min(b,z+v[2]-mount));
  const reach=Math.sqrt(Math.max(0,b*b-dz*dz));
  const x=G[0]+v[0]-h[0],y=G[1]+v[1]-h[1],theta=Math.atan2(y,x);
  const dist=Math.hypot(x,y),span=Math.max(Math.abs(a-reach),Math.min(dist,a+reach));
  const open=Math.acos(Math.min(1,Math.max(-1,(span*span+a*a-reach*reach)/(2*a*Math.max(1e-9,span)))));
  // The two circles intersect twice. Only the rearward branch carries
  // the B-knuckle behind the hanger, clear of the drive-side chainstay.
  const hinge:XY=[h[0]+a*Math.cos(theta-open),h[1]+a*Math.sin(theta-open)];
  const shift:XYZ=[(span-dist)*Math.cos(theta),(span-dist)*Math.sin(theta),mount+dz-z-v[2]];
  const pin:XYZ=[G[0]+v[0]+shift[0],G[1]+v[1]+shift[1],mount+dz];
  return {angle,hinge,pin,shift,v};
}

// On breaking the chain the spring rotates the plate around its own
// axle. Stop before the teeth overlap. Keep the same P-pivot even when
// the cage is tilted out of plane.
export function relaxCage(path:Wheel[],tilt:number,single:boolean){
  const [,c,g,j]=path,ct=Math.cos(tilt),st=Math.sin(tilt);
  const at=Math.atan2(j[1]-g[1],(j[0]-g[0])/ct);
  const arm=cageArm(at,tilt,single);
  const sweep=Math.max(0,Math.min(.68,at+2.91));
  const gap=Math.min(c[3]-g[3]+7,Math.hypot(g[0]-c[0],g[1]-c[1]));
  let lo=0,hi=sweep;
  // A continuous angular stop avoids jumping between discrete poses as
  // the B screw is turned or the suspension moves with an open chain.
  for(let i=0;i<14;i++){
    const q=i?(lo+hi)*.5:hi;
    const a=at-q,v=cageArm(a,tilt,single);
    const x=g[0]+arm[0]-v[0],y=g[1]+arm[1]-v[1],z=g[2]+arm[2]-v[2];
    const dx=114*Math.cos(a),lx=x+dx*ct,ly=y+114*Math.sin(a);
    if(Math.hypot(x-c[0],y-c[1])+1e-6<gap||Math.hypot(lx-c[0],ly-c[1])<gap){hi=q;continue}
    path[2]=[x,y,z,g[3]];path[3]=[lx,ly,z-dx*st,j[3]];
    lo=q;if(!i)break;
  }
}

export function mountPoint(axle:XY,swing:number):XY{
  return [axle[0]-23*Math.cos(swing)+27*Math.sin(swing),axle[1]-23*Math.sin(swing)-27*Math.cos(swing)];
}

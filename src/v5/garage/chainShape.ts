import type {XY} from "../design/geometry";
import type {XYZ} from "./rig";
import {route,type Wheel} from "./train";

// Reference dimensions for representative chains, not a compatibility
// chart. Modern multispeed links have two pressed shoulders per roller.
export function linkSize(n:number){
  const pin=n===1?8:n<=8?7.3:n===9?6.6:n===10?5.88:n===11?5.65:5.2;
  const inside=n===1?25.4/8:n<=8?25.4*3/32:25.4*11/128;
  const wall=Math.min(1.15,(pin-inside-.49)/4);
  return {pin,inside,wall,oneUse:n===1||n>=10,roller:inside-.12,inner:inside/2+wall/2,outer:inside/2+wall*1.5+.085};
}

// Forged waist and curved lands around the two pins. Coordinates in mm.
export function plateProfile():XY[]{
  const a:XY[]=[[0,2.83]];
  for(const side of [1,-1]){
    for(let k=0;k<=14;k++){
      const angle=(.69-1.38*k/14)*Math.PI;
      a.push([side*(6.35+4.02*Math.cos(angle)),side*4.02*Math.sin(angle)]);
    }
    if(side>0)a.push([0,-2.83]);
  }
  return a;
}

function length(a:XYZ,b:XYZ){return Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2])}
export function runLength(path:XYZ[]){
  let n=0;
  for(let i=1;i<path.length;i++)n+=length(path[i-1],path[i]);
  return n;
}
function drop(from:XYZ,mm:number,dir:number,minZ:number){
  const out:XYZ[]=[from];
  let [x,y,z]=from;
  // Gravity takes each free end down to the floor. Behind the wheel
  // guide the tail outboard of the casing, then fold onto the floor.
  const floor=4.4,rad=21;
  const move=(b:XYZ)=>{
    const v:[number,number,number]=[x,y,z],l=length(v,b);
    if(l<=.00001||mm<.00001)return;
    const t=Math.min(1,mm/l);
    x+=(b[0]-x)*t;y+=(b[1]-y)*t;z+=(b[2]-z)*t;
    mm-=t*l;out.push([x,y,z]);
  };
  const end=y-rad-floor;
  if(end>0){
    move([x,y-Math.min(123,end),Math.max(z,minZ)]);
    move([x,rad+floor,z]);
  }
  const r=Math.max(1,Math.min(rad,y-floor)),ox=x,oy=y;
  for(let i=1;i<=8;i++){
    const q=i*Math.PI/16;
    move([ox+dir*r*(1-Math.cos(q)),oy-r*Math.sin(q),z]);
  }
  move([x+dir*mm,y,z]);
  return out;
}

// Split on the unloaded lower run. At the two outer tangencies gravity
// fixes the incoming/outgoing directions. Preserve the count of rollers.
// The removed master pair accounts for one pitch of the closed loop.
export function brokenRun(way:Wheel[],links:number,pitch:number,width:number){
  const [x,y,z,r]=way[0],[a,b,c,h]=way[way.length-1];
  const wrap=route([[x+r,y-110,z,0],...way,[a-h,b-110,c,0]]).slice(1,-1);
  const tail=Math.max(0,(links-1)*pitch-runLength(wrap));
  const front=tail*.53;
  const head=drop(wrap[0],front,-1,0);
  const last=drop(wrap[wrap.length-1],tail-front,1,width*.5+14);
  return [...head.reverse(),...wrap.slice(1,-1),...last];
}

// A loose chain in the parts tray is laid out in two nested passes. It
// must not keep wrapping a cassette and chainring left on the bike.
export function looseChain(links:number,pitch:number,centre:XY,z:number){
  const span=(links-1)*pitch,points:XYZ[]=[];
  const count=Math.max(1,links-1),arc=3.8*Math.PI;
  const radius=span/arc;
  // Compute the angle of each step from the chord, so even on the
  // innermost turn of the spiral two pins remain exactly one pitch apart.
  let a=0,last=radius*.82;
  for(let i=0;i<=count;i++){
    const r=radius*(.82+i/count*.36);
    if(i)a+=Math.acos(Math.min(1,Math.max(-1,(last*last+r*r-pitch*pitch)/(2*last*r))));
    points.push([centre[0]+Math.cos(a)*r,centre[1]+Math.sin(a)*r,z]);
    last=r;
  }
  return points;
}

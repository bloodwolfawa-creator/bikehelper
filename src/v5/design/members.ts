import {along,ray,plus,length,forkLength,type Design,type Datums,type XY} from "./geometry";
import {axleSpec} from "./standards";
// Stations along a hydroformed or moulded member. Radii and centre
// offsets are measured in the normal and transverse planes respectively.
export type Station=[number,number,number,number?,number?];
export function contour(points:Station[],t:number){
  let k=0;
  while(k<points.length-2&&points[k+1][0]<t)k++;
  const a=points[k],b=points[k+1],f=Math.max(0,Math.min(1,(t-a[0])/(b[0]-a[0])));
  const blend=f*f*(3-2*f);
  return [1,2,3,4].map(j=>(a[j]??0)+blend*((b[j]??0)-(a[j]??0)));
}


export function beams(d:Design,g:Datums){
  const road=d.bars==="drop",endurance=road&&d.width>=36;
  const lower=road?endurance?24:25:28;
  const thick=road?endurance?21:18.8:25;
  // Leave a constant-width field for the name and for the two cage bosses.
  const diagonal:Station[]=[
    [0,27,27],[.04,road?28:31,28.5],[.12,lower+1,thick+2],
    [.21,lower,thick],[.72,lower,thick],[.91,road?25:29,road?21.6:24.5],
    [.965,road?26:29.5,23.5],[1,22,21.2]];
  const upper:Station[]=road?
    [[0,17,16],[.14,13,14],[.63,13.5,17],[.88,16,19],[1,20,22]]:
    [[0,22,17],[.2,16,15.5,-3],[.49,15,17,-2],[.82,17,19,1],[1,22,21]];
  const seat=ray(g.tube,g.seat,-32),top=ray(g.top,-g.head,21);
  const h=length(g.bb,g.down),L=length(top,seat);
  const a=along(g.bb,g.down,24/h),b=along(g.down,g.bb,21/h);
  const c=along(seat,top,13/L),e=along(top,seat,19/L);
  return {lower,thick,upper,diagonal,a,b,c,e};
}

// All drawing, bolting and payload datums use the same pair of holes.
// The 64 mm spacing is independent of tube length and frame size.
export function cageSite(d:Design,g:Datums,key:"bottle"|"reserve"){
  const down=key==="bottle",back=!down&&d.suspension==="full";
  const tilt=back?Math.PI*.72:down?g.incline:g.seat;
  const r=down?beams(d,g).lower:19;
  const reach=down?length(g.bb,g.down):d.seatTube;
  const normal=tilt+(down?1:-1)*Math.PI/2;
  const bottom=Math.min(reach-142,down?(d.suspension==="full"?Math.max(246,length(g.bb,g.mountSeat)+64):242):157);
  const root=back?plus(g.saddle,[-128,-148]):ray(g.bb,tilt,bottom),at=ray(root,normal,r+47);
  const holes=[23,87].map(u=>ray(ray(root,tilt,u),normal,r+2.9));
  return {tilt,normal,down,back,r,root,at,holes,z:back?-101:0};
}
export function blade(d:Design,g:Datums,quick:boolean,k:number){
  const span=axleSpec(d,quick,true).shoulder,{hand}=forkLength(d,g);
  const road=d.bars==="drop";
  const end=ray(g.front,Math.PI-g.head,10);
  const bow=road?7:10;
  const cross:Station[]=[[0,21,14],[.11,21.6,13.5,-2,k*3],[.38,road?18:17,11,-bow,k*5],[.67,16,10,-bow*.9,k*2],[.9,12.5,8,-2],[1,12,7]];
  return {hand,end,span,cross};
}

// Closest point on the side silhouette of the moulding, including both
// joint returns. The tube radius changes along the axis.
export function downClearance(d:Design,g:Datums,axle:XY){
  const {a,b,diagonal}=beams(d,g);
  let gap=Infinity,point=a;
  for(let i=0;i<=80;i++){
    const t=i/80,[r]=contour(diagonal,t);
    const side=ray(along(a,b,t),g.incline-Math.PI/2,r),dist=length(axle,side)-g.r;
    if(dist<gap){gap=dist;point=side}
  }
  return {gap,point};
}

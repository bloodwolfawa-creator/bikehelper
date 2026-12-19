import { AXLE_Y, BB, FRONT_X, HEAD, REAR_X, mm } from "../../engine/frameDatums";

// The Horst pivot is below and ahead of the axle. The dropout is part
// of the seatstay, so a circular path about the main pivot is incorrect.
type Point = { x: number; y: number };
export type Design = { mainMm: number; rockerMm: number };
export const stockDesign: Design = { mainMm: 0, rockerMm: 0 };
export const maxTravel = 120;
export const pivotRange = 14;
const point = (x: number, y: number): Point => ({ x, y });
const gap = (a: Point,b: Point) => Math.hypot(a.x-b.x,a.y-b.y);
const finite = (v: number, l: number, h: number) => Number.isFinite(v) ? Math.max(l, Math.min(h, v)) : 0;
export const axle = point(REAR_X, AXLE_Y), horst = point(-1.32,.84), seatStay = point(-.74,1.16);
const bb = point(BB[0], BB[1]), unit = mm(1);
// The legacy display eye was below the rocker and extended the shock
// under bump. V5 puts its mounting boss ABOVE, at the end of a bell crank.
export const movingEye = point(-.375,1.35);
const angle = Math.atan2(HEAD[1]-bb.y, HEAD[0]-bb.x);
const offset = .13 - .023*.64/Math.hypot(HEAD[0]-bb.x,HEAD[1]-bb.y);
export const tab = point(bb.x+.64*Math.cos(angle), bb.y+.64*Math.sin(angle));
export const fixedEye = point(tab.x-offset*Math.sin(angle), tab.y+offset*Math.cos(angle));
export const fullLength = gap(movingEye,fixedEye);
const stayLength = gap(horst,seatStay), chainRest = gap(bb,axle);

function rotate(p:Point,base:Point,target:Point,c:number,s:number) {
  const x=p.x-base.x, y=p.y-base.y;
  return point(target.x+x*c-y*s,target.y+y*c+x*s);
}

// A and D are frame pivots. B travels on the chainstay circle. Intersect
// circles around B and D to locate C. Follow the non-inverted branch
// continuously. Differentiate the fixed distances to recover wheel and
// shock velocities with respect to the same generalized coordinate.
function solve(A:Point,D:Point,theta:number){
  const B=rotate(horst,A,A,Math.cos(theta),Math.sin(theta));
  const dx=D.x-B.x,dy=D.y-B.y,l=Math.hypot(dx,dy),rock=gap(D,seatStay);
  const projection=(l*l+stayLength**2-rock**2)/(2*l);
  const normal=Math.sqrt(Math.max(0,stayLength**2-projection**2));
  const C=point(B.x+(dx*projection-dy*normal)/l,B.y+(dy*projection+dx*normal)/l);
  const cx=C.x-B.x,cy=C.y-B.y,dx0=seatStay.x-horst.x,dy0=seatStay.y-horst.y;
  const cosine=(cx*dx0+cy*dy0)/stayLength**2,sine=(cy*dx0-cx*dy0)/stayLength**2;
  const R=rotate(axle,horst,B,cosine,sine);
  const cdX=C.x-D.x,cdY=C.y-D.y,pcX=seatStay.x-D.x,pcY=seatStay.y-D.y;
  const rockCos=(cdX*pcX+cdY*pcY)/rock**2,rockSin=(cdY*pcX-cdX*pcY)/rock**2;
  const E=rotate(movingEye,D,D,rockCos,rockSin);
  const bx=A.y-B.y,by=B.x-A.x;
  const omega=(cx*bx+cy*by)/(cy*cdX-cx*cdY);
  const swing=(cx*(cdX*omega-by)+cy*(cdY*omega+bx))/stayLength**2;
  const rx=bx-(R.y-B.y)*swing,ry=by+(R.x-B.x)*swing;
  const length=gap(E,fixedEye);
  const ds=omega*((E.x-fixedEye.x)*(E.y-D.y)-(E.y-fixedEye.y)*(E.x-D.x))/length;
  return { B,C,E,R,rx,ry,ds,length,theta,seatAngle:Math.atan2(sine,cosine),
    rockerAngle:Math.atan2(rockSin,rockCos) };
}

export function rearPose(travelMm:number, design:Design=stockDesign, ring=32, cog=24, cogHeightMm=920) {
  const A=point(-.36,.79+mm(finite(design.mainMm,-pivotRange,pivotRange)));
  const D=point(-.30,1.20+mm(finite(design.rockerMm,-pivotRange,pivotRange)));
  const target=mm(finite(travelMm,0,maxTravel));
  let p=solve(A,D,-target/.96);
  for(let i=0;i<4;i++) {
    const error=p.R.y-axle.y-target;
    if(Math.abs(error)<1e-11)break;
    p=solve(A,D,p.theta-error/p.ry);
  }
  const {R,E}=p;
  const distance=gap(bb,R),chainGrowthMm=(distance-chainRest)/unit;
  // 1/2-inch reference drivetrain. Assume a taut top run, locked hub,
  // 29" wheel and a fixed rider COM height. Kickback is the chord-growth
  // estimate, independent of the wheel's coasting/freehub phase.
  const rearRadius=mm(12.7/(2*Math.sin(Math.PI/(finite(cog,10,52)||24))));
  const frontRadius=mm(12.7/(2*Math.sin(Math.PI/(finite(ring,22,54)||32))));
  const kickbackDeg=mm(chainGrowthMm)/frontRadius*180/Math.PI;
  const sin=(rearRadius-frontRadius)/distance,cos=Math.sqrt(1-sin*sin);
  const dx=(bb.x-R.x)/distance,dy=(bb.y-R.y)/distance;
  // Intersection of the upper chain tangent and the axle->instant-centre
  // line. Work in reciprocal distance to keep parallel lines well defined.
  const nx=sin*dx-cos*dy,ny=sin*dy+cos*dx;
  const slope=-p.rx/p.ry;
  const antiSquat=100*(FRONT_X-R.x)/mm(finite(cogHeightMm,350,1600)||920)*
    (slope+mm(360)*(nx+ny*slope)/rearRadius);
  return {
    x:R.x,y:R.y,shockMm:(fullLength-p.length)/unit,leverage:p.ry/p.ds,chainGrowthMm,kickbackDeg,antiSquat,
    main:A,rocker:D,horst:p.B,seatStay:p.C,eye:E,shockLength:p.length,
    lowerAngle:p.theta,seatAngle:p.seatAngle,rockerAngle:p.rockerAngle
  };
}

export type RearPose = ReturnType<typeof rearPose>;

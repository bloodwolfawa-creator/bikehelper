import { Matrix4, Vector3 } from "three";
import { ROAD_RINGS } from "../../data/road";
import { RD_P } from "../../engine/bike";
import { nominalLinks, pinPositions, type Sprocket } from "../../engine/chain";
import { RING_SPACING } from "../../engine/variants/drivetrainFront";
import { BB, CHAIN_PITCH as pitch, pitchRadius } from "../../engine/frameDatums";
import { routeSeats } from "../../engine/sprockets";
import { about } from "./anchors";
import { circles, lower, upper, type Profile } from "./geometry";
import { linkage } from "./linkage";
import { PULLEY, TAU } from "./solve";

const smooth = (t:number) => t*t*(3-2*t);
const clamp = (t:number) => Math.max(0, Math.min(1,t));
export const blend = (a:number,b:number,t:number) => a+(b-a)*t;

// The indicated pin number when a tooth valley is on +X. Keep angles
// unwrapped on each contact arc, including the return through the cage.
// Taking a remainder here would teleport individual links on a shift.
function contact(w:Sprocket, k:number, teeth:number, pins:[number,number][]) {
  let sum=0, count=0, first=-1, last=-1;
  for (const [i,[x,y]] of pins.entries()) {
    const dx=x-w.c[0],dy=y-w.c[1];
    if(Math.abs(Math.hypot(dx,dy)-w.r)>1e-6) continue;
    let angle=Math.atan2(dy,dx);
    if(k===0 && angle<0) angle+=TAU;
    if(k===2 && angle>0) angle-=TAU;
    sum+=i-w.dir*angle*teeth/TAU;
    if(!count) first=i;
    last=i;
    count++;
  }
  return {mark:sum/count,first,last};
}

export function stationSolver(p:Profile,guideOffset=0,bAngle=0) {
  const n=p.pins.length, base=p.cogs[0];
  const [x,y]=base.centre;
  const {guide:upperSeat,tension:lowerSeat}=p;
  const zero=circles(p.ring,base.teeth,[x,y],lowerSeat,upperSeat);
  const slack=nominalLinks(zero,pitch)-n;
  const origin=zero.map((w,k)=>contact(w,k,[base.teeth,p.ring,PULLEY,PULLEY][k],p.pins).mark);
  const cogPhase=routeSeats(zero)[0];
  function solve(ring:number,teeth:number,rearZ:number,frontZ:number,closure:number,lift?:Sprocket['lift'],front=false) {
    // A misindexed guide can sit off the cog centreline. Both cage wheels
    // follow the parallelogram while a separate rotation at P takes up slack.
    const guideZ=rearZ+guideOffset;
    const lateral = (swing:number) => {
      const pose=linkage({bAngle,swing},p.plane);
      if(p.road){
        pose.guide.set(...upperSeat,p.plane).applyMatrix4(pose.lower);
        pose.tension.set(...lowerSeat,p.plane).applyMatrix4(pose.lower);
      }
      return pose;
    };
    let swing=0;
    for(let i=0;i<5;i++) {
      const z=lateral(swing).guide.z;
      const slope=(lateral(swing+1e-6).guide.z-z)/1e-6;
      if(Math.abs(slope)<1e-6) return;
      swing-=(z-guideZ)/slope;
    }
    const joint=lateral(swing);
    if(Math.abs(joint.guide.z-guideZ)>1e-7)return;
    const cageAt=(angle:number)=>{
      const turn=about(new Vector3(...RD_P),new Matrix4().makeRotationZ(angle));
      const matrix=joint.lower.clone().multiply(turn);
      const guide=new Vector3(...upperSeat,p.plane).applyMatrix4(matrix);
      const tension=new Vector3(...lowerSeat,p.plane).applyMatrix4(matrix);
      const wheels=circles(ring,teeth,[x,y],[tension.x,tension.y],[guide.x,guide.y]);
      if(lift)wheels[front?1:0].lift=lift;
      return {wheels,error:nominalLinks(wheels,pitch)-n-closure};
    };
    let a=-2.30, b=.41;
    // The first 11T guide can lose its contact when the cage folds too
    // far forward on small cogs. Search only on the loaded branch.
    b=p.road?.37:Math.min(b,(teeth-38)*.021);
    if(cageAt(a).error<0 || cageAt(b).error>0)return;
    for(let i=0;i<26;i++){
      const mid=(a+b)/2;
      if(cageAt(mid).error>0)a=mid; else b=mid;
    }
    const angle=!lift && !guideOffset && !bAngle && closure===slack && teeth===base.teeth && ring===p.ring ? 0 : (a+b)/2;
    const {wheels,error}=cageAt(angle);
    if(Math.abs(error)>1e-5)return;
    const spans:[number,number][]=[];
    const path=pinPositions(wheels,pitch,spans);
    if(path.length!==n)return;
    const marks=wheels.map((w,k)=>contact(w,k,[teeth,ring,PULLEY,PULLEY][k],path));
    if(lift){
      const index=front?1:0;
      const [first,last]=spans[index];
      marks[index]={mark:0,first,last};
    }
    if(marks.some(m=>m.first<0))return;
    const small=clamp((p.plane-frontZ)/RING_SPACING);
    const shift=marks[1].mark-blend(origin[1],Math.round(origin[1]),small);
    const pulleyPhase=new Map([
      [lower,(marks[2].mark-origin[2]-shift)*TAU/PULLEY-angle],
      [upper,-(marks[3].mark-origin[3]-shift)*TAU/PULLEY-angle]
    ]);
    const cogAngle=(marks[0].mark-shift)*TAU/teeth-(teeth===base.teeth?cogPhase:0);
    // Route the lateral change through the two free spans. All pin axes
    // are normal to their local tangents and level on the tooth contacts.
    const plane=(i:number)=>{
      const t=i<marks[1].first ? (i-marks[0].last)/(marks[1].first-marks[0].last)
        : (marks[2].first-i)/(marks[2].first-marks[1].last);
      const setback=BB[0]-path[i][0];
      const exit=smooth(clamp((setback-.07)/.19));
      // Ease the small-ring span out toward the common plane after it
      // clears the large ring and before it reaches the side of the tyre.
      const lane=p.road?frontZ:frontZ+.0078*small*exit;
      const back=i<=marks[1].last || !guideOffset?rearZ:
        blend(guideZ,rearZ,smooth(clamp((i-marks[3].last)/(n-marks[3].last))));
      const lateral=smooth(clamp((t-.13)/.74));
      // The larger ring overhangs the return strand on the 34T. Keep
      // both runs inboard until the plates clear the full 50T outline.
      if(p.road){
        const clear=smooth(clamp((setback-.235)/.32));
        return blend(lane,back,(1-lateral)*clear);
      }
      return blend(back,lane,lateral);
    };
    const points=path.map(([x,y],i)=>new Vector3(x,y,plane(i)));
    // A coplanar chain has no lateral bend. It can use the exact planar
    // path without interpolating a normal for every roller on every frame.
    const planes=points.every(point=>point.z===p.plane)?undefined:points.map((point,i)=>{
      const tangent=points[(i+1)%n].clone().sub(points[(i+n-1)%n]).normalize();
      return {z:point.z,normal:new Vector3(0,0,1).addScaledVector(tangent,-tangent.z).normalize()};
    });
    return {ring,teeth,rearZ,guideZ,frontZ,closure,angle,joint,pulleyPhase,cogAngle,shift,
      path:{path,planes}};
  }
  type Row=NonNullable<ReturnType<typeof solve>>;
  const gears=new Map<number,Row[]>();
  for(const ring of p.road?ROAD_RINGS:p.ring===36?[36,26]:[32]){
    const rows:Row[]=[];
    for(const c of p.cogs){
      // On this cage the small/small combinations cannot tension 132 links.
      if(ring===26 && c.teeth<24)break;
      const row=solve(ring,c.teeth,c.centre[2],p.plane-(ring!==p.ring?RING_SPACING:0),
        ring===p.ring && c===base ? slack : 0);
      if(!row)break;
      rows.push(row);
    }
    if(rows.length)gears.set(ring,rows);
  }
  // A guided schematic hand-off. Lift the rollers over the taller tips
  // before traversing the gap. The intermediate radius is an unloaded
  // guide envelope, never a fractional sprocket or a replacement chain.
  function transfer(a:Row,b:Row,t:number,drift=0) {
    if(t<=0)return a;
    if(t>=1)return b;
    const side=smooth(clamp((t-.26)/.48));
    const up=smooth(clamp(t/.26)), down=smooth(clamp((t-.74)/.26));
    function over(m:number,n:number){
      if(m===n)return m;
      const r=a.ring!==b.ring?pitchRadius(p.ring)*1.05+.010:pitchRadius(Math.max(m,n))+.013;
      const crest=Math.PI/Math.asin(pitch/(2*r));
      return blend(blend(m,crest,up),n,down);
    }
    const front=a.ring!==b.ring;
    // Lift the entry first at the cassette and the exit first on a ring.
    // Longer wraps support a narrower moving hand-off zone. Once clear,
    // the whole free arc can cross the cassette before it seats in reverse.
    const n=front?(t<.5?a.ring:b.ring):(t<.5?a.teeth:b.teeth);
    const r=pitchRadius(n), crest=front?pitchRadius(p.ring)*1.05+.010:pitchRadius(Math.max(a.teeth,b.teeth))+.013;
    const u=clamp(Math.min(t,1-t)/.26);
    // Road cogs retain more wrap at the upper pulley. Let the free rollers
    // lead the lift on the small road sprockets as on a mid-size MTB cog.
    const lead=front?(n!==p.ring?.46:.72):n>=48?.77:n>=30?.69:(n>=20 || p.road)?.55:.38;
    const lift=(f:number)=>blend(r,crest,smooth(clamp((u-lead*(front?1-f:f))/(1-lead))));
    // Same cog on both ends describes a missed tooth. The cage swings
    // sideways only while the chain is above the tips, then comes back.
    const rearZ=blend(a.rearZ,b.rearZ,side)+drift*4*side*(1-side);
    const pose=solve(over(a.ring,b.ring),over(a.teeth,b.teeth),rearZ,
      blend(a.frontZ,b.frontZ,side),blend(a.closure,b.closure,side),lift,front);
    // The rear sprocket stays engaged through a front-ring change.
    // Reference the pin phase to that contact instead of the raised span.
    if(pose && front){
      const desired=blend(a.cogAngle,b.cogAngle,side);
      const change=(pose.cogAngle-desired)*a.teeth/TAU;
      pose.cogAngle=desired;
      pose.shift+=change;
      for(const [id,v] of pose.pulleyPhase)pose.pulleyPhase.set(id,v+(id===upper?1:-1)*change*TAU/PULLEY);
    }
    return pose;
  }
  return {gears,transfer};
}
export type Station=NonNullable<ReturnType<ReturnType<typeof stationSolver>["transfer"]>>;

import { Matrix4, Vector3 } from "three";
import { RD_P, GUIDE, TENSION } from "../../engine/bike";
import { CHAIN_PITCH } from "../../engine/frameDatums";
import { nominalLinks } from "../../engine/chain";
import { routeSeats, toothSeats } from "../../engine/sprockets";
import { circles, lower, upper, type Profile } from "./geometry";
import { linkage } from "./linkage";
import { about } from "./anchors";
import { route } from "./route";
import { TAU, PULLEY } from "./solve";

// Two settled positions on the 148 mm 1×11 demonstration. The four-bar
// moves the pulley plane. The cage then pivots about P to absorb slack.
// No lateral shift animation, shortened chain or replacement instance set.
export function secondPosition(p: Profile) {
  if (p.speeds!==11 || p.ring!==32 || p.pins.length!==130 || p.cogs[1].teeth!==45) return;
  const [x,y,z] = p.cogs[1].centre;
  if (Math.abs(z-p.plane-.011)>1e-7) return;
  const lateral = (swing: number) => linkage({ bAngle:0, swing },p.plane);
  let swing = 0;
  for(let i=0; i<5; ++i) {
    const value = lateral(swing).guide.z;
    const slope = (lateral(swing+1e-6).guide.z-value)/1e-6;
    if (Math.abs(slope)<1e-6) return;
    swing -= (value-z)/slope;
  }
  const joint = lateral(swing);
  if (Math.abs(joint.guide.z-z)>1e-7) return;
  const cageAt = (angle:number) => {
    const turn = about(new Vector3(...RD_P),new Matrix4().makeRotationZ(angle));
    const lower = joint.lower.clone().multiply(turn);
    const guide = new Vector3(...GUIDE,p.plane).applyMatrix4(lower);
    const tension = new Vector3(...TENSION,p.plane).applyMatrix4(lower);
    const wheels = circles(p.ring,45,[x,y],[tension.x,tension.y],[guide.x,guide.y]);
    const slack = nominalLinks(wheels,CHAIN_PITCH)-p.pins.length;
    return {pose:{...joint,lower,guide,tension},wheels,slack};
  };
  let a = -TAU/12, b = 0;
  if (cageAt(a).slack<0 || cageAt(b).slack>0) return;
  for(let i=0; i<26; ++i) {
    const mid = (a+b)/2;
    if(cageAt(mid).slack>0) a=mid; else b=mid;
  }
  const angle=(a+b)/2, {pose,wheels,slack}=cageAt(angle);
  const path=route(p,pose,p.speeds-2);
  if (!path || Math.abs(slack)>1e-6) return;

  // Keep the entry and exit tangents in each tooth plane. Ease the
  // chainline change over the two free spans, with a pin axis normal
  // to the local tangent. Short runs through the cage stay coplanar.
  if (!path.planes) return;
  const span = z-p.plane;
  for (const plane of path.planes) {
    const t = Math.min(1,Math.max(0,((plane.z-p.plane)/span-.13)/.74));
    plane.z=p.plane+span*t*t*(3-2*t);
  }
  const points=path.path.map(([x,y],i)=>new Vector3(x,y,path.planes![i].z));
  for (let i=0;i<points.length;++i) {
    const tangent=points[(i+1)%points.length].clone().sub(points[(i+points.length-1)%points.length]).normalize();
    path.planes[i].normal=new Vector3(0,0,1).addScaledVector(tangent,-tangent.z).normalize();
  }

  // Clock every loaded sprocket against the same numbered pins. The
  // front ring and the pedal angle are invariant during reseating.
  const base=toothSeats(p.ring), seats=routeSeats(wheels);
  const shift=(seats[1]-base[1])*p.ring/TAU;
  const cogAngle=seats[0]-shift*TAU/45;
  const pulleyPhase=new Map([
    [lower,seats[2]-base[2]-angle-shift*TAU/PULLEY],
    [upper,seats[3]-base[3]-angle+shift*TAU/PULLEY],
  ]);
  return {path,shift,cogAngle,angle,joint,pulleyPhase};
}

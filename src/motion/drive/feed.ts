import { Matrix4, Quaternion, Vector3 } from "three";
import { CHAIN_PITCH } from "../../engine/frameDatums";

type Table = readonly (readonly Matrix4[])[];
const centre = (m: Matrix4) => new Vector3().setFromMatrixPosition(m);
const ramp = (p: number, a: number, b: number) => Math.max(0, Math.min(1, (p-a)/(b-a)));
function ease(p: number, a: number, b: number) {
  const t = ramp(p,a,b);
  return t*t*(3-2*t);
}

// The closed chain and the rear triangle are linked. Remove one outer
// plate pair and its two pins from a free run. Feed the remaining strand
// along the same tooth path and lay it out below the frame. The circular
// layout is an exploded drawing, not a simulation of gravity or a repair.
export const releaseEnd = .30;
export function prepareFeed(rest: Table) {
  const pins = rest[3].map(centre), n = pins.length;
  const near = new Vector3(-.91,.47,.066);
  let seam = 1;
  for (let i=3; i<n; i+=2)
    if (pins[i].distanceToSquared(near)<pins[seam].distanceToSquared(near)) seam=i;
  const other = (seam+1)%n;
  const start = pins[seam];
  const along = pins[other].clone().sub(start).setZ(0).normalize();
  const normal = new Vector3(-along.y,along.x,0);
  const radius = .62;
  const local = new Quaternion().setFromRotationMatrix(rest[2][seam]).normalize();
  const flat = new Quaternion();
  const step = 2*Math.asin(CHAIN_PITCH/(2*radius));
  const gauge = [0,1].map(k=>centre(rest[k][0]).distanceTo(centre(rest[k][1]))/2);
  // Scratch space belongs to this chain and never escapes a layout call.
  const path=pins.map(p=>p.clone());
  const middle=new Vector3(),x=new Vector3(),side=new Vector3(),axis=new Vector3();
  const column=new Vector3(),at=new Vector3(),rotation=new Quaternion();
  function arc(length: number, target:Vector3) {
    const a = step*length;
    return target.copy(start).addScaledVector(along,radius*Math.sin(a))
      .addScaledVector(normal,radius*(1-Math.cos(a)));
  }
  const travel = (p:number) => (n-1)*ramp(p,.018,.258);

  // After the last link clears the gears, each roller, plate and pin
  // keeps its pose relative to the coil. Only the two loose pins and
  // their outer plates use a different vertical displacement.
  function translation(p:number){
    const lower=-.48*ease(p,.258,.278);
    const lift=ease(p,.30,.43);
    const rise=(.72-start.y-normal.y*radius-lower)*lift;
    const out=.45*ease(p,.278,.30)*(1-ease(p,.30,.51));
    return {strand:lower+rise,hardware:rise+lower*lift,out};
  }
  const loose=(row:number,index:number)=>row===3?(index===seam||index===other):
    row===0&&(index===seam-1||index===seam);
  // Input is the *mounted* track at the specified length, sampled without
  // changing pedal state. Every output is absolute, including on rewind.
  function layOut(p: number, track: Matrix4[][]) {
    const split = ease(p,0,.018), u=travel(p);
    const {strand,hardware,out}=translation(p);
    for(let i=0;i<n;i++)path[i].setFromMatrixPosition(track[2][i]);
    const wound=(i:number) => u-((seam-i+n)%n);
    for (let i=0;i<n;i++) {
      const q=wound(i);
      if (q<=0) continue;
      const t=ramp(q,0,4), blend=ease(q,0,4);
      arc(q,path[i]);
      // A 45T return span reaches the seam at a slight lateral angle.
      // Keep the roller axis continuous as the opened strand flattens.
      // Integrate the decaying slope. Scaling the height by (1-blend)
      // would reverse that slope and put a roller through its inner plate.
      path[i].z+=(pins[other].z-start.z)*4*(t-t**3+.5*t**4);
      track[2][i].makeRotationFromQuaternion(rotation.copy(local).slerp(flat,blend)).setPosition(path[i]);
      track[3][i].copy(track[2][i]);
    }
    for (let i=0;i<n;i++) {
      const j=(i+1)%n;
      if (i===seam || wound(j)<=0) continue;
      const a=path[i], b=path[j], k=1-i%2;
      middle.copy(a).lerp(b,.5);
      x.subVectors(b,a).normalize();
      side.setFromMatrixColumn(track[2][i],2)
        .add(column.setFromMatrixColumn(track[2][j],2)).cross(x).normalize();
      axis.crossVectors(x,side);
      for (const s of [0,1]) {
        const plate=track[k][i-i%2+s];
        plate.makeBasis(x,side,axis).setPosition(at.copy(middle).addScaledVector(axis,(1-2*s)*gauge[k]));
      }
    }
    for (const row of track) for (const m of row) {
      m.elements[13]+=strand;
      m.elements[14]+=out;
    }
    // Keep the loose hardware clear of the wheel while the strand drops.
    // Lift it alongside the tail after both have cleared the bike.
    for (const [k,i] of [[3,seam],[3,other],[0,seam-1],[0,seam]]) {
      const m=track[k][i].copy(rest[k][i]);
      m.elements[14]+=(k===0 && i===seam?-.01:.044)*split+out;
      m.elements[13]+=hardware;
    }
  }
  return { travel, layOut, translation, loose, woundAt:.258 };
}

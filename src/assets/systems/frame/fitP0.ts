// Local relief of existing schematic meshes. All lengths in bike units.
import { Color, BufferAttribute, BufferGeometry, CylinderGeometry, Matrix4, Mesh, Quaternion, Vector3 } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { BB, SEAT, HEAD, CHAIN_Z, CHAIN_PITCH, AXLE_Y, REAR_X, TIRE, rearHalfWidthFor } from "../../../engine/frameDatums";
import { palette, v } from "../../../engine/geometry";
import type { Unit } from "../../../engine/sceneTypes";
import type { Vec3 } from "../../../data/schema";
import { seatAxis } from "./shapes";

const axle = new Vector3(REAR_X,AXLE_Y,0);
const normal = new Vector3(seatAxis.y,-seatAxis.x,0);
const y = new Vector3(0,1,0);
const tubeR=.06;
const sealed="wheelset_29_boost_ta_tubeless";
const qr="wheelset_275_qr_tube";
// wheels/geometry.ts: bound the rotating corners, not just the torus.
// Margin is numerical (polygon chords), not a measured tyre clearance.
function envelope(wheel:string) {
  const major=wheel===qr?(TIRE+.058)*27.5/29-.058:TIRE;
  const vacuum=wheel===sealed;
  const radius=vacuum?Math.hypot(major+.058+.024/2,.04/2):Math.max(major+.058,Math.hypot(major+.044+.027/2,.038/2));
  const half=vacuum ? .052+.026/2:.058;
  return {radius:radius+.0005,half:half+.0005};
}

function rod(a:Vector3,b:Vector3,r:number,r2:number,n:number,rows=1) {
  const dir=b.clone().sub(a);
  return new CylinderGeometry(r2,r,dir.length(),n,rows)
    .applyQuaternion(new Quaternion().setFromUnitVectors(y,dir.normalize()))
    .translate(...a.clone().lerp(b,.5).toArray());
}

// Only displace the middle rings. Keep both end circles and the original
// dropout track. Use the existing side of the stay, never mirror the drive.
export function relieved(id:string,wheel:string,drop:Vec3,n:number) {
  const {radius,half}=envelope(wheel);
  const seat=id==="frame.seat_tube",upper=id.startsWith("frame.seatstay_");
  if(!seat && !upper && !id.startsWith("frame.chainstay_")) return;
  const r=seat?tubeR:upper ? .033:.041;
  const start=upper?v(SEAT).addScaledVector(seatAxis,-r):v(BB);
  const end=seat?v(SEAT):v(drop);
  const shoulder=wheel===sealed && !upper && !seat;
  const rows=shoulder ? 80 : n>=32 ? 48 : 32;
  const g=rod(start,end,r,seat?r:upper ? .021:.025,n,rows);
  const p=g.attributes.position;
  const width=Math.abs(end.z);
  // Taper the inner wall over the last sample intervals before the tyre.
  // The QR mesh has longer chords. Allow for the taller sealed centre tread.
  const lead=wheel===qr ? .053 : shoulder ? .022 : .037;
  const blend=wheel===qr ? .035 : shoulder ? .016 : .026;
  const flatten=upper ? .55 : .80;

  for(let j=1;j<rows;j++) {
    const t=1-j/rows;
    for(let k=0;k<=n;k++) {
      const i=j*(n+1)+k, q=new Vector3().fromBufferAttribute(p,i);
      if(seat && wheel===sealed) {
        // Clearance of the extra centre tread only. Do not move the BB,
        // post, port or front face. Account for the chord between samples.
        const d=q.clone().sub(axle);
        const along=d.dot(seatAxis);
        const tangent=Math.sqrt(Math.max(0,radius*radius-along*along));
        q.addScaledVector(normal,Math.max(0,tangent-d.dot(normal)));
      } else if(!seat) {
        // Keep the spindle end inboard. Locally flatten the stay to
        // make room inside the existing crank and tyre envelopes.
        const depth=radius-Math.hypot(q.x-axle.x,q.y-axle.y);
        const u=Math.min(1,Math.max(0,(depth+lead)/blend));
        // The wide shoulder lugs finish .023 below the centre lug.
        const side=shoulder ? .0585+.007*Math.min(1,Math.max(0,depth/.016)) : half;
        const inset=Math.max(0,side+r-t*width);
        const face=(Math.sign(end.z)*q.z-t*width)/r;
        const correction=Math.max(0,inset-Math.min(inset,r*flatten)*(1+face));
        q.z+=Math.sign(end.z)*correction*u*u*(3-2*u);
      }
      p.setXYZ(i,...q.toArray());
    }
  }
  if(seat){
    // BH-P0-04. Only press the drive wall. The double's spindle
    // starts .006 inside the 26T face. Keep the BB centre and the
    // entire tyre-facing contour, including the sealed tyre relief.
    const spindle=CHAIN_Z-.004-.018-.006;
    const plate=CHAIN_Z-CHAIN_PITCH*(.172/2+2*.075);
    const smooth=(t:number)=>{const u=Math.min(1,Math.max(0,t));return u*u*(3-2*u)};
    for(let i=0;i<p.count;i++){
      const d=new Vector3().fromBufferAttribute(p,i).sub(start).dot(seatAxis);
      const limit=spindle-.002+(plate-spindle)*smooth((d-.126)/.055)
        +(tubeR-plate+.002)*smooth((d-.19)/.04);
      // Both copies of the BB rim (sides and cap) receive the same press.
      if(p.getZ(i)>limit)p.setZ(i,limit);
    }
  }
  g.computeVertexNormals();
  const ns=g.attributes.normal;
  for(let j=0;j<=rows;j++){
    const i=j*(n+1);
    const avg=new Vector3().fromBufferAttribute(ns,i)
      .add(new Vector3().fromBufferAttribute(ns,i+n)).normalize();
    ns.setXYZ(i,...avg.toArray()); ns.setXYZ(i+n,...avg.toArray());
  }
  return g;
}

function region(g:BufferGeometry,start:number,end:number) {
  const part=new BufferGeometry();
  for(const [name,a] of Object.entries(g.attributes)){
    if(!(a instanceof BufferAttribute)) throw Error("Expected raw B0 attributes");
    part.setAttribute(name,new BufferAttribute(a.array.slice(start*a.itemSize,end*a.itemSize),a.itemSize,a.normalized));
  }
  return part;
}
function painted(g:CylinderGeometry){
  const out=g.toNonIndexed();g.dispose();
  const c=new Float32Array(out.attributes.position.count*3);
  const rgb=new Color(palette.alloy);
  for(let i=0;i<c.length;i+=3)rgb.toArray(c,i);
  out.setAttribute("color",new BufferAttribute(c,3));
  return out;
}
function replace(u:Unit,g:BufferGeometry) {
  const mesh=u.mesh as Mesh;
  g.computeBoundingBox();
  u.box=g.boundingBox!;
  mesh.geometry.dispose();
  mesh.geometry=g;
}
const ROD=14*12; // B0 unindexed capped rod, 14 sectors, four triangles per sector
const tag="frame.dropperPort";
// Local pressed flat on the drive side of the Horst down tube. Preserve
// both closed ends, BB/HEAD, the opposite wall and the original 14 facets.
// Distances along BB -> HEAD bracket the 2x12 release sweep, in bike units.
function horstDownTube() {
  const lengths=[0,.024,.048,.072,.096,.36,.39,.42,.45,.48];
  const a=v(BB), b=v(HEAD), span=a.distanceTo(b);
  lengths.push(span);
  const rows=lengths.length-1;
  // Match Fabricator.add's single transform, including end-cap rounding.
  const orient=new Quaternion().setFromUnitVectors(y,b.clone().sub(a).normalize());
  const g=new CylinderGeometry(.065,.088,span,14,rows).applyMatrix4(
    new Matrix4().compose(a.clone().lerp(b,.5),orient,new Vector3(1,1,1)));
  const p=g.attributes.position;
  // engine/chain.ts: half roller width plus two plates, plus a .002
  // modelling allowance. Not a measured production clearance.
  const limit=CHAIN_Z-CHAIN_PITCH*(.172/2+2*.075)-.002;
  const ease=(u:number)=>u*u*(3-2*u);
  for(let j=1;j<rows;j++) {
    const d=lengths[rows-j], t=d/span;
    const mix=ease(Math.min(1,d/.096,(.48-d)/.12));
    for(let k=0;k<=14;k++){
      const q=new Vector3().fromBufferAttribute(p,rows*15+k)
        .lerp(new Vector3().fromBufferAttribute(p,k),t);
      q.z-=Math.max(0,q.z-limit)*mix;
      p.setXYZ(j*15+k,q.x,q.y,q.z);
      g.attributes.uv.setY(j*15+k,t);
    }
  }
  g.computeVertexNormals();
  const n=g.attributes.normal;
  for(let j=0;j<=rows;j++){
    const i=j*15;
    const avg=new Vector3().fromBufferAttribute(n,i)
      .add(new Vector3().fromBufferAttribute(n,i+14)).normalize();
    n.setXYZ(i,...avg.toArray()); n.setXYZ(i+14,...avg.toArray());
  }
  return g;
}

// BH-P0-01 d11. u = side*z. Fit each stay end inside the existing
// dropout web, between the shoulders. Keep pivot lines, axle datum,
// plates and bridge. The B0 capped rods have
// exactly two rings, including duplicated vertices at the two caps.
function fitStay(g:BufferGeometry,side:number,H:number,lower:boolean,hanger:boolean,double:boolean){
  const p=g.attributes.position,mid=H+.009;
  const centre=lower ? mid-.020 : mid;
  const r=lower ? .017 : .014;
  const half=lower ? .012/2 : .003; // web half-depth or bevel depth
  const x=lower ? -1.32 : -1.335;
  const k=lower ? 86 : 128;
  if(p.count!==ROD || Math.abs(p.getX(k)-x)>1e-6 || Math.abs(side*p.getZ(k)-centre)>1e-6)
    throw Error("Unexpected stay end");
  for(let i=0;i<p.count;i++){
    if(Math.abs(p.getX(i)-x)>r+1e-6){
      if(lower && side<0 && double){
        // Preserve the main pivot centre and inboard half. The left
        // crank starts at .150 with radius .040 (drivetrainFront).
        const out=-p.getZ(i)-.108;
        if(out>0)p.setZ(i,-.108-out*(.150-.040-.108-.00001)/.036);
      }
      continue;
    }
    if(!lower && hanger){
      // Project the hanger-facing edge outside the swept .026+.001
      // lip. The seatstay moves away from the axle towards its top.
      const dx=x-REAR_X,dy=.90-AXLE_Y,d=Math.hypot(dx,dy);
      const u=p.getX(i)-x,w=p.getY(i)-.90;
      const amount=Math.max(0,.027+.00001-d-(u*dx+w*dy)/d);
      p.setX(i,p.getX(i)+amount*dx/d);
      p.setY(i,p.getY(i)+amount*dy/d);
    }
    p.setZ(i,side*(mid+(side*p.getZ(i)-centre)*half/r));
  }
  g.computeVertexNormals();
  return g;
}

function appendPivots(parts:BufferGeometry[],source:BufferGeometry,start:number,
  wheel:string,H:number,twelve:boolean,double:boolean) {
  const quick=wheel===qr;
  const guard=.00001; // 10x the local triangle predicate, not a physical tolerance
  const lastCog=CHAIN_Z+11*.0085+.003;
  const shank=Math.hypot(-1.32-REAR_X,.84-AXLE_Y)-.038-guard;
  let cursor=start;
  for(const side of [-1,1]){
    const first=side<0 ? 7128 : 18204;
    const stay=side<0 ? 840 : 11916;
    parts.push(region(source,cursor,stay),
      fitStay(region(source,stay,stay+ROD),side,H,true,false,double),
      fitStay(region(source,stay+ROD,stay+2*ROD),side,H,false,side>0 && twelve && !quick,double),
      region(source,stay+2*ROD,first));
    // rearFrame.ts, two six-sector capped rods in the B0 triangle soup.
    // Fail on layout drift before replacing any source geometry.
    const pos=source.attributes.position;
    for(const [offset,x,y,inner] of [[0,-1.32,.84,H-.023],[72,-1.335,.90,H-.005]]){
      for(const [index,u] of [[38,H+.023],[56,inner]]){
        const centre=new Vector3().fromBufferAttribute(pos,first+offset+index);
        if(centre.distanceTo(new Vector3(x,y,side*u))>1e-6)throw Error("Unexpected B0 pivot");
      }
    }
    // The inboard plate face clears the complete 10T/12T sweep even
    // on QR. Move the bearing along its own axis to the web midplane.
    const drive=twelve && side>0;
    // QR B0 lockring ends at cogZ(11)+.013. Clear its entire disk
    // on extraction while still passing through the web centre.
    const lo=quick && drive ? Math.max(H+guard,lastCog-.006+.013+guard) : H+guard;
    const hi=H+.023;
    const flare=quick && drive ? H+.009 : H+.003;
    const shoulder=(lo+flare)/2;
    // Keep the upper tip proud of the plate (outer face H+.018).
    // On QR the cam ellipsoid first reaches radius .030 at
    // H+.034-.022*sqrt(1-(.030/.036)^2). Stop at the existing axle
    // cap centre before that station. The opposite adjuster is R.028.
    // For the 29 drive side allow the hanger's .026 + .001 bevel.
    const a=quick ? (drive ? lastCog+.010+guard : H-.005) : H+guard;
    const b=quick && side<0 ? H+.021 : hi;
    const obstacle=quick ? (side<0 ? .030 : .028) : (drive ? .027 : 0);
    const upperR=Math.min(.009,Math.hypot(-1.335-REAR_X,.90-AXLE_Y)-obstacle-guard);
    if(!(shank>0 && shank<.011 && lo<shoulder && (!drive||lo>lastCog) &&
      shoulder<flare && flare<=H+.009 && upperR>0 && a<H+.009 && H+.018<b))throw Error("No pivot fit");
    const point=(u:number)=>new Vector3(-1.32,.84,side*u);
    const lower=rod(point(lo),point(hi),shank,.011,6,3);
    // CylinderGeometry lays out the side rows from the outer cap inward.
    // Match the end rings exactly, keeping the original two closed caps.
    const p=lower.attributes.position,uv=lower.attributes.uv;
    for(const [row,copy,u] of [[1,0,flare],[2,3,shoulder]]){
      for(let j=0;j<=6;j++){
        const i=row*7+j,k=copy*7+j;
        p.setXYZ(i,p.getX(k),p.getY(k),side*u);
        uv.setY(i,(u-lo)/(hi-lo));
      }
    }
    const top=(u:number)=>new Vector3(-1.335,.90,side*u);
    for(const cylinder of [lower,rod(top(a),top(b),upperR,upperR,6)]){
      const pin=cylinder.toNonIndexed();
      cylinder.dispose();
      // Flat hex faces, including the new shoulder. Retain original finish.
      pin.computeVertexNormals();
      const rgb=new Color(palette.bright);
      const colors=new Float32Array(pin.attributes.position.count*3);
      for(let i=0;i<colors.length;i+=3)rgb.toArray(colors,i);
      pin.setAttribute("color",new BufferAttribute(colors,3));
      parts.push(pin);
    }
    cursor=first+144;
  }
  parts.push(region(source,cursor,source.attributes.position.count));
}

export function prepareLegacyFrame(raw:Unit[],wheel:string,halfWidth=rearHalfWidthFor(),
  selection?:Readonly<Record<string,string>>) {
  const frame=raw.find(u=>u.id==="frame_full_sus"||u.id==="frame_main");
  if(!frame || frame.mesh.userData.fit93)return;
  const hard=frame.id==="frame_main";
  const post=raw.find(u=>u.id==="seatpost_dropper");
  const pivots=!hard && (wheel===qr || wheel===sealed || wheel==="wheelset_29_boost_ta_tube");
  if(!post && !pivots)return;
  const saddle=raw.find(u=>u.id==="saddle");
  const orig=(frame.mesh as Mesh).geometry;
  if(orig.index||orig.attributes.position.count!==(hard?1512:23952))throw Error("Expected r5.1 frame");
  const pieces:BufferGeometry[]=[];
  const end=post && hard ? 8 : 3;
  for(let i=0;i<end;i++){
    let g:CylinderGeometry|undefined;
    if(i===0 && post && !hard && wheel===sealed &&
      selection?.["slot.drivetrain_front"]==="crankset_2x_36_26t" &&
      selection["slot.drivetrain_rear"]==="cassette_12s_10_51t_rd")g=horstDownTube();
    // The rising top tube needs its radius plus clearance for the
    // slope over the collar footprint. plane.mjs clips every triangle.
    if(i===1 && post)g=rod(v(SEAT).addScaledVector(seatAxis,-.062),v(HEAD),.053,.068,14);
    if(i===2)g=relieved("frame.seat_tube",wheel,SEAT,14);
    if(i>=4)g=relieved(i%2?"frame.seatstay_legacy":"frame.chainstay_legacy",wheel,
      [REAR_X,AXLE_Y,(i<6?-1:1)*(halfWidth+.021)],14);
    pieces.push(g?painted(g):region(orig,i*ROD,(i+1)*ROD));
  }
  if(pivots)appendPivots(pieces,orig,end*ROD,wheel,halfWidth,
    selection?.["slot.drivetrain_rear"]==="cassette_12s_10_51t_rd",
    selection?.["slot.drivetrain_front"]==="crankset_2x_36_26t");
  else pieces.push(region(orig,end*ROD,orig.attributes.position.count));
  const combined=mergeGeometries(pieces);
  for(const g of pieces)g.dispose();
  if(post){
    const mesh=post.mesh as Mesh,g=mesh.geometry;
    if(!saddle||g.index||g.attributes.position.count!==1608)throw Error("Expected r5.1 post and saddle");
    const cut=g.attributes.position.count-2*ROD;
    for(let i=0;i<g.attributes.position.count;i++){
      const point=new Vector3().fromBufferAttribute(g.attributes.position,i);
      const isPort=Math.hypot(point.x+.38,point.y-.94)<.022 && point.z<-.055 && point.z>-.087;
      if(isPort!==(i>=cut))throw Error("Unexpected PORT layout");
    }
    // Split before L1 takes ownership. No extra registry item or draw root.
    const port=new Mesh(region(g,cut,g.attributes.position.count),post.materials[0].clone());
    port.name=tag;port.userData.partId=frame.id;
    frame.mesh.add(port);frame.materials.push(port.material);
    const old=v([-.75,1.965,0]).sub(v(SEAT));
    const turn=new Quaternion().setFromUnitVectors(old.clone().normalize(),seatAxis);
    const aligned=region(g,0,cut).translate(...v(SEAT).negate().toArray()).applyQuaternion(turn).translate(...SEAT);
    const delta=seatAxis.clone().multiplyScalar(old.length()).sub(old);
    const shell=(saddle.mesh as Mesh).geometry.clone().translate(...delta.toArray());
    replace(post,aligned);replace(saddle,shell);
  }
  replace(frame,combined);
  frame.mesh.userData.fit93=true;
}

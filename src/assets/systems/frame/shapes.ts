// B0 bike.ts:105–116,142–159. Geometry in bike space, no claimed physical dimensions.
import { CatmullRomCurve3, CylinderGeometry, LatheGeometry, Quaternion, SphereGeometry,
  TubeGeometry, Vector2, Vector3, type BufferGeometry } from "three";
import type { Vec3 } from "../../../data/schema";
import { BB, CROWN, HEAD, SEAT, REAR_X, AXLE_Y, CHAIN_Z } from "../../../engine/frameDatums";
import { palette, v } from "../../../engine/geometry";


export const seatAxis = v(SEAT).sub(v(BB)).normalize();
const up = new Vector3(0,1,0);
const headAxis = v(HEAD).sub(v(CROWN)).normalize();
const postRadius = .036;
const tube = "frameSatinTitanium", graphite = "anodizedAluminumGraphite";
const postEnd: Vec3 = [-.75,1.965,0], collarEnd: Vec3 = [-.633,1.668,0];
const aligned = (p: Vec3) => v(SEAT).addScaledVector(seatAxis, v(SEAT).distanceTo(v(p)));
const shift = aligned(postEnd).sub(v(postEnd));
const follow = (p: Vec3) => v(p).add(shift).toArray();

export function landmarks(half: number) {
  const dropout = (sign:number):Vec3 => [REAR_X,AXLE_Y,sign*(half+.021)];
  return { BB:[...BB] as Vec3, SEAT:[...SEAT] as Vec3, HEAD:[...HEAD] as Vec3, CROWN:[...CROWN] as Vec3,
    DROPOUT_L:dropout(-1), DROPOUT_R:dropout(1), SEATPOST_TOP:aligned(postEnd).toArray(),
    COLLAR_TOP:aligned(collarEnd).toArray(), SADDLE_REAR:follow([-.8,2.02,0]), SADDLE_NOSE:follow([-.61,2.01,0]) };
}

type Finish = typeof tube | typeof graphite | "engineeringPolymer" | "chainPlateBright";
export type FrameShape = { id:string; label:string; pivot:Vec3; axis:Vec3; geometry:BufferGeometry|null;
  finish:Finish; color:string };

// End the two old rods on G1's outer envelope (parts.js, tag("tube")).
// Keep the old upstream ends and radii. The open rim follows the cylinder,
// so neither a solid end cap nor a centre vertex runs into the steerer bore.
function fitRim(g:CylinderGeometry, seat:number, top:boolean) {
  const p=g.attributes.position, n=g.parameters.radialSegments;
  const radius=.076, innerLimit=seat+.0284+.0014;
  const outerLimit=v(HEAD).distanceTo(v(CROWN))-.003-.0014;
  if(!(innerLimit<outerLimit)) throw Error("Invalid H1 envelope");
  const across = new Vector3(headAxis.y,-headAxis.x,0);
  const span=outerLimit-innerLimit;
  const half=Math.min(g.parameters.radiusTop,span/2);
  const middle=top?outerLimit-half:innerLimit+half;
  for(let i=0;i<=n;i++) {
    const rel=new Vector3().fromBufferAttribute(p,i).sub(v(HEAD));
    const z=rel.z, direction=new Vector3().fromBufferAttribute(p,i+n+1).sub(v(HEAD));
    const sign=rel.x*direction.y-rel.y*direction.x;
    const dh=Math.sqrt(Math.max(0,1-(z/g.parameters.radiusTop)**2))*half;
    const rim=v(CROWN).addScaledVector(headAxis,middle+(sign<0?-dh:dh))
      .addScaledVector(across,-Math.sqrt(Math.max(0,radius**2-z*z)));
    p.setXYZ(i,rim.x,rim.y,z);
  }
  // B0 top tube once ended on the collar axis. Its lower rim is now
  // tangent to the seat tube, with no part above the collar's base plane.
  if(top) {
    const side=new Vector3(seatAxis.y,-seatAxis.x,0);
    for(let i=0;i<=n;i++) {
      const angle=i*2*Math.PI/n, r=g.parameters.radiusBottom;
      const z=r*Math.cos(angle);
      const point=v(SEAT).addScaledVector(seatAxis,-r*(1+Math.sin(angle)))
        .addScaledVector(side,Math.sqrt(.06**2-z*z));
      p.setXYZ(i+n+1,point.x,point.y,z);
    }
  }
  g.computeVertexNormals();
  // Cylinder UV seam has two coincident vertices on each end.
  const normals=g.attributes.normal;
  for(const start of [0,n+1]) {
    const avg=new Vector3().fromBufferAttribute(normals,start)
      .add(new Vector3().fromBufferAttribute(normals,start+n)).normalize();
    for(const i of [start,start+n]) normals.setXYZ(i,...avg.toArray());
  }
}

// Press just the drive face of the lower down tube. The 26T face
// starts at CHAIN_Z-.022-.004; keep a further .002 diagram clearance.
// Preserve both original ends, including the G1 cut at the head.
export function pressDownTube(g:CylinderGeometry) {
  const {height,radialSegments:n,heightSegments:rows}=g.parameters;
  const stride=n+1, p=g.attributes.position;
  const stations=[0,.02,.04,.06,.08,.24,.30,.36,.42,.48,height];
  if(rows!==stations.length-1)throw Error("Unexpected down tube profile");
  const limit=CHAIN_Z-.022-.004-.002;
  for(let j=1;j<rows;j++){
    const d=stations[rows-j], t=d/height;
    const k=Math.min(1,d/.08,(.48-d)/.24);
    for(let i=0;i<=n;i++){
      const point=new Vector3().fromBufferAttribute(p,rows*stride+i)
        .lerp(new Vector3().fromBufferAttribute(p,i),t);
      point.z-=Math.max(0,point.z-limit)*k*k*(3-2*k);
      p.setXYZ(j*stride+i,...point.toArray());
      g.attributes.uv.setY(j*stride+i,t);
    }
  }
  g.computeVertexNormals();
  const normal=g.attributes.normal;
  for(let j=0;j<=rows;j++){
    const i=j*stride;
    const avg=new Vector3().fromBufferAttribute(normal,i)
      .add(new Vector3().fromBufferAttribute(normal,i+n)).normalize();
    normal.setXYZ(i,...avg.toArray());normal.setXYZ(i+n,...avg.toArray());
  }
  return g;
}

export function shapes(low:boolean, d:ReturnType<typeof landmarks>, headSeat?:number) {
  const n=low?16:64, parts:FrameShape[]=[];
  function rod(id:string,label:string,a:Vec3,b:Vec3,r:number,r2=r,
    finish:Finish=tube,color=palette.alloy,pivot=a) {
    // Translate only the starts of the legacy stays below the same plane.
    const start=id.startsWith("frame.seatstay_")?v(a).addScaledVector(seatAxis,-r):v(a);
    const delta=v(b).sub(start), axis=delta.clone().normalize();
    const join=headSeat!==undefined && (id==="frame.top_tube"||id==="frame.down_tube");
    const g=new CylinderGeometry(r2,r,delta.length(),n,id==="frame.down_tube"?10:1,join);
    g.applyQuaternion(new Quaternion().setFromUnitVectors(up,axis));
    g.translate(...start.lerp(v(b),.5).toArray());
    if(join) fitRim(g,headSeat,id==="frame.top_tube");
    if(id==="frame.down_tube")pressDownTube(g);
    parts.push({id,label,pivot,axis:axis.toArray(),geometry:g,finish,color});
  }
  rod("frame.down_tube","下管",BB,HEAD,.088,.065);
  rod("frame.top_tube","上管",SEAT,HEAD,.053,.068);
  rod("frame.seat_tube","车架座管",BB,SEAT,.06);
  if(headSeat===undefined) rod("frame.head_tube","头管",CROWN,HEAD,.079,.074,tube,palette.graphite);
  else parts.push({id:"frame.head_tube",label:"头管",pivot:CROWN,axis:headAxis.toArray(),
    geometry:null,finish:tube,color:palette.graphite});
  for(const left of [true,false]) {
    const side=left?"left":"right", name=left?"左":"右", end=left?d.DROPOUT_L:d.DROPOUT_R;
    rod("frame.chainstay_"+side,name+"后下叉",BB,end,.041,.025);
    rod("frame.seatstay_"+side,name+"后上叉",SEAT,end,.033,.021);
  }
  rod("frame.bottom_bracket_shell","五通壳",[BB[0],BB[1],-.08],[BB[0],BB[1],.08],.085,.085,tube,palette.alloy,BB);
  rod("seatpost.post","固定座杆",SEAT,d.SEATPOST_TOP,postRadius,postRadius,graphite,palette.graphite);
  // Boolean clearance from B0 overlapping solids. No inferred wall or insertion depth.
  const h=v(d.COLLAR_TOP).distanceTo(v(SEAT)), r=.061;
  const ring=new LatheGeometry([[postRadius,0],[r,0],[r,h],[postRadius,h],[postRadius,0]]
    .map(([x,y])=>new Vector2(x,y)),n);
  // Split the four faces at their edges instead of smoothing the whole collar like a torus.
  const flat=ring.toNonIndexed();
  flat.computeVertexNormals();
  const pos=flat.attributes.position, normals=flat.attributes.normal;
  for(let i=0;i<pos.count;i++){
    if(Math.abs(normals.getY(i))>.5)continue;
    const p=new Vector3().fromBufferAttribute(pos,i);p.y=0;
    const sign=p.length()<(r+postRadius)/2?-1:1;
    normals.setXYZ(i,...p.normalize().multiplyScalar(sign).toArray());
  }
  ring.dispose();
  flat.applyQuaternion(new Quaternion().setFromUnitVectors(up,seatAxis)).translate(...SEAT);
  parts.push({id:"seatpost.collar",label:"座管夹",geometry:flat,pivot:SEAT,axis:seatAxis.toArray(),
    finish:graphite,color:palette.brass});
  for(const rear of [true,false]){
    const pivot=rear?d.SADDLE_REAR:d.SADDLE_NOSE;
    const size:Vec3=rear?[.245,.052,.117]:[.14,.04,.054];
    parts.push({id:rear?"saddle.shell_rear":"saddle.shell_nose",label:rear?"坐垫后部":"坐垫前鼻",
      pivot,axis:[0,0,1],finish:"engineeringPolymer",color:palette.rubber,
      geometry:new SphereGeometry(1,low?20:64,low?10:32).scale(...size).translate(...pivot)});
  }
  for(const sign of [-1,1]){
    const points=[v([-.92,2,sign*.067]),v([-.81,1.95,sign*.037]),v([-.61,1.98,sign*.032])].map(p=>p.add(shift));
    const path=new CatmullRomCurve3(points);
    parts.push({id:"saddle.rail_"+(sign<0?"left":"right"),label:sign<0?"左座弓":"右座弓",
      geometry:new TubeGeometry(path,low?24:64,.009,low?8:16),pivot:d.SADDLE_REAR,
      axis:points[2].clone().sub(points[0]).normalize().toArray(),finish:"chainPlateBright",color:palette.steel});
  }
  return parts;
}

// BH-P0-01 d9. Only the pin splice is applied here. Keep both existing
// seat tube paths in place and address the unchanged B0 tail from its end.
import {BufferAttribute,BufferGeometry,Color,CylinderGeometry,Mesh,Quaternion,Vector3} from "three";
import {mergeGeometries} from "three/addons/utils/BufferGeometryUtils.js";
import {AXLE_Y,CHAIN_Z,REAR_X} from "../../../engine/frameDatums";
import {palette} from "../../../engine/geometry";
import type {Unit} from "../../../engine/sceneTypes";
import {trialBridge} from "./bridge";

const y=new Vector3(0,1,0);
const qr="wheelset_275_qr_tube";
function rod(a:Vector3,b:Vector3,r:number,r2:number,n:number,rows=1) {
  const dir=b.clone().sub(a);
  return new CylinderGeometry(r2,r,dir.length(),n,rows)
    .applyQuaternion(new Quaternion().setFromUnitVectors(y,dir.normalize()))
    .translate(...a.clone().lerp(b,.5).toArray());
}


function region(g:BufferGeometry,start:number,end:number) {
  const part=new BufferGeometry();
  for(const [name,a] of Object.entries(g.attributes)){
    if(!(a instanceof BufferAttribute)) throw Error("Expected raw B0 attributes");
    part.setAttribute(name,new BufferAttribute(a.array.slice(start*a.itemSize,end*a.itemSize),a.itemSize,a.normalized));
  }
  return part;
}

// BH-P0-01. Schematic pin envelopes only. u = side*z points outboard.
// Keep the four seat centres, the solid stays and both plate faces untouched.
function appendPivots(parts:BufferGeometry[],source:BufferGeometry,start:number,
  wheel:string,H:number,twelve:boolean) {
  const quick=wheel===qr;
  const guard=.00001; // 10x the local triangle predicate, not a physical tolerance
  const shellEnd=quick ? H+.012-.020 : H;
  const lastCog=CHAIN_Z+11*.0085+.003;
  const shank=Math.hypot(-1.32-REAR_X,.84-AXLE_Y)-.038-guard;
  let cursor=start;
  for(const side of [-1,1]){
    const first=source.attributes.position.count-23952+(side<0 ? 7128 : 18204);
    parts.push(region(source,cursor,first));
    // rearFrame.ts, two six-sector capped rods in the B0 triangle soup.
    // Fail on layout drift before replacing any source geometry.
    const pos=source.attributes.position;
    for(const [offset,x,y,inner] of [[0,-1.32,.84,H-.023],[72,-1.335,.90,H-.005]]){
      for(const [index,u] of [[38,H+.023],[56,inner]]){
        const centre=new Vector3().fromBufferAttribute(pos,first+offset+index);
        if(centre.distanceTo(new Vector3(x,y,side*u))>1e-6)throw Error("Unexpected B0 pivot");
      }
    }
    // The lower seat lies INBOARD of the shell end. Retain its centre
    // and turn down the shank, expanding only beyond the shell. The QR
    // drive-side 12T stack already occupies the seat. Do not erase it.
    const drive=twelve && side>0;
    const lo=drive && !quick ? Math.max(H-.023,lastCog+guard) : H-.023;
    const hi=H+.023;
    const shoulder=shellEnd+guard;
    // Keep the upper tip proud of the plate (outer face H+.018).
    // On QR the cam ellipsoid first reaches radius .030 at
    // H+.034-.022*sqrt(1-(.030/.036)^2). Stop at the existing axle
    // cap centre before that station. The opposite adjuster is R.028.
    // For the 29 drive side allow the hanger's .026 + .001 bevel.
    const a=quick ? (drive ? lastCog+.010+guard : H-.005) : H+guard;
    const b=quick && side<0 ? H+.021 : hi;
    const obstacle=quick ? (side<0 ? .030 : .028) : (drive ? .027 : 0);
    const upperR=Math.min(.009,Math.hypot(-1.335-REAR_X,.90-AXLE_Y)-obstacle-guard);
    if(!(shank>0 && shank<.011 && lo<H-.011 && H-.011<shoulder &&
      shoulder<H+.003 && upperR>0 && a<H+.009 && H+.018<b))throw Error("No pivot fit");
    const point=(u:number)=>new Vector3(-1.32,.84,side*u);
    const lower=rod(point(lo),point(hi),shank,.011,6,3);
    // CylinderGeometry lays out the side rows from the outer cap inward.
    // Match the end rings exactly, keeping the original two closed caps.
    const p=lower.attributes.position,uv=lower.attributes.uv;
    for(const [row,copy,u] of [[1,0,H+.003],[2,3,shoulder]]){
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


// Called once per owned mesh after both A1 and the rigid-post relief. Do
// not cache geometry across bikes. Undo the two replacements in reverse.
export function fitHorst(unit:Unit,selection:Readonly<Record<string,string>>,halfWidth:number){
  const mesh=unit.mesh;
  const wheel=selection["slot.wheelset"];
  if(unit.id!=="frame_full_sus" || selection["slot.rear_frame"]!=="full_sus_horst_29" ||
     ![qr,"wheelset_29_boost_ta_tube","wheelset_29_boost_ta_tubeless"].includes(wheel))return;
  if(!(mesh instanceof Mesh) || mesh.geometry.index || mesh.geometry.groups.length ||
      mesh.geometry.attributes.position.count<23952)throw Error("Unexpected Horst source");
  const original=mesh.geometry,box=unit.box;
  const sections:BufferGeometry[]=[];
  let pins:BufferGeometry;
  try{
    appendPivots(sections,original,0,wheel,halfWidth,
      selection["slot.drivetrain_rear"]==="cassette_12s_10_51t_rd");
    pins=mergeGeometries(sections);
  }finally{for(const part of sections)part.dispose()}
  pins.computeBoundingBox();
  mesh.geometry=pins;
  unit.box=pins.boundingBox!;
  let live=true;
  const undoPins=()=>{
    mesh.geometry=original;
    unit.box=box;
    pins.dispose();
    live=false;
  };
  try{
    const bridge=trialBridge(unit);
    return ()=>{
      if(!live)return;
      bridge.restore();
      undoPins();
    };
  }catch(error){
    undoPins();
    throw error;
  }
}

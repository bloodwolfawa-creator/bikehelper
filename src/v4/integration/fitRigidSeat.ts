import { BufferAttribute, Mesh, Vector3 } from "three";
import { relieved } from "../../assets/systems/frame/fitP0";
import { SEAT } from "../../engine/frameDatums";
import type { Unit } from "../../engine/sceneTypes";

// B0 Horst uses Fabricator.rod for the first three tubes. Only the third
// needs tyre clearance. prepareLegacyFrame also moves the dropper and its
// port, so it must not be made to accept a rigid post.
const sectors=14;
const rod=sectors*12;
const start=2*rod, end=start+rod;

export function fitRigidSeat(raw:Unit[],selection:Readonly<Record<string,string>>):boolean {
  const wheel=selection["slot.wheelset"];
  if(selection["slot.rear_frame"]!=="full_sus_horst_29" ||
     selection["slot.seatpost"]!=="rigid_seatpost_alloy" ||
     wheel!=="wheelset_29_boost_ta_tubeless" ||
     !raw.some(u=>u.id==="seatpost_clamp") || raw.some(u=>u.id==="seatpost_dropper"))return false;
  const frame=raw.find(u=>u.id==="frame_full_sus");
  if(!frame || !(frame.mesh instanceof Mesh) || frame.mesh.userData.fit93)return false;
  const mesh=frame.mesh;
  if(mesh.userData.rigidSeatRelief)return true;
  const original=mesh.geometry;
  if(original.index || original.attributes.position.count!==23952 || original.groups.length ||
    Object.keys(original.attributes).sort().join()!=="color,normal,position,uv")return false;

  // Use the same wheel envelope, tube and cap layout as the source adapter.
  const cylinder=relieved("frame.seat_tube",wheel,SEAT,sectors);
  if(!cylinder)return false;
  const patch=cylinder.toNonIndexed();
  cylinder.dispose();
  try{
    // Both end caps must match the original BB and seat interfaces. A
    // different rod order or shape leaves the original warning in place.
    const src=original.attributes.position, dst=patch.attributes.position;
    const a=new Vector3(),b=new Vector3();
    for(let j=1;j<=rod/2;j++){
      a.fromBufferAttribute(src,end-j);
      b.fromBufferAttribute(dst,dst.count-j);
      if(a.distanceTo(b)>1e-6)return false;
    }
    const next=original.clone();
    for(const name of Object.keys(original.attributes)){
      const attr=original.getAttribute(name) as BufferAttribute;
      const size=attr.itemSize, data=new Float32Array((src.count-rod+dst.count)*size);
      data.set(attr.array.subarray(0,start*size));
      if(name==="color"){
        const color=attr.array.subarray(start*size,(start+1)*size);
        for(let j=0;j<dst.count;j++)data.set(color,(start+j)*size);
      }else data.set(patch.attributes[name].array,start*size);
      data.set(attr.array.subarray(end*size),(start+dst.count)*size);
      next.setAttribute(name,new BufferAttribute(data,size,attr.normalized));
    }
    next.computeBoundingBox();
    next.computeBoundingSphere();
    frame.box=next.boundingBox!;
    mesh.geometry=next;
    mesh.userData.rigidSeatRelief=true;
    original.dispose();
    return true;
  }finally{patch.dispose()}
}

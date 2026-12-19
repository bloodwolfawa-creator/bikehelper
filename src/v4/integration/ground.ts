import { Matrix4, Mesh, Vector3 } from "three";
import type { createWheels } from "../../assets/systems/wheels";

// Use the swept tread profile, independent of spokes, individual knobs and
// the current spin phase. Local Z follows the axle even when steering.
function tyreProfile(wheels:ReturnType<typeof createWheels>,side:"front"|"rear"){
  const id=wheels.anchors.find(a=>a.wheel===side&&a.role==="tyre")!.partId;
  const tyre=wheels.units.find(u=>u.mesh.name===id)!.mesh;
  const sections=new Map<number,number>();
  for(const part of tyre.children){
    if(!(part instanceof Mesh))continue;
    const p=part.geometry.attributes.position;
    for(let i=0;i<p.count;i++){
      const z=p.getZ(i), r2=p.getX(i)**2+p.getY(i)**2;
      if(r2>(sections.get(z)??0))sections.set(z,r2);
    }
  }
  const profile=Array.from(sections,([z,r2])=>({z,r:Math.sqrt(r2)}));
  const radius=Math.max(...profile.map(p=>p.r));
  // For a tilted wheel the lowest tread can be on the shoulder. The
  // vertical projection of a ring of radius r at axle offset z is
  // r * sqrt(1 - ny²) - z * ny below the hub, where n is the axle axis.
  function drop(ny:number,point?:Vector3){
    if(Math.abs(ny)<1e-10)return radius;
    const scale=Math.sqrt(Math.max(0,1-ny*ny));
    let height=0,lateral=0;
    for(const {z,r} of profile){
      const h=r*scale-z*ny;
      if(h<=height)continue;
      height=h;
      if(point)lateral=z+r*ny/scale;
    }
    if(point){
      const m=tyre.matrix.elements;
      point.x+=m[8]*lateral;
      point.z+=m[10]*lateral;
    }
    return height;
  }
  function contact(point:Vector3){
    point.setFromMatrixPosition(tyre.matrix);
    point.y-=drop(tyre.matrix.elements[9],point);
  }
  return {id,tyre,drop,contact,radius};
}

export function groundSupport(wheels:ReturnType<typeof createWheels>){
  const front=tyreProfile(wheels,"front"),rear=tyreProfile(wheels,"rear");
  const pitch=new Matrix4();
  // Fork travel is measured relative to the frame. Once all local motions
  // have been composed, rotate the complete assembly about the rear axle.
  // Recompute from absolute poses so releasing the fork leaves no drift.
  function align(world:ReadonlyMap<string,Matrix4>,assembled:boolean){
    pitch.identity();
    if(!assembled)return;
    const f=world.get(front.id)!.elements,r=world.get(rear.id)!.elements;
    const dx=f[12]-r[12],dy=f[13]-r[13];
    if(Math.abs(dy)<1e-10&&Math.abs(f[9])<1e-10)return;
    const span=Math.hypot(dx,dy),slope=Math.atan2(dy,dx);
    let angle=-slope;
    // Steering tilts the front axle. Its vertical component depends on
    // pitch, so refine the height until both contact patches coincide in Y.
    for(let i=0;i<8;i++){
      const ny=f[8]*Math.sin(angle)+f[9]*Math.cos(angle);
      const next=Math.asin((front.drop(ny)-rear.radius)/span)-slope;
      const delta=next-angle;
      angle=next;
      if(Math.abs(delta)<1e-10)break;
    }
    pitch.makeRotationZ(angle);
    const c=Math.cos(angle),s=Math.sin(angle);
    pitch.setPosition(r[12]*(1-c)+r[13]*s,r[13]*(1-c)-r[12]*s,0);
    for(const pose of world.values())pose.premultiply(pitch);
  }
  return {front,rear,pitch,align};
}

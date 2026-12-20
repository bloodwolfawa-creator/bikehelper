import type { Vec3 } from "../data/schema";
import { AXLE_Y, FORK_LENGTH, FRONT_X, forkLeg, REAR_HALF_WIDTH, QR_REAR_HALF_WIDTH } from "../engine/frameDatums";
import { Fabricator, palette } from "../engine/geometry";
import type { Body } from "../v4/integration/body";
import { quick } from "./equipment/plans";

const {graphite,alloy,bright,rubber}=palette;

// Work in the axle frame, using the contact track and the two cheeks of
// the brake casting. The caliper's legacy datum is *not* its visual centre.
function adapter(front:boolean,half:number){
  const f=new Fabricator();
  const at=(x:number,y:number,z:number):Vec3=>[x+.115,y-.14,z+.116];
  const angle=front?-.28:-.84,c=Math.cos(angle),s=Math.sin(angle);
  const dx=.021-(front?.211:.188)+.013;
  const foot=(upper:boolean):Vec3=>{
    if(!front)return upper?at(.022,.033,-half-.009):at(-.013,.023,-half-.009);
    const [x,y,z]=forkLeg(-1,FORK_LENGTH-(upper?.138:.054));
    return at(x-FRONT_X,y-AXLE_Y,z);
  };
  const mounts=[foot(false),foot(true)];
  const seats=[-.041,.041].map(y=>at(dx*c-y*s,dx*s+y*c,-.129));
  for(const [i,a] of mounts.entries()){
    const b=seats[i];
    f.beam(a,b,.023,.017,graphite,.003);
    f.rod([a[0],a[1],a[2]-.011],[a[0],a[1],a[2]+.011],.014,graphite);
    // Through-boss, washer and recessed socket. Stay outside rotor sweep.
    f.rod([b[0],b[1],-.024],[b[0],b[1],.002],.014,graphite);
    f.sleeve([b[0],b[1],-.027],.011,.005,.004,alloy);
    f.bolt([b[0],b[1],-.028],.008,.005,bright);
    f.bolt([b[0],b[1],-.0306],.004,.001,rubber);
  }
  f.beam(mounts[0],mounts[1],.019,.015,graphite,.002);
  f.beam(mounts[0],seats[1],.012,.014,graphite,.002);
  return f.finish(front?"lab.mount.front":"lab.mount.rear");
}

// Brackets belong to the removable caliper assembly, not the spinning
// rotor. Inherit steering, sliding fork lowers and the rear four-bar pose.
export function mountBrakes(body:Body){
  const half=body.selection["slot.wheelset"]===quick?QR_REAR_HALF_WIDTH:REAR_HALF_WIDTH;
  const mounts=body.brake.anchors.filter(a=>a.role==="caliper").map(a=>{
    const root=body.items.find(i=>i.anchor.partId===a.partId)!.unit.mesh;
    const mesh=adapter(a.side==="front",half);
    const intersect=mesh.raycast;
    mesh.raycast=(ray,hits)=>{
      const start=hits.length;
      intersect.call(mesh,ray,hits);
      for(let i=start;i<hits.length;i++)hits[i].object=root;
    };
    root.add(mesh);
    return mesh;
  });
  return ()=>{
    for(const mesh of mounts){
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  };
}

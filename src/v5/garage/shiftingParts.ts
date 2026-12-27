import {black,grey,gun,silver,ink,amber,type Rig,type Node,type XYZ} from "./rig";
import {gearR,plus,ray,type XY} from "../design/geometry";

// A cable-operated long-cage derailleur. The hanger fixes a B-knuckle.
// A second pair of parallel links carries the clutch and pulley plates
// *together* sideways. All attachments below are in a common mm frame.
export function rearMech(m:Rig,root:Node){
  const housing=m.group(root,0,0,0,"derailleur");
  const hanger=m.group(housing,0,0,0,"hanger");
  const base=m.group(housing,0,0,0,"mountBolt");base.name="shift.mount";
  const moving=m.group(housing);moving.name="shift.elbow";
  const clutch=m.group(housing,0,0,0,"clutch");
  const lead=m.group(clutch,0,0,0,"gauge");
  const cage=m.group(lead,0,0,0,"cage");
  const guide=m.group(cage,0,0,0,"upperPulley");
  const tension=m.group(cage,0,0,0,"lowerPulley");
  const outer=m.group(cage,0,0,0,"outerPlate"),inner=m.group(cage,0,0,0,"innerPlate");
  const shank=(o:Node,c:string,r:number)=>m.stay(o,c,[0,0,0],[0,1,0],r,14);
  const mount=shank(hanger,gun,10),bKnuckle=shank(housing,ink,10);
  const arms=[-1,1].map(side=>shank(housing,side===1?gun:black,7.8));
  const span=[0,9,0] as XYZ;
  m.disk(base,ink,[0,0,0],13,18);m.bolt(base,[0,0,11],7);
  m.disk(moving,gun,[0,0,0],13,21);m.bolt(moving,[0,0,12],5);
  m.disk(clutch,ink,[0,0,0],19,19);
  m.disk(clutch,gun,[0,0,10],17,5,16);
  m.disk(clutch,black,[0,0,14],12,3);
  for(let j=0;j<3;j++){
    const v=ray([0,0],j*Math.PI*2/3,15);
    m.bolt(clutch,[...v,13],2);
  }
  m.box(clutch,gun,[-13,16,12],[6,26,6],2,.41);
  for(const side of [-1,1]){
    m.disk(moving,ink,[0,side*9,0],8.5,24);
    m.disk(clutch,ink,[0,side*9,-6],8.5,16);
    m.bolt(moving,[0,side*9,13],3);
  }
  for(const [i,o] of [guide,tension].entries()){
    const n=12,x=i?114:0;
    o.position.set(x,0,0);
    m.gear(o,black,[0,0,0],gearR(n)+3.3,n,16,4.8);
    for(let j=0;j<6;j++){
      const v=ray([0,0],j*Math.PI/3,19);
      m.rod(o,gun,[0,0,0],[...v,0],3.1,10);
    }
    m.disk(o,grey,[0,0,0],8,11);
    const screw=m.group(outer,x,0,9,i?"lowerBolt":"upperBolt");
    m.bolt(screw,[0,0,0],5.5);
  }
  for(const [i,plate] of [inner,outer].entries()){
    const s=i?1:-1,z=s*7.2;
    m.disk(plate,ink,[0,0,z],12,3);
    m.disk(plate,ink,[114,0,z],10,3);
    m.box(plate,ink,[58,5,z],[107,9,3.6],1.6,.036);
    m.path(plate,gun,2.8,[6,-4,z],[22,-14,z],[87,-11,z],[114,-3,z]);
    m.path(plate,ink,3.4,[94,5,z],[113,26,z],[133,15,z],[139,-3,z],[127,-23,z],[99,-14,z]);
    m.rod(plate,gun,[122,-3,z],[136,-11,z],3);
  }
  // The two cage plates share both pulley bolts and a chain keeper.
  m.disk(cage,silver,[64,-11,0],2.2,17);
  const stop=m.group(base,-9,-16,6,"B");
  const screws=[stop,m.group(moving,-7,-4,16,"H"),m.group(moving,6,-5,16,"L")];
  for(const s of screws){
    m.disk(s,gun,[0,0,0],5.1,12);
    m.disk(s,silver,[0,0,7],4.4,3);
    for(const a of [0,Math.PI/2])m.box(s,black,[0,0,8.6],[6,1.1,.7],0,a);
  }
  const clamp=m.group(moving,6,11,14,"clamp");
  m.box(clamp,grey,[0,1,0],[16,14,4],2);m.bolt(clamp,[0,0,3],5.4);
  const ferrule=m.group(base,-20,-8,2,"ferrule");
  m.rod(base,gun,[-4,-2,1],[-22,-9,1],6);
  m.disk(ferrule,black,[0,0,-2],5,14);
  const wire=shank(housing,grey,1.2),mountCage=shank(clutch,gun,7);
  const up=m.group(moving,0,0,0,"parallelEar"),lower=m.group(clutch,0,0,0,"parallelEnd");
  up.position.set(...span);lower.position.set(...span);
  const set=(axle:XY,G:XY,J:XY,z:number,turns:number,tilt=0)=>{
    const h:XY=plus(axle,[-23,-27]),p=plus(G,[-17,-10]),dz=z+18-82;
    const len=Math.hypot(p[0]-h[0],p[1]-h[1]);
    const a=70,b=104;
    const angle=Math.atan2(p[1]-h[1],p[0]-h[0]);
    const open=Math.acos(Math.max(-1,Math.min(1,(len*len+a*a+dz*dz-b*b)/(2*a*Math.max(.01,len)))));
    const elbow=ray(h,angle+open,a);
    mount([...axle,76],[...h,77]);base.position.set(...h,82);
    bKnuckle([...h,82],[...elbow,82]);
    moving.position.set(...elbow,82);
    clutch.position.set(...p,z+18);
    lead.position.set(17,10,-18);lead.rotation.y=tilt;
    mountCage([0,0,0],[17,10,-10]);
    for(const [i,bind] of arms.entries()){
      const y=i?9:-9;
      bind([elbow[0],elbow[1]+y,82],[p[0],p[1]+y,z+18]);
    }
    wire([h[0]-20,h[1]-8,84],[elbow[0]+6,elbow[1]+11,96]);
    cage.rotation.z=Math.atan2(J[1]-G[1],J[0]-G[0]);
    guide.rotation.z=turns*Math.PI/6-cage.rotation.z;
    tension.rotation.z=-turns*Math.PI/6-cage.rotation.z;
  };
  return {set,housing,base,guide,tension,moving,clutch,ferrule,lead,screws,clamp,cage};
}

// Thumb release and cable adjuster are on the handlebar, separate from
// the two end stops and the end-adjust screw on the rear mechanism.
export function trigger(m:Rig,root:Node){
  const shifter=m.group(root,0,0,0,"shifter");
  m.washer(shifter,black,[0,0,0],17,12,15,30);
  m.rod(shifter,ink,[0,-10,0],[0,-36,0],9);
  m.bolt(shifter,[0,-13,7],4);
  m.disk(shifter,black,[10,-34,-1],24,17,30);
  m.box(shifter,gun,[21,-34,0],[63,32,19],8,.14);
  m.box(shifter,ink,[25,-34,10],[52,21,5],2,.14);
  m.bolt(shifter,[0,-35,13],6);
  const barrel=m.group(shifter,57,-27,0,"barrel");
  m.disk(barrel,gun,[0,0,0],6.6,17,14);
  m.ring(barrel,black,[0,0,6],6.1,.95,18);
  m.box(barrel,amber,[4,0,9],[3,1.6,1]);
  const paddle=m.group(shifter,0,-33,6,"paddle");
  const up=m.group(paddle,0,0,0,"upOne"),down=m.group(shifter,0,-25,-3,"downOne");
  m.path(down,black,4.4,[0,0,0],[-16,5,0],[-31,21,2],[-43,24,3]);
  m.box(down,gun,[-41,23,3],[21,7,12],3,.33);
  m.path(up,ink,5,[0,0,0],[-18,-2,1],[-32,-11,9],[-45,-11,15]);
  m.box(up,black,[-44,-9,15],[28,12,16],3,.17);
  for(let i=0;i<4;i++)m.rod(up,grey,[-53+5*i,-14,23],[-54+5*i,-6,23],.7,7);
  return {shifter,barrel,paddle,up,down};
}

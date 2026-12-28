import {quick} from "../equipment/plans";
import {aim,keyHead,screw,threadMesh} from "../sandbox/fasteners";
import {toothedPlate} from "../design/gearStack";
import {armLengths,cageAngle,cageArm,jointPose,mountPoint,platePin,pulleyWidth} from "../design/rearAxis";
import type {Drawing} from "../design/art";
import {black,grey,gun,silver,ink,amber,type Rig,type Node,type XYZ} from "./rig";
import {gearR,ray,type XY} from "../design/geometry";

// A pressed link swings in the plane of the hanger and inclines across
// the sprocket stack. The bosses and web follow the same two pin centres.
function link(m:Rig,parent:Node,finish:string,reach:number,wide=false){
  const body=m.group(parent),unit=(t:number)=>t*reach;
  const h=wide?13.5:8;
  m.shape(body,finish,[0,0,0],[[-6,-4],[0,-h],[unit(.29),-h+2],[unit(.72),-h*.63],
    [reach,-h],[reach+7,-4],[reach+7,5],[reach,h],[unit(.71),h*.79],[unit(.21),h],[0,h],[-6,5]],wide?15:11,.8,
    [[0,0,3],[reach,0,3]],wide?[[[unit(.23),-5],[unit(.63),-3],[unit(.77),3],[unit(.21),6]]]:[]);
  m.rod(body,gun,[unit(.16),h*.66,wide?7.6:5.6],[unit(.83),h*.47,wide?7.6:5.6],1.3,7);
  return (a:XYZ,b:XYZ)=>{
    const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2];
    body.position.set(...a);body.scale.x=Math.hypot(dx,dy,dz)/reach;
    body.rotation.set(0,-Math.atan2(dz,Math.hypot(dx,dy)),Math.atan2(dy,dx),"ZYX");
  };
}

// A cable-operated long-cage derailleur. The hanger fixes a B-knuckle.
// A second pair of parallel links carries the clutch and pulley plates
// *together* sideways. All attachments below are in a common mm frame.
export function rearMech(m:Rig,root:Node,working?:{m:Drawing;single:boolean;hanger:number;pulley:number;largest:number}){
  const housing=m.group(root,0,0,0,"derailleur");
  const hanger=m.group(housing,0,0,0,"hanger");
  const base=m.group(housing,0,0,0,working?undefined:"mountBolt");base.name="shift.mount";
  const moving=m.group(housing);moving.name="shift.elbow";
  const clutch=m.group(housing,0,0,0,"clutch");
  const lead=m.group(clutch,0,0,0,"gauge");
  const cage=m.group(lead,0,0,0,"cage");
  const guide=m.group(cage,0,0,0,"upperPulley");
  const tension=m.group(cage,0,0,0,"lowerPulley");
  const outer=m.group(cage,0,0,0,"outerPlate"),inner=m.group(cage,0,0,0,"innerPlate");
  const shank=(o:Node,c:string,r:number)=>m.stay(o,c,[0,0,0],[0,1,0],r,14);
  const [upper,sideArm]=working?armLengths(working.largest):[70,104];
  const mount=working?undefined:shank(hanger,gun,10),bKnuckle=working?.single?undefined:link(m,housing,ink,upper,true);
  if(working){
    const view=working.m,qr=view.b.config.plan?.slots["slot.wheelset"]===quick;
    const edge:XY[]=qr?[[-10,-4],[-6,-7],[-6,0],[-4,4],[0,6],[4,4],[6,0],[6,-8],[12,-8],[14,-3]]:
      [[-6,-13],[8,-10],[13,-6]];
    const holes:XYZ[]=[[-23,-27,5.7],[-10,8,3.3]];
    if(!qr)holes.push([0,0,6.9]);
    view.shape(hanger,ink,[0,0,0],[[14,4],[8,13],[-9,15],[-16,10],[-19,-7],[-31,-21],
      [-32,-30],[-26,-36],[-17,-36],[-13,-31],[-15,-26],...edge],6,.7,holes);
    view.washer(hanger,gun,[-23,-27,0],8.9,5.02,9.5,24);
    view.washer(hanger,silver,[-10,8,2.9],5.6,2.6,1.4,20);
    if(!qr)view.washer(hanger,gun,[0,0,-3.5],9.7,6.14,5,24);
    view.rod(hanger,gun,[-13,-6,3.1],[-24,-22,3.1],1.2,8);
  }
  const arms=working?.single?[]:[-1,1].map(side=>link(m,housing,side===1?gun:black,sideArm));
  const span=[0,9,0] as XYZ;
  m.washer(base,ink,[0,0,0],13,5.05,18);
  if(working)screw(working.m,base,"mountBolt",[0,0,9],10,22);
  else m.bolt(base,[0,0,11],7);
  const hangerSeat=m.group(hanger);
  if(working)screw(working.m,hangerSeat,"hangerBolt",[0,0,0],5,12);
  m.disk(moving,gun,[0,0,0],13,21);m.bolt(moving,[0,0,12],5);
  m.disk(clutch,ink,[0,0,0],19,19);
  m.disk(clutch,gun,[0,0,10],17,5,16);
  m.disk(clutch,black,[0,0,14],12,3);
  if(!working?.single){
    m.shape(clutch,gun,[0,0,9],[[-21,-10],[-14,-20],[2,-21],[16,-14],[20,-3],[19,7],[11,18],
      [2,21],[-18,16],[-31,6],[-30,-5]],7,1);
    m.disk(clutch,black,[-17,3,13.6],7.2,4,26);
    m.disk(clutch,gun,[-17,3,16],5.6,.9,16);
    m.box(clutch,black,[-16,26,12],[8,11,8],2,.41);
    m.shape(moving,ink,[0,0,0],[[-19,-5],[-11,-17],[5,-16],[15,-7],[14,12],[1,16],[-15,9]],16,1.6);
    m.rod(base,ink,[-8,0,0],[-9,-16,2],7);
    m.rod(base,gun,[-20,-8,2],[-9,-16,2],4.2);
  }
  for(let j=0;j<3;j++){
    const v=ray([0,0],j*Math.PI*2/3,15);
    m.bolt(clutch,[...v,14.5],2);
  }
  m.box(clutch,gun,[-13,16,12],[6,26,6],2,.41);
  for(const side of [-1,1]){
    m.disk(moving,ink,[0,side*9,0],8.5,24);
    m.disk(clutch,ink,[0,side*9,-6],8.5,16);
    m.bolt(moving,[0,side*9,13],3);
  }
  const n=working?.pulley??12;
  for(const [i,o] of [guide,tension].entries()){
    const x=i?114:0;
    o.position.set(x,0,0);
    m.shape(o,black,[0,0,0],toothedPlate(n,gearR(n)),pulleyWidth(!!working?.single),0,[[0,0,14.8]]);
    for(let j=0;j<6;j++){
      const v=ray([0,0],j*Math.PI/3,16.1);
      m.rod(o,gun,[...ray([0,0],j*Math.PI/3+.21,7),0],[...v,0],2,10);
    }
    m.washer(o,gun,[0,0,0],9,5.7,8,24);
    m.washer(o,grey,[0,0,0],5.84,2.55,11.4,24);
    for(const face of [-1,1])m.washer(o,black,[0,0,4.4*face],8.4,5,.9,24);
    const id=i?"lowerBolt":"upperBolt";
    if(working)screw(working.m,inner,id,[x,0,-9.43],5,18,[0,0,-1]);
    else m.bolt(m.group(outer,x,0,9,id),[0,0,0],5.5);
  }
  for(const [i,plate] of [inner,outer].entries()){
    const s=i?1:-1,z=s*7.2;
    const outside:XY[]=[[-12,-5],[-6,-11],[9,-14],[36,-13],[83,-12],[94,-14],[107,-26],[120,-28],
      [133,-22],[140,-13],[144,1],[139,18],[132,30],[124,34],[116,32],[98,19],[89,11],
      [14,11],[-3,13],[-11,7]];
    const opening:XY[]=[[16,-6],[28,-9],[85,-7],[94,-4],[95,1],[83,5],[21,4],[15,1]];
    const shield:XY[]=[[109,10],[125,22],[131,17],[136,6],[136,-7],[131,-14],[123,-18],
      [110,-19],[105,-16],[119,-12],[126,-7],[127,1],[122,9],[117,11]];
    const pockets:XY[][]=i?[opening,shield]:[
      [[13,-4],[23,-8],[49,-7],[43,4],[20,5],[14,2]],
      [[50,4],[56,-7],[88,-7],[94,-1],[85,4]],shield];
    m.shape(plate,ink,[0,0,z],outside,3.1,.5,[[0,0,3.08],[114,0,3.08]],pockets);
    m.washer(plate,gun,[0,0,z+s*1.6],6,2.6,1.2,23);
    m.washer(plate,gun,[114,0,z+s*1.6],5,2.6,1.2,23);
    m.rod(plate,gun,[15,7.5,z+s*1.6],[88,7.5,z+s*1.6],1,7);
  }
  if(working&&!working.single){
    m.shape(outer,gun,[0,0,7.2],[[-11,0],[-20,29],[-18,36],[-12,39],[-6,38],
      [27,8],[18,6],[-5,8]],3.1,.32,[[...platePin,4.45]]);
    m.washer(outer,gun,[...platePin,10.6],8,3.95,5);
    m.disk(outer,grey,[...platePin,6.3],3.91,4.5,20);
  }
  // The two cage plates share both pulley bolts and a chain keeper.
  m.disk(cage,silver,[64,-11,0],2.2,17);
  const stop=m.group(base,-9,-16,6,"B");
  const screws=[stop,...(working?
    [m.group(moving,-19,-7,3,"H"),m.group(moving,-18,4,3,"L")]:
    [m.group(moving,-7,-4,16,"H"),m.group(moving,6,-5,16,"L")])];
  for(const [i,s] of screws.entries()){
    if(working){
      aim(s,i?[-1,0,.04]:[-.68,-.73,.1]);
      if(i)m.rod(moving,gun,[-18,i===1?-7:4,3],[-7,i===1?-7:4,2.6],4.4,14);
      m.disk(s,gun,[0,0,-1.4],1.78,14,14);
      const shaft=m.group(s,0,0,5.6);
      threadMesh(working.m,shaft,2,14,.55);
      keyHead(working.m,s,"driver",2,3.58,2.8,5.6);
    }else{
      m.disk(s,gun,[0,0,0],5.1,12);
      m.disk(s,silver,[0,0,7],4.4,3);
    }
    if(!working)for(const a of [0,Math.PI/2])m.box(s,black,[0,0,8.43],[5.4,1.1,.35],0,a);
  }
  const clamp=working?screw(working.m,moving,"clamp",[7,11,17],5,12):m.group(moving,6,11,14,"clamp");
  if(working){
    m.washer(clamp,grey,[0,0,-1.27],7.7,2.6,2.5,18);
    m.washer(moving,gun,[7,11,10.9],8.6,2.6,4.7,18);
    m.rod(moving,gun,[3,10,6],[7,11,7],6,14);
  }else{
    m.box(clamp,grey,[0,1,0],[16,14,4],2);m.bolt(clamp,[0,0,3],5.4);
  }
  const ferrule=working?m.group(base,-44,5,14,"ferrule"):m.group(base,-20,-8,2,"ferrule");
  if(working&&!working.single){
    m.shape(base,ink,[-22,1,7],[[20,-7],[16,9],[8,12],[-16,13],[-22,9],[-23,0],
      [-13,-5],[5,-12]],8,.7,[],[[[6,5],[-11,7],[-13,3],[-5,-1],[4,-3]]]);
    m.rod(base,gun,[-39,3,9],[-44,5,14],5,12);
    m.rod(base,gun,[-42,6,11],[-18,10,11],1.26,8);
  }else if(!working)m.rod(base,gun,[-4,-2,1],[-22,-9,1],6);
  m.disk(ferrule,black,[0,0,-2],5,14);
  const bare=m.group(housing,0,0,0,working?"shiftCable":undefined);
  const wire=working?undefined:shank(bare,grey,1.2),mountCage=shank(clutch,gun,working?3.88:7);
  if(working&&!working.single){
    // Keep the last run tangent to the side of the M5 fastener. The tail
    // is a continuation of the inner cable, not a child of the bolt head.
    const end=m.group(moving,11.25,11,13.88);
    m.hose(bare,silver,.61,ferrule,[0,0,-9],[0,0,-7],end,[0,8,0],[0,8,0]);
    const tail=shank(bare,silver,.61),crimp=shank(bare,grey,1.2);
    const start=m.pin(bare,end,[0,8,0]),tip=m.pin(bare,end,[0,-17,0]),cap=m.pin(bare,end,[0,-21,0]);
    m.follow(()=>{
      const a=start().toArray(),b=tip().toArray(),c=cap().toArray();
      tail(a,b);crimp(b,c);
    });
  }
  const up=m.group(moving,0,0,0,"parallelEar"),lower=m.group(clutch,0,0,0,"parallelEnd");
  up.position.set(...span);lower.position.set(...span);
  const fixed=working?.single;
  const hangerZ=working?.hanger??80,mountZ=working?hangerZ+13.5:82;
  const bracket=fixed?link(m,housing,ink,106,true):undefined;
  if(fixed){
    for(const o of [clamp,bare,moving,ferrule,...screws])o.visible=false;
    // One rigid link between hanger and tensioner pivot; no parallel
    // linkage or cable on the single-speed specimen.
    for(const o of clutch.children)if(o.type==="Mesh"&&o.position.y>12)o.visible=false;
  }
  const set=(axle:XY,G:XY,J:XY,z:number,turns:number,tilt=0,swing=0)=>{
    const h=mountPoint(axle,swing);
    const pose=working&&!fixed?jointPose(h,mountZ,G,J,z,tilt,working.largest):undefined;
    const alpha=pose?.angle??cageAngle(G,J,working?tilt:0);
    const v:XYZ=pose?.v??(fixed?cageArm(alpha,tilt,true):[-17,-10,18]);
    const pin:XYZ=pose?.pin??[G[0]+v[0],G[1]+v[1],z+v[2]];
    const [x,y,Z]=pin,dx=x-h[0],dy=y-h[1],dz=Z-mountZ;
    let elbow=pose?.hinge;
    if(!elbow){
      const len=Math.hypot(dx,dy),a=upper,b=sideArm;
      const open=Math.acos(Math.max(-1,Math.min(1,(len*len+a*a+dz*dz-b*b)/(2*a*Math.max(.01,len)))));
      elbow=ray(h,Math.atan2(dy,dx)+open,a);
    }
    if(working){
      hanger.position.set(...axle,hangerZ);hanger.rotation.z=swing;
      hangerSeat.position.set(-10,8,3.7);
    }
    mount?.([...axle,76],[...h,77]);base.position.set(...h,mountZ);
    bKnuckle?.([...h,mountZ],[...elbow,mountZ]);
    bracket?.([...h,mountZ],pin);
    moving.position.set(...elbow,mountZ);
    clutch.position.set(...pin);
    lead.position.set(-v[0],-v[1],-v[2]);lead.rotation.y=tilt;
    mountCage([0,0,0],working?[-16*Math.sin(tilt),0,-16*Math.cos(tilt)]:[17,10,-10]);
    for(const [i,bind] of arms.entries()){
      const yOffset=i?9:-9;
      bind([elbow[0],elbow[1]+yOffset,mountZ],[x,y+yOffset,Z]);
    }
    wire?.([h[0]-20,h[1]-8,mountZ+2],[elbow[0]+6,elbow[1]+11,mountZ+14]);
    cage.rotation.z=alpha;
    guide.rotation.z=turns*Math.PI*2/n-alpha;
    tension.rotation.z=-turns*Math.PI*2/n-alpha;
    return pose?.shift;
  };
  return {set,housing,base,guide,tension,moving,clutch,ferrule,lead,screws,clamp,cage};
}

// Thumb release and cable adjuster are on the handlebar, separate from
// the two end stops and the end-adjust screw on the rear mechanism.
export function trigger(m:Rig,root:Node,id?:string){
  const shifter=m.group(root,0,0,0,id??"shifter");
  m.washer(shifter,black,[0,0,0],17,12,15,30);
  m.rod(shifter,ink,[0,-10,0],[0,-36,0],9);
  if(!id)m.bolt(shifter,[0,-13,7],4);
  m.disk(shifter,black,[10,-34,-1],24,17,30);
  m.box(shifter,gun,[21,-34,0],[63,32,19],8,.14);
  m.box(shifter,ink,[25,-34,10],[52,21,5],2,.14);
  m.bolt(shifter,[0,-35,13],6);
  const barrel=m.group(shifter,57,-27,0,id==="leftShift"?"leftBarrel":"barrel");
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

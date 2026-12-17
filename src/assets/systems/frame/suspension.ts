import { CatmullRomCurve3, Mesh, MeshStandardMaterial, Shape, TorusGeometry, TubeGeometry, Vector3, type BufferGeometry } from "three";
import type { Vec3 } from "../../../data/schema";
import { Fabricator, palette, v } from "../../../engine/geometry";
import { BB, HEAD, REAR_X, SEAT, AXLE_Y } from "../../../engine/frameDatums";
import type { Unit } from "../../../engine/sceneTypes";
import { suspensionEnd } from "./fitP0";
import { seatAxis, type FrameShape, type landmarks } from "./shapes";

const {alloy,graphite,brass,rubber,steel,bright}=palette;
const origin:Vec3=[0,0,0], zAxis:Vec3=[0,0,1];
const rock:Vec3=[-.47,1.2,0], stay:Vec3=[-.74,1.16,0], eye:Vec3=[-.31,1.05,0];
const down=v(HEAD).sub(v(BB)), slope=down.clone().normalize();
const normal=new Vector3(-slope.y,slope.x,0);
const base=v(BB).addScaledVector(slope,.64);
const tab=base.clone().addScaledVector(normal,.066);
const nose=base.clone().addScaledVector(normal,.13-.023*.64/down.length());
const at=(p:Vec3,z:number):Vec3=>[p[0],p[1],z];

function baked(f:Fabricator) {
  const mesh=f.finish("linkage");
  mesh.material.dispose();
  return mesh.geometry;
}
function part(id:string,label:string,geometry:BufferGeometry,pivot:Vec3=origin,axis:Vec3=zAxis):FrameShape {
  return {id,label,geometry,pivot,axis,finish:"frameSatinTitanium",color:geometry.hasAttribute("color")?"#ffffff":alloy};
}

// A bent bridge follows the widest measured tyre, including its central
// tread. The flanks sit inside the rocker plates at the existing pin axes.
function bridgeProfile(){
  const direction=new Vector3(.18,1,0).normalize();
  const offset=v(stay).sub(new Vector3(REAR_X,AXLE_Y,0));
  const d=offset.dot(direction);
  const r=.011,plate=.085,bend=.028,target=.89023+r+.020;
  const reach=Math.sqrt(d*d+target*target-offset.lengthSq())-d;
  if(!(reach>2*bend && plate-.065>r))throw Error("No seatstay bridge clearance");
  return {direction,reach,bend,plate,r};
}

// A pair of captive linkage plates. The seatstay bridge follows the
// validated tyre channel directly, without slicing a previous frame.
function rocker(half:number,low:boolean) {
  const f=new Fabricator();
  const plate=new Shape();
  const points=[rock,stay,eye];
  const edges=points.map((p,j)=>{
    const q=points[(j+1)%points.length];
    return Math.atan2(p[0]-q[0],q[1]-p[1]);
  });
  for(let j=0;j<3;j++)plate.absarc(points[j][0],points[j][1],.021,edges[(j+2)%3],edges[j],false);
  plate.closePath();
  const {direction,reach,bend,plate:width,r}=bridgeProfile();
  const arc=(s:number,z:number)=>v(stay).addScaledVector(direction,s).setZ(z);
  const left=[arc(0,-width),arc(.055,-width),arc(reach-bend,-width)];
  for(let j=1;j<=8;j++){
    const angle=j*Math.PI/16;
    left.push(arc(reach-bend+bend*Math.sin(angle),-width+bend*(1-Math.cos(angle))));
  }
  const path=[...left,...left.slice().reverse().map(p=>p.clone().setZ(-p.z))];
  f.add(new TubeGeometry(new CatmullRomCurve3(path),low?48:96,r,low?10:18),origin,steel);
  for(const side of [-1,1]){
    f.plate(plate,.012,[0,0,side*width],alloy,0,.003);
    f.rod(at(stay,side*width),at(stay,side*(half+.025)),.011,steel,.011,16);
    f.bolt(at(stay,side*(half+.031)),.013,.006,bright);
    f.bolt(at(rock,side*.098),.015,.007,bright);
    f.bolt(at(eye,side*.098),.013,.007,bright);
    f.beam(at(tab.toArray(),side*.024),at(nose.toArray(),side*.024),.034,.012,alloy,.003);
    f.sleeve([-.36,.79,side*.105],.021,.011,.016,graphite);
  }
  f.rod([-.36,.79,-.108],[-.36,.79,.108],.011,steel,.011,16);
  f.rod(at(rock,-.1),at(rock,.1),.016,steel,.016,16);
  f.rod(at(eye,-.1),at(eye,.1),.011,bright,.011,12);
  f.rod(at(nose.toArray(),-.036),at(nose.toArray(),.036),.009,bright,.009,12);
  return baked(f);
}

const shock=nose.clone().sub(v(eye));
const shaftStart=.12,seal=.32,shaftRadius=.0125,band=.0028;
const stroke=(seal-shaftStart)*shock.length()-2*band;
const markers=new WeakMap<Unit,Mesh>();

// The O-ring records how far the seal moved before unloading. At rest
// the two eyelets, linkage and axle stay on their actual mounting points.
export function applyShockSag(unit:Unit,fraction:number):void {
  const marker=markers.get(unit);
  if(!marker)return;
  const u=Number.isFinite(fraction)?Math.min(1,Math.max(0,fraction)):0;
  marker.position.copy(shock).normalize().multiplyScalar(seal*shock.length()-band-stroke*u);
}

export function mountShockMarker(unit:Unit,low:boolean){
  const marker=new Mesh(new TorusGeometry(shaftRadius+band,band,low?6:12,low?20:40),
    new MeshStandardMaterial({color:"#ff4828",roughness:.56}));
  marker.name="rear_shock/sag-ring";
  marker.userData.partId=unit.id;
  marker.quaternion.setFromUnitVectors(new Vector3(0,0,1),shock.clone().normalize());
  unit.mesh.add(marker);
  unit.materials.push(marker.material);
  markers.set(unit,marker);
  applyShockSag(unit,0);
  return marker;
}

function damper(low:boolean) {
  const f=new Fabricator();
  const axis=shock.clone().normalize();
  const cross=new Vector3(-axis.y,axis.x,0);
  const point=(t:number,h=0):Vec3=>v(eye).lerp(nose,t).addScaledVector(cross,h).toArray();
  const n=low?18:40;
  for(const [t,bore] of [[0,.0115],[1,.0095]]){
    f.sleeve(point(t),.022,bore,.031,alloy);
    f.sleeve(point(t),.016,bore,.034,steel);
  }
  f.rod(point(.05),point(shaftStart),.016,graphite,.014,n);
  f.rod(point(shaftStart),point(.35),shaftRadius,steel,shaftRadius,n);
  f.rod(point(seal),point(.36),.043,alloy,.046,n);
  f.rod(point(.36),point(.88),.044,rubber,.04,n);
  f.rod(point(.88),point(.96),.031,graphite,.019,n);
  for(const t of [.375,.4,.815,.842])f.rod(point(t),point(t+.01),.045,steel,.045,n);
  f.rod(point(.69,.035),point(.69,.061),.009,brass);
  f.rod(point(.69,.056),point(.69,.067),.012,rubber,.01,12);
  f.rod(point(.79,.033),point(.79,.052),.011,alloy);
  f.beam(point(.79,.056),point(.89,.064),.011,.015,"#19799d",.002);
  return part("rear_shock","后避震器",baked(f),eye,axis.toArray());
}

export function suspensionShapes(low:boolean,selection:Record<string,string>,half:number) {
  const soft:FrameShape[]=[part("frame_full_sus","四连杆软尾车架",rocker(half,low)),damper(low)];
  for(const side of [-1,1]){
    const {upper,lower,end}=suspensionEnd(selection["slot.wheelset"],half,
      selection["slot.drivetrain_rear"]==="cassette_12s_10_51t_rd",
      selection["slot.drivetrain_front"]==="crankset_2x_36_26t",side);
    const key=side<0?"left":"right", name=side<0?"左":"右";
    soft.push(part("frame.seatstay_"+key,name+"后上叉",upper,at(stay,side*(half+.009))),
      part("frame.chainstay_"+key,name+"后下叉",lower,[-.36,.79,side*.108]),
      part("frame.dropout_"+key,name+"后叉端板",end,[REAR_X,AXLE_Y,side*(half+.009)]));
  }
  return soft;
}

export function dropperShapes(d:ReturnType<typeof landmarks>,low:boolean) {
  const f=new Fabricator(), port=new Fabricator();
  const n=low?20:48;
  const p=(h:number):Vec3=>v(SEAT).addScaledVector(seatAxis,h).toArray();
  const length=v(d.SEATPOST_TOP).distanceTo(v(SEAT));
  f.rod(SEAT,p(.148),.0358,graphite,.0358,n);
  f.rod(p(.148),p(.164),.041,steel,.041,n);
  f.rod(p(.164),p(.172),.041,rubber,.033,n);
  f.rod(p(.172),p(length),.0295,"#788a99",.0295,n);
  for(let j=0;j<7;j++){
    const h=.19+.012*j;
    f.rod(p(h),p(h+.0015),.0298,steel,.0298,n);
  }
  f.rod(at(d.SEATPOST_TOP,-.034),at(d.SEATPOST_TOP,.034),.018,graphite,.018,18);
  for(const side of [-1,1])f.bolt(at(d.SEATPOST_TOP,side*.038),.011,.008,bright);
  port.sleeve([-.38,.94,-.065],.016,.008,.018,steel);
  port.sleeve([-.38,.94,-.079],.019,.008,.014,rubber);
  return [part("seatpost.post","升降座杆与内管",baked(f),SEAT,seatAxis.toArray()),
    part("frame.dropper_port","升降线入口",baked(port),[-.38,.94,-.086])];
}

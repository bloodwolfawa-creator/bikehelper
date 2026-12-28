import * as T from "three";
import {fire,grey,gun,polar,silver,tau,type Drawing,type Node} from "../design/art";
import type {Design} from "../design/geometry";
import {lacing,leadMM,engagedTurns,headRadius,spokeCircle} from "../design/spokes";
import type {AxleSpec} from "../design/standards";
import type {Side} from "./kit";
import {threadMesh} from "./fasteners";

const up=new T.Vector3(0,1,0),z=new T.Vector3(0,0,1);
const curve=1.98;
const brass="#ab8050";
function ferrule(m:Drawing,p:Node){
  m.metal(brass,.56,.39);
  // 3.23 across flats, chamfered corners and a through bore.
  const square=m.geo("nipple-flats",()=>{
    const s=new T.Shape(),cut=new T.Path();
    const h=3.23/2,f=.97;
    s.setFromPoints([[h,f],[f,h],[-f,h],[-h,f],[-h,-f],[-f,-h],[f,-h],[h,-f]].map(([x,y])=>new T.Vector2(x,y)));
    s.closePath();cut.absarc(0,0,1.13,0,tau,true);s.holes.push(cut);
    return new T.ExtrudeGeometry(s,{depth:6.55,bevelEnabled:false,curveSegments:7}).translate(0,0,-10.15);
  });
  m.mesh(p,square,brass,[0,0,0]);
  m.washer(p,brass,[0,0,-1.8],1.87,1.13,3.6,18);
  m.washer(p,brass,[0,0,.28],2.96,1.13,.56,24);
  const split=m.geo("slotted brass nipple",()=>{
    const shell=new T.Shape(),r=2.96,bore=1.13,h=.49;
    const a=Math.asin(h/r),b=Math.asin(h/bore);
    shell.absarc(0,0,r,a,Math.PI-a,false);
    shell.absarc(0,0,bore,Math.PI-b,b,true);shell.closePath();
    const g=new T.ExtrudeGeometry(shell,{depth:1.29,bevelEnabled:false,curveSegments:9});
    const p=g.attributes.position;
    for(let i=0;i<p.count;i++){
      const r=Math.hypot(p.getX(i),p.getY(i));
      p.setZ(i,.56+p.getZ(i)*(r>2?.38:1));
    }
    g.computeVertexNormals();return g;
  });
  for(const angle of [0,Math.PI]){
    const jaw=m.mesh(p,split,brass,[0,0,0]);jaw.rotation.z=angle;jaw.userData.inspect="槽口";
  }
}

function hook(m:Drawing,p:Node,color:string,hand:number,angle:number){
  const node=m.group(p);
  node.userData.inspect="弯头";
  node.rotation.set(hand<0?Math.PI:0,0,angle,"ZYX");
  const g=m.geo("J elbow",()=>{
    const line=new T.CurvePath<T.Vector3>();
    line.add(new T.LineCurve3(new T.Vector3(0,0,-4.64),new T.Vector3(0,0,-curve)));
    line.add(new T.CubicBezierCurve3(new T.Vector3(0,0,-curve),new T.Vector3(0,0,-.4477*curve),
      new T.Vector3(.4477*curve,0,0),new T.Vector3(curve,0,0)));
    return new T.TubeGeometry(line,12,1,9,false);
  });
  m.ball(node,color,[curve,0,0],1,12);
  const bend=m.mesh(node,g,color,[0,0,0]);bend.userData.wire="elbow";
  const cap=m.geo("spoke button",()=>new T.LatheGeometry([[0,-5.86],[1.31,-5.76],[headRadius,-5.48],
    [headRadius,-5.24],[1.24,-4.66],[.99,-4.57],[0,-4.57]].map(([x,y])=>new T.Vector2(x,y)),16).rotateX(Math.PI/2));
  m.mesh(node,cap,gun,[0,0,0]).userData.wire="elbow";
  m.disk(node,silver,[0,0,-5.85],.68,.11,6).userData.wire="elbow";
}

// Each rod ends on the actual crossing/seat. The tension gauge reads the
// free span from the last crossing to the threaded end, not the elbow.
export function lacedWire(m:Drawing,spokes:Node,side:Side,d:Design,spec:AxleSpec,i:number){
  const {a,b,start,seat,weave,contact,hand}=lacing(d,spec,i);
  const from=polar(b,spokeCircle,start),to=polar(a,seat);
  const p=m.group(spokes,...from,side+"Spoke"+i);
  const color=i===0?fire:gun;
  const x=to[0]-from[0],y=to[1]-from[1],angle=Math.atan2(y,x);
  hook(m,p,color,hand,angle);
  const elbow=new T.Vector3(curve*Math.cos(angle),curve*Math.sin(angle),0);
  const cross=weave?m.rod(p,color,[0,0,0],[0,1,0],1,8):undefined;
  const ray=m.rod(p,color,[0,0,0],[0,1,0],1,8);
  const tip=m.group(p);
  const stem=m.disk(tip,grey,[0,0,-5],.938,10,22);
  stem.userData.wire="core";
  const spiral=threadMesh(m,tip,1.13,10,leadMM,1,16);
  spiral.userData.wire="thread";
  spiral.userData.inspect="滚牙";stem.userData.inspect="滚牙";
  if(cross)cross.userData.span=true;
  ray.userData.span=true;
  const nipple=m.group(spokes,...to,side+"Nipple"+i);
  ferrule(m,nipple);
  const span=(obj:T.Mesh,u:T.Vector3,v:T.Vector3)=>{
    obj.position.addVectors(u,v).multiplyScalar(.5);
    const axis=v.clone().sub(u);
    obj.scale.y=axis.length()+.21;
    obj.quaternion.setFromUnitVectors(up,axis.normalize());
  };
  const position=(radial=0,drift=0,turns=0,slack=0)=>{
    nipple.position.set(to[0]+radial*Math.cos(a),to[1]+radial*Math.sin(a),drift);
    const end=nipple.position.clone().sub(new T.Vector3(...from));
    const junction=cross?new T.Vector3(end.x*weave,end.y*weave,contact+drift*weave-start):elbow;
    if(cross)span(cross,elbow,junction);
    const axis=end.clone().sub(junction).normalize();
    nipple.quaternion.setFromUnitVectors(z,axis);nipple.rotateZ(-turns*tau);
    tip.quaternion.setFromUnitVectors(z,axis);
    // Before slack develops the seat carries the axial load. Once loose,
    // the thread end retreats into the nipple.
    const free=turns<=-engagedTurns;
    tip.position.copy(end).addScaledVector(axis,free?-11.1:.5-slack);
    const shoulder=tip.position.clone().addScaledVector(axis,-10);
    span(ray,junction,shoulder);
    spiral.visible=turns<-.25||free;
  };
  position();
  return {p,ray,nipple,to,from,position,spiral};
}

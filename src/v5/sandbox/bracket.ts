import {bottom as dims,crankDrive,crankKey} from "../design/interfaces";
import {black,carbon,dark,grey,gun,ink,silver,tau,polar,type Drawing,type Node} from "../design/art";
import type {XY} from "../design/geometry";
import {aim,screw,threadMesh} from "./fasteners";

export const roundPath=(r:number,n=64)=>Array.from({length:n},(_,i)=>polar(i*tau/n,r).slice(0,2) as XY);
export function bottomBracket(m:Drawing,bb:XY){
  const guard=m.group(m.root,...bb,0,"bb");
  m.washer(guard,black,[0,0,0],14.42,12.9,64,40);
  for(const side of [-1,1]){
    m.ring(guard,gun,[0,0,side*27.2],14.46,.52,42).userData.inspect="密封圈";
    const cup=aim(m.group(m.root,...bb,side*dims.shell,side>0?"rightCup":"leftCup"),[0,0,side]);
    m.washer(cup,gun,[0,0,-5.9],16.96,15,12.2,42);
    threadMesh(m,cup,17.4,12,25.4/24,-side);
    m.washer(cup,grey,[0,0,.52],22,15,1.04,56);
    m.shape(cup,gun,[0,0,5.46],crankDrive(false),8.84,0,[[0,0,18.63]]).userData.inspect="十六槽";
    m.washer(cup,silver,[0,0,5.14],18.6,17.2,8.2,46);
    m.washer(cup,carbon,[0,0,5.36],17.18,14.5,7.7,46);
    m.washer(cup,grey,[0,0,5.3],14.48,12.05,8.52,46);
    m.washer(cup,black,[0,0,10.08],18.56,12.05,1.03,48);
    m.ring(cup,ink,[0,0,10.51],17.93,.37,52);
    m.washer(cup,grey,[0,0,11.05],14.55,12.05,.9,46).userData.inspect="轴肩承压面";
  }
}
export function shaft(m:Drawing,crank:Node){
  // The land touches the inner races on both sides. The keying is cut
  // into the end of the axle and never projects beyond the 24 mm bore.
  m.washer(crank,silver,[0,0,6.5],11.96,dims.bore,104,64).userData.inspect="中空轴";
  m.washer(crank,gun,[0,0,53],16.6,11.96,15,44).userData.inspect="驱动侧轴肩";
  for(const [i,[a,b]] of [[45.5,57.31],[57.31,59.69],[59.69,69.7]].entries()){
    const shape=crankKey(false,i===1);
    if(i===1)shape.push([10.49,-1.16],[10.49,1.16]);
    m.shape(crank,grey,[0,0,-(a+b)/2],shape,b-a,0,[],[roundPath(dims.bore)])
      .userData.inspect=i===1?"防脱销孔":"定位花键";
  }
  m.ring(crank,gun,[0,0,-69.7],10.58,.33,40);
}

export function leftCrank(m:Drawing,arm:Node,length:number){
  const zFace=dims.left-dims.drive;
  // The female profile breaks out at +X, opposite the pedal. Leave
  // both jaws completely separate across the radial slot.
  const body:XY[]=[[14,dims.halfSlot],[14,14.1],[10.5,17.4],[3,19.5],[-10,18.9],
    [-length+12,12.4],[-length-4,12.1],[-length-11,8.2],[-length-14,1],[-length-12,-7],
    [-length-5,-12.2],[-length+12,-12.4],[-10,-18.9],[4,-19.4],[12,-16],[14,-14],
    [14,-dims.halfSlot],...crankKey(true).reverse()];
  const mesh=m.shape(arm,carbon,[0,0,0],body,24.1,0,[[-length,0,9.65]]);
  const profile=m.geo("left-arm/"+length,()=>{
    const g=mesh.geometry.clone(),v=g.attributes.position;
    for(let i=0;i<v.count;i++){
      const x=-v.getX(i),f=Math.min(1,Math.max(0,(x-24)/(length-42)));
      const t=f*f*(3-2*f);
      v.setZ(i,v.getZ(i)*(1-.278*t)-9*t);
    }
    g.computeVertexNormals();return g;
  });
  mesh.geometry=profile;
  m.washer(arm,grey,[0,0,12.52],15.1,12.05,.96,48);
  m.washer(arm,silver,[-length,0,-9],9.68,7.16,18,40);
  const x=dims.boltX,z=dims.boltZ;
  for(const [i,h] of [-1,1].entries()){
    // Counterbore only the bolt's head side. The threaded ear on the
    // opposite side carries the bolt. The two heads face opposite ways.
    const lug=m.group(arm,x,0,0);lug.rotation.x=Math.PI/2;
    const outline:XY[]=[[-4.76,zFace], [1.9,zFace],[5,-9.7],[5,9.7],[2,12.04],[-4.76,12.04]];
    m.shape(lug,dark,[0,0,-h*5.1],outline,7.28,0,[[0,-z*h,2.81],[0,z*h,3.14]]);
    m.shape(lug,dark,[0,0,-h*12.27],[[ -4.76,-z*h-5],[-4.76,-z*h+5],[2,-z*h+5],[4.95,-z*h+3.6],
      [4.95,-z*h-3.65],[2,-z*h-5]],7.06,0,[[0,-z*h,2.81]]);
    screw(m,arm,"armPinch"+i,[x,h*8.74,h*z],6,21,[0,h,0]);
  }
  // Inboard screw is the pivot. The second screw lies in an open hook.
  const tab=m.group(arm,x,0,z,"safetyPlate");
  const face=m.group(tab);face.rotation.x=Math.PI/2;
  m.shape(face,grey,[0,0,0],[[-4.2,3.5],[-2.4,4.8],[3.4,4.5],[5.4,2],[5.4,-5.2],
    [4.3,-8.5],[3.25,-12.1],[4.8,-15.5],[4.7,-17],[.5,-17.5],[-3.7,-16.5],
    [-4.4,-13.5],[-3.1,-13.5],[-1.6,-15.1],[1.2,-15.2],[3,-13.5],[3,-10.8],
    [1.3,-9],[-1.3,-8.85],[-3.4,-10],[-4.2,-9],[-4.5,-6]],2.1,0,[[0,0,3.22]]);
  m.rod(tab,silver,[-3.4,0,-z],[10.65-x,0,-z],.97,16).userData.inspect="防脱销";
  const cap=aim(m.group(arm,0,0,zFace,"preload"),[0,0,-1]);
  m.shape(cap,black,[0,0,1.57],roundPath(14),3.14,.05,[],[crankDrive(true)]).userData.inspect="八槽预紧盖";
  threadMesh(m,cap,10,11,1);
  m.washer(cap,ink,[0,0,-5.5],9.56,8.6,11,46);
  m.disk(cap,ink,[0,0,-.57],8.65,.98,38);
  m.ring(cap,gun,[0,0,3.1],12.91,.14,56);
}

import * as T from "three";
import {keyProfile,keySize,type KeyType} from "../design/interfaces";
import {black,carbon,gun,grey,silver,tau,polar,type Drawing,type Node,type XYZ} from "../design/art";

const Z=new T.Vector3(0,0,1);
export const aim=(node:Node,direction:XYZ)=>{
  node.quaternion.setFromUnitVectors(Z,new T.Vector3(...direction).normalize());
  return node;
};
// Geometry is built once per size and shared. The pitch here is also used
// by the joint to turn revolutions into actual axial translation in mm.
export function threadMesh(m:Drawing,p:Node,r:number,length:number,pitch:number,hand=1,n=16){
  const g=m.geo("screw/"+[r,length,pitch,hand,n],()=>{
    const v:number[]=[],index:number[]=[];
    const steps=Math.max(n,Math.floor((length/pitch-1)*n)),count=4;
    for(let i=0;i<=steps;i++){
      const a=i/n*tau*hand;
      for(const [j,t] of [0,.3,.43,.78].entries()){
        const h=(i/n+t)*pitch-length;
        const k=j===0||j===3?r-.48*pitch:r;
        v.push(k*Math.cos(a),k*Math.sin(a),h);
        const id=i*count+j;
        if(j&&i)index.push(id-count-1,id-count,id,id-count-1,id,id-1);
      }
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute("position",new T.Float32BufferAttribute(v,3));geo.setIndex(index);geo.computeVertexNormals();
    return geo;
  });
  const thread=m.mesh(p,g,grey,[0,0,0]);thread.userData.inspect="螺纹";return thread;
}

// The recess and the tool share an angular datum, including the shaft
// of a thru axle. The floor limits insertion even before torque is applied.
export function keyHead(m:Drawing,p:Node,type:KeyType,size:number,r:number,h:number,z=0,finish=silver,hollow=false){
  const rim=Array.from({length:32},(_,i)=>polar(i*tau/32,r).slice(0,2) as [number,number]);
  const base=type==="driver" ? .16 : h*.23;
  const head=m.shape(p,finish,[0,0,z+h*.5],rim,h,.065,[],[keyProfile(type,size,true)]);
  head.userData.socket={R:r,h,size,type,seat:z+base+.19,top:z+h};
  head.userData.inspect=type==="driver"?"十字槽":type==="star"?"梅花孔":"内六角";
  if(!hollow)m.disk(p,black,[0,0,z+base],r*.91,.34,20);
  return head;
}

// Nominal hole centre is at the underside of the cap. Local +Z is its
// withdrawal axis, including screws that face left, upwards or forwards.
export function screw(m:Drawing,parent:Node,id:string,pos:XYZ,diam=5,length=12,
  dir:XYZ=[0,0,1],drive:"hex"|"star"|"union"="hex",pitch=diam===5?.8:diam===4?.7:1,hand=1){
  const p=aim(m.group(parent,...pos,id),dir);
  const r=diam/2,R=r*(drive==="star"?1.93:1.7),h=r*(drive==="star"?.96:1.62);
  if(drive==="union")m.washer(p,grey,[0,0,-length*.5],r-pitch*.42,2.76,length,18);
  else m.disk(p,grey,[0,0,-length*.5],r-pitch*.42,length,16);
  threadMesh(m,p,r,length,pitch,hand);
  if(drive==="union"){
    const rim=Array.from({length:6},(_,i)=>polar(i*tau/6,8/Math.sqrt(3)).slice(0,2) as [number,number]);
    m.shape(p,grey,[0,0,h*.5],rim,h,.1,[[0,0,2.8]]).userData.inspect="对边 8 mm";
    return p;
  }
  m.disk(p,gun,[0,0,.13],R+.4,.56,20);
  keyHead(m,p,drive,drive==="star"?25:keySize(id,diam,length),R,h);
  return p;
}
export function bearingUnit(m:Drawing,p:Node,r:number,bore:number,h:number){
  const band=(r-bore)*.25;
  m.washer(p,silver,[0,0,0],r,r-band,h,34);
  m.washer(p,grey,[0,0,0],bore+band,bore,h,34);
  m.washer(p,carbon,[0,0,0],r-band,bore+band,h-.6,34);
  for(const s of [-1,1])m.ring(p,black,[0,0,s*(h*.5-.35)],r-band*1.3,.36,32);
}

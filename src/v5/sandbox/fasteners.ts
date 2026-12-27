import * as T from "three";
import {black,carbon,gun,grey,silver,tau,polar,type Drawing,type Node,type XYZ} from "../design/art";

const Z=new T.Vector3(0,0,1);
export const aim=(node:Node,direction:XYZ)=>{
  node.quaternion.setFromUnitVectors(Z,new T.Vector3(...direction).normalize());
  return node;
};
// Geometry is built once per size and shared. The pitch here is also used
// by the joint to turn revolutions into actual axial translation in mm.
export function threadMesh(m:Drawing,p:Node,r:number,length:number,pitch:number,hand=1){
  const g=m.geo("screw/"+[r,length,pitch,hand],()=>{
    const v:number[]=[],index:number[]=[];
    const n=16,steps=Math.max(n,Math.floor((length/pitch-1)*n)),count=4;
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
  m.mesh(p,g,grey,[0,0,0]);
}

// Nominal hole centre is at the underside of the cap. Local +Z is its
// withdrawal axis, including screws that face left, upwards or forwards.
export function screw(m:Drawing,parent:Node,id:string,pos:XYZ,diam=5,length=12,
  dir:XYZ=[0,0,1],drive:"hex"|"star"|"union"="hex",pitch=diam===5?.8:diam===4?.7:1,hand=1){
  const p=aim(m.group(parent,...pos,id),dir);
  const r=diam/2,R=r*(drive==="star"?1.93:1.7),h=r*(drive==="star"?.96:1.62);
  m.disk(p,grey,[0,0,-length*.5],r-pitch*.42,length,16);
  threadMesh(m,p,r,length,pitch,hand);
  m.disk(p,gun,[0,0,.13],R+.4,.56,20);
  if(drive==="union"){
    m.washer(p,grey,[0,0,h*.5],R,2.8,h,6);
    return p;
  }
  const geo=m.geo("socket/"+[R,h,drive],()=>{
    const body=new T.Shape(),hole=new T.Path();
    body.absarc(0,0,R,0,tau,false);
    const star=drive==="star",n=star?48:6;
    for(let i=0;i<n;i++){
      const a=-i*tau/n+Math.PI/6;
      const [x,y]=polar(a,star?R*(.463+.088*Math.cos(6*a)):R*.533);
      if(!i)hole.moveTo(x,y);else hole.lineTo(x,y);
    }
    hole.closePath();body.holes.push(hole);
    return new T.ExtrudeGeometry(body,{depth:h,bevelEnabled:true,bevelSegments:1,bevelThickness:.14,bevelSize:.11,curveSegments:10});
  });
  m.mesh(p,geo,drive==="star"?gun:silver,[0,0,0]).userData.socket={R,h};m.disk(p,black,[0,0,h*.23],R*.63,.35,12);
  return p;
}
export function bearingUnit(m:Drawing,p:Node,r:number,bore:number,h:number){
  const band=(r-bore)*.25;
  m.washer(p,silver,[0,0,0],r,r-band,h,34);
  m.washer(p,grey,[0,0,0],bore+band,bore,h,34);
  m.washer(p,carbon,[0,0,0],r-band,bore+band,h-.6,34);
  for(const s of [-1,1])m.ring(p,black,[0,0,s*(h*.5-.35)],r-band*1.3,.36,32);
}

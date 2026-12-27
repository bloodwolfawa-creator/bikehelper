import * as T from "three";
import {Rig,type Node,type XYZ} from "../garage/rig";
import type {XY} from "./geometry";
export * from "../garage/rig";

export const tau=2*Math.PI;
export const xyz=([x,y]:XY,z=0):XYZ=>[x,y,z];
export const polar=(a:number,r:number,z=0):XYZ=>[r*Math.cos(a),r*Math.sin(a),z];
export const dark="#192936",carbon="#1b303b",wall="#b88855",gold="#e6a959",sea="#21d4b8",fire="#fb723f",ice="#88dafa";
const up=new T.Vector3(0,1,0);

export class Drawing extends Rig{
  metal(c:string,metalness=.6,roughness=.32,opacity=1,glow=0){
    if(this.coatings.has(c))return;
    this.coatings.set(c,new T.MeshStandardMaterial({color:c,metalness,roughness,opacity,
      emissive:c,emissiveIntensity:glow,envMapIntensity:.74,transparent:opacity<1,depthWrite:opacity>=1,side:T.DoubleSide}));
  }
  finishes(){
    this.metal(gold,.68,.27);this.metal(carbon,.5,.27);this.metal(dark,.36,.32);
    this.metal(fire,.25,.28,1,.18);this.metal(sea,.27,.26,1,.14);this.metal(ice,.36,.3,1,.1);
  }
  ball(p:Node,c:string,a:XYZ,r:number,n=24){
    const g=this.geo("ball"+n,()=>new T.SphereGeometry(1,n,Math.max(9,n/2)));
    const item=this.mesh(p,g,c,a);item.scale.setScalar(r);return item;
  }
  shape(p:Node,c:string,a:XYZ,outline:XY[],thickness:number,bevel=0,holes:XYZ[]=[]){
    const g=this.geo("shape"+[...outline,thickness,bevel,...holes],()=>{
      const s=new T.Shape(outline.map(([x,y])=>new T.Vector2(x,y)));
      s.closePath();
      for(const [x,y,r] of holes){
        const h=new T.Path();h.absarc(x,y,r,0,tau,true);s.holes.push(h);
      }
      return new T.ExtrudeGeometry(s,{depth:thickness-2*bevel,bevelEnabled:bevel>0,bevelSegments:2,
        bevelSize:bevel,bevelThickness:bevel,curveSegments:18}).translate(0,0,bevel-thickness/2);
    });
    return this.mesh(p,g,c,a);
  }
  arc(p:Node,c:string,a:XYZ,r:number,bore:number,depth:number,from:number,to:number,n=78){
    const point=(i:number,r:number)=>polar(from+(to-from)*i/n,r).slice(0,2) as XY;
    const series=Array.from({length:n+1},(_,i)=>i);
    return this.shape(p,c,a,[...series.map(i=>point(i,r)),...series.map(i=>point(n-i,bore))],depth);
  }
  span(p:Node,c:string,r:number,n=16){
    const rod=this.rod(p,c,[0,0,0],[0,1,0],r,n),v=new T.Vector3();
    return (a:XY,b:XY,z=0,w=z)=>{
      v.set(b[0]-a[0],b[1]-a[1],w-z);
      rod.scale.y=Math.max(.001,v.length());
      rod.position.set((a[0]+b[0])/2,(a[1]+b[1])/2,(z+w)/2);
      rod.quaternion.setFromUnitVectors(up,v.normalize());
      return rod;
    };
  }
  // Combine repeated rigid details within one moving assembly, never
  // between different bodies. Threaded parts keep their own transforms.
  batch(p:Node){
    const clusters=new Map<string,T.Mesh[]>();
    for(const mesh of p.children){
      if(!(mesh instanceof T.Mesh)||mesh instanceof T.InstancedMesh||mesh.userData.moving)continue;
      const key=mesh.geometry.id+"-"+mesh.material.id;
      if(!clusters.has(key))clusters.set(key,[]);
      clusters.get(key)!.push(mesh);
    }
    for(const group of clusters.values()){
      if(group.length<3)continue;
      const batch=new T.InstancedMesh(group[0].geometry,group[0].material,group.length);
      group.forEach((mesh,i)=>{mesh.updateMatrix();batch.setMatrixAt(i,mesh.matrix);p.remove(mesh)});
      this.batches.push(batch);p.add(batch);
      batch.castShadow=batch.receiveShadow=true;
    }
  }
  arrow(p:Node,c:string,x:number,y:number,z:number,angle:number,len:number,r=1.1){
    const a=this.group(p,x,y,z);
    a.rotation.z=angle;
    this.rod(a,c,[0,0,0],[len-3*r,0,0],r*.62);
    const g=this.geo("arrow",()=>new T.ConeGeometry(1,1,20).rotateZ(-Math.PI/2));
    const tip=this.mesh(a,g,c,[len-2*r,0,0]);tip.scale.set(4*r,1.6*r,1.6*r);
    return a;
  }
  override dispose(){this.root.removeFromParent();super.dispose()}
}

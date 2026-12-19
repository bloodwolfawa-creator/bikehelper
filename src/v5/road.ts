import * as T from "three";
import { mm, REAR_X } from "../engine/frameDatums";
import { surface, slope, type Frame, type Setup } from "./physics";

export const scale=mm(1000);
const up=new T.Vector3(0,1,0);
const paint=(color:string)=>new T.MeshBasicMaterial({color,side:T.DoubleSide,toneMapped:false});
const seed=(i:number)=>.5+.5*Math.sin(167*i+Math.sin(i*2.51)*43);
function inst(group:T.Group,shape:T.BufferGeometry,color:string,n:number){
  const m=new T.InstancedMesh(shape,paint(color),n);
  m.frustumCulled=false;
  group.add(m);
  return m;
}
const tmp=new T.Object3D();
function place(mesh:T.InstancedMesh,i:number,x:number,y:number,z:number,w=1,h=1,d=1){
  tmp.position.set(x,y,z);tmp.scale.set(w,h,d);
  tmp.updateMatrix();mesh.setMatrixAt(i,tmp.matrix);
}
function release(root:T.Group){
  root.traverse(o=>{
    if(o instanceof T.Mesh||o instanceof T.Line){
      o.geometry.dispose();o.material.dispose();
      if(o instanceof T.InstancedMesh)o.dispose();
    }
  });
  root.removeFromParent();
}
// The road is a shared height field in metres. Finer samples beneath the bike
// avoid tessellating the entire horizon at contact-patch resolution.
export class Road {
  group=new T.Group();
  private road=new T.Group();
  private strips:{p:T.BufferAttribute;mat:T.MeshBasicMaterial}[]=[];
  private stations:number[]=[];
  private lines:T.InstancedMesh;
  private shade:T.Mesh<T.PlaneGeometry,T.MeshBasicMaterial>;
  private grit:T.InstancedMesh;
  private posts:T.InstancedMesh;
  private tape:T.InstancedMesh;
  private needles:T.InstancedMesh;
  private stems:T.InstancedMesh;
  private arrows:T.ArrowHelper[]=[];
  private dot:T.Mesh;
  private ghost=new T.Group();
  private state="";
  constructor(private scene:T.Scene){
    scene.add(this.group);this.group.add(this.road);
    scene.fog=new T.FogExp2(0xe2f0f1,.032);
    this.road.scale.setScalar(scale);this.road.position.x=REAR_X;
    for(let x=-30;x<47;x+=Math.abs(x)<4?.027:Math.abs(x)<10?.09:.23)this.stations.push(x);
    const strip=(a:number,b:number,c:string,offset=0)=>{
      const geo=new T.BufferGeometry(),n=this.stations.length;
      const p=new T.BufferAttribute(new Float32Array(n*6),3);
      const index:number[]=[];
      for(let i=0;i<n;i++){
        const j=i*2;
        p.setXYZ(j,this.stations[i],0,a);p.setXYZ(j+1,this.stations[i],0,b);
        if(i)index.push(j-2,j-1,j,j,j-1,j+1);
      }
      geo.setAttribute("position",p);geo.setIndex(index);
      const mat=paint(c);
      const mesh=new T.Mesh(geo,mat);mesh.position.y=offset;mesh.frustumCulled=false;this.road.add(mesh);
      this.strips.push({p,mat});
    };
    strip(-1.94,1.94,"#647e85");
    for(const i of [-1,1]){
      strip(i*1.72,i*1.79,"#f8f9e8",.003);
      strip(i*1.94,i*2.16,"#acb6a7");
      strip(i*2.16,i*14,"#a0bba2");
    }
    const box=new T.BoxGeometry(1,1,1);
    this.lines=inst(this.road,box,"#f6d38e",60);
    this.grit=inst(this.road,new T.DodecahedronGeometry(.5),"#b09a7e",530);
    for(let i=0;i<this.grit.count;i++)this.grit.setColorAt(i,new T.Color().setScalar(.55+.82*seed(i+2)));
    // Soft contact shading follows the strip in X instead of floating
    // across bumps. A single texture also covers the frame and rider.
    const shadow=document.createElement("canvas");shadow.width=256;shadow.height=64;
    const ctx=shadow.getContext("2d")!;
    for(const [x,w,h,a] of [[128,122,30,.32],[62,35,12,.76],[194,35,12,.76]]){
      ctx.save();ctx.translate(x,32);ctx.scale(w,h);
      const g=ctx.createRadialGradient(0,0,0,0,0,1);
      g.addColorStop(0,"rgba(17,35,42,"+a+")");g.addColorStop(1,"rgba(17,35,42,0)");
      ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore();
    }
    const shadowMat=paint("#ffffff");shadowMat.map=new T.CanvasTexture(shadow);shadowMat.transparent=true;shadowMat.depthWrite=false;
    const plane=new T.PlaneGeometry(2.12,.64,68,1);plane.rotateX(-Math.PI/2);
    this.shade=new T.Mesh(plane,shadowMat);this.road.add(this.shade);
    this.posts=inst(this.road,box,"#f2f2dc",32);
    this.tape=inst(this.road,box,"#1e525b",32);
    this.needles=inst(this.road,new T.ConeGeometry(.5,1,7),"#ffffff",130);
    this.stems=inst(this.road,box,"#638788",65);
    for(let i=0;i<65;i++)for(let j=0;j<2;j++)
      this.needles.setColorAt(i*2+j,new T.Color(["#619289","#57877e","#6a9893","#497973"][i%4]).multiplyScalar(j?1.09:.93));
    // Silhouettes stay on the horizon while nearby trees and bollards flow.
    for(let row=0;row<3;row++){
      const ridge=new T.BufferGeometry(),v:number[]=[],idx:number[]=[];
      for(let i=0;i<=128;i++){
        const a=2*Math.PI*i/128,r=43-row*5;
        const y=8.3-2.35*row+1.45*Math.cos(a*7+row)+.72*Math.sin(a*17)+seed(i+row);
        v.push(r*Math.cos(a),y,r*Math.sin(a),r*Math.cos(a),-10,r*Math.sin(a));
        const j=i*2;
        if(i)idx.push(j-2,j-1,j,j,j-1,j+1);
      }
      ridge.setAttribute("position",new T.Float32BufferAttribute(v,3));ridge.setIndex(idx);
      this.group.add(new T.Mesh(ridge,paint(["#abc5cf","#99bac3","#8db0b1"][row])));
    }
    for(const c of [0xf5a331,0xf5a331,0x05877e,0xe66949,0x297ecc,0x334455]){
      const a=new T.ArrowHelper(up,new T.Vector3(),1,c,.12,.07);
      for(const o of [a.line,a.cone]){
        const m=o.material as T.Material;
        m.depthTest=false;m.toneMapped=false;m.transparent=true;
        o.renderOrder=6;
      }
      this.road.add(a);this.arrows.push(a);
    }
    this.dot=new T.Mesh(new T.SphereGeometry(.03,16,10),paint("#f76539"));
    this.dot.renderOrder=7;this.road.add(this.dot);
    this.road.add(this.ghost);
    const material=paint("#fcab47");material.transparent=true;material.opacity=.68;material.depthTest=false;
    for(const x of [0,1.095]){
      const wheel=new T.Mesh(new T.TorusGeometry(1,.028,8,48),material);
      wheel.position.x=x;this.ghost.add(wheel);
    }
    const points=[[0,0],[.44,-.06],[.31,.42],[0,0],[.31,.42],[.88,.4],[.44,-.06],[.88,.4],[1.095,0]];
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i],d=Math.hypot(b[0]-a[0],b[1]-a[1]);
      const tube=new T.Mesh(new T.CylinderGeometry(.013,.013,d,6),material);
      tube.rotation.z=-Math.atan2(b[0]-a[0],b[1]-a[1]);
      tube.position.set((a[0]+b[0])*.5,(a[1]+b[1])*.5,0);this.ghost.add(tube);
    }
  }
  update(s:Setup,f:Frame,forces:boolean,base:number,other?:Frame,otherRadius=s.tyreRadius){
    const pitch=slope(s);
    this.road.rotation.z=pitch;
    const geo=this.shade.geometry.attributes.position;
    for(let i=0;i<geo.count;i++){
      const x=((i%69)/68-.5)*2.06*base+.5*base;
      geo.setX(i,x);geo.setY(i,surface(s,f.x+x)+.002);
    }
    geo.needsUpdate=true;
    const key=[s.route,f.x,s.bump,s.wet].join();
    if(key!==this.state){
      this.state=key;
      this.strips[0].mat.color.set(s.route==="gravel"?"#a98f71":s.wet?"#445e6e":"#71878b");
      for(let i=0;i<this.stations.length;i++){
        const y=surface(s,this.stations[i]+f.x);
        for(const {p} of this.strips){p.setY(2*i,y);p.setY(2*i+1,y)}
      }
      for(const {p} of this.strips)p.needsUpdate=true;
      this.grit.visible=s.route==="gravel";
      if(this.grit.visible){
        for(let i=0;i<this.grit.count;i++){
          const x=(i*.027-f.x%14+14)%14-5,z=seed(i+5)*3.6-1.8,size=.016+.065*seed(i);
          place(this.grit,i,x,surface(s,x+f.x),z,size,.026,size*.83);
        }
        this.grit.instanceMatrix.needsUpdate=true;
      }
      for(let i=0;i<60;i++){
        const x=i*1.1-24-f.x%1.1;
        place(this.lines,i,x,surface(s,x+f.x)+.004,-.95,.24,.006,.043);
      }
      for(let i=0;i<32;i++){
        const x=i*2.3-26-f.x%2.3;
        const y=surface(s,x+f.x);
        place(this.posts,i,x,y+.25,-2.1,.072,.51,.072);
        place(this.tape,i,x,y+.405,-2.1,.074,.095,.074);
      }
      for(let i=0;i<65;i++){
        const x=(i*2.1+seed(i)-f.x%136.5+136.5)%136.5-60,z=-4-5*seed(37+i),h=1.2+seed(i+6)*3;
        place(this.stems,i,x,h*.27-.1,z,.09,.56*h,.09);
        place(this.needles,i*2,x,h*.53,z,h*.49,h*.66,h*.49);
        place(this.needles,i*2+1,x,h*.81,z,h*.38,h*.58,h*.38);
      }
      for(const obj of [this.lines,this.posts,this.tape,this.needles,this.stems])obj.instanceMatrix.needsUpdate=true;
    }
    this.dot.visible=forces;
    this.dot.position.set(s.comX,s.comY,.26);
    const weight=(s.mass+s.body)*9.81;
    const vec=[[0,f.rearY,0,f.rearLoad],[1.095,f.frontY,0,f.frontLoad],[0,0,f.push,0],
      [1.095,.03,-f.brake,0],[s.comX,s.comY,-f.drag,0],[s.comX,s.comY,-Math.sin(pitch)*weight,-Math.cos(pitch)*weight]];
    this.arrows.forEach((a,i)=>{
      const [x,y,dx,dy]=vec[i],n=Math.hypot(dx,dy);
      a.visible=forces&&n>.5;
      if(a.visible){
        a.position.set(x,y,.25);a.setDirection(new T.Vector3(dx/n,dy/n,0));
        a.setLength(Math.min(.94,.08+Math.sqrt(n)*.025),.065,.045);
      }
    });
    this.ghost.visible=!!other;
    if(other){
      const length=base+.00035*(f.front-other.front);
      this.ghost.scale.x=length/1.095;
      for(const w of this.ghost.children.slice(0,2))w.scale.set(otherRadius/this.ghost.scale.x,otherRadius,otherRadius);
      this.ghost.position.set(other.x-f.x,otherRadius+other.rearY,0);
      this.ghost.rotation.z=Math.atan2(other.frontY-other.rearY,length);
    }
  }
  dispose(){this.scene.fog=null;this.shade.material.map?.dispose();release(this.group)}
}

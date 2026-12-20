import * as T from "three";
import {combinedCentre} from "./physics";
import type { Landscape } from "./scenery/landmarks";
import { mm, REAR_X } from "../engine/frameDatums";
import { surface, slope, type Frame, type Setup } from "./physics";
import { Horizon, type Light } from "./scenery/horizon";
import { Ribbon } from "./scenery/ribbon";
import { Verge } from "./scenery/verge";

export const scale=mm(1000);
const up=new T.Vector3(0,1,0);
const paint=(color:string)=>new T.MeshBasicMaterial({color,side:T.DoubleSide,toneMapped:false});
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
  private floor=new T.Group();
  private shade:T.Mesh<T.PlaneGeometry,T.MeshBasicMaterial>;
  private ribbon:Ribbon;
  private verge:Verge;
  private sky:Horizon;
  private lamps:T.DirectionalLight[];
  light:Light="morning";
  landscape:Landscape="route";
  private arrows:T.ArrowHelper[]=[];
  private dot:T.Mesh;
  private ghost=new T.Group();
  private state="";
  constructor(private scene:T.Scene){
    scene.add(this.group);this.group.add(this.road);
    this.road.scale.setScalar(scale);this.road.position.x=REAR_X;
    this.sky=new Horizon(this.group);
    this.ribbon=new Ribbon(this.road);
    this.verge=new Verge(this.road);
    this.lamps=scene.children.filter((o):o is T.DirectionalLight=>o instanceof T.DirectionalLight);
    // The riding rig has to cover both wheel contacts and the helmet.
    const key=this.lamps[0];
    if(key){
      key.target.position.set(0,1.91,0);
      key.position.set(7.2,12,-6.25);
      Object.assign(key.shadow.camera,{left:-3.53,right:3.53,bottom:-3.75,top:3.75,near:.2,far:23});
      key.shadow.normalBias=.009;
      key.shadow.camera.updateProjectionMatrix();
      key.userData.ride=true;
      scene.traverse(o=>{
        if(o instanceof T.Mesh&&o.material instanceof T.MeshStandardMaterial&&!o.material.transparent&&
           !(o instanceof T.InstancedMesh)&&o.geometry.attributes.position?.count>45)o.castShadow=true;
      });
    }
    if(this.lamps[1])this.lamps[1].position.set(3.1,6,7);
    if(this.lamps[2])this.lamps[2].position.set(-7,3,-2);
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
    const shadowFloor=new T.Mesh(new T.PlaneGeometry(10,8),new T.ShadowMaterial({color:0x254348,opacity:.18}));
    shadowFloor.rotation.x=-Math.PI/2;shadowFloor.receiveShadow=true;
    const mat=shadowMat.clone();mat.opacity=.75;
    const contact=new T.Mesh(new T.PlaneGeometry(5.2,1.46),mat);
    contact.rotation.x=-Math.PI/2;contact.position.y=.006;
    this.floor.add(shadowFloor,contact);this.floor.visible=false;
    scene.add(this.floor);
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
  studio(on:boolean){
    if(this.floor.visible===on)return;
    this.group.visible=!on;this.floor.visible=on;
    this.state="";
    if(on)this.lamps.forEach((lamp,i)=>{
      lamp.intensity=[2.25,1.74,1.19][i]??1;
      lamp.color.set([0xfff6df,0xedf9ff,0xe7f6ff][i]??0xffffff);
    });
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
    const light=s.wet?"cloud":this.light;
    const key=[s.route,s.grade,f.x,s.bump,s.wet,light,this.landscape].join();
    if(key!==this.state){
      this.state=key;
      this.sky.update(light,f.x,this.landscape==="cape");
      this.ribbon.update(s,f.x,light,this.landscape);
      this.verge.update(s,f.x,light,this.landscape);
      const amber=light==="amber",cloud=light==="cloud";
      this.lamps.forEach((lamp,i)=>{
        lamp.intensity=(cloud?[1.35,1.44,1.04]:amber?[3.3,1.32,1.5]:[3.1,1.79,1.14])[i]??1;
        lamp.color.set([cloud?0xf7f9ff:amber?0xffaf68:0xffebc9,0xd5eeff,amber?0xe2c5ff:0xfaffff][i]??0xffffff);
      });
    }
    this.dot.visible=forces;
    const cg=combinedCentre(s);
    this.dot.position.set(cg.x,cg.y,.26+cg.z);
    const weight=(s.mass+s.body)*9.81;
    const vec=[[0,f.rearY,0,f.rearLoad],[1.095,f.frontY,0,f.frontLoad],[0,0,f.push,0],
      [1.095,.03,-f.brake,0],[s.comX,s.comY,-f.drag,0],[cg.x,cg.y,-Math.sin(pitch)*weight,-Math.cos(pitch)*weight]];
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
  dispose(){this.ribbon.dispose();this.shade.material.map?.dispose();release(this.floor);release(this.group)}
}

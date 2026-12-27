import * as T from "three";
import {gearR} from "../design/geometry";
import {black,rubber,fire,tau} from "../design/art";
import type {Bicycle} from "../design/bicycle";
import {sides} from "./kit";
import {unit} from "./life";
import type {State} from "./state";

type Metal=T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
type Skin={mesh:Metal;material:T.MeshStandardMaterial;geometry:T.BufferGeometry;id:string};
const bucket=(v:number)=>Math.round(unit(v)*10)/10;
const dye=new T.Color();

// Reuse nominal meshes. Only the surface of the affected part changes.
// Never tint a material shared with the chassis, or resize an entire brake
// to represent lining loss. The HUD and this view read the same quantities.
export class Finish{
  private stains=new Map<string,T.MeshStandardMaterial>();
  private list:Skin[]=[];
  private changes:(()=>void)[]=[];
  private last="";
  private marks:((s?:State)=>void)[]=[];
  constructor(private m:Bicycle){
    for(const side of sides){
      const tube=m.items.get(side+"Tube")!,tyre=m.items.get(side+"Tyre")!;
      const patch=m.group(tube,0,m.g.r-.11*m.d.width,0);
      patch.rotation.x=-Math.PI/2;
      m.disk(patch,fire,[0,0,.45],10,.96,24);
      m.disk(patch,black,[0,0,1.01],8.5,.88,24);
      m.ring(patch,rubber,[0,0,1.55],7.8,.26,24);
      const puncture=m.group(tube,0,m.g.r-.11*m.d.width,0);
      m.ball(puncture,"#0b1418",[0,0,0],1.8);
      const cut=m.group(tyre,0,m.g.r-m.d.width*.5,m.d.width*.5+.4);
      for(let i=0;i<6;i++)m.box(cut,i%2?"#3a2922":"#d8b37b",[i*2,i*.34,0],[1,7,.91],.2,-.42);
      m.box(cut,black,[5,1,.48],[21,3,.73],.2,.21);
      this.marks.push(s=>{
        patch.visible=!!s?.life[side].patches;
        puncture.visible=!!s?.[side].leak;
        cut.visible=(s?.life[side].tear??0)>.2;
      });
    }
    this.marks.forEach(f=>f());
    for(const [id,node] of m.items){
      node.traverse(o=>{
        if(!(o instanceof T.Mesh)||!(o.material instanceof T.MeshStandardMaterial))return;
        const keep=o.name.startsWith("chain.")&&id==="chain"||o.userData.socket||o.userData.tooth!==undefined;
        if(!keep&&!/(Rotor|Inboard|Outboard|Bearing[LR])$/.test(id))return;
        let parent=o.parent;while(parent&&!parent.userData.part)parent=parent.parent;
        if(parent!==node)return;
        if(id.endsWith("Rotor")&&o!==m.frontWheel.track&&o!==m.rearWheel.track)return;
        this.list.push({id,mesh:o as Metal,material:o.material,geometry:o.geometry});
      });
    }
  }
  private restore(){
    for(const undo of this.changes)undo();
    this.changes.length=0;
  }
  clear(){
    this.restore();this.last="";this.marks.forEach(f=>f());
  }
  private surface(s:Skin,color:number,amount:number,rough:number){
    if(!amount)return;
    const key=[s.material.id,color,amount,rough].join("/");
    let mat=this.stains.get(key);
    if(!mat){
      mat=s.material.clone();
      mat.color.lerp(dye.setHex(color),amount);
      mat.roughness=T.MathUtils.lerp(mat.roughness,rough,amount);
      this.stains.set(key,mat);
    }
    s.mesh.material=mat;
    this.changes.push(()=>s.mesh.material=s.material);
  }
  private change(s:Skin,key:string,make:()=>T.BufferGeometry){
    s.mesh.geometry=this.m.geo("condition/"+s.geometry.id+"/"+key,make);
    this.changes.push(()=>s.mesh.geometry=s.geometry);
  }
  sync(s:State,clearHighlight:()=>void){
    this.marks.forEach(f=>f(s));
    const l=s.life,soil=bucket(l.dirt),dry=bucket(1-l.film),teeth=l.sprockets.map(bucket);
    const key=[soil,dry,...teeth,...sides.flatMap(side=>{
      const c=l[side];return [c.padOil,c.rotorOil,c.heatMark,c.bearingL,c.bearingR].map(bucket);
    }),JSON.stringify(l.bolts)].join();
    if(key===this.last)return;
    this.last=key;clearHighlight();this.restore();
    for(const o of this.list){
      const {id,mesh,geometry}=o,side=id.startsWith("front")?"front":"rear",c=l[side],i=mesh.userData.tooth;
      if(mesh.userData.socket){
        const damaged=l.bolts[id]?.socket??0;
        if(damaged>.78){
          const {R,h}=mesh.userData.socket;
          this.change(o,"round",()=>{
            const shape=new T.Shape(),hole=new T.Path();
            shape.absarc(0,0,R,0,tau,false);hole.absarc(0,0,R*.57,0,tau,true);shape.holes.push(hole);
            return new T.ExtrudeGeometry(shape,{depth:h,bevelEnabled:true,bevelThickness:.16,bevelSize:.11,bevelSegments:1,curveSegments:12});
          });
        }
        this.surface(o,0x967660,bucket(damaged)*.72,.62);
      }else if(i!==undefined){
        const n=this.m.d.cogs[i],wear=teeth[i]??0,r=gearR(n);
        if(wear>=.2)this.change(o,"tooth/"+wear,()=>{
          const g=geometry.clone(),v=g.getAttribute("position");
          // Thin just the loaded flank near the tip, leaving pitch circle,
          // spider and spline registration intact.
          for(let j=0;j<v.count;j++){
            const x=v.getX(j),y=v.getY(j),rr=Math.hypot(x,y);
            if(rr<r-1.6)continue;
            const a=Math.atan2(y,x),t=(n*(a/tau+1))%1;
            const load=unit((rr-r+1.6)/4.5)*unit((t-.18)/.45)*wear;
            const u=a-.098*tau/n*load;
            v.setXY(j,(rr-.81*load)*Math.cos(u),(rr-.81*load)*Math.sin(u));
          }
          g.computeVertexNormals();return g;
        });
        this.surface(o,0x57391f,soil*.39,.59);
      }else if(id==="chain"){
        this.surface(o,0x643b1d,Math.min(.9,soil*.81+dry*.15),.84);
      }else if(id.endsWith("Rotor")){
        const oil=bucket(c.rotorOil),heat=bucket(c.heatMark);
        this.surface(o,oil>heat?0x413323:0x584970,Math.max(oil,heat)*.8,oil>heat?.14:.51);
      }else if(/(Inboard|Outboard)$/.test(id)){
        if(this.m.frontWheel.linings.includes(mesh)||this.m.rearWheel.linings.includes(mesh))
          this.surface(o,0x261a16,bucket(c.padOil)*.92,.16);
      }else if(id.endsWith("BearingL")||id.endsWith("BearingR")){
        this.surface(o,0x865435,bucket(id.endsWith("L")?c.bearingL:c.bearingR)*.65,.68);
      }
    }
  }
  dispose(){this.clear();for(const m of this.stains.values())m.dispose();this.stains.clear()}
}

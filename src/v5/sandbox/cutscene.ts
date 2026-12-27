import * as T from "three";
import type {OrbitControls} from "three/examples/jsm/controls/OrbitControls.js";
import type {Bicycle} from "../design/bicycle";
import type {XYZ} from "../design/art";
import {position,leader} from "../design/projection";
import {clamp} from "../physics";
import {ownerOf} from "./workview";
import {overview,solid,type Blueprint,type Piece,type Plate} from "./breakdown";
import {ease,release} from "./release";
import {Batches} from "./batches";

type Unit={
  part:Piece;node:T.Group;home:T.Vector3;box:T.Box3;radius:number;
  push:ReturnType<typeof release>;surfaces:{mesh:T.Mesh;skin:T.Material}[];
};
const origin=new T.Vector3(),Q=new T.Quaternion();
const point=new T.Vector3(),v=new T.Vector3(),delta=new T.Vector3();
const corner=new T.Vector3();
const distance=8;

// Each unit holds a read-only snapshot of local geometry. Never animate
// the live bicycle into pieces: hoses, spoke positions, bolts on the tray,
// workstand state and the original camera must survive a round-trip.
export class Cutscene{
  readonly root=new T.Group();
  readonly units=new Map<string,Unit>();
  private pool:T.InstancedMesh[]=[];
  private materials=new Map<T.Material,T.Material>();
  private lines:T.LineSegments<T.BufferGeometry,T.LineDashedMaterial>;
  private anchors=new Map<string,T.Vector3>();
  private batch:Batches;
  private pickList:T.Mesh[]=[];
  private mode="";
  private active="";
  private size=0;
  private origin=new T.Vector3();
  private pose=new T.Vector3();
  private width=0;
  private height=0;
  private saved;
  private frame=0;
  constructor(readonly atlas:Blueprint,private model:Bicycle,private camera:T.PerspectiveCamera,
    private orbit:OrbitControls,scene:T.Scene){
    this.saved={p:camera.position.clone(),to:orbit.target.clone(),q:camera.quaternion.clone(),max:orbit.maxDistance,
      min:orbit.minDistance,angle:orbit.maxPolarAngle,view:camera.view?{...camera.view}:undefined};
    orbit.minDistance=.65;orbit.maxDistance=39;orbit.maxPolarAngle=Math.PI-.004;
    scene.add(this.root);
    model.root.updateWorldMatrix(true,true);
    const inv=model.root.matrixWorld.clone().invert(),w=atlas.b.w;
    for(const p of atlas.list){
      const node=new T.Group();
      node.name=p.id;node.userData.part=p.id;
      const norm=new T.Vector3(0,0,1),orig=model.items.get(p.id);
      if(orig){
        orig.getWorldQuaternion(Q);
        norm.applyQuaternion(Q).applyQuaternion(model.root.getWorldQuaternion(Q).invert());
      }
      const item={part:p,node,home:new T.Vector3(),box:new T.Box3(),radius:0,push:release(w,p,norm),surfaces:[]};
      this.root.add(node);this.units.set(p.id,item);
    }
    const box=new T.Box3();
    model.root.traverse(m=>{
      if(!(m instanceof T.Mesh)||m.userData.proxy||m.userData.accessory||!m.visible)return;
      for(let parent=m.parent;parent&&parent!==model.root;parent=parent.parent){
        if(!parent.visible||parent.userData.accessory)return;
      }
      const id=solid(w,ownerOf(m,atlas.b)),unit=this.units.get(id);
      if(!unit)return;
      const mesh=m instanceof T.InstancedMesh?m.clone(false):new T.Mesh(m.geometry,m.material);
      if(mesh instanceof T.InstancedMesh){
        this.pool.push(mesh);mesh.computeBoundingBox();box.copy(mesh.boundingBox!);
      }else{
        if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox();
        box.copy(mesh.geometry.boundingBox!);
      }
      if(box.isEmpty())return;
      mesh.matrixAutoUpdate=false;mesh.matrix.multiplyMatrices(inv,m.matrixWorld);
      mesh.userData.part=id;
      mesh.castShadow=false;mesh.receiveShadow=false;
      unit.box.union(box.applyMatrix4(mesh.matrix));
      unit.node.add(mesh);unit.surfaces.push({mesh,skin:m.material});
      this.pickList.push(mesh);
    });
    for(const unit of this.units.values()){
      unit.box.getCenter(unit.home);
      unit.radius=Math.max(1,unit.box.getSize(v).length()*.5);
      for(const {mesh} of unit.surfaces)mesh.matrix.setPosition(point.setFromMatrixPosition(mesh.matrix).sub(unit.home));
    }
    const guides=new T.BufferGeometry();
    guides.setAttribute("position",new T.BufferAttribute(new Float32Array(6*this.units.size),3));
    this.lines=new T.LineSegments(guides,new T.LineDashedMaterial({color:0x278580,dashSize:.035,gapSize:.026,
      opacity:.42,transparent:true,depthWrite:false,toneMapped:false}));
    guides.setAttribute("lineDistance",new T.BufferAttribute(new Float32Array(2*this.units.size),1));
    this.lines.frustumCulled=false;
    this.root.add(this.lines);
    this.batch=new Batches(this.root);
    this.model.root.visible=false;
  }
  resize(width:number,height:number){
    if(this.width===width&&this.height===height)return;
    this.width=width;this.height=height;
    this.atlas.resize(width,height);this.mode="";
  }
  get bounds(){return [...this.units.values()].map(u=>[u.part.id,u.surfaces.length,u.radius])}
  get selected(){return this.units.get(this.atlas.part)}
  get state(){return this.atlas.level+(this.atlas.level===4?this.atlas.part:this.atlas.level===2?this.atlas.group:"")}
  private include(unit:Unit){
    const a=this.atlas;
    return a.level===1||a.level===2&&unit.part.plate===a.group||a.level===4&&unit.part.id===a.part;
  }
  private full(unit:Unit,out:T.Vector3){
    out.copy(unit.home);
    if(this.atlas.level===1){
      out.add(v.set(...overview[unit.part.plate]));
      if(/Axle$|Nut$/.test(unit.part.id))out.z+=this.atlas.b.w.build.quick?-180:193;
      if(/^saddle|^post/.test(unit.part.id))out.add(v.set(-95,212,31));
    }else if(this.atlas.level===2)out.add(unit.push.offset);
    return out;
  }
  private fit(){
    const {atlas:a,camera:c,orbit:o,width:w,height:h}=this;
    c.clearViewOffset();
    const grid=a.level===3;
    o.enablePan=!grid;o.enableZoom=!grid;
    const flank=a.group==="frontBrake"||a.group==="rearBrake";
    let yaw=a.level===1?-.37:a.level===4?-.53:a.group==="driver"?-1.09:
      a.group==="front"||a.group==="rear"?-.964:a.group==="bar"?.89:flank?-2.37:-.7;
    if(grid)yaw=-.64;
    if(a.level===4&&/DiscBolt|Caliper|^left|Outboard|PadPin|LeverBolt|Nut/.test(a.part))yaw=-2.44;
    const elev=a.level===1?.19:grid?.28:.31;
    const extent=new T.Box3(),visible=[...this.units.values()].filter(u=>this.include(u));
    const box=new T.Box3();
    for(const u of visible){
      extent.union(u.box);
      this.full(u,point).sub(u.home);
      extent.union(box.copy(u.box).translate(point));
    }
    extent.getCenter(this.origin);
    const aim=new T.Vector3(Math.sin(yaw)*Math.cos(elev),Math.sin(elev),Math.cos(yaw)*Math.cos(elev));
    c.position.copy(aim).multiplyScalar(distance);
    o.target.set(0,0,0);c.lookAt(origin);
    // Fit both the assembled and fully released pose once. Dragging the
    // slider never pumps the camera or changes the current orbit.
    if(!grid){
      const compact=h<=385,phone=w<650;
      const top=compact?56:phone?119:82,bottom=compact?66:phone?150:112;
      const usableH=Math.max(128,h-top-bottom);
      const screenH=2*distance*Math.tan(c.fov*Math.PI/360);
      const sx=.5*screenH*Math.max(150,w-(phone?14:a.level===2?Math.min(368,Math.max(259,w*.27)):56))/h,sy=.5*screenH*usableH/h;
      const rotate=c.quaternion.clone().invert();
      let width=0;
      for(const u of visible){
        const {min,max}=u.box;
        for(const x of [min.x,max.x])for(const y of [min.y,max.y])for(const z of [min.z,max.z]){
          for(const open of [0,1]){
            const p=corner.set(x,y,z).sub(this.origin);
            if(open)p.add(this.full(u,point).sub(u.home));
            p.applyQuaternion(rotate);
            width=Math.max(width,Math.max(Math.abs(p.x)/sx,Math.abs(p.y)/sy)+p.z/distance);
          }
        }
      }
      this.size=.94/Math.max(1e-5,width);
      c.setViewOffset(w,h,0,(bottom-top)*.5,w,h);
    }
    o.update();c.updateMatrixWorld();
    this.mode=this.state;
  }
  turn(flip=false){
    if(flip){
      const {camera:c,orbit:o}=this;
      c.position.sub(o.target);c.position.x*=-1;c.position.z*=-1;c.position.add(o.target);
      c.lookAt(o.target);o.update();c.updateMatrixWorld();
    }else this.mode="";
    this.atlas.refresh();
  }
  private tint(){
    const {atlas:a}=this;
    const key=a.level+"/"+a.part;
    if(this.active===key)return;
    this.active=key;
    for(const u of this.units.values()){
      const active=a.level===2&&a.part===u.part.id||a.level===1&&u.part.plate===a.group;
      for(const {mesh,skin} of u.surfaces){
        if(!active||!(skin instanceof T.MeshStandardMaterial)){mesh.material=skin;continue}
        if(!this.materials.has(skin)){
          const glow=skin.clone();glow.emissive.setHex(0x007f74);glow.emissiveIntensity=.42;
          this.materials.set(skin,glow);
        }
        mesh.material=this.materials.get(skin)!;
      }
    }
  }
  private plates(){
    const {atlas:a,camera:c,width:w,height:h}=this;
    const {columns,rows,pad,top,bottom}=a.grid;
    const cw=(w-2*pad)/columns,ch=(h-top-bottom)/rows;
    const px=2*distance*Math.tan(c.fov*Math.PI/360)/h;
    a.cells.forEach((it,i)=>{
      const u=this.units.get(it.id)!;
      const x=pad+cw*(i%columns+.5),y=top+ch*(Math.floor(i/columns)+.5)-12;
      u.node.visible=true;
      u.node.position.set((x-w*.5)*px,(h*.5-y)*px,-distance).applyQuaternion(c.quaternion).add(c.position);
      const scale=Math.max(13,Math.min(cw-22,ch-35))*.45*px/u.radius;
      u.node.scale.setScalar(scale);
    });
  }
  update(){
    const {atlas:a,camera:c}=this;
    if(this.mode!==this.state)this.fit();
    c.updateMatrixWorld();
    this.tint();this.anchors.clear();this.batch.reset();
    const guides=this.lines.geometry,attr=guides.attributes.position,l=guides.attributes.lineDistance;
    let count=0;
    const k=this.size;
    for(const unit of this.units.values()){
      const {node,part,home,push}=unit;
      node.visible=this.include(unit);
      if(!node.visible)continue;
      const at=node.position.copy(home).sub(this.origin).multiplyScalar(k);
      node.scale.setScalar(k);
      delta.copy(at);
      if(a.level===1){
        const f=ease(a.spread);
        at.addScaledVector(this.full(unit,point).sub(home),f*k);
      }
      if(a.level===2){
        const t=clamp((a.spread-push.stage*.132)/.58,0,1);
        const first=ease(t/.45),last=ease((t-.36)/.64);
        at.addScaledVector(push.initial,(first-last)*k).addScaledVector(push.offset,last*k);
      }
      const show=a.level===1?part.id===a.part:a.level===2&&(part.id===a.part||
        !/(Spoke|Nipple)\d+$/.test(part.id)&&!part.id.includes("DiscBolt"));
      if(show&&a.guides&&delta.distanceToSquared(at)>.00065){
        attr.setXYZ(count,delta.x,delta.y,delta.z);l.setX(count++,0);
        attr.setXYZ(count,at.x,at.y,at.z);l.setX(count++,delta.distanceTo(at));
      }
      if(a.level===1||a.level===2)this.anchors.set(part.id,at);
    }
    if(a.level===3)this.plates();
    guides.setDrawRange(0,count);
    if(count)attr.needsUpdate=l.needsUpdate=true;
    this.lines.visible=count>0;
    this.root.updateWorldMatrix(true,true);
    for(const mesh of this.pickList)mesh.visible=true;
    if(a.level<=2)this.batch.sync();
    this.frame++;
  }
  select(ray:T.Raycaster){
    const a=this.atlas;
    if(a.level>2)return;
    for(const hit of ray.intersectObject(this.root,true)){
      const m=hit.object,id=m.userData.part;
      if(!id||!m.parent?.visible||!m.visible&&hit.instanceId!==-1)continue;
      if(id===a.part)a.focus(id,(a.level===1?2:4));
      else a.focus(id);
      return true;
    }
  }
  overlay(parent:HTMLElement){
    const a=this.atlas,w=this.width,h=this.height;
    if(a.level>2)return;
    const box=parent.getBoundingClientRect();
    const bars=Array.from(parent.querySelectorAll<HTMLElement>(".ex-toolbar,.ex-lower,.ex-info"),t=>t.getBoundingClientRect());
    const labels=Array.from(parent.querySelectorAll<HTMLElement>("[data-piece]"));
    if(a.level===2&&w>=760&&h>408){
      const list=labels.flatMap(label=>{
        const id=label.dataset.piece!,p=this.anchors.get(id);
        if(!p){label.hidden=true;return []}
        this.pose.copy(p).project(this.camera);
        const x=(this.pose.x+1)*w*.5,y=(1-this.pose.y)*h*.5;
        label.hidden=x<0||y<0||x>w||y>h||Math.abs(this.pose.z)>1;
        return label.hidden?[]:[{label,x,y}];
      });
      const max=Math.max(2,Math.floor((h-216)/39));
      for(const item of list.slice(2*max))item.label.hidden=true;
      const shown=list.slice(0,max*2).sort((u,v)=>u.x-v.x),mid=Math.ceil(shown.length/2);
      for(const [k,axis] of [shown.slice(0,mid),shown.slice(mid)].entries()){
        if(!axis.length)continue;
        axis.sort((u,v)=>u.y-v.y);
        const low=124,high=h-112;
        const gap=Math.min(54,Math.max(39,(high-low)/Math.max(1,axis.length)));
        const centres=axis.map(({y},i)=>clamp(y,low+gap*i,high-gap*(axis.length-1-i)));
        for(let i=1;i<centres.length;i++)centres[i]=Math.max(centres[i],centres[i-1]+gap);
        for(const [i,{label,x,y}] of axis.entries()){
          const left=clamp(w*.096,79,176),base=k?w-left:left;
          const u=clamp(base,label.offsetWidth*.5+7,w-label.offsetWidth*.5-7),t=centres[i];
          position(label,u,t);leader(label,x-u,y-t);
        }
      }
      return;
    }
    const bounds=bars.map(r=>({x:r.left-box.x,y:r.top-box.y,r:r.right-box.x,b:r.bottom-box.y}));
    const max=w<410||h<385?3:w<740?5:14;
    for(const [i,label] of labels.entries()){
      if(i>=max){label.hidden=true;continue}
      const id=label.dataset.piece!,p=this.anchors.get(id);
      if(!p){label.hidden=true;continue}
      this.pose.copy(p).project(this.camera);
      const x=(this.pose.x+1)*w*.5,y=(1-this.pose.y)*h*.5;
      label.hidden=x<0||y<0||x>w||y>h||Math.abs(this.pose.z)>1;
      if(label.hidden)continue;
      const dx=label.offsetWidth/2+3,dy=label.offsetHeight/2+4,dir=x>w*.5?1:-1;
      let shown=false;
      for(const d of [61,96,132,177,223]){
        for(const [i,j] of [[1,-1],[1,1],[-1,-1],[-1,1],[0,-1],[0,1],[1,0],[-1,0]]){
          const u=clamp(x+d*i*dir,dx+8,w-8-dx),v=clamp(y+d*j*.72,dy+7,h-7-dy);
          if(Math.abs(x-u)<dx+4&&Math.abs(y-v)<dy+4)continue;
          if(bounds.some(t=>u+dx>t.x&&u-dx<t.r&&v+dy>t.y&&v-dy<t.b))continue;
          bounds.push({x:u-dx,y:v-dy,r:u+dx,b:v+dy});
          position(label,u,v);leader(label,x-u,y-v);shown=true;break;
        }
        if(shown)break;
      }
      if(!shown)label.hidden=true;
    }
  }
  dispose(){
    this.batch.dispose();
    this.lines.geometry.dispose();this.lines.material.dispose();
    for(const mat of this.materials.values())mat.dispose();
    for(const p of this.pool)p.dispose();
    this.root.removeFromParent();this.model.root.visible=true;
    const {camera:c,orbit:o,saved}=this;
    o.enablePan=true;o.enableZoom=true;
    o.maxPolarAngle=saved.angle;o.minDistance=saved.min;o.maxDistance=saved.max;
    c.position.copy(saved.p);c.quaternion.copy(saved.q);o.target.copy(saved.to);
    c.clearViewOffset();
    if(saved.view?.enabled){
      const {fullWidth,fullHeight,offsetX,offsetY,width,height}=saved.view;
      c.setViewOffset(fullWidth,fullHeight,offsetX,offsetY,width,height);
    }
    o.update();c.updateMatrixWorld();
  }
}

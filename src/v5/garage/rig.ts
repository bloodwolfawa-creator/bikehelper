import * as T from "three";
import {RoundedBoxGeometry} from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type {TestBike} from "../runtime";
import {splineProfile} from "./spline";
import type {Gesture} from "./model";

export const ink="#122a35",black="#111921",gun="#354859",rubber="#24323b",grey="#718995",silver="#b7c8d2",bright="#e3eef3",
  teal="#008b83",aqua="#6ae2d1",amber="#ffac3d",red="#e65037",blue="#286b99",brass="#cb8c39";
export type XYZ=[number,number,number];
export type Node=T.Group;
type Mount={root:Node;point:T.Vector3;offset:[number,number];radius:number};
const up=new T.Vector3(0,1,0);
const metallic=new Set([gun,grey,silver,bright,brass]);
const material=(color:string)=>new T.MeshStandardMaterial({color,roughness:metallic.has(color)?.47:.61,
  metalness:metallic.has(color)?.65:.11,envMapIntensity:metallic.has(color)?.52:.79});

// Reuse the bike's renderer and softbox environment. The unit is a drawing
// unit on the work mat. Sizes of small parts are enlarged for handling.
export class Rig{
  scene=new T.Scene();
  camera=new T.OrthographicCamera(-500,500,268,-268,10,4200);
  stage=new T.Group();
  root=new T.Group();
  points=new Map<string,Mount>();
  items=new Map<string,Node>();
  private geometries=new Map<string,T.BufferGeometry>();
  private coatings=new Map<string,T.Material>();
  private ground:T.Mesh;
  private key=new T.DirectionalLight(0xfff4df,1.83);
  private ray=new T.Raycaster();
  private pointerNdc=new T.Vector2();
  private m=new T.Vector3();
  private sceneScale=1;
  private release=new Set<T.Texture>();
  private stored=new Map<Node,{position:T.Vector3;rotation:T.Euler}>();
  private moving=new Map<string,(q:number)=>void>();
  before?:()=>void;
  feedback="";
  view={yaw:0,pitch:0,zoom:1,x:0,y:0};
  mounted?:()=>void;
  projected(matrix:T.Matrix4,dx=0,dy=0,dz=0){
    const c=this.b.canvas,p=new T.Vector3(dx,dy,dz).applyMatrix4(matrix).project(this.b.camera);
    return p.set(500+p.x*c.clientWidth/(2*this.sceneScale),255+p.y*c.clientHeight/(2*this.sceneScale),0);
  }
  holding=true;
  brace?:(holding:boolean)=>void;
  readonly portrait:boolean;
  private bounds?:[number,number];
  constructor(public b:TestBike){
    this.portrait=this.isPortrait();
    this.camera.position.z=2100;
    this.scene.environment=b.scene.environment;
    const fill=new T.DirectionalLight(0xbedfff,1.29);
    fill.position.set(650,-215,480);
    this.key.position.set(-450,750,1150);
    this.key.castShadow=true;
    Object.assign(this.key.shadow.camera,{near:20,far:2500,left:-650,right:650,top:600,bottom:-600});
    this.key.shadow.mapSize.set(1024,1024);this.key.shadow.normalBias=1.5;this.key.shadow.bias=-.0002;
    this.key.shadow.radius=3;
    this.scene.add(this.stage,this.key,fill,new T.HemisphereLight(0xf2fcff,0x9caeb4,1.19));
    this.stage.add(this.root);this.root.position.set(-500,-255,0);
    const ground=this.ground=new T.Mesh(new T.PlaneGeometry(2600,1500),new T.ShadowMaterial({opacity:.09,color:0x0d433f}));
    this.geometries.set("floor",ground.geometry);this.coatings.set("floor",ground.material);
    ground.position.set(0,0,-146);ground.receiveShadow=true;this.scene.add(ground);
  }
  private geo(key:string,create:()=>T.BufferGeometry){
    let g=this.geometries.get(key);
    if(!g){g=create();this.geometries.set(key,g)}
    return g;
  }
  private mesh(root:Node,g:T.BufferGeometry,c:string,p:XYZ){
    let m=this.coatings.get(c);
    if(!m){m=material(c);this.coatings.set(c,m)}
    const obj=new T.Mesh(g,m);
    obj.castShadow=true;obj.receiveShadow=true;obj.position.set(...p);root.add(obj);
    return obj;
  }
  group(parent:Node,x=0,y=0,z=0,part?:string){
    const node=new T.Group();node.position.set(x,y,z);parent.add(node);
    if(part){node.userData.part=part;this.items.set(part,node)}
    return node;
  }
  at(id:string,root:Node,point:XYZ=[0,0,0],offset:[number,number]=[80,-60],radius=36){
    this.points.set(id,{root,point:new T.Vector3(...point),offset,radius});
  }
  onDrag(id:string,move:(q:number)=>void){this.moving.set(id,move)}
  box(r:Node,c:string,p:XYZ,size:XYZ,round=0,angle=0){
    const g=round?this.geo("r"+size+"/"+round,()=>new RoundedBoxGeometry(...size,2,round)):
      this.geo("cube",()=>new T.BoxGeometry());
    const ob=this.mesh(r,g,c,p);if(!round)ob.scale.set(...size);ob.rotation.z=angle;return ob;
  }
  disk(r:Node,c:string,p:XYZ,radius:number,depth:number,edges=56,rotation=0){
    const g=this.geo("d"+edges,()=>new T.CylinderGeometry(1,1,1,edges).rotateX(Math.PI/2));
    const ob=this.mesh(r,g,c,p);
    ob.scale.set(radius,radius,depth);ob.rotation.z=rotation;return ob;
  }
  ring(r:Node,c:string,p:XYZ,radius:number,tube:number,n=72){
    const g=this.geo("ring"+tube+"/"+radius+"/"+n,()=>new T.TorusGeometry(radius,tube,10,n));
    return this.mesh(r,g,c,p);
  }
  washer(r:Node,c:string,p:XYZ,radius:number,hole:number,depth:number,n=48){
    const g=this.geo("wash"+[radius,hole,depth,n],()=>{
      const shape=new T.Shape(),inner=new T.Path();
      shape.absarc(0,0,radius,0,Math.PI*2,false);
      inner.absarc(0,0,hole,0,Math.PI*2,true);shape.holes.push(inner);
      return new T.ExtrudeGeometry(shape,{depth,bevelEnabled:false,curveSegments:n/2}).translate(0,0,-depth/2);
    });
    return this.mesh(r,g,c,p);
  }
  rod(r:Node,c:string,a:XYZ,b:XYZ,radius:number,sides=16){
    const v=new T.Vector3(...b).sub(new T.Vector3(...a));
    const m=this.mesh(r,this.geo("tube"+sides,()=>new T.CylinderGeometry(1,1,1,sides)),c,
      [(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2]);
    m.scale.set(radius,v.length(),radius);m.quaternion.setFromUnitVectors(up,v.normalize());return m;
  }
  path(r:Node,c:string,radius:number,...points:XYZ[]){
    const g=this.geo("line"+points+"/"+radius,()=>new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p))),36,radius,10,false));
    return this.mesh(r,g,c,[0,0,0]);
  }
  bolt(r:Node,p:XYZ,size=12){
    this.disk(r,gun,p,size*1.12,size*.57);
    this.disk(r,silver,[p[0],p[1],p[2]+size*.24],size,size*.48);
    this.disk(r,black,[p[0],p[1],p[2]+size*.5],size*.55,1,6);
  }
  label(r:Node,text:string,p:XYZ,width:number,height=22,c="#1b4148",bg=""){
    const key="font"+[text,width,height,c,bg];
    if(!this.coatings.has(key)){
      const canvas=document.createElement("canvas");
      canvas.width=Math.ceil(width*3);canvas.height=Math.ceil(height*3);
      const ctx=canvas.getContext("2d")!;
      if(bg){ctx.fillStyle=bg;ctx.fillRect(0,0,canvas.width,canvas.height)}
      ctx.fillStyle=c;ctx.textAlign="center";ctx.textBaseline="middle";
      ctx.font="bold "+Math.round(height*2.15)+"px system-ui,Microsoft YaHei,sans-serif";
      ctx.fillText(text,width*1.5,height*1.46,width*2.95);
      const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;this.release.add(map);
      this.coatings.set(key,new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,toneMapped:false}));
    }
    const o=this.mesh(r,this.geo("plane",()=>new T.PlaneGeometry(1,1)),key,p);o.scale.set(width,height,1);o.castShadow=false;return o;
  }
  freehub(r:Node,c:string,p:XYZ,depth:number){
    const g=this.geo("spline"+depth,()=>{
      const shape=new T.Shape(splineProfile(false).map(([x,y])=>new T.Vector2(x,y)));
      const axle=new T.Path();axle.absarc(0,0,10,0,Math.PI*2,true);shape.holes.push(axle);
      return new T.ExtrudeGeometry(shape,{depth,bevelEnabled:true,bevelSize:.32,bevelThickness:.38,bevelSegments:1}).translate(0,0,-depth/2);
    });
    return this.mesh(r,g,c,p);
  }
  gear(r:Node,c:string,p:XYZ,radius:number,teeth:number,hole=16,depth=6,keyed=false){
    const key="gear"+[radius,teeth,hole,depth,keyed];
    const g=this.geo(key,()=>{
      const shape=new T.Shape(),inner=new T.Path();
      const h=Math.min(radius*.11,12);
      for(let i=0;i<teeth;i++)for(const [a,d] of [[0,0],[.19,.08],[.32,.93],[.48,1],[.64,.96],[.81,.07]]){
        const theta=(i+a)*Math.PI*2/teeth,t=radius-h*(1-d);
        if(i===0&&a===0)shape.moveTo(t,0);else shape.lineTo(Math.cos(theta)*t,Math.sin(theta)*t);
      }
      shape.closePath();
      if(keyed)inner.setFromPoints(splineProfile(true).map(([x,y])=>new T.Vector2(x,y)));
      else inner.absarc(0,0,hole,0,Math.PI*2,true);
      shape.holes.push(inner);
      if(radius-hole>29){
        for(let i=0;i<6;i++){
          const path=new T.Path(),theta=i*Math.PI/3,rad=(radius+hole)*.46;
          path.absarc(Math.cos(theta)*rad,Math.sin(theta)*rad,Math.min(.32*(radius-hole),.32*rad),0,Math.PI*2,true);
          shape.holes.push(path);
        }
      }
      return new T.ExtrudeGeometry(shape,{depth,bevelEnabled:true,bevelSize:.6,bevelThickness:.7,bevelSegments:1,curveSegments:12}).translate(0,0,-depth/2);
    });
    return this.mesh(r,g,c,p);
  }
  isPortrait(){return this.b.canvas.clientWidth*1.12<this.b.canvas.clientHeight}
  fit(width:number,height:number){
    if(this.portrait)this.bounds=[width,height];
  }
  // Relocate the two work surfaces together with their attachment points.
  // The transforms sit outside the objects the user actually moves.
  stack(left:number,right:number,offset=215,divider=530,width=605,height=915){
    if(!this.portrait)return;
    this.fit(width,height);
    const content=[...this.root.children];
    const top=this.group(this.root,500-left,offset);
    const bottom=this.group(this.root,500-right,-offset);
    for(const child of content)(child.position.x<divider?top:bottom).add(child);
  }
  lay(yaw=0,pitch=0,zoom=1,x=0,y=0){
    if(this.mounted){
      Object.assign(this.view,{yaw,pitch,zoom,x,y});
      yaw=pitch=x=y=0;zoom=1;
    }
    this.stage.rotation.set(pitch,yaw,0);
    const {clientWidth:w,clientHeight:h}=this.b.canvas;
    const [a,d]=this.bounds??[w<650?934:1040,h<420?555:603];
    const s=this.sceneScale=Math.max(.01,Math.min(w/a,(h-(this.bounds?80:0))/d)*zoom);
    this.stage.position.set(x/s,-y/s,0);
    Object.assign(this.camera,{left:-w/(2*s),right:w/(2*s),top:h/(2*s),bottom:-h/(2*s)});
    this.camera.updateProjectionMatrix();
  }
  paint(){
    this.before?.();
    const renderer=this.b.renderer;
    if(!this.mounted){renderer.render(this.scene,this.camera);return}
    if(!this.b.body||!this.b.canvas.clientHeight)return;
    this.mounted();
    this.ground.visible=false;
    // The overlay is a transparent pass on the very same WebGL context.
    const clear=renderer.autoClear;
    try{renderer.autoClear=false;renderer.clearDepth();renderer.render(this.scene,this.camera)}
    finally{renderer.autoClear=clear}
  }
  screen(id:string){
    const p=this.points.get(id);if(!p)return;
    const c=this.b.canvas;
    const v=this.m.copy(p.point).applyMatrix4(p.root.matrixWorld).project(this.camera);
    return {x:(v.x+1)*c.clientWidth*.5,y:(1-v.y)*c.clientHeight*.5,z:v.z,offset:p.offset,radius:p.radius*this.sceneScale};
  }
  pivot(id:string){
    const o=this.items.get(id);if(!o)return;
    const c=this.b.canvas,v=this.m.setFromMatrixPosition(o.matrixWorld).project(this.camera);
    return {x:(v.x+1)*c.clientWidth*.5,y:(1-v.y)*c.clientHeight*.5};
  }
  hit(x:number,y:number){
    const c=this.b.canvas;
    this.pointerNdc.set(x/c.clientWidth*2-1,1-y/c.clientHeight*2);
    this.ray.setFromCamera(this.pointerNdc,this.camera);
    for(const hit of this.ray.intersectObject(this.root,true)){
      let ob:T.Object3D|null=hit.object;
      for(;ob;ob=ob.parent)if(ob.userData.part)return String(ob.userData.part);
    }
  }
  // Move the actual tool or component while the user's finger is down.
  // Its rest pose belongs to the current mechanical state, never to a drag.
  drag(id:string,gesture:Gesture,q:number){
    if(this.moving.has(id)){this.moving.get(id)!(q);return}
    const o=this.items.get(id);
    if(!o)return;
    if(!this.stored.has(o))this.stored.set(o,{position:o.position.clone(),rotation:o.rotation.clone()});
    const saved=this.stored.get(o)!;
    o.position.copy(saved.position);o.rotation.copy(saved.rotation);
    if(gesture==="turn"||gesture==="cw"||gesture==="ccw"||gesture==="spin")o.rotation.z-=q;
    if(["right","left","slide","rock","scrub","plunge"].includes(gesture))o.position.x+=q*(gesture==="rock"?7:52);
    if(["up","down","pump"].includes(gesture))o.position.y-=q*48;
  }
  dispose(){
    this.key.shadow.dispose();for(const g of this.geometries.values())g.dispose();
    for(const m of this.coatings.values())m.dispose();
    for(const t of this.release)t.dispose();
    this.scene.clear();
  }
}

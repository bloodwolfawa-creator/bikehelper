import * as T from "three";
import {Raster,updateVisible} from "../render/raster";
import {plateProfile} from "./chainShape";
import type {XY} from "../design/geometry";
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

// Keep the return stroke when a successful operation replaces the scene.
// Only scalar state survives the hand-off. Never retain the old meshes.
export class Rebound {
  travel=0;
  peak=0;
  target=0;
  private time=0;
  constructor(readonly limit:number,readonly duration:number,
    private pose:(travel:number,peak:number)=>void){}
  load(travel:number,now=performance.now()){
    this.advance(now);
    this.target=Math.min(this.limit,Math.max(0,travel));
    this.travel=Math.max(this.travel,this.target);
    this.peak=Math.max(this.peak,this.travel);
  }
  carry(previous:{travel:number;peak:number},now=performance.now()){
    this.time=now;
    this.travel=Math.min(this.limit,previous.travel);
    this.peak=Math.min(this.limit,previous.peak);
  }
  reset(){this.target=this.travel=this.peak=0}
  advance(now=performance.now()){
    const dt=Math.max(0,now-this.time);
    this.time=now;
    if(this.travel>this.target){
      const next=Math.max(0,Math.sqrt(this.travel/this.limit)-dt/this.duration);
      this.travel=Math.max(this.target,next*next*this.limit);
    }
    this.pose(this.travel,this.peak);
    return this.travel>this.target;
  }
}

// Reuse the bike's renderer and softbox environment. The unit is a drawing
// unit on the work mat. Sizes of small parts are enlarged for handling.
// Retain only the last retired bicycle's immutable CPU buffers. A geometry
// is removed from this pool when taken. Two active fits never share writable
// attributes, materials, poses or tools. dispose() still releases GPU storage.
const retired=new WeakMap<HTMLCanvasElement,Map<string,T.BufferGeometry>>();
const reusable=(key:string)=>!/^(wrap|condition|hose|coil|cam-track|floor)/.test(key);

export class Rig{
  scene=new T.Scene();
  camera=new T.OrthographicCamera(-500,500,268,-268,10,4200);
  stage=new T.Group();
  root=new T.Group();
  points=new Map<string,Mount>();
  items=new Map<string,Node>();
  private geometries=new Map<string,T.BufferGeometry>();
  protected coatings=new Map<string,T.Material>();
  private ground:T.Mesh;
  private key=new T.DirectionalLight(0xfff4df,1.83);
  private ray=new T.Raycaster();
  private pointerNdc=new T.Vector2();
  private m=new T.Vector3();
  private sceneScale=1;
  private release=new Set<T.Texture>();
  private moving=new Map<string,(q:number)=>void>();
  // A linkage always uses its two seats. Moving its parent or stacking
  // work surfaces on a phone must never leave a line at the old origin.
  private followers:(()=>void)[]=[];
  follow(f:()=>void){this.followers.push(f)}
  pin(parent:Node,child:Node,local:XYZ){
    const p=new T.Vector3();
    return ()=>parent.worldToLocal(child.localToWorld(p.set(...local)));
  }
  stay(parent:Node,c:string,a:XYZ,b:XYZ,radius:number,sides=14){
    const rod=this.rod(parent,c,a,b,radius,sides),v=new T.Vector3();
    return (from:XYZ,to:XYZ)=>{
      v.set(to[0]-from[0],to[1]-from[1],to[2]-from[2]);
      rod.scale.y=Math.max(.001,v.length());
      rod.position.set(...from).addScaledVector(v,.5);
      rod.quaternion.setFromUnitVectors(up,v.normalize());
    };
  }
  // Sweep a single reusable tube along moving attachments. Keep tangents
  // local to each ferrule. No new geometry is allocated while dragging.
  hose(parent:Node,c:string,radius:number,from:Node,a:XYZ,out:XYZ,to:Node,b:XYZ,into:XYZ,shape?:(at:T.Vector3[])=>void){
    const curve=new T.CubicBezierCurve3();
    const pinA=this.pin(parent,from,a),pinB=this.pin(parent,to,b);
    const control=(p:XYZ,d:XYZ):XYZ=>[p[0]+d[0],p[1]+d[1],p[2]+d[2]];
    const first=this.pin(parent,from,control(a,out)),last=this.pin(parent,to,control(b,into));
    const segments=36,sides=9,geo=new T.TubeGeometry(new T.LineCurve3(new T.Vector3(),up),segments,radius,sides,false);
    this.geometries.set("hose/"+geo.id,geo);
    const obj=this.mesh(parent,geo,c,[0,0,0]);obj.name="hose";obj.frustumCulled=false;
    // TubeGeometry's placeholder axis is not its moving centreline.
    obj.userData.centreline=curve;
    const {position,normal}=geo.attributes;
    const prev=[curve.v0,curve.v1,curve.v2,curve.v3];
    const p=new T.Vector3(),axis=p.clone(),u=p.clone(),v=p.clone(),rad=p.clone(),old=p.clone();
    let changed=true;
    this.follow(()=>{
      const at=[pinA(),first(),last(),pinB()];
      shape?.(at);
      if(!changed&&prev.every((z,i)=>z.distanceToSquared(at[i])<1e-10))return;
      changed=false;prev.forEach((z,i)=>z.copy(at[i]));
      for(let i=0;i<=segments;i++){
        const t=i/segments;
        curve.getPoint(t,p);
        axis.subVectors(curve.v1,curve.v0).multiplyScalar((1-t)**2);
        axis.addScaledVector(rad.subVectors(curve.v2,curve.v1),2*t*(1-t));
        axis.addScaledVector(rad.subVectors(curve.v3,curve.v2),t*t).normalize();
        if(!i||Math.abs(axis.dot(old))>.997)old.set(0,0,1);
        if(Math.abs(axis.dot(old))>.997)old.copy(up);
        u.crossVectors(old,axis).normalize();v.crossVectors(axis,u);old.copy(v);
        for(let j=0;j<=sides;j++){
          const angle=j*2*Math.PI/sides,k=i*(sides+1)+j;
          rad.copy(u).multiplyScalar(-Math.cos(angle)).addScaledVector(v,Math.sin(angle));
          normal.setXYZ(k,rad.x,rad.y,rad.z);
          position.setXYZ(k,p.x+radius*rad.x,p.y+radius*rad.y,p.z+radius*rad.z);
        }
      }
      position.needsUpdate=normal.needsUpdate=true;
      geo.computeBoundingSphere();if(geo.boundingBox)geo.computeBoundingBox();
    });
    return obj;
  }
  private skin(color:string){
    let m=this.coatings.get(color);
    if(!m){m=material(color);this.coatings.set(color,m)}
    return m;
  }
  instances(r:Node,c:string,shape:"roller"|"plate"|"link",count:number){
    const geo=shape==="roller"?this.geo("pin",()=>new T.CylinderGeometry(1,1,1,12).rotateX(Math.PI/2)):
      shape==="link"?this.geo("link",()=>{
        const outline=new T.Shape(plateProfile().map(p=>new T.Vector2(...p)));
        const solid=new T.ExtrudeGeometry(outline,{depth:.67,bevelThickness:.165,bevelSize:.09,bevelSegments:1,bevelEnabled:true});
        return solid.translate(0,0,-.335).scale(1/20.74,1/8.04,1);
      }):
      this.geo("plate",()=>new RoundedBoxGeometry(1,1,1,1,.17));
    const obj=new T.InstancedMesh(geo,this.skin(c),count);
    obj.instanceMatrix.setUsage(T.DynamicDrawUsage);
    obj.castShadow=obj.receiveShadow=true;obj.frustumCulled=false;
    this.batches.push(obj);r.add(obj);return obj;
  }
  protected batches:T.InstancedMesh[]=[];
  before?:()=>void;
  spring?:Rebound;
  returning=false;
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
  // Transfer immutable shapes by their dimensioned keys on a re-fit. The
  // previous rig still disposes every resource that the new one did not take.
  // Deformable guides, hose paths and bar tape belong to one particular fit.
  private recycle=false;
  private source?:Map<string,T.BufferGeometry>;
  protected takeShapes(previous?:Rig){
    this.recycle=true;
    this.source=previous?.geometries??retired.get(this.b.canvas);
    if(this.b.canvas)retired.delete(this.b.canvas);
  }
  protected endShapes(){this.source=undefined}
  geo(key:string,create:()=>T.BufferGeometry){
    let g=this.geometries.get(key);
    if(!g){
      const source=this.source;
      if(source&&reusable(key)){
        g=source.get(key);
        if(g)source.delete(key);
      }
      g??=create();this.geometries.set(key,g);
    }
    return g;
  }
  mesh(root:Node,g:T.BufferGeometry,c:string,p:XYZ){
    const obj=new T.Mesh(g,this.skin(c));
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
  sphere(r:Node,c:string,p:XYZ,radius:number,n=24){
    const g=this.geo("sph"+n,()=>new T.SphereGeometry(1,n,n/2));
    const mesh=this.mesh(r,g,c,p);mesh.scale.setScalar(radius);return mesh;
  }
  half(r:Node,c:string,y:number,outer:number,bore:number,h:number){
    const geo=this.geo("half"+[outer,bore,h],()=>{
      const shape=new T.Shape();
      shape.absarc(0,0,outer,0,Math.PI,false);shape.lineTo(-bore,0);
      shape.absarc(0,0,bore,Math.PI,0,true);shape.closePath();
      return new T.ExtrudeGeometry(shape,{depth:h,bevelEnabled:false,curveSegments:27}).translate(0,0,-h/2);
    });
    const shell=this.mesh(r,geo,c,[0,y,0]);shell.rotation.x=-Math.PI/2;return shell;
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
  dropout(r:Node,c:string,p:XYZ,radius:number,hole:number,depth:number,quick:boolean){
    if(!quick)return this.washer(r,c,p,radius,hole,depth);
    // The QR axle must leave downwards with its skewer still in place.
    const g=this.geo("drop"+[radius,hole,depth],()=>{
      const shape=new T.Shape(),end=-radius*.59;
      shape.moveTo(-radius,end);shape.lineTo(-radius,0);
      shape.absarc(0,0,radius,Math.PI,0,true);
      shape.lineTo(radius,end);shape.lineTo(hole,end);shape.lineTo(hole,0);
      shape.absarc(0,0,hole,0,Math.PI,false);
      shape.lineTo(-hole,end);shape.closePath();
      return new T.ExtrudeGeometry(shape,{depth,bevelEnabled:false,curveSegments:20}).translate(0,0,-depth/2);
    });
    return this.mesh(r,g,c,p);
  }
  shape(p:Node,c:string,a:XYZ,outline:XY[],thickness:number,bevel=0,holes:XYZ[]=[],windows:XY[][]=[]){
    const g=this.geo("shape"+JSON.stringify([outline,thickness,bevel,holes,windows]),()=>{
      const s=new T.Shape(outline.map(([x,y])=>new T.Vector2(x,y)));
      s.closePath();
      for(const [x,y,r] of holes){
        const h=new T.Path();h.absarc(x,y,r,0,Math.PI*2,true);s.holes.push(h);
      }
      for(const loop of windows){
        const path=new T.Path(loop.map(([x,y])=>new T.Vector2(x,y)));
        path.closePath();s.holes.push(path);
      }
      return new T.ExtrudeGeometry(s,{depth:thickness-2*bevel,bevelEnabled:bevel>0,bevelSegments:2,
        bevelSize:bevel,bevelThickness:bevel,curveSegments:18}).translate(0,0,bevel-thickness/2);
    });
    return this.mesh(p,g,c,a);
  }
  washer(r:Node,c:string,p:XYZ,radius:number,hole:number,depth:number,n=48,vents=0){
    const g=this.geo("wash"+[radius,hole,depth,n,vents],()=>{
      const shape=new T.Shape(),inner=new T.Path();
      shape.absarc(0,0,radius,0,Math.PI*2,false);
      inner.absarc(0,0,hole,0,Math.PI*2,true);shape.holes.push(inner);
      // Perforations have side walls and reveal the surface behind the
      // rotor from either side. No detached painted dots in a cutaway.
      for(let j=0;j<vents;j++){
        const angle=j*2*Math.PI/vents,d=radius*(j%2?.91:.83);
        const vent=new T.Path();
        for(let i=0;i<10;i++){
          const a=-i*2*Math.PI/10;
          const x=Math.cos(angle)*d+Math.cos(a)*radius*.029;
          const y=Math.sin(angle)*d+Math.sin(a)*radius*.029;
          if(i)vent.lineTo(x,y);else vent.moveTo(x,y);
        }
        vent.closePath();shape.holes.push(vent);
      }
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
  linkPlate(r:Node,c:string,side:number){
    const g=this.geo("connector",()=>{
      const plate=new T.Shape(),slot=new T.Path();
      plate.moveTo(0,-26);plate.lineTo(108,-26);
      plate.absarc(108,0,26,-Math.PI/2,Math.PI/2,false);
      plate.lineTo(0,26);plate.absarc(0,0,26,Math.PI/2,1.5*Math.PI,false);
      slot.moveTo(90,-10);slot.lineTo(108,-10);
      slot.absarc(108,0,10,-Math.PI/2,Math.PI/2,false);
      slot.lineTo(90,10);slot.absarc(80,0,Math.SQRT2*10,Math.PI/4,7*Math.PI/4,false);
      plate.holes.push(slot);
      return new T.ExtrudeGeometry(plate,{depth:8,bevelSegments:2,bevelSize:.8,bevelThickness:.8,curveSegments:14}).translate(0,0,-4);
    });
    const obj=this.mesh(r,g,c,[0,0,-side*21]);
    obj.rotation.z=side===1?Math.PI:0;
    return obj;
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
    // Cross-panel hoses already resolve both endpoints in root space.
    // Reparenting their mesh as well would apply the top offset twice.
    for(const child of content)if(child.name!=="hose")(child.position.x<divider?top:bottom).add(child);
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
  updateAttachments(){for(const update of this.followers)update()}
  private image?:Raster;
  paint(){
    this.returning=this.spring?.advance()??false;
    this.before?.();
    this.updateAttachments();
    if(this.b.softwareDisplay){
      const c=this.b.canvas,w=c.clientWidth,h=c.clientHeight;
      if(!w||!h)return;
      if(this.mounted){
        if(!this.b.body)return;
        this.mounted();this.ground.visible=false;
      }
      const image=this.image??=new Raster(this.scene,this.mounted?document.createElement("canvas"):c);
      this.camera.updateMatrixWorld();updateVisible(this.scene);
      image.draw(this.camera,w,h,this.sceneScale,true,this.returning);
      if(this.mounted)c.getContext("2d")!.drawImage(image.canvas,0,0,c.width,c.height);
      return;
    }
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
      // Raycaster also visits invisible descendants (for example a
      // stowed tool). A hidden mesh must not intercept a real contact.
      let part:string|undefined;
      for(let ob:T.Object3D|null=hit.object;ob;ob=ob.parent){
        if(!ob.visible){part=undefined;break}
        if(!part&&ob.userData.part)part=String(ob.userData.part);
      }
      if(part)return part;
    }
  }
  // Translation requires an explicit joint or a released part. A generic
  // drag must never move the whole assembly that owns a pick target.
  private rest=new Map<Node,number>();
  drag(id:string,gesture:Gesture,q:number){
    if((gesture==="cw"||gesture==="down"||gesture==="right")&&q<0||
       (gesture==="ccw"||gesture==="up"||gesture==="left")&&q>0)q=0;
    const move=this.moving.get(id);
    if(move){move(q);return}
    const o=this.items.get(id);
    if(!o||!["turn","cw","ccw","spin"].includes(gesture))return;
    if(!this.rest.has(o))this.rest.set(o,o.rotation.z);
    o.rotation.z=this.rest.get(o)!-q;
  }
  dispose(){
    this.image?.dispose();this.image=undefined;
    for(const batch of this.batches)batch.dispose();
    this.followers.length=0;
    this.key.shadow.dispose();
    if(this.recycle&&this.b.canvas){
      // Drop buffers from a previous project even when this build reused
      // none of them, bounding retained geometry to one set per display.
      const pool=new Map<string,T.BufferGeometry>();
      for(const [key,g] of this.geometries)if(reusable(key))pool.set(key,g);
      retired.set(this.b.canvas,pool);
    }
    for(const g of this.geometries.values())g.dispose();
    for(const m of this.coatings.values())m.dispose();
    for(const t of this.release)t.dispose();
    this.scene.clear();
  }
}

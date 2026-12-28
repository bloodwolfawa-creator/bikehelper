import * as T from "three";
import { LIGHTING_RIG as rig } from "../../engine/materials";
import type { Vec3 } from "../../data/schema";
import { Surface, softwareGL } from "./surface";
import { mountStudio } from "../../look/head/studio";
import { CROWN } from "../../engine/frameDatums";
import { changeView, compose } from "../foundation/frame";
import { createFit } from "../../camera/fit";
import { planHead } from "../../engine/explode";
import { surfaces, type Model } from "./model";
import type { Interaction } from "../foundation/contracts";
import type { U1LayoutReport } from "../../ui/shell";

// Reference plates only. Reproduce the B0 light rig on the same isolated
// stage, without the floor, other assemblies or any second head tube.
function baseline(renderer:T.WebGLRenderer, scene:T.Scene) {
  const panels=new T.Scene();
  for(const p of rig.lightformers) {
    const m=new T.Mesh(new T.PlaneGeometry(),new T.MeshBasicMaterial({
      color:new T.Color(p.color).multiplyScalar(p.intensity),side:T.DoubleSide,toneMapped:false,
    }));
    m.position.fromArray(p.position);
    m.scale.fromArray(p.scale);
    m.lookAt(new T.Vector3().fromArray(p.target));
    panels.add(m);
  }
  const env=new T.WebGLCubeRenderTarget(rig.environment.resolution,{type:T.HalfFloatType});
  new T.CubeCamera(.1,100,env).update(renderer,panels);
  scene.environment=env.texture;
  panels.children.forEach(o=>{if(o instanceof T.Mesh){o.geometry.dispose();o.material.dispose()}});
  const lights=[new T.AmbientLight(rig.ambient.color,rig.ambient.intensity),
    ...[rig.key,rig.fill,rig.rim].map(p=>{
      const l=new T.DirectionalLight(p.color,p.intensity);
      l.position.fromArray(p.position);
      return l;
    })];
  scene.add(...lights);
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.05;
  return {update(_value:number){},release(){scene.remove(...lights);scene.environment=null;env.dispose()}};
}

export const views:Record<string,Vec3>={front:[.72,.29,1],side:[0,0,1],rear:[-.57,.36,1],joint:[-.23,-.06,1]};
type MotionLink={mesh:T.InstancedMesh; original:T.ExtrudeGeometry; indexed:T.BufferGeometry; preview?:T.ExtrudeGeometry};

// ExtrudeGeometry repeats the same vertex for every adjacent face. Each chain
// plate is drawn over a hundred times. Reuse identical attributes without
// welding normal seams, smoothing edges or changing a single triangle.
function indexedLink(source:T.ExtrudeGeometry){
  const indexed=new T.BufferGeometry().copy(source);
  const attributes=Object.values(indexed.attributes);
  const seen=new Map<string,number>();
  const indices=[];
  for(let i=0;i<indexed.attributes.position.count;i++){
    let key="";
    for(const a of attributes)for(let j=0;j<a.itemSize;j++)key+=","+a.array[i*a.itemSize+j];
    const first=seen.get(key);
    if(first===undefined)seen.set(key,i);
    indices.push(first??i);
  }
  indexed.setIndex(indices);
  return indexed;
}
export class Stage {
  scene=new T.Scene();
  camera=new T.PerspectiveCamera(25,1,.012,50);
  target=new T.Vector3();
  renderer:T.WebGLRenderer;
  layout!:U1LayoutReport;
  model!:Model;
  finish!:ReturnType<typeof surfaces>;
  studio?:ReturnType<typeof mountStudio>;
  frame!:Interaction;
  facing="front";
  focus=new Set<string>();
  lastPose?:{position:Vec3;target:Vec3};
  private shadowAt=-1;
  private readonly stillRatio: number;
  readonly software: boolean;
  private previewRatio=1;
  private restingFrame=0;
  private gestureFrame=0;
  private lastProgress=0;
  private lastMotion=0;
  private motionHint=false;
  // A ride lens can track the whole bike even in manual camera mode.
  protected wideRide=false;
  private links?:MotionLink[];
  private overBudget=0;
  constructor(public canvas:HTMLCanvasElement,private plate:string) {
    this.renderer=Surface.for(canvas)?.acquire()??new T.WebGLRenderer({canvas,antialias:true,alpha:true});
    this.stillRatio=Math.min(devicePixelRatio,2);
    this.renderer.setPixelRatio(this.stillRatio);
    // Probe only this renderer. A browser that withholds GPU details still
    // benefits from the timing fallback. Do not collect or persist the string.
    this.software=!plate&&softwareGL(this.renderer);
    this.previewRatio=this.software ? Math.min(.65,this.stillRatio) : this.stillRatio;
  }
  attach(model:Model,frame:Interaction) {
    this.model=model;
    this.frame=frame;
    this.finish=surfaces(model);
    const roots=model.units.map(u=>u.mesh);
    for(const u of model.units) {
      u.mesh.visible=!u.id.startsWith("brake_levers");
      u.mesh.matrixAutoUpdate=false;
      this.scene.add(u.mesh);
    }
    const quality=this.software?"light":"full";
    this.studio=["A","B"].includes(this.plate)?baseline(this.renderer,this.scene):
      mountStudio(this.renderer,this.scene,roots,new T.Vector3(...CROWN),quality,1.38,Surface.for(this.canvas)?.environment(quality));
    this.shadowAt=-1;
    this.lastProgress=frame.progress;
  }
  protected releaseRenderer(){
    if(Surface.for(this.renderer.domElement)){
      this.renderer.renderLists.dispose();
      return;
    }
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
  detach() {
    cancelAnimationFrame(this.gestureFrame);this.gestureFrame=0;
    cancelAnimationFrame(this.restingFrame);
    for(const link of this.links??[]){link.preview?.dispose();link.indexed.dispose()}
    this.links=undefined;
    this.restingFrame=this.lastMotion=this.overBudget=0;
    this.motionHint=false;
    if(this.renderer.getPixelRatio()!==this.stillRatio)this.renderer.setPixelRatio(this.stillRatio);
    this.finish?.restore();
    this.studio?.release();
    this.studio=undefined;
    this.model?.units.forEach(u=>u.mesh.removeFromParent());
  }
  resize(layout:U1LayoutReport) {
    const {width,height}=layout.canvas;
    if(width<1 || height<1) return;
    if(this.layout?.canvas.width!==width || this.layout.canvas.height!==height) {
      this.renderer.setSize(width,height,false);
      this.camera.aspect=width/height;
      this.camera.updateProjectionMatrix();
    }
    this.layout=layout;
    this.draw();
  }
  draw() {
    if(!this.layout || !this.studio) return;
    const {canvas,safeArea,occlusions}=this.layout;
    const f=this.frame;
    const enough=safeArea.height>60 && safeArea.width>60;
    if(enough) Object.assign(f,{safeArea,occlusions});
    const plan=planHead(f);
    this.focus=plan.focus;
    if(plan.fault) throw Error("Invalid input "+plan.fault);
    const {width,height}=canvas;
    const {fov,near,far}=this.camera;
    const fit=createFit({width,height,fov,near,far,direction:views[this.facing],margin:14},{focus:this.focus});
    const {world,camera}=compose(f,{explode:()=>plan.offsets,fit:enough?fit:undefined});
    for(const unit of this.model.units) {
      const mesh=unit.mesh;
      mesh.matrix.copy(world.get(unit.id)!);
      if(!("keys" in this.model)) {
        const rest=f.anchors.find(p=>p.partId===unit.id)!;
        mesh.matrix.multiply(new T.Matrix4().fromArray(rest.world).invert())
          .multiply(new T.Matrix4().makeTranslation(...unit.origin));
      }
      mesh.matrixWorldNeedsUpdate=true;
    }
    this.finish.update(f.selectedId,plan.muted);
    if(camera) {
      this.lastPose=camera;
      this.camera.position.fromArray(camera.position);
      this.target.fromArray(camera.target);
      this.camera.lookAt(this.target);
    }
    if(this.shadowAt!==f.progress || f.progress>0) {
      this.studio.update(f.progress);
      this.shadowAt=f.progress;
    }
    this.render();
  }
  moving() { this.motionHint=true; }
  // A trackpad can report several moves within one refresh. Accumulate all
  // of them in the camera, then paint the bike and its markers together.
  cameraMoved(){
    this.moving();
    if(!this.gestureFrame)this.gestureFrame=requestAnimationFrame(()=>{
      this.gestureFrame=0;
      if(this.studio)this.render();
    });
  }

  // Manual orbit, wheel, two-finger pan and a running ride can all move the
  // near plane through the road. Limit elevation on the *orbit sphere*, so
  // dragging at the bottom stop cannot shorten the next zoom or flip yaw.
  protected floorAt(_x:number,_z:number){return .055}
  constrainView(){
    const {position:p}=this.camera,t=this.target;
    const lift=this.floorAt(t.x,t.z)-t.y;
    if(lift>0){t.y+=lift;p.y+=lift}
    if(p.y>=this.floorAt(p.x,p.z))return;
    const dx=p.x-t.x,dz=p.z-t.z,flat=Math.hypot(dx,dz);
    const radius=Math.hypot(flat,p.y-t.y);
    if(flat<1e-7||radius<1e-7){
      p.y=this.floorAt(p.x,p.z);this.camera.lookAt(t);return;
    }
    let lo=Math.atan2(p.y-t.y,flat),hi=Math.PI/2;
    const ux=dx/flat,uz=dz/flat;
    for(let i=0;i<16;i++){
      const angle=(lo+hi)/2,r=radius*Math.cos(angle);
      if(t.y+radius*Math.sin(angle)<this.floorAt(t.x+ux*r,t.z+uz*r))lo=angle;
      else hi=angle;
    }
    const reach=radius*Math.cos(hi);
    p.set(t.x+ux*reach,t.y+radius*Math.sin(hi),t.z+uz*reach);
    this.camera.lookAt(t);
  }

  // Only resize the drawing buffer. Logical pixels, picking, camera fit and
  // pointer coordinates stay unchanged. On a slow renderer wait for *quiet
  // frames* as well as elapsed time so a long draw cannot trigger a resize loop.
  private settle() {
    cancelAnimationFrame(this.restingFrame);
    let quiet=0;
    const tick=()=>{
      if(++quiet<3 || performance.now()-this.lastMotion<150) {
        this.restingFrame=requestAnimationFrame(tick);
        return;
      }
      this.restingFrame=this.lastMotion=this.overBudget=0;
      if(this.studio)this.render();
    };
    this.restingFrame=requestAnimationFrame(tick);
  }
  // Chain profiles account for many repeated triangles. At whole-bike scale
  // each link spans only a few pixels. Re-tessellate those same curves and
  // bores once for motion; never change the pins, matrices or picking meshes.
  private motionLinks(){
    if(this.links)return this.links;
    const links:MotionLink[]=[];
    for(const mesh of this.scene.children) {
      if(!(mesh instanceof T.InstancedMesh) || !/^chain_(1x|12s)$/.test(mesh.name))continue;
      const original=mesh.geometry;
      if(!(original instanceof T.ExtrudeGeometry))continue;
      const {options}=original.parameters;
      if(original.index || !options.depth || options.bevelEnabled!==false || (options.curveSegments??0)<=4)continue;
      links.push({mesh,original,indexed:indexedLink(original)});
    }
    return this.links=links;
  }
  protected drawScene(_moving:boolean){this.renderer.render(this.scene,this.camera)}
  render(animating=false) {
    if(this.gestureFrame){cancelAnimationFrame(this.gestureFrame);this.gestureFrame=0}
    const now=performance.now();
    const progress=this.frame?.progress??0;
    const moving=!this.plate && (animating || this.motionHint || progress!==this.lastProgress);
    this.motionHint=false;
    this.lastProgress=progress;
    if(moving){
      const elapsed=now-this.lastMotion;
      // Ignore sub-frame duplicate renders and gaps between separate gestures.
      if(!this.software && this.lastMotion && elapsed>5 && elapsed<500) {
        this.overBudget=elapsed>32 ? this.overBudget+1 : Math.max(0,this.overBudget-1);
        if(this.overBudget>=3) {
          this.previewRatio=Math.max(Math.min(.68,this.stillRatio),this.previewRatio*.72);
          this.overBudget=0;
        }
      }
      this.lastMotion=now;
      this.settle();
    }
    const active=!!this.restingFrame;
    const ratio=active?this.previewRatio:this.stillRatio;
    if(this.renderer.getPixelRatio()!==ratio)this.renderer.setPixelRatio(ratio);
    if(!this.plate && this.studio)this.studio.update(progress,active);
    const preview=active && (this.wideRide||ratio<this.stillRatio&&this.frame?.camera==="auto"&&this.frame.level==="assembly");
    const links=this.motionLinks();
    try {
      for(const link of links){
        if(link.mesh.geometry!==link.original)continue;
        if(preview && !link.preview){
          const {shapes,options}=link.original.parameters;
          link.preview=new T.ExtrudeGeometry(shapes,{...options,curveSegments:4});
          link.preview.translate(0,0,-options.depth!/2);
        }
        link.mesh.geometry=preview?link.preview!:link.indexed;
      }
      this.drawScene(active);
    } finally {
      for(const link of links)if(link.mesh.geometry===link.indexed || link.mesh.geometry===link.preview)
        link.mesh.geometry=link.original;
    }
  }
  setView(action:"manual"|"assembly"|"view") {
    this.frame=changeView(this.frame,action);
    if(action!=="manual") this.facing=this.frame.level==="assembly"?"front":"joint";
  }
  pick(x:number,y:number) {
    const {width,height}=this.layout.canvas;
    const ray=new T.Raycaster();
    ray.setFromCamera(new T.Vector2(2*x/width-1,1-2*y/height),this.camera);
    for(const hit of ray.intersectObjects(this.model.units.filter(u=>u.mesh.visible).map(u=>u.mesh),true)) {
      if(hit.object.visible) return this.model.pick(hit.object);
    }
  }
}

// Track CSS movement before giving ownership to the hand. A tap never
// changes camera ownership. Pinch and right-button drag can also pan.
export function gestures(stage:Stage,select:(id?:string)=>void,manual:()=>void) {
  const canvas=stage.canvas;
  const pointers=new Map<number,T.Vector2>();
  const offset=new T.Vector3();
  let moved=false;
  function orbit(dx:number,dy:number,ratio=1,pan=false) {
    if(!stage.frame) return;
    if(stage.frame.camera!=="manual") {stage.setView("manual");manual()}
    const {camera,target}=stage;
    const spherical=new T.Spherical().setFromVector3(offset.subVectors(camera.position,target));
    if(pan) {
      const scale=2*spherical.radius*Math.tan(camera.fov*Math.PI/360)/canvas.clientHeight;
      target.add(new T.Vector3(-dx,dy,0).applyQuaternion(camera.quaternion).multiplyScalar(scale));
    } else {
      spherical.theta-=dx*.009;
      spherical.phi=T.MathUtils.clamp(spherical.phi-dy*.009,.015,Math.PI-.015);
    }
    spherical.radius=T.MathUtils.clamp(spherical.radius*ratio,.19,18);
    camera.position.copy(target).add(offset.setFromSpherical(spherical));
    camera.lookAt(target);
    stage.constrainView();
    stage.cameraMoved();
  }
  const point=(e:PointerEvent)=>new T.Vector2(e.clientX,e.clientY);
  canvas.oncontextmenu=e=>e.preventDefault();
  canvas.onwheel=e=>{e.preventDefault();orbit(0,0,Math.exp(T.MathUtils.clamp(e.deltaY*(e.deltaMode ? .035 : .001),-.5,.5)))};
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId,point(e));
    moved=pointers.size>1;
    if(moved) orbit(0,0);
  };
  canvas.onpointermove=e=>{
    const last=pointers.get(e.pointerId);
    if(!last)return;
    const next=point(e), d=next.clone().sub(last);
    if(!moved && d.length()<=5)return;
    moved=true;
    const other=[...pointers.values()].find(p=>p!==last);
    if(other) orbit(d.x/2,d.y/2,Math.max(1,last.distanceTo(other))/Math.max(1,next.distanceTo(other)),true);
    else orbit(d.x,d.y,1,e.buttons===2 || e.shiftKey);
    last.copy(next);
  };
  canvas.onpointerup=e=>{
    if(!moved && pointers.has(e.pointerId) && stage.model){
      const rect=canvas.getBoundingClientRect();
      select(stage.pick(e.clientX-rect.left,e.clientY-rect.top));
    }
    pointers.delete(e.pointerId);
  };
  canvas.onpointercancel=canvas.onlostpointercapture=e=>pointers.delete(e.pointerId);
}

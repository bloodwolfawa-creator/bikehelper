import * as T from "three";
import { LIGHTING_RIG as rig } from "../../engine/materials";
import type { Vec3 } from "../../data/schema";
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
  constructor(public canvas:HTMLCanvasElement,private plate:string) {
    this.renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true});
    this.renderer.setPixelRatio(Math.min(devicePixelRatio,2));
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
    this.studio=["A","B"].includes(this.plate)?baseline(this.renderer,this.scene):
      mountStudio(this.renderer,this.scene,roots,new T.Vector3(...CROWN),"full",1.38);
    this.shadowAt=-1;
  }
  detach() {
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
  render() {this.renderer.render(this.scene,this.camera)}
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
    stage.render();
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

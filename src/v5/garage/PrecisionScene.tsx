import {Raster,updateVisible} from "../render/raster";
import {useLayoutEffect,useRef,useState} from "react";
import {Box3,PerspectiveCamera,Raycaster,Scene,Vector2,Vector3} from "three";
import {OrbitControls} from "three/addons/controls/OrbitControls.js";
import {buildBench,type L2SubsystemDefinition} from "../../engine/subsystems";
import {pickDetail,subPartWorldBox,updateHighlight} from "../../engine/subsystems/interaction";
import {release,type Unit} from "../../engine/sceneTypes";
import {selectDetail,useView} from "../../state";
import {mountStudio} from "../../look/head/studio";
import {BenchGestures} from "../../v4/integration/BenchGestures";
import {actions,partAction,cancelReturn} from "../../ui/benchActions";
import type {TestBike} from "../runtime";
type State=ReturnType<typeof useView.getState>;
type Notify=(s:string)=>void;

// Detail meshes borrow the garage renderer. The transparent input layer
// owns orbit and tool contacts, leaving the bike's own handlers untouched.
class DetailStage {
  private scene=new Scene();
  private camera=new PerspectiveCamera(40,1,.012,50);
  private studio?:ReturnType<typeof mountStudio>;
  private raster?:Raster;
  private orbitFrame=0;
  private queue=()=>{
    if(!this.orbitFrame)this.orbitFrame=requestAnimationFrame(this.redraw);
  };
  private get renderer(){return this.b.renderer}
  private units:Unit[]=[];
  private orbit:OrbitControls;
  private gestures?:BenchGestures;
  private tick=0;
  private settleUntil=0;
  private lastParams?:object;
  private last=0;
  private lastFocus=-1;
  private lastAspect=0;
  private start?:Vector2;
  private hover="";
  constructor(private b:TestBike,private canvas:HTMLDivElement,private definition:L2SubsystemDefinition,private label:Notify){
    this.orbit=new OrbitControls(this.camera,canvas);
    this.orbit.minDistance=.15;this.orbit.maxDistance=25;
    this.camera.fov=40;
    this.orbit.addEventListener("change",this.queue);
    try{
      this.units=buildBench(definition,useView.getState().slotSelection);
      const roots=this.units.map(u=>u.mesh);
      this.scene.add(...roots);
      const {target,width,height}=definition.defaultCamera;
      if(b.softwareDisplay)this.raster=new Raster(this.scene,b.canvas);
      else this.studio=mountStudio(this.renderer,this.scene,roots,new Vector3(...target),"full",Math.max(width,height)*.72);
      this.canvas.dataset.source="garage-detail";
      this.canvas.dataset.bench=definition.id;
      const showHover=(id:string)=>{
        if(this.hover===id)return;
        this.hover=id;
        const name=definition.parts.find(p=>p.id===id)?.label??"";
        const key=partAction(id),a=key&&actions[key];
        const hint=a?(a.axis==="toggle"?"点按切换":a.axis==="down"?"向下捏":a.axis==="up"?"上推":"左右拖动"):"";
        canvas.dataset.cursor=a?(a.axis==="toggle"?"tap":a.axis==="down"||a.axis==="up"?"vertical":"adjust"):"orbit";
        this.label(name+(hint?" · "+hint:""));
        this.draw();
      };
      this.gestures=new BenchGestures(canvas,definition.id,this.units,e=>this.hit(e),showHover);
      canvas.onpointerdown=e=>{this.start=new Vector2(e.clientX,e.clientY)};
      canvas.onpointerup=e=>{
        if(this.start && this.start.distanceTo(new Vector2(e.clientX,e.clientY))<=5){
          const {id}=this.hit(e);if(id)selectDetail(id);
        }
        this.start=undefined;
      };
      canvas.onpointermove=e=>{
        if(e.buttons||e.pointerType==="touch")return;
        showHover(this.hit(e).id);
      };
      canvas.onpointerleave=()=>showHover("");
    }catch(e){this.destroy();throw e}
  }
  private redraw=()=>{
    cancelAnimationFrame(this.orbitFrame);this.orbitFrame=0;
    if((!this.studio&&!this.raster)||useView.getState().bench!==this.definition.id)return;
    const {clientWidth:w,clientHeight:h}=this.canvas;
    if(!w||!h)return;
    if(this.raster){
      const c=this.camera;
      c.updateMatrixWorld();updateVisible(this.scene);
      const density=h*c.projectionMatrix.elements[5]*.5/Math.max(c.near,c.position.distanceTo(this.orbit.target));
      this.raster.draw(c,w,h,density,true,false);
    }else{
      this.studio!.update(useView.getState().spread);
      this.renderer.render(this.scene,this.camera);
    }
    this.gestures?.project(this.camera,w,h);
  };
  private hit(e:PointerEvent){
    const box=this.canvas.getBoundingClientRect();
    const ray=new Raycaster();
    ray.setFromCamera(new Vector2((e.clientX-box.left)*2/box.width-1,1-(e.clientY-box.top)*2/box.height),this.camera);
    const hit=ray.intersectObjects(this.units.map(u=>u.mesh),true).find(h=>{
      let o=h.object;
      while(o.parent && o.visible)o=o.parent;
      return o===this.scene;
    });
    if(!hit)return {id:"",key:undefined};
    let root=hit.object;
    let key:string|undefined;
    while(root.parent && root!==this.scene){
      key??=root.userData.tuneKey;
      if(root.parent===this.scene)break;
      root=root.parent;
    }
    return {id:pickDetail(hit.object,this.units.find(u=>u.mesh===root)?.id??""),key};
  }
  private aim(s:State){
    const aspect=this.camera.aspect;
    if(s.focus===this.lastFocus&&this.lastAspect===aspect)return;
    this.lastFocus=s.focus;this.lastAspect=aspect;
    const {defaultCamera:c}=this.definition;
    const target=this.orbit.target.fromArray(c.target);
    const direction=new Vector3(...c.direction).normalize();
    const unit=this.units.find(u=>u.id===s.cameraId);
    const leaf=this.units.flatMap(u=>u.subParts??[]).find(p=>p.id===s.cameraId);
    const box=leaf?subPartWorldBox(leaf.object,new Box3()):unit?new Box3().setFromObject(unit.mesh):null;
    let distance=Math.max(c.height,c.width/aspect)*1.46;
    if(box&&!box.isEmpty()){
      box.getCenter(target);
      const size=box.getSize(new Vector3());
      distance=Math.max(.62,size.length()*1.52,1.48*size.x/aspect);
    }
    this.camera.position.copy(target).addScaledVector(direction,distance);
    if(s.cameraPreset){target.fromArray(s.cameraPreset.target);this.camera.position.fromArray(s.cameraPreset.position)}
    this.camera.updateProjectionMatrix();
    this.orbit.update();
  }
  draw=()=>{
    if((!this.studio&&!this.raster)||!this.canvas.isConnected)return;
    const {clientWidth:w,clientHeight:h}=this.canvas;
    if(!w||!h)return;
    if(this.camera.aspect!==w/h){this.camera.aspect=w/h;this.camera.updateProjectionMatrix()}
    cancelAnimationFrame(this.tick);
    const s=useView.getState(), now=performance.now();
    if(s.bench!==this.definition.id)return;
    const dt=this.last?Math.min(.08,(now-this.last)/1000):0;
    this.last=now;
    for(const u of this.units){
      u.mesh.position.fromArray(u.origin).addScaledVector(new Vector3(...u.major),s.spread);
      for(const sub of u.subParts??[])sub.object.position.fromArray(sub.origin).addScaledVector(new Vector3(...sub.axis),s.spread);
      this.definition.animate(u,s.l2Params,dt);
      updateHighlight(u,s.detail,this.hover,false);
    }
    this.aim(s);
    this.redraw();
    this.canvas.dataset.frame=String(this.raster?.frame??this.renderer.info.render.frame);
    const p=s.l2Params;
    if(this.lastParams!==p){this.lastParams=p;this.settleUntil=now+900}
    const playing=this.definition.id==="drivetrain_shift" ? p.chainPlay!==0||now<this.settleUntil :
      this.definition.id==="headset_threadless" ? p.rockTest||p.steerTest||now<this.settleUntil||
        this.definition.evaluateState?.(p).readings.violation :
      p.hub_speed>0 || (p.crank_spin && p.crank_speed>0);
    if(playing)this.tick=requestAnimationFrame(()=>this.draw());
  }
  destroy(){
    cancelAnimationFrame(this.tick);cancelAnimationFrame(this.orbitFrame);
    this.orbit.removeEventListener("change",this.queue);
    this.raster?.dispose();this.raster=undefined;
    this.gestures?.destroy();
    this.orbit.dispose();
    this.canvas.onpointerdown=this.canvas.onpointermove=this.canvas.onpointerup=this.canvas.onpointerleave=null;
    this.studio?.release();this.studio=undefined;
    release(this.units);
    this.scene.clear();
  }
}


export function PrecisionScene({b,bench}:{b:TestBike;bench:L2SubsystemDefinition}){
  const ref=useRef<HTMLDivElement>(null);
  const [error,fail]=useState(""),[hover,label]=useState("");
  useLayoutEffect(()=>{
    const surface=ref.current!;
    fail("");label("");
    let stage:DetailStage;
    try{stage=new DetailStage(b,surface,bench,label)}
    catch(e){fail("当前分件无法显示，可返回整车继续检查。");console.error(e);return}
    const update=stage.draw;
    b.workDisplay=update;
    const unsubscribe=useView.subscribe(update);
    const resize=new ResizeObserver(update);
    resize.observe(surface);
    update();
    return ()=>{
      cancelReturn();unsubscribe();resize.disconnect();
      if(b.workDisplay===update)b.workDisplay=undefined;
      stage.destroy();
      if(b.body)b.draw();
    };
  },[b,bench.id]);
  return <div className="gb-precise-input">
    <div ref={ref} className="gb-precise-orbit" role="group" aria-label={bench.title+"三维分件"}/>
    {hover&&<output>{hover}</output>}
    {error&&<p role="alert">{error}</p>}
  </div>;
}

import { useLayoutEffect, useRef, useState } from "react";
import { Box3, Mesh, Raycaster, Vector2, Vector3 } from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { buildBench, type L2SubsystemDefinition } from "../../engine/subsystems";
import { pickDetail, subPartWorldBox, updateHighlight } from "../../engine/subsystems/interaction";
import { release, type Unit } from "../../engine/sceneTypes";
import { applyShockSag } from "../../assets/systems/frame/suspension";
import { buildFittingOverlay, FORK_TRAVEL_MM } from "../../engine/overlays/fittingOverlay";
import { locate, selectDetail, useView } from "../../state";
import { useTools } from "../../ui/tools/toolsStore";
import { mountStudio } from "../../look/head/studio";
import { observeU3 } from "../../ui/shell/u3";
import { Stage } from "../head/view";
import { BenchGestures } from "./BenchGestures";
import { actions, partAction } from "../../ui/benchActions";
import { Bike } from "./Bike";
import mapping from "../k0/knowledge/h1-part-knowledge-map.json";

type State=ReturnType<typeof useView.getState>;
type Notify=(s:string)=>void;
const hostFor=(b:Bike,id:string)=>b.body?.knowledge.get(id)??mapping.parts
  .find(p=>p.partId===id && p.applicableVariantIds.includes(b.body!.selection["slot.fork"]))?.knowledge.primaryContentId??id;

// A guide, tool or encyclopedia drives the exact same bike as the home scene.
// It owns the selection and the targeting clock, including after an async mount.
class DeskBike extends Bike {
  private lastFocus=-1;
  private fitting?:ReturnType<typeof buildFittingOverlay>;
  private params?:ReturnType<typeof useTools.getState>["fitting"];
  private labels:HTMLElement[]=[];
  private status="";
  private lastSag=-1;
  private lastEnd?:State["sagEnd"];
  constructor(canvas:HTMLCanvasElement,private notify:Notify){
    super(canvas,undefined,{},true);
    this.change=()=>{
      if(this.error)this.notify(this.error);
      if(this.body&&!this.status){
        this.status="ready";
        this.canvas.dataset.source="v4-bike";
        this.sync();
      }
    };
  }
  override select(id?:string){
    if(!id)return;
    const host=hostFor(this,id);
    const parent=this.parts.find(p=>p.partId===host)?.baseId;
    locate([this.body!.parts.some(p=>p.partId===host)||!parent?host:parent]);
  }
  private clearFit(){
    if(this.fitting){
      this.fitting.group.removeFromParent();
      this.fitting.dispose();
      this.fitting=undefined;
    }
    for(const label of this.labels)label.remove();
    this.labels=[];
    this.params=undefined;
  }
  private fit(enabled:boolean){
    const params=enabled?useTools.getState().fitting:undefined;
    if(this.params===params)return;
    this.clearFit();
    if(!params)return;
    this.params=params;
    const overlay=this.fitting=buildFittingOverlay(params);
    this.scene.add(overlay.group);
    this.labels=overlay.labels.map(label=>{
      const badge=document.createElement("span");
      badge.className="bh-fit-label bh-fit-label--"+label.tone;
      badge.textContent=label.textZh;
      this.canvas.parentElement!.appendChild(badge);
      return badge;
    });
  }
  sync=()=>{
    if(!this.body||!this.motion||!this.frame||this.busy)return;
    const s=useView.getState(), b=this.body;
    // Resolve catalogue IDs to the current assembled variant and its visible leaf.
    const key=s.cameraId||s.highlight[0]||"";
    const id=this.parts.find(p=>p.partId===key)?.partId ??
      this.parts.find(p=>key && (p.baseId===key||hostFor(this,p.partId)===key))?.partId??"";
    this.selected=id;
    const f=this.frame;
    f.selectedId=id && id!==b.frameId && !b.brake.byId(id) && f.order.includes(id)?id:null;
    f.progress=s.explosion;
    f.level=s.cameraId && id && !s.filter && !s.fittingOverlay && !s.cameraPreset?"local":"assembly";
    if(s.focus!==this.lastFocus){
      this.lastFocus=s.focus;
      f.camera="auto";
      this.facing="auto";
      this.camera.fov=s.cameraPreset?40:25;
      this.camera.updateProjectionMatrix();
      if(s.cameraPreset){
        f.camera="manual";
        this.target.fromArray(s.cameraPreset.target);
        this.camera.position.fromArray(s.cameraPreset.position);
        this.camera.lookAt(this.target);
      }
    }
    const sag=s.mode===5&&!s.explosion?Math.max(0,Math.min(.35,s.sagCompression)):0;
    if(this.lastSag!==sag||s.sagEnd!==this.lastEnd){
      this.lastEnd=s.sagEnd;
      this.lastSag=sag;
      this.front.compressionMm=s.sagEnd==="fork"?(FORK_TRAVEL_MM[b.selection["slot.fork"]]??0)*sag:0;
      for(const {unit} of b.items)if(unit.id==="rear_shock")applyShockSag(unit,s.sagEnd==="shock"?sag:0);
    }
    this.fit(s.fittingOverlay&&s.mode===5&&!s.explosion);
    if(this.riding!==s.spin && (!s.explosion||this.riding))this.toggleDrive();
    this.motion.setPressure("front",s.pressure,performance.now());
    this.motion.setPressure("rear",s.pressure,performance.now());
    this.draw();
  };
  override render(){
    const b=this.body;
    if(!b||!this.model)return;
    const s=useView.getState();
    const active=(id:string)=>s.highlight.length && (s.highlight.includes(id)||s.highlight.includes(hostFor(this,id)));
    const reset=new Map<Unit["materials"][number],[number,number]>();
    const show=(u:Unit,system?:string,id=u.id)=>{
      if(s.filter&&s.filter!==system)u.mesh.visible=false;
      if(u.mesh.visible&&active(id)){
        for(const m of u.materials)if(!reset.has(m))reset.set(m,[m.emissive.getHex(),m.emissiveIntensity]);
        updateHighlight(u,u.id,"",s.workTarget);
      }
    };
    for(const {unit,part} of b.items)show(unit,part.systemId,part.partId);
    for(const u of this.model.units)show(u,this.parts.find(p=>p.partId===u.id)?.systemId);
    if(this.fitting){
      this.fitting.group.matrixAutoUpdate=false;
      this.fitting.group.matrix.copy(b.ground.pitch);
      this.fitting.group.matrixWorldNeedsUpdate=true;
    }
    try{super.render()}finally{
      for(const [material,[color,intensity]] of reset){
        material.emissive.setHex(color);
        material.emissiveIntensity=intensity;
      }
    }
    const box=this.layout.canvas;
    for(const [i,label] of this.labels.entries()){
      const p=new Vector3(...this.fitting!.labels[i].position).applyMatrix4(b.ground.pitch).project(this.camera);
      label.hidden=Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z))>1;
      label.style.left=(p.x+1)*box.width/2+"px";
      label.style.top=(1-p.y)*box.height/2+"px";
    }
    this.canvas.dataset.progress=String(this.frame.progress);
    this.canvas.dataset.selected=this.selected;
    this.canvas.dataset.fork=b.selection["slot.fork"];
  }
  override destroy(){this.clearFit();super.destroy()}
}

// The seven detailed tools are interchangeable subassemblies on the V4 stage.
// Their authored pivots, work targets and control parameters are independent
// of the installed hardware. No complete overview model is created here.
class DetailStage extends Stage {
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
  constructor(canvas:HTMLCanvasElement,private definition:L2SubsystemDefinition,private label:Notify){
    super(canvas,"");
    this.orbit=new OrbitControls(this.camera,canvas);
    this.orbit.minDistance=.15;this.orbit.maxDistance=25;
    this.camera.fov=40;
    this.orbit.addEventListener("change",this.redraw);
    try{
      this.units=buildBench(definition,useView.getState().slotSelection);
      const roots=this.units.map(u=>u.mesh);
      this.scene.add(...roots);
      const {target,width,height}=definition.defaultCamera;
      this.studio=mountStudio(this.renderer,this.scene,roots,new Vector3(...target),"full",Math.max(width,height)*.72);
      this.canvas.dataset.source="v4-detail";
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
    if(!this.layout||useView.getState().bench!==this.definition.id)return;
    super.render();
    this.gestures?.project(this.camera,this.layout.canvas.width,this.layout.canvas.height);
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
  override draw(){
    if(!this.layout||!this.studio||!this.canvas.isConnected)return;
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
    this.canvas.dataset.frame=String(this.renderer.info.render.frame);
    const p=s.l2Params;
    if(this.lastParams!==p){this.lastParams=p;this.settleUntil=now+900}
    const playing=this.definition.id==="drivetrain_shift" ? p.chainPlay!==0||now<this.settleUntil :
      this.definition.id==="headset_threadless" ? p.rockTest||p.steerTest||now<this.settleUntil||
        this.definition.evaluateState?.(p).readings.violation :
      p.hub_speed>0 || (p.crank_spin && p.crank_speed>0);
    if(playing)this.tick=requestAnimationFrame(()=>this.draw());
  }
  destroy(){
    cancelAnimationFrame(this.tick);
    this.gestures?.destroy();
    this.orbit.dispose();
    this.canvas.onpointerdown=this.canvas.onpointermove=this.canvas.onpointerup=this.canvas.onpointerleave=null;
    this.detach();
    release(this.units);
    this.renderer.dispose();this.renderer.forceContextLoss();
  }
}

export default function DeskScene({bench}:{bench?:L2SubsystemDefinition}){
  const ref=useRef<HTMLCanvasElement>(null);
  const [error,fail]=useState(""),[hover,label]=useState("");
  const slots=useView(s=>s.slotSelection);
  const key=JSON.stringify([bench?.id,slots]);
  useLayoutEffect(()=>{
    const canvas=ref.current!;
    fail("");label("");
    let stage:DeskBike|DetailStage;
    try{stage=bench?new DetailStage(canvas,bench,label):new DeskBike(canvas,fail)}
    catch(err){fail("无法装入模型，请检查 WebGL 2。");console.error(err);return}
    const refresh=()=>stage instanceof DeskBike?stage.sync():stage.draw();
    const resize=observeU3(canvas.parentElement!,stage instanceof DeskBike?stage.layoutChanged:r=>stage.resize(r));
    const release=useView.subscribe(refresh);
    const ruler=useTools.subscribe(refresh);
    if(new URLSearchParams(location.search).has("test"))Object.assign(window,{v4Desk:stage});
    return ()=>{
      resize();release();ruler();stage.destroy();
      Reflect.deleteProperty(window,"v4Desk");
    };
  },[key]);
  return <div className="canvas-wrap iv-desk">
    <canvas key={key} ref={ref} aria-label={bench?bench.title+"三维分件":"三维整车"}/>
    {hover&&<output className="hover-label">{hover}</output>}
    {error&&<p role="alert">{error}</p>}
  </div>;
}

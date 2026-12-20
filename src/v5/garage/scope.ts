import {Vector3, type Matrix4, type Object3D} from "three";
import {arrange,marker,type Markers} from "../equipment/markers";
import {useView} from "../../state";
import {buildFittingOverlay,FORK_TRAVEL_MM} from "../../engine/overlays/fittingOverlay";
import {updateHighlight} from "../../engine/subsystems/interaction";
import {useTools} from "../../ui/tools/toolsStore";
import type {Unit} from "../../engine/sceneTypes";
import type {TestBike} from "../runtime";
import type {Frame} from "../physics";
import mapping from "../../v4/k0/knowledge/h1-part-knowledge-map.json";

export function host(b:TestBike,id:string){
  return b.body!.knowledge.get(id)??mapping.parts.find(p=>p.partId===id&&
    p.applicableVariantIds.includes(b.body!.selection["slot.fork"]))?.knowledge.primaryContentId??id;
}
export function installedId(b:TestBike,key:string){
  if(!key||b.additional.has(key))return key;
  return b.parts.find(p=>p.partId===key)?.partId??
    b.parts.find(p=>p.baseId===key||host(b,p.partId)===key)?.partId??"";
}

// Inspection is a reversible presentation of the mounted TestBike. Keep the
// rider's recording and the physical drivetrain checkpoint on that instance.
export class Scope {
  private ruler?:ReturnType<typeof buildFittingOverlay>;
  private params?:ReturnType<typeof useTools.getState>["fitting"];
  private labels:HTMLElement[]=[];
  private focus=-1;
  private original:Frame;
  private readonly steering:number;
  private drive:()=>void;
  private previousHoses:boolean;
  private requested:"assembly"|"local"|"part"="assembly";
  private lastSeen="";
  private lastSag="";
  private systems=new Map<string,string>();
  private release:()=>void;
  private releaseRuler:()=>void;
  private beforeCamera?:()=>void;
  constructor(readonly b:TestBike){
    b.pause();
    this.previousHoses=b.hoses.shown;
    this.steering=b.front.angleDeg;
    this.original={...b.f};
    this.drive=b.body!.drive.checkpoint();
    this.captureView();
    b.fitting=true;b.scope=this;b.refineView=this.refine;
    b.lens="侧面";
    for(const part of b.parts)this.systems.set(part.partId,part.systemId);
    this.release=useView.subscribe(this.sync);
    this.releaseRuler=useTools.subscribe(this.sync);
    this.sync();
  }
  private captureView(){
    const {camera:c,target:t,lens}=this.b,eye=c.position.clone(),target=t.clone(),fov=c.fov;
    this.beforeCamera=()=>{
      this.b.lens=lens;
      c.fov=fov;c.updateProjectionMatrix();c.position.copy(eye);t.copy(target);c.lookAt(t);
    };
  }
  get separate(){return !!this.b.frame.progress||this.b.frame.level!=="assembly"}
  get fixedCamera(){return this.separate||!!useView.getState().cameraPreset||this.b.frame.camera==="auto"}
  private fit(){
    const b=this.b,s=useView.getState();
    const params=s.mode===5&&s.fittingOverlay&&!this.separate?useTools.getState().fitting:undefined;
    if(this.params===params)return;
    this.clearRuler();
    if(!params)return;
    this.params=params;
    this.ruler=buildFittingOverlay(params,b.config.fit);
    b.scene.add(this.ruler.group);
    this.labels=this.ruler.labels.map(label=>{
      const badge=document.createElement("span");
      badge.className="bh-fit-label bh-fit-label--"+label.tone;
      badge.textContent=label.textZh;
      b.canvas.parentElement!.appendChild(badge);
      return badge;
    });
  }
  private clearRuler(){
    this.ruler?.group.removeFromParent();this.ruler?.dispose();this.ruler=undefined;
    this.labels.forEach(el=>el.remove());this.labels=[];this.params=undefined;
  }
  // A single component can be made of several roots (the chain, saddle,
  // wheel or brake), while a single workshop job can span many parts.
  // Restrict both picking and camera fitting to the selected geometry.
  private refine=(visible:Set<string>,focus:Set<string>)=>{
    const {b}=this,id=b.inspect.of(b.selected);
    if(!id||b.frame.level==="assembly")return;
    const roots=new Set<string>();
    for(const {part,anchor,unit} of b.body!.items){
      if(part.partId===id||unit.id===id||anchor.partId===id)roots.add(anchor.partId);
    }
    for(const unit of b.model.units)if(unit.id===id&&!id.startsWith("brake_levers"))roots.add(id);
    if(!roots.size)for(const {anchor} of b.body!.items){
      if(host(b,anchor.partId)===id)roots.add(anchor.partId);
    }
    if(!roots.size)return;
    if(b.frame.level==="part"){
      visible.clear();focus.clear();
    }else if(id==="rear_derailleur"||id.startsWith("cassette")||id.startsWith("chain_")){
      // Drop the disconnected handlebar controls and unrelated frame
      // tubes, keeping the drivetrain on both sides of the chain.
      visible.clear();focus.clear();
      for(const {anchor,unit} of b.body!.items)if(/^(cassette|rear_derailleur|front_derailleur|crankset|chain_|pedals|bottom_bracket)/.test(unit.id)){
        visible.add(anchor.partId);focus.add(anchor.partId);
      }
    }
    for(const key of roots){visible.add(key);focus.add(key)}
  };
  private pick(id:string){
    const {b}=this,f=b.frame;
    b.selected=id;
    f.selectedId=id&&id!==b.body!.frameId&&!b.body!.brake.byId(id)&&f.order.includes(id)?id:null;
  }
  frame(level:"assembly"|"local"|"part",direction="auto"){
    this.requested=level;
    const {b}=this;
    b.frame.camera="auto";b.facing=direction;
    b.lens="侧面";
    this.sync();
  }
  home(){
    const b=this.b;
    if(this.separate||b.frame.camera==="auto"||b.lens!=="自由")b.lens="侧面";
    this.requested="assembly";b.frame.camera="manual";b.facing="auto";
    b.frame.level="assembly";b.frame.progress=0;
    b.inspect.reset();this.focus=-1;
    this.sync();
  }
  sync=()=>{
    const {b}=this,s=useView.getState();
    if(b.scope!==this||!b.body||s.bench)return;
    const id=installedId(b,s.cameraId||s.highlight[0]||s.selected||"");
    const changed=this.focus!==s.focus;
    if(changed){
      this.focus=s.focus;
      this.requested=s.cameraId&&id&&!s.cameraPreset&&!s.filter&&(s.guide||s.mode===2||s.mode===3)?"local":"assembly";
      if(this.separate||s.cameraPreset||this.lastSeen==="preset"){
        b.frame.camera="manual";b.lens="侧面";
      }
      this.lastSeen=s.cameraPreset?"preset":"";
    }
    this.pick(id);
    const f=b.frame,was=this.separate;
    f.level=id&&!b.additional.has(id)?this.requested:"assembly";
    f.progress=s.explosion;
    if((!was||changed)&&this.separate){
      b.inspect.reset();
      f.camera="auto";b.facing="auto";b.camera.fov=31;
      b.camera.updateProjectionMatrix();
    }
    if(was&&!this.separate&&f.camera==="auto"){
      f.camera="manual";b.lens="侧面";
    }
    if(s.cameraPreset&&changed){
      f.camera="manual";b.camera.fov=40;b.camera.updateProjectionMatrix();
      b.target.fromArray(s.cameraPreset.target);
      b.camera.position.fromArray(s.cameraPreset.position);b.camera.lookAt(b.target);
    }
    this.fit();
    const amount=s.mode===5&&!this.separate?Math.min(.35,Math.max(0,s.sagCompression)):0;
    const sag=amount?s.sagEnd+amount:"";
    if(this.lastSag!==sag){
      this.lastSag=sag;
      const length=FORK_TRAVEL_MM[b.body.selection["slot.fork"]]??0;
      b.probe(0,0,0,0,sag&&s.sagEnd==="fork"?length*amount:this.original.front,
        sag&&s.sagEnd==="shock"?amount*120:this.original.rear);
    }else b.draw();
  };
  render(paint:()=>void,world?:Map<string,Matrix4>){
    const b=this.b,s=useView.getState();
    const reset=new Map<Unit["materials"][number],[number,number]>(),masked:Object3D[]=[];
    b.maskedRoots.clear();
    const hide=(root:Object3D)=>{if(root.visible){masked.push(root);b.maskedRoots.add(root);root.visible=false}};
    const apply=(u:Unit,id:string,system?:string)=>{
      if(!u.mesh.visible)return;
      if(s.filter&&s.filter!==system)return hide(u.mesh);
      if(!s.highlight.length||!(s.highlight.includes(id)||s.highlight.includes(host(b,id))||id===b.selected))return;
      for(const m of u.materials)if(!reset.has(m))reset.set(m,[m.emissive.getHex(),m.emissiveIntensity]);
      updateHighlight(u,u.id,"",s.workTarget);
    };
    if(s.filter||s.highlight.length){
      for(const {unit,part} of b.body!.items)apply(unit,part.partId,part.systemId);
      for(const unit of b.model.units)apply(unit,unit.id,this.systems.get(unit.id));
    }
    if(this.separate||s.filter)for(const {mesh} of b.additional.values())hide(mesh);
    if(this.ruler&&world){
      const anchor=world.get("frame.bottom_bracket_shell");
      const rest=b.body!.anchors.find(a=>a.partId==="frame.bottom_bracket_shell");
      if(anchor&&rest){
        const g=this.ruler.group;
        g.matrixAutoUpdate=false;g.matrix.fromArray(rest.world).invert().premultiply(anchor);g.matrixWorldNeedsUpdate=true;
      }
    }
    try{paint()}finally{
      for(const [m,[color,n]] of reset){m.emissive.setHex(color);m.emissiveIntensity=n}
      masked.forEach(root=>root.visible=true);
    }
    if(this.ruler){
      const width=b.canvas.clientWidth,height=b.canvas.clientHeight,placed:Markers=[];
      const compact=width<630;
      this.labels.forEach((el,i)=>{
        const label=this.ruler!.labels[i];
        const p=new Vector3(...label.position).applyMatrix4(this.ruler!.group.matrix).project(b.camera);
        const lower=label.textZh.startsWith("脚跟");
        const right=label.textZh.startsWith("KOPS")||label.textZh.startsWith("刹把");
        marker(el,p,width,height,placed,(right?1:-1)*width*.17,lower?height*.13:-height*.08,
          compact?59:68,16,()=>compact?64:88);
      });
      arrange(placed);
    }
  }
  // A stand test can turn and shift the transmission. Rewind that preview
  // before opening a repair or riding. It must not append road samples.
  rebase(){
    this.original={...this.b.f};
    this.drive=this.b.body!.drive.checkpoint();
    this.beforeCamera=undefined;
  }
  restoreDrive(){
    const b=this.b;
    if(!b.body||b.scope!==this)return;
    this.drive();Object.assign(b.f,this.original);b.front.angleDeg=this.steering;
    b.probe(0,0,0,this.original.rearPull,this.original.front,this.original.rear,this.original.frontPull);
  }
  dispose(){
    this.release();this.releaseRuler();
    this.clearRuler();
    const b=this.b;
    if(b.scope!==this)return;
    b.scope=undefined;b.refineView=undefined;b.maskedRoots.clear();
    if(!b.body)return;
    b.stop();b.inspect.reset();b.hoses.shown=this.previousHoses;
    b.frame.progress=0;b.frame.level="assembly";b.frame.camera="manual";
    this.pick("");b.facing="auto";
    b.fitting=false;
    this.beforeCamera?.();
    this.drive();Object.assign(b.f,this.original);b.front.angleDeg=this.steering;
    b.probe(0,0,0,this.original.rearPull,this.original.front,this.original.rear,this.original.frontPull);
  }
}

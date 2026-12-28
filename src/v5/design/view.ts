import {groundPitch,isLead,steeringHand,steerAxis} from "../sandbox/routing";
import {Raster,updateVisible} from "../render/raster";
import {Solids} from "../render/solids";
import {Cutscene} from "../sandbox/cutscene";
import {WorkView,ownerOf} from "../sandbox/workview";
import {sideOf} from "../sandbox/kit";
import {parked} from "../sandbox/state";
import * as T from "three";
import {OrbitControls} from "three/examples/jsm/controls/OrbitControls.js";
import {scale,type Road} from "../road";
import {Surface} from "../../v4/head/surface";
import {REAR_X} from "../../engine/frameDatums";
import {slope,clamp} from "../physics";
import {roadPose} from "./analysis";
import {Bicycle} from "./bicycle";
import {Fitting} from "./fitting";
import {Section} from "./sections";
import {handles,layout,measure,position,leader,leaderSlots,zoneOf,type Handle} from "./projection";
import {datums,type XY} from "./geometry";
import type {Studio} from "./studio";

const unit=scale/1000;
const local=new T.Vector3();
export class StudioView{
  private camera=new T.PerspectiveCamera(30,1,.008,300);
  private scene=new T.Scene();
  private root=new T.Group();
  private orbit:OrbitControls;
  private bike?:Bicycle;
  private inside?:Section;
  private surfaces?:Solids;
  private raster?:Raster;
  private activeUntil=0;
  private tools?:WorkView;
  private fit?:Fitting;
  private fitScreen?:Raster;
  private plate?:Cutscene;
  private held?:{id:string;x:number;y:number;angle:number;radians:number;pan?:[number,number];cx:number;cy:number;turn:boolean;sign:number;capture:number};
  private nextFocus?:string;
  private section="";
  private slots:number[]=[];
  private mode="";
  private width=0;
  private height=0;
  private frame=0;
  private stamp=0;
  private skippedFrames=0;
  private start=0;
  private pending=true;
  private waiting=false;
  private queued=false;
  private painting=false;
  presented=0;
  private close=false;
  private dirty=true;
  private settle=0;
  private previous=new T.Matrix4();
  private spread=-1;
  private resize:ResizeObserver;
  private abort=new AbortController();
  private ray=new T.Raycaster();
  private arrow=new T.Vector2();
  private pointer?:{x:number;y:number;id:string;part?:boolean;time:number};
  private drag?:{v:number;x:number;y:number;a:number;b:number;handle:Handle};
  private road?:Road;
  private modelRoot=new T.Group();
  private view="whole";
  private light=new T.DirectionalLight(0xffedd6,2.5);
  private floor:T.Mesh<T.PlaneGeometry,T.ShadowMaterial>;
  private outlines=new T.Group();
  private stock?:Bicycle["d"];
  constructor(private s:Studio,private node:HTMLDivElement){
    const b=s.b;
    this.scene.environment=b.scene.environment;
    this.orbit=new OrbitControls(this.camera,node);
    this.orbit.enableDamping=false;this.orbit.enablePan=true;
    this.orbit.minDistance=.27;this.orbit.maxDistance=38;
    this.orbit.screenSpacePanning=true;
    this.orbit.addEventListener("change",this.orbitChanged);
    const fill=new T.DirectionalLight(0xcdefff,1.47);
    fill.position.set(5,4,8);
    const rim=new T.DirectionalLight(0xe5fbff,1.94);
    rim.position.set(3,7,-5);
    this.light.position.set(-4,7,6);this.light.castShadow=true;
    // Orbiting does not change the light or the caster geometry.
    this.light.shadow.autoUpdate=false;
    this.light.shadow.mapSize.set(1024,1024);this.light.shadow.bias=-.00007;this.light.shadow.normalBias=.004;
    Object.assign(this.light.shadow.camera,{near:.3,far:22,left:-3.6,right:3.6,top:3.9,bottom:-3});
    this.light.shadow.camera.updateProjectionMatrix();
    this.scene.add(this.root,fill,rim,this.light,new T.HemisphereLight(0xf0fcff,0xc1d1cc,1.04));
    this.root.add(this.modelRoot);
    this.floor=new T.Mesh(new T.PlaneGeometry(12,12),new T.ShadowMaterial({opacity:.16,color:0x14323a}));
    this.floor.rotation.x=-Math.PI/2;this.floor.receiveShadow=true;this.scene.add(this.floor);
    this.modelRoot.add(this.outlines);
    this.resize=new ResizeObserver(()=>{
      if(node.clientWidth===this.width&&node.clientHeight===this.height)return;
      this.dirty=true;this.redraw();
    });this.resize.observe(node);
    const events={signal:this.abort.signal,capture:true};
    node.addEventListener("pointerdown",this.down,events);
    node.parentElement!.addEventListener("pointermove",this.move,events);
    for(const event of ["pointerup","pointercancel"] as const)node.parentElement!.addEventListener(event,this.up,events);
    // A range thumb can be released outside the stage. Let its last input
    // through before committing, and roll a cancelled pointer back.
    for(const type of ["pointerup","pointercancel"] as const){
      window.addEventListener(type,e=>{
        if(!e.isPrimary)return;
        this.drag=undefined;
        this.s.endDimension(type==="pointercancel");
      },{signal:this.abort.signal});
    }
    window.addEventListener("blur",()=>{this.drag=undefined;this.s.endDimension(true)},{signal:this.abort.signal});
    node.addEventListener("dblclick",this.zoom,events);
    document.addEventListener("visibilitychange",this.visible,{signal:this.abort.signal});
    s.camera=this.cameraAt;s.paint=this.refresh;
    b.workDisplay=this.redraw;
    this.draw(performance.now());
  }
  private get tags(){return this.node.parentElement!.querySelector<HTMLDivElement>(".ds-markers")!}
  private visible=()=>{this.start=this.skippedFrames=0;this.redraw()};
  private orbitChanged=()=>{this.pending=true;this.redraw()};
  private pick(e:MouseEvent){
    const r=this.node.getBoundingClientRect();
    this.arrow.set((e.clientX-r.left)*2/r.width-1,1-(e.clientY-r.top)*2/r.height);
    this.ray.setFromCamera(this.arrow,this.camera);
    for(const hit of this.ray.intersectObjects(this.modelRoot.children,true)){
      let id="";
      for(let o:T.Object3D|null=hit.object;o;o=o.parent){
        if(!o.visible&&!(o===hit.object&&hit.instanceId===-1)){id="";break}
        if(!id&&o.userData.part)id=o.userData.part;
      }
      if(id&&this.s.mode==="free"&&this.tools){
        const b=this.s.bench!;
        id=ownerOf(hit.object,b);
        if(!id)continue;
        if(id.endsWith("Spokes")&&this.bike){
          const axle=this.bike.items.get(id)!,point=axle.worldToLocal(hit.point.clone());
          const spoke=Math.round(Math.atan2(point.y,point.x)*this.s.drawing.spokes/(2*Math.PI));
          b.spoke=(spoke+this.s.drawing.spokes)%this.s.drawing.spokes;
        }
        if(id==="frame"&&this.bike?.d.bars==="drop"&&hit.object.userData.integrated)id="shifter";
      }
      if(id)return {id,point:hit.point};
    }
  }
  private zoom=(e:MouseEvent)=>{
    if(this.plate)return;
    const dest=this.pick(e)?.point;
    if(!dest)return;
    const offset=this.camera.position.clone().sub(this.orbit.target);
    const far=offset.length()>4;
    if(!far){this.cameraAt("whole");return}
    this.orbit.target.copy(dest);this.camera.position.copy(dest).add(offset.setLength(2.83));this.orbit.update();this.redraw();
  };
  private down=(e:PointerEvent)=>{
    if(!e.isPrimary){
      if(this.held){this.s.bench?.cancel();this.held=undefined;this.s.change()}
      this.pointer=undefined;return;
    }
    if(e.button||this.drag)return;
    if(this.plate){this.pointer={x:e.clientX,y:e.clientY,id:"",time:0};return}
    const s=this.s,hit=this.pick(e);
    if(!hit)return;
    if(s.mode==="free"&&s.bench&&!e.altKey&&!e.shiftKey&&this.tools){
      const b=s.bench;
      const id=hit.id;
      e.stopImmediatePropagation();e.preventDefault();this.node.setPointerCapture(e.pointerId);
      if(b.spare){b.install(b.spare,id);return}
      b.begin(id);
      const p=this.tools.point(id)??hit.point;
      const r=this.node.getBoundingClientRect();
      const [x,y]=this.project(p.clone(),this.scene),cx=x+r.left,cy=y+r.top;
      const turn=b.rotatable&&Math.hypot(e.clientX-cx,e.clientY-cy)>20;
      const side=/Caliper|Pads|Rotor|leftPedal/.test(id)?-1:1;
      const wheel=id.startsWith("front")?this.bike?.frontWheel:this.bike?.rearWheel;
      const wire=b.grip.tool==="nipple"&&/(Spokes|Spoke\d+|Nipple\d+|Rim)$/.test(id)?
        wheel?.rays[+(id.match(/\d+$/)?.[0]??b.spoke)]?.nipple:undefined;
      const work=wire??this.bike?.items.get(id);
      const axis=work&&(wire||b.w.bolts.has(id))?new T.Vector3(0,0,1).applyQuaternion(work.getWorldQuaternion(new T.Quaternion())):new T.Vector3(0,0,side);
      const sign=Math.sign(this.camera.position.clone().sub(p).dot(axis))||1;
      let pan:[number,number]|undefined;
      if(this.bike&&b.grip.tool==="hand"&&steeringHand(id)&&!(b.w.d.bars==="drop"&&id.endsWith("Grip"))&&!b.isolated){
        const m=this.bike,o=new T.Vector3(...m.g.top,0);
        const finger=m.root.worldToLocal(hit.point.clone());
        finger.sub(o).applyAxisAngle(steerAxis(m.g),.1).add(o);
        const [a,z]=this.project(m.root.localToWorld(finger),this.scene);
        const dx=a+r.left-e.clientX,dy=z+r.top-e.clientY,mag=Math.hypot(dx,dy);
        if(mag>1.5)pan=[dx/mag,dy/mag];
      }
      this.held={id,cx,cy,pan,x:e.clientX,y:e.clientY,capture:e.pointerId,turn,sign,radians:0,angle:Math.atan2(e.clientY-cy,e.clientX-cx)};
      return;
    }
    const part=s.mode==="inside";
    this.pointer={x:e.clientX,y:e.clientY,id:hit.id,part,time:s.clock};
    if(part){
      this.node.setPointerCapture(e.pointerId);e.stopImmediatePropagation();e.preventDefault();
      s.active=false;s.change();
    }
  };
  private move=(e:PointerEvent)=>{
    if(!e.isPrimary)return;
    const hand=this.held,bench=this.s.bench;
    if(hand&&bench){
      e.stopImmediatePropagation();e.preventDefault();
      const dx=e.clientX-hand.x,dy=e.clientY-hand.y;
      if(Math.hypot(dx,dy)<4&&!bench.amount)return;
      const a=Math.atan2(e.clientY-hand.cy,e.clientX-hand.cx);
      hand.radians+=Math.atan2(Math.sin(a-hand.angle),Math.cos(a-hand.angle))*hand.sign;
      hand.angle=a;
      const t=hand.pan?(hand.pan[0]*dx+hand.pan[1]*dy)/58:hand.turn?hand.radians/(2*Math.PI):(Math.abs(dx)>Math.abs(dy)?dx:-dy)/(bench.rotatable?48:68);
      if(hand.id==="saddle"&&bench.grip.tool==="hand"&&!bench.isolated){
        if(Math.abs(dx)>Math.abs(dy))bench.preview(dx/38*hand.sign,"rail");
        else if((bench.s.threads.postBolt??.17)>0&&(bench.s.threads.saddleBolt??.17)<=0)bench.preview(-dy/38,"slide");
        else bench.preview(t);
      }else bench.preview(t);
      return;
    }
    const drag=this.drag,pt=this.pointer;
    if(drag){
      const {a,b,x,y,v,handle}=drag;
      const q=((e.clientX-x)*a+(e.clientY-y)*b)/Math.max(.00001,a*a+b*b);
      this.s.set(handle.key,v+q*handle.gain,true);
      e.preventDefault();return;
    }
    if(pt?.part){
      e.stopImmediatePropagation();
      this.s.clock=Math.max(0,pt.time+((e.clientX-pt.x)+(e.clientY-pt.y))*.014);
      this.s.change();
    }
  };
  private up=(e:PointerEvent)=>{
    if(!e.isPrimary)return;
    if(this.held&&this.s.bench){
      const b=this.s.bench,{id}=this.held;this.held=undefined;
      if(e.type==="pointercancel"){b.cancel();b.touch()}
      else if(Math.abs(b.amount)<.025){b.cancel();b.select(id)}
      else b.commit();
      e.stopImmediatePropagation();return;
    }
    const pt=this.pointer;
    this.pointer=undefined;
    if(this.drag){this.drag=undefined;this.s.endDimension(e.type==="pointercancel");return}
    if(!pt||e.type==="pointercancel")return;
    if(pt.part){e.stopImmediatePropagation();return}
    if(Math.hypot(e.clientX-pt.x,e.clientY-pt.y)>5)return;
    if(this.plate){
      const r=this.node.getBoundingClientRect();
      this.arrow.set((e.clientX-r.left)*2/r.width-1,1-(e.clientY-r.top)*2/r.height);
      this.ray.setFromCamera(this.arrow,this.camera);
      this.plate.select(this.ray);return;
    }
    if(this.s.mode==="design")this.s.select(zoneOf(pt.id));
  };
  begin(e:PointerEvent,h:Handle){
    if(this.drag||!e.isPrimary)return;
    this.s.beginDimension(h.key);
    const [x,y]=this.project(new T.Vector3(...h.point),this.bike!.root);
    const [u,v]=this.project(new T.Vector3(...h.point).addScaledVector(local.set(...h.along),100),this.bike!.root);
    let a=(u-x)/100,b=(v-y)/100;
    if(a*a+b*b<.017){a=this.width/2500;b=0}
    this.drag={handle:h,a,b,x:e.clientX,y:e.clientY,v:this.s.drawing[h.key]};
    this.s.change();
  }
  private project(p:T.Vector3,root:T.Object3D):XY{
    p.applyMatrix4(root.matrixWorld).project(this.camera);
    return [(p.x+1)*this.width*.5,(1-p.y)*this.height*.5];
  }
  alignLabels(){
    if(!this.close&&this.s.mode===this.mode&&this.width&&this.height)this.overlay();
  }
  private overlay(){
    if(this.plate){this.plate.overlay(this.node.parentElement!);return}
    const {s,width:w,height:h}=this;
    const pad=h<365?46:h<455?55:67;
    const used:XY[]=[];
    const mark=(el:HTMLElement,x:number,y:number)=>{
      el.hidden=!(x>=4&&x<=w-4&&y>=4&&y<=h-4);
      if(!el.hidden)position(el,x,y);
    };
    if(s.mode==="free"&&s.bench&&this.tools){
      const b=s.bench;
      const ui=this.node.parentElement!;
      const tags=ui.querySelectorAll<HTMLElement>("[data-joint]");
      if(!tags.length)return;
      const occupied=Array.from(ui.querySelectorAll<HTMLElement>(".fw-top,.fw-bottom,.fw-rail,.fw-pick,.fw-return,.fw-toast"),
        el=>el.getBoundingClientRect());
      const stage=this.node.getBoundingClientRect();
      const bounds=occupied.map(r=>({x:r.left-stage.x-4,y:r.top-stage.y-4,r:r.right-stage.x+4,b:r.bottom-stage.y+4}));
      for(const el of tags){
        const id=el.dataset.joint!,anchor=this.tools.point(id);
        if(!anchor){el.hidden=true;continue}
        const [x,y]=this.project(anchor,this.scene);
        mark(el,x,y);
        if(el.hidden)continue;
        const main=id===b.selected,dx=el.offsetWidth*.5+4,dy=el.offsetHeight*.5+4;
        const sign=x<w*.55?1:-1,vertical=main?-1:1;
        let found=false;
        for(const distance of [80,54,127,165,220]){
          for(const [i,j] of [[1,1],[-1,1],[1,-1],[-1,-1],[1,0],[-1,0],[0,-1],[0,1]]){
            const u=clamp(x+sign*distance*i,dx+4,w-dx-4),v=clamp(y+vertical*distance*j*.77,dy+5,h-dy-5);
            if(Math.abs(u-x)<dx+8&&Math.abs(v-y)<dy+8)continue;
            if(bounds.some(a=>a.x<u+dx&&a.r>u-dx&&a.y<v+dy&&a.b>v-dy))continue;
            position(el,u,v);leader(el,x-u,y-v);bounds.push({x:u-dx,r:u+dx,y:v-dy,b:v+dy});found=true;break;
          }
          if(found)break;
        }
        if(!found)el.hidden=true;
      }
    }else if(s.mode==="inside"&&this.inside){
      if(!s.labels)return;
      const tags=this.tags.children;
      const marks=this.inside.labels;
      const points=marks.map(({point,node})=>this.project(local.set(...point),node));
      const ends:XY[]=marks.map(({x,y})=>[w*(.5+.446*x),h*.5+y*(h*.5-pad)]);
      this.slots=leaderSlots(points,ends,this.slots);
      // Unhide in one pass and read all sizes before writing any style.
      const sizes=measure(tags);
      points.forEach(([px,py],i)=>{
        const el=tags[i] as HTMLElement;
        if(!el)return;
        const [x,y]=ends[this.slots[i]??i];
        el.hidden=!(px>=4&&px<=w-4&&py>=4&&py<=h-4);
        if(!el.hidden)layout(el,w,h,x,y,px,py,used,pad,sizes[i]);
      });
    }else if(s.mode==="design"&&this.bike){
      const grips=handles(s);
      const tags=this.tags.querySelectorAll<HTMLElement>("[data-dimension]");
      const sizes=measure(tags);
      for(const [i,el] of tags.entries()){
        const handle=grips.find(v=>v.key===el.dataset.dimension);if(!handle)continue;
        const [x,y]=this.project(local.set(...handle.point),this.fit?.root.visible?this.fit.root:this.bike.root);
        mark(el,x,y);
        if(!el.hidden)layout(el,w,h,x+(x<w*.5?-13:16),y+(y<h*.5?-33:36),x,y,used,pad,sizes[i]);
      }
      const flag=this.tags.querySelector<HTMLElement>("[data-error]");
      if(flag&&s.review.issues.length){
        const [x,y]=this.project(local.set(...s.review.issues[0].point,80),this.fit?.root.visible?this.fit.root:this.bike.root);
        mark(flag,x,y);
      }
    }
  }
  private makeOutline(){
    const {s}=this;
    this.outlines.visible=s.compare&&s.mode==="design";
    if(!this.outlines.visible||this.stock===s.stock)return;
    this.stock=s.stock;
    const g=datums(s.stock);
    const line=(points:XY[])=>{
      const geo=new T.BufferGeometry().setFromPoints(points.map(([x,y])=>new T.Vector3(x,y,96)));
      const l=new T.Line(geo,new T.LineDashedMaterial({color:0xe36735,dashSize:22,gapSize:12,
        depthTest:false,transparent:true,opacity:.88,toneMapped:false}));
      l.computeLineDistances();l.renderOrder=4;
      this.outlines.add(l);
    };
    for(const [x,y] of [g.rear,g.front]){
      line(Array.from({length:121},(_,i)=>[x+Math.cos(i*Math.PI/60)*g.r,y+Math.sin(i*Math.PI/60)*g.r]));
    }
    line([g.bb,g.rear,g.tube,g.top,g.crown,g.bb,g.saddle]);
    line([g.front,g.crown,g.stem,g.bar]);
  }
  private assemble(){
    const {s}=this;
    s.sampleDimension();
    if(this.fit?.root.visible&&!s.temporary){
      this.fit.root.visible=false;
      if(this.bike)this.bike.root.visible=true;
    }
    const atlas=s.mode==="free"?s.bench?.exploded:undefined;
    const sceneChanged=this.mode!==s.mode;
    if(this.plate&&atlas!==this.plate.atlas){
      this.plate.dispose();this.plate=undefined;
      if(!sceneChanged&&this.camera.view?.enabled){
        const w=this.node.clientWidth,h=this.node.clientHeight;
        this.camera.setViewOffset(w,h,0,Math.ceil(Math.min(h*.115,w<670?51:h<490?9:79)),w,h);
      }
    }
    if(sceneChanged){
      this.mode=s.mode;this.view="whole";
      this.floor.visible=s.mode==="design"||s.mode==="free";
      this.start=0;
      if(s.riding){this.road=s.b.road!;this.scene.add(this.road.group);this.road.studio(false)}
      else if(this.road?.group.parent===this.scene)this.reclaim();
      this.bike?.root && (this.bike.root.visible=s.mode!=="inside");
      this.outlines.visible=false;
    }
    let focus=sceneChanged;
    if(s.mode==="inside"){
      const id=s.cut+(s.params.fork??(s.params.pedal?"-pedal":s.params.headset?"-head"+s.params.headset.span+Number(s.params.headset.plug)+(s.params.headset.focus??"all"):s.params.cable?"-cable":s.cut==="chain"?s.params.cog+"."+s.drawing.cogs.length:""));
      if(this.section!==id){
        this.section=id;this.slots=[];
        this.inside?.dispose();this.inside=new Section(s.b,s.cut,s.params,s.drawing.cogs);
        this.modelRoot.add(this.inside.root);focus=true;
        this.tags.replaceChildren(...this.inside.labels.map(l=>{
          const el=document.createElement("span");el.className="ds-label";el.textContent=l.name;return el;
        }));
      }
      this.modelRoot.scale.setScalar(3.72/this.inside!.width);
      this.root.position.set(0,0,0);this.root.rotation.z=0;
      this.modelRoot.position.set(0,0,0);this.modelRoot.rotation.z=0;
    }else{
      if(this.inside){this.inside.dispose();this.inside=undefined;this.section=""}
      if(s.temporary&&this.bike){
        if(!this.fit){
          this.fit=new Fitting();
          this.modelRoot.add(this.fit.root);
          if(s.b.softwareDisplay)this.fitScreen=new Raster(this.fit.root,s.b.canvas);
        }
        this.fit.root.visible=true;
        this.bike.root.visible=false;
      }else if(this.bike?.d!==s.drawing){
        this.tools?.dispose();this.tools=undefined;
        const previous=this.bike;
        this.bike=new Bicycle(s.b,s.drawing,previous);
        previous?.dispose();this.modelRoot.add(this.bike.root);
      }
      if(s.bench&&!this.tools){
        this.tools=new WorkView(s.bench,this.bike!);
        s.bench.focus=(id:string)=>{this.nextFocus=id;this.redraw()};
      }
      if(s.mode==="free")this.floor.visible=!s.bench?.isolated;
      this.makeOutline();
      this.modelRoot.scale.setScalar(unit);
    }
    const {clientWidth:w,clientHeight:h}=this.node;
    if(this.width!==w||this.height!==h){
      this.width=w;this.height=h;
      this.camera.aspect=w/h;
      this.camera.updateProjectionMatrix();focus=true;
    }
    if(atlas&&this.tools&&this.bike){
      if(!this.plate){
        this.tools.prepareDrawing();this.plate=new Cutscene(atlas,this.bike,this.camera,this.orbit,this.scene);
      }
      this.floor.visible=false;this.plate.resize(w,h);
    }else if(focus){
      if(s.mode==="free"){
        const y=Math.ceil(Math.min(h*.115,w<670?51:h<490?9:79));
        this.camera.setViewOffset(w,h,0,y,w,h);
      }else this.camera.clearViewOffset();
      this.cameraAt(this.view);
    }
  }
  private reclaim(){
    if(!this.road)return;
    this.s.b.scene.add(this.road.group);this.road.studio(true);
  }
  private cameraAt=(view:string)=>{
    if(this.plate){this.plate.turn(view==="reverse");return}
    if(this.view===view&&view==="reverse")view="whole";
    this.view=view;
    const {camera:c,s}=this;
    const {r,bb,top,tube}=s.datums;
    const dx=s.drawing.wheelbase;
    const width=(dx+2*r)*unit;
    let w=width*1.14,h=(Math.max(1100,s.datums.saddle[1]+60,top[1]+155))*unit*1.28;
    let x=0,y=h*.407,z=0,yaw=-.245,elevation=.115;
    if(s.riding){
      x=REAR_X+dx*.5*unit;y+=Math.sin(slope(s.trial!.s))*dx*.55*unit;
      yaw=-.12;elevation=.12;
      if(view==="follow"){yaw=-1.17;elevation=.23;w*=.93}
    }else if(this.inside){
      const section=this.inside,a=3.72/section.width;
      w=section.width*a*1.11;h=section.height*a*1.11;
      [x,y,z]=section.focus.map(q=>q*a);
      yaw=section.yaw;elevation=section.elevation;
    }else if(view==="detail"){
      const [u,v,radius]=({
        frame:[bb[0]+177,tube[1]-112,900],drive:[bb[0]*.45,r-64,850],
        wheel:[0,r,2*r+110],cockpit:[top[0],top[1],640],
        link:[bb[0]-50,bb[1]+160,590],rack:[0,2*r,690],
      })[s.zone];
      x=(u-dx/2)*unit;y=v*unit;w=h=radius*unit;
      yaw=s.zone==="cockpit"?.91:-.29;elevation=.18;
    }
    if(view==="side"){yaw=0;elevation=0}
    if(view==="reverse"){yaw=Math.PI-.25}
    if(view==="top"){yaw=0;elevation=Math.PI*.494}
    this.orbit.maxPolarAngle=s.mode==="inside"?Math.PI-.005:Math.PI*.64;
    const available=Math.max(.42,1-(s.mode==="free"?this.height<365?92:155:this.height<365?76:109)/this.height);
    if(s.mode==="free"&&s.bench?.isolated)this.nextFocus=s.bench.selected||s.bench.isolated;
    const dist=Math.max(w/c.aspect,h/available)/(2*Math.tan(c.fov*Math.PI/360));
    this.orbit.maxDistance=Math.max(38,dist*1.6);
    this.orbit.target.set(x,y,z);
    c.position.set(Math.sin(yaw)*Math.cos(elevation),Math.sin(elevation),Math.cos(yaw)*Math.cos(elevation));
    c.position.multiplyScalar(dist).add(this.orbit.target);
    c.lookAt(this.orbit.target);this.orbit.update();this.redraw();
  };
  private place(){
    if(this.plate){this.plate.update();return}
    const {s,modelRoot:o,root}=this;
    if(s.mode==="inside"){
      s.info=this.inside!.update(s.clock,s.params);
      return;
    }
    if(this.fit?.root.visible){
      const {nose,back}=this.fit.update(s);
      this.ground(s.drawing,s.datums,back,nose,0);
      return;
    }
    const {d,g}=this.bike!,b=s.bench;
    this.tools?.before();
    if(s.riding){
      const {s:setup,f,k,position,axes}=s.trial!;
      const pose=roadPose(d,f,setup,k);
      this.bike!.pose(f.front,f.rear,f.turns,position,f.frontAngle,f.rearAngle,this.tools?.drive(position,f.slipping));
      const [x,y]=pose.rear;
      root.rotation.z=slope(setup);root.position.set(REAR_X,0,0);
      o.rotation.z=pose.pitch;
      o.position.set(unit*(-x*Math.cos(pose.pitch)+y*Math.sin(pose.pitch)),
        unit*(g.r-y*Math.cos(pose.pitch)-x*Math.sin(pose.pitch))+f.rearY*scale,0);
      this.road!.group.visible=true;
      this.road!.update(setup,f,axes,pose.base);
    }else{
      const a=-s.turns*2*Math.PI*d.ring/s.cog;
      const active=s.mode==="free"&&b;
      const front=active?active.deflection.front.q*1000:s.stroke*s.strokeMM;
      const rear=active?active.deflection.rear.q*1000:s.stroke*120;
      const {nose,back}=this.bike!.pose(d.suspension==="rigid"?0:front,d.suspension==="full"?rear:0,
        s.turns,active?active.s.guide:s.gear,active?-active.s.front.wheel:0,active?-active.s.rear.wheel:a,
        active?this.tools?.drive(active.s.guide,false):undefined);
      this.ground(d,g,back,nose,active&&!active.isolated&&!parked(active.s,"frontWheel")?active.s.steer:0);
    }
    if(b&&s.mode!=="design")this.tools?.after(s.riding);
    if(s.mode==="free"&&b?.isolated&&this.tools){
      // Rotate the entire detached assembly about its own centre. It may
      // own parts in different transform trees (e.g. a freewheeling cassette).
      // Base placement above clears the old angle before every frame.
      const angle=b.s.tray[b.isolated]?.angle;
      if(angle){
        const pivot=this.tools.centre(b.isolated);
        if(pivot){
          const p=o.worldToLocal(pivot).multiply(o.scale),before=p.clone().applyQuaternion(o.quaternion);
          o.rotation.z-=angle*Math.PI/180;
          o.position.add(before).sub(p.applyQuaternion(o.quaternion));
          o.updateWorldMatrix(true,true);
        }
      }
    }
    if(this.nextFocus!==undefined&&s.mode==="free"){
      const id=this.nextFocus;this.nextFocus=undefined;
      if(id)this.zoomTo(id);else this.cameraAt("whole");
    }
  }
  private ground(d:Studio["drawing"],g:Studio["datums"],back:XY,nose:XY,steer:number){
    const {root,modelRoot:o}=this;
    root.rotation.z=0;root.position.set(-d.wheelbase*.5*unit,0,0);
    const q=groundPitch(d,g,back,nose,steer);
    o.rotation.z=q;
    o.position.set(unit*(-back[0]*Math.cos(q)+back[1]*Math.sin(q)),unit*(g.r-back[1]*Math.cos(q)-back[0]*Math.sin(q)),0);
  }
  private zoomTo(id:string){
    const tools=this.tools;if(!tools)return;
    const b=tools.bench;
    let p=tools.point(id);
    if(!p)return;
    let width=375;
    if(!b.isolated&&(id==="quickLink"||id==="chain")&&(b.s.open&&!b.s.staged||b.s.cut)){
      const {g}=this.bike!;
      // Keep both free ends on screen even when one hangs down to the
      // ground and the other stays up near the chainring.
      p=this.bike!.root.localToWorld(new T.Vector3(g.bb[0]*.45,g.r*.68,45));
      width=Math.max(711,g.bb[0]+336);
    }else if(/(Spokes|Spoke\d+|Nipple\d+|Rim)$/.test(id)&&b.grip.tool==="nipple"){
      width=153;
    }else if(/(Rim|Wheel|Tyre|Tube|Tape|Spokes)$/.test(id)){
      width=this.bike!.g.r*2.48;
      p=tools.point(sideOf(id)+"Wheel")??p;
    }else if(id==="quickLink"&&b.isolated===id)width=68;
    else if(id==="chain"&&b.isolated===id){
      width=Math.max(391,b.w.d.links*3.95);
      p=this.bike!.root.localToWorld(new T.Vector3(this.bike!.g.bb[0]-168,286,65));
    }else if(isLead(id)||id==="dropWire"){
      const cutting=id!=="dropWire"&&(b.grip.tool==="cutters"||b.grip.tool==="hoseTool");
      width=cutting?290:b.isolated===id?334:760;
      if(b.isolated===id&&!cutting)p=tools.centre(id)??p;
    }
    else if(id.endsWith("Grip")&&b.w.d.bars==="drop"){
      const tape=this.bike!.bars.tapes[+(id==="rightGrip")];
      if(b.isolated===id)width=118;
      else{
        const middle=tape.at(tape.end*.48);
        middle.x-=48;
        p=tape.strip.localToWorld(middle);
        width=Math.max(306,tape.end*.89);
      }
    }else if(/(Plug|Hood|Band)$/.test(id))width=id.endsWith("Plug")?148:223;
    else if(steeringHand(id))width=Math.max(890,b.w.d.bar*1.5);
    else if((id==="quickLink"||id==="chain")&&(b.grip.tool==="pliers"||b.s.staged))width=b.grip.tool==="pliers"?248:125;
    else if(id==="chain"&&["chainGauge","breaker","oil","wash","pliers"].includes(b.grip.tool))width=318;
    else if(id==="post")width=556;
    else if(id==="dropRemote"||id.endsWith("Cradle")||id==="jawL"||id==="jawR")width=193;
    else if(id==="saddle")width=368;
    else if(["forkLock","forkPreload","forkRebound","shockRebound"].includes(id))width=206;
    else if(id==="hanger"&&b.grip.tool==="hangerGauge")width=1250;
    else if(id.endsWith("Caliper")&&b.grip.tool==="bleed")width=570;
    else if(/Spoke\d+|Nipple\d+/.test(id)&&b.grip.tool==="tension")width=490;
    else if(["frame","swing","chain","bar","rack"].includes(id))width=1180;
    else if(["H","L","B","fdLow","fdHigh","upperBolt","lowerBolt","clamp","upperPulley","lowerPulley"].includes(id))width=191;
    else if(b.w.bolts.has(id)||["barrel","quickLink"].includes(id)||id.endsWith("Valve"))width=id==="lockring"?410:280;
    else if(/^(spacer|cog)/.test(id))width=169;
    const c=this.camera;
    this.orbit.target.copy(p);
    const half=Math.max(.43,this.height<375?.54:.74);
    const dist=Math.max(width/c.aspect,width/half)*unit/(2*Math.tan(c.fov*Math.PI/360));
    const reverse=/^jawL|^dropRemote|^remoteBolt|Axle|Caliper|Inboard|Outboard|InPad|PadSpring|PadPin|Union|Hose|Pads|Rotor|DiscBolt|(^left)|^front(Lever|Hood|Band)|Block|^airValve|^forkPreload|shockRebound|armPinch|preload|safetyPlate|EndL|BearingL/.test(id);
    const sign=b.grip.tool==="tension"&&/(Spokes|Spoke\d+|Nipple\d+|Rim)$/.test(id)?
      (+(id.match(/\d+$/)?.[0]??b.spoke)%2?1:-1):reverse?-1:1;
    const aim=new T.Vector3(-.25,.18,sign);
    if(b.w.d.bars==="drop"&&id.endsWith("Grip"))aim.set(-.55,.29,sign);
    if(id.endsWith("Hood"))aim.set(.42,.49,sign);
    if(id.endsWith("Plug"))aim.set(-1.15,.18,sign);
    if(id==="forkLock"||id==="forkPreload"||id==="airValve")aim.set(-.44,1.32,.69*sign);
    if(id==="forkRebound")aim.set(.5,-.68,1);
    if(isLead(id)&&b.isolated===id)aim.set(.08,.12,1);
    const part=this.bike!.items.get(id);
    if(part&&["H","L","B","fdLow","fdHigh"].includes(id)){
      // Sight along the recess, from just outside the handle's silhouette.
      aim.set(0,0,1).applyQuaternion(part.getWorldQuaternion(new T.Quaternion()));
      aim.add(new T.Vector3(-.11,.16,.61));
    }else if(id==="upperBolt"||id==="lowerBolt"||id==="innerPlate")aim.set(-.78,.07,-1);
    else if(part&&b.w.bolts.has(id)&&!id.endsWith("Axle")&&!id.endsWith("Pedal")){
      const axis=new T.Vector3(0,0,1).applyQuaternion(part.getWorldQuaternion(new T.Quaternion()));
      if(!id.startsWith("armPinch"))aim.addScaledVector(axis,1.6);
      else aim.addScaledVector(axis,.47);
    }
    aim.normalize();
    const range=Math.max(.29,dist);
    aim.y=Math.max((.081-p.y)/range,aim.y);
    c.position.copy(aim.normalize()).multiplyScalar(range).add(p);
    if(this.width<620||this.height<600)this.orbit.target.y-=range*.07;
    if(c.position.y<.045)c.position.y=.045;
    this.orbit.update();c.lookAt(this.orbit.target);
  }
  private draw=(time:number)=>{
    this.frame=0;
    if(this.waiting){this.queued=true;return}
    if(this.close||this.painting||document.hidden||!this.node.clientWidth||!this.node.clientHeight)return;
    const {s,camera:c}=this;
    const elapsed=this.start?Math.max(0,time-this.start):0;
    // When presenting a WebGL frame already took longer than the simulation's
    // time cap, leave two compositor turns for input. Never queue another large
    // draw in front of a pending control, an orbit gesture or a requested pause.
    if(elapsed>=120&&s.running&&!this.dirty&&!this.pending&&!this.pointer&&!this.held&&!this.drag&&this.skippedFrames<2){
      this.skippedFrames++;
      this.redraw();
      return;
    }
    this.skippedFrames=0;
    this.painting=true;
    const dt=Math.min(.12,elapsed*.001);
    this.start=time;
    // A camera gesture only changes the projection. Keep the exact fitted
    // pose and all of its picking matrices until the assembly, clock or
    // mechanical state changes. A page of exploded parts can face the camera.
    const update=this.dirty||s.running||this.nextFocus!==undefined||!!this.plate;
    if(this.dirty){this.dirty=false;this.assemble()}
    if(update){
      s.tick(dt);
      this.place();
      this.light.shadow.needsUpdate=true;
    }
    if(!this.plate&&s.mode!=="inside"){
      const p=c.position;
      const min=s.riding?Math.max(.085,s.b.road?Math.tan(slope(s.trial!.s))*(p.x-REAR_X)+.26:.1):.036;
      if(p.y<min){p.y=min;c.lookAt(this.orbit.target)}
    }
    c.updateMatrixWorld();
    this.scene.matrixWorldAutoUpdate=false;
    if(update&&!this.plate)updateVisible(this.scene);
    const target=this.plate?.root??this.inside?.root??this.bike!.root;
    const fresh=(this.raster??this.surfaces)?.root!==target;
    const density=this.height*c.projectionMatrix.elements[5]*.5/c.position.distanceTo(this.orbit.target);
    if(this.fit?.root.visible){
      if(this.fitScreen)this.fitScreen.draw(c,this.width,this.height,density,true,true,undefined,undefined,this.outlines);
      else s.b.renderer.render(this.scene,c);
      this.present(time,update);
      return;
    }
    const split=this.plate?.atlas.spread??-1;
    const now=performance.now();
    if(fresh)this.activeUntil=0;
    if(s.running||this.drag||this.held||!fresh&&(!this.previous.equals(c.matrixWorld)||this.spread!==split))this.activeUntil=now+100;
    const motion=now<this.activeUntil;
    this.previous.copy(c.matrixWorld);this.spread=split;
    if(fresh){
      this.surfaces?.dispose();this.surfaces=undefined;
      this.raster?.dispose();this.raster=undefined;
      if(s.b.softwareDisplay)this.raster=new Raster(target,s.b.canvas);
      else this.surfaces=new Solids(target,this.inside?0:density,Surface.for(s.b.canvas));
    }
    const low=motion&&(!!this.raster||density<=this.surfaces!.density*1.48&&(!this.plate||this.plate.atlas.level===1));
    if(this.settle){clearTimeout(this.settle);this.settle=0}
    if(low&&!s.running)this.settle=window.setTimeout(this.redraw,115);
    if(this.raster){
      this.waiting=this.raster.draw(c,this.width,this.height,density,update||fresh,low,
        ()=>this.present(time,update),s.riding?this.road!.group:undefined,this.outlines);
      if(this.waiting){
        this.painting=false;
        if(s.running)this.redraw();
        return;
      }
    }else this.surfaces!.draw(this.scene,c,s.b.renderer,update||fresh,low);
    this.present(time,update);
  };
  private present(time:number,update:boolean){
    this.waiting=this.painting=false;
    if(this.close)return;
    this.presented++;
    if(!this.dirty)this.overlay();
    const {s}=this;
    const notify=update&&!this.dirty&&(this.pending||time-this.stamp>95||!s.running);
    if(!this.dirty)this.pending=false;
    if(notify){
      this.stamp=time;
      this.node.dataset.clock=String(s.riding?s.trial?.f.t:s.mode==="inside"?s.clock:s.turns);
      this.node.dispatchEvent(new Event("readings"));
    }
    // A frame that finished between refresh cycles can consume the most
    // recent pending input. No queue of stale poses is ever accumulated.
    if(!s.running)this.start=0;
    if(this.queued){
      this.queued=false;
      if(!this.frame&&!document.hidden)this.draw(performance.now());
    }else if(s.running||this.dirty)this.redraw();
  }
  private refresh=()=>{this.pending=this.dirty=true;this.redraw()};
  private redraw=()=>{
    if(!this.frame&&!this.close&&!this.painting)this.frame=requestAnimationFrame(this.draw);
  };
  dispose(){
    clearTimeout(this.settle);this.close=true;this.abort.abort();cancelAnimationFrame(this.frame);
    this.resize.disconnect();this.orbit.removeEventListener("change",this.orbitChanged);
    this.fitScreen?.dispose();this.fit?.dispose();
    this.raster?.dispose();this.surfaces?.dispose();this.plate?.dispose();this.orbit.dispose();
    if(this.road?.group.parent===this.scene)this.reclaim();
    this.tools?.dispose();this.s.bench?.dispose();
    this.bike?.dispose();this.inside?.dispose();this.light.shadow.dispose();
    this.floor.geometry.dispose();this.floor.material.dispose();
    this.outlines.traverse(o=>{if(o instanceof T.Line){o.geometry.dispose();o.material.dispose()}});
    this.scene.clear();
    const {b}=this.s;
    if(b.workDisplay===this.redraw){
      b.workDisplay=undefined;
      b.resumeDisplay();
    }
  }
}

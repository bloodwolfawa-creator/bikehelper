import {Raster,updateVisible} from "./render/raster";
import { Matrix4, Vector3 } from "three";
import { REAR_X } from "../engine/frameDatums";
import { finishSchemes } from "../v4/integration/finish";
import { Bike } from "../v4/integration/Bike";
import { Motion } from "../v4/integration/motion";
import type { RideTune } from "../rideTuning";
import { observeU3 } from "../ui/shell/u3";
import { Road,scale } from "./road";
import type {Scope} from "./garage/scope";
import {CycleComputer} from "./scenery/computer";
import { advance,initial,slope,step,clamp,support,type Frame,type Setup } from "./physics";
import { Sound } from "./experiments";
import { RiderRig } from "./rider/Rig";
import type { RiderFit } from "./rider/fit";
import { applySuspension,restoreSuspension } from "./suspension/articulation";
import { rearPose, type Design } from "./suspension/kinematics";
import { applyWorkshop } from "./workshop";
import { mountBrakes } from "./brackets";
import { Equipment } from "./equipment/Equipment";
import { applyFit,type Plan } from "./equipment/plans";

export const views=["侧面","跟随","第一视角","前叉","后轮","链路","后胆"] as const;
export type Lens=typeof views[number]|"自由";
export type SeatView={fit:RiderFit;turns:number;measuring:boolean;lean:number;yaw:number;pitch:number;zoom:number;x:number;y:number};
export interface Config {s:Setup;fit:RiderFit;design:Design;tune:RideTune;plan?:Plan;scoped?:boolean}
type RecordPoint={frame:Frame;restore:()=>void;input:Setup;fit:RiderFit;design:Design};
const vec=new Vector3(),pitch=new Matrix4();

export class TestBike extends Bike {
  private routeScene?:Road;
  get road(){
    if(!this.shop&&this.body)return this.routeScene??=new Road(this.scene);
  }
  rig?:RiderRig;
  computer?:CycleComputer;
  equipment?:Equipment;
  fitting=false;
  otherSide=false;
  seatCheck=false;
  currentLegGap=0;
  stackPlay=0;
  scope?:Scope;
  onMount?:(id:string)=>void;
  onPlace?:(world:Map<string,Matrix4>)=>void;
  private fittedWorld?:Map<string,Matrix4>;
  metrics?:ReturnType<RiderRig["update"]>;
  sound=new Sound();
  f:Frame;
  running=false;
  forces=false;
  speed=1;
  lens:Lens="侧面";
  private last=0;
  private stamp=0;
  private residual=0;
  private raf=0;
  private ready=false;
  private releaseBrakes?:()=>void;
  private first?:()=>void;
  private release?:()=>void;
  private abort=new AbortController();
  history:RecordPoint[]=[];
  cursor=0;
  selectedPart?:string;
  ghost?:Frame;
  ghostRadius=0;
  external=false;
  get replay(){return this.cursor<this.history.length-1}
  get s(){return this.config.s}
  get gear(){return this.body?.drive.gearing}
  constructor(canvas:HTMLCanvasElement,public config:Config,public shop:boolean,public publish:()=>void,private deferInitialRender=false){
    super(canvas,undefined,{},true,true,config.scoped?config.plan!.slots:undefined);
    this.f=initial(this.s);
    this.change=()=>{
      if(this.error){publish();return}
      if(!this.body||this.ready)return;
      this.ready=true;
      this.releaseBrakes=mountBrakes(this.body);
      this.equipment=new Equipment(this.scene,this,this.shop);
      this.equipment.sync(this.config.plan);
      if(this.shop){
        this.roadPose=world=>{
          this.body!.ground.align(world,true);
          this.equipment!.place(world,this.config.fit);
        };
        this.draw();publish();return;
      }
      this.frame.camera="manual";
      this.roadPose=this.place;
      const manual=()=>{
        if(this.lens==="自由")return;
        this.lens="自由";publish();
      };
      canvas.addEventListener("wheel",manual,{signal:this.abort.signal});
      canvas.addEventListener("pointermove",e=>{if(e.buttons)manual()},{signal:this.abort.signal});
      // Garage and free workbench both take over this canvas immediately.
      // Build the mechanical state and checkpoint, but avoid compiling
      // and rendering the entire hidden ride scene first.
      try{this.configure()}finally{this.deferInitialRender=false}
    };
    this.release=observeU3(canvas,this.layoutChanged);
  }
  override select(id?:string){
    if(this.shop)return;
    if(this.fitting){if(id)this.onMount?.(id);return}
    this.selectedPart=id;
    this.publish();
    if(id){
      if(/fork|leg|crown/.test(id))this.viewAt("前叉");
      else if(/shock|horst|rocker/.test(id))this.viewAt("后胆");
      else if(/rear|cassette/.test(id))this.viewAt("后轮");
      else if(/crank|chain|pedal/.test(id))this.viewAt("链路");
    }
  }
  protected override floorAt(x:number,z:number){
    if(!this.road||this.fitting||this.shop)return .065;
    const x0=x-REAR_X,away=Math.max(0,Math.abs(x0)-4);
    const ground=(x0-Math.sign(x0)*(away-3.7*(1-Math.exp(-away/3.7))))*Math.tan(slope(this.s));
    // Use the upper envelope while travelling. Following each stone at the
    // camera point would make a stationary observer bounce at road speed.
    const relief=this.s.route==="bumps"?this.s.bump/1000:this.s.route==="gravel"?.020*this.s.bump/55:0;
    const shoulder=clamp((Math.abs(z)/scale-1.94)*.48,0,.18);
    return Math.max(0,ground)+Math.max(relief,shoulder)*scale+.105;
  }
  workDisplay?:()=>void;
  private seatView?:SeatView;
  // Draw the mounted bike under the tools. Previewing a height or moving
  // the pedals never writes a trial sample, profile or drivetrain phase.
  showSeat(view:SeatView){
    if(!this.motion||!this.body)return;
    const {motion,metrics,fitting}=this,stored=motion.roadFrame;
    const restore=view.turns?this.body.drive.checkpoint():undefined;
    this.seatView=view;this.fitting=true;
    try{
      motion.roadFrame={seconds:view.turns,crankSeconds:view.turns,
        frontAngle:this.f.frontAngle,rearAngle:this.f.rearAngle-view.turns*Math.PI*2*this.s.ring/this.s.cog};
      this.draw();
      return this.fittedWorld;
    }finally{
      this.fitting=fitting;this.seatView=undefined;this.metrics=metrics;
      motion.roadFrame=stored;restore?.();
    }
  }
  private screen?:Raster;
  private resumeFrame=0;
  get softwareDisplay(){return this.canvas!==this.renderer.domElement}
  resumeDisplay(){
    // A new environment generally publishes its own complete frame during
    // layout. Avoid painting the hidden road between two workbenches.
    cancelAnimationFrame(this.resumeFrame);
    this.resumeFrame=requestAnimationFrame(()=>{
      this.resumeFrame=0;
      if(this.body&&!this.workDisplay&&this.canvas.isConnected)this.draw();
    });
  }
  protected override drawScene(moving:boolean){
    if(!this.softwareDisplay){super.drawScene(moving);return}
    const {camera:c,canvas}=this;
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    c.updateMatrixWorld();
    updateVisible(this.scene);
    const screen=this.screen??=new Raster(this.scene,canvas);
    const density=h*c.projectionMatrix.elements[5]*.5/Math.max(c.near,c.position.distanceTo(this.target));
    screen.draw(c,w,h,density,true,moving||this.running,undefined,this.routeScene?.group.visible?this.routeScene.group:undefined);
  }
  override render(){
    cancelAnimationFrame(this.resumeFrame);this.resumeFrame=0;
    if(this.deferInitialRender)return;
    if(this.workDisplay&&!this.seatView){this.workDisplay();return}
    if(this.body&&this.frame.camera==="manual")this.constrainView();
    if(this.shop&&this.body)applyWorkshop(this);
    if(this.scope)this.scope.render(()=>super.render(),this.fittedWorld);
    else super.render();
    // Orbit and pinch only repaint the camera. Project after its final pose
    // on every paint, without advancing the drivetrain to move a label.
    if(this.onPlace&&this.fittedWorld){
      this.camera.updateMatrixWorld();
      this.onPlace(this.fittedWorld);
    }
  }
  configure(){
    const b=this.body!;
    this.equipment?.sync(this.config.plan);
    this.pause();
    this.first?.();
    this.motion?.rolling.dispose();
    // Convert the swept contact profile back to metres. The tyre and its
    // lugs are the same ones used to align the axles to the road.
    this.s.tyreRadius=b.ground.rear.radius/scale;
    const t=this.config.tune;
    this.motion=new Motion(b,undefined,undefined,false,{...t,air_suspension_fork:undefined});
    b.drive.setTuning(t.drivetrain_shift);
    b.drive.setCadence(60);
    if(this.gear){
      const nearest=this.gear.options.reduce((a,c)=>Math.abs(a-this.s.cog)<Math.abs(c-this.s.cog)?a:c);
      b.drive.restoreGear(this.gear.rings.includes(this.s.ring)?this.s.ring:this.gear.ring,nearest);
      this.s.cog=this.gear.teeth;this.s.ring=this.gear.ring;
    }
    this.first=b.drive.checkpoint();
    this.reset();
  }
  // Keep a paused ride and the drive's own checkpoint together. A practice
  // order or A/B run may replace motion, never the saved recording.
  suspend(){
    this.pause();
    const {config,first,history,cursor,forces,lens,speed,selectedPart}=this,frame={...this.f};
    const drivetrain=this.body!.drive.checkpoint();
    const eye=this.camera.position.clone(),target=this.target.clone(),fov=this.camera.fov;
    const original=structuredClone(config);
    return ()=>{
      this.pause();
      Object.assign(config,structuredClone(original));
      this.config=config;
      this.first=first;
      this.configure();
      Object.assign(this,{first,history,cursor,forces,lens,speed,selectedPart,f:frame});
      // configure() resets the two brake inputs and the starting gear.
      this.config.s=structuredClone(original.s);
      drivetrain();
      this.target.copy(target);this.camera.position.copy(eye);
      this.camera.fov=fov;this.camera.updateProjectionMatrix();this.camera.lookAt(this.target);
      this.paintFrame(0,0);this.publish();
    };
  }
  link=(mm:number)=>rearPose(mm,this.config.design,this.s.ring,this.s.cog,this.s.comY*1000);
  adjustFit(){
    const {fit,s,plan}=this.config;
    applyFit(s,fit,plan);
  }
  reset(){
    this.pause();
    this.external=false;
    this.ghost=undefined;
    this.first?.();
    if(this.gear){
      this.s.cog=this.gear.teeth;this.s.ring=this.gear.ring;
    }
    this.s.front=this.s.rear=this.s.shift=0;
    this.adjustFit();
    this.f=advance(initial(this.s),this.s,this.link,0);
    this.residual=0;
    this.history=[];
    this.paintFrame(0,0);
    this.save();
    this.publish();
  }
  private save(){
    const {fit,design}=this.config;
    this.history.push({frame:{...this.f},input:{...this.s},fit:{...fit},design,restore:this.body!.drive.checkpoint()});
    if(this.history.length>1800)this.history.splice(0,120);
    this.cursor=this.history.length-1;
  }
  get point(){return this.history[this.cursor]}
  seek(index:number){
    this.pause();
    this.restore(Math.round(clamp(index,0,this.history.length-1)));
    this.publish();
  }
  private restore(i:number){
    this.cursor=i;
    const p=this.point;
    this.f={...p.frame};
    p.restore();
    Object.assign(this.s,p.input);
    this.config.fit={...p.fit};
    this.config.design=p.design;
    this.paintFrame(0,0);
  }
  takeControl(){
    if(this.replay)this.history.length=this.cursor+1;
  }
  private tickRoad=(now:number)=>{
    if(!this.running)return;
    const delta=this.last?Math.min(.08,(now-this.last)*.001)*this.speed:0;
    this.last=now;
    this.residual+=delta;
    if(this.replay){
      let i=this.cursor;
      while(i<this.history.length-1){
        const elapsed=this.history[i+1].frame.t-this.history[i].frame.t;
        if(elapsed>this.residual+1e-8)break;
        this.residual-=elapsed;i++;
      }
      if(i!==this.cursor)this.restore(i);
      if(!this.replay)this.pause();
    }else if(this.residual>=step){
      const s=this.s,f=this.f;
      const turns=f.turns,t=f.t;
      if(this.gear){s.ring=this.gear.ring;s.cog=this.gear.teeth}
      s.shift=this.shifting?1:0;
      while(this.residual>=step){
        advance(f,s,this.link);this.residual-=step;
      }
      this.paintFrame(f.t-t,f.turns-turns);
      this.sound.sample(f,s,this.camera);
      if(f.t-this.point.frame.t>=.032)this.save();
      if(s.route==="stop"&&f.stoppedFor>=.7&&f.t>1){this.pause()}
    }
    if(!this.running||now-this.stamp>65){this.publish();this.stamp=now}
    if(this.running)this.raf=requestAnimationFrame(this.tickRoad);
  };
  pause(){
    cancelAnimationFrame(this.raf);this.running=false;this.last=this.residual=0;
    if(!this.external&&!this.replay&&this.point&&this.f.t>this.point.frame.t)this.save();
  }
  toggle(){
    if(this.running)this.pause();
    else{
      if(this.s.route==="stop"&&!this.f.v&&!this.replay)this.reset();
      this.running=true;this.raf=requestAnimationFrame(this.tickRoad);
    }
    this.publish();
  }
  refresh(){
    this.takeControl();
    this.adjustFit();
    if(!this.running){
      advance(this.f,this.s,this.link,0);
      this.paintFrame(0,0);
      this.save();
    }
    this.publish();
  }
  compareFrame(f:Frame,ghost?:Frame,radius=this.s.tyreRadius){
    this.ghostRadius=radius;
    this.external=true;this.ghost=ghost;this.f={...f};
    this.first?.();
    this.body!.drive.restoreGear(f.ring,f.cog);
    this.paintFrame(0,f.turns);
    this.publish();
  }
  viewAt(lens:Lens){
    this.lens=lens;
    this.draw();this.publish();
  }
  // A stand test is manually driven. It never advances the road clock,
  // adds a recording sample or changes the rider's saved input.
  probe(seconds:number,turns:number,spin:number,pull:number,compress:number,rear=this.f.rear,frontPull=0){
    const f=this.f;
    f.rearAngle-=spin;f.rearPull=pull;f.frontPull=frontPull;
    f.front=this.s.rigid?0:clamp(compress,0,60);
    f.rear=this.s.soft?clamp(rear,0,120):0;
    this.paintFrame(seconds,turns);
  }
  private paintFrame(seconds:number,turns:number){
    const f=this.f,m=this.motion!;
    m.roadFrame={seconds,crankSeconds:turns,frontAngle:f.frontAngle,rearAngle:f.rearAngle};
    m.pressure.front=f.frontPull;m.pressure.rear=f.rearPull;
    this.front.compressionMm=f.front;
    if(this.running)this.moving();
    this.draw();
  }
  private place=(world:Map<string,Matrix4>,visible:Set<string>)=>{
    const b=this.body!,s=this.s,f=this.f;
    // Entering the free garage still computes the full checkpoint. It
    // doesn't need the outdoor landscape, rider or cycle computer yet.
    if(this.deferInitialRender)return;
    const road=this.road!;
    this.rig??=new RiderRig(this.scene);
    this.computer??=new CycleComputer(this.scene);
    // The authored extraction axes already include the assembly pose.
    // Applying tyre support here would pull the wheels back together.
    if(this.scope?.separate){
      restoreSuspension(b);
      road.studio(true);this.rig!.hideFit();
      this.computer?.update(visible.has("handlebar_grips")?world.get("handlebar_grips"):undefined,f,false);
      this.fittedWorld=world;
      return;
    }
    if(s.soft||this.fitting||this.stackPlay)applySuspension(b,world,f.rear,this.config.design,this.stackPlay);
    const rear=world.get(b.ground.rear.id)!.elements,front=world.get(b.ground.front.id)!.elements;
    const rx=rear[12],ry=rear[13],dx=front[12]-rx,dy=front[13]-ry;
    const r=b.ground.rear.radius+(this.fitting?0:f.rearY*scale);
    const length=Math.hypot(dx,dy);
    let horizontal=dx;
    let fy=this.fitting?0:f.frontY;
    for(let i=0;i<4;i++){
      const y=this.fitting?b.ground.front.radius:b.ground.front.radius+(support(s,f.x+horizontal/scale)-f.frontFlat)*scale;
      horizontal=Math.sqrt(Math.max(.1,length*length-(y-r)**2));
      fy=(y-b.ground.front.radius)/scale;
    }
    if(!this.fitting)f.frontY=fy;
    const angle=this.fitting?0:slope(s),a=angle+Math.atan2(b.ground.front.radius+fy*scale-r,horizontal)-Math.atan2(dy,dx);
    pitch.makeRotationZ(a);
    pitch.setPosition(REAR_X-r*Math.sin(angle)-rx*Math.cos(a)+ry*Math.sin(a),
      r*Math.cos(angle)-rx*Math.sin(a)-ry*Math.cos(a),0);
    for(const m of world.values())m.premultiply(pitch);
    this.rig!.paint=finishSchemes.find(p=>p.id===this.paint.current.frame)!.frame;
    const fit=this.seatView?.fit??(this.seatCheck?{...this.config.fit,pose:"seated" as const,visible:true,joints:true}:this.config.fit);
    const check=this.seatCheck||!!this.seatView?.fit.visible;
    this.metrics=this.rig!.update(world,b,fit,visible,check);
    if(check)this.currentLegGap=this.metrics.legGap;
    this.equipment?.place(world,fit,f);
    this.computer?.update(world.get("handlebar_grips"),f,this.lens==="第一视角"||this.lens==="自由");
    road.studio(this.fitting);
    if(!this.fitting)road.update(s,f,this.forces,horizontal/scale,this.ghost,this.ghostRadius);
    if(!this.scope?.fixedCamera)this.frameCamera();
    this.fittedWorld=this.fitting?world:undefined;
  };
  private frameCamera(){
    const {camera:c,lens:l,target:t,metrics}=this;
    this.wideRide=l==="侧面"||l==="跟随"||l==="第一视角";
    if(this.fitting&&this.seatView){
      const {fit,measuring,lean,yaw,pitch,zoom,x,y}=this.seatView,whole=fit.visible;
      if(!whole)this.rig!.hide();
      const headroom=Math.max(0,fit.height-175)*.019+Math.max(0,fit.saddle-790)*.0024;
      t.set(whole?-.18:-.62,whole?2.01+headroom/2:measuring?1.72:2.10,0);
      c.fov=31;
      const extent=(whole?Math.max(5.15+headroom,5.48/c.aspect):measuring?
        Math.max(3.02,2.22/c.aspect):Math.max(2.01,1.84/c.aspect))/zoom;
      const azimuth=yaw-.28+lean,altitude=.13+pitch;
      const view=vec.set(Math.sin(azimuth),Math.sin(altitude),Math.cos(azimuth)).normalize();
      const right=new Vector3(0,1,0).cross(view).normalize();
      const up=new Vector3().crossVectors(view,right);
      t.addScaledVector(right,-x*extent/this.canvas.clientHeight).addScaledVector(up,y*extent/this.canvas.clientHeight);
      c.position.copy(view).multiplyScalar(extent/(2*Math.tan(c.fov*Math.PI/360))).add(t);
      c.updateProjectionMatrix();c.lookAt(t);return;
    }
    if(this.fitting&&this.seatCheck){
      t.set(-.094,2.13,0);
      c.fov=31;
      const space=Math.max(6/c.aspect,5.75+Math.max(0,this.config.fit.height-175)*.023);
      vec.set(-.22,.10,this.otherSide?-1:1);
      c.position.copy(vec.setLength(space/(2*Math.tan(c.fov*Math.PI/360)))).add(t);
      c.updateProjectionMatrix();c.lookAt(t);return;
    }
    if(this.fitting){
      this.rig!.hide();
      if(l==="自由")return;
      t.set(-.094,1.289,0);
      c.fov=31;
      const dist=Math.max(5.6/c.aspect,4.04)/(2*Math.tan(c.fov*Math.PI/360));
      vec.set(-.336,.175,this.otherSide?-1:1);
      c.position.copy(vec.setLength(dist)).add(t);c.updateProjectionMatrix();c.lookAt(t);
      return;
    }
    if(l==="自由")return;
    const eye=l==="第一视角",follow=l==="跟随";
    c.fov=eye?97:follow?42:34;
    c.far=250;
    if(eye&&metrics){
      this.rig!.head.visible=false;
      c.position.copy(metrics.eye);
      t.copy(metrics.lookAt);
    }else{
      const {fit}=this.config,rider=fit.visible;
      const extra=Math.max(0,(fit.saddle-710)*.0025)+Math.max(0,(fit.height-175)*.013)+(fit.pose==="stand"?.28:0);
      const compact=this.canvas.clientHeight<445;
      const small=this.canvas.clientHeight<300;
      const wide=l==="侧面"||follow;
      if(!wide)this.rig!.hide();
      const [x,y,w,h]=l==="前叉"?[1,.99,2.18,2.63]:l==="后轮"?[-1.16,.78,2.65,2.04]:
        l==="链路"?[-.76,.62,2.1,1.4]:l==="后胆"?[-.58,1.03,1.42,1.33]:
        [follow?.18:.41,rider?(follow?2.02:small?1.88:compact?2.04:2.31)+extra*.5:1.25,5.5,
          (rider?(small?7.73:compact?6.92:5.92)+extra:compact?4.25:3.95)*(follow?1.16:1)];
      t.set(x,y+1.35*Math.sin(slope(this.s)),0);
      const distance=Math.max(w/c.aspect,h)/(2*Math.tan(c.fov*Math.PI/360));
      vec.set(follow?-2.18:wide?-.224:-.22,follow?.295:wide?.033:.1,1);
      c.position.copy(vec.setLength(distance)).add(t);
    }
    c.updateProjectionMatrix();c.lookAt(t);
  }
  override destroy(){
    cancelAnimationFrame(this.resumeFrame);this.screen?.dispose();this.screen=undefined;
    this.scope?.dispose();this.pause();this.abort.abort();this.release?.();
    this.releaseBrakes?.();this.releaseBrakes=undefined;
    this.sound.dispose();
    if(this.body&&this.routeScene)restoreSuspension(this.body);
    this.equipment?.dispose();this.rig?.dispose();this.computer?.dispose();this.routeScene?.dispose();
    super.destroy();
  }
}

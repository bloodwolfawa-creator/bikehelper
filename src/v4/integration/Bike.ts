import { isRoad, roadPart, roadBar } from "../../data/road";
import { readTuning } from "../../rideTuning";
import { AXLE_Y, BB, CHAIN_Z, REAR_X, CROWN, HEAD, FRONT_X } from "../../engine/frameDatums";
import type { FrontPose } from "../../motion/steer";
import { Box3, InstancedMesh, Matrix4, Mesh, Raycaster, Vector2, Vector3 } from "three";
import { advance } from "../../engine/explode/whole";
import { createRideFit, intersectRide, ScopeFlight } from "../../camera/fit/whole";
import { Motion } from "./motion";
import type { Returns } from "./brakeReturn";
import { replaceHead } from "../../engine/explode";
import { locate, patch, useView } from "../../state";
import type { AssemblyPart } from "../../data/assembly";
import type { U1LayoutReport } from "../../ui/shell";
import type { Interaction } from "../foundation/contracts";
import { compose } from "../foundation/frame";
import { catalog, openSlot, type Choice, type Slot } from "../head/model";
import { Stage, gestures, views } from "../head/view";
import { loadBody, type Body } from "./body";
import { planBike, bolts } from "./plan";

import { BikeFinish } from "./finish";
import { Hoses } from "./hoses";
import { Inspection, type InspectSnapshot } from "./inspection";
import { garageSelection } from "./garage";

export interface BikeView {
  selected:string;
  level:Interaction["level"];
  progress:number;
  facing:string;
  camera:Interaction["camera"];
  eye?:number[];
  target?:number[];
  front?:FrontPose;
  pressure?:{front:number;rear:number};
  inspection?:InspectSnapshot;
  cadence?:number;
  teeth?:number;
  ring?:number;
  showHoses?:boolean;
}
export class Bike extends Stage {
  body?:Body;
  readonly paint=new BikeFinish();
  readonly inspect=new Inspection();
  readonly hoses=new Hoses();
  private preview?:Record<string,string>;
  private original?:BikeView;
  private undoSlots?:Record<string,string>;
  get comparing(){return !!this.preview}
  get canUndoSwap(){return !!this.undoSlots && !this.preview}
  get openChain(){return !!this.body?.drive.canFeed && !this.motion?.trial && !this.motion?.probe && !this.motion?.hold}
  // The live chain can travel outside its original closed-loop bounds.
  // Include the centres of every plate, pin and roller without transforming
  // the chain-wide picking box a second time for each individual link.
  private chainBounds(world:ReadonlyMap<string,Matrix4>){
    if(!this.openChain || this.frame.level!=="assembly" || !this.frame.progress)return;
    const box=new Box3(),p=new Vector3();
    for(const {anchor,unit} of this.body!.items){
      if(!(unit.mesh instanceof InstancedMesh) || !unit.id.startsWith("chain_"))continue;
      const transform=world.get(anchor.partId)!;
      for(let i=0;i<unit.mesh.count;i++){
        // Only the translation column contributes to the instance centre.
        p.fromArray(unit.mesh.instanceMatrix.array,16*i+12);
        box.expandByPoint(p.applyMatrix4(transform));
      }
    }
    return box.isEmpty()?undefined:box.expandByScalar(.035);
  }
  private lastShiftUpdate=0;
  get shifting(){return !!this.body?.drive.gearing?.shifting}
  get busy(){return !!this.pending||this.mounting}
  async compare(slots?:Record<string,string>){
    const next=garageSelection(slots??useView.getState().slotSelection);
    if(!next || this.disposed || this.shifting)return;
    if(!this.original)this.original=this.snapshot();
    else if(isRoad(next)){
      // Preserve the inspection angle while comparing different road parts.
      Object.assign(this.original,{facing:this.facing,camera:this.frame.camera,
        eye:this.camera.position.toArray(),target:this.target.toArray()});
    }
    this.preview=slots?next:undefined;
    const saved=this.original;
    this.initial=slots?{...saved,pressure:undefined,inspection:undefined}:saved;
    if(!slots)this.original=undefined;
    await this.load(next["slot.fork"],next["slot.wheelset"]);
  }
  applySwap(){
    if(this.busy||!this.preview||this.error||!this.body)return;
    this.undoSlots=useView.getState().slotSelection;
    this.preview=undefined;this.original=undefined;
    patch({slotSelection:this.body.selection,guide:"",l2Params:{},l2ParamsPreset:undefined});
    this.change();
  }
  async undoSwap(){
    if(!this.undoSlots||this.busy)return;
    const before=this.undoSlots;
    await this.compare(before);
    if(this.preview&&this.body&&!this.error){
      this.applySwap();this.undoSlots=undefined;this.change();
    }
  }
  slot?:Slot;
  parts:AssemblyPart[]=[];
  selected="";
  detail:Choice["detail"]="low";
  failures:string[]=[];
  error="";
  playing=0;
  backwards=false;
  front:FrontPose={angleDeg:0,compressionMm:0};
  motion?:Motion;
  private flight=new ScopeFlight();
  private overview?:{key:string;pose:ReturnType<ReturnType<typeof createRideFit>>};
  get actual(){return this.motion?.actual??this.front}
  // Built-in fallback has no separate steering stack. Never queue a target
  // that would be applied unexpectedly on a later switch to a full model.
  get steeringAvailable(){return this.detail!=="builtin" && !!this.motion?.brake?.front.chain}
  private parking=false;
  private returning=0;
  private parkingTask?:Promise<void>;
  private swapping=0;
  riding=false;
  coasting=false;
  private rideFrame=0;
  private lastRide=0;
  private elapsed=0;
  paused=new Set<string>();
  change=()=>{};
  private pending?:Slot;
  private loading=false;
  private disposed=false;
  private releaseGestures:()=>void;
  private openingPanel=false;
  private mounting=false;
  private stopListening:()=>void;
  private life=new AbortController();

  constructor(canvas:HTMLCanvasElement,private initial?:BikeView,private returns:Returns={},private readonly desk=false,private readonly visit=false,private readonly scopedSlots?:Record<string,string>) {
    super(canvas,"");
    this.facing="auto";
    gestures(this,id=>{
      this.stop();
      if(id&&this.additional.has(id)&&this.onAccessory){this.onAccessory(id);return}
      this.select(id);
      if(!this.desk && id && this.frame.level==="assembly" && this.frame.camera==="auto"){
        this.level(bolts.has(id)||id.includes(".rail_")?"part":"local");
      }
    },()=>{this.flight.cancel();this.change()});
    // gestures() owns DOM properties, not addEventListener subscriptions.
    // A later owner of the same canvas must keep its handlers.
    const keys=["oncontextmenu","onwheel","onpointerdown","onpointermove","onpointerup",
      "onpointercancel","onlostpointercapture"] as const;
    const installed=keys.map(key=>[key,canvas[key]] as const);
    this.releaseGestures=()=>{
      for(const [key,handler] of installed)if(canvas[key]===handler)canvas[key]=null;
    };
    if(this.desk){this.stopListening=()=>{};return}
    this.stopListening=useView.subscribe((s,old)=>{
      if(this.openingPanel || !this.frame || s.mode!==0)return;
      if(s.focus!==old.focus && !s.highlight.length && !s.cameraId){
        this.stop();
        this.setView("assembly");
        this.facing="auto";
        this.selected="";
        if(s.selected)patch({selected:""});
      }else{
        if(s.explosion>0 && !this.frame.progress && this.motion && !this.motion.atRest){
          if(!this.parkingTask)void this.parkFront().then(()=>{
            if(!this.disposed && !this.pending)patch({explosion:useView.getState().explosion});
          });
          return;
        }
        if(this.frame.progress && !s.explosion){
          // Only the steering return needs these extra ticks. Brakes keep their own easing.
          this.returning=this.motion?.atRest && !this.front.angleDeg && !this.front.compressionMm?0:4;
        }
        this.frame.progress=s.explosion;
        this.selected=this.parts.some(p=>p.partId===s.selected)?s.selected:"";
        this.frame.selectedId=this.selected && this.selected!==this.body?.frameId && !this.body?.brake.byId(this.selected) &&
          this.frame.order.includes(this.selected)?this.selected:null;
      }
      this.draw();
      this.change();
    });
  }

  layoutChanged=(report:U1LayoutReport)=>{
    if(this.disposed)return;
    const last=this.layout;
    if(last && last.canvas.width===report.canvas.width && last.canvas.height===report.canvas.height &&
      last.safeArea.width===report.safeArea.width && last.safeArea.height===report.safeArea.height &&
      last.safeArea.x===report.safeArea.x && last.safeArea.y===report.safeArea.y &&
      !last.occlusions.length && !report.occlusions.length){
      this.layout=report;
      return;
    }
    this.resize(report);
    if(!this.body && !this.loading && this.layout && !this.error)void this.init();
  };
  private async init(){
    this.loading=true;
    try{
      const selection=this.scopedSlots??useView.getState().slotSelection;
      await this.load(selection["slot.fork"],selection["slot.wheelset"]);
    }catch(e){this.failed(e)}
    finally{this.loading=false}
  }
  private failed(e:unknown){
    if(this.disposed)return;
    console.error(e);
    this.error="装入失败，请重试或打开急救。";
    this.change();
  }
  async load(fork:string,wheelset=(this.scopedSlots??useView.getState().slotSelection)["slot.wheelset"]){
    if(this.disposed||this.shifting)return;
    this.stop();
    this.stopDrive();
    const swap=++this.swapping;
    await this.parkFront();
    if(this.disposed || swap!==this.swapping)return;
    this.pending?.clear();
    const query=new URLSearchParams(location.search);
    const selection:Record<string,string>={...(this.preview??this.scopedSlots??useView.getState().slotSelection),"slot.fork":fork,"slot.wheelset":wheelset};
    const slot=this.pending=openSlot(fork,this.layout.safeArea,query.has("test")?query.get("fail")||"":"",isRoad(selection),roadBar(selection));
    try{
      const level=this.frame?.level??this.initial?.level??"assembly";
      const choice=await slot.select(level==="assembly"?"low":"high");
      if(this.disposed || swap!==this.swapping || this.pending!==slot)return;
      const body=await loadBody(selection,this.life.signal,choice.model,choice.detail==="high"?"high":"low");
      if(this.disposed || swap!==this.swapping || this.pending!==slot){body.close();return}
      const next=this.frame?replaceHead(this.frame,choice.model.frame.anchors):{accepted:true,frame:choice.model.frame};
      if(!next.accepted){body.close();throw Error("Unresolved head anchors")}
      const {parts}=catalog(choice.model,fork);
      const previous=this.body?.findWheel(this.selected);
      const releases=this.motion?.returns(performance.now())??this.returns;
      this.returns={};
      const was=this.body?.selection;
      const same=was&&Object.keys(was).every(k=>was[k]===selection[k]);
      if(!same)this.rideBench="";
      const retained=this.initial??(same?{inspection:this.inspect.snapshot(),
        cadence:this.body?.drive.cadenceRpm,ring:this.body?.drive.gearing?.ring,teeth:this.body?.drive.requestedTeeth}:undefined);
      if(was && !this.initial && !this.preview && Object.keys(was).some(k=>was[k]!==selection[k]))this.undoSlots=undefined;
      this.detach();
      this.motion?.trial?.reset();
      this.motion?.rolling.dispose();
      this.body?.close();
      if(this.model && (fork!==(this.scopedSlots??useView.getState().slotSelection)["slot.fork"] || choice.detail==="builtin"))
        this.front={angleDeg:0,compressionMm:0};
      const trial=query.has("test") && query.get("chainRelease")==="1";
      const hold=choice.detail==="high" && query.has("test") && query.get("holdPhase")==="1";
      const tune=this.visit||trial||hold?{}:readTuning(selection);
      this.motion=new Motion(body,this.motion,trial && choice.detail!=="builtin"?choice.detail:undefined,hold,tune);
      this.body=body;
      for(const {unit} of body.items)this.scene.add(unit.mesh);
      this.slot?.clear();
      this.slot=slot;
      this.pending=undefined;
      this.error="";
      this.detail=choice.detail;
      this.failures=choice.failures;
      this.parts=[...parts.filter(p=>p.partId!=="frame_main" && !p.partId.startsWith("brake_levers")),...this.body.parts];
      if(isRoad(selection))this.parts=this.parts.map(p=>({...p,...roadPart(p.partId,selection)}));
      this.attach(choice.model,next.frame);
      this.paint.mount(this.scene,this.body,this.model);
      this.inspect.mount(this,this.body);
      if(retained?.inspection)this.inspect.restore(retained.inspection);
      if(retained?.cadence)body.drive.setCadence(retained.cadence);
      if(retained?.teeth && body.drive.gearing){
        const wanted=retained.teeth;
        const nearest=isRoad(selection)?body.drive.gearing.options.reduce((a,b)=>
          Math.abs(a-wanted)<=Math.abs(b-wanted)?a:b):wanted;
        if(!body.drive.restoreGear(retained.ring??body.drive.gearing.ring,nearest))
          body.drive.setTeeth(nearest);
      }
      if(tune.drivetrain_shift)body.drive.setTuning(tune.drivetrain_shift);
      const initial=this.initial;
      this.initial=undefined;
      if(initial){
        this.hoses.shown=initial.showHoses??true;
        this.facing=initial.facing;
        this.selected=initial.selected;
        this.frame.level=initial.level;
        this.frame.camera=initial.camera;
        if(initial.front&&choice.detail!=="builtin")this.front={...initial.front};
        if(initial.pressure)this.motion.pressure={...initial.pressure};
        if(initial.camera==="manual" && initial.eye && initial.target){
          this.camera.position.fromArray(initial.eye);
          this.target.fromArray(initial.target);
          this.camera.lookAt(this.target);
        }
      }
      this.motion.resume(releases,performance.now());
      const replacement=previous && body.wheels.anchors.find(a=>a.wheel===previous.wheel && a.role===previous.role);
      const id=(initial && this.parts.some(p=>p.partId===initial.selected)?initial.selected:"") || next.frame.selectedId || replacement?.partId || (body.parts.some(p=>p.partId===this.selected)?this.selected:"");
      if(!id && this.frame.level!=="assembly"){
        this.frame.level="assembly";this.facing="auto";this.frame.camera="auto";
      }
      // In a tool the guide owns selection, focus and progress. Publishing a
      // second initial patch here could erase its first highlighted step.
      if(this.desk){this.change();return}
      // Prepare transforms now. Explore commits the canvas after the new dock
      // and the optional rear material are installed in the same layout pass.
      this.mounting=true;
      patch({selected:id,highlight:id?[id]:[],cameraId:id,
        ...(initial && {explosion:initial.progress}),...(!this.preview&&{slotSelection:selection})});
    }catch(e){
      if(swap!==this.swapping || this.pending!==slot)return;
      this.pending=undefined;
      slot.clear();
      this.failed(e);
    }
  }

  finishMount(body:Body,report:U1LayoutReport){
    if(this.disposed || !this.mounting || body!==this.body)return;
    this.layoutChanged(report);
    this.mounting=false;
    this.render();
    this.change();
  }
  override detach(){
    this.overview=undefined;
    this.inspect.dispose();
    this.paint.release();
    this.hoses.release();
    super.detach();
  }
  override render(){
    if(!this.disposed && !this.mounting)
      this.inspect.draw(this,()=>this.paint.draw(this.frame?.progress??0,()=>super.render(!!this.playing||this.riding||this.coasting||this.parking||!!this.returning||!!this.motion?.easing)));
  }
  // Both views use mode 0. Ignore the destination's synchronous store writes
  // while it snapshots this view and configures its own viewport.
  openPanel(open:()=>void){
    this.openingPanel=true;
    try{open()}finally{this.openingPanel=false}
  }
  private fitView(plan:ReturnType<typeof planBike>,frame:Interaction,world:ReadonlyMap<string,Matrix4>){
    if(frame.camera!=="auto")return;
    const {canvas,safeArea,occlusions}=this.layout;
    const {fov,near,far}=this.camera;
    const direction=this.facing==="auto"?undefined:this.facing==="left"?[0,.12,-1] as [number,number,number]:views[this.facing];
    const lens={...canvas,fov,near,far,direction,margin:14};
    // Fit the installed bike once, independent of wheel phase, pedalling,
    // shifting or brake chatter. A new model invalidates this in detach().
    // A local crank view also needs a fixed envelope. Fitting the spinning
    // pedals each frame otherwise moves the camera under the user's hand.
    const localDrive=frame.level==="local"&&this.body!.items.some(
      i=>i.unit.id==="pedals"&&plan.visible.has(i.anchor.partId));
    if((frame.level==="assembly"||localDrive)&&!frame.progress&&!this.inspect.detached){
      const key=JSON.stringify([canvas.width,canvas.height,safeArea,occlusions,this.facing,fov,near,far,
        localDrive?[this.selected,...plan.focus]:null]);
      if(this.overview?.key===key)return this.overview.pose;
      const rest=new Map(frame.anchors.map(a=>[a.partId,new Matrix4().fromArray(a.world)]));
      const pose=createRideFit(lens,plan,this.selected)(frame,rest);
      this.overview={key,pose};
      return pose;
    }
    // During disassembly the tyre travels with its axle. Its square
    // bounding box must not inherit the wheel's frozen spin angle.
    let fitWorld=world;
    if(frame.level==="assembly"){
      const wheels=this.body!.wheels.anchors;
      const stable=new Map(world);
      for(const a of wheels){
        if(a.role!=="body"&&a.role!=="tyre")continue;
        const mount=wheels.find(p=>p.wheel===a.wheel&&p.role==="mount")!;
        stable.set(a.partId,world.get(mount.partId)!.clone().copyPosition(world.get(a.partId)!));
      }
      fitWorld=stable;
    }
    return createRideFit(lens,plan,this.selected,this.chainBounds(world))(frame,fitWorld);
  }
  accessoryPose?:(world:Map<string,Matrix4>)=>void;
  onAccessory?:(id:string)=>void;
  refineView?:(visible:Set<string>,focus:Set<string>)=>void;
  roadPose?:(world:Map<string,Matrix4>,visible:Set<string>)=>void;
  override draw(){
    if(!this.body || !this.layout || !this.studio || !this.motion || this.disposed)return;
    const {safeArea,occlusions}=this.layout;
    if(safeArea.width<=32 || safeArea.height<=32)return;
    const f=this.frame;
    Object.assign(f,{safeArea,occlusions});
    const plan=planBike(f,this.body,this.selected);
    const {frame,visible,focus,offsets,muted}=plan;
    this.refineView?.(visible,focus);
    this.focus=focus;
    const symptom=this.motion.symptom;
    const tick=this.motion.roadFrame;
    const sample=this.motion.sample(frame,offsets,tick?.seconds??this.elapsed,tick?tick.crankSeconds>0:this.riding,this.front,this.parking || !!this.pending,this.parking || this.returning ? .25 : 1,this.coasting);
    if(tick)tick.crankSeconds=tick.seconds=0;
    this.elapsed=0;
    const {world,paused}=compose(sample.presented,{explode:()=>sample.explode,motion:sample.motion});
    if(this.roadPose)this.roadPose(world,visible);
    else this.body.ground.align(world,f.level==="assembly"&&!f.progress&&!this.inspect.detached);
    if(!f.progress)this.inspect.shift(world);
    this.accessoryPose?.(world);
    const camera=this.fitView(plan,sample.presented,world);
    this.hoses.update(this.scene,this.body,world,!f.progress && f.level==="assembly" &&
      !this.inspect.detached && !this.inspect.ids.some(key=>this.inspect.get(key).hidden));
    this.paused=paused;
    this.body.display(world,visible,this.selected);
    sample.displayChain();
    for(const unit of this.model.units){
      const mesh=unit.mesh;
      if(unit.id.startsWith("brake_levers")){mesh.visible=false;continue}
      mesh.visible=visible.has(unit.id);
      mesh.matrix.copy(world.get(unit.id)!);
      if(!("keys" in this.model)){
        const p=f.anchors.find(p=>p.partId===unit.id)!;
        mesh.matrix.multiply(new Matrix4().fromArray(p.world).invert()).multiply(new Matrix4().makeTranslation(...unit.origin));
      }
      mesh.matrixWorldNeedsUpdate=true;
    }
    this.finish.update(this.selected==="frame.head_tube"?"frame_main":f.selectedId,muted);
    const pose=this.flight.sample(plan,camera,()=>this.draw());
    if(pose){
      this.lastPose=pose;
      this.camera.position.fromArray(pose.position);
      this.target.fromArray(pose.target);
      this.camera.lookAt(this.target);
    }
    this.render();
    const notice=this.motion.rearNotice;
    sample.commit();
    const stopped=this.coasting && (!this.motion.brake?.rear.chain ||
      Math.abs(this.motion.brake.state.rear.axis.omega)<1e-6);
    if(stopped)this.coasting=false;
    if(stopped || symptom!==this.motion.symptom || notice!==this.motion.rearNotice)this.change();
    if(this.returning && !f.progress && !this.parking)this.returning--;
    if(!tick)this.schedule();
  }
  readonly additional=new Map<string,{mesh:Mesh;box:Box3;variant:string}>();
  // The garage masks roots only for the duration of the draw call.
  // Hit testing must use the same set even after visibility is restored.
  readonly maskedRoots=new Set<import("three").Object3D>();
  override pick(x:number,y:number){
    if(!this.body || !this.model)return;
    const {width,height}=this.layout.canvas;
    const ray=new Raycaster();
    ray.setFromCamera(new Vector2(2*x/width-1,1-2*y/height),this.camera);
    const units=[...this.model.units,...this.body.items.map(i=>i.unit)].filter(u=>u.mesh.visible);
    const roots=[...units.map(u=>u.mesh),...Array.from(this.additional.values(),u=>u.mesh).filter(m=>m.visible)];
    for(const {object} of intersectRide(ray,roots.filter(root=>!this.maskedRoots.has(root)))){
      if(!object.visible)continue;
      if(this.additional.get(object.name)?.mesh===object)return object.name;
      const id=this.body.pick(object) || this.model.pick(object);
      if(id && !this.inspect.get(this.inspect.of(id)).hidden)return id==="frame_main"?this.body.frameId:id;
    }
  }
  select(id?:string){
    if(id)locate([id]);
    else patch({selected:"",highlight:[],cameraId:""});
  }
  rideBench="";
  testRide(id:string,teeth?:number){
    this.rideBench=id;
    const drive=this.body?.drive;
    const options=drive?.gearing?.options;
    if(teeth&&options?.length){
      // A mountain training cassette can have fewer sprockets than its installed kit.
      drive!.setTeeth(options.reduce((a,b)=>Math.abs(a-teeth)<=Math.abs(b-teeth)?a:b));
    }
    if(!this.riding)this.toggleDrive();
    switch(id){
      case "drivetrain_shift":return this.driveView("cassette");
      case "bottom_bracket_crank":return this.driveView("left");
      case "hydraulic_disc":return this.driveView("brake");
      case "wheel_truing":return this.driveView("rim");
      case "rear_hub_freehub":return this.driveView("hub");
      case "headset_threadless":return this.driveView("head");
      case "air_suspension_fork":return this.driveView("fork");
    }
  }
  driveView(focus:"drive"|"cassette"|"crank"|"brake"|"rim"|"hub"|"left"|"head"|"fork"|"hoods"){
    if(!this.frame || this.frame.progress || this.frame.level!=="assembly")return;
    this.flight.cancel();
    this.setView("manual");
    // Keep the physical drivetrain fully assembled and running under a close camera.
    const [x,y,width,height,yaw,side=1,z=CHAIN_Z]=focus==="drive"?
      [(REAR_X+BB[0])*.5,.70,1.94,1.12,-.07]:
      focus==="cassette"?[REAR_X,AXLE_Y-.16,.85,.9,-.34]:
      focus==="brake"?[REAR_X+.08,AXLE_Y+.07,.7,.67,.24,-1,-.14]:
      focus==="rim"?[REAR_X,AXLE_Y,1.3,2,-3.6,1,0]:
      focus==="hub"?[REAR_X,AXLE_Y,1.32,1.25,-.45]:
      focus==="hoods"?[HEAD[0]+.36,HEAD[1]+.10,1.54,.89,1.62,1,0]:
      focus==="head"?[HEAD[0],HEAD[1]+.02,1.22,.99,1.6,1,0]:
      focus==="fork"?[(CROWN[0]+FRONT_X)/2,(CROWN[1]+AXLE_Y)/2,1.56,2.05,1.1,1,0]:
      focus==="left"?[BB[0],BB[1],1.1,1.04,.72,-1,-.13]:
      [BB[0],BB[1]+.04,.85,.76,.22];
    const span=Math.max(height,width/this.camera.aspect);
    const distance=span/(2*Math.tan(this.camera.fov*Math.PI/360));
    this.target.set(x,y,z);
    this.camera.position.set(yaw,.16,side).setLength(distance).add(this.target);
    this.camera.lookAt(this.target);
    this.draw();
    this.change();
  }
  view(name?:string){
    if(!this.frame)return;
    this.setView("view");
    this.flight.cancel();
    this.facing=name??"auto";
    this.draw();
    this.change();
  }
  level(level:Interaction["level"]){
    if(!this.frame || this.shifting)return;
    this.stop();
    this.frame.level=level;
    if(this.frame.camera==="auto")this.facing="auto";
    this.draw();
    this.change();
    if(!this.preview && level!=="assembly" && this.detail==="low" && !this.failures.length && !this.pending)
      void this.load((this.scopedSlots??useView.getState().slotSelection)["slot.fork"]);
  }
  stop(){
    cancelAnimationFrame(this.playing);
    this.playing=0;
    this.change();
  }
  // Coalesce slider events while the old, still-mounted frame drains.
  private parkFront(){
    if(this.parkingTask)return this.parkingTask;
    if(!this.motion || this.motion.atRest)return Promise.resolve();
    this.parking=true;
    this.returning=0;
    const drain=async()=>{
      for(let i=0; i<5 && !this.disposed && !this.motion?.atRest;i++){
        await new Promise<void>(done=>requestAnimationFrame(()=>done()));
        this.draw();
      }
      if(!this.disposed && !this.motion?.atRest)throw Error("Front failed to park");
    };
    return this.parkingTask=drain().finally(()=>{this.parking=false;this.parkingTask=undefined});
  }
  snapshot():BikeView{
    this.stop();
    this.stopDrive();
    this.flight.cancel();
    return {selected:this.selected,level:this.frame.level,progress:this.frame.progress,
      facing:this.facing,camera:this.frame.camera,eye:this.camera.position.toArray(),
      inspection:this.inspect.snapshot(),showHoses:this.hoses.shown,
      cadence:this.body?.drive.cadenceRpm,ring:this.body?.drive.gearing?.ring,teeth:this.body?.drive.requestedTeeth,
      target:this.target.toArray(),front:{...this.front},pressure:this.motion && {...this.motion.pressure}};
  }
  setFront(input:Partial<FrontPose>){
    if(!this.frame || !this.steeringAvailable || this.frame.progress || this.pending)return;
    // A manual slider input owns the pose now. Do not feed the last
    // fractional return frame back through the integer range control.
    this.returning=0;
    const from=this.actual.angleDeg;
    Object.assign(this.front,input);
    this.moving();
    this.draw();
    // A direct jump between the two extremes exceeds E98's one-frame span.
    if(Math.abs(this.front.angleDeg-from)>45)this.draw();
    this.change();
  }
  private stopDrive(){
    this.riding=false;
    this.coasting=false;
    this.lastRide=0;
    this.elapsed=0;
    cancelAnimationFrame(this.rideFrame);
    this.rideFrame=0;
  }
  setPressure(side:"front"|"rear",value:number){
    if(this.disposed || !this.motion?.brake?.[side].chain || this.frame.progress)return;
    // A release arriving during async loading must cancel the old command.
    if(value!==0 && (this.pending || this.parking))return;
    this.motion.setPressure(side,value,performance.now());
    this.schedule();
    this.change();
  }
  private schedule(){
    if(this.disposed || this.rideFrame)return;
    if(this.frame.progress || this.pending || this.parking || (!this.riding && !this.coasting && !this.returning && !this.motion?.easing)){
      this.lastRide=0;
      return;
    }
    this.lastRide ||= performance.now();
    const tick=this.rideFrame=requestAnimationFrame(now=>{
      if(this.disposed || this.rideFrame!==tick)return;
      this.rideFrame=0;
      if(this.frame.progress || this.pending || this.parking){this.lastRide=0;return}
      this.elapsed=Math.max(0,Math.min(.08,(now-this.lastRide)/1000));
      this.lastRide=now;
      const shifting=this.shifting;
      const notify=this.returning>0 || !!this.motion?.tuneFront.easing;
      this.draw();
      if(shifting && (!this.shifting || now-this.lastShiftUpdate>=80)){
        this.lastShiftUpdate=now;
        this.change();
      }else if(notify)this.change();
    });
  }
  toggleDrive(){
    if(this.disposed || this.pending || this.parking || this.inspect.detached || !this.body?.drive.supported || this.frame.progress>0 && !this.riding)return;
    this.stop();
    this.coasting=false;
    this.riding=!this.riding;
    this.draw();
    this.change();
  }
  toggleCoast(){
    if(this.shifting || this.disposed || this.pending || this.parking || this.frame.progress ||
      !this.motion?.brake?.rear.chain || (!this.riding && !this.coasting))return;
    this.stop();
    this.coasting=!this.coasting;
    this.riding=false;
    // Enter/leave the freewheel at dt=0 before consuming another tick.
    this.draw();
    this.change();
  }
  toggleBike(){
    if(!this.frame || this.shifting)return;
    const closing=this.frame.level==="assembly" && (this.playing?!this.backwards:this.frame.progress>0);
    this.stop();
    if(this.frame.level!=="assembly"){
      this.frame.level="assembly";
      this.frame.progress=0;
      if(this.frame.camera==="auto")this.facing="auto";
    }
    if(this.frame.camera==="auto")this.facing="auto";
    patch({selected:"",highlight:[],cameraId:"",explosion:this.frame.progress});
    this.backwards=closing;
    this.play(false,closing);
  }
  play(reverse=false,forceBack?:boolean){
    if(!this.frame || this.shifting)return;
    if(this.playing && !reverse){this.stop();return}
    this.stop();
    const p=this.frame.progress;
    this.backwards=forceBack??(reverse?!this.backwards:p===1 || (p>0 && this.backwards));
    let last=performance.now();
    const tick=(now:number)=>{
      if(this.parking){last=now;this.playing=requestAnimationFrame(tick);return}
      const n=advance(this.frame.progress,now-last,this.backwards,this.frame.level);
      last=now;
      this.playing=(this.backwards?n>0:n<1)?requestAnimationFrame(tick):0;
      patch({explosion:n});
    };
    this.playing=requestAnimationFrame(tick);
    this.change();
  }
  destroy(){
    if(this.disposed)return;
    this.disposed=true;
    this.releaseGestures();
    this.flight.cancel();
    this.change=()=>{};
    this.stopDrive();
    this.stopListening();
    this.stop();
    this.life.abort();
    this.pending?.clear();
    this.pending=undefined;
    this.detach();
    this.slot?.clear();
    this.motion?.trial?.reset();
    this.motion?.rolling.dispose();
    this.body?.close();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}

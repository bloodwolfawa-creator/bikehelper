import { roadShiftPaddles } from "./controlLines";
import { frontTune } from "./frontTune";
import { RollingTune } from "./rollingTune";
import type { RideTune } from "../../rideTuning";
import { Matrix4 } from "three";
import { initialBrake, sampleBrake, type BrakeSample, type Side } from "../../motion/brake";
import { advanceFront, type FrontPose } from "../../motion/steer";
import type { Interaction, Offsets } from "../foundation/contracts";
import type { Body } from "./body";
import { chainTrial } from "./chainTrial";
import { releaseProbe } from "./e113/probe";
import { phaseHold } from "./phaseHold";
import { rearNotice } from "./rearNotice";
import { discardReplaced, released, remaining, sides, support, type Returns } from "./brakeReturn";

// One clock per bike, one snapshot per displayed frame. Camera-only
// redraws take dt=0. Neither X nor E writes to the original rest table.
export class Motion {
  readonly rolling=new RollingTune();
  // Absolute wheel phase and independent crank clock from the road solver.
  roadFrame?:{frontAngle:number;rearAngle:number;crankSeconds:number;seconds:number};
  readonly tuneFront:ReturnType<typeof frontTune>;
  get issues():Record<string,string>{
    const drive=this.body.drive.fault;
    return {...this.tuneFront.faults,...this.rolling.issues,...(drive?{drivetrain_shift:drive}:{})};
  }
  get symptom(){
    return this.body.drive.symptom || this.rolling.symptom || this.tuneFront.symptom;
  }
  pressure={front:0,rear:0};
  brake?:BrakeSample;
  rearNotice="";
  private generation=0;
  private previous=initialBrake();
  private releases:Returns={};
  private driven=new Map<string,Matrix4>();
  actual:FrontPose={angleDeg:0,compressionMm:0};
  atRest=true;
  private revision:string;
  readonly trial?:ReturnType<typeof chainTrial>;
  readonly probe?:ReturnType<typeof releaseProbe>;
  readonly hold?:ReturnType<typeof phaseHold>;
  constructor(private body:Body,previous?:Motion,trialDetail?:"low"|"high",holdPhase=false,tune:RideTune={}){
    this.tuneFront=frontTune(tune,body.selection);
    this.rolling.setTuning(tune);
    if(holdPhase)this.hold=phaseHold(body);
    if(trialDetail){
      // Mutually exclusive. No fallback to the old Horst fixture on refusal.
      if(body.selection["slot.rear_frame"]==="full_sus_horst_29")
        this.probe=releaseProbe(body,trialDetail);
      else this.trial=chainTrial(body,trialDetail);
    }
    if(this.hold || this.probe || this.trial)body.drive.canFeed=false;
    this.revision=String(Number(previous?.revision??0)+1);
    if(previous)previous.generation++; // retire any uncommitted preview of the old body
    if(previous && previous.body.selection["bike.type"]===body.selection["bike.type"] &&
      previous.body.selection["slot.wheelset"]===body.selection["slot.wheelset"] &&
      previous.body.selection["slot.brakes"]===body.selection["slot.brakes"]){
      for(const side of sides){
        const {axis}=previous.previous[side];
        const same=previous.brake?.[side].chain &&
          support(previous.body.selection,side)===support(body.selection,side);
        // Carry the physical state, not the old renderer's binding token.
        // sampleBrake still validates the new anchors and syncs the new phase.
        this.previous={...this.previous,[side]:{axis:same?axis:{
          ...initialBrake()[side].axis,angle:axis.angle,suspended:true
        }}};
        if(same)this.pressure[side]=previous.pressure[side];
      }
    }
  }
  setPressure(side:Side,value:number,now:number){
    if(value===this.pressure[side])return;
    this.pressure[side]=value;
    const pull=this.previous[side].axis.pull;
    if(value===0 && pull>0 && this.brake?.[side].chain)
      this.releases[side]=released(this.body.selection,side,pull,now);
    else delete this.releases[side];
  }
  returns(now:number):Returns{
    const result:Returns={};
    for(const side of sides){
      const r=this.releases[side];
      if(r && this.brake?.[side].chain && this.pressure[side]===0)
        result[side]={...r,at:now,pull:Math.min(remaining(r,now),this.previous[side].axis.pull)};
    }
    return result;
  }
  resume(returns:Returns,now:number){
    discardReplaced(returns,this.body.selection);
    for(const side of sides){
      const r=returns[side];
      if(!r || this.pressure[side]!==0)continue;
      const pull=remaining(r,now);
      this.previous={...this.previous,[side]:{axis:{...this.previous[side].axis,pull}}};
      if(pull)this.releases[side]={...r,pull,at:now};
    }
  }
  get easing(){
    return this.tuneFront.easing || (["front","rear"] as Side[]).some(side=>{
      const b=this.brake?.status[side];
      return b && !b.gap && b.actual!==this.pressure[side];
    });
  }
  sample(frame:Interaction,x:Offsets,dt:number,running:boolean,front:FrontPose,parking:boolean,step=1,coasting=false){
    const generation=++this.generation;
    const {drive,selection}=this.body;
    const blocked=new Set(x.keys());
    const paused=frame.progress>0 || parking;
    // Preview the unthreading on a private clock. No pedal advance survives
    // a rewind or change of scope. Keep the older instrumented trials isolated.
    if (paused && drive.reseat)
      this.driven=drive.motion({...frame,progress:0,level:"assembly",selectedId:null},new Set(),0,false);
    const preview=drive.release(!this.trial && !this.probe && !this.hold &&
      frame.level==="assembly" ? frame.progress : 0);
    const trial=this.trial;
    if(frame.progress>0)this.probe?.beforePark(frame,running,parking);
    const keep=this.hold?.retain(frame.progress);
    const split=trial && frame.level==="assembly" && frame.progress>0 && !parking && trial.capture();
    const resume=!!trial?.active && !paused && !!drive.sample;
    // A trial may have written a split loop. Restore its own captured
    // tables before a scope change, or let the drive publish at zero.
    if(!split && trial && (trial.active || frame.progress===0))trial.reset(!resume);
    // Engaged freehub: slow the drive clock itself, so a locked rear
    // wheel also stops the cog, crank and link tables. Brake return
    // always uses the real display dt. A guarded side never drives a hub.
    const linked=!!this.brake?.rear.chain && drive.supported;
    const free=linked && coasting && !running;
    const drag=this.tuneFront.resistance(this.pressure.rear);
    const coupled=!this.roadFrame && linked && running && !paused && drag>0 && drag<=1;
    const elapsed=this.roadFrame?.crankSeconds??(coupled?dt*(1-drag):dt);
    if(!paused && (running || drive.sample || drive.reseat) && !this.hold?.lost)
      this.driven=drive.motion(frame,blocked,resume || keep?0:elapsed,running);
    const brake=sampleBrake(this.previous,frame,blocked,{
      selection,tuning:this.tuneFront.brake,pressure:this.pressure,paused,dt,revision:{front:this.revision,rear:this.revision},
      source:{front:{kind:"coast"},rear:free?{kind:"coast"}:
        {kind:"phase",epoch:this.revision,wheelRad:drive.sample?.phase.wheelRad??0}}
    });
    const held=new Map(brake.held);
    const offsets=new Map(brake.offsets);
    // The phase already includes pressure. Replace the brake preview's
    // independently attenuated angle before IF03 publishes its one offset.
    // Keep the accumulated freewheel lead, including after a coast or swap.
    const prior=this.previous.rear.axis, next=brake.state.rear.axis;
    if(coupled && brake.rear.chain && brake.rear.status==="active" &&
       next.phase!==undefined && prior.phase!==undefined && dt>0){
      const delta=next.phase-prior.phase;
      const angle=prior.angle+delta;
      brake.state.rear.axis={...next,angle,omega:delta/dt};
      brake.status.rear.wheelRad=angle;
      const id=brake.rear.chain.body;
      if(angle)offsets.set(id,new Matrix4().makeRotationZ(angle));
      else offsets.delete(id);
    }
    this.rolling.apply(this.body,this.previous,brake,offsets,dt,running&&!paused,paused);
    if(this.roadFrame)for(const side of sides){
      const id=brake[side].chain?.body;
      if(!id)continue;
      const angle=side==="rear"?this.roadFrame.rearAngle:this.roadFrame.frontAngle;
      offsets.set(id,new Matrix4().makeRotationZ(angle));
      brake.status[side].wheelRad=angle;
      brake.state[side].axis={...brake.state[side].axis,angle};
    }
    const moving=(running||coasting)&&Math.abs(brake.state.rear.axis.omega)>1e-6;
    const tuned=this.tuneFront.pose(front,this.actual,dt,moving,paused||!brake.front.chain);
    // F1 passes the complete paused set. Steering sees exactly the same
    // original frame as the brakes, before held wheel angles are baked in.
    let frontPose:ReturnType<typeof advanceFront>;
    const motion=(_:Interaction,occupied:ReadonlySet<string>)=>{
      frontPose=advanceFront(frame,occupied,
        {...tuned.target,forkVariant:selection["slot.fork"],linesHidden:true},this.actual,
        {step,park:paused || !brake.front.chain});
      for(const [id,m] of frontPose.offsets){
        if(offsets.has(id))throw Error("Duplicate control "+id);
        offsets.set(id,m);
      }
      return offsets;
    };
    const explode=new Map(x);
    if(preview && brake.rear.chain){
      const id=brake.rear.chain.body;
      offsets.delete(id);
      held.set(id,new Matrix4().makeRotationZ(brake.state.rear.axis.angle+preview.angle));
    }
    for(const [id,m] of preview?.offsets ?? this.driven){
      if(!paused){offsets.set(id,m);continue}
      held.set(id,m);
      // The X2 translation was measured before crank rotation. Change
      // its basis so a paused half-turn cannot flip the downward path.
      const delta=x.get(id);
      if(delta)explode.set(id,m.clone().invert().multiply(delta).multiply(m));
    }
    this.rolling.crank(this.body,offsets,paused);
    if(!paused&&selection["bike.type"]==="road")roadShiftPaddles(this.body,offsets);
    // F1 suppresses motion for a moving root AND its descendants.
    // Preserve their frozen angles under X on frame-local rest copies.
    const presented=held.size?{...frame,anchors:frame.anchors.map(a=>{
      const m=held.get(a.partId);
      return m?{...a,rest:new Matrix4().fromArray(a.rest).multiply(m).toArray()}:a;
    })}:frame;
    return {presented,motion,explode,displayChain:()=>{
      if(split)trial.display(frame.progress);
    },commit:()=>{
      if(generation!==this.generation)return;
      this.generation++;
      if(frame.progress===0 && !parking)this.hold?.observe(running);
      this.probe?.observe(frame,running,parking);
      this.rearNotice=rearNotice(this.body,frame,brake.rear.gap);
      this.brake=brake;
      this.previous=brake.state;
      for(const side of sides){
        if(!brake[side].chain || !brake.status[side].actual)delete this.releases[side];
        if(brake[side].chain)continue;
        // An invalid side retains only its legal same-canvas angle privately.
        const memory={axis:{...initialBrake()[side].axis,suspended:true}};
        const angle=brake.state[side].axis.angle;
        this.previous={...this.previous,[side]:{axis:{...memory.axis,angle}}};
        this.pressure[side]=0;
        const visible:BrakeSample=this.brake;
        this.brake={...visible,[side]:{...visible[side],memory},
          state:{...visible.state,[side]:memory},
          status:{...visible.status,[side]:{...visible.status[side],requested:0,actual:0,wheelRad:0}}};
      }
      tuned.commit();
      this.actual=frontPose.actual;
      this.atRest=frontPose.atRest;
    }};
  }
}

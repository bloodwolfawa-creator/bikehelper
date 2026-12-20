import type {TestBike,Config} from "../runtime";
import {defaultFit} from "../rider/fit";
import {psi,reboundValue} from "./suspension";
import {tyreBar} from "./checks";
import {mechanical} from "../../data/assembly";
import {L2SubsystemRegistry} from "../../engine/subsystems";
import {saveBench,readTuning,matchesBike,neutral,type RideTune} from "../../rideTuning";
import {saveSuspension,savePressure,saveSaddle} from "../profile";
import {baseType,quick,sealed,type Plan} from "../equipment/plans";
import {tuneSetup} from "../experiments";
import type {L2Params} from "../../engine/subsystems";
import {Intake,optionsFor,type Call} from "./calls";
import {bench,jobs,lookup} from "./jobs";
import {create,limit,note,type Job,type Snapshot,type Work,type Station} from "./model";

function snapshot(b:TestBike,plan:Plan):Snapshot{
  const t=b.config.tune,head=t.headset_threadless,shift=t.drivetrain_shift,disc=t.hydraulic_disc,rim=t.wheel_truing;
  const quant=(value:number)=>limit(Math.round(value),-3,3);
  const teeth=b.gear&&b.gear.options.length>1?[...b.gear.options].sort((a,z)=>a-z):[11,13,15,17,21,24,28,32,37,42,51];
  return {fit:{...b.config.fit},teeth,shift:{...shift},at:Math.max(0,teeth.indexOf(b.gear?.teeth??24)),qr:plan.slots["slot.wheelset"]===quick,mechanical:plan.slots["slot.brakes"]===mechanical,
    road:b.s.road,single:b.body!.drivetrain.config==="single_speed",soft:b.s.soft,rigid:b.s.rigid,coil:b.s.coil,
    tubeless:plan.slots["slot.wheelset"]===sealed,rack:!!plan.kit.parts.rack,
    values:{seat:1,offset:quant((disc?.caliperOffset??0)/.2),keeper:1,
      high:quant((shift?.highLimit??0)*2),low:quant(((shift?.lowLimit??10)-10)*2),cable:Number(shift?.cableClamped===0),
      index:quant((shift?.barrelTurns??0)/.5),gap:quant(((shift?.bGapMm??9)-9)/2),
      preload:quant(((head?.effectivePreload??.5)-.5)*6),loose:quant(b.s.loose*3),
      rearLoad:Math.round(b.f.rearLoad)||470,frontLoad:Math.round(b.f.frontLoad)||340,air:limit(quant((b.s.frontDamper.psi-76)/15),-2,3),slow:quant((b.s.frontDamper.rebound-44)/24),lock:Number(b.s.frontDamper.locked),
      slip:Number(b.s.slip>0),runout:quant(((rim?.leftNippleTurns??0)-(rim?.rightNippleTurns??0)||(rim?.lateralRunout??0))*3),
      broken:rim?.brokenSpoke??0,deformed:rim?.rimDeformed??0,radial:rim?.radialRunout??0}};
}
export function compatible(s:Station,bike:Snapshot){
  if(s==="shock"&&!bike.soft)return "当前车架没有后胆";
  if(s==="fork"&&(bike.coil||bike.rigid))return "当前为非气压前叉";
  if((s==="shift"||s==="cassette")&&bike.single)return "当前为单速传动";
  if(s==="tube"&&bike.tubeless)return "当前为真空胎";
  if(s==="rack"&&!bike.rack)return "本车还没有后货架";
  return "";
}
export const mismatch=(w:Work)=>w.v.regulate?"":compatible(w.job.station,w.bike);
// A detour to the track always leaves the fixture on the stand. Only
// explicit transfer can change the settings that the bike carries.
export function interlock(w:Work){
  const {v,job,live}=w,n=v.step;
  if(job.stop||job.station==="rim"&&(v.broken||v.deformed))return "当前样件须停用";
  const why=mismatch(w);
  if(why)return why;
  if(!live){
    if(w.done&&w.answered)return "";
    if(!n&&["center","index","gap","airLow","airHigh","sag","pack","rearAir","rearSlow","lock","rearLock"].includes(job.id))return "";
    return "先完成复装、检查和复盘";
  }
  if(job.station==="seat")return v.open?"座夹未锁紧":w.done?"":"先锁紧并完成整圈检查";
  if(v.regulate)return w.done?"":n===0?"选择前轮或后轮的气门":n===1?"调好后拆下气筒，再做保压复查":"完成保压复查";
  if(v.disc===4)return w.done&&!v.leaking?"":"先停用并完成专业检修和保压复查";
  if(v.pump)return "先拆下高压气筒";
  if(job.station==="disc"&&(v.looseBolt||n===5||n===6||v.held||!v.keeper||!v.seat))return "先锁紧两端，捏放刹把";
  if(job.station==="shift"&&(v.cable||n===3||n===4||v.high<0||v.low>0))return v.cable?"先固定变速线":"限位越界，先校正端点";
  if(job.station==="hub"&&n>=3&&n<8)return "先复装塔基并检查驱动";
  if(v.open||v.pin)return "先完成定位和交替锁紧";
  if(job.station==="rim"&&n===3)return "先复核张力和居中";
  if(job.station==="crank"&&v.loose<0)return "预紧过大，先复查转动";
  return "";
}
export function spec(w:Work,plan:Plan,tune:RideTune){
  const id=bench[w.job.station];
  const d=L2SubsystemRegistry.find(t=>t.id===id&&t.availableWhen(plan.slots));
  if(!d||!id)return;
  const v=w.v;
  const saved=tune[id],fields={...neutral(d,plan.slots),...saved};
  const touched=(key:string)=>!w.live||w.bike.values[key]!==v[key];
  switch(w.job.station){
    case "shift":
      // Touching the barrel must not round a fine adjustment on another
      // screw. The mounted transmission normalizes its L stop to ten.
      const keep=(key:string,value:string,fallback:number)=>w.live&&v[key]===w.bike.values[key]?w.bike.shift[value]??fallback:fallback;
      Object.assign(fields,{barrelTurns:keep("index","barrelTurns",v.index*.5),
        bGapMm:keep("gap","bGapMm",9+v.gap*2),highLimit:keep("high","highLimit",(v.high||0)/2),
        lowLimit:(w.bike.road?1:0)+keep("low","lowLimit",10+(v.low||0)/2),cableClamped:v.cable?0:1});break;
    case "headset":{
      if(!touched("preload")&&!v.aligned&&saved)break;
      const value=limit(.5+v.preload/6,0,1);
      Object.assign(fields,{topCapPreload:value,stemClampLeft:1,stemClampRight:1,spacerHeightMm:15,lockedPreload:value,effectivePreload:value,violation:0});break;
    }
    case "disc":
      if(v.disc===4)fields.bleedPortOpen=Number(!!v.leaking);
      else if(touched("offset")||!v.seat)fields.caliperOffset=v.seat?v.offset/5:.45;
      break;
    case "fork":Object.assign(fields,{lockout:v.lock,_slow:Number(v.slow>=2)});break;
    case "hub":fields.pawlSlip=v.slip;break;
    case "crank":if(touched("loose"))fields.bb_preload=1-limit(v.loose/3,0,1);break;
    case "rim":
      // This fixture adjusts lateral alignment. A radial or structural
      // fault cannot disappear simply because the user checked the rim.
      if(touched("runout"))Object.assign(fields,{lateralRunout:limit(Math.abs(v.runout/3),0,1),
        leftNippleTurns:v.runout/3,rightNippleTurns:0,brokenSpoke:v.broken});
      break;
  }
  return {id,fields};
}
export function apply(w:Work,next:Config){
  const s=next.s,plan=next.plan!,change=spec(w,plan,next.tune),v=w.v;
  if(change){
    if(w.bike.road&&change.id==="drivetrain_shift")change.fields.lowLimit--;
    next.tune[change.id]=change.fields;
    if(w.live&&change.id==="drivetrain_shift"&&w.bike.teeth.includes(v.testCog))s.cog=v.testCog;
    const fork={...s.frontDamper};
    tuneSetup(s,next.tune);
    if(w.job.station==="fork"){
      s.frontDamper.psi=psi(w);s.frontDamper.rebound=reboundValue(w);
    }else s.frontDamper=fork;
  }
  if(w.job.station==="shock"&&s.soft){
    s.rearDamper={...s.rearDamper,psi:psi(w),locked:!!v.lock,rebound:reboundValue(w)};
  }
  if(w.job.station==="seat")next.fit.saddle=v.height;
  if(v.regulate){
    if(!w.live){s.pressure=tyreBar(w);s.frontPressure=0}
    else if(v.targetWheel===1)s.frontPressure=tyreBar(w);
    else{
      // A previously linked front tyre keeps its own value as the rear changes.
      s.frontPressure=s.frontPressure||s.pressure;
      s.pressure=tyreBar(w);
    }
  }
  // Replacement and isolation exercises have no numeric substitute:
  // a loose strap must never turn into a deformed rim on the user's bike.
  if(v.disc===4&&!v.leaking){
    s.brakeLoss=0;
    if(next.tune.hydraulic_disc)next.tune.hydraulic_disc.bleedPortOpen=0;
  }
}
const key="bikehelper.repairs.v1";
function record():string[]{
  try{
    const ids=JSON.parse(localStorage.getItem(key)||"[]");
    if(Array.isArray(ids))return jobs.filter(job=>ids.includes(job.id)).map(job=>job.id);
  }catch{}
  return [];
}
export class Service{
  work?:Work;
  call?:Intake;
  offStand?:()=>void;
  calls(b:TestBike,plan:Plan){return optionsFor(snapshot(b,plan))}
  receive(ticket:Call){
    this.close();
    this.call=new Intake(ticket);
  }
  onStand(b:TestBike,plan:Plan){
    this.restore();
    const restore=b.suspend(),bike=snapshot(b,plan);
    b.config=structuredClone(b.config);
    if(!this.call!.personal){
      b.config.tune={};tuneSetup(b.s,b.config.tune);
      b.s.pressure=b.s.road?4.7:1.9;b.s.frontPressure=0;
      const f=this.call!.seatHeight;
      b.config.fit={...defaultFit,saddle:f??defaultFit.saddle};
      // A previous damper tune belongs to the owner. An independent
      // specimen must not inherit their pressure, lock or rebound.
      Object.assign(b.s.frontDamper,{psi:76,rebound:44,locked:false,negative:100});
      Object.assign(b.s.rearDamper,{psi:172,rebound:44,locked:false,negative:100});
    }
    b.s.start=0;b.s.power=0;b.s.route="plain";
    for(const issue of this.call!.pending){
      const w=create(lookup(issue.id),bike);
      apply(w,b.config);
      if(issue.id==="thorn"||issue.id==="airLow")b.s.frontPressure=b.s.road?4.7:1.9;
      if(issue.id==="thorn")b.s.pressure=b.s.road?2:.8;
      if(issue.id==="rotor")b.s.rub=.3;
      if(issue.id==="leak")b.s.brakeLoss=.72;
    }
    b.fitting=true;b.lens="侧面";b.configure();
    this.offStand=()=>{
      b.onPlace=b.onMount=undefined;
      // Remove the temporary deflection before restoring a paused ride.
      if(b.stackPlay&&b.body){b.stackPlay=0;b.draw()}
      b.fitting=false;b.seatCheck=false;b.stackPlay=0;
      this.offStand=undefined;
      if(b.body)restore();
    };
  }
  focus?:string;
  goHome?:()=>void;
  lastSearch=0;
  startExploded=new URLSearchParams(location.search).has("structure");
  last?:string;
  results=new Set(record());
  temporary=false;
  volatile=false;
  private source="";
  // Only reset a physical setup when a second editor adjusted the
  // same component. Route, weather, rider visibility and camera edits
  // must leave a half-finished repair in place.
  private revision(b:TestBike){
    const station=this.work?.job.station,fit=b.config.fit;
    if(station==="seat")return JSON.stringify([fit.saddle,fit.offset,fit.frame,fit.crank,fit.thigh,fit.shank,fit.inseam,fit.height]);
    if(station==="tube")return JSON.stringify([b.s.pressure,b.s.frontPressure]);
    if(station==="fork"||station==="shock")return JSON.stringify(station==="fork"?b.s.frontDamper:b.s.rearDamper);
    return "";
  }
  changed(b:TestBike){return this.work?.live&&this.source!==this.revision(b)}
  rejoin(b:TestBike,plan:Plan){
    const w=this.work;
    if(!w?.live||!this.changed(b))return;
    this.open(b,plan,w.job,true);
    if(w.v.regulate)this.tyre(b,w.v.targetWheel===1?1:2);
    note(this.work!,"本车设置有变化，已按新数值重新上架。","info");
  }
  guide=true;
  twoHands=false;
  queue:string[]=[];
  count=0;
  faults=0;
  private resume?:()=>void;
  get applied(){return this.work?.live&&this.work.applied===JSON.stringify(this.work.v)}
  get previewing(){return !!this.resume}
  restore(){this.offStand?.();this.resume?.();this.resume=undefined}
  tyre(b:TestBike,targetWheel:1|2){
    const w=this.work;if(!w?.live||w.job.station!=="tube"||w.v.step)return;
    const front=b.s.frontPressure||b.s.pressure,rear=b.s.pressure;
    Object.assign(w.v,{regulate:1,targetWheel,frontBar:Math.round(front*10),rearBar:Math.round(rear*10)});
  }
  open(b:TestBike,plan:Plan,job:Job,live=false){
    this.restore();
    const leak=live&&job.station==="disc"&&b.s.brakeLoss>.01&&plan.slots["slot.brakes"]!==mechanical;
    if(leak)job=lookup("leak");
    this.last=job.id;this.focus=undefined;
    this.work=create(job,snapshot(b,plan),live,this.guide);
    if(leak)Object.assign(this.work.v,{disc:4,leaking:1});
    this.work.both=this.twoHands;
    this.source=live?this.revision(b):"";
    if(live&&job.station==="tube")this.tyre(b,2);
    if(live&&(job.station==="fork"||job.station==="shock")){
      const rear=job.station==="shock",d=rear?b.s.rearDamper:b.s.frontDamper;
      Object.assign(this.work.v,{psi:d.psi,rebound:d.rebound,air:limit(Math.round((d.psi-(rear?172:76))/(rear?30:15)),-2,3),
        slow:limit(Math.round((d.rebound-44)/24),-1,2),lock:Number(d.locked)});
    }
  }
  start(b:TestBike,plan:Plan,job:Job,live=false,after:string[]=[]){
    this.call=undefined;this.count=1+after.length;this.queue=[...after];this.faults=0;
    this.open(b,plan,job,live);
  }
  next(b:TestBike,plan:Plan){
    const id=this.queue.shift();if(id)this.open(b,plan,lookup(id));
  }
  credit(){
    const w=this.work;
    if(!w?.done||!w.answered||w.live||w.job.transfer)return;
    this.results.add(w.job.id);
    try{localStorage.setItem(key,JSON.stringify([...this.results]))}catch{this.temporary=true}
  }
  close(keepCall=false){
    this.restore();this.queue=[];this.work=undefined;
    if(!keepCall)this.call=undefined;
  }
  preview(b:TestBike){
    const w=this.work;
    if(!w||this.previewing||interlock(w))return;
    this.resume=b.suspend();
    b.config=structuredClone(b.config);
    apply(w,b.config);
    b.lens="侧面";b.configure();
  }
  // The precision tool is an editor for the same mounted component. It
  // never commits a guide preset, incompatible brake or open repair.
  precision(b:TestBike,plan:Plan,id:string,fields:L2Params,teeth?:number){
    const w=this.work;
    if(w&&(!w.live||id!==bench[w.job.station]||interlock(w)))return false;
    if(!matchesBike(id,fields,plan.slots)||
       !L2SubsystemRegistry.some(d=>d.id===id&&d.availableWhen(plan.slots)))return false;
    b.scope?.restoreDrive();
    const fork={...b.s.frontDamper};
    const before=b.config.tune.air_suspension_fork;
    this.volatile=!saveBench(id,plan.slots,fields);
    const next=readTuning(plan.slots)[id];
    if(!next)return false;
    b.config.tune[id]=next;
    if(teeth&&b.gear?.options.includes(teeth))b.s.cog=teeth;
    tuneSetup(b.s,b.config.tune);
    if(id!=="air_suspension_fork")b.s.frontDamper=fork;
    else{
      const variant=plan.family===baseType(plan.slots)?"":plan.family+"/";
      if(w){b.s.frontDamper.psi=psi(w);fork.rebound=reboundValue(w)}
      if((before?._slow??0)===next._slow)b.s.frontDamper.rebound=fork.rebound;
      this.volatile=!saveSuspension(plan.slots,b.config,variant,false)||this.volatile;
    }
    b.configure();
    b.scope?.rebase();
    if(w){
      this.open(b,plan,w.job,true);
      this.work!.applied=JSON.stringify(this.work!.v);
      note(this.work!,this.volatile?"已应用，本次窗口有效。":"已在本车应用精调，可继续复查。");
    }
    return true;
  }
  commit(b:TestBike,plan:Plan){
    const w=this.work;
    if(!w?.live||interlock(w))return false;
    this.restore();
    if(this.applied)return true;
    w.applied=JSON.stringify(w.v);
    const variant=plan.family===baseType(plan.slots)?"":plan.family+"/";
    const update=()=>{
      b.configure();
      // A second adjustment can bring the part back to its *original*
      // position. Compare it with the last transfer, including after undo.
      w.bike=snapshot(b,plan);
      this.source=this.revision(b);
      return true;
    };
    if(w.job.station==="seat"){
      apply(w,b.config);
      this.volatile=!saveSaddle(plan.slots,b.config,variant);
      return update();
    }
    if(w.v.regulate){
      apply(w,b.config);
      this.volatile=!savePressure(plan.slots,b.config,variant);
      return update();
    }
    if(w.job.station==="shock"){
      apply(w,b.config);
      this.volatile=!saveSuspension(plan.slots,b.config,variant,true);
      return update();
    }
    const change=spec(w,plan,b.config.tune);if(!change){w.applied=undefined;return false}
    const {id,fields}=change;
    this.volatile=!saveBench(id,plan.slots,fields);
    apply(w,b.config);
    const reread=readTuning(plan.slots);
    // readTuning also reads the in-memory copy when storage is blocked.
    if(reread[id])b.config.tune[id]=reread[id];
    if(w.job.station==="fork")this.volatile=!saveSuspension(plan.slots,b.config,variant,false)||this.volatile;
    return update();
  }
}

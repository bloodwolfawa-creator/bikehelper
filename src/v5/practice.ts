import {brakeType,type RideTune} from "../rideTuning";
import {configure,tuneSetup,type Slots} from "./experiments";
import {clamp,combinedCentre,defaults,type Frame,type Setup} from "./physics";
import {normalize,measure,type Loadout} from "./equipment/catalog";
import {baseType,applyFit} from "./equipment/plans";
import {defaultFit,skeleton,type RiderFit} from "./rider/fit";
import {stockDesign} from "./suspension/kinematics";
import {orders,faults,repairs,type Order,type Fault,type Corrections,type Desk} from "./orders";
import type {Build} from "./workshop/assembly";
import type {Config,TestBike} from "./runtime";

export function available(o:Order,s:Setup,single:boolean,mechanical:boolean){
  if(single&&o.keys.includes("trim")||mechanical&&o.keys.includes("circuit"))return false;
  if(o.goal==="drops"||o.goal==="aerobar")return s.road;
  if(o.goal==="balance")return !s.soft&&!s.road;
  if(o.goal.startsWith("rear"))return s.soft;
  if(o.goal.startsWith("front")||o.keys.includes("head"))return !s.rigid&&!(o.goal==="frontAir"&&s.coil);
  return true;
}
export const numberOf=(o:Order)=>String(o.id+1).padStart(2,"0");
export function destination(o:Order):Desk{
  if(o.goal==="stow"||o.goal==="balance")return "配车";
  if(o.goal.startsWith("front")||o.goal.startsWith("rear"))return "悬架";
  if(["height","drops","aero","aerobar"].includes(o.goal))return "骑手";
  return o.goal==="mechanic"?"诊断":"试骑";
}
const basis=(o:Order,k:Fault)=>o.keys.includes(k)?repairs[k].offset:0;
export function inspection(o:Order,c:Corrections){
  const residual=(k:Fault)=>(c[k]??0)+basis(o,k);
  const bad=faults.filter(k=>Math.abs(residual(k))>repairs[k].tol+.000001);
  const error=(k:Fault)=>bad.includes(k)?residual(k):0;
  const tune:RideTune={
    drivetrain_shift:{barrelTurns:clamp(error("trim"),-2,2)},
    hydraulic_disc:{caliperOffset:clamp(error("disc"),-.6,.6),bleedPortOpen:Number(!!error("circuit"))},
    rear_hub_freehub:{pawlSlip:Math.min(1,Math.abs(error("hub"))/100)},
    bottom_bracket_crank:{bb_preload:Math.max(0,1-Math.abs(error("arm"))/100)},
    wheel_truing:{leftNippleTurns:clamp(error("rim"),-2,2),lateralRunout:0,radialRunout:0},
    headset_threadless:{effectivePreload:.5+clamp(error("head"),-100,100)/200},
  };
  return {tune,bad,residual};
}
export function orderConfig(slots:Slots,o:Order):Config{
  const tune=inspection(o,{}).tune;
  const s=Object.assign(configure(slots,tune),{power:225,start:18},o.input,{route:o.route});
  const fit={...defaultFit};
  switch(o.goal){
    case "low":s.pressure=s.road?2:.8;break;
    case "high":s.pressure=s.road?8:3.8;break;
    case "frontLock":s.frontDamper.locked=true;break;
    case "frontSlow":s.frontDamper.rebound=100;break;
    case "frontAir":s.frontDamper.psi=35;break;
    case "rearLock":s.rearDamper.locked=true;break;
    case "rearSlow":s.rearDamper.rebound=98;break;
    case "rearAir":s.rearDamper.psi=85;break;
    case "aero":fit.pose="stand";break;
    case "height":fit.saddle=830;fit.joints=true;break;
  }
  const config:Config={s,tune,fit,design:{...stockDesign}};
  const kit:Partial<Loadout>|undefined=o.goal==="balance"?
    {parts:{rack:"rails",left:"large",right:"large"},cargo:{left:5,right:1}}:
    o.goal==="stow"?{parts:{front:"box",top:"long",saddle:"mini"},cargo:{front:2},color:"river"}:
    o.goal==="aerobar"?{parts:{extension:"aero"},gripping:false}:undefined;
  if(kit){
    config.plan={family:baseType(slots),slots:{...slots},kit:normalize(slots,kit)};
    applyFit(s,fit,config.plan);
  }
  return config;
}

export function legGap(fit:RiderFit,road:boolean){
  let gap=0;
  for(let i=0;i<48;i++)gap=Math.max(gap,skeleton(fit,road,i*Math.PI/24).metrics.legGap);
  return gap;
}
export function checkRepair(o:Order,c:Corrections,config:Config){
  const {s,fit}=config;
  if(inspection(o,c).bad.length)return "仍有部件超出基准。分开检查每一处偏差。";
  const fork=s.frontDamper,shock=s.rearDamper;
  const tyre=s.road?4.7:1.9;
  const kit=config.plan?.kit;
  switch(o.goal){
    case "balance":
      if(!kit||measure(kit).load!==6||kit.parts.left!=="large"||kit.parts.right!=="large")
        return "保留两只 20 L 驮包和全部 6 kg 货物。";
      if(kit.cargo.left!==kit.cargo.right)return "横向重心还没回到中线，把重的一侧分一些给另一侧。";
      break;
    case "stow":
      if(!kit||measure(kit).load!==2||kit.parts.front!=="box"||kit.parts.top!=="long"||kit.parts.saddle!=="mini")
        return "保留三只包和完整的 2 kg 工具。";
      if((kit.cargo.front??0)>.25)return "车把包仍超过 0.25 kg。给尾包和上管包分一点。";
      break;
    case "aerobar":
      if(fit.pose!=="seated"||fit.extension!=="aero"||!kit?.gripping)return "双手还没握住休息把，回到骑手页换握位。";
      break;
    case "low":case "high":
      if(Math.max(Math.abs(s.pressure-tyre),Math.abs((s.frontPressure||s.pressure)-tyre))>(s.road?.61:.31))return "胎压仍偏离本次试验的 "+tyre+" bar 基准。";
      break;
    case "frontLock":if(fork.locked)return "前叉仍在锁死状态。";break;
    case "frontSlow":if(fork.locked||Math.abs(fork.rebound-44)>16)return "先开放前叉，把回弹阻尼调到标准附近。";break;
    case "frontAir":if(fork.locked||Math.abs(fork.psi-defaults.frontDamper.psi)>13)return "检查前叉是否开放，并接近 76 psi 模拟基准。";break;
    case "rearLock":if(shock.locked)return "后胆仍在锁死状态。";break;
    case "rearSlow":if(shock.locked||Math.abs(shock.rebound-44)>16)return "检查后胆是否开放，回弹阻尼是否接近标准。";break;
    case "rearAir":if(shock.locked||Math.abs(shock.psi-defaults.rearDamper.psi)>20)return "检查后胆是否开放，并接近 172 psi 模拟基准。";break;
    case "height":
      if(fit.pose!=="seated"||fit.crank!==defaultFit.crank||fit.thigh!==defaultFit.thigh||
        fit.shank!==defaultFit.shank||fit.height!==defaultFit.height||fit.offset!==defaultFit.offset)
        return "要用原骑手、原曲柄和坐姿验证座高，可在骑手页复位。";
      if(legGap(fit,s.road)>1)return "一整圈内仍有伸腿缺口。";break;
    case "aero":if(fit.pose!=="seated")return "保持同一逆风，用普通坐姿完成对照。";break;
    case "drops":if(fit.pose!=="drops")return "切换到下把位再进行滑行对照。";break;
    case "wind":if(s.wind!==0)return "把逆风设为零，其他条件保持一致。";break;
    case "side":if(s.sideWind!==0)return "保留轮组并把侧风调为零。";break;
  }
  return "";
}

// Recreate the same start, power, grade and surface. Only the variables
// under investigation are carried into a controlled repeat.
export function repeatConfig(o:Order,base:Config,current:Config,c:Corrections){
  const out=structuredClone(base),s=out.s,v=current.s;
  if(o.goal==="low"||o.goal==="high"){s.pressure=v.pressure;s.frontPressure=v.frontPressure}
  if(o.goal==="wind")s.wind=v.wind;
  if(o.goal==="side")s.sideWind=v.sideWind;
  if(o.goal.startsWith("front"))s.frontDamper={...v.frontDamper};
  if(o.goal.startsWith("rear"))s.rearDamper={...v.rearDamper};
  if(o.goal==="height")out.fit={...current.fit};
  if(o.goal==="drops"||o.goal==="aero")out.fit.pose=current.fit.pose;
  if(out.plan&&current.plan){
    if(o.goal==="aerobar"){
      out.fit.pose=current.fit.pose;
      out.plan.kit.gripping=current.plan.kit.gripping;
    }else out.plan.kit.cargo={...current.plan.kit.cargo};
    out.plan.kit=normalize(out.plan.slots,out.plan.kit);
    applyFit(s,out.fit,out.plan);
  }
  out.tune=inspection(o,c).tune;
  tuneSetup(s,out.tune);
  return out;
}
export const correctValue=(o:Order,k:Fault)=>-basis(o,k);
export const choiceOrder=(o:Order)=>[[1,0,2],[0,2,1],[2,1,0],[2,0,1],[1,2,0],[0,1,2]][(o.id*5+Math.floor(o.id/3))%6];
export function reading(o:Order,config:Config,frames:Frame[]){
  const {s,fit}=config,f=frames.at(-1)!,start=frames[0];
  const max=(key:"brake"|"roll"|"front"|"rear")=>Math.max(...frames.map(x=>x[key]));
  const fmt=(n:number)=>n.toFixed(1);
  if(o.goal==="height")return "最大腿部缺口 "+fmt(legGap(fit,s.road))+" mm";
  if(o.goal==="wind"||o.goal==="aero"||o.goal==="drops"||o.goal==="aerobar")return "起点风阻 "+fmt(start.drag)+" N";
  if(o.goal==="stow")return "前轮 "+fmt(start.frontLoad)+" N · 后轮 "+fmt(start.rearLoad)+" N";
  if(o.goal==="balance"){
    const z=combinedCentre(s).z;
    return "横向重心 "+(Math.abs(z)<.00005?"居中":(z<0?"偏左 ":"偏右 ")+fmt(Math.abs(z)*1000)+" mm");
  }
  if(o.goal==="side")return "侧向风力 "+fmt(start.side)+" N";
  if(o.goal==="low"||o.goal==="high")return "起点滚阻 "+fmt(start.roll)+" N · 后胎压扁 "+fmt(start.rearFlat*1000)+" mm";
  if(o.goal.startsWith("front"))return "前叉 "+fmt(start.front)+" → 峰值 "+fmt(max("front"))+" mm";
  if(o.goal.startsWith("rear"))return "后轮 "+fmt(start.rear)+" → 峰值 "+fmt(max("rear"))+" mm";
  if(o.route==="stop")return "停车 "+f.stopping.toFixed(2)+" m · 峰值 "+Math.round(max("brake"))+" N";
  if(o.keys.includes("hub")||o.keys.includes("trim"))return (frames.some(v=>v.slipping)?"记录到踩空":"未检测到踩空")+" · 末速 "+fmt(f.v*3.6)+" km/h";
  if(o.keys.includes("head"))return "前叉峰值 "+fmt(max("front"))+" mm · 预紧偏差 "+Math.round(s.head*100)+"%";
  return "滚阻与摩擦 "+fmt(max("roll"))+" N · 末速 "+fmt(f.v*3.6)+" km/h";
}

export type Run="sample"|"verify";
const passKey="bikehelper.v55.orders.";
export class Practice {
  readonly restore:()=>void;
  readonly list:Order[];
  readonly single:boolean;
  readonly mechanical:boolean;
  readonly passed:Set<number>=new Set();
  private key:string;
  order!:Order;
  initial!:Config;
  edit:Corrections={};
  picked?:Fault;
  linked?:Fault;
  draft:{build?:Build;value?:number}={};
  answer?:number;
  attempts=0;
  hint=false;
  run?:Run;
  before="";
  after="";
  note="";
  done=false;
  saved=true;
  private stamp="";
  private solved="";
  private solution(){
    // Compare the variables carried into a retest. Switching cameras, using
    // replay or trying a different route in Comparison leaves these intact.
    const {s,fit,plan}=repeatConfig(this.order,this.initial,this.b.config,this.edit);
    const {visible,joints,...pose}=fit;
    return JSON.stringify([s,pose,plan?.kit,this.edit]);
  }
  private record?:TestBike["history"];
  constructor(private b:TestBike,readonly slots:Slots){
    this.restore=b.suspend();
    this.single=(b.gear?.options.length??1)<2;
    this.mechanical=!!brakeType(slots);
    this.list=orders.filter(o=>available(o,b.s,this.single,this.mechanical));
    this.key=passKey+Object.keys(slots).sort().map(k=>slots[k]).join(".");
    try{
      const seen=JSON.parse(localStorage.getItem(this.key)??"[]");
      for(const o of this.list)if(Array.isArray(seen)&&seen.includes(o.id))this.passed.add(o.id);
    }catch{this.saved=false}
    this.load(this.list.find(o=>!this.passed.has(o.id))??this.list[0]);
  }
  load(o:Order){
    if(!this.list.includes(o))return;
    this.b.pause();
    this.order=o;this.edit={};this.draft={};this.picked=this.linked=undefined;
    this.attempts=0;this.hint=this.done=false;this.answer=this.run=undefined;
    this.note=this.before=this.after="";
    this.b.selectedPart=undefined;
    this.b.config=orderConfig(this.slots,o);
    this.b.configure();
    this.initial=structuredClone(this.b.config);
    this.b.viewAt("侧面");
  }
  choose(n:number){
    if(this.answer===0||this.run)return;
    if(n!==0)this.attempts++;
    this.answer=n;this.b.publish();
  }
  change(k:Fault,v:number){
    this.b.pause();
    this.run=undefined;this.done=false;this.note=this.after="";
    this.edit={...this.edit,[k]:v};
    this.b.config.tune=inspection(this.order,this.edit).tune;
    tuneSetup(this.b.s,this.b.config.tune);
    this.b.configure();
  }
  private signature(){
    const {s,fit,design}=this.b.config;
    return JSON.stringify([s,fit,design]);
  }
  start(run:Run){
    const b=this.b;
    if(run==="verify"&&(!this.before||this.answer!==0))return;
    this.done=false;this.note=this.after="";
    b.pause();
    b.config=run==="sample"?structuredClone(this.initial):repeatConfig(this.order,this.initial,b.config,this.edit);
    if(run==="sample"){this.edit={};this.before="";this.linked=undefined}
    b.configure();
    this.run=run;this.stamp=this.signature();this.record=b.history;
    b.toggle();
  }
  // Called with the published frame, also after the automatic brake test
  // has stopped itself. Seeking or changing inputs never earns a pass.
  update(){
    const b=this.b,o=this.order;
    if(this.done&&this.solution()!==this.solved){
      this.done=false;this.after="";this.note="调整已变化，请重新复跑验收。";b.publish();
    }
    if(!this.run)return;
    if(b.history!==this.record||b.replay||this.stamp!==this.signature()){
      this.cancel("输入或回放位置已改变，需重新跑一次。");return;
    }
    const stop=o.route==="stop";
    if(stop?b.f.stoppedFor<.6:b.f.t<3)return;
    const run=this.run;this.run=undefined;
    b.pause();
    const frames=b.history.map(p=>p.frame);
    const observed=reading(o,b.config,frames);
    if(run==="sample"){
      this.before=observed;
    }else{
      this.after=observed;
      this.note=checkRepair(o,this.edit,b.config);
      if(b.f.x<2||!stop&&o.input.power!==0&&b.f.turns<.5)this.note="没有完成有效试跑。";
      if(frames.some(f=>f.slipping))this.note="仍有传动打滑，检查后轮和传动。";
      if(!this.note){
        this.solved=this.solution();this.done=true;this.passed.add(o.id);
        try{localStorage.setItem(this.key,JSON.stringify([...this.passed]))}catch{this.saved=false}
      }
    }
    b.publish();
  }
  cancel(note="已暂停本次测量。"){
    if(!this.run)return;
    this.run=undefined;this.b.pause();this.note=note;this.b.publish();
  }
}

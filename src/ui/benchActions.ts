import { neutral,saveBench } from "../rideTuning";
import { feedback } from "./benchFeedback";
import type { L2Params, L2SubsystemDefinition } from "../engine/subsystems";
import { patch, useView } from "../state";
import { discBrakeBench } from "../engine/simulators/discBrakeTuner";
import { gearsFor } from "../engine/simulators/drivetrainTuner";

export const benchNames: Record<string,string> = {
  hydraulic_disc:"碟刹", drivetrain_shift:"后拨", headset_threadless:"碗组",
  wheel_truing:"调圈", rear_hub_freehub:"花鼓", bottom_bracket_crank:"中轴", air_suspension_fork:"前叉",
};

type Action = {
  title:string; parts:string[]; min:number; max:number; step:number;
  axis:"x"|"up"|"down"|"toggle"|"turn";
  format:(n:number)=>string;
};
const pct=(n:number)=>Math.round(n*100)+"%";
const degrees=(n:number)=>Math.round(n*360)+"°";
const mm=(n:number)=>+n.toFixed(2)+" mm";
const turns=(n:number)=>+n.toFixed(2)+" 圈";
const control=(title:string, parts:string, min=0, max=1, step=.01,
  format:Action["format"]=pct, axis:Action["axis"]="x"):Action=>
  ({title,parts:parts.split(" "),min,max,step,format,axis});
const toggle=(title:string,parts:string)=>control(title,parts,0,1,1,n=>n?"开":"关","toggle");
const turn=(title:string,parts:string)=>control(title,parts,0,1,.0025,degrees,"turn");
export const actions:Record<string, Action>={
  caliperOffset:control("移卡钳","caliper_body_outer caliper_body_inner mech_body hybrid_body caliper_mount_bolts brake_rotor_disc",-.6,.6,.05,mm),
  leverTravel:control("捏刹把","levers_blade levers_body brake_pad_left brake_pad_right piston_left piston_right mech_arm_outer mech_arm_inner hybrid_arm",0,1,.01,pct,"down"),
  fixedPadTurns:control("内侧微调","pad_adjuster_inner",-1,2,.25,turns),
  movingPadTurns:control("外侧微调","pad_adjuster_outer",-1,2,.25,turns),
  get gearIndex(){
    const gears=gearsFor(useView.getState().l2Params);
    return control("换挡","cassette chain parallelogram_group shifter_body_group shifter_thumb_lever_group shifter_release_lever_group",0,gears.length-1,1,n=>gears[n]+"T");
  },
  bGapMm:control("调 B 间距","guide_pulley_group b_knuckle_group cage_and_pulleys_group tension_pulley_group",0,16,.5,mm),
  barrelTurns:control("微调拉线","rig",-2,2,.25,turns),
  highLimit:control("H 限位","rig",-1.5,11.5,.25,n=>String(n)),
  lowLimit:control("L 限位","rig",-1.5,11.5,.25,n=>String(n)),
  topCapPreload:control("调预压","preload_bolt top_cap star_nut"),
  stemClampLeft:control("夹紧 ①","stem_bolt_left",0,1,.05),
  stemClampRight:control("夹紧 ②","stem_bolt_right",0,1,.05),
  spacerHeightMm:control("换垫圈","spacer spacer_above spacer_below_2",5,15,5,mm),
  rockTest:toggle("晃动测试","head_tube upper_cup lower_cup"),
  steerTest:toggle("试转向","stem_clamp crown_race_steerer"),
  rimAngle:turn("转轮圈","rim_hoop hub_flange"),
  leftNippleTurns:control("左辐条","nipples_left spokes_left",-2,2,.25,turns),
  rightNippleTurns:control("右辐条","nipples_right spokes_right",-2,2,.25,turns),
  hub_phase:turn("转花鼓","hub_shell ratchet_ring cartridge_bearings"),
  pawlSlip:control("棘爪打滑", "",0,1,.05),
  drive_mode:toggle("踩踏驱动","cassette_stack lockring"),
  freehub_cutaway:toggle("塔基剖视","freehub_body pawls pawl_spring"),
  crank_phase:turn("转曲柄","drive_crank_spindle left_crank chainring"),
  bb_preload:control("左臂贴合","preload_cap pinch_bolts",0,1,.05),
  bb_cutaway:toggle("五通剖视","bb_shell"),
  lockout:toggle("锁死","lockout_knob"),
  compression:control("上推叉桥","lowers_arch dust_seals foam_rings air_piston_shaft stanchions_crown_steerer",0,1,.01,pct,"up"),
  lower_cutaway:toggle("外管剖视","damper_cartridge positive_chamber negative_chamber"),
};

// Anchors follow the real subassemblies; the handles stay at the edges for touch.
export const handles: Record<string,[string,"left"|"right",number][]> = {
  hydraulic_disc:[["caliperOffset","left",.41],["leverTravel","right",.55]],
  drivetrain_shift:[["gearIndex","left",.32],["bGapMm","left",.71],["barrelTurns","right",.47]],
  headset_threadless:[["topCapPreload","left",.25],["stemClampLeft","right",.37],["stemClampRight","right",.64]],
  wheel_truing:[["rimAngle","right",.25],["leftNippleTurns","left",.69],["rightNippleTurns","right",.73]],
  rear_hub_freehub:[["hub_phase","left",.38],["drive_mode","right",.64]],
  bottom_bracket_crank:[["crank_phase","left",.32],["bb_preload","right",.65]],
  air_suspension_fork:[["compression","left",.71],["lockout","right",.25]],
};

export function partAction(id:string) {
  if(!id||id==="l2.bb.spacer"||id==="l2.bb.cartridge_bearings")return;
  const part=id.split(".").pop()!;
  return Object.keys(actions).find(key=>actions[key].parts.includes(part));
}
export function quantize(a:Action,value:number){
  const v=Math.round(value/a.step)*a.step;
  return +Math.max(a.min,Math.min(a.max,v)).toFixed(5);
}

export function adjust(values:L2Params){
  const s=useView.getState();
  const p={...s.l2Params,...values};
  if(s.bench==="air_suspension_fork"&&("compression" in values||"lockout" in values))
    p.fork_marker=Math.max(p.fork_marker??0,p.compression*(p.lockout?.04:1));
  if(s.bench==="hydraulic_disc"&&p._trial){
    const r=discBrakeBench.evaluateState!(p).readings;
    if(p.caliperOffset!==s.l2Params.caliperOffset)p._squeezed=0;
    if(r.clamped && Math.abs(r.gapInnerMm-r.gapOuterMm)<.01)p._squeezed=1;
  }
  if("hub_phase" in values)p.hub_speed=0;
  if("crank_phase" in values)p.crank_spin=0;
  if("rimAngle" in values&&!values._rolling)p._rolling=0;
  const prev=s.l2Params;
  if(p.gearIndex!==prev.gearIndex&&p.cableClamped)feedback("shift");
  else if(p.drive_mode!==prev.drive_mode||p.lockout!==prev.lockout)feedback("click");
  else if(p.leftNippleTurns!==prev.leftNippleTurns||p.rightNippleTurns!==prev.rightNippleTurns)feedback("spoke",.58+.16*("leftNippleTurns" in values?p.leftNippleTurns:p.rightNippleTurns));
  else if(p.leverTravel>prev.leverTravel && p.rotorInstalled){
    const threshold=discBrakeBench.evaluateState!(p).readings.leverToContact;
    if(p.leverTravel>=threshold&&prev.leverTravel<threshold)feedback("brake");
  }else if(p.compression>prev.compression && (p.lockout&&prev.compression===0||p.compression===1))feedback("knock");
  else if(p.hub_phase!==prev.hub_phase&&!p.drive_mode&&Math.floor(p.hub_phase*24)!==Math.floor(prev.hub_phase*24))feedback("ratchet");
  else for(const k of ["bGapMm","barrelTurns","topCapPreload","bb_preload","caliperOffset"])
    if(k in values&&Math.round(p[k]*10)!==Math.round(prev[k]*10)){feedback("click",.5);break}
  if(s.bench&&!s.guide&&!p._trial)saveBench(s.bench,s.slotSelection,p,prev);
  patch({l2Params:p,l2ParamsPreset:undefined});
}
export function resetBench(d:L2SubsystemDefinition, custom:L2Params={}){
  const s=useView.getState();
  if(!s.guide&&!custom._trial)saveBench(d.id,s.slotSelection);
  patch({l2Params:{...neutral(d,s.slotSelection),
    _reset:(s.l2Params._reset??0)+1,...custom},
    spread:0,detail:"",cameraId:"",cameraPreset:undefined,focus:s.focus+1,l2ParamsPreset:undefined});
}

export function setAction(key:string,value:number){
  const p=useView.getState().l2Params;
  if(key==="gearIndex"&&!p.cableClamped)return;
  adjust({[key]:quantize(actions[key],value)});
}

// A second press, a new bench or a preset cancels the previous return stroke.
let spring=0;
export function cancelReturn(){ cancelAnimationFrame(spring); }
export function releaseStroke(key:string) {
  cancelReturn();
  if(key!=="compression"&&key!=="leverTravel")return;
  let expected=useView.getState().l2Params;
  const value=expected[key];
  if(!value)return;
  const time=performance.now();
  if(key==="compression"&&!expected.lockout)feedback("spring",value);
  // Critically damped return to rest. The rim instead coasts under viscous drag.
  const omega=key==="compression"?(expected._slow?7:16):37;
  const run=(now:number)=>{
    if(useView.getState().l2Params!==expected)return;
    const t=omega*Math.max(0,now-time)/1000;
    setAction(key,value*(1+t)*Math.exp(-t));
    expected=useView.getState().l2Params;
    if(expected[key]>0)spring=requestAnimationFrame(run);
  };
  spring=requestAnimationFrame(run);
}

export function resistedValue(key:string,n:number,initial:number){
  if(n<=initial)return n;
  if(key==="leverTravel"){
    const p=useView.getState().l2Params;
    if(!p.rotorInstalled)return n;
    const contact=discBrakeBench.evaluateState!(p).readings.leverToContact;
    const start=Math.max(initial,contact);
    if(n>start)return start+(n-start)*.42;
  }
  if(key==="compression"){
    // Increasing spring force near the end of travel. 100% remains reachable.
    const delta=n-initial;
    return initial+delta*1.36/(1+.5*delta+.65*initial);
  }
  return n;
}

export function coastWheel(speed:number){
  cancelReturn();
  let p=useView.getState().l2Params;
  if(p.brokenSpoke||p.rimDeformed||Math.abs(speed)<.06)return;
  const start=performance.now(),angle=p.rimAngle;
  const velocity=Math.max(-2,Math.min(2,speed));
  const frame=(now:number)=>{
    if(useView.getState().l2Params!==p)return;
    const t=Math.max(0,now-start)/1000;
    const fade=Math.exp(-2.2*t);
    const turn=angle+velocity*(1-fade)/2.2;
    const moving=fade>.015;
    adjust({rimAngle:turn-Math.floor(turn),_rolling:+moving});
    p=useView.getState().l2Params;
    if(moving)spring=requestAnimationFrame(frame);
  };
  spring=requestAnimationFrame(frame);
}

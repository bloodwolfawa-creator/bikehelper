import {useEffect,useMemo,useState,type ReactNode,type CSSProperties} from "react";
import { ArrowLeft,Check,Focus,Layers3,Minus,Plus,RotateCcw,Volume2,VolumeX,Vibrate,Pointer,Maximize2,Minimize2 } from "lucide-react";
import { L2SubsystemRegistry, type L2Params, type L2SubsystemDefinition } from "../engine/subsystems";
import {gearsFor} from "../engine/simulators/drivetrainTuner";
import { matchesBike,saveBench } from "../rideTuning";
import {home,openBench,patch,useView} from "../state";
import { actions,adjust,benchNames,cancelReturn,coastWheel,releaseStroke,resetBench,setAction } from "./benchActions";
import {canSound,canVibrate,feedback,setFeedback,stopFeedback} from "./benchFeedback";
import { L2WorkbenchShell } from "./Workbench";
import { DetailPanel } from "./Panels";
import "./bench.css";

type Def=L2SubsystemDefinition;
type Tab="动手调"|"精细调校"|"零件"|"指南";

// A browser may suppress its synthetic click just after a canvas drag or
// while a scrollable rail settles. Accept only a stationary, single-finger tap
// ending on the same command. Preserve native scrolling, holds and multi-touch.
function useRailTap(){
  useEffect(()=>{
    const room=document.querySelector<HTMLElement>(".tb-zone");
    if(!room)return;
    let tap:{button:HTMLButtonElement;x:number;y:number}|undefined;
    const reset=()=>{tap=undefined};
    function start(e:TouchEvent){
      reset();
      const button=(e.target as Element).closest<HTMLButtonElement>("button");
      if(!button||button.disabled||e.touches.length!==1||
        !button.closest(".tb-tabs,.tb-stack,.tb-switch,.tb-view,.tb-spread")||button.matches(".tb-press"))return;
      const {clientX:x,clientY:y}=e.touches[0];
      tap={button,x,y};
    }
    function end(e:TouchEvent){
      const hit=tap;reset();
      if(!hit||!e.cancelable||e.touches.length||!hit.button.isConnected)return;
      const {clientX:x,clientY:y}=e.changedTouches[0];
      if(Math.hypot(x-hit.x,y-hit.y)>9||!hit.button.contains(document.elementFromPoint(x,y)))return;
      e.preventDefault();
      hit.button.click();
    }
    const abort=new AbortController(), signal=abort.signal;
    room.addEventListener("touchstart",start,{passive:true,signal});
    room.addEventListener("touchend",end,{passive:false,signal});
    room.addEventListener("touchcancel",reset,{signal});
    return ()=>abort.abort();
  },[]);
}

export function BenchBar({bench:d,locate}:{bench:Def;locate:ReactNode}){
  useRailTap();
  const selection=useView(s=>s.slotSelection);
  return <header className="tb-bar">
    <button aria-label="返回探索" onClick={()=>{patch({bench:""});home()}}><ArrowLeft/><span>探索</span></button>
    <div className="tb-switch" role="group" aria-label="L2 工作台">
      {L2SubsystemRegistry.map(b=><button key={b.id} aria-label={b.title} title={b.title}
        disabled={!b.availableWhen(selection)} aria-pressed={d.id===b.id}
        onClick={()=>{if(d.id!==b.id)openBench(b.id)}}>{benchNames[b.id]}</button>)}
    </div>
    {!useView.getState().guide&&!useView.getState().l2Params._trial&&<button className="tb-physical" onClick={()=>{
      cancelReturn();
      const s=useView.getState();
      saveBench(d.id,s.slotSelection,s.l2Params);
      window.dispatchEvent(new CustomEvent("bike-lab",{detail:"tune:"+d.id}));
    }}>动手调校</button>}
    {locate}
  </header>
}

export function BenchTools({bench:d,big,enlarge,pins,showPins,ride}:{
  ride:(id:string,teeth?:number)=>void;
  bench:Def;big:boolean;enlarge:()=>void;pins:boolean;showPins:()=>void;
}){
  const spread=useView(s=>s.spread);
  const guide=useView(s=>!!s.guide);
  const trial=useView(s=>!!s.l2Params._trial);
  const compatible=useView(s=>matchesBike(d.id,s.l2Params,s.slotSelection));
  const testRide=()=>{
    cancelReturn();
    const s=useView.getState();
    saveBench(s.bench,s.slotSelection,s.l2Params);
    ride(s.bench,s.bench==="drivetrain_shift"?gearsFor(s.l2Params)[s.l2Params.gearIndex]:undefined);
  };
  const part=useView(s=>s.detail);
  const [sound,audio]=useState(false), [vibrate,haptic]=useState(false);
  const road=useView(s=>s.slotSelection["bike.type"]==="road");
  const hz=useView(s=>s.bench==="rear_hub_freehub"&&!s.l2Params.drive_mode?s.l2Params.hub_speed*12:0);
  useEffect(()=>()=>{stopFeedback();cancelReturn()},[]);
  useEffect(()=>{
    if(!hz||(!sound&&!vibrate))return;
    const timer=window.setInterval(()=>feedback("ratchet",.5),1000/hz);
    return ()=>clearInterval(timer);
  },[hz,sound,vibrate]);
  return <>
    <div className="tb-view">
      <h1>{d.parts.find(p=>p.id===part)?.label||(road?"公路车 · ":"")+d.title}</h1><span className="tb-tip">拖动零件或标记 · 拖空白处旋转</span>
      <button title="显示操作点" aria-label="显示操作点" aria-pressed={pins} onClick={showPins}><Pointer/></button>
      {canSound&&<button title="机械音效" aria-label="机械音效" aria-pressed={sound}
        onClick={()=>{audio(!sound);setFeedback(!sound,vibrate);if(!sound)feedback("click")}}>{sound?<Volume2/>:<VolumeX/>}</button>}
      {canVibrate&&<button title="触感反馈" aria-label="触感反馈" aria-pressed={vibrate}
        onClick={()=>{haptic(!vibrate);setFeedback(sound,!vibrate);if(!vibrate)feedback("click")}}><Vibrate/></button>}
      <button aria-label="复位视角" title="复位视角" onClick={()=>{patch({detail:""});home()}}><Focus/></button>
      <button title={big?"还原画布":"放大画布"} aria-label={big?"还原画布":"放大画布"} onClick={enlarge}>
        {big?<Minimize2/>:<Maximize2/>}</button>
    </div>
    <div className="tb-spread">
      <button onClick={()=>patch({spread:spread>.01?0:1})}><Layers3/>{spread>.01?"合拢":"拆开"}</button>
      <input type="range" aria-label="零件爆炸" min={0} max={100} value={Math.round(spread*100)}
        onChange={e=>patch({spread:+e.target.value/100})}/>
      <output>{Math.round(spread*100)}%</output>
      <button onClick={()=>resetBench(d)}><RotateCcw/>复位参数</button>
      {!guide&&(compatible?
        <button className="tb-ride" onClick={testRide}>{trial?"应用并试骑":"回整车试骑"}</button>:
        <button className="tb-ride" onClick={()=>openBench(d.id)}>切回本车碟刹</button>)}
    </div>
  </>;
}

function Trim({name,label,disabled=false}:{name:string;label:string;disabled?:boolean}){
  const n=useView(s=>s.l2Params[name]), a=actions[name];
  const change=(value:number)=>{cancelReturn();setAction(name,value)};
  return <div className="tb-trim">
    <label htmlFor={"quick-"+name}>{label}</label><b>{a.format(n)}</b>
    <div><button aria-label={"减小"+label} disabled={disabled||n<=a.min} onClick={()=>change(n-a.step)}><Minus/></button>
      <input id={"quick-"+name} type="range" min={a.min} max={a.max} step={a.step} value={n}
        disabled={disabled} onChange={e=>change(+e.target.value)}/>
      <button aria-label={"增大"+label} disabled={disabled||n>=a.max} onClick={()=>change(n+a.step)}><Plus/></button>
    </div>
  </div>
}
function Hold({name,label}:{name:string;label:string}){
  const start=()=>{cancelReturn();setAction(name,1)};
  const stop=()=>releaseStroke(name);
  return <button className="tb-press" onPointerDown={e=>{
    if(!e.isPrimary||e.button!==0)return;
    e.currentTarget.setPointerCapture(e.pointerId);start();
  }} onLostPointerCapture={stop} onPointerCancel={stop} onBlur={stop}
    onKeyDown={e=>{if(!e.repeat&&[" ","Enter"].includes(e.key)){e.preventDefault();start()}}}
    onKeyUp={e=>{if([" ","Enter"].includes(e.key)){e.preventDefault();stop()}}}
    onClick={e=>{if(!e.detail){start();stop()}}}>{label}</button>
}

type Trial={goal:string;seed:L2Params;pass:boolean;values:[string,string][]};
function exercise(id:string,p:L2Params,r:L2Params):Trial{
  const mm=(n:number)=>n.toFixed(2)+" mm";
  const rpm=(n:number)=>+n.toFixed(1)+" rpm";
  switch(id){
    case "hydraulic_disc":return {goal:"移正卡钳，让两侧间隙相等。捏刹把再松手。",seed:{caliperOffset:-.4},
      pass:Math.abs(r.gapInnerMm-r.gapOuterMm)<.01&&r.gapInnerMm>0&&!!p._squeezed&&!p.leverTravel,
      values:[["内侧间隙",p.rotorInstalled?mm(r.clearanceInner):"—"],["外侧间隙",p.rotorInstalled?mm(r.clearanceOuter):"—"],["刹把",!p.rotorInstalled?"无碟片":r.clamped?"已夹紧":r.contact?"已接触":"未接触"]]};
    case "drivetrain_shift":return {goal:"换到 24T，把导轮间距调到 9 mm。",seed:{gearIndex:2,bGapMm:4},
      pass:r.cogTeeth===24&&Math.abs(r.bGapMm-9)<.05,
      values:[["指拨目标",gearsFor(p)[p.gearIndex]+"T"],["实落",r.cogTeeth+"T"],["B 间距",r.bGapMm.toFixed(1)+" mm"]]};
    case "headset_threadless":return {goal:"调预压消除旷量，再试转向，避免发涩。",seed:{topCapPreload:.15,stemClampLeft:0,stemClampRight:0,rockTest:1},
      pass:!r.playMm&&!r.bindingPct&&!!p.steerTest,
      values:[["旷量",mm(r.playMm)],["预压",Math.round(r.forcePct)+"%"],["发涩",Math.round(r.bindingPct)+"%"]]};
    case "wheel_truing":return {goal:"调左右辐条，让两项峰值都降到 0.25 mm 以内。",seed:{lateralRunout:.5,radialRunout:.25},
      pass:Math.max(r.lateralPeakMm,r.radialPeakMm)<=.25,
      values:[["侧偏峰值",mm(r.lateralPeakMm)],["跳动峰值",mm(r.radialPeakMm)],["当前侧偏",mm(r.lateralMm)]]};
    case "rear_hub_freehub":return {goal:"切换到滑行，让花鼓转动、飞轮静止。",seed:{drive_mode:1,hub_speed:.5},
      pass:r.hubRpm>0&&r.cassetteRpm===0,
      values:[[p.pawlSlip?"花鼓均速":"花鼓",rpm(r.hubRpm)],["飞轮",rpm(r.cassetteRpm)],["棘爪",+r.toothHz.toFixed(1)+" Hz"]]};
    case "bottom_bracket_crank":return {goal:"让左曲柄贴合，再以 30 rpm 旋转。",seed:{bb_preload:0,crank_speed:.25},
      pass:!r.leftGapMm&&r.crankRpm===30,
      values:[["左臂间隙",mm(r.leftGapMm)],["转速",rpm(r.crankRpm)],["五通",p.bb_cutaway?"剖视":"完整"]]};
    default:return {goal:"解锁前叉，推到 50–70 mm 再松手。用标记读峰值。",seed:{lockout:1},
      pass:r.peakMm>=50&&r.peakMm<=70&&r.travelMm<.1,
      values:[["压缩",Math.round(r.travelMm)+" mm"],["峰值",Math.round(r.peakMm)+" mm"],["阻尼",p.lockout?"锁死":p._slow?"慢回弹":"标准"]]};
  }
}

function Quick({bench:d,p,r}:{bench:Def;p:L2Params;r:L2Params}){
  const toggle=(key:string,name:string,initial=0)=><button aria-pressed={!!(p[key]??initial)}
    onClick={()=>adjust({[key]:Number(!(p[key]??initial))})}>{name}</button>;
  const speed=(key:string,max:number)=><label className="tb-rpm">转速
    <input type="range" aria-label="设定转速" min={0} max={100} step={5} value={Math.round(p[key]*100)}
      onChange={e=>adjust({[key]:+e.target.value/100})}/><b>{+(p[key]*max).toFixed(1)} rpm</b></label>;
  switch(d.id){
    case "hydraulic_disc":return <>
      <div className="tb-buttons"><Hold name="leverTravel" label="按住捏刹"/><button onClick={()=>adjust({caliperOffset:0})}>移到中心</button></div>
      <Trim name="caliperOffset" label="卡钳偏移"/><Trim name="leverTravel" label="保持闸程"/>
    </>;
    case "drivetrain_shift":return <>
      <div className="tb-gears" role="group" aria-label="档位">{gearsFor(p).map((teeth,i)=>
        <button key={teeth} disabled={!p.cableClamped} aria-pressed={p.gearIndex===i} onClick={()=>setAction("gearIndex",i)}>{teeth}T</button>)}</div>
      <div className="tb-buttons">{toggle("chainPlay",p.chainPlay===0?"继续踩踏":"暂停踩踏",1)}
        {!p.cableClamped?<button onClick={()=>adjust({cableClamped:1})}>锁紧夹线座</button>:
          <button onClick={()=>adjust({barrelTurns:0,bGapMm:9})}>微调回中</button>}</div>
      <Trim name="bGapMm" label="导轮间距"/><Trim name="barrelTurns" label="拉线旋钮"/>
    </>;
    case "headset_threadless":return <>
      <div className="tb-buttons">{toggle("rockTest","晃动测试")}{toggle("steerTest","转向测试")}</div>
      <div className="tb-buttons"><button onClick={()=>adjust({stemClampLeft:0,stemClampRight:0})}>松开双钉</button>
        <button onClick={()=>adjust({stemClampLeft:1,stemClampRight:1})}>夹紧双钉</button></div>
      <Trim name="topCapPreload" label="顶盖预压" disabled={!!r.clamped}/>
    </>;
    case "wheel_truing":return <>
      <div className="tb-buttons"><button disabled={!!(p.brokenSpoke||p.rimDeformed)} onClick={()=>coastWheel(1.75)}>拨动轮圈</button>
        <button onClick={()=>{cancelReturn();adjust({rimAngle:0})}}>回到测点</button></div>
      <Trim name="leftNippleTurns" label="左侧圈数"/><Trim name="rightNippleTurns" label="右侧圈数"/>
    </>;
    case "rear_hub_freehub":return <>
      <div className="tb-buttons"><button aria-pressed={!!p.drive_mode} onClick={()=>adjust({drive_mode:1})}>踩踏驱动</button>
        <button aria-pressed={!p.drive_mode} onClick={()=>adjust({drive_mode:0})}>切到滑行</button></div>
      <div className="tb-buttons"><button onClick={()=>adjust({hub_speed:p.hub_speed?0:.5})}>{p.hub_speed?"暂停转动":"开始转动"}</button>
        {toggle("freehub_cutaway","塔基剖视")}</div>
      {speed("hub_speed",30)}<Trim name="pawlSlip" label="棘爪打滑"/>
    </>;
    case "bottom_bracket_crank":return <>
      <div className="tb-buttons">{toggle("crank_spin",p.crank_spin?"暂停踩踏":"旋转曲柄")}{toggle("bb_cutaway","五通剖视")}</div>
      {speed("crank_speed",60)}<Trim name="bb_preload" label="左臂贴合"/>
    </>;
    default:return <>
      <div className="tb-buttons"><Hold name="compression" label="按住压缩"/>{toggle("lockout",p.lockout?"解除锁死":"锁死前叉")}</div>
      <div className="tb-buttons">{toggle("lower_cutaway","外管剖视")}{toggle("_slow","慢回弹")}
        <button onClick={()=>adjust({fork_marker:0})}>清除峰值</button></div>
      <Trim name="compression" label="保持压缩"/>
    </>;
  }
}

export function BenchTabs({bench:d,tab,choose,guide}:{bench:Def;tab:Tab;choose:(tab:Tab)=>void;guide:boolean}){
  const p=useView(s=>s.l2Params);
  const slots=useView(s=>s.slotSelection);
  const state=useMemo(()=>d.evaluateState?.(p),[d,p]);
  const r=state!.readings;
  const trial=exercise(d.id,p,r);
  // Bars share the physical reading used by the mesh, including both gap
  // closures, retained headset preload and measured wheel runout.
  const ratios:Record<string,number[]>={
    hydraulic_disc:p.rotorInstalled?[r.clearanceInner/.6,r.clearanceOuter/.6,p.leverTravel]:[0,0,p.leverTravel],
    drivetrain_shift:[(p.gearIndex+1)/gearsFor(p).length,(r.seated+1)/gearsFor(p).length,r.bGapMm/16],
    headset_threadless:[r.playMm/.6,r.forcePct/100,r.bindingPct/100],
    wheel_truing:[r.lateralPeakMm/2,r.radialPeakMm/2,Math.abs(r.lateralMm)/2],
    rear_hub_freehub:[r.hubRpm/30,r.cassetteRpm/30,r.toothHz/12],
    bottom_bracket_crank:[r.leftGapMm/4,r.crankRpm/60,p.bb_cutaway],
    air_suspension_fork:[r.travelMm/120,r.peakMm/120,p.lockout?1:p._slow?.65:.3],
  };
  const warning=state!.warnings.find(w=>w.stop)??state!.warnings[0];
  const done=trial.pass&&!warning;
  const tabs:Tab[]=["动手调","精细调校","零件"];
  if(guide)tabs.push("指南");
  return <>
    <div className="tb-tabs">{tabs.map(k=><button key={k} aria-pressed={k===tab}
      onClick={e=>{choose(k);e.currentTarget.closest("aside")!.scrollTop=0}}>{k}</button>)}
      {!guide&&<button className="tb-train" onClick={e=>{
        choose("动手调");resetBench(d,{...trial.seed,_trial:1});e.currentTarget.closest("aside")!.scrollTop=0;
      }}>{p._trial?"重新练习":"开始练习"}</button>}
    </div>
    <div hidden={tab!=="动手调"} className="tb-stack">
      {!!p._trial&&<div className="tb-goal" data-win={done} role="status">
        {done?<strong><Check/>练习完成</strong>:<span>{trial.goal}</span>}
      </div>}
      <div className="tb-metrics">{trial.values.map(([label,value],i)=><div key={label}
        className={(d.id==="wheel_truing"&&Math.abs(parseFloat(value))>1 ||
          d.id==="headset_threadless"&&i!==1&&parseFloat(value)>0 ||
          d.id==="hydraulic_disc"&&i!==2&&!p.leverTravel&&parseFloat(value)<=.05)?"tb-hot":undefined}><span>{label}</span><b>{value}</b>
        <i aria-hidden style={{"--ratio":Math.min(1,Math.max(0,ratios[d.id][i]))} as CSSProperties}/></div>)}</div>
      <Quick bench={d} p={p} r={r}/>
      {warning&&<button data-stop={warning.stop} className="tb-warning" onClick={()=>choose("精细调校")}>
        {warning.stop?"停止操作 · ":""}{warning.messageZh.split(/[：。]/)[0]} · 详情</button>}
      <small>{guide?"指南示范":p._trial?"练习参数仅在应用后带回整车":matchesBike(d.id,p,slots)?"调校自动同步至本车":"制式与本车不同，仅供练习"} · 教学模拟</small>
    </div>
    <div hidden={tab!=="精细调校"}><L2WorkbenchShell definition={d}/></div>
    {tab==="零件"&&<DetailPanel bench={d}/>}
  </>
}
export type {Tab};

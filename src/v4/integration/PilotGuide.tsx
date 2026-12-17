import {displayState,positionText,warningText} from "./presentation";
import {Suspense,lazy,useEffect,useState} from "react";
import {adaptGuideLimits} from "../../tuning/guideAdapter";
import {readings} from "../../features/link";
import {patch,openGuide,useView} from "../../state";

import {drivetrainTunerBench} from "../../engine/simulators/drivetrainTuner";
import {applyStep,cancelReplay,replayStep,stepDwellMs} from "../../ui/guidePlayer/guideStepEngine";
import {U3Guide,type GuideProps} from "../../ui/shell/u3";
import {guide,resolveRear} from "./pilot";

const DrivetrainTunerHud=lazy(()=>import("../../ui/simulators/DrivetrainTunerHud").then(m=>({default:m.DrivetrainTunerHud})));

export function startStep(n:number){
  const step=guide.steps[n-1];
  if(!step || resolveRear(useView.getState().slotSelection,n).reason)return;
  openGuide(guide.guideId);
  applyStep(guide,step);
  patch({guideStep:n,resumeGuide:false,spin:false,l2ParamsPreset:adaptGuideLimits(guide.guideId,step.l2ParamsPreset!)});
}
interface Props{
  open:GuideProps["open"];
  reverse:boolean;
  message:string;
}
export function PilotGuide({open,reverse,message}:Props){
  const {slotSelection,guideStep:n,l2Params:params,l2ParamsPreset}=useView();
  const step=guide.steps[n-1];
  const [playing,play]=useState(false);
  const problem=resolveRear(slotSelection,n).reason;
  useEffect(()=>cancelReplay,[]);
  useEffect(()=>{
    if(!step||!playing)return;
    const timer=setTimeout(()=>n<guide.steps.length?startStep(n+1):play(false),stepDwellMs(step));
    return ()=>clearTimeout(timer);
  },[playing,n,step]);
  if(problem||!step)return <div className="u2"><p role="status">{problem||"步骤已失效。"}</p>
    <button onClick={()=>open("home")}>返回整车</button></div>;
  const read=readings(slotSelection,params,n,l2ParamsPreset?"step":"adjust");
  const result=drivetrainTunerBench.evaluateState!(params);
  return <U3Guide name="后拨指南" step={n} total={guide.steps.length} title={step.titleZh}
    safety={guide.globalSafetyBannerZh}
    content={<><p>{step.actionZh}</p>
      <p>工具 · {(step.requiredTools?.length?step.requiredTools:guide.toolsRequired).join("、")}</p>
      {step.pitfallWarningZh && <p>{step.pitfallWarningZh}</p>}
      {step.stopAndShopConditionZh && <strong>{step.stopAndShopConditionZh}</strong>}
      {n===guide.steps.length && <p>修后复检 · {guide.postRepairCheckZh.join(" ")}</p>}</>}
    readings={<>调校模拟 · {positionText(read)} · 间距 {read.gapMm.toFixed(1)} mm</>}
    warning={read.warnings.length?read.warnings.map(w=><p key={w.code}>{w.stop?"停止":read.limits.includes(w.code)?"限制":"告警"} · {warningText(w,read)}</p>):undefined}
    reason={message} fromBike={reverse}
    open={action=>{
      play(false);
      cancelReplay();
      if(action==="next"||action==="previous")startStep(n+(action==="next"?1:-1));
      else open(action);
    }}
    controls={<div>
      <div className="i-row">
        <button onClick={()=>play(!playing)}>{playing?"暂停联播":"自动分步联播"}</button>
        <button onClick={()=>{play(false);replayStep(guide,step)}}>重播本步</button>
        <select aria-label="选择步骤" value={n} onChange={e=>{play(false);startStep(+e.target.value)}}>
          {guide.steps.map(s=><option key={s.stepIndex} value={s.stepIndex}>{s.stepIndex} · {s.titleZh}</option>)}
        </select>
      </div>
      <Suspense fallback={<p>正在加载调校工具…</p>}><DrivetrainTunerHud params={params} state={displayState(result,read)}
        onChange={(key,value)=>{play(false);cancelReplay();patch({l2Params:{...params,[key]:value},l2ParamsPreset:undefined})}}/></Suspense>
    </div>}/>;
}

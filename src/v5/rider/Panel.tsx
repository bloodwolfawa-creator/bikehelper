import { useMemo } from "react";
import { Activity, Eye, EyeOff, RotateCcw, UserRound } from "lucide-react";
import { clamp, defaultFit, riderCentre, skeleton, type RiderFit, type RiderMetrics, type RiderPose } from "./fit";
import "./rider.css";

type Props={
  fit:RiderFit;
  onChange:(f:RiderFit)=>void;
  road:boolean;
  extension?:string;
  onGrip?:(hold:boolean)=>void;
  metrics?:RiderMetrics;
};
type NumericKey={ [K in keyof RiderFit]-?:RiderFit[K] extends number?K:never }[keyof RiderFit];
const poses:[RiderPose,string][]=[["seated","坐姿"],["stand","站姿"],["descent","后移"],["drops","下把"]];
const round=(n:number)=>Math.round(n*10)/10;
function measure(f:RiderFit,road:boolean) {
  const cycle=Array.from({length:48},(_,i)=>skeleton(f,road,Math.PI*i/24).metrics);
  return {
    low:Math.min(...cycle.map(s=>s.knee)),high:Math.max(...cycle.map(s=>s.knee)),
    leg:Math.max(...cycle.map(s=>s.legGap)),arm:Math.max(...cycle.map(s=>s.armGap)),
    cg:riderCentre(f,road),
  };
}
export function RiderPanel({fit:f,onChange,road,metrics,extension,onGrip}:Props){
  const span=useMemo(()=>measure(f,road),[f,road]);
  const pose=f.pose==="drops"&&!road?"seated":f.pose;
  function patch(values:Partial<RiderFit>){onChange({...f,...values})}
  function resize(key:NumericKey,value:number){
    // Standing height adjusts overall proportions. Inseam drives the two
    // leg segments while preserving their chosen femur/tibia ratio.
    if(key==="height"){
      const ratio=value/f.height;
      const scale=(x:number,min:number,max:number)=>round(clamp(x*ratio,min,max));
      patch({height:value,inseam:scale(f.inseam,67,99),torso:scale(f.torso,42,70),
        arm:scale(f.arm,52,83),thigh:scale(f.thigh,32,55),shank:scale(f.shank,32,55),
        shoulder:scale(f.shoulder,30,52)});
    }else if(key==="inseam"){
      patch({inseam:value,thigh:round(clamp(f.thigh*value/f.inseam,32,55)),
        shank:round(clamp(f.shank*value/f.inseam,32,55))});
    }else patch({[key]:value});
  }
  const slider=(name:string,key:NumericKey,min:number,max:number,step=1,unit="mm")=>
    <label className="fit-range">
      <span>{name}</span><input type="range" aria-label={name} min={min} max={max} step={step}
        value={f[key]} onChange={e=>resize(key,Number(e.target.value))}/>
      <output>{f[key]}<small>{unit}</small></output>
    </label>;
  return <div className="fit5">
    <div className="fit-title"><UserRound size={16}/> 骑手与姿势
      <button type="button" title="恢复默认骑手与尺寸" aria-label="恢复默认骑手与尺寸" onClick={()=>onChange({...defaultFit})}><RotateCcw size={14}/>复位</button>
    </div>
    <div className="fit-pods">{poses.filter(([key])=>road||key!=="drops").map(([key,title])=>
      <button type="button" key={key} aria-pressed={pose===key} onClick={()=>patch({pose:key,visible:true})}>{title}</button>)}</div>
    {extension&&onGrip&&<>
      <div className="fit-pods fit-options" role="group" aria-label="坐姿握位">
        <button type="button" aria-pressed={pose==="seated"&&!f.extension} onClick={()=>onGrip(false)}>原握位</button>
        <button type="button" aria-pressed={!!f.extension} onClick={()=>onGrip(true)}>握{extension==="aero"?"休息把":"副把角"}</button>
      </div>
      <div className="fit-note">换握位会回到坐姿。保持速度相近，在下方对照空气阻力。</div>
    </>}
    <div className="fit-pods fit-options">
      <button type="button" aria-pressed={f.visible} onClick={()=>patch({visible:!f.visible})}>
        {f.visible?<Eye size={14}/>:<EyeOff size={14}/>}显示骑手</button>
      <button type="button" aria-pressed={f.joints&&f.visible} onClick={()=>patch({visible:true,joints:!(f.visible&&f.joints)})}>
        <Activity size={14}/>关节与重心</button>
    </div>
    <div className="fit-stats">{([["膝角",metrics?.knee],["髋角",metrics?.hip],["肘角",metrics?.elbow],["背倾角",metrics?.back]] as const).map(([label,n])=>
      <div key={label}>{label}<strong>{n===undefined?"—":Math.round(n)+"°"}</strong></div>)}</div>
    <div className="fit-note">右膝一圈 {Math.round(span.low)}° – {Math.round(span.high)}°　重心距后轴 {Math.round(span.cg.x*100)} cm</div>
    {!f.visible&&<p>骑手已隐藏，仍计入质量与重心。</p>}
    {f.extension==="aero"&&metrics&&metrics.padGap>2&&<p className="fit-warning" role="status">
      肘部与支撑位置相差约 {Math.round(metrics.padGap)} mm，可试着调整把立长度或仰角。</p>}
    {(span.leg>1||span.arm>1)&&<p className="fit-warning" role="status">
      {span.leg>1?"腿部还差 "+Math.ceil(span.leg)+" mm，试着降低座垫。":""}
      {span.arm>1?"手臂还差 "+Math.ceil(span.arm)+" mm，试着缩短把立。":""}
      图中肢段延展以标出接触点。</p>}
    <section>
      {slider("体重","mass",40,125,1,"kg")}
      {slider("身高","height",145,205,1,"cm")}
      {slider("跨高","inseam",67,99,.1,"cm")}
    </section>
    <details><summary>身体各段长度</summary>
      {slider("大腿","thigh",32,55,.1,"cm")}
      {slider("小腿","shank",32,55,.1,"cm")}
      {slider("躯干","torso",42,70,.1,"cm")}
      {slider("臂长","arm",52,83,.1,"cm")}
      {slider("肩宽","shoulder",30,52,.1,"cm")}
      <p>身高按比例调整全身。跨高联动大腿和小腿，之后可单独调整各段。</p>
    </details>
    <section>
      <div className="fit-title">车架与接触点</div>
      {slider("座高","saddle",675,830)}
      {slider("座垫前移","offset",-30,30)}
      {slider("车架座管增量","frame",-25,25,5)}
      {slider("把立长度","stem",45,125,5)}
      {slider("把立仰角","rise",-18,30,1,"°")}
      {slider("曲柄长度","crank",150,180,2.5)}
    </section>
    <p>座高从中轴沿座管轴线测量，前移负值表示向后。车架调节保留轴距和座高。背倾角相对车架水平线，关节角取内角。读数仅用于几何演示。</p>
  </div>;
}

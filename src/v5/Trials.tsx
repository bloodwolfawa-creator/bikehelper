import { useEffect,useMemo,useState } from "react";
import {Play} from "lucide-react";
import {routes} from "./physics";
import { combinedCentre,simulate, type Setup,type Frame } from "./physics";
import { Range } from "./Controls";
import { rearPose } from "./suspension/kinematics";
import {applyFit} from "./equipment/plans";
import type { TestBike } from "./runtime";

function graph(a:Frame[],b:Frame[],key:"v"|"rear"|"front"|"x",i:number){
  const peak=Math.max(.1,...a.map(f=>f[key]),...b.map(f=>f[key]));
  const points=(v:Frame[])=>v.map((f,j)=>j*288/(v.length-1)+","+(78-72*f[key]/peak)).join(" ");
  const x=i*288/(a.length-1);
  return <svg className="v5-plot" viewBox="0 0 288 84" aria-label="两车时间曲线">
    {[6,30,54,78].map(n=><path key={n} d={"M0 "+n+"h288"} stroke="#dce7e8"/>)}
    <polyline points={points(a)} fill="none" stroke="#007b77" strokeWidth={2}/>
    <polyline points={points(b)} fill="none" stroke="#e58a29" strokeWidth={2}/>
    <path d={"M"+x+" 0v84"} stroke="#223840"/>
  </svg>;
}
export function Comparison({b,original,apply}:{b:TestBike;original?:Setup;apply:(mod:Setup)=>void}){
  const [a]=useState(()=>structuredClone(b.s));
  const [mod,change]=useState<Setup>(()=>original?structuredClone(original):({...a,mass:a.mass-1,rim:60,pressure:a.road?5.6:1.45,frontPressure:a.frontPressure||0,
    rearDamper:{...a.rearDamper,rebound:90}}));
  const [course,route]=useState(a.route);
  const [index,set]=useState(0),[play,toggle]=useState(false);
  const [key,keyTo]=useState<"rear"|"front"|"v"|"x">(a.soft?"rear":"v");
  const setup=(s:Setup)=>({...s,route:course as Setup["route"],start:original?a.start:course==="plain"?0:course==="stop"?35:a.start,front:0,rear:0,shift:0});
  const pair=useMemo(()=>{
    const run=(s:Setup)=>simulate(setup(s),mm=>rearPose(mm,b.config.design,s.ring,s.cog,s.comY*1000),16);
    return [run(a),run(mod)];
  },[a,mod,course,b]);
  const [A,B]=pair;
  const end=A.trace.length-1;
  useEffect(()=>{
    Object.assign(b.s,setup(a));
    b.compareFrame(A.trace[index],B.trace[index],mod.tyreRadius);
  },[pair,index,b]);
  useEffect(()=>{
    if(!play)return;
    const start=performance.now()-index*50;
    const timer=setInterval(()=>{
      const i=Math.min(end,Math.round((performance.now()-start)/50));
      set(i);if(i===end)toggle(false);
    },50);
    return ()=>clearInterval(timer);
  },[play,end]);
  const adjust=(patch:Partial<Setup>)=>{toggle(false);change({...mod,...patch})};
  const stats=(f:Frame,s:Setup)=>{
    const z=combinedCentre(s).z*1000;
    return [(3.6*f.v).toFixed(1),f.x.toFixed(1),f.peakFront.toFixed(1),f.peakRear.toFixed(1),
      f.side.toFixed(1),f.kinetic.toFixed(0),f.stopping<0?"—":f.stopping.toFixed(1),
      f.frontLoad.toFixed(1),f.rearLoad.toFixed(1),f.drag.toFixed(1),
      Math.abs(z)<.05?"居中":(z<0?"左 ":"右 ")+Math.abs(z).toFixed(1)];
  };
  const v=A.trace[index],w=B.trace[index],left=stats(v,a),right=stats(w,mod);
  return <>
    <div className="v5-title">同场对照 <small>16 秒 · {original?"修前和当前条件":"同路段、同输入"}</small></div>
    <div className="v5-row v5-trial-routes">{(Object.keys(routes) as Setup["route"][]).map((r,i)=><button key={r} aria-pressed={course===r} onClick={()=>{toggle(false);route(r);set(0)}}>{["起步","爬坡","碎石","过坎","制动","下坡"][i]}</button>)}</div>
    <div className="v5-key"><span>● A 现车</span><span>● B {original?"修前车况":"改装轮廓"}</span></div>
    <div className="v5-row"><button className="v5-cta" onClick={()=>{if(index===end)set(0);toggle(!play)}}><Play/>{play?"暂停对比":"同步试骑"}</button>
    <select aria-label="对照指标" value={key} onChange={e=>keyTo(e.target.value as typeof key)}>
      <option value="v">车速</option><option value="x">距离</option>{!a.rigid&&<option value="front">前叉行程</option>}{a.soft&&<option value="rear">后轮行程</option>}</select></div>
    {graph(A.trace,B.trace,key,index)}
    <Range label="对照时刻" value={index*.05} set={t=>{toggle(false);set(Math.round(t*20))}} step={.05} max={16} unit="s"/>
    <div className="v5-table">{["车速 km/h","距离 m","前叉峰值 mm","后轮峰值 mm","侧向风力 N","动能 J","制动距离 m",
      "前轮载荷 N","后轮载荷 N","空气阻力 N","横向重心 mm"].map((n,i)=><div key={n}><span>{n}</span><b>{left[i]}</b><b>{right[i]}</b></div>)}
      {course==="plain"&&<div><span>0–20 km/h</span>{[A,B].map((x,i)=><b key={i}>{x.to20<0?"—":x.to20.toFixed(2)+" s"}</b>)}</div>}</div>
    {original?<p className="v5-note">青色为本次调整后的试骑，橙色为收到报修单时的车况。退出对比将返回同一段回放。</p>:<>
    <div className="v5-title">B 车参数<button onClick={()=>adjust(a)}>与 A 相同</button></div>
    {b.config.plan&&a.bagDrag+Math.abs(a.bikeX-.5)>0&&<div className="v5-row">
      <button onClick={()=>{
        const s=structuredClone(a),plan=b.config.plan!,kit=structuredClone(plan.kit);
        for(const key of Object.keys(kit.cargo))kit.cargo[key as keyof typeof kit.cargo]=0;
        applyFit(s,{...b.config.fit},{...plan,kit});adjust(s);
      }}>B 卸货留包</button>
      <button onClick={()=>{
        const s=structuredClone(a),plan=b.config.plan!;
        applyFit(s,{...b.config.fit},{...plan,kit:{...plan.kit,parts:{},cargo:{},gripping:false}});
        adjust(s);
      }}>B 拆下全部附件</button></div>}
    <Range label="整车质量" min={6} max={Math.max(40,Math.ceil(a.mass)+1)} step={.1} value={mod.mass} unit="kg" set={mass=>adjust({mass})}/>
    <Range label="轮圈框高" min={20} max={80} value={mod.rim} unit="mm" set={rim=>adjust({rim})}/>
    <Range label="胎宽" min={23} max={70} value={mod.width} unit="mm" set={width=>adjust({width,tyreRadius:a.tyreRadius+(width-a.width)*.001})}/>
    <button aria-pressed={!!mod.frontPressure} onClick={()=>adjust({frontPressure:mod.frontPressure?0:mod.pressure})}>分开调压</button>
    {!!mod.frontPressure&&<Range label="前胎压" min={.8} max={8} step={.05} value={mod.frontPressure} unit="bar" set={frontPressure=>adjust({frontPressure})}/>}
    <Range label={mod.frontPressure?"后胎压":"胎压"} min={.8} max={8} step={.05} value={mod.pressure} unit="bar" set={pressure=>adjust({pressure})}/>
    {a.soft&&<Range label="后胆回弹" value={mod.rearDamper.rebound} set={rebound=>adjust({rearDamper:{...mod.rearDamper,rebound}})}/>}
    <button className="v5-jump" onClick={()=>apply(mod)}>采用 B 的胎压{a.soft?"与回弹":""}试骑</button>
    <p className="v5-note">质量、框高和胎宽仅做模拟对照。采用后按本车胎压范围带回，保留原轮组与试骑路段。</p></>}
  </>;
}

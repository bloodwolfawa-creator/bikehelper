import { useEffect,useMemo,useState } from "react";
import { Check, Play, RotateCcw } from "lucide-react";
import { cases,inspectCase,repairs,noChanges,faults,tuneSetup,type Corrections,type Fault } from "./experiments";
import { simulate, type Setup,type Frame } from "./physics";
import { Range } from "./Controls";
import { rearPose } from "./suspension/kinematics";
import type { Lens,TestBike } from "./runtime";

export function Diagnosis({b}:{b:TestBike}){
  const [id,choose]=useState(b.gear?.options.length===1?1:0);
  const [adjust,edit]=useState<Corrections>(noChanges);
  const [picked,pick]=useState<Fault>();
  const [hint,show]=useState(false);
  const [test,verify]=useState(false);
  const [done,finish]=useState(false);
  const {bad}=inspectCase(id,adjust);
  const f=b.f;
  const valid=test&&f.t>=3&&f.x>6&&f.turns>1;
  const set=(n:number,c:Corrections,focus?:Fault)=>{
    b.config.tune=inspectCase(n,c).tune;
    tuneSetup(b.s,b.config.tune);
    b.s.power=230;b.s.route="plain";b.s.start=16;
    b.configure();
    choose(n);edit(c);pick(focus);show(false);verify(false);finish(false);
  };
  useEffect(()=>{
    if(valid&&b.running&&!done){b.pause();finish(true)}
  },[valid,done,b]);
  const shifts=(k:Fault)=>k==="trim"&&(b.gear?.options.length??0)<2;
  return <>
    <div className="v5-title">报修单 <small>练习独立于车库存档</small></div>
    <div className="v5-row">{cases.map((c,i)=><button key={i} aria-pressed={i===id} disabled={c.keys.some(shifts)} onClick={()=>set(i,noChanges)}>0{i+1}</button>)}</div>
    <p className="v5-quote">{cases[id].text}</p>
    <div className="v5-row"><button onClick={()=>{b.s.power=230;if(!b.running)b.toggle()}}>发力踩踏</button>
      <button onClick={()=>{b.s.power=0;if(!b.running)b.toggle()}}>停踩滑行</button>
      <button onClick={()=>show(!hint)}>线索</button></div>
    {hint&&<p className="v5-note">{["从后面观察换挡后，链条有没有越过飞轮齿。","慢放一圈，检查经过卡钳时的间隙。","看飞轮和后轮能否一直同步转动。","把曲柄节奏和轮速分开，检查两处独立的声源。","从后方看轮圈和导轮，有两处异常。"][id]}</p>}
    <div className="v5-title">选择检查部位 <small>调整量从零开始</small></div>
    <div className="v5-faults">{faults.filter(k=>!shifts(k)).map(k=><button key={k} aria-pressed={picked===k} onClick={()=>{pick(k);b.viewAt(repairs[k].focus as Lens)}}>{repairs[k].label}{adjust[k]!==0?" ·":""}</button>)}</div>
    {picked&&<Range label="补偿量" min={["arm","hub"].includes(picked)?0:-repairs[picked].range} max={repairs[picked].range} step={repairs[picked].step}
      value={adjust[picked]} set={v=>set(id,{...adjust,[picked]:v},picked)} unit={repairs[picked].unit}/>}
    <div className="v5-row"><button onClick={()=>set(id,noChanges)}><RotateCcw/>重置</button>
      <button className="v5-cta" onClick={()=>{b.s.power=230;b.reset();b.toggle();finish(false);verify(true)}}><Check/>复跑验收</button></div>
    <p className="v5-note" role="status">{test?done?bad.length?"仍有异常，再检查一次。":"验收通过，试骑中故障已消除。":"同路段发力试骑 3 秒，至少踩一圈。":"先开启声音，试踩与滑行。选择部位后拖动补偿量，重新试骑。"}</p>
  </>;
}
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
export function Comparison({b}:{b:TestBike}){
  const [a]=useState(()=>structuredClone(b.s));
  const [mod,change]=useState<Setup>(()=>({...a,mass:a.mass-1,rim:60,pressure:a.road?5.6:1.45,
    rearDamper:{...a.rearDamper,rebound:90}}));
  const [course,route]=useState(a.route==="stop"?"stop":a.route==="hill"?"hill":a.route==="bumps"?"bumps":"plain");
  const [index,set]=useState(0),[play,toggle]=useState(false);
  const [key,keyTo]=useState<"rear"|"front"|"v"|"x">(a.soft?"rear":"v");
  const setup=(s:Setup)=>({...s,route:course as Setup["route"],start:course==="plain"?0:course==="stop"?35:18,front:0,rear:0,shift:0});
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
  const stats=(f:Frame)=>[(3.6*f.v).toFixed(1),f.x.toFixed(1),f.peakFront.toFixed(1),f.peakRear.toFixed(1),
    f.side.toFixed(1),f.kinetic.toFixed(0),f.stopping<0?"—":f.stopping.toFixed(1)];
  const v=A.trace[index],w=B.trace[index],left=stats(v),right=stats(w);
  return <>
    <div className="v5-title">同场对照 <small>16 秒 · 同路段、同输入</small></div>
    <div className="v5-row">{["plain","hill","bumps","stop"].map((r,i)=><button key={r} aria-pressed={course===r} onClick={()=>{toggle(false);route(r);set(0)}}>{["起步","爬坡","过坎","制动"][i]}</button>)}</div>
    <div className="v5-key"><span>● A 现车</span><span>● B 改装轮廓</span></div>
    <div className="v5-row"><button className="v5-cta" onClick={()=>{if(index===end)set(0);toggle(!play)}}><Play/>{play?"暂停对比":"同步试骑"}</button>
    <select aria-label="对照指标" value={key} onChange={e=>keyTo(e.target.value as typeof key)}>
      <option value="v">车速</option><option value="x">距离</option>{!a.rigid&&<option value="front">前叉行程</option>}{a.soft&&<option value="rear">后轮行程</option>}</select></div>
    {graph(A.trace,B.trace,key,index)}
    <Range label="对照时刻" value={index*.05} set={t=>{toggle(false);set(Math.round(t*20))}} step={.05} max={16} unit="s"/>
    <div className="v5-table">{["车速 km/h","距离 m","前叉峰值 mm","后轮峰值 mm","侧向风力 N","动能 J","制动距离 m"].map((n,i)=><div key={n}><span>{n}</span><b>{left[i]}</b><b>{right[i]}</b></div>)}
      {course==="plain"&&<div><span>0–20 km/h</span>{[A,B].map((x,i)=><b key={i}>{x.to20<0?"—":x.to20.toFixed(2)+" s"}</b>)}</div>}</div>
    <div className="v5-title">B 车参数<button onClick={()=>adjust(a)}>与 A 相同</button></div>
    <Range label="整车质量" min={6} max={23} step={.1} value={mod.mass} unit="kg" set={mass=>adjust({mass})}/>
    <Range label="轮圈框高" min={20} max={80} value={mod.rim} unit="mm" set={rim=>adjust({rim})}/>
    <Range label="胎宽" min={23} max={70} value={mod.width} unit="mm" set={width=>adjust({width,tyreRadius:a.tyreRadius+(width-a.width)*.001})}/>
    <Range label="胎压" min={.8} max={8} step={.05} value={mod.pressure} unit="bar" set={pressure=>adjust({pressure})}/>
    {a.soft&&<Range label="后胆回弹" value={mod.rearDamper.rebound} set={rebound=>adjust({rearDamper:{...mod.rearDamper,rebound}})}/>}
    <p className="v5-note">A 使用进入对照时的配置。B 的橙色轮廓标示相对位置。可在试骑里设置侧风、坡度和功率后再对照。数据为教学估计。</p>
  </>;
}

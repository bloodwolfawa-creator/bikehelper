import {useEffect,useLayoutEffect,useRef,useState} from "react";
import { Activity,ArrowUpRight,Bike,ChartNoAxesCombined,ChevronDown,ChevronsDownUp, CircleHelp, Crosshair, Eye, EyeOff,Route,Settings2,UserRound,Volume2,VolumeX,Wrench } from "lucide-react";
import { defaultSelection } from "../data/assembly";
import { isRoad,roadSelection } from "../data/road";
import { activateGarageBike } from "../v4/integration/garage";
import { readTuning } from "../rideTuning";
import { type Slots,configure,inspectCase,noChanges } from "./experiments";
import { TestBike,type Config,views,type Lens } from "./runtime";
import { defaultFit,RiderPanel } from "./rider";
import { stockDesign } from "./suspension/kinematics";
import { Workshop } from "./workshop";
import { Track,Suspension,Readout,Dock,Readings } from "./Controls";
import { Comparison,Diagnosis } from "./Trials";
import { routes } from "./physics";
import "./lab.css";
import { loadProfile,saveProfile } from "./profile";
import { OfflineStatusBadge } from "../pwa";
const tabs=[
  ["试骑",Route],["悬架",ChevronsDownUp],["骑手",UserRound],
  ["诊断",Activity],["对比",ChartNoAxesCombined],["装车",Wrench]
] as const;
type Tab=typeof tabs[number][0];
type Props={slots:Slots;structure:()=>void};
const bikeType=(s:Slots)=>isRoad(s)?"公路车":s["slot.rear_frame"]==="full_sus_horst_29"?"软尾山地车":"硬尾山地车";
const soft={...defaultSelection,"slot.rear_frame":"full_sus_horst_29"};
function make(slots:Slots,blind:boolean):Config{
  const tune=blind?inspectCase(slots["slot.drivetrain_rear"]==="single_speed_kit"?1:0,noChanges).tune:readTuning(slots);
  const s=configure(slots,tune);
  if(blind)Object.assign(s,{power:230,route:"plain",start:16});
  const config={s,fit:{...defaultFit},design:{...stockDesign},tune};
  return blind?config:loadProfile(slots,config);
}
function Cameras({b}:{b:TestBike}){
  const [err,error]=useState(false);
  return <div className="v5-cameras">
    <label><Crosshair/><select aria-label="观察视角" value={b.lens} onChange={e=>b.viewAt(e.target.value as Lens)}>
      {views.filter(v=>v!=="后胆"||b.s.soft).map(v=><option key={v}>{v}</option>)}
      {b.lens==="自由"&&<option>自由</option>}
    </select><ChevronDown/></label>
    {b.lens!=="侧面"&&<button onClick={()=>b.viewAt("侧面")}>看全车</button>}
    <button aria-label="显示骑手" aria-pressed={b.config.fit.visible} onClick={()=>{
      b.config.fit={...b.config.fit,visible:!b.config.fit.visible};
      if(!["侧面","跟随","自由"].includes(b.lens))b.viewAt("侧面");
      b.draw();b.publish();
    }}>{b.config.fit.visible?<Eye/>:<EyeOff/>}</button>
    <button aria-label="显示受力" aria-pressed={b.forces} onClick={()=>{b.forces=!b.forces;b.draw();b.publish()}}><Activity/></button>
    <button aria-label="空间音效" aria-pressed={b.sound.enabled} onClick={()=>void b.sound.toggle().then(()=>{error(!window.AudioContext);b.publish()}).catch(()=>error(true))}>{b.sound.enabled?<Volume2/>:<VolumeX/>}</button>
    {err&&<span>音频不可用</span>}
  </div>;
}
function Scene({tab,config,done}:{tab:Tab;config:Config;done:()=>void}){
  const canvas=useRef<HTMLCanvasElement>(null);
  const [b,mount]=useState<TestBike>();
  const [,render]=useState(0);
  const [err,report]=useState("");
  const [saved,notify]=useState("");
  useEffect(()=>{if(saved){const t=setTimeout(()=>notify(""),3500);return ()=>clearTimeout(t)}},[saved]);
  const shop=tab==="装车",compare=tab==="对比",blind=tab==="诊断";
  useLayoutEffect(()=>{
    const bike=new TestBike(canvas.current!,config,shop,()=>{
      render(i=>i+1);
    });
    mount(bike);
    const test=new URLSearchParams(location.search).has("test");
    if(test)Object.assign(window,{lab:bike});
    return ()=>{
      if(test)Reflect.deleteProperty(window,"lab");
      bike.destroy();
    };
  },[config,shop]);
  useEffect(()=>{
    if(!b?.body||shop)return;
    if(tab==="骑手"){
      config.fit={...config.fit,visible:true};
      b.viewAt("侧面");
    }
    if(tab==="悬架"&&b.s.soft)b.viewAt("后胆");
    if(blind&&b.gear?.options.length===1)report("单速车已跳过含变速故障的报修单。");
  },[tab,b?.body]);
  const ready=b?.body&&!b.error;
  return <>
    <div className="v5-left">
      <div className={"v5-stage"+(shop?" shopstage":"")}>
        <canvas ref={canvas} aria-label={shop?"三维装车工坊":"试验场整车"}/>
        {!ready&&<div className="v5-load" role="status">{b?.error||"正在装配整车…"}</div>}
        {ready&&!shop&&<>
          <Readout b={b} blind={blind}/>
          <Cameras b={b}/>
          <div className="v5-road-label">{routes[b.s.route]}<span>{b.f.t.toFixed(1)} s</span></div>
        </>}
      </div>
      {ready&&!shop&&!compare&&<Dock b={b}/>}
    </div>
    <aside className="v5-panel" key={tab} aria-label={tab+"设置"}>
      {ready&&(shop?<Workshop bike={b} onComplete={done}/>:compare?<Comparison b={b}/>:<>
        {tab==="试骑"&&<Track b={b}/>}
        {tab==="悬架"&&<Suspension b={b}/>}
        {tab==="骑手"&&<RiderPanel fit={config.fit} metrics={b.metrics} road={b.s.road} onChange={fit=>{config.fit=fit;b.refresh()}}/>}
        {blind&&<>{err&&<p className="v5-note">{err}</p>}<Diagnosis b={b}/></>}
        {!blind&&<div className="v5-save"><button onClick={()=>notify(saveProfile(b.body!.selection,config)?"已保存到本车配置":"浏览器限制存储，仅本次有效")}>保存试验设置</button>
          <small role="status">{saved||"骑手、悬架与路况"}</small></div>}
        <Readings b={b}/>
      </>)}
      {location.protocol!=="file:"&&<OfflineStatusBadge/>}
    </aside>
  </>;
}
function Session({slots,structure,choose,tab,to}:{slots:Slots;structure:()=>void;choose:(s:string)=>void;tab:Tab;to:(t:Tab)=>void}){
  const [base]=useState(()=>make(slots,false));
  const mode=tab==="诊断"?"diagnose":tab==="装车"?"shop":tab==="对比"?"compare":"live";
  const cfg=useRef({mode:"",config:base});
  if(cfg.current.mode!==mode){
    const config=mode==="diagnose"?make(slots,true):mode==="compare"?structuredClone(base):base;
    cfg.current={mode,config};
  }
  const [help,show]=useState(false);
  return <div className="lab">
    <div className="v5-bar">
      <div className="v5-logo"><Bike/>BikeHelper <span>5.4</span></div>
      <div className="v5-tabs">{tabs.map(([t,Icon])=><button key={t} aria-pressed={tab===t} onClick={()=>to(t)}><Icon/>{t}</button>)}</div>
      <div className="v5-right">
        <select aria-label="选择车型" value={bikeType(slots)} onChange={e=>choose(e.target.value)}>
          {["软尾山地车","硬尾山地车","公路车"].map(t=><option key={t}>{t}</option>)}
        </select>
        <button onClick={structure}><Settings2/>结构与调校<ArrowUpRight/></button>
        <button className="v5-help" aria-label="操作帮助" onClick={()=>show(!help)}><CircleHelp/></button>
      </div>
    </div>
    <div className="v5-grid">
      <Scene key={mode} tab={tab} config={cfg.current.config} done={()=>to("试骑")}/>
    </div>
    {help&&<div className="v5-shade" onClick={()=>show(false)}><div role="dialog" aria-label="操作帮助" onClick={e=>e.stopPropagation()}>
      <h2>第一次试骑</h2>
      <p>选一条路，点「开始试骑」。按住前刹或后刹，点 − 和 + 换挡，滑行时恢复踩踏才会继续换挡。空格可以暂停。</p>
      <p>拖动画面旋转，滚轮或双指缩放。点后轮、曲柄或前叉近看。视角菜单旁可以显示骑手、受力和空间音效。</p>
      <p>拖动时间轴回看，再按播放继续回放。改变输入会从当前时刻重新试骑。回到起点可以按相同条件重跑。</p>
      <p>「结构与调校」里可以换件、打开七台调校和车库。按顶部「试验场」返回。诊断和装车练习独立保存进度或重置，均不会覆盖车辆调校。试验数值仅用于观察趋势。</p>
      <button className="v5-cta" onClick={()=>show(false)}>开始探索</button>
    </div></div>}
  </div>;
}
export default function Lab({slots,structure}:Props){
  const [tab,to]=useState<Tab>("试骑");
  const pool=useRef<Record<string,Slots>>({"软尾山地车":soft,"硬尾山地车":defaultSelection,"公路车":roadSelection});
  const choose=(type:string)=>{
    pool.current[bikeType(slots)]=slots;
    activateGarageBike(pool.current[type]);
  };
  return <Session key={JSON.stringify(slots)} slots={slots} structure={structure} choose={choose} tab={tab} to={to}/>;
}

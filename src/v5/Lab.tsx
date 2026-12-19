import {useEffect,useLayoutEffect,useMemo,useRef,useState} from "react";
import { Activity,ArrowUpRight,Bike,ChartNoAxesCombined,ChevronDown,ChevronsDownUp, CircleHelp, Crosshair, Eye, EyeOff,Route,Settings2,UserRound,Volume2,VolumeX,Wrench,X } from "lucide-react";
import { defaultSelection } from "../data/assembly";
import { isRoad,roadSelection } from "../data/road";
import { activateGarageBike } from "../v4/integration/garage";
import { readTuning } from "../rideTuning";
import { type Slots,configure,tuneSetup } from "./experiments";
import { TestBike,type Config,views,type Lens } from "./runtime";
import { defaultFit,RiderPanel } from "./rider";
import { stockDesign } from "./suspension/kinematics";
import { Workshop } from "./workshop";
import { Track,Suspension,Readout,Dock,Readings } from "./Controls";
import { Comparison } from "./Trials";
import { Diagnosis,Trail } from "./Diagnosis";
import { Practice } from "./practice";
import { repairs,faults } from "./orders";
import { clamp } from "./physics";
import { L2SubsystemRegistry } from "../engine/subsystems";
import { loadGarage } from "../utils/garageStorage";
import { inventory } from "./workshop/mount";
import { Scenic } from "./scenery/Instruments";
import "./lab.css";
import "./scenery/ride.css";
import { loadProfile,saveProfile } from "./profile";
import { OfflineStatusBadge } from "../pwa";
const tabs=[
  ["试骑",Route],["悬架",ChevronsDownUp],["骑手",UserRound],
  ["诊断",Activity],["对比",ChartNoAxesCombined],["装车",Wrench]
] as const;
type Tab=typeof tabs[number][0];
type Props={slots:Slots;structure:(bench?:string)=>void;active:boolean};
const bikeType=(s:Slots)=>isRoad(s)?"公路车":s["slot.rear_frame"]==="full_sus_horst_29"?"软尾山地车":"硬尾山地车";
const soft={...defaultSelection,"slot.rear_frame":"full_sus_horst_29"};
function make(slots:Slots):Config{
  const tune=readTuning(slots);
  return loadProfile(slots,{s:configure(slots,tune),fit:{...defaultFit},design:{...stockDesign},tune});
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
const benchIds:Record<string,string>={
  fork:"air_suspension_fork",preload:"headset_threadless",bearing:"headset_threadless",
  stem:"headset_threadless",cap:"headset_threadless",pinch:"headset_threadless",
  frontRim:"wheel_truing",rearRim:"wheel_truing",frontTyre:"wheel_truing",rearTyre:"wheel_truing",
  frontBrake:"hydraulic_disc",rearBrake:"hydraulic_disc",brakeLevers:"hydraulic_disc",frontDisc:"hydraulic_disc",rearDisc:"hydraulic_disc",
  rearAxle:"rear_hub_freehub",cassette:"rear_hub_freehub",chain:"drivetrain_shift",rd:"drivetrain_shift",shifters:"drivetrain_shift",
  pedals:"bottom_bracket_crank",bb:"bottom_bracket_crank",crank:"bottom_bracket_crank",
};
function PartActions({b,show,inOrder}:{b:TestBike;inOrder:boolean;show:(tab:Tab|"调校",id:string)=>void}){
  const inv=useMemo(()=>inventory(b),[b]);
  const k=inv.keys.get(b.selectedPart??"");
  const j=inv.jobs.find(v=>v.id===k);
  if(!k||!j)return null;
  const bench=benchIds[k],available=L2SubsystemRegistry.some(d=>d.id===bench&&d.availableWhen(b.body!.selection));
  const where=["post","saddle","bar","stem"].includes(k)?"骑手":k==="shock"||k==="fork"&&!b.s.rigid?"悬架":undefined;
  return <div className="v5-part-action">
    <div><b>{j.title}</b><button aria-label="关闭零件操作" onClick={()=>{b.selectedPart=undefined;b.publish()}}><X/></button></div>
    <div>
      {where&&<button onClick={()=>show(where,k)}>{where}</button>}
      {inOrder?<button onClick={()=>show("诊断",k)}>检查</button>:available&&<button onClick={()=>show("调校",bench)}>去调校</button>}
      <button onClick={()=>show("装车",k)}>拆装</button>
    </div>
  </div>;
}
function useBike(canvas:React.RefObject<HTMLCanvasElement|null>,config:Config,shop:boolean,enabled:boolean){
  const [bike,mount]=useState<TestBike>();
  const [,render]=useState(0);
  useLayoutEffect(()=>{
    if(!enabled)return;
    const next=new TestBike(canvas.current!,config,shop,()=>render(i=>i+1));
    mount(next);
    return ()=>{next.destroy();mount(undefined)};
  },[config,shop,enabled]);
  return bike;
}
function Session({slots,active,structure,choose}:Props&{choose:(s:string)=>void}){
  const [base]=useState(()=>make(slots));
  const [tab,to]=useState<Tab>("试骑");
  const shop=tab==="装车",compare=tab==="对比";
  const [p,practice]=useState<Practice>();
  const [focus,target]=useState<string>();
  const [saved,notify]=useState("");
  const [help,show]=useState(false);
  const resume=useRef<(()=>void)|undefined>(undefined);
  const canvas=useRef<HTMLCanvasElement>(null),assembly=useRef<HTMLCanvasElement>(null);
  const b=useBike(canvas,base,false,true);
  const w=useBike(assembly,base,true,shop);
  const current=shop?w:b;
  const ready=!!current?.body&&!current.error;
  const testing=new URLSearchParams(location.search).has("test");
  useLayoutEffect(()=>{
    if(!testing||!active)return;
    Object.assign(window,{lab:current,practice:p});
    return ()=>{Reflect.deleteProperty(window,"lab");Reflect.deleteProperty(window,"practice")};
  },[current,testing,active,p]);
  useEffect(()=>{if(saved){const t=setTimeout(()=>notify(""),4000);return ()=>clearTimeout(t)}},[saved]);
  useLayoutEffect(()=>{if(p&&active)p.update()});
  useLayoutEffect(()=>{
    if(!b?.body)return;
    if(!active){b.pause();return}
    if(!p){
      const tune=readTuning(slots);
      if(JSON.stringify(tune)!==JSON.stringify(base.tune)){
        const sameFork=JSON.stringify(tune.air_suspension_fork)===JSON.stringify(base.tune.air_suspension_fork);
        const fork={...base.s.frontDamper};
        tuneSetup(base.s,tune);
        if(sameFork)base.s.frontDamper=fork;
        else if(!tune.air_suspension_fork)base.s.frontDamper={...fork,locked:false,rebound:44};
        base.tune=tune;b.configure();notify("已载入调校结果，原路段可复跑");
      }
    }
    b.draw();
  },[active,b?.body,p]);
  const move=(t:Tab,part?:string)=>{
    if(!b?.body||tab===t)return;
    if(compare){resume.current?.();resume.current=undefined}
    if(p?.run)p.cancel("已离开测量，可回到本单重新跑。");
    b.selectedPart=undefined;
    if(t==="装车"){b.pause();target(part)}
    if(t==="对比")resume.current=b.suspend();
    if(t==="诊断"&&!p)practice(new Practice(b,slots));
    if(t==="骑手"){
      b.config.fit={...b.config.fit,visible:true};
      b.viewAt("侧面");
    }
    if(t==="悬架")b.viewAt(part==="fork"||p?.order.goal.startsWith("front")||!b.s.soft?"前叉":"后胆");
    if(t==="试骑"&&["前叉","后胆","链路","后轮"].includes(b.lens))b.viewAt("侧面");
    to(t);
  };
  const leave=()=>{
    if(!b||!p)return;
    resume.current?.();resume.current=undefined;
    p.cancel();p.restore();practice(undefined);to("试骑");
  };
  const explore=(id?:string)=>{
    if(p)leave();
    else if(tab!=="试骑")move("试骑");
    b?.pause();structure(id);
  };
  const partAction=(t:Tab|"调校",id:string)=>{
    if(!b)return;
    b.selectedPart=undefined;
    if(t==="调校"){explore(id);return}
    if(p&&t==="诊断"){
      const k=faults.find(k=>repairs[k].job===id);
      if(k)p.picked=k;
      b.publish();
    }
    move(t,id);
  };
  const done=()=>move(p?"诊断":"试骑");
  const linked=p?.linked;
  const journey=b&&p?{b,p,move,leave}:undefined;
  return <div className="lab">
    <div className="v5-bar">
      <div className="v5-logo"><Bike/>BikeHelper <span>5.5</span></div>
      <div className="v5-tabs">{tabs.map(([t,Icon])=><button key={t} aria-pressed={tab===t}
        disabled={!b?.body} onClick={()=>move(t)}><Icon/>{t}</button>)}</div>
      <div className="v5-right">
        <select aria-label="选择车型" value={bikeType(slots)} onChange={e=>choose(e.target.value)}>
          {["软尾山地车","硬尾山地车","公路车"].map(t=><option key={t}>{t}</option>)}
        </select>
        <button onClick={()=>explore()} title={p?"结束练习并返回车库调校":"打开结构和调校"}><Settings2/>{p?"退出到车库":"结构与调校"}<ArrowUpRight/></button>
        <button className="v5-help" aria-label="操作帮助" onClick={()=>show(!help)}><CircleHelp/></button>
      </div>
    </div>
    <div className="v5-grid">
      <div className="v5-left">
        <div className={"v5-stage"+(shop?" shopstage":"")}>
          <canvas ref={canvas} aria-label="试验场整车" aria-hidden={shop} style={{visibility:shop?"hidden":"inherit"}}/>
          {shop&&<canvas ref={assembly} aria-label="三维装车工坊"/>}
          {!ready&&<div className="v5-load" role="status">{current?.error||"正在装配整车…"}</div>}
          {ready&&b&&!shop&&<>
            <Readout b={b} blind={!!p}/>
            <Cameras b={b}/>
            {!compare&&<Scenic b={b}/>}
            {!compare&&b.selectedPart&&<PartActions b={b} show={partAction} inOrder={!!p}/>}
          </>}
        </div>
        {active&&ready&&b&&!shop&&!compare&&<Dock b={b}/>}
      </div>
      <aside className="v5-panel" key={tab} aria-label={tab+"设置"}>
        {journey&&<Trail {...journey} tab={tab}/>}
        {ready&&b&&(shop?<Workshop bike={w} onComplete={done} focus={focus} link={p&&linked?{
          fault:linked,order:p.order,adjust:p.edit[linked]??0,draft:p.draft,
          accept:v=>{p.change(linked,v);p.linked=undefined;p.draft={};done();p.start("verify")}
        }:undefined}/>:compare?<Comparison b={b} original={p?.initial.s} apply={mod=>{
          move("试骑");
          b.s.pressure=clamp(mod.pressure,b.s.road?2:.8,b.s.road?8:3.8);
          if(b.s.soft)b.s.rearDamper={...b.s.rearDamper,rebound:mod.rearDamper.rebound};
          b.refresh();notify("已采用对比设置");
        }}/>:<>
          {tab==="试骑"&&<Track b={b}/>}
          {tab==="悬架"&&<Suspension b={b}/>}
          {tab==="骑手"&&<RiderPanel fit={b.config.fit} metrics={b.metrics} road={b.s.road} onChange={fit=>{b.config.fit=fit;b.refresh()}}/>}
          {tab==="诊断"&&journey&&<Diagnosis {...journey}/>}
          {!p&&<div className="v5-save"><button onClick={()=>notify(saveProfile(slots,base)?"已保存到本车配置":"浏览器限制存储，仅本次有效")}>保存试验设置</button>
            <small role="status">{saved||"骑手、悬架与路况"}</small></div>}
          <Readings b={b}/>
        </>)}
        {active&&location.protocol!=="file:"&&<OfflineStatusBadge/>}
      </aside>
    </div>
    {help&&<div className="v5-shade" onClick={()=>show(false)}><div role="dialog" aria-label="操作帮助" onClick={e=>e.stopPropagation()}>
      <h2>从一次试骑开始</h2>
      <p>选择路段和光线，按「开始试骑」。按住前刹或后刹制动，点 − 和 + 换挡。空格暂停，拖时间轴回看。</p>
      <p>点右下角进入沉浸骑行，可以隐藏仪表。拖动画面旋转，滚轮或双指缩放，点零件可直接到对应调校台或工坊。</p>
      <p>打开「诊断」复现一张报修单，判断原因，再去对应页面调整。点「返回诊断」复跑，完成后可看修前对照。结束练习恢复原车与回放。</p>
      <p>在「装车」里选择工具、说明原因、操作零件。关掉操作提示可以自测。所有数值和操作只用于仿真教学。</p>
      <button className="v5-cta" onClick={()=>show(false)}>开始探索</button>
    </div></div>}
  </div>;
}
export default function Lab({slots,structure,active}:Props){
  const pool=useRef<Record<string,Slots>>({"软尾山地车":soft,"硬尾山地车":defaultSelection,"公路车":roadSelection});
  const choose=(type:string)=>{
    pool.current[bikeType(slots)]=slots;
    activateGarageBike(pool.current[type]);
  };
  const key=useRef("");
  if(active)key.current=JSON.stringify([loadGarage().activeBikeId,slots]);
  return <Session key={key.current} active={active} slots={slots} structure={structure} choose={choose}/>;
}

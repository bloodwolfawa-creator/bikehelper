import {useEffect,useLayoutEffect,useMemo,useRef,useState} from "react";
import { Activity,Warehouse,Bike,ChartNoAxesCombined,ChevronDown,ChevronsDownUp, CircleHelp, Crosshair, Eye, EyeOff,Route,Settings2,UserRound,Volume2,VolumeX,Wrench,X } from "lucide-react";
import {Boxes} from "lucide-react";
import { Garage } from "./garage/Garage";
import {handBack,orderSpec,canTune,partStation} from "./garage/dispatch";
import {bench as benchKeys,byStation,lookup} from "./garage/jobs";
import {titles,type Station} from "./garage/model";
import { Service } from "./garage/service";
import { Builder } from "./equipment/Builder";
import { Packing } from "./equipment/Packing";
import {extraKey} from "./equipment/Equipment";
import {families,baseType,forSelection,recall,remember,recipe,signature,free,storedPlan,reframe,type Plan,type Family} from "./equipment/plans";
import { activateGarageBike } from "../v4/integration/garage";
import { readTuning } from "../rideTuning";
import { type Slots,configure,tuneSetup } from "./experiments";
import { TestBike,type Config,views,type Lens } from "./runtime";
import { defaultFit,RiderPanel } from "./rider";
import { stockDesign } from "./suspension/kinematics";
import { Workshop } from "./workshop";
import {receiveParts,type BenchVisit} from "./workshop/assembly";
import {benchJob} from "./garage/cassette";
import { Track,Suspension,Readout,Dock,Readings } from "./Controls";
import { Comparison } from "./Trials";
import { Diagnosis,Trail } from "./Diagnosis";
import { Practice } from "./practice";
import { repairs,faults,type Fault } from "./orders";
import { clamp,routes } from "./physics";
import {stand} from "./garage/stand";
import { L2SubsystemRegistry } from "../engine/subsystems";
import { loadGarage } from "../utils/garageStorage";
import { inventory } from "./workshop/mount";
import { Scenic } from "./scenery/Instruments";
import "./lab.css";
import "./scenery/ride.css";
import { loadProfile,saveProfile } from "./profile";
import { OfflineStatusBadge } from "../pwa";
const liveName=(s:Station)=>s==="tube"?"胎压":titles[s];
const tabs=[
  ["车库",Warehouse],["配车",Boxes],["装车",Wrench],["诊断",Activity],
  ["试骑",Route],["悬架",ChevronsDownUp],["骑手",UserRound],["对比",ChartNoAxesCombined]
] as const;
type Tab=typeof tabs[number][0];
type Props={resume:(scene:string)=>void;attachment:React.RefObject<string|undefined>;slots:Slots;structure:(bench?:string)=>void;active:boolean};
type Editor={choose:(next:Plan,stay:boolean,scene?:Tab)=>void;editing:Tab;undo:Plan[];rememberEntry:()=>void};
const variant=(plan:Plan)=>plan.family===baseType(plan.slots)?"":plan.family+"/";
function make(plan:Plan):Config{
  const {slots}=plan,stock=recipe(plan),tune=readTuning(slots);
  const s=Object.assign(configure(slots,tune),stock.start);
  return loadProfile(slots,{s,fit:{...defaultFit,...stock.fit},design:{...stockDesign},tune,plan},variant(plan));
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
function PartActions({b,show,inOrder,occupied}:{b:TestBike;inOrder:boolean;occupied:boolean;show:(tab:Tab|"调校",id:string)=>void}){
  const inv=useMemo(()=>inventory(b),[b]);
  const k=inv.keys.get(b.selectedPart??"");
  const j=inv.jobs.find(v=>v.id===k);
  if(!k||!j)return null;
  const station=partStation(k);
  const where=["post","saddle","bar","stem"].includes(k)?"骑手":k==="shock"||k==="fork"&&!b.s.rigid?"悬架":undefined;
  return <div className="v5-part-action">
    <div><b>{j.title}</b><button aria-label="关闭零件操作" onClick={()=>{b.selectedPart=undefined;b.publish()}}><X/></button></div>
    <div>
      {!inOrder&&<button onClick={()=>show("配车",k)}>{extraKey(k)?"更换附件":"配车"}</button>}
      {where&&<button onClick={()=>show(where,k)}>{where}</button>}
      {inOrder?<button onClick={()=>show("诊断",k)}>检查</button>:occupied?<button onClick={()=>show("车库","")}>回工位</button>:station&&<>
        <button onClick={()=>show("车库",k)}>检修</button>
        {canTune(station,b)&&<button onClick={()=>show("调校",k)}>调{liveName(station)}</button>}
      </>}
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
function Session({slots,active,resume:backTo,structure,choose,editing,undo,attachment,rememberEntry}:Props&Editor){
  const [base]=useState(()=>make(forSelection(slots)));
  const [tab,to]=useState<Tab>(editing);
  const plan=base.plan!;
  const fitting=tab==="配车",garage=tab==="车库";
  const [service]=useState(()=>new Service());
  const [visit,returnTo]=useState<BenchVisit>();
  const [handoff,linkTo]=useState<{from:"诊断"|"装车";key?:Fault;part?:string;checkpoint?:BenchVisit}>();
  const [written,stored]=useState(true);
  const recent=useRef<{group?:string;t:number}>({t:0});
  useEffect(()=>{if(active)stored(remember(base.plan!))},[active,base]);
  const shop=tab==="装车",compare=tab==="对比";
  const [p,practice]=useState<Practice>();
  const [focus,target]=useState<string>();
  const [saved,notify]=useState("");
  const [help,show]=useState(false);
  const resume=useRef<(()=>void)|undefined>(undefined);
  const canvas=useRef<HTMLCanvasElement>(null),assembly=useRef<HTMLCanvasElement>(null);
  const enabled=useRef(active);if(active)enabled.current=true;
  const b=useBike(canvas,base,false,enabled.current);
  const packing=p?.order.goal==="stow"||p?.order.goal==="balance";
  const w=useBike(assembly,p&&b?.config.plan?b.config:p?.initial??base,true,shop);
  const current=shop?w:b;
  const ready=!!current?.body&&!current.error;
  const testing=new URLSearchParams(location.search).has("test");
  useLayoutEffect(()=>{
    if(!testing||!active)return;
    Object.assign(window,{lab:current,practice:p,service});
    return ()=>{Reflect.deleteProperty(window,"lab");Reflect.deleteProperty(window,"practice");Reflect.deleteProperty(window,"service")};
  },[current,testing,active,p]);
  useEffect(()=>{if(saved){const t=setTimeout(()=>notify(""),4000);return ()=>clearTimeout(t)}},[saved]);
  useLayoutEffect(()=>{if(p&&active)p.update()});
  useLayoutEffect(()=>{
    if(!b?.body)return;
    if(!active){b.pause();return}
    if(!p&&!service.previewing){
      const tune=readTuning(slots);
      if(JSON.stringify(tune)!==JSON.stringify(base.tune)){
        const sameFork=JSON.stringify(tune.air_suspension_fork)===JSON.stringify(base.tune.air_suspension_fork);
        const fork={...base.s.frontDamper};
        tuneSetup(base.s,tune);
        if(sameFork)base.s.frontDamper=fork;
        else if(!tune.air_suspension_fork)base.s.frontDamper={...fork,locked:false,rebound:44};
        base.tune=tune;b.configure();
        if(service.work?.live)service.start(b,plan,service.work.job,true);
        notify("已载入调校结果，原路段可复跑");
      }
    }
    b.draw();
  },[active,b?.body,p]);
  const move=(t:Tab,part?:string)=>{
    if(!b?.body)return;
    if(tab===t)return;
    service.offStand?.();
    if(shop)returnTo(undefined);
    if(handoff){
      if(t==="装车"&&handoff.checkpoint)returnTo(handoff.checkpoint);
      service.close();linkTo(undefined);
    }
    if(compare){resume.current?.();resume.current=undefined}
    if(p?.run)p.cancel("已离开测量，可回到本单重新跑。");
    b.selectedPart=undefined;
    if(t==="车库"){
      if(p){p.restore();practice(undefined)}
      service.restore();b.pause();service.rejoin(b,plan);target(part);service.focus=part;
    }
    if(t!=="试骑"&&t!=="车库")service.restore();
    if(t==="配车"){
      if(p&&!packing){p.restore();practice(undefined)}
      b.pause();target(part);
    }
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
  const repair=(key?:Fault)=>{
    if(!p||!b||p.run)return;
    const task=orderSpec(p,key);if(!task)return;
    b.pause();service.start(b,plan,task);
    linkTo({from:"诊断",key});to("车库");
  };
  const assemblyJob=(id:string,part:string,checkpoint:BenchVisit)=>{
    if(!b||p)return;
    b.pause();service.start(b,plan,benchJob(lookup(id),checkpoint.direction));
    linkTo({from:"装车",part,checkpoint});to("车库");
  };
  const back=handoff&&b?(accept:boolean)=>{
    const w=service.work;
    service.close();linkTo(undefined);
    target(handoff.part);to(handoff.from);
    if(handoff.from==="诊断"&&p&&w&&accept)handBack(b,p,w,handoff.key);
    if(handoff.checkpoint){
      returnTo(receiveParts(handoff.checkpoint,accept,w?.attempts??0));
      if(w&&accept)notify(w.job.name+(w.job.transfer?" · 已更新零件箱":" · 已复查"));
    }
  }:undefined;
  const tune=(id:string)=>{
    const key=(Object.keys(benchKeys) as Station[]).find(k=>benchKeys[k]===id);
    if(!key||!b||!L2SubsystemRegistry.some(d=>d.id===id&&d.availableWhen(slots))){explore(id);return}
    service.start(b,plan,byStation(key)[0],true);
    if(!garage)move("车库");else b.publish();
  };
  const leave=()=>{
    if(!b||!p)return;
    resume.current?.();resume.current=undefined;
    p.cancel();p.restore();practice(undefined);to("试骑");
  };
  const explore=(id?:string)=>{
    if(handoff){service.close();linkTo(undefined)}
    if(p)leave();
    else if(!garage)move("车库");
    service.restore();
    b?.pause();rememberEntry();structure(id);
  };
  const partAction=(t:Tab|"调校",id:string)=>{
    if(!b)return;
    b.selectedPart=undefined;
    if(t==="调校"){
      const station=partStation(id);
      if(!station||!canTune(station,b))return;
      move("车库");
      service.start(b,plan,station==="tube"?lookup("airLow"):byStation(station)[0],true);
      if(station==="tube")service.tyre(b,id==="frontTyre"?1:2);
      return;
    }
    if(p&&t==="诊断"){
      const k=faults.find(k=>repairs[k].job===id);
      if(k)p.picked=k;
      b.publish();
    }
    move(t,id);
  };
  function replace(next:Plan,group?:string,back=false){
    if(!b)return;
    if(service.work||service.call)service.close();
    const now=performance.now();
    if(!back&&(!group||group!==recent.current.group||now-recent.current.t>750)){
      undo.push(plan);
      if(undo.length>24)undo.shift();
    }
    recent.current={group,t:now};
    if(next.family!==plan.family||signature(next.slots)!==signature(slots)){
      choose(next,true);return;
    }
    base.plan=next;stored(remember(next));
    const wantsGrip=next.kit.gripping&&(group==="grip"||!plan.kit.gripping||plan.kit.parts.extension!==next.kit.parts.extension);
    base.fit={...base.fit,...wantsGrip?{pose:"seated" as const}:{}};
    b.equipment?.sync(next);b.reset();
  }
  useLayoutEffect(()=>{
    if(active&&b?.body&&attachment.current){
      const id=attachment.current;attachment.current=undefined;
      if(id.startsWith("tune:"))tune(id.slice(5));
      else if(id.startsWith("tab:"))move(id.slice(4) as Tab);
      else move("配车",id);
    }
  },[active,b?.body,attachment]);
  function grip(gripping:boolean){
    if(!b||!b.config.plan?.kit.parts.extension||p&&p.order.goal!=="aerobar")return;
    const next={...b.config.plan,kit:{...b.config.plan.kit,gripping}};
    b.config.plan=next;
    if(!p)stored(remember(next));
    b.config.fit={...b.config.fit,visible:true,pose:"seated"};
    b.refresh();
  }
  const dockService=()=>{
    if(!b||p||shop||fitting||garage||compare)return;
    if(service.work||service.call)return {label:"回工位",open:()=>move("车库")};
    if(tab==="试骑")return {label:"停车检修",open:()=>{
      b.pause();
      service.receive(stand);
      service.call!.road=routes[b.s.route]+" · "+b.f.x.toFixed(1)+" m";
      move("车库");
    }};
    const id=tab==="骑手"?"saddle":b.lens==="后胆"?"shock":"fork";
    const station=partStation(id);
    if(station&&canTune(station,b))return {label:"动手调"+liveName(station),open:()=>partAction("调校",id)};
  };
  const done=()=>move(p?"诊断":"试骑");
  const linked=p?.linked;
  const journey=b&&p?{b,p,move,leave,hands:repair}:undefined;
  return <div className="lab" data-mounted={active}>
    <div className="v5-bar">
      <div className="v5-logo"><Bike/>BikeHelper <span>5.7.1</span></div>
      <div className="v5-tabs">{tabs.map(([t,Icon])=><button key={t} aria-pressed={(active?tab:"车库")===t}
        disabled={active&&!b?.body} onClick={()=>active?move(t):backTo(t)}><Icon/>{t}</button>)}</div>
      <div className="v5-right">
        {active&&<select aria-label="选择车型" value={plan.family} onChange={e=>{
          const family=e.target.value as Family;
          const next=family===free?storedPlan(free)??reframe(plan,baseType(plan.slots)):recall(family);
          undo.length=0;choose(next,fitting||family===free,tab);
        }}>
          <option value={free}>{free}</option>
          {families.map(t=><option key={t}>{t}</option>)}
        </select>}
        <button onClick={()=>active?explore():backTo("车库")} title="整车分解、零件说明和精细调校"><Settings2/>{active?p?"退出到车库":"结构与调校":"收起结构"}</button>
        <button className="v5-help" aria-label="操作帮助" onClick={()=>show(!help)}><CircleHelp/></button>
      </div>
    </div>
    <div className={"v5-grid"+(garage?" v5-garage":"")} aria-hidden={!active}>
      <div className="v5-left">
        <div className={"v5-stage"+(shop?" shopstage":garage?" gearstage garage-stage":fitting?" gearstage":"")}>
          <canvas ref={canvas} aria-label="试验场整车" aria-hidden={shop} style={{visibility:shop?"hidden":"inherit"}}/>
          {shop&&<canvas ref={assembly} aria-label="三维装车工坊"/>}
          {!ready&&<div className="v5-load" role="status">{current?.error||"正在装配整车…"}</div>}
          {ready&&active&&b&&garage&&<Garage b={b} plan={plan} service={service} move={move} detail={explore} back={back} source={handoff?.from}/>}
          {ready&&b&&!shop&&!fitting&&!garage&&<>
            <Readout b={b} blind={!!p}/>
            <Cameras b={b}/>
            {!compare&&<Scenic b={b}/>}
            {!compare&&b.selectedPart&&<PartActions b={b} show={partAction} inOrder={!!p} occupied={!!(service.work||service.call)}/>}
          </>}
        </div>
        {active&&ready&&b&&!shop&&!compare&&!fitting&&!garage&&<Dock b={b} service={dockService()}/>}
      </div>
      {!garage&&<aside className="v5-panel" key={tab} aria-label={tab+"设置"}>
        {tab==="试骑"&&!p&&!service.work&&service.call&&<div className="v5-return"><button className="v5-cta" onClick={()=>move("车库")}><Wrench/>{service.call.personal?"返回上架检查":"返回接车现场"}</button>
          <small>{service.call.personal?"正在骑本车 · 检查记录已保留":"正在骑原车 · 押后接车已保留"}</small></div>}
        {tab==="试骑"&&!p&&service.work&&<div className="v5-return"><button className="v5-cta" onClick={()=>move("车库")}><Wrench/>返回维修现场</button>
          <small>{service.previewing?"练习车 · 返回后恢复原车":service.changed(b!)?"数值已变，回库重新上架":service.applied?"已应用本车调校":"正在骑原车 · 工位已保留"} · {service.work.live?liveName(service.work.job.station):service.work.job.name}</small></div>}
        {journey&&(!fitting||packing)&&<Trail {...journey} tab={tab}/>}
        {ready&&b&&(fitting&&packing&&journey?<Packing {...journey}/>:fitting?<Builder b={b} plan={plan} change={replace} saved={written} start={focus} activate={next=>{undo.length=0;choose(next,true)}}
          undo={undo.length?()=>replace(undo.pop()!,undefined,true):undefined}
          shop={id=>move("装车",id)} ride={()=>move("试骑")}/>:shop?<Workshop bike={w} visit={visit} hands={p?undefined:assemblyJob} onComplete={done} focus={focus} link={p&&linked?{
          fault:linked,order:p.order,adjust:p.edit[linked]??0,draft:p.draft,
          accept:v=>{p.change(linked,v);p.linked=undefined;p.draft={};done();p.start("verify")}
        }:undefined}/>:compare?<Comparison b={b} original={p?.initial.s} apply={mod=>{
          move("试骑");
          b.s.pressure=clamp(mod.pressure,b.s.road?2:.8,b.s.road?8:3.8);
          b.s.frontPressure=mod.frontPressure?clamp(mod.frontPressure,b.s.road?2:.8,b.s.road?8:3.8):0;
          if(b.s.soft)b.s.rearDamper={...b.s.rearDamper,rebound:mod.rearDamper.rebound};
          b.refresh();notify("已采用对比设置");
        }}/>:<>
          {tab==="试骑"&&<Track b={b}/>}
          {tab==="悬架"&&<Suspension b={b}/>}
          {tab==="骑手"&&<RiderPanel extension={b.config.plan?.kit.parts.extension} onGrip={grip} fit={b.config.fit} metrics={b.metrics} road={b.s.road} onChange={fit=>{b.config.fit=fit;b.refresh()}}/>}
          {tab==="诊断"&&journey&&<Diagnosis {...journey}/>}
          {!p&&!service.previewing&&<div className="v5-save"><button onClick={()=>notify(saveProfile(slots,base,variant(plan))?"已保存到本车配置":"浏览器限制存储，仅本次有效")}>保存试验设置</button>
            <small role="status">{saved||"骑手、悬架与路况"}</small></div>}
          <Readings b={b}/>
        </>)}
        {active&&location.protocol!=="file:"&&<OfflineStatusBadge/>}
      </aside>}
    </div>
    {help&&<div className="v5-shade" onClick={()=>show(false)}><div role="dialog" aria-label="操作帮助" onClick={e=>e.stopPropagation()}>
      <h2>从车库开始</h2>
      <p>在整车上点选零件，或从底部挑一项维修。工具从下方拿取，在零件上做旋转、抽拉和复查。需要精确数值时，打开结构与调校。</p>
      <p>拆卡式飞轮和夹器对中可开启双手操作。按住链鞭或刹把，另一根手指转扳手。电脑上按住空格键配合鼠标。双指缩放，按住 Shift 拖动可平移零件。</p>
      <p>「本车上架」检查当前配置。压前叉、压后胆和捏刹把可以向下拖动，摇飞轮和推拉车头可以左右拖动。轻点看示范，按住曲柄或后轮连续试转。可从检查点拿工具，保存后回到原处复查。</p>
      <p>「押后接车」只给出骑手描述。点选整车上的检查点，结合现象选维修项目。修完回整车做同样的检查，再决定交回领队还是停用送修。</p>
      <p>「调校本车」会取用当前车辆。点「保存并试骑」带走调整结果。直接切到「试骑」可先骑原车，返回维修现场继续未完成的操作。故障练习使用独立样件。</p>
      <p>选择路段和光线，按「开始试骑」。时间轴旁点「停车检修」可暂停并直接上架。保存前后的观察可以在「检查记录」对照。按住前刹或后刹制动，点 − 和 + 换挡。空格暂停，拖时间轴回看。</p>
      <p>点右下角进入沉浸骑行，可以隐藏仪表。拖动画面旋转，滚轮或双指缩放，点零件可直接到对应调校台或工坊。</p>
      <p>进入「配车」，可以在当前车上直接加装，也可复制到「自由组车」换车架。点「选件」挑配件，拖到车上的挂点。点装好的包可调位置、颜色和载重。</p>
      <p>打开「诊断」复现报修，判断原因。有「拿工具进车库」的题目可以直接动手，复装后点「带回报修单验收」。其余题按提示调整，点「返回诊断」复跑。结束练习恢复原车与回放。</p>
      <p>在「装车」里选择工具、说明原因、操作零件。关掉操作提示可以自测。所有数值和操作只用于仿真教学。</p>
      <button className="v5-cta" onClick={()=>show(false)}>开始探索</button>
    </div></div>}
  </div>;
}
export default function Lab({slots,structure,active,attachment,resume}:Props){
  const editing=useRef<Tab>("车库"),undo=useRef<Plan[]>([]);
  const [index,bump]=useState(0);
  const choose=(next:Plan,stay:boolean,scene:Tab="车库")=>{
    if(!activateGarageBike(next.slots))return;
    if(!stay)undo.current.length=0;
    editing.current=stay?"配车":scene;
    remember(next);
    bump(i=>i+1);
  };
  const key=useRef(""),last=useRef<string|null>(null);
  // Only compare snapshots across a visit to the detailed model. Editing
  // a bag inside this session must not invalidate its own replay key.
  const before=useRef("");
  const epoch=useRef(0);
  if(active){
    const id=loadGarage().activeBikeId;
    if(last.current!==id){last.current=id;undo.current.length=0}
    if(before.current){
      if(before.current!==JSON.stringify(forSelection(slots))){epoch.current++;undo.current.length=0}
      before.current="";
    }
    key.current=JSON.stringify([id,slots,index,epoch.current]);
  }else editing.current="车库";
  return <Session key={key.current} resume={resume} attachment={attachment} active={active} slots={slots} structure={structure} choose={choose}
    editing={editing.current} undo={undo.current}
    rememberEntry={()=>{before.current=JSON.stringify(forSelection(slots))}}/>;
}

import {kernel} from "./render/kernel";
import {Surface} from "../v4/head/surface";
import {changing} from "./sandbox/carry";
import {inBay,resumeBay,type Bay,type Access} from "./sandbox/vault";
import {bikeSetup} from "./sandbox/portable";
import {lazy,Suspense,useEffect,useLayoutEffect,useMemo,useRef,useState} from "react";
import { Activity,Warehouse,Bike,ChartNoAxesCombined,ChevronDown,ChevronsDownUp, HeartPulse, Crosshair, Eye, EyeOff,Route,Search,UserRound,Volume2,VolumeX,Wrench,X } from "lucide-react";
import {Boxes} from "lucide-react";
import { DesignLab } from "./design/DesignLab";
import { Studio,type Visit } from "./design/studio";
import { Garage } from "./garage/Garage";
import {handBack,orderSpec,canTune,partStation} from "./garage/dispatch";
import {byStation,lookup} from "./garage/jobs";
import {titles,type Station} from "./garage/model";
import { Service } from "./garage/service";
import {useView} from "../state";
import { Builder } from "./equipment/Builder";
import { Packing } from "./equipment/Packing";
import {extraKey} from "./equipment/Equipment";
import {families,baseType,forSelection,recall,remember,recipe,signature,free,storedPlan,reframe,type Plan,type Family} from "./equipment/plans";
import { activateGarageBike } from "../v4/integration/garage";
import { readTuning } from "../rideTuning";
import { type Slots,configure } from "./experiments";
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
import {cancelReplay} from "../ui/guidePlayer/guideStepEngine";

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
const Safety=lazy(()=>import("../ui/safety").then(m=>({default:m.SafetyHubPanel})));
type Props={slots:Slots;restored:boolean};
type Editor={surface:Surface;openFree:{current:boolean};visiting?:Bay;switchBike:Access["switchBike"];choose:(next:Plan,stay:boolean,scene?:Tab)=>void;editing:Tab;undo:Plan[];activate:(slots:Slots)=>boolean};
const variant=(plan:Plan)=>plan.family===baseType(plan.slots)?"":plan.family+"/";
function make(plan:Plan):Config{
  const {slots}=plan,stock=recipe(plan),tune=readTuning(slots);
  const s=Object.assign(configure(slots,tune),stock.start);
  return loadProfile(slots,{s,fit:{...defaultFit,...stock.fit},design:{...stockDesign},tune,plan},variant(plan));
}
function guestConfig({origin}:Bay):Config{
  const plan=structuredClone(origin.plan),stock=recipe(plan);
  return {scoped:true,plan,tune:{},fit:{...defaultFit,...stock.fit},design:{...stockDesign},s:bikeSetup(plan,origin.base)};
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
const display=()=>new Surface(()=>!!kernel());
function useBike(stage:React.RefObject<HTMLDivElement|null>,surface:Surface|undefined,config:Config,enabled:boolean,garageEntry=false){
  const [bike,mount]=useState<TestBike>();
  const [,render]=useState(0);
  useLayoutEffect(()=>{
    if(!enabled)return;
    const target=surface??display();
    if(!surface){
      target.canvas.setAttribute("aria-label","三维装车工坊");
      stage.current!.append(target.canvas);
    }
    const next=new TestBike(target.canvas,config,!surface,()=>render(i=>i+1),garageEntry);
    mount(next);
    return ()=>{
      next.destroy();mount(undefined);
      if(!surface){target.canvas.remove();target.dispose()}
    };
  },[config,stage,surface,enabled,garageEntry]);
  return bike;
}
function Session({surface,slots,restored,choose,editing,undo,activate,visiting,switchBike,openFree}:Props&Editor){
  const [base]=useState(()=>visiting?guestConfig(visiting):make(forSelection(slots)));
  const [tab,to]=useState<Tab>(editing);
  const plan=base.plan!;
  const [studio,workWith]=useState<Studio>();
  const classic=useRef<Access["classic"]>(()=>{});
  const booted=useRef(false);
  const fitting=tab==="配车",garage=tab==="车库"||!!studio;
  const [service]=useState(()=>new Service());
  const [visit,returnTo]=useState<BenchVisit>();
  const [handoff,linkTo]=useState<{from:"诊断"|"装车";key?:Fault;part?:string;checkpoint?:BenchVisit}>();
  const [written,stored]=useState(true);
  const recent=useRef<{group?:string;t:number}>({t:0});
  useEffect(()=>{if(!visiting)stored(remember(base.plan!))},[base,visiting]);
  const shop=tab==="装车",compare=tab==="对比";
  const [p,practice]=useState<Practice>();
  const [focus,target]=useState<string>();
  const [saved,notify]=useState("");
  const [aid,help]=useState(false);
  const alert=useRef<HTMLDialogElement>(null);
  const [query,requestSearch]=useState(0);
  const [notice,dismiss]=useState(!restored);
  const desk=useView(s=>s.bench);
  useLayoutEffect(()=>{
    if(!aid)return;
    b?.pause();
    alert.current?.showModal();
  },[aid]);
  useEffect(()=>{
    if(!aid)return;
    const stop=(e:KeyboardEvent)=>{if(e.key==="Escape"){e.preventDefault();help(false)}e.stopPropagation()};
    window.addEventListener("keydown",stop,true);
    return ()=>window.removeEventListener("keydown",stop,true);
  },[aid]);
  const resume=useRef<(()=>void)|undefined>(undefined);
  const stage=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    const el=surface.canvas;
    stage.current!.prepend(el);
    return ()=>el.remove();
  },[surface]);
  useLayoutEffect(()=>{
    const el=surface.canvas;
    el.setAttribute("aria-hidden",String(shop));
    el.style.visibility=shop?"hidden":"inherit";
  },[surface,shop]);
  const b=useBike(stage,surface,base,true,editing==="车库");
  const packing=p?.order.goal==="stow"||p?.order.goal==="balance";
  const w=useBike(stage,undefined,p&&b?.config.plan?b.config:p?.initial??base,shop);
  const current=shop?w:b;
  const ready=!!current?.body&&!current.error;
  const testing=new URLSearchParams(location.search).has("test");
  useLayoutEffect(()=>{
    if(!testing)return;
    Object.assign(window,{lab:current,practice:p,service});
    return ()=>{Reflect.deleteProperty(window,"lab");Reflect.deleteProperty(window,"practice");Reflect.deleteProperty(window,"service")};
  },[current,testing,p]);
  useEffect(()=>{if(saved){const t=setTimeout(()=>notify(""),4000);return ()=>clearTimeout(t)}},[saved]);
  useLayoutEffect(()=>{if(p&&!aid)p.update()});
  function design(visit:Visit){
    if(!b?.body||p||service.work||service.call)return;
    if(visit.mode==="free")openFree.current=true;
    b.pause();b.scope?.dispose();
    const integrated=openFree.current&&visit.mode!=="free";
    const next=new Studio(b,integrated?{...visit,mode:"free"}:visit,v=>{
      if(!v){openFree.current=false;workWith(undefined);service.focus=visit.part;to("车库")}
      else to(v.mode==="ride"?"试骑":"车库");
    },{visiting,switchBike,saveRide:visiting?undefined:()=>saveProfile(slots,base,variant(plan)),classic:t=>classic.current(t)});
    if(visiting?.origin.order&&next.bench)next.bench.layer="exam";
    workWith(next);to("车库");
    if(integrated)next.go(visit.mode,visit.cut);
    return next;
  }
  useLayoutEffect(()=>{
    if(!b?.body||booted.current)return;
    booted.current=true;
    if(openFree.current&&(tab==="车库"||tab==="试骑"))design({mode:tab==="试骑"?"ride":"free"});
  },[b,ready,tab]);
  useEffect(()=>{
    const receive=()=>{
      if(!location.hash.startsWith("#bh="))return;
      if(!studio?.bench){
        if(b?.body&&!p&&!service.work&&!service.call)design({mode:"free"});
        return;
      }
      studio.bench.incoming=location.hash.slice(4);
      studio.bench.open("import");
      try{history.replaceState(history.state,"",location.pathname+location.search)}catch{/* Local file URL */}
    };
    receive();window.addEventListener("hashchange",receive);
    return ()=>window.removeEventListener("hashchange",receive);
  },[studio]);
  const move=(t:Tab,part?:string,previous=false)=>{
    if(studio){
      if(studio.bench&&!previous&&(t==="诊断"||t==="装车")){
        studio.bench.open(t==="装车"?"assembly":"jobs");return;
      }
      if(t==="试骑"){studio.go("ride");return}
      if(t==="车库"){
        if(studio.bench){if(studio.mode==="free")studio.bench.resetSelection();else studio.go("free")}
        else if(studio.riding)studio.go("design");else studio.close();
        return;
      }
      workWith(undefined);
    }
    if(!b?.body)return;
    if(tab===t){if(t==="车库")service.goHome?.();return}
    b.scope?.dispose();
    cancelReplay();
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
      if(openFree.current&&!part&&!p&&!service.work&&!service.call){design({mode:"free"});return}
    }
    if(!studio&&openFree.current&&!previous&&!part&&!p&&!shop&&!service.work&&!service.call){
      if(t==="试骑"){design({mode:"ride"});return}
      if(t==="装车"||t==="诊断"){
        design({mode:"free"})?.bench?.open(t==="装车"?"assembly":"jobs");return;
      }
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
  classic.current=t=>{if(!visiting)move(t,undefined,true)};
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
  const leave=()=>{
    if(!b||!p)return;
    resume.current?.();resume.current=undefined;
    p.cancel();p.restore();practice(undefined);to("试骑");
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
    if(!p&&!visiting)changing(b,next);
    if(next.family!==plan.family||signature(next.slots)!==signature(slots)){
      choose(next,true);return;
    }
    base.plan=next;stored(remember(next));
    const wantsGrip=next.kit.gripping&&(group==="grip"||!plan.kit.gripping||plan.kit.parts.extension!==next.kit.parts.extension);
    base.fit={...base.fit,...wantsGrip?{pose:"seated" as const}:{}};
    b.equipment?.sync(next);b.reset();
  }
  function grip(gripping:boolean){
    if(!b||!b.config.plan?.kit.parts.extension||p&&p.order.goal!=="aerobar")return;
    const next={...b.config.plan,kit:{...b.config.plan.kit,gripping}};
    if(!p&&!visiting)changing(b,next);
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
  const search=()=>{
    if(!b?.body||p||service.work||service.call||desk||aid)return;
    if(studio?.bench){studio.bench.open("parts");return}
    if(studio)studio.close();else if(!garage)move("车库");
    requestSearch(n=>n+1);
  };
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k"&&!e.repeat){
        if(!p&&!service.call&&!service.work&&!desk&&!aid){e.preventDefault();search()}
      }
    };
    window.addEventListener("keydown",key);return ()=>window.removeEventListener("keydown",key);
  });
  return <div className="lab">
    <div className="v5-bar">
      <div className="v5-logo"><Bike/>BikeHelper <span>6.2</span></div>
      <div className="v5-tabs">{tabs.filter(([t])=>!visiting||["车库","装车","诊断","试骑"].includes(t)).map(([t,Icon])=><button key={t} aria-pressed={tab===t}
        disabled={!b?.body} onClick={()=>move(t)}><Icon/>{t}</button>)}</div>
      <div className="v5-right">
        {studio&&location.protocol!=="file:"&&<OfflineStatusBadge compact/>}
        {visiting?<button aria-label="回到我的车" className="bay-exit" onClick={()=>switchBike()}><Warehouse/><span>回到我的车</span></button>:
        <select aria-label="选择车型" value={plan.family} onChange={e=>{
          const family=e.target.value as Family;
          const next=family===free?storedPlan(free)??reframe(plan,baseType(plan.slots)):recall(family);
          undo.length=0;choose(next,fitting||family===free,tab);
        }}>
          <option value={free}>{free}</option>
          {families.map(t=><option key={t}>{t}</option>)}
        </select>}
        {p?<button onClick={leave} aria-label="结束练习并恢复原车"><X/><span>结束练习</span></button>:
         !garage&&service.work?<button onClick={()=>move("车库")} aria-label="回到当前工位"><Wrench/><span>回工位</span></button>:
         !desk&&!service.work&&!service.call?<button aria-label="搜索零件与故障" title="搜索零件与故障 (Ctrl+K)" className="gb-search" disabled={!b?.body} onClick={search}><Search/><span>查找</span></button>:null}
        <button className="gb-aid-open" aria-label="急救" title="安全急救" onClick={()=>help(true)}><HeartPulse/><span>急救</span></button>
      </div>
    </div>
    <div className={"v5-grid"+(garage?" v5-garage":"")}>
      <div className="v5-left">
        <div ref={stage} className={"v5-stage"+(shop?" shopstage":garage?" gearstage garage-stage":fitting?" gearstage":"")}>
          {!ready&&<div className="v5-load" role="status">{current?.error||"正在装配整车…"}</div>}
          {ready&&b&&studio&&<DesignLab s={studio}/>}
          {ready&&b&&garage&&!studio&&(booted.current||!openFree.current)&&<Garage design={design} b={b} plan={plan} service={service} move={move} query={query} activate={activate} aid={()=>help(true)} back={back} source={handoff?.from}/>}
          {ready&&b&&!shop&&!fitting&&!garage&&<>
            <Readout b={b} blind={!!p}/>
            <Cameras b={b}/>
            {!compare&&<Scenic b={b}/>}
            {!compare&&b.selectedPart&&<PartActions b={b} show={partAction} inOrder={!!p} occupied={!!(service.work||service.call)}/>}
          </>}
        </div>
        {ready&&b&&!shop&&!compare&&!fitting&&!garage&&<Dock b={b} service={dockService()}/>}
      </div>
      {!garage&&<aside className="v5-panel" key={tab} aria-label={tab+"设置"}>
        {tab==="试骑"&&!p&&!service.work&&service.call&&<div className="v5-return"><button className="v5-cta" onClick={()=>move("车库")}><Wrench/>{service.call.personal?"返回上架检查":"返回接车现场"}</button>
          <small>{service.call.personal?"正在骑本车 · 检查记录已保留":"正在骑原车 · 押后接车已保留"}</small></div>}
        {tab==="试骑"&&!p&&service.work&&<div className="v5-return"><button className="v5-cta" onClick={()=>move("车库")}><Wrench/>返回维修现场</button>
          <small>{service.previewing?"练习车 · 返回后恢复原车":service.changed(b!)?"数值已变，回库重新上架":service.applied?"已应用本车调校":"正在骑原车 · 工位已保留"} · {service.work.live?liveName(service.work.job.station):service.work.job.name}</small></div>}
        {journey&&(!fitting||packing)&&<Trail {...journey} tab={tab}/>}
        {ready&&b&&(fitting&&packing&&journey?<Packing {...journey}/>:fitting?<Builder design={design} b={b} plan={plan} change={replace} saved={written} start={focus} activate={next=>{undo.length=0;choose(next,true)}}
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
        {location.protocol!=="file:"&&<OfflineStatusBadge/>}
      </aside>}
    </div>
    {notice&&<button className="gb-notice" onClick={()=>dismiss(false)}>存档中的配件不兼容，已使用默认装配。<X/></button>}
    {aid&&<dialog ref={alert} className="gb-safety" aria-label="安全急救" onClose={()=>help(false)}
      onClick={e=>{if(e.target===e.currentTarget)help(false)}}>
      <div><header><HeartPulse/>安全急救<button aria-label="关闭急救" onClick={()=>help(false)}><X/></button></header>
        <section aria-label="安全急救"><Suspense fallback={<p>正在加载急救资料…</p>}><Safety/></Suspense></section>
      </div>
    </dialog>}
  </div>;
}

export default function Lab({slots,restored}:Props){
  const [surface]=useState(display);
  useEffect(()=>()=>surface.dispose(),[surface]);
  const editing=useRef<Tab>("车库"),undo=useRef<Plan[]>([]);
  const [index,bump]=useState(0);
  const query=new URLSearchParams(location.search),workbench=query.has("workbench")||query.has("structure");
  const [visiting,visit]=useState<Bay|undefined>(()=>workbench?undefined:resumeBay());
  // Changing the vehicle remounts its mechanical state. Preserve the
  // rider's chosen workbench and road controls across that remount.
  const openFree=useRef(!!visiting||location.hash.startsWith("#bh=")||!workbench);
  const switchBike=(bay?:Bay)=>{
    openFree.current=true;
    inBay(bay);visit(bay);editing.current="车库";undo.current.length=0;bump(i=>i+1);
  };
  const choose=(next:Plan,stay:boolean,scene:Tab="车库")=>{
    if(!activateGarageBike(next.slots))return;
    if(!stay)undo.current.length=0;
    editing.current=stay?"配车":scene;
    remember(next);
    bump(i=>i+1);
  };
  // A named build may have the same groupset and different fitted bags.
  const activate=(saved:Slots)=>{
    if(!activateGarageBike(saved))return false;
    editing.current="车库";undo.current.length=0;bump(i=>i+1);
    return true;
  };
  return <Session key={index} surface={surface} slots={visiting?.origin.plan.slots??slots} restored={restored||index>0||!!visiting} choose={choose}
    visiting={visiting} switchBike={switchBike} openFree={openFree}
    editing={editing.current} undo={undo.current} activate={activate}/>;
}

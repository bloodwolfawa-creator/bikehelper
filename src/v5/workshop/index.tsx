import { useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointer } from "react";
import { createPortal } from "react-dom";
import { Check, Circle, CircleDollarSign, CircleHelp, Crosshair, Hand, Hexagon, LockKeyhole, Nut, RotateCcw, Scissors, Undo2, Wrench, ZoomOut } from "lucide-react";
import type { Bike } from "../../v4/integration/Bike";
import { balance, begin, blocking, chainPath, installed, modes, nextJob, readBuild, stock, tools, wheelPack, type Build, type BenchVisit, type Mode, type Route } from "./assembly";
import {stationForPart} from "../garage/dispatch";
import {lookup} from "../garage/jobs";
import { repairs } from "../orders";
import {reasonFor,across,inBand} from "./reason";
import {Decision,Effort,Calibration,quickPhase,type Repair} from "./Coach";
import { inventory, mount } from "./mount";
import "./workshop.css";
export { applyWorkshop } from "./mount";

type Props={bike?:Bike|null;onComplete?:()=>void;focus?:string;link?:Repair;visit?:BenchVisit;hands?:(id:string,part:string,checkpoint:BenchVisit)=>void};
type SessionProps=Props&{bike:Bike;inv:ReturnType<typeof inventory>};
const icons=[Hand,Hexagon,Wrench,Scissors,Nut,Circle];
const prefix="bikehelper.v5.workshop.";
function modeFor(signature:string){
  try{return modes.find(m=>m===localStorage.getItem(prefix+signature))??modes[0]}
  catch{return modes[0]}
}

export function Workshop({ bike,onComplete,focus,link,hands,visit }:Props){
  const inv=useMemo(()=>bike?.body&&inventory(bike),[bike,bike?.body]);
  if(!bike||!inv||!inv.jobs.length)return <p>正在清点装车零件…</p>;
  return <Session key={inv.signature+link?.fault} visit={visit?.signature===inv.signature&&!link?visit:undefined} bike={bike} inv={inv} onComplete={onComplete} focus={focus} link={link} hands={hands}/>;
}

function Session({ bike,inv,onComplete,focus,link,hands,visit }:SessionProps){
  const first=useRef(visit);
  const [mode,setMode]=useState<Mode>(()=>visit?.mode??(link||focus?modes[0]:modeFor(inv.signature)));
  // Only the first mount can consume the transfer. A later change of
  // assembly mode must use that mode's current save.
  useLayoutEffect(()=>{first.current=undefined},[]);
  return <Bench key={mode} visit={first.current} mode={mode} setMode={setMode} focus={focus} link={link} hands={hands} bike={bike} inv={inv} onComplete={onComplete}/>;
}

function Bench({ mode,setMode,bike,inv,onComplete,link,focus,hands,visit }:SessionProps&{mode:Mode;setMode:(m:Mode)=>void}){
  const {jobs,signature,single}=inv;
  const storage=prefix+signature+"."+mode;
  const target=link?repairs[link.fault].job:focus;
  const [offset,applyOffset]=useState(link?.draft.value??link?.adjust??0);
  const part=link&&repairs[link.fault];
  function calibrate(v:number){
    if(!link||!part)return;
    const n=Math.min(part.max,Math.max(part.min,Math.round(v/part.step)*part.step));
    applyOffset(link.draft.value=+n.toFixed(3));
  }
  const [b,setBuild]=useState(()=>{
    if(visit)return visit.build;
    if(link?.draft.build)return link.draft.build;
    const origin=link?begin(jobs,modes[0]):readBuild(jobs,mode,storage);
    const part=jobs.find(j=>j.id===target);
    return part?{...origin,selected:part.id,route:[],tool:installed(origin,part.id)?part.remove:part.install}:origin;
  });
  const [flash,setFlash]=useState("");
  const [noSave,setNoSave]=useState(false);
  const [fine,setFine]=useState(visit?.fine??false);
  const [working,setWorking]=useState(false);
  const [close,setClose]=useState(visit?.close??!!target);
  const [filter,setFilter]=useState(visit?.filter??"全部");
  const [hint,setHint]=useState(visit?.hint??true);
  const [teaching,teach]=useState(visit?.teaching??true);
  const [answer,chooseReason]=useState<number|undefined>(visit?.answer);
  const [miss,missed]=useState(visit?.miss??false);
  const [level,turn]=useState(0);
  const [bolts,fasten]=useState<number[]>([]);
  const arrow=useRef<HTMLElement>(null);
  const [history,setHistory]=useState<Build[]>(visit?.history??[]);
  const board=useRef<ReturnType<typeof mount>|null>(null);
  const overlay=useRef<HTMLDivElement>(null);
  const tray=useRef<HTMLDivElement>(null);
  const meter=useRef<HTMLSpanElement>(null);
  const tick=useRef(0);
  const drag=useRef<{x:number;y:number;id:number}|null>(null);
  const current=useRef(0);
  const crate=useMemo(()=>stock(jobs,b.seed),[jobs,b.seed]);
  const j=jobs.find(k=>k.id===b.selected)!;
  const id=j.id,removing=installed(b,id),tool=removing?j.remove:j.install;
  const cost=crate.prices.get(id)!;
  const grade=Number(fine&&cost.length>1);
  const challenge=mode===modes[2],service=mode===modes[0];
  const {left,stars,reserve}=balance(crate,b);
  const count=Object.keys(b.fitted).length,done=count===jobs.length;
  const route=chainPath(single);
  const pack=wheelPack(jobs,b,id,service);
  const title=pack.length?(id==="frontRim"?"前轮组":"后轮组")+" · "+pack.length+" 组":j.title;
  const missing=pack.length&&removing?jobs.filter(k=>k.id===id.replace("Rim","Axle")&&installed(b,k.id)):blocking(jobs,b,id);
  const pathEnabled=id==="chain"&&!removing&&!missing.length;
  const threading=pathEnabled&&b.route.length<route.length;
  const needed=route[b.route.length];
  const verb=removing?"拆下":"装入";
  const spinning=["faceBolts","pinch","preload","frontAxle","rearAxle","bb"].includes(id)&&tool!==tools[0];
  const gesture=spinning?removing?"旋出":"拧入":id==="chain"?removing?"开链":"压合":verb;
  const blocked=!!missing.length;
  const guided=!!link||!service||teaching;
  const onWheel=!!hands&&!link&&guided&&id==="cassette"&&!single&&!blocked;
  const mechanic=onWheel?removing?"用链鞭和套筒拆下飞轮":"从零件盘逐片安装飞轮":"";
  const card=reasonFor(j,removing,b.seed);
  const reasonOk=!guided||answer!==undefined&&card.choices[answer]?.correct;
  const countBolts=guided&&!blocked?(id==="faceBolts"?4:id==="pinch"?2:0):0;
  const dial=guided&&!onWheel&&!blocked&&!removing&&!countBolts&&(tool===tools[2]||["preload","cassette","bb"].includes(id));
  const quick=guided&&!blocked&&!!j.quick;
  const step=quickPhase(level,removing);
  const seat=quick||guided&&!removing&&!blocked&&tool===tools[0];
  const precise=seat||dial;
  const permitted=!blocked&&reasonOk;
  const calibrated=!!(link&&done&&b.checks?.["in/"+target]!==undefined);
  const deviation=part&&link?offset+(link.order.keys.includes(link.fault)?part.offset:0):0;
  const score=Object.values(b.checks??{});
  const status=blocked?"先"+(removing?"拆下":"装好")+missing[0].title:
    threading?"依次点选要绕过的齿轮":!reasonOk?"判断这一步的作用，再动手。":onWheel?mechanic+"，完成后更新当前零件箱。":
      (hint?"使用"+tool+" · ":"")+(countBolts===4?"按对角顺序点螺栓":countBolts?"依次操作两颗螺栓":
        quick?"按顺序操作 · "+step.label:seat?"沿箭头推入":dial?"控制行程，停在绿区":"点按或向上拖动画面标记");
  const attempt=(msg:string)=>{
    setFlash(msg);
    setBuild({...b,errors:b.errors+1});
  };
  function clearStep(){
    chooseReason(undefined);missed(false);turn(0);fasten([]);current.current=0;
  }
  function judge(i:number){
    if(working||reasonOk)return;
    chooseReason(i);
    if(!card.choices[i].correct){missed(true);attempt("再看一下零件的连接关系。")}
    else{
      setFlash("");
      if(countBolts||precise)setClose(true);
    }
  }
  function save(next:Build){
    clearStep();
    setHistory(h=>[...h.slice(-49),b]);setBuild(next);
    setFlash("");setFine(false);
  }
  function select(k:string){
    if(calibrated||tick.current||drag.current||working||!jobs.some(j=>j.id===k))return;
    if(id!==k)clearStep();
    setBuild({...b,selected:k,route:id===k?b.route:[]});
    tray.current?.scrollIntoView({block:"nearest",inline:"nearest"});
    setFlash("");setFine(false);
  }
  const choose=useRef(select);choose.current=select;
  useLayoutEffect(()=>{
    if(link){link.draft.build=b;return}
    try{
      localStorage.setItem(prefix+signature,mode);
      localStorage.setItem(storage,JSON.stringify(b));
    }catch{setNoSave(true)}
  },[b,storage,mode,signature]);
  useLayoutEffect(()=>{
    const {canvas}=bike;
    board.current=mount(bike,inv,overlay.current!);
    let start:PointerEvent|undefined;
    function down(e:PointerEvent){start=e.isPrimary&&e.button===0?e:undefined}
    function up(e:PointerEvent){
      if(!start||e.pointerId!==start.pointerId||Math.hypot(start.clientX-e.clientX,start.clientY-e.clientY)>5)return;
      const rect=canvas.getBoundingClientRect();
      const hit=bike.pick(e.clientX-rect.left,e.clientY-rect.top);
      // Do not publish a workshop pick to the outer explorer's view store.
      e.stopImmediatePropagation();
      const key=hit&&inv.keys.get(hit);
      if(key)choose.current(key);
      else if(hit)setFlash("车架保留在台架上，可点选其他零件。");
    }
    canvas.addEventListener("pointerdown",down,true);
    canvas.addEventListener("pointerup",up,true);
    return ()=>{
      canvas.removeEventListener("pointerdown",down,true);
      canvas.removeEventListener("pointerup",up,true);
      cancelAnimationFrame(tick.current);tick.current=0;
      board.current?.dispose();
      board.current=null;
      drag.current=null;
    };
  },[bike,inv]);
  useLayoutEffect(()=>{
    if(close||calibrated)board.current?.zoom(id);
  },[id,close,calibrated]);
  function paint(t:number,active=false,sequence=bolts){
    current.current=t;
    if(meter.current)meter.current.style.transform="scaleX("+t+")";
    board.current?.paint({build:b,job:j,blocked:blocked&&!calibrated,travel:t,active,pack:calibrated?[]:pack,sequence:countBolts?sequence:undefined,
      calibration:calibrated&&part?{error:deviation/part.max,aligned:Math.abs(deviation)<part.tol+.000001}:undefined,
      path:pathEnabled?threading?1-b.route.length/route.length:-1:0});
  }
  useLayoutEffect(()=>{
    if(!tick.current&&!drag.current){
      const t=countBolts?bolts.length/countBolts:seat?level/100:dial?level/112:0;
      paint(t,t>0);
      if(arrow.current&&board.current){
        const [x,y]=board.current.axis();
        arrow.current.style.transform="rotate("+Math.atan2(y,x)+"rad)";
      }
    }
  });
  function result(){
    const fitted={...b.fitted};
    if(removing)delete fitted[id];else fitted[id]=challenge?grade:0;
    const next:Build={...b,fitted,route:[]};
    if(guided)next.checks={...b.checks,[card.key]:miss?0:1};
    if(pack.length){
      next.packs={...b.packs};
      if(removing){
        next.packs[id]=pack.slice(1);
        for(const key of pack)delete fitted[key];
      }else{
        delete next.packs[id];
        for(const key of pack)fitted[key]=0;
      }
    }
    const nextPart=nextJob(jobs,next);
    if(!service&&!removing&&nextPart)next.selected=nextPart.id;
    if(link&&target){
      next.selected=removing?target:nextPart?.id??target;
    }
    return next;
  }
  function send(){
    if(!hands||!stationForPart[id]||working||tick.current||drag.current)return;
    if(onWheel&&!check())return;
    hands(stationForPart[id],id,{mode,signature,history,build:b,close,filter,answer,miss,fine,teaching,hint,
      direction:onWheel?removing?"remove":"install":undefined,next:onWheel?result():undefined});
  }
  function complete(){
    save(result());
    setWorking(false);
    current.current=0;
  }
  function check(){
    if(blocked){setFlash(status);return false}
    if(threading){setFlash("先完成穿链，再压合快扣。");return false}
    if(!reasonOk){setFlash("先选这一步的作用，再操作零件。");return false}
    if(!onWheel&&tool!==b.tool){attempt("工具不匹配。"+(hint?"换用"+tool+"。":"请重新选工具。"));return false}
    if(challenge&&!removing&&left-cost[grade]<reserve-cost[0]){
      attempt("升级后余款不够配齐整车，改选标准件。");return false;
    }
    setFlash("");return true;
  }
  function animate(target=1,sequence=bolts){
    const from=current.current;
    const start=performance.now();
    const duration=Math.max(110,(id==="chain"?1000:id==="faceBolts"?1260:j.quick?1580:spinning?760:425)*Math.abs(target-from));
    setWorking(true);
    function frame(now:number){
      const u=Math.min(1,Math.max(0,(now-start)/duration));
      const a=u*u*(3-2*u);
      paint(from+(target-from)*a,true,sequence);
      if(u<1){tick.current=requestAnimationFrame(frame);return}
      tick.current=0;
      if(target>=1)complete();
      else{turn(quick?Math.round(target*100):0);if(sequence.length)fasten(sequence);paint(target,!!target,sequence);setWorking(false)}
    }
    tick.current=requestAnimationFrame(frame);
  }
  function fastener(n:number){
    if(tick.current||drag.current||working||!check())return;
    if(!across(bolts,n,countBolts)){
      attempt("这一颗与上一颗相邻。先操作对角，避免一边先压紧。");
      return;
    }
    const sequence=[...bolts,n];
    animate(sequence.length/countBolts,sequence);
  }
  function adjust(value:number){
    if(working||!check())return;
    turn(value);paint(value/(dial?112:100),true);
  }
  function confirm(value:number){
    if(quick&&value<97){attempt("快拆行程未完成，还需"+quickPhase(value,removing).label+"。");return}
    if(seat&&value<82){attempt("尚未对位，沿箭头把零件推到绿色区域。");return}
    if(dial&&!inBand(id,value)){
      attempt(id==="preload"?"预紧未合适，检查是否有间隙或转向发涩。":"行程不合适，观察绿区再试。");
      return;
    }
    animate();
  }
  function act(){
    if(tick.current||drag.current||working)return;
    if(blocked){select(missing[0].id);return}
    if(onWheel){send();return}
    if(!check())return;
    if(countBolts){setClose(true);setFlash(countBolts===4?"点任意一颗，再点它的对角。":"点选两颗螺栓，逐一操作。");return}
    if(quick&&level<97){animate(step.next/100);return}
    confirm(level);
  }
  function thread(label:Route){
    if(working||!threading)return;
    if(needed!==label){attempt("穿链顺序不对。"+(hint?"下一处是"+needed+"。":"请重新选择。"));return}
    setFlash("");setBuild({...b,route:[...b.route,label]});
  }
  function grab(e:ReactPointer<HTMLButtonElement>){
    if(e.button!==0||tick.current||drag.current||working||blocked||countBolts||!check())return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current={id:e.pointerId,x:e.clientX,y:e.clientY};
    setWorking(true);
  }
  function move(e:ReactPointer<HTMLButtonElement>){
    if(e.pointerId!==drag.current?.id)return;
    const dx=e.clientX-drag.current.x,dy=e.clientY-drag.current.y;
    const [x,y]=board.current?.axis()??[0,-1];
    const d=seat?x*dx+y*dy:Math.max(-dy,dx);
    const p=Math.max(0,Math.min(1,d/88));
    if(precise)turn(Math.round(p*100));
    paint(dial?p/1.12:p,true);
  }
  function release(e:ReactPointer<HTMLButtonElement>){
    if(e.pointerId!==drag.current?.id)return;
    const tapped=Math.hypot(e.clientX-drag.current.x,e.clientY-drag.current.y)<6;
    drag.current=null;
    if(precise&&e.type==="pointerup"){
      setWorking(false);
      if(tapped){setFlash("拖动画面标记或调整滑杆，再确认。");return}
      const v=Math.round(current.current*(dial?112:100));
      turn(v);confirm(v);return;
    }
    animate(e.type==="pointerup"&&(tapped||current.current>.72)?1:0);
  }
  const sections=["全部",...new Set(jobs.map(k=>k.section))];
  const visible=jobs.filter(k=>filter==="全部"||filter===k.section);
  const clickNext=()=>{const next=nextJob(jobs,b);if(next){setFilter("全部");select(next.id)}};
  return <div className="ws" data-mode={mode} data-count={count} data-total={jobs.length} data-busy={working}>
    {createPortal(<div className="ws-overlay" ref={overlay}>
      {calibrated&&part?<div className="ws-adjustment" data-pin="job">
        <button aria-label="减小拆检补偿" onClick={()=>calibrate(offset-part.step)}>−</button>
        <span>{part.gauge} <b>{deviation.toFixed(part.step<1?2:0)} {part.unit}</b></span>
        <button aria-label="增大拆检补偿" onClick={()=>calibrate(offset+part.step)}>+</button>
      </div>:countBolts>0&&permitted?<><div className="ws-tip">{countBolts===4?"对角操作":"逐一操作"} · {bolts.length} / {countBolts}</div>
        {Array.from({length:countBolts},(_,i)=><button key={i} data-pin={"bolt"+i} className={"ws-pin-bolt "+(bolts.includes(i)?"ws-ok":"ws-target")}
          disabled={working||bolts.includes(i)} onClick={()=>fastener(i)} aria-label={"车上螺栓 "+(i+1)}>
          <span>{bolts.includes(i)?"✓":i+1}</span></button>)}</>:
      threading?route.map((label,n)=><button key={label} data-pin={label} type="button"
        className={n<b.route.length?"ws-ok":label===needed&&hint?"ws-target":""}
        disabled={n<b.route.length} onClick={()=>thread(label)}>
        <span>{n<b.route.length?"✓ ":""}{label}</span></button>):
      onWheel?<button data-pin="job" type="button" className="ws-target" onClick={send}><span>
        {reasonOk?mechanic:"判断 · "+title}</span></button>:
      <button data-pin="job" type="button" className={blocked?"ws-block":""}
        onPointerDown={grab} onPointerMove={move} onPointerUp={release} onPointerCancel={release}
        onLostPointerCapture={release} onClick={e=>{if(!e.detail||blocked)act()}}>
        <span>{seat&&permitted&&<i className="ws-direction" ref={arrow}>➜</i>}
          {blocked?status:!reasonOk?"判断 · "+title:(spinning?"⟳ ":"")+(working?"操作中":gesture)+" · "+title.replace(/螺栓 ×\d/,"螺栓")}</span>
      </button>}
    </div>,bike.canvas.parentElement!)}
    {link?<div className="ws-bar"><strong>拆检 · {repairs[link.fault].label}</strong>
      <button disabled={working} onClick={()=>select(target!)}>定位目标</button></div>:
    <div className="ws-modes">{modes.map(m=><button key={m} type="button" aria-pressed={mode===m} disabled={working} onClick={()=>setMode(m)}>{m}</button>)}</div>}
    <div className="ws-line ws-gap">
      <strong>已装 {count} / {jobs.length}</strong>
      <small>{link?"练习车":noSave?"仅本次有效":"已自动保存"}</small>
      <button type="button" title="撤销操作" aria-label="撤销操作" disabled={!history.length||working} onClick={()=>{
        clearStep();setBuild(history[history.length-1]);setHistory(history.slice(0,-1));setFlash("");setFine(false);
      }}><Undo2 size={15}/></button>
      <button type="button" onClick={()=>{
        if(close)board.current?.zoom("");
        save(begin(jobs,mode));setClose(false);setFilter("全部");
      }} disabled={working}><RotateCcw size={14}/>{challenge?"换一箱":"重来"}</button>
    </div>
    <div className="ws-meter"><span style={{transform:"scaleX("+(count/jobs.length)+")"}}/></div>
    <div className="ws-bar"><small>原理判断 · 首次答对 {score.filter(Boolean).length} / {score.length}</small>
      {service&&!link&&<button aria-pressed={guided} disabled={working} onClick={()=>{clearStep();teach(!teaching);setFlash("")}}>分步练习 {teaching?"开":"关"}</button>}</div>
    {hands&&!link&&!onWheel&&stationForPart[id]&&!(id==="cassette"&&single)&&<button className="v5-cta v5-handson" type="button" disabled={working}
      onClick={send}><Wrench/>实操 · {lookup(stationForPart[id]).name}</button>}
    {calibrated&&link?<Calibration link={link} value={offset} change={calibrate}/>:<>
    {challenge&&<div className="ws-budget">
      <strong><CircleDollarSign size={15}/> 余款 {left} / {crate.limit} 点</strong><b>★ {stars} / {crate.maxStars}</b>
      <small>{done?stars===crate.maxStars?"已达本箱最高星级":"试试把升级额度分配给更多小件。":
        "随机赠件 "+crate.free.size+" 组 · 需预留 "+reserve+" 点 · 尽量多装星级件"}</small>
    </div>}
    <div className="ws-line ws-job">
      <strong>{title}</strong>
      <button type="button" disabled={working} onClick={()=>{setClose(!close);if(close)board.current?.zoom("")}}>
        {close?<ZoomOut size={14}/>:<Crosshair size={14}/>}{close?"看整车":"近看"}
      </button>
    </div>
    {challenge&&<div className="ws-line ws-price">
      {removing?"拆下返还 "+cost[b.fitted[id]]+" 点":cost.length===1?"零件箱赠件 · 免费":
        cost.map((v,i)=><button type="button" key={i} disabled={working} aria-pressed={grade===i}
          onClick={()=>{setFine(!!i);setFlash("")}}>{i?"★ 星级":"标准"} · {v} 点</button>)}
    </div>}
    <div className="ws-tools" ref={tray} hidden={onWheel} style={onWheel?{display:"none"}:undefined}>{tools.map((t,i)=>{
      const Icon=icons[i];
      return <button type="button" key={t} disabled={working} aria-pressed={t===b.tool}
        onClick={()=>{setBuild({...b,tool:t});setFlash("")}}><Icon size={16}/>{t}</button>
    })}</div>
    <div className="ws-line ws-hint"><span role="status" className={flash?"ws-error":""}>{flash||status}</span>
      <button type="button" title="操作提示" aria-label="操作提示" aria-pressed={hint}
        onClick={()=>{setHint(!hint);setFlash("")}}><CircleHelp size={15}/></button>
    </div>
    {guided&&!blocked&&!calibrated&&<Decision card={card} answer={answer} select={judge}/>}
    {permitted&&precise&&<Effort seat={seat} quick={quick} removing={removing} id={id} value={level} change={adjust}/>}
    {permitted&&countBolts>0?<div className="ws-bolts">
      {Array.from({length:countBolts},(_,i)=><button key={i} disabled={working||bolts.includes(i)}
        type="button" onClick={()=>fastener(i)} aria-label={"螺栓 "+(i+1)}>{bolts.includes(i)?"✓ ":""}{i+1}</button>)}
    </div>:threading?<div className="ws-route">
      {route.map(label=><button key={label} type="button" onClick={()=>thread(label)}
        aria-pressed={hint&&label===needed} disabled={b.route.includes(label)}>{b.route.includes(label)?"✓ ":""}{label}</button>)}
    </div>:
    <button type="button" className="ws-action" disabled={working} onClick={act}>
      {blocked?"定位 · "+status:onWheel?mechanic:working?"正在"+(quick?step.label:gesture):quick&&reasonOk&&level<97?step.label+" →":precise&&reasonOk?"确认"+gesture:""+gesture+" "+title}
      <span ref={meter}/>
    </button>}
    <div className="ws-line ws-gap"><strong>零件箱</strong>
      <small>失误 {b.errors} 次</small>
      {done&&link?<small>{calibrated?"请带回本单验收":"先拆下目标并重新装回"}</small>:done&&onComplete?<button type="button" disabled={working} onClick={onComplete} className="ws-ride"><Check size={14}/>完成并试骑</button>:
        <button type="button" disabled={done||working} onClick={clickNext}>{done?"已装齐":"下一件 →"}</button>}
    </div>
    <div className="ws-filter">{sections.map(s=><button key={s} type="button" aria-pressed={s===filter} onClick={()=>setFilter(s)}>{s}</button>)}</div>
    <div className="ws-parts">{visible.map(k=>{
      const fitted=installed(b,k.id);
      return <button type="button" data-job={k.id} key={k.id} disabled={working} data-star={b.fitted[k.id]===1}
        aria-pressed={id===k.id} onClick={()=>select(k.id)}>
        {fitted?<Check size={14}/>:blocking(jobs,b,k.id).length?<LockKeyhole size={12}/>:<Circle size={11}/>}
        {k.title}{challenge&&(crate.free.has(k.id)?" · 赠":b.fitted[k.id]?" ★":"")}
      </button>;
    })}</div>
    </>}
    <small className="ws-disclaimer">点车上零件或从箱中选择。拖空白处旋转，滚轮或双指缩放。工坊按组件演示配合，工具与动作仅供模拟。预算点数和星级只用于挑战。</small>
  </div>;
}

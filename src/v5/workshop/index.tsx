import { useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointer } from "react";
import { createPortal } from "react-dom";
import { Check, Circle, CircleDollarSign, CircleHelp, Crosshair, Hand, Hexagon, LockKeyhole, Nut, RotateCcw, Scissors, Undo2, Wrench, ZoomOut } from "lucide-react";
import type { Bike } from "../../v4/integration/Bike";
import { balance, begin, blocking, chainPath, installed, modes, nextJob, readBuild, stock, tools, wheelPack, type Build, type Mode, type Route } from "./assembly";
import { inventory, mount } from "./mount";
import "./workshop.css";
export { applyWorkshop } from "./mount";

type Props={ bike?:Bike|null; onComplete?:()=>void };
type SessionProps={ bike:Bike; inv:ReturnType<typeof inventory>; onComplete?:()=>void };
const icons=[Hand,Hexagon,Wrench,Scissors,Nut,Circle];
const prefix="bikehelper.v5.workshop.";
function modeFor(signature:string){
  try{return modes.find(m=>m===localStorage.getItem(prefix+signature))??modes[0]}
  catch{return modes[0]}
}

export function Workshop({ bike,onComplete }:Props){
  const inv=useMemo(()=>bike?.body&&inventory(bike),[bike,bike?.body]);
  if(!bike||!inv||!inv.jobs.length)return <p>正在清点装车零件…</p>;
  return <Session key={inv.signature} bike={bike} inv={inv} onComplete={onComplete}/>;
}

function Session({ bike,inv,onComplete }:SessionProps){
  const [mode,setMode]=useState<Mode>(()=>modeFor(inv.signature));
  return <Bench key={mode} mode={mode} setMode={setMode} bike={bike} inv={inv} onComplete={onComplete}/>;
}

function Bench({ mode,setMode,bike,inv,onComplete }:SessionProps&{mode:Mode;setMode:(m:Mode)=>void}){
  const {jobs,signature,single}=inv;
  const storage=prefix+signature+"."+mode;
  const [b,setBuild]=useState(()=>readBuild(jobs,mode,storage));
  const [flash,setFlash]=useState("");
  const [noSave,setNoSave]=useState(false);
  const [fine,setFine]=useState(false);
  const [working,setWorking]=useState(false);
  const [close,setClose]=useState(false);
  const [filter,setFilter]=useState("全部");
  const [hint,setHint]=useState(true);
  const [history,setHistory]=useState<Build[]>([]);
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
  const status=blocked?"先"+(removing?"拆下":"装好")+missing[0].title:
    threading?"依次点选要绕过的齿轮":(hint?"使用"+tool+" · ":"")+"点按或向上拖动画面标记";
  const attempt=(msg:string)=>{
    setFlash(msg);
    setBuild({...b,errors:b.errors+1});
  };
  function save(next:Build){
    setHistory(h=>[...h.slice(-49),b]);setBuild(next);
    setFlash("");setFine(false);
  }
  function select(k:string){
    if(tick.current||drag.current||working||!jobs.some(j=>j.id===k))return;
    setBuild({...b,selected:k,route:id===k?b.route:[]});
    tray.current?.scrollIntoView({block:"nearest",inline:"nearest"});
    setFlash("");setFine(false);
  }
  const choose=useRef(select);choose.current=select;
  useLayoutEffect(()=>{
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
    if(close)board.current?.zoom(id);
  },[id,close]);
  function paint(t:number,active=false){
    current.current=t;
    if(meter.current)meter.current.style.transform="scaleX("+t+")";
    board.current?.paint({build:b,job:j,blocked,travel:t,active,pack,
      path:pathEnabled?threading?1-b.route.length/route.length:-1:0});
  }
  useLayoutEffect(()=>{if(!tick.current&&!drag.current)paint(0)});
  function complete(){
    const fitted={...b.fitted};
    if(removing)delete fitted[id];else fitted[id]=challenge?grade:0;
    const next:Build={...b,fitted,route:[]};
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
    save(next);
    setWorking(false);
    current.current=0;
  }
  function check(){
    if(blocked){setFlash(status);return false}
    if(threading){setFlash("先完成穿链，再压合快扣。");return false}
    if(tool!==b.tool){attempt("工具不匹配。"+(hint?"换用"+tool+"。":"请重新选工具。"));return false}
    if(challenge&&!removing&&left-cost[grade]<reserve-cost[0]){
      attempt("升级后余款不够配齐整车，改选标准件。");return false;
    }
    setFlash("");return true;
  }
  function animate(target=1){
    const from=current.current;
    const start=performance.now();
    const duration=Math.max(110,(id==="chain"?1000:id==="faceBolts"?1260:spinning?760:425)*Math.abs(target-from));
    setWorking(true);
    function frame(now:number){
      const u=Math.min(1,Math.max(0,(now-start)/duration));
      const a=u*u*(3-2*u);
      paint(from+(target-from)*a,true);
      if(u<1){tick.current=requestAnimationFrame(frame);return}
      tick.current=0;
      if(target)complete();else{paint(0);setWorking(false)}
    }
    tick.current=requestAnimationFrame(frame);
  }
  function act(){
    if(tick.current||drag.current||working)return;
    if(blocked){select(missing[0].id);return}
    if(check())animate();
  }
  function thread(label:Route){
    if(working||!threading)return;
    if(needed!==label){attempt("穿链顺序不对。"+(hint?"下一处是"+needed+"。":"请重新选择。"));return}
    setFlash("");setBuild({...b,route:[...b.route,label]});
  }
  function grab(e:ReactPointer<HTMLButtonElement>){
    if(e.button!==0||tick.current||drag.current||working||blocked||!check())return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current={id:e.pointerId,x:e.clientX,y:e.clientY};
    setWorking(true);
  }
  function move(e:ReactPointer<HTMLButtonElement>){
    if(e.pointerId!==drag.current?.id)return;
    const d=Math.max(drag.current.y-e.clientY,e.clientX-drag.current.x);
    paint(Math.max(0,Math.min(1,d/88)),true);
  }
  function release(e:ReactPointer<HTMLButtonElement>){
    if(e.pointerId!==drag.current?.id)return;
    const tapped=Math.hypot(e.clientX-drag.current.x,e.clientY-drag.current.y)<6;
    drag.current=null;
    animate(e.type==="pointerup"&&(tapped||current.current>.72)?1:0);
  }
  const sections=["全部",...new Set(jobs.map(k=>k.section))];
  const visible=jobs.filter(k=>filter==="全部"||filter===k.section);
  const clickNext=()=>{const next=nextJob(jobs,b);if(next){setFilter("全部");select(next.id)}};
  return <div className="ws" data-mode={mode} data-count={count} data-total={jobs.length} data-busy={working}>
    {createPortal(<div className="ws-overlay" ref={overlay}>
      {threading?route.map((label,n)=><button key={label} data-pin={label} type="button"
        className={n<b.route.length?"ws-ok":label===needed&&hint?"ws-target":""}
        disabled={n<b.route.length} onClick={()=>thread(label)}>
        <span>{n<b.route.length?"✓ ":""}{label}</span></button>):
      <button data-pin="job" type="button" className={blocked?"ws-block":""}
        onPointerDown={grab} onPointerMove={move} onPointerUp={release} onPointerCancel={release}
        onLostPointerCapture={release} onClick={e=>{if(!e.detail||blocked)act()}}>
        <span>{blocked?status:(spinning?"⟳ ":"")+(working?"操作中":gesture)+" · "+title.replace(/螺栓 ×\d/,"螺栓")}</span>
      </button>}
    </div>,bike.canvas.parentElement!)}
    <div className="ws-modes">{modes.map(m=><button key={m} type="button" aria-pressed={mode===m} disabled={working} onClick={()=>setMode(m)}>{m}</button>)}</div>
    <div className="ws-line ws-gap">
      <strong>已装 {count} / {jobs.length}</strong>
      <small>{noSave?"仅本次有效":"已自动保存"}</small>
      <button type="button" title="撤销操作" aria-label="撤销操作" disabled={!history.length||working} onClick={()=>{
        setBuild(history[history.length-1]);setHistory(history.slice(0,-1));setFlash("");setFine(false);
      }}><Undo2 size={15}/></button>
      <button type="button" onClick={()=>{
        if(close)board.current?.zoom("");
        save(begin(jobs,mode));setClose(false);setFilter("全部");
      }} disabled={working}><RotateCcw size={14}/>{challenge?"换一箱":"重来"}</button>
    </div>
    <div className="ws-meter"><span style={{transform:"scaleX("+(count/jobs.length)+")"}}/></div>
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
    <div className="ws-tools" ref={tray}>{tools.map((t,i)=>{
      const Icon=icons[i];
      return <button type="button" key={t} disabled={working} aria-pressed={t===b.tool}
        onClick={()=>{setBuild({...b,tool:t});setFlash("")}}><Icon size={16}/>{t}</button>
    })}</div>
    <div className="ws-line ws-hint"><span role="status" className={flash?"ws-error":""}>{flash||status}</span>
      <button type="button" title="操作提示" aria-label="操作提示" aria-pressed={hint}
        onClick={()=>{setHint(!hint);setFlash("")}}><CircleHelp size={15}/></button>
    </div>
    {threading?<div className="ws-route">
      {route.map(label=><button key={label} type="button" onClick={()=>thread(label)}
        aria-pressed={hint&&label===needed} disabled={b.route.includes(label)}>{b.route.includes(label)?"✓ ":""}{label}</button>)}
    </div>:
    <button type="button" className="ws-action" disabled={working} onClick={act}>
      {blocked?"定位 · "+status:working?"正在"+gesture:gesture+" "+title}
      <span ref={meter}/>
    </button>}
    <div className="ws-line ws-gap"><strong>零件箱</strong>
      <small>失误 {b.errors} 次</small>
      {done&&onComplete?<button type="button" disabled={working} onClick={onComplete} className="ws-ride"><Check size={14}/>完成并试骑</button>:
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
    <small className="ws-disclaimer">点车上零件或从箱中选择。拖空白处旋转，滚轮或双指缩放。工坊按组件演示配合，工具与动作仅供模拟。预算点数和星级只用于挑战。</small>
  </div>;
}

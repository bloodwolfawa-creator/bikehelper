import {useLayoutEffect,useRef,useState,type ReactNode} from "react";
import {ArrowLeft,ArrowRight,Bike,BookOpen,Box,ChevronRight,HeartPulse,Layers,Pause,Play,RotateCcw,Search,SlidersHorizontal,X} from "lucide-react";
import {systemNames} from "../../../data/catalog";
import {observeU2} from "./layout";
import type {Sheet,ShellProps} from "./contract";
import "./u2.css";
export * from "./contract";
export * from "./layout";

function Brand(){
  return <div className="u2-brand"><Bike aria-hidden/>BikeHelper</div>
}
function Aid({open}:{open:()=>void}){
  return <button className="u2-aid" onClick={open}><HeartPulse aria-hidden/>急救</button>
}
function Finder({parts,selected,pick}:{parts:ShellProps["parts"];selected:string;pick:(id:string)=>void}){
  const [q,query]=useState("");
  const [system,filter]=useState("");
  const term=q.trim().toLowerCase();
  const visible=parts.filter(p=>(!system||p.systemId===system)&&
    (p.nameZh+" "+p.nameEn).toLowerCase().includes(term));
  return <div className="u2-results">
    <input type="search" placeholder="输入名称，如后拨" aria-label="搜索零件" value={q}
      onChange={e=>query(e.target.value)} onKeyDown={e=>{
        if(e.key==="Enter"&&!e.nativeEvent.isComposing&&visible.length===1){e.preventDefault();pick(visible[0].partId);}
      }}/>
    <div className="u2-line"><select value={system} aria-label="按系统筛选" onChange={e=>filter(e.target.value)}>
      <option value="">全部系统</option>
      {[...new Set(parts.map(p=>p.systemId))].map(id=><option key={id} value={id}>{systemNames[id]}</option>)}
    </select><span role="status">{visible.length} 个零件</span></div>
    {!visible.length&&<><p>{parts.length?"没找到匹配的零件，试试更短的名称。":"当前配置暂无可选零件。"}</p>
      {parts.length>0&&<button onClick={()=>{query("");filter("")}}>清除筛选</button>}</>}
    {visible.map(p=><button key={p.partId} aria-pressed={selected===p.partId} onClick={()=>pick(p.partId)}>
      <span>{p.nameZh}</span><small>{systemNames[p.systemId]}</small></button>)}
  </div>
}
export function U2Shell(p:ShellProps){
  const {send,progress,playing,backwards,context,level,onLayout}=p;
  const [sheet,show]=useState<Sheet|undefined>(p.initialSheet);
  const stage=useRef<HTMLDivElement>(null);
  const panel=useRef<HTMLDivElement>(null);
  const triggers=useRef<HTMLDivElement>(null);
  const primary=useRef<HTMLButtonElement>(null);
  const previous=useRef<Sheet>(undefined);
  const part=p.parts.find(x=>x.partId===p.selected);
  const local=!!p.selected||level!=="assembly";
  const waiting=p.loading||!!p.error;
  const reverse=progress>=1||(progress>0&&backwards);
  const subject=local?(level==="part"?"单件":"局部"):"整车";
  const label=playing?"暂停":progress>0&&progress<1?(reverse?"继续合拢":"继续分解"):(reverse?"合拢":"分解")+subject;
  useLayoutEffect(()=>{
    if(onLayout)return observeU2(stage.current!,onLayout);
  },[onLayout]);
  useLayoutEffect(()=>{
    if(sheet){
      panel.current!.scrollTop=0;
      panel.current!.querySelector<HTMLElement>(sheet==="find"?"input":"button")?.focus();
    }else if(previous.current){
      triggers.current?.querySelector<HTMLElement>('[data-sheet="'+previous.current+'"]')?.focus({preventScroll:true});
    }
    previous.current=sheet;
  },[sheet]);
  function toggle(next:Sheet){
    if(next!==sheet&&playing)send({type:"pause"});
    show(sheet===next?undefined:next);
  }
  function back(){
    if(context)send({type:"resume"});
    else {send({type:"whole"});primary.current?.focus()}
  }
  return <div className="u2 u2-bike" onKeyDown={e=>{
    if(e.key!=="Escape"||e.defaultPrevented||e.nativeEvent.isComposing)return;
    if(sheet){e.preventDefault();show(undefined)}
    else if(context||local)back();
  }}>
    <div className="u2-nav" ref={triggers}>
      <Brand/>
      <button className="u2-back" onClick={()=>send({type:"home"})}><ArrowLeft/>工作台</button>
      {(["find","tools"] as const).map(key=><button key={key} data-sheet={key}
        aria-expanded={key===sheet} disabled={!!waiting} onClick={()=>toggle(key)}>
        {key==="find"?<><Search/>找零件</>:<><SlidersHorizontal/>工具</>}
      </button>)}
      <Aid open={()=>send({type:"aid"})}/>
    </div>
    <div className="u2-meta">
      <div><div className="u2-path">{context?context.name+" · 第 "+context.step+" / "+context.total+" 步":"三维整车"}
        {local&&"  /  "+(level==="part"?"单件":"局部")}</div>
        <h1 aria-live="polite">{part?.nameZh||(p.selected?"零件已不可用":local?"局部结构":"山地车")}</h1>
      </div>
      <div className="u2-notice" role="status">{p.notice}</div>
    </div>
    <div className="u2-space" data-panel={!!sheet}>
      <div className="u2-stage" ref={stage} data-u2-stage>{p.canvas}</div>
      {sheet&&<div ref={panel} role="region" aria-label={sheet==="find"?"零件目录":"更多工具"} className="u2-sheet" key={sheet}>
        <div className="u2-line"><strong>{sheet==="find"?"找零件":"视角与工具"}</strong>
          <button aria-label="关闭面板" onClick={()=>show(undefined)}><X/></button></div>
        {sheet==="find"?<Finder parts={p.parts} selected={p.selected} pick={id=>{
          show(undefined);send({type:"pick",id});
        }}/>:<div onClick={e=>{
          const button=(e.target as Element).closest("button");
          if(button?.hasAttribute("data-u2-pick"))show(undefined);
        }}>{p.tools}</div>}
      </div>}
    </div>
    <div className="u2-dock">
      {waiting?<div className="u2-line"><span role={p.error?"alert":"status"}>{p.error||"正在装入整车…"}</span>
        {p.error&&<button onClick={()=>send({type:"retry"})}>重试</button>}
        {context&&<button onClick={back}>返回第 {context.step} 步</button>}</div>:<>
        {(local||context)&&<div className="u2-detail">
          <button className="u2-return" onClick={back}><ArrowLeft/>{context?"返回第 "+context.step+" 步":"返回整车"}</button>
          {part&&<button aria-pressed={level==="part"} onClick={()=>send({type:"level",level:level==="part"?"local":"part"})}>
            {level==="part"?"查看局部":"近看单件"}</button>}
          {!context&&p.guideAvailable&&<button onClick={()=>send({type:"guide"})}>后拨指南</button>}
          {context&&local&&<button onClick={()=>send({type:"whole"})}>返回整车</button>}
        </div>}
        <div className="u2-tip">{p.unavailable?<span role="alert">{p.unavailable}</span>:local?p.explanation:
          playing?"随时暂停，或拖动进度条停看。":"点零件看局部，拖动画面旋转，滚轮或双指缩放。"}</div>
        <div className="u2-controls">
          <button className="u2-primary" ref={primary} onClick={()=>send(playing?{type:"pause"}:{type:"play",backwards:reverse})}>
            {playing?<Pause/>:reverse?<RotateCcw/>:progress?<Play/>:<Layers/>}{label}</button>
          <label className="u2-track">
            <input type="range" min={0} max={100} step={1} aria-label="分解进度" aria-valuetext={Math.round(progress*100)+"%"} value={Math.round(progress*100)}
              onPointerDown={()=>send({type:"pause"})}
              onChange={e=>send({type:"seek",progress:Number(e.target.value)/100})}/>
            <output>{Math.round(progress*100)}%</output>
          </label>
          {progress>0&&progress<1&&<button onClick={()=>send({type:"play",backwards:!backwards})}>反向</button>}
          {progress>0&&<button onClick={()=>send({type:"reset"})}>一键合拢</button>}
          <button onClick={()=>send({type:"view"})}><RotateCcw/>{p.manual?"自动取景":"复位视角"}</button>
        </div>
      </>}
    </div>
  </div>
}

export function U2Home({open,more,resume,notice}:{open:(to:"bike"|"find"|"guide"|"aid")=>void;more:ReactNode;resume?:number;notice?:ReactNode}){
  return <div className="u2 u2-page">
    <div className="u2-nav"><Brand/><span>工作台</span><Aid open={()=>open("aid")}/></div>
    <div className="u2-inner">
      <h1>想先看哪里？</h1>
      <button className="u2-hero" onClick={()=>open("bike")}><Box/><span><b>看整车拆解</b>
        <small>旋转山地车，逐层分解，看看零件如何配合。</small></span><ArrowRight/></button>
      <button className="u2-choice" onClick={()=>open("find")}><Search/><span><b>找零件</b>
        <small>搜索名称，直接看安装位置</small></span><ChevronRight/></button>
      <button className="u2-choice" onClick={()=>open("guide")}><BookOpen/><span><b>{resume?"继续后拨指南":"跟着指南调后拨"}</b>
        <small>{resume?"回到第 "+resume+" 步":"六步调校 · 可在整车上查看后拨"}</small></span><ChevronRight/></button>
      {notice}
      <details><summary>更多功能与设置</summary><div className="u2-other">{more}</div></details>
    </div>
  </div>
}

export interface GuideProps {
  name:string; step:number; total:number; title:string;
  safety:ReactNode; content:ReactNode; readings:ReactNode; warning?:ReactNode; controls:ReactNode;
  reason?:string; fromBike?:boolean;
  open:(action:"home"|"aid"|"previous"|"next"|"model"|"return"|"finish")=>void;
}
export function U2Guide(g:GuideProps){
  const {open,step,total}=g;
  const title=useRef<HTMLHeadingElement>(null);
  useLayoutEffect(()=>{window.scrollTo(0,0);title.current?.focus({preventScroll:true})},[step]);
  return <div className="u2 u2-page">
    <div className="u2-nav"><Brand/><button className="u2-back" onClick={()=>open("home")}><ArrowLeft/>工作台</button>
      <Aid open={()=>open("aid")}/></div>
    <div className="u2-inner">
      <div className="u2-path">{g.name} · 第 {step} / {total} 步</div>
      <progress aria-label="指南进度" max={total} value={step}/>
      <h1 tabIndex={-1} ref={title}>{g.title}</h1>
      <div className="u2-warn">{g.safety}</div>
      <div className="u2-copy">{g.content}</div>
      <div className="u2-live" aria-live="polite">{g.readings}</div>
      {g.warning&&<div role="alert" className="u2-warn">{g.warning}</div>}
      <div className="u2-steps">
        {g.fromBike?<button onClick={()=>open("return")}><ArrowLeft/>返回整车</button>:
          <button disabled={!!g.reason} onClick={()=>open("model")}><Box/>在整车上看后拨</button>}
        {step>1&&<button onClick={()=>open("previous")}>上一步</button>}
        <button className="u2-primary" onClick={()=>open(step===total?"finish":"next")}>
          {step===total?"完成指南":"下一步"}<ArrowRight/></button>
      </div>
      {g.reason&&<p role="status">{g.reason}</p>}
      <details><summary>调校工具与参数</summary>{g.controls}</details>
    </div>
  </div>
}
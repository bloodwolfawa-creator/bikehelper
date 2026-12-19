import {useLayoutEffect,useRef,useState,type ReactNode} from "react";
import {ArrowLeft,ArrowRight,Bike,BookOpen,Box,ChevronRight,HeartPulse,Layers,Pause,Play,RotateCcw,Search,SlidersHorizontal,Grid2X2,Wrench,Settings2,X} from "lucide-react";
import {systemNames} from "../../../data/catalog";
import {destinations,observeU3,type Panel,type U3Props} from "./contract";
import "../u2/u2.css";
import "./u3.css";
export * from "./contract";

const main=[
 ["find","找零件",Search],["guide","指南",BookOpen],["tools","工具",SlidersHorizontal],
 ["more","更多",Grid2X2],["aid","急救",HeartPulse]
] as const;
function owner(id:Panel){
 if(id==="repair"||id==="rear")return "guide";
 if(id==="slots"||id==="explore"||id==="inspect"||id==="principle"||id==="utilities")return "more";
 return id;
}
function Menu({p}:{p:U3Props}){
 const {nav}=p;
 const guide=nav.panel==="guide";
 function item(to:Panel,hint:string,icon:ReactNode){
   return <button className="u3-link" data-to={to} onClick={()=>nav.open(to)} disabled={to==="rear"&&!!nav.reason}>
     {icon}<span><b>{p.road&&to==="slots"?"公路车配置":destinations[to]}</b><small>{hint}</small></span><ChevronRight/>
   </button>
 }
 return guide?<>{item("rear",nav.reason||nav.resume||"六步调校 · 可定位到整车",<Settings2/>)}
    {item("repair","故障排查、维修与保养指南",<Wrench/>)}</>:<>
    {item("slots",p.road?"换飞轮、轮圈、轮胎和弯把":"查看配置与更换配件",<Settings2/>)}
    {nav.tune&&<button className="u3-link" data-to="tuning" onClick={nav.tune}><Wrench/><span><b>调校台</b><small>拖动零件，试刹车、换挡与调圈</small></span><ChevronRight/></button>}
    {item("explore","零件知识、英文术语与调校台",<Box/>)}
    {item("inspect","按清单检查车辆",<Bike/>)}
    {item("principle","查看机械原理",<BookOpen/>)}
    {item("utilities","胎压、齿比、座高与我的爱车",<Wrench/>)}
    {nav.settings}
  </>
}
function Finder({parts,selected,pick}:{parts:U3Props["parts"];selected:string;pick:(id:string)=>void}){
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
export function U3Shell(p:U3Props){
  const {send,progress,playing,backwards,context,level,onLayout}=p;
  const {nav}=p;
  const sheet=nav.panel;
  const full=!!sheet&&!(["find","guide","tools","more"] as Panel[]).includes(sheet);
  const stage=useRef<HTMLDivElement>(null);
  const panel=useRef<HTMLDivElement>(null);
  const triggers=useRef<HTMLElement>(null);
  const primary=useRef<HTMLButtonElement>(null);
  const previous=useRef<Panel|null>(null);
  const restore=useRef<HTMLElement|null>(null);
  const part=p.parts.find(x=>x.partId===p.selected);
  const local=!!p.selected||level!=="assembly";
  const waiting=p.loading||!!p.error;
  const reverse=progress>=1||(progress>0&&backwards);
  const subject=local?(level==="part"?"单件":"局部"):"整车";
  const label=playing?"暂停":progress>0&&progress<1?(reverse?"继续合拢":"继续分解"):(reverse?"合拢":"分解")+subject;
  useLayoutEffect(()=>{
    if(onLayout)return observeU3(stage.current!,onLayout);
  },[onLayout]);
  useLayoutEffect(()=>{
    if(sheet){
      const el=panel.current!;
      el.scrollTop=0;
      // Emergency aid temporarily covers the current panel. Keep its original opener.
      const active=document.activeElement;
      if(active instanceof HTMLElement && (!previous.current || (sheet!=="aid" && active.dataset.sheet===owner(sheet))))
        restore.current=active;
      const target=sheet==="find"?"input":".u3-close";
      el.querySelector<HTMLElement>(target)?.focus({preventScroll:true});
    }else if(previous.current){
      const original=restore.current;
      const trigger=triggers.current?.querySelector<HTMLElement>('[data-sheet="'+owner(previous.current)+'"]');
      const back=original?.isConnected&&original.closest(".u2-detail,.u3-top")?original:trigger;
      back?.focus({preventScroll:true});
      restore.current=null;
    }
    previous.current=sheet;
  },[sheet]);
  function open(next:Panel){
    if(next===sheet)return nav.close();
    if(playing)send({type:"pause"});
    nav.open(next);
  }
  function back(){
    if(context||p.returnLabel)send({type:"resume"});
    else {send({type:"whole"});primary.current?.focus()}
  }
  // A click on a canvas can leave focus on body. Handle Escape in that case too.
  useLayoutEffect(()=>{
    function dismiss(e:KeyboardEvent){
      if(e.key!=="Escape"||e.defaultPrevented||e.isComposing||document.querySelector("dialog[open]"))return;
      if(sheet){e.preventDefault();nav.close()}
      else if(context||local){e.preventDefault();back()}
    }
    window.addEventListener("keydown",dismiss);
    return ()=>window.removeEventListener("keydown",dismiss);
  });
  return <div className="u2 u2-bike u3" data-full={full} data-active={sheet||"bike"}>
    <nav aria-label="整车功能" className="u2-nav u3-top" ref={triggers}>
      <button className="iv-lab-link" disabled={!!sheet||!!waiting} onClick={()=>window.dispatchEvent(new Event("bike-lab"))}><Bike aria-hidden/>试验场</button>
      {main.map(([key,label,Icon])=><button key={key} data-sheet={key} className={key==="aid"?"u2-aid":undefined}
        aria-expanded={!!sheet&&owner(sheet)===key} disabled={!!waiting&&(key==="tools"||key==="find")}
        onClick={()=>open(key)}><Icon aria-hidden/>{label}</button>)}
    </nav>
    <div className="u2-meta">
      <div><div className="u2-path">{context?context.name+" · 第 "+context.step+" / "+context.total+" 步":"三维整车"}
        {local&&"  /  "+(level==="part"?"单件":"局部")}</div>
        {!local&&p.switchBike?<div role="group" className="iv-bikes" aria-label="车型">
          {["山地车","公路车"].map((name,i)=><button key={name} aria-pressed={!!p.road===!!i}
            disabled={!!p.loading||p.switchLocked} onClick={()=>{if(!!p.road!==!!i)p.switchBike?.()}}>{name}</button>)}
        </div>:<h1 aria-live="polite">{part?.nameZh||(p.selected?"零件已不可用":local?"局部结构":p.road?"公路车":"山地车")}</h1>}{!local&&p.profile&&<span className="iv-model">{p.profile}</span>}
      </div>
      <div className="u2-notice" role="status">{p.notice}</div>
    </div>
    <div className="u2-space" data-panel={!!sheet}>
      <div className="u2-stage" ref={stage} data-u2-stage>{p.canvas}{!sheet&&!waiting&&p.quick}</div>
      {sheet&&<div ref={panel} role="region" aria-label={destinations[sheet]} className="u2-sheet" key={sheet}>
        <div className="u2-line u3-heading"><strong>{destinations[sheet]}</strong>
          <button className="u3-close" aria-label="关闭面板" onClick={nav.close}><X/>{full&&"关闭"}</button></div>
        {sheet==="find"?<Finder parts={p.parts} selected={p.selected} pick={id=>{
          send({type:"pick",id});nav.close();
        }}/>:sheet==="tools"?<div onClick={e=>{
          if((e.target as Element).closest("button[data-u2-pick],button[data-u3-pick]"))nav.close();
        }}>{p.tools}</div>:sheet==="guide"||sheet==="more"?<Menu p={p}/>:nav.content}
      </div>}
    </div>
    <div className="u2-dock">
      {waiting?<div className="u2-line"><span role={p.error?"alert":"status"}>{p.error||"正在装入整车…"}</span>
        {p.error&&<button onClick={()=>send({type:"retry"})}>重试</button>}
        {p.returnLabel?<button onClick={back}>{p.returnLabel}</button>:context&&<button onClick={back}>返回第 {context.step} 步</button>}</div>:<>
        {(local||context||p.returnLabel)&&<div className="u2-detail">
          <button className="u2-return" onClick={back}><ArrowLeft/>{p.returnLabel??(context?"返回第 "+context.step+" 步":"返回整车")}</button>
          {part&&<button aria-pressed={level==="part"} onClick={()=>send({type:"level",level:level==="part"?"local":"part"})}>
            {level==="part"?"查看局部":"近看单件"}</button>}
          {!context&&!p.returnLabel&&p.guideAvailable&&<button onClick={()=>open("rear")}>后拨指南</button>}
          {context&&local&&<button onClick={()=>send({type:"whole"})}>返回整车</button>}
        </div>}
        <div className="u2-tip">{p.unavailable?<span role="alert">{p.unavailable}</span>:local?p.explanation:
          (p.road||p.shifting||playing||progress>0)?p.explanation:"点零件看局部，拖动旋转。打开「工具」可踩踏、配色和换件。"}</div>
        <div className="u2-controls">
          <button disabled={p.shifting} className="u2-primary" ref={primary} onClick={()=>send(playing?{type:"pause"}:{type:"play",backwards:reverse})}>
            {playing?<Pause/>:reverse?<RotateCcw/>:progress?<Play/>:<Layers/>}{label}</button>
          <label className="u2-track">
            <input disabled={p.shifting} type="range" min={0} max={100} step={1} aria-label="分解进度" aria-valuetext={Math.round(progress*100)+"%"} value={Math.round(progress*100)}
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

export interface GuideProps {
  name:string; step:number; total:number; title:string;
  safety:ReactNode; content:ReactNode; readings:ReactNode; warning?:ReactNode; controls:ReactNode;
  reason?:string; fromBike?:boolean;
  open:(action:"home"|"aid"|"previous"|"next"|"model"|"return"|"finish")=>void;
}
export function U3Guide(g:GuideProps){
  const {open,step,total}=g;
  const title=useRef<HTMLHeadingElement>(null);
  useLayoutEffect(()=>{title.current?.closest(".u2-sheet")?.scrollTo(0,0);title.current?.focus({preventScroll:true})},[step]);
  return <div className="u3-guide">
    <div className="u2-inner">
      <div className="u2-path">第 {step} / {total} 步</div>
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

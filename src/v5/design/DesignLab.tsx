import {useRef,useState,useLayoutEffect,useReducer} from "react";
import {createPortal} from "react-dom";
import {ArrowLeft,CheckCircle2,ChevronRight,FastForward,Focus,FolderOpen,Layers,Microscope,Pause,PenTool,Play,Redo2,Rotate3D,Ruler,StepForward,Undo2,X} from "lucide-react";
import {Studio,type Visit,type Mode} from "./studio";
import {StudioView} from "./view";
import {CheckList,Geometry,Gears,Internals,Library,RoadPanel,type Panel} from "./controls";
import {fields} from "./geometry";
import {handles} from "./projection";
import "./design.css";
import {Workbench} from "../sandbox/Workbench";

const names:Record<Mode,string>={free:"自由维修",design:"自由设计",inside:"零件内部",ride:"设计试骑"};
function Brake({s,front}:{s:Studio;front?:boolean}){
  const key=front?"front":"rear";
  const pull=(v:number)=>{if(!s.trial)return;s.trial.s[key]=v;s.change()};
  return <button className="ds-brake" aria-pressed={!!s.trial?.s[key]} onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);pull(.76)}}
    onLostPointerCapture={()=>pull(0)} onPointerUp={()=>pull(0)} onPointerCancel={()=>pull(0)}
    onKeyDown={e=>{if(e.key===" "||e.key==="Enter")pull(.76)}} onKeyUp={()=>pull(0)} onBlur={()=>pull(0)}>
    {front?"前刹":"后刹"}</button>;
}
function PlayBar({s}:Panel){
  const inside=s.mode==="inside",active=inside?s.active:s.riding?s.trial?.rolling:s.spinning;
  const name=inside?active?"暂停剖视":"播放剖视":s.riding?active?"暂停试骑":"开始试骑":active?"停止踩踏":"踩踏";
  return <div className="ds-motion">
    <button className="ds-run" aria-label={name} title={name} aria-pressed={active} onClick={()=>s.toggle()}>
      {active?<Pause/>:<Play/>}<span>{active?"暂停":inside?(s.rate<1?"慢放":"播放"):s.riding?"试骑":"踩踏"}</span></button>
    {inside?<><button title="单步前进 10 毫秒" aria-label="剖视单步" onClick={()=>{s.active=false;s.clock+=.01;s.change()}}><StepForward/></button>
      <input aria-label="剖视时间" type="range" value={Math.round((s.clock%12)*1000)} min={0} max={11999} step={1}
        onChange={e=>{s.active=false;s.clock=e.target.valueAsNumber*.001;s.change()}}/>
      <select aria-label="剖视速度" value={s.rate} onChange={e=>{s.rate=+e.target.value;s.change()}}>
        {[.01,.05,.1,.25,.5,1,2].map(v=><option value={v} key={v}>{v}×</option>)}
      </select>
    </>:<>
      <Gears s={s}/>
      {s.riding?<><Brake s={s} front/><Brake s={s}/></>:<button aria-pressed={s.compare} onClick={()=>{s.compare=!s.compare;s.change()}}>
        <Layers/>叠原图</button>}
    </>}
  </div>;
}

export function DesignLab({s}:Panel){
  const [,render]=useReducer(v=>v+1,0);
  const view=useRef<StudioView|undefined>(undefined);
  const node=useRef<HTMLDivElement>(null);
  const [library,open]=useState(false);
  const {mode,b}=s,free=mode==="free",edit=mode==="design",inside=mode==="inside";
  const panel=b.canvas.parentElement!.parentElement!;
  const family=b.config.plan!.family;
  useLayoutEffect(()=>{
    const el=node.current!;
    const read=()=>render();
    s.change=()=>{read();s.paint()};
    el.addEventListener("readings",read);
    const stage=view.current=new StudioView(s,el);
    const test=new URLSearchParams(location.search).has("test");
    if(test)Object.assign(window,{studio:s,studioStage:stage});
    const blur=()=>{
      if(s.trial){s.trial.s.front=s.trial.s.rear=0;s.trial.rolling=false}
      s.bench?.cancel();s.active=s.spinning=s.spring=false;s.checkpoint();s.change();
    };
    const save=()=>s.checkpoint();
    window.addEventListener("blur",blur);window.addEventListener("pagehide",save);
    return ()=>{
      if(test){Reflect.deleteProperty(window,"studio");Reflect.deleteProperty(window,"studioStage")}
      save();window.removeEventListener("pagehide",save);
      s.change=()=>{};window.removeEventListener("blur",blur);el.removeEventListener("readings",read);stage.dispose();
    };
  },[s]);
  useLayoutEffect(()=>{open(false);s.paint()},[mode,s]);
  useLayoutEffect(()=>{view.current?.alignLabels()});
  useLayoutEffect(()=>{
    const action=(e:KeyboardEvent)=>{
      if(e.defaultPrevented||document.querySelector("dialog[open]"))return;
      if(s.bench?.exploded){
        const atlas=s.bench.exploded;
        if(e.key==="Escape")atlas.back();
        if((e.target as HTMLElement).matches("input,select"))return;
        if(e.code==="Space"&&!(e.target as HTMLElement).closest("button")){e.preventDefault();s.toggle()}
        if(e.key==="ArrowRight"||e.key==="ArrowLeft")atlas.more(e.key==="ArrowLeft"?-1:1);
        return;
      }
      if(e.key==="Escape"){
        if(free&&s.bench){
          if(s.bench.layer)s.bench.toggle();
          else s.bench.resetSelection();
        }else if(library)open(false);else s.back();
        return;
      }
      if((e.target as HTMLElement)?.matches("input,select,textarea,[contenteditable]"))return;
      if(free&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="z"){e.preventDefault();s.bench!.undo(e.shiftKey)}
      else if(edit&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="z"){e.preventDefault();s.undo(!e.shiftKey)}
      else if(e.code==="Space"&&!(e.target as HTMLElement)?.closest("button")&&!e.repeat){e.preventDefault();s.toggle()}
    };
    window.addEventListener("keydown",action);return ()=>window.removeEventListener("keydown",action);
  });
  const f=s.trial?.f;
  return <>
    <div className={"ds-stage ds-"+mode}>
      <div ref={node} className="ds-canvas" role="group" aria-label={names[mode]+"三维模型"}/>
      {free?<Workbench b={s.bench!}/>:<>
      <div className="ds-corner">
        <b>{inside?s.cutName(s.cut):s.riding?(f!.v*3.6).toFixed(1)+" km/h":family}</b>
        <span>{inside?s.info.state+" · "+s.clock.toFixed(3)+" s":s.riding?f!.slipping?"传动打滑":f!.skid?"车轮抱死":
          f!.x.toFixed(1)+" m · "+f!.rpm.toFixed(0)+" rpm":s.drawing.wheelbase+" mm · "+s.drawing.ring+" × "+s.drawing.cogs.length+" 速"}</span>
      </div>
      <div className="ds-cam">
        {edit&&<button aria-pressed={s.dims} aria-label="尺寸控制点" title="尺寸控制点" onClick={()=>{s.dims=!s.dims;s.change()}}><Ruler/></button>}
        <button aria-label="正侧视图" title="正侧视图" onClick={()=>s.camera("side")}>侧</button>
        {edit&&<button aria-label="局部放大" title="局部放大" onClick={()=>s.camera("detail")}><Focus/></button>}
        {s.riding&&<button aria-label="跟随设计车" onClick={()=>s.camera("follow")}><FastForward/></button>}
        <button aria-label="翻面" title="翻面" onClick={()=>s.camera("reverse")}><Rotate3D/></button>
        <button aria-label="全景复位" title="全景复位" onClick={()=>s.camera("whole")}>全</button>
      </div>
      <div className="ds-markers" key={mode} hidden={inside?!s.labels:!edit||!s.dims}>
        {edit&&handles(s).map(h=><button data-dimension={h.key} key={h.key} aria-label={"拖动"+h.name}
          onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);view.current?.begin(e.nativeEvent,h);e.preventDefault()}}
          onKeyDown={e=>{
            const a=["ArrowUp","ArrowRight"].includes(e.key)?1:["ArrowDown","ArrowLeft"].includes(e.key)?-1:0;
            if(a){e.preventDefault();s.set(h.key,s.drawing[h.key]+a*fields[h.key][3])}
          }}
          aria-pressed={h.key===s.current}>
          <b>{h.name}</b><span>{s.drawing[h.key]}{fields[h.key][4]==="°"?"°":""}</span></button>)}
        {edit&&s.review.issues.length>0&&<button data-error aria-label="定位干涉" onClick={()=>s.select(s.review.issues[0].zone)}>!</button>}
      </div>
      <PlayBar s={s}/>
      </>}
    </div>
    {!free&&createPortal(<aside className="gb-side gb-panel ds-panel" aria-label={names[mode]}>
      <header><button aria-label="上一级" onClick={()=>{if(library)open(false);else s.back()}}><ArrowLeft/></button>
        <b>{library?"设计方案":names[mode]}</b>
        {edit&&!library&&<>
          <button title="撤销" aria-label="撤销设计" disabled={!s.history.length} onClick={()=>s.undo()}><Undo2/></button>
          <button title="重做" aria-label="重做设计" disabled={!s.future.length} onClick={()=>s.undo(false)}><Redo2/></button>
          <button title="设计方案" aria-label="设计方案" onClick={()=>open(true)}><FolderOpen/></button></>}
        {s.bench?<button aria-label="回到自由维修" title="回到自由维修" onClick={()=>s.go("free")}><X/></button>:
          <button aria-label="返回整车工作台" title="返回整车工作台" onClick={()=>s.close()}><X/></button>}
      </header>
      {library?<div className="gb-scroll"><Library s={s}/></div>:edit?<Geometry s={s}/>:inside?<Internals s={s}/>:<RoadPanel s={s}/>}
      {!s.written&&<small role="status">存储不可用 · 本次设计尚未持久化</small>}
      {edit&&<CheckList s={s}/>}
      <footer>
        {edit&&!s.bench&&!s.review.issues.length&&<small><CheckCircle2/>几何通过</small>}
        {s.bench&&<button onClick={()=>s.go("free")}>自由维修</button>}
        {!edit&&<button onClick={()=>s.go("design")}><PenTool/>自由设计</button>}
        {!inside&&<button onClick={()=>s.go("inside")}><Microscope/>零件内部</button>}
        {!s.riding&&<button className="v5-cta" disabled={!s.review.closed} onClick={()=>s.go("ride")}>
          {s.review.closed?"试骑设计":"存在干涉"}<ChevronRight/></button>}
      </footer>
    </aside>,panel)}
  </>;
}

export type Open=(visit:Visit)=>void;

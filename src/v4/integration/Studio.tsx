import { useEffect, useState, type ReactNode } from "react";
import { Volume2,VolumeX,Vibrate,ArrowLeftRight, BookOpen, Eye, Focus, Gauge, Maximize, Minimize, Palette, RotateCcw, Tags } from "lucide-react";
import { SwappableSlotRegistry as slots, AssemblyResolver, defaultSelection } from "../../data/assembly";
import { mechanicalGuides, mechanicalSymptoms } from "../../data/knowledge";
import { SymptomCauseList } from "../../ui/guidePlayer/SymptomCauseList";
import { guideRequirements, resolvePartIds } from "../../ui/guidePlayer/guideStepEngine";
import knowledge from "../../data/parts-knowledge.json";
import mapping from "../k0/knowledge/h1-part-knowledge-map.json";
import { L2SubsystemRegistry } from "../../engine/subsystems";
import { canSound,canVibrate,feedback,setFeedback,stopFeedback } from "../../ui/benchFeedback";
import { isRoad,roadPart,roadEquipment,ROAD_RINGS,ROAD_ROLLOUT } from "../../data/road";
import { benchNames } from "../../ui/benchActions";
import { useView, patch } from "../../state";
import { garageSelection } from "./garage";
import { finishSchemes } from "./finish";
import type { Bike } from "./Bike";
import "./studio.css";

const tools=[
  ["look","观察",Eye],["action","联动",Gauge],["paint","外观",Palette],
  ["compare","换件",ArrowLeftRight],["learn","知识",BookOpen]
] as const;
export type Tool=typeof tools[number][0];
export type Destination={guide?:string;bench?:string;part?:string};
type Props={bike:Bike;tab:Tool;choose:(tab:Tool)=>void;open:(to:Destination)=>void;close:()=>void;locked:boolean;children:ReactNode};

function target(b:Bike){
  const id=b.selected,body=b.body!;
  const host=body.knowledge.get(id)??mapping.parts.find(p=>p.partId===id&&p.applicableVariantIds.includes(body.selection["slot.fork"]))?.knowledge.primaryContentId??id;
  const part=b.parts.find(p=>p.partId===id);
  const entry=knowledge.find(p=>p.partId===host)??knowledge.find(p=>p.partId===part?.baseId);
  return {id,host,part,entry};
}
function Learn({bike:b,open}:Pick<Props,"bike"|"open">){
  const {host,part,entry}=target(b);
  const selection=b.body!.selection;
  const parts=AssemblyResolver(selection);
  const ids=[host,part?.baseId,entry?.partId].filter(Boolean);
  const spec=isRoad(selection)?roadPart(host)??roadPart(part?.partId??""):undefined;
  const matches=(keys:string[])=>resolvePartIds(keys,parts).some(id=>ids.includes(id));
  const related=mechanicalGuides.filter(g=>entry?.relatedGuideIds.includes(g.guideId)||
    g.steps.some(step=>matches(step.highlightPartIds)));
  const issues=mechanicalSymptoms.flatMap(s=>{
    const causes=s.possibleCauses.filter(c=>matches(c.targetPartIds));
    return causes.length?[{...s,causes}]:[];
  });
  const canOpen=(key:string)=>{
    const guide=mechanicalGuides.find(g=>g.guideId===key);
    return !!guide&&Object.entries(guideRequirements(guide)).every(([k,v])=>selection[k]===v);
  };
  const benches=L2SubsystemRegistry.filter(d=>d.availableWhen(selection)&&d.parents.some(k=>ids.includes(k)));
  return <div className="iv-learn">
    <h3>{part?.nameZh??"选择你想了解的零件"}</h3>
    {part&&<p>{b.inspect.connection(part.partId)}</p>}
    {spec?<p>{spec.spec}</p>:entry&&<><p>{entry.summaryZh}</p><details><summary>工作原理与检查要点</summary><p>{entry.workingPrincipleZh}</p>
      {entry.wearAndInspectionZh.map((s,i)=><p key={i}>{s}</p>)}</details></>}
    {part&&!entry&&!spec&&<p>当前细件没有独立条目。可在结构探索中查看所属总成。</p>}
    {part&&<button onClick={()=>open({part:host})}>打开部件百科</button>}
    {benches.map(d=><button key={d.id} onClick={()=>open({bench:d.id,part:host})}>{d.title}</button>)}
    {!!issues.length&&<h4>常见故障</h4>}
    {issues.map(s=><details key={s.symptomId}><summary>{s.titleZh}</summary>
      <SymptomCauseList symptom={{...s,possibleCauses:s.causes}} canOpen={canOpen} onGuide={guide=>open({guide})}
        onLocate={keys=>{
          const id=keys.find(k=>b.parts.some(p=>p.partId===k));
          if(id){b.select(id);b.level("local");b.view()}
        }}/>
    </details>)}
    {!!related.length&&<h4>相关指南</h4>}
    {related.map(g=>{
      const different=!canOpen(g.guideId);
      return <button key={g.guideId} disabled={different} onClick={()=>open({guide:g.guideId})}>{g.titleZh}{different?" · 需切换配置":""}</button>;
    })}
  </div>;
}
function Paint({bike:b}:{bike:Bike}){
  const [zone,area]=useState<"all"|"frame"|"fork"|"rim">("all");
  const paint=b.paint;
  const update=()=>{b.render();b.change()};
  return <><h3>车身与部件饰面</h3>
    <select aria-label="配色区域" value={zone} onChange={e=>area(e.target.value as typeof zone)}>
      <option value="all">整车套色</option><option value="frame">车架</option><option value="fork">前叉</option><option value="rim">轮圈</option>
    </select>
    <div className="iv-colors">{finishSchemes.map(s=><button key={s.id}
      aria-pressed={zone==="all"?Object.values(paint.current).every(v=>v===s.id):paint.current[zone]===s.id}
      onClick={()=>{paint.compare=false;paint.set(s.id,zone==="all"?undefined:zone);update()}}>
      <span>{[s.frame,s.fork,s.rim].map((c,i)=><i key={i} style={{background:c}}/>)}</span>{s.name}</button>)}</div>
    <button aria-pressed={paint.compare} onClick={()=>{paint.compare=!paint.compare;update()}}>{paint.compare?"返回自选配色":"对照原始材质"}</button>
    <p>只改变外观。选色在本次浏览中保留，不影响车库配置。</p></>;
}
function RoadEquipment({bike:b}:{bike:Bike}){
  const ids=["frame_main","fork_rigid_carbon","crankset_2x","cassette_12s","brake_caliper_front","wheel_rear_rim_hub","seatpost_clamp"];
  return <div className="iv-road-kit">
    <h3>公路车配置</h3>
    <p>这辆车使用固定的弯把双盘套件。点部件查看安装位置。</p>
    {slots.map((s,i)=><button key={s.slotId} data-u3-pick="" disabled={b.busy||b.shifting}
      onClick={()=>{b.stop();b.select(ids[i]);b.level("local");b.view()}}>
      <span>{i===0?"车架":s.nameZh}</span><strong>{roadEquipment[s.slotId]}</strong>
    </button>)}
  </div>;
}
function Compare({bike:b}:{bike:Bike}){
  const baseline=useView(s=>s.slotSelection);
  const [draft,set]=useState(baseline);
  const valid=garageSelection(draft);
  const changed=slots.filter(s=>baseline[s.slotId]!==draft[s.slotId]);
  const parts=AssemblyResolver(baseline);
  const next=valid?AssemblyResolver(valid):[];
  const [pending,wait]=useState(false);
  async function preview(slots?:Record<string,string>){
    wait(true);
    try{await b.compare(slots)}finally{wait(false)}
  }
  useEffect(()=>()=>{if(b.comparing)void b.compare()},[b]);
  return <div className="iv-compare">
    <h3>{b.comparing?"B · 候选配置":"A · 当前配置"}</h3>
    <p>保留相同视角切换对比。只预览模型，确认后才在当前整车应用。</p>
    {slots.map(s=><label key={s.slotId}>{s.nameZh}
      <select disabled={b.comparing||pending} value={draft[s.slotId]} onChange={e=>set({...draft,[s.slotId]:e.target.value})}>
        {s.variants.map(v=><option key={v.variantId} value={v.variantId}>{v.nameZh}</option>)}
      </select></label>)}
    {!valid?<p role="alert">该组合被阻止。单速套件需配单盘，请调整前传动或后传动。</p>:
      !!changed.length&&<><p role="status">模型允许组合 · 实车适配依据不足，请核对具体型号与安装接口。</p>
        {changed.map(s=><p key={s.slotId}>{s.nameZh} · {s.variants.find(v=>v.variantId===baseline[s.slotId])?.nameZh}
          {" → "}{s.variants.find(v=>v.variantId===draft[s.slotId])?.nameZh}</p>)}
        {parts.filter(p=>!next.some(q=>q.partId===p.partId)).map(p=><small key={p.partId}>− {p.nameZh} </small>)}
        {next.filter(p=>!parts.some(q=>q.partId===p.partId)).map(p=><small key={p.partId}>＋ {p.nameZh} </small>)}</>}
    <div className="iv-row">
      <button className="u2-primary" disabled={pending||!valid||!changed.length} onClick={()=>void preview(b.comparing?undefined:valid)}>
        {pending?"装配中…":b.comparing?"查看 A":"预览 B"}</button>
      {b.comparing?<button disabled={pending} onClick={()=>b.applySwap()}>应用 B</button>:
        <button disabled={pending} onClick={()=>set(defaultSelection)}>选默认配置</button>}
      {!!changed.length&&<button disabled={pending} onClick={()=>{if(b.comparing)void preview();set(baseline)}}>取消对比</button>}
      {b.canUndoSwap&&<button disabled={pending} onClick={async()=>{wait(true);try{await b.undoSwap();set(useView.getState().slotSelection)}finally{wait(false)}}}>撤销换件</button>}
    </div>
  </div>;
}
function Look({bike:b}:{bike:Bike}){
  const layer=b.inspect,id=layer.of(b.selected),state=layer.get(id);
  const show=()=>{b.draw();b.change()};
  const can=layer.canEdit(id);
  const reason=layer.reason(id);
  const toggle=(key:"glass"|"hidden"|"section"|"apart",n=1)=>{
    if(key==="apart"){b.stop();if(b.riding)b.toggleDrive();if(b.coasting)b.toggleCoast();patch({explosion:0})}
    layer.set(id,key,state[key]?0:n);show();
  };
  const mate=layer.linked(id);
  return <>
    <h3>{id?layer.name(id):"点选车上的零件"}</h3>
    <p>{mate?"装配参照 · "+mate+"。":""}沿轴移出用于观察配合关系，不代表维修顺序。</p>
    <select aria-label="当前观察件" value={b.selected} onChange={e=>{b.select(e.target.value);b.level("local");b.view()}}>
      <option value="" disabled>按名称选件</option>
      {b.parts.map(p=><option value={p.partId} key={p.partId}>{p.nameZh}</option>)}
    </select>
    <div className="iv-row">
      <button disabled={!can} aria-pressed={!!state.hidden} onClick={()=>toggle("hidden")}>{state.hidden?"显示":"隐藏"}</button>
      <button disabled={!can} aria-pressed={!!state.glass} onClick={()=>toggle("glass")}>透明</button>
      <button disabled={!can} aria-pressed={!!state.section} onClick={()=>toggle("section",50)}>局部剖切</button>
      <button disabled={!can||!!reason||b.shifting} aria-pressed={!!state.apart} onClick={()=>toggle("apart")}>{state.apart?"回装选件":"沿轴移出"}</button>
    </div>
    {id&&reason&&<p role="status">{reason}</p>}
    {!!state.section&&<label>剖面深度 {state.section}%<input aria-label="剖面深度" type="range" min={1} max={99} value={state.section}
      onChange={e=>{layer.set(id,"section",+e.target.value,false);show()}}/></label>}
    {layer.ids.length>0&&<p>已调整 · {layer.ids.map(i=>layer.name(i)).join("、")}</p>}
    <div className="iv-row">
      <button disabled={!layer.canUndo||b.shifting} onClick={()=>{layer.undo();show()}}>撤销</button>
      <button onClick={()=>{layer.reset();b.view()}}><RotateCcw/>重置观察</button>
      <button onClick={()=>{layer.labelled=!layer.labelled;show()}} aria-pressed={layer.labelled}><Tags/>标注</button>
    </div>
    <h4>取景方向</h4>
    <div className="iv-row">{[["side","正侧"],["front","斜前"],["rear","侧后"],["joint","接合处"]].map(([key,name])=>
      <button key={key} aria-pressed={b.facing===key&&b.frame.camera==="auto"} onClick={()=>b.view(key)}>{name}</button>)}</div>
  </>;
}

function Transmission({bike:b,locked}:Pick<Props,"bike"|"locked">){
  const [error,warn]=useState("");
  const d=b.body!.drive,g=d.gearing;
  if(!d.supported)return null;
  const controlsLocked=b.busy || !!b.frame.progress || !!b.playing || b.inspect.detached;
  const disabled=controlsLocked || locked || b.coasting || b.frame.level!=="assembly";
  const front=g && g.ringTarget!==g.ring;
  const requested=d.requestedTeeth??g?.target;
  const gears=g?.options??[],index=gears.indexOf(requested??0);
  const road=isRoad(b.body?.selection);
  const rings=road?ROAD_RINGS:[36,26];
  const double=g&&rings.includes(g.ring);
  const change=(n:number,ring=false)=>{
    const ok=b.riding ? (ring?d.shiftRingTo(n):d.shiftTo(n)) : (ring?d.setRing(n):d.setTeeth(n));
    warn(ok?"":"该齿位无法保持链条张紧，已保留当前齿位。");
    b.draw();b.change();
  };
  return <div className="iv-transmission">
    <div className="iv-row">
      <button onClick={()=>b.toggleDrive()} disabled={!b.riding&&controlsLocked} aria-pressed={b.riding}>
        {b.riding?"停止踩踏":b.shifting?"继续踩踏":"演示踩踏"}</button>
      {b.motion?.brake?.rear.chain && (b.riding || b.coasting) &&
        <button disabled={controlsLocked||b.shifting} onClick={()=>b.toggleCoast()} aria-pressed={b.coasting}>
          {b.coasting?"停止滑行":"停止踩踏并滑行"}</button>}
    </div>
    <label>踏频 · {d.cadenceRpm} rpm<input type="range" min="30" max="100" aria-label="踏频" value={d.cadenceRpm}
      onChange={e=>{d.setCadence(+e.target.value);b.change()}}/></label>
    {g && gears.length>1 ? <>
      <div className="iv-gear-info"><strong>连续换挡</strong>
        <output aria-label="实时传动比">{g.ring}T / {g.teeth}T · {g.ratio.toFixed(2)} 倍</output>
      </div>
      {double&&<label className="iv-ring">前盘<select aria-label="前盘齿位" value={g.ringTarget}
        disabled={disabled||g.shifting||g.rings.length<2} onChange={e=>change(+e.target.value,true)}>
        {rings.map(n=><option key={n} value={n} disabled={!g.rings.includes(n)}>{n}T {n===rings[0]?"大盘":"小盘"}</option>)}
      </select></label>}
      <fieldset aria-label="连续换挡" className="iv-gears" disabled={disabled||front||(!b.riding&&g.shifting)}>
        <button aria-label="轻一挡" disabled={index<=0} onClick={()=>change(gears[index-1])}>轻一挡</button>
        <select aria-label="飞轮齿位" value={requested} onChange={e=>change(+e.target.value)}>
          {gears.map(n=><option value={n} key={n}>后 {n}T</option>)}
        </select>
        <button aria-label="重一挡" disabled={index>=gears.length-1} onClick={()=>change(gears[index+1])}>重一挡</button>
      </fieldset>
      <div className="iv-shift" data-active={g.shifting}>
        <progress max={1} value={g.progress} aria-label="当前换挡进度"/>
        <small>{g.shifting?
          (!b.riding?"已暂停，继续踩踏即可换挡。":b.motion?.pressure.rear===1?"后刹已锁定，松刹后继续。":
          front?"前盘 "+g.ring+"T → "+g.ringTarget+"T":"飞轮 "+g.from+"T → "+g.to+"T · 目标 "+g.target+"T"):
          locked?"调校视图采用模拟落档。":b.coasting?"结束滑行后可换挡。":disabled?"请回到合拢的整车视图换挡。":
          b.riding?"选定目标后逐挡切换，可中途改选。":"踩踏时逐挡过渡，停踏时可直接选挡。"}</small>
      </div>
      {road&&<div className="iv-road-speed">
        <span>每圈 {(g.ratio*ROAD_ROLLOUT).toFixed(2)} m</span>
        <output aria-label="理论车速">{(g.ratio*ROAD_ROLLOUT*d.cadenceRpm*.06).toFixed(1)} km/h</output>
      </div>}
      {!road&&double && (g.ring===26||g.rings.length<2)&&<small>按当前链长，小盘仅支持 24T 及以上后齿。</small>}
    </>:<small>{d.label} · 单一传动比</small>}
    {!locked && !controlsLocked && b.frame.level==="assembly" && <div className="iv-row iv-lenses">
      {road&&<button onClick={()=>b.driveView("hoods")}>看弯把</button>}
      <button onClick={()=>b.driveView("drive")}>看链路</button>
      <button onClick={()=>b.driveView("cassette")}>看飞轮</button>
      <button onClick={()=>b.driveView("crank")}>看牙盘</button>
      <button onClick={()=>b.view()}>看全车</button>
    </div>}
    {road&&<small>按当前踏频与名义轮径估算，不计滑行和制动。</small>}
    {error&&<p role="alert">{error}</p>}
  </div>;
}
function RideFeedback({event}:{event:string}){
  const [sound,audio]=useState(false),[touch,haptic]=useState(false);
  useEffect(()=>()=>stopFeedback(),[]);
  useEffect(()=>{
    if(!event)return;
    if(event.includes("跳链")||event==="换挡迟滞")feedback("shift");
    else if(event.includes("滑脱"))feedback("ratchet",1);
    else if(event.includes("蹭碟"))feedback("brake");
    else if(event==="慢回弹")feedback("spring");
    else feedback("knock",.58);
  },[event]);
  return <div className="iv-ride-cues">
    {canSound&&<button title="试骑音效" aria-label="试骑音效" aria-pressed={sound}
      onClick={()=>{audio(!sound);setFeedback(!sound,touch);if(!sound)feedback("click")}}>
      {sound?<Volume2/>:<VolumeX/>}</button>}
    {canVibrate&&<button title="试骑振动" aria-label="试骑振动" aria-pressed={touch}
      onClick={()=>{haptic(!touch);setFeedback(sound,!touch);if(!touch)feedback("click")}}><Vibrate/></button>}
  </div>;
}
function RideStatus({bike:b,open}:Pick<Props,"bike"|"open">){
  const m=b.motion;
  if(!m)return null;
  const issues=m.issues,ids=Object.keys(issues);
  const recent=b.rideBench;
  if(!ids.length&&!recent)return null;
  const id=recent||ids[0];
  const drive=b.body!.drive,g=drive.gearing;
  const active=!b.frame.progress&&(b.riding||b.coasting||m.tuneFront.easing);
  const event=active?m.symptom:"";
  const action=(key:string)=><button key={key} onClick={()=>open({bench:key})}>{key==="wheel_truing"?"去调圈":"调"+benchNames[key]}</button>;
  return <section className="iv-ride" data-warn={!!ids.length} aria-label="整车试骑">
    <div><strong>{b.frame.progress?"拆解中 · 试骑暂停":issues[id]||(ids.length?benchNames[id]+"已恢复":"调校正常")}</strong>
      {ids.length>0&&<RideFeedback event={event}/>}{action(id)}</div>
    {ids.length>0&&<output className="iv-event" data-active={!!event}>{event||(!active?"等待踩踏":"试骑中")}</output>}
    {issues.drivetrain_shift&&g&&<output>指拨 {drive.requestedTeeth}T · 实落 {g.teeth}T</output>}
    {ids.filter(k=>k!==id).map(k=><div key={k}><span>{issues[k]}</span>{action(k)}</div>)}
    {id==="air_suspension_fork"&&<label>压叉 · 实际 {+b.actual.compressionMm.toFixed(1)} mm
      <input type="range" aria-label="试压前叉" min="0" max="60" value={b.front.compressionMm}
        disabled={!!b.frame.progress||!b.steeringAvailable} onChange={e=>b.setFront({compressionMm:+e.target.value})}
        onPointerUp={()=>b.setFront({compressionMm:0})} onPointerCancel={()=>b.setFront({compressionMm:0})}/></label>}
    {id==="headset_threadless"&&<label>试转 · 实际 {+b.actual.angleDeg.toFixed(1)}°
      <input type="range" aria-label="试转车把" min="-45" max="45" value={b.front.angleDeg}
        disabled={!!b.frame.progress||!b.steeringAvailable} onChange={e=>b.setFront({angleDeg:+e.target.value})}/></label>}
    {id==="hydraulic_disc"&&<label>试捏后刹 · {Math.round(m.pressure.rear*100)}%
      <input type="range" aria-label="试捏后刹" min="0" max="100" value={Math.round(m.pressure.rear*100)}
        disabled={!!b.frame.progress||!m.brake?.rear.chain} onChange={e=>b.setPressure("rear",+e.target.value/100)}
        onPointerUp={()=>b.setPressure("rear",0)} onPointerCancel={()=>b.setPressure("rear",0)}/></label>}
  </section>;
}
export function Studio(p:Props){
  const {bike:b,tab,choose,locked}=p;
  const road=isRoad(b.body?.selection);
  const tunable=L2SubsystemRegistry.find(d=>d.id==="drivetrain_shift"&&d.availableWhen(b.body!.selection));
  return <div className="iv-panel">
    <div className="iv-tabs">{tools.map(([k,name,Icon])=>
      <button key={k} disabled={locked&&(k==="compare"||k==="learn")||b.shifting&&k==="compare"} aria-pressed={k===tab} onClick={()=>choose(k)}><Icon/>{road&&k==="compare"?"配置":name}</button>)}</div>
    {tab==="action"&&<>
      {!locked&&<RideStatus bike={b} open={p.open}/>}
      <Transmission bike={b} locked={locked}/>
      {!locked&&tunable&&!b.body!.drive.fault&&b.rideBench!==tunable.id&&<button onClick={()=>p.open({part:"rear_derailleur",bench:tunable.id})}>打开后拨变速调校台</button>}
      <button aria-pressed={b.hoses.shown} onClick={()=>{b.hoses.shown=!b.hoses.shown;b.draw();b.change()}}>控制线管示意</button>
      {p.children}
    </>}
    {tab==="paint"&&<Paint bike={b}/>}
    {tab==="compare"&&!locked&&(road?<RoadEquipment bike={b}/>:<Compare bike={b}/>)}
    {tab==="look"&&<Look bike={b}/>}
    {tab==="learn"&&!locked&&<Learn bike={b} open={p.open}/>}
  </div>;
}

export function Quick({bike:b,go,locked}:{bike:Bike;go:(k:Tool)=>void;locked:boolean}){
  const [full,expand]=useState(false);
  useEffect(()=>{
    const root=b.canvas.closest(".u3");
    return ()=>{
      if(root && document.fullscreenElement===root)void document.exitFullscreen().catch(()=>{});
    };
  },[b]);
  useEffect(()=>{
    function exit(){if(!document.fullscreenElement)expand(false)}
    function esc(e:KeyboardEvent){if(e.key==="Escape"&&full){e.preventDefault();e.stopPropagation();expand(false);if(document.fullscreenElement===b.canvas.closest(".u3"))void document.exitFullscreen().catch(()=>{})}}
    document.addEventListener("fullscreenchange",exit);
    window.addEventListener("keydown",esc,true);
    return ()=>{document.removeEventListener("fullscreenchange",exit);window.removeEventListener("keydown",esc,true)};
  },[full,b]);
  async function toggle(){
    const root=b.canvas.closest<HTMLElement>(".u3")!;
    if(full){expand(false);if(document.fullscreenElement===root)await document.exitFullscreen().catch(()=>{});return}
    expand(true);
    try{await root.requestFullscreen?.()}catch{/* In-page focus mode is also available on iOS. */}
  }
  return <div className="iv-quick" data-fullscreen={full}>
    {!full&&<>{!locked&&b.body?.drive.supported&&<button aria-label="踩踏与换挡" title="踩踏与换挡" onClick={()=>go("action")}><Gauge/></button>}
    <button aria-label="自由观察" title="自由观察" onClick={()=>go("look")}><Focus/></button>
    <button aria-label="切换标注" aria-pressed={b.inspect.labelled} title="切换标注" onClick={()=>{b.inspect.labelled=!b.inspect.labelled;b.render();b.change()}}><Tags/></button>
    {!locked&&<button aria-label={b.selected?"零件知识":"整车配色"} title={b.selected?"零件知识":"整车配色"} onClick={()=>go(b.selected?"learn":"paint")}>
      {b.selected?<BookOpen/>:<Palette/>}</button>}</>}
    <button onClick={()=>void toggle()} title={full?"退出鉴赏":"全屏鉴赏"} aria-label={full?"退出鉴赏":"全屏鉴赏"}>{full?<Minimize/>:<Maximize/>}</button>
  </div>;
}

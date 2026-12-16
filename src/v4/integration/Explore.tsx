import {positionText,warningText} from "./presentation";
import "../../styles/workshop.css";
import {useLayoutEffect, useReducer, useRef, useState} from "react";
import {U3Shell,measureU3,observeU3,type Command,type Navigation} from "../../ui/shell/u3";
import {markRear,type RearEvent} from "../../features/link";
import type {Scene} from "../../features/link/main";
import {OfflineStatusBadge} from "../../pwa";
import {useView} from "../../state";
import {forks} from "../head/model";
import {note} from "../head/notes";
import mapping from "../k0/knowledge/h1-part-knowledge-map.json";
import knowledge from "../../data/parts-knowledge.json";
import {Bike,type BikeView} from "./Bike";
import type {Returns} from "./brakeReturn";
import {assemblyLimit} from "./assemblyLimit";
import {config,resolveRear,rear,guide as content} from "./pilot";
import {home,patch} from "../../state";
import {variants as wheelsets} from "../../assets/systems/wheels";
import {seat} from "./body";
import "./explore.css";

const views=[["side","正侧"],["front","斜前"],["rear","侧后"],["joint","接合处"]];
const empty:never[]=[];
interface Props{
  releases:{current:Returns};
  initial?:BikeView;
  scene:Scene;
  ready:(mount:Scene,bike:Bike)=>void;
  event?:RearEvent;
  nav:Navigation;
  active:boolean;
  attach:(bike?:Bike)=>void;
  guide:(bike:Bike)=>void;
  message:string;
}
export default function Explore({nav,active,attach,initial,event,scene,ready,guide,message,releases}:Props){
  const canvas=useRef<HTMLCanvasElement>(null);
  const [bike,setBike]=useState<Bike>();
  const [error,setError]=useState("");
  const [,refresh]=useReducer(n=>n+1,0);
  const fork=useView(s=>s.slotSelection["slot.fork"]);
  const wheelset=useView(s=>s.slotSelection["slot.wheelset"]);
  const [retry,reload]=useReducer(n=>n+1,0);
  const visit=scene.surface==="focus"?event:undefined;
  const selection=useView(s=>s.slotSelection);
  const reason=resolveRear(selection,visit?.context.step??1).reason;
  useLayoutEffect(()=>{
    if(!active){setBike(undefined);return}
    setError("");
    let b:Bike;
    // The guide's separate focus canvas never consumes the main bike's return.
    const main=scene.surface!=="focus";
    try{b=new Bike(canvas.current!,initial,main?releases.current:{})}
    catch{setError("无法启动 3D，请启用 WebGL 2。");return}
    if(main)releases.current={};
    b.change=refresh;
    setBike(b);attach(b);
    const detach=observeU3(canvas.current!.parentElement!,b.layoutChanged);
    if(new URLSearchParams(location.search).has("test"))Object.assign(window,{i1:b,state:useView});
    return ()=>{
      if(main)releases.current=b.motion?.returns(performance.now())??{};
      detach();attach();b.destroy();Reflect.deleteProperty(window,"i1");
    };
  },[retry,active]);
  const f=bike?.frame,id=bike?.selected;
  const part=bike?.parts.find(p=>p.partId===id);
  const body=bike?.body?.parts.find(p=>p.partId===id);
  const target=mapping.parts.find(p=>p.partId===id && p.selectable && p.applicableVariantIds.includes(fork));
  const group=bike?.body;
  const limit=active ? assemblyLimit(bike) : undefined;
  const wheel=id && group?.findWheel(id);
  const host=id && group?.knowledge.get(id);
  const frame=group?.a && body && !wheel && (seat(body)||body.baseId==="frame_main");
  const summary=knowledge.find(k=>k.partId===(target?.knowledge.primaryContentId??(host||id)))?.summaryZh;
  const bolt=id && /faceBolt|rearBolt|preload/.test(id);
  const gears=body?.systemId==="drivetrain" && !!group?.drivetrain;
  const brake=id && group?.brake.byId(id);
  const r=visit?.tuning;
  const stale=visit && config(selection)!==visit.configId;
  const missing=group && !(group.anchors.some(a=>a.partId===rear) &&
    group.items.some(i=>i.unit.id===rear && group.anchors.some(a=>a.partId===i.anchor.partId && a.parentId===rear)));
  useLayoutEffect(()=>{
    if(active && bike && (f||bike.error))ready(scene,bike);
  },[active,bike,scene,f,bike?.error,retry]);
  useLayoutEffect(()=>{
    if(bike && id===rear && !missing)return markRear(bike,!!visit);
  },[bike,id,group,visit,missing]);
  useLayoutEffect(()=>{
    const stage=canvas.current?.parentElement;
    if(active && bike && group && stage)bike.finishMount(group,measureU3(stage));
  },[active,bike,group]);
  const line=id===rear?"高亮为后拨。三维只展示结构，落档以调校台模拟结果为准。":brake?"局部看内外来令片，单件看首颗盘钉轴向退出。端头保留，中段隐藏。":gears?"齿形和螺纹为示意。切到单件近看，拖动旋转。":wheel?(f?.level==="part"?(wheelset===wheelsets[2]?"气嘴帽沿轴拔出，合拢时直线压回。":wheelset===wheelsets[1]?"观察快拆杆、弹簧和调节螺母。螺纹为示意。":"沿轴观察杆件。端头和螺纹缺少依据。"):"切到局部看轮胎，单件看轮轴或气嘴帽。"):
    frame?(seat(body)?(id?.includes(".rail_")?"座弓固定在坐垫下方。拖动观察座杆与座夹。":"切到局部看坐垫分离，单件看座杆先退出、座夹再移开。"):"车架保持固定。头管与车头共用，焊缝、孔位与内部结构为示意。"):
    bolt?(f?.level==="part"?"拖动滑杆，观察杆身与螺纹沿孔轴退出和回装。":"切到单件，沿孔轴观察螺栓和配合孔。"):body?
    (seat(body)?"座管与坐垫随总成移出，切到局部观察两者的间距。":"此处沿用旧件。可从部件百科查看拆解和调校。"):
    f?.level==="assembly"&&!id?"点分解整车，拖进度条停看。点零件进入局部。":f?.level==="part"&&!id?"七颗螺栓沿孔轴移出。点选一颗近看杆身与螺纹。":f&&note(f);
  const frontIssue=bike?.detail==="builtin"
    ? fork===forks[0].variantId?"简化车头缺少独立支点，转向和气叉压缩已停用。":"简化车头缺少独立支点，转向已停用。"
    : bike?.motion?.brake?.status.front.gap?"前刹缺少支点，转向和前刹已停用。":"";
  const tools=<div className="i-panel">
    <h3>换件与取景</h3>
    <div className="i-row"><select aria-label="前叉" value={fork} onChange={e=>void bike?.load(e.target.value)}>
      {forks.map((v,i)=><option key={v.variantId} value={v.variantId}>{["气压叉","弹簧叉 · 旧","硬叉 · 旧"][i]}</option>)}
    </select>
    </div>
    {group&&<><div className="i-row">
      {["saddle.rail_left","seatpost.collar","frame.head_tube"].map(k=>group.a&&
        <button data-u2-pick="" key={k} aria-pressed={id===k} onClick={()=>{bike!.select(k);bike!.level("part");bike!.view()}}>{group.a.labels[k]}</button>)}
    </div>
    <div className="i-row"><select aria-label="轮组配置" value={wheelset} onChange={e=>void bike!.load(fork,e.target.value)}>
      {wheelsets.map((v,i)=><option key={v} value={v}>{["29″ 有内胎","27.5″ 快拆","29″ 真空"][i]}</option>)}
    </select>
    {group.wheels.anchors.filter(a=>a.role===(wheelset===wheelsets[2]?"cap":"axle")).map(a=>
      <button data-u2-pick="" key={a.partId} aria-pressed={id===a.partId} onClick={()=>{bike!.select(a.partId);bike!.level("part");bike!.view()}}>
        {bike!.parts.find(p=>p.partId===a.partId)?.nameZh}</button>)}
    </div></>}
    <div className="i-row">{bike?.parts.filter(p=>/faceBolt|rearBolt|preload/.test(p.partId)).map(p=>
      <button data-u2-pick="" key={p.partId} aria-pressed={p.partId===id} onClick={()=>{
        bike?.select(p.partId);bike?.level("part");bike?.view();
      }}>{p.nameZh}</button>)}</div>
    <div className="i-row">{views.map(([v,l])=><button key={v} aria-pressed={bike?.facing===v&&f?.camera==="auto"} onClick={()=>bike?.view(v)}>{l}</button>)}</div>
    <div className="i-row">{["g1.middle","g1.cap","saddle"].map(k=>{
      const p=bike?.parts.find(a=>a.partId===k);
      return p&&<button data-u2-pick="" key={k} aria-pressed={k===id} onClick={()=>bike?.select(k)}>{p.nameZh}</button>;
    })}</div>
    {bike && f && <div className="i-front">
      {frontIssue && <p className="i-unbound" role="status">{frontIssue}</p>}
      <label>转向 {bike.actual.angleDeg}°
        <input type="range" aria-label="转向角度" disabled={!!f.progress || !bike.steeringAvailable} min={-45} max={45} value={bike.actual.angleDeg}
          onChange={e=>bike.setFront({angleDeg:Number(e.target.value)})}/></label>
      {fork===forks[0].variantId && <label>气叉微行程 {bike.actual.compressionMm} mm
        <input type="range" aria-label="气叉微行程" disabled={!!f.progress || !bike.steeringAvailable} min={0} max={3} step={.5} value={bike.actual.compressionMm}
          onChange={e=>bike.setFront({compressionMm:Number(e.target.value)})}/></label>}
      <div className="i-row"><button disabled={!!f.progress || !bike.steeringAvailable} onClick={()=>bike.setFront({angleDeg:0,compressionMm:0})}>回正</button>
        {!frontIssue && <span>仅供示意 · 拆解时回正，合拢后恢复</span>}</div>
    </div>}
    {group?.drive.supported && <><div className="i-row">
      <button onClick={()=>bike!.toggleDrive()} disabled={!bike?.riding&&!!f?.progress} aria-pressed={bike?.riding}>
        {bike?.riding?"停止踩踏":"演示踩踏"}</button>
      {bike?.motion?.brake?.rear.chain && (bike.riding || bike.coasting) &&
        <button disabled={!!f?.progress} onClick={()=>bike.toggleCoast()} aria-pressed={bike.coasting}>
          {bike.coasting?"停止滑行":"停止踩踏并滑行"}</button>}
      <span>{group.drive.label} · {bike?.coasting?"后轮滑行":"标称 60 rpm"} {f?.progress?"· 拆解暂停":""}</span>
    </div><p>{bike?.motion?.brake?.rear.chain?"合拢后可看曲柄、飞轮与后轮联动。":"合拢后可看曲柄与飞轮联动。"}{group.drive.legacyChain?"旧链条随动，后拨静止。":"链条与导轮按固定齿位示意，不跟随调校实落档。"}</p></>}
    {group?.drivetrain && !group.drive.supported && <p>此配置未通过固定齿位闭合检查，传动保持静止。</p>}
    {bike?.motion && <div className="i-front">
      {bike.motion.rearNotice && <p role="status" className="i-unbound" id="rear-notice">{bike.motion.rearNotice}</p>}
      {(["front","rear"] as const).map(side=>{
        const value=bike.motion!.pressure[side], available=!!bike.motion!.brake?.[side].chain;
        const label=side==="front"?"前刹":"后刹";
        return <label key={side}>{label} {available?Math.round(value*100)+"%":"已停用"}
          <input aria-label={label} type="range" min={0} max={1} step={.05}
            aria-describedby={side==="rear" && bike.motion!.rearNotice?"rear-notice":undefined}
            disabled={!!f?.progress || !available} value={available?value:0}
            onChange={e=>bike.setPressure(side,Number(e.target.value))}/>
        </label>
      })}
      <p>刹把和来令片行程示意。前轮无转速输入。拆解时暂停。</p>
    </div>}
    {bike&&<div className="i-row">{["前","后"].map((side,i)=>{
      const k="brake_rotor_"+(i?"rear":"front")+"/bolt-0";
      return <button data-u2-pick="" key={k} aria-pressed={id===k} onClick={()=>{bike.select(k);bike.level("part");bike.view()}}>{side}盘钉</button>
    })}</div>}
    {summary&&<p>{summary}</p>}
    <details><summary>示意范围</summary>
    {limit && <p className="i-fit-note">
      {!limit.measured && "此配置的后轮运动净空尚未确认。"}
      {limit.tyreAtRest && "固定座杆配真空胎时，后胎在原位与座管相交。"}
      {limit.double12 && (limit.hold
        ? "停踏试验中，起步穿过右后上叉的链销、滚子和链板随停踏位置变化。"
        : "停踏后开始分解时，链条可能跳位并与后叉穿插。")}
      动画仅用于辨认零件，不能作为实车拆卸路线。没有提示的区段也未验证连续间隙。
    </p>}
    <p>拖动旋转，滚轮或双指缩放。复位视角保留进度，合拢回到整车。</p>
    <p>气叉为同族示意，另两叉与车把、把立沿用旧造型。碗组非比例，间隙和材质未标定。杆长、牙距及孔径为结构示意，不展示内部锚固。静态走线隐藏。硬尾、软尾与座组均为结构示意。轮胎、花鼓和辐条为示意。{gears||group?.drivetrain?"后拨与飞轮为分件示意。":"本配置传动沿用旧件。"}拆解时传动分层，碟片随轮，卡钳先移开。</p></details>
  </div>;
  function send(action:Command){
    if(action.type==="guide" && bike)return guide(bike);
    if(action.type==="home")return;
    if(action.type==="aid"){bike?.stop();return nav.open("aid")}
    if(action.type==="retry"){setBike(undefined);reload();return}
    if(action.type==="resume"){nav.close();return}
    if(!bike || !bike.frame)return;
    switch(action.type){
      case "pause":return bike.stop();
      case "play":bike.stop();return bike.play(false,action.backwards);
      case "view":return bike.view();
      case "seek":bike.stop();patch({explosion:action.progress});break;
      case "level":bike.level(action.level);bike.view();break;
      case "pick":
        if(bike.parts.some(p=>p.partId===action.id)){
          bike.stop();bike.select(action.id);bike.level("local");bike.view();
        }
        break;
      case "reset":
      case "whole":
        bike.stop();
        patch({explosion:action.type==="reset"?0:bike.frame.progress,highlight:[],cameraId:""});
        home();
        break;
    }
  }
  const context=visit?.context;
  const free=context && context.step===null;
  return <div id="i1">
    <U3Shell nav={nav} parts={bike?.parts??empty} selected={id??""} level={f?.level??"assembly"}
      progress={f?.progress??0} playing={!!bike?.playing} backwards={!!bike?.backwards}
      manual={f?.camera==="manual"} loading={active&&!f} error={active?(error||bike?.error):undefined}
      send={send} explanation={line}
      guideAvailable={!visit && id===rear && !missing && !reason}
      context={context?.step?{name:"后拨指南",step:context.step,total:context.total}:undefined}
      unavailable={message || (stale?"配置已变化，旧参数已失效。":reason || (missing?"当前整车没有可用的后拨锚点。":""))}
      tools={tools} canvas={active?<canvas ref={canvas} aria-label="整车拆看"/>:null}
      notice={<>
        {location.protocol!=="file:" && <OfflineStatusBadge/>}
        <span className={limit?.whole?"i-fit-status":undefined}>
          {limit?.message ? <strong className="i-fit-note">仅示意 · {limit.message}，勿照此拆卸</strong> : "结构示意"}
          {" · 走线隐藏"}{frontIssue?" · 转向已停用":bike?.failures.length?" · 已降级":""}
        </span>
        {scene.overview && bike && <div className="i-row">
          <span>{scene.overview.userMessageZh}</span>
          <button onClick={()=>guide(bike)}>开始第 1 步</button>
          <button onClick={nav.close}>关闭概览</button>
        </div>}
        {id && !visit && !scene.overview && <button onClick={()=>nav.open("explore")}>部件百科</button>}
        {free && <button onClick={nav.close}>返回调校台</button>}
        {r && !missing && !stale && <div className="entry-reading">
          调校模拟 · {positionText(r)}
          {r.warnings.map(w=><strong key={w.code}>{w.stop?"停止":r.limits.includes(w.code)?"限制":"告警"} · {warningText(w,r)}</strong>)}
        </div>}
      </>}/>
  </div>;
}

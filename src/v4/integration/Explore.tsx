import {Equipment} from "../../v5/equipment/Equipment";
import {forSelection} from "../../v5/equipment/plans";
import {defaultFit} from "../../v5/rider/fit";
import { isRoad,roadPart,roadWidth } from "../../data/road";
import { releaseEnd } from "../../motion/drive/feed";
import { previewMm } from "../../motion/fork";
import { Studio,Quick,type Destination,type Tool } from "./Studio";
import {positionText,warningText} from "./presentation";
import "../../styles/workshop.css";
import {useLayoutEffect, useMemo, useReducer, useRef, useState} from "react";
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
  switchBike:()=>void;
  showCompare:boolean;
  openDesk:(to:Destination)=>void;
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
export default function Explore({switchBike,showCompare,openDesk,nav,active,attach,initial,event,scene,ready,guide,message,releases}:Props){
  const [tab,choose]=useState<Tool>("action");
  const isVisit=scene.surface==="focus";
  useLayoutEffect(()=>{if(showCompare)choose("compare");else if(nav.panel!=="tools")choose("action")},[nav.panel,showCompare]);
  const canvas=useRef<HTMLCanvasElement>(null);
  const [bike,setBike]=useState<Bike>();
  const [error,setError]=useState("");
  const [,refresh]=useReducer(n=>n+1,0);
  const fork=useView(s=>s.slotSelection["slot.fork"]);
  const wheelset=useView(s=>s.slotSelection["slot.wheelset"]);
  const [retry,reload]=useReducer(n=>n+1,0);
  const visit=scene.surface==="focus"?event:undefined;
  const selection=useView(s=>s.slotSelection);
  const road=isRoad(selection);
  const step=visit?.context.step??1;
  const reason=useMemo(()=>resolveRear(selection,step).reason,[selection,step]);
  useLayoutEffect(()=>{
    if(!active){setBike(undefined);return}
    setError("");
    let b:Bike;
    // The guide's separate focus canvas never consumes the main bike's return.
    const main=scene.surface!=="focus";
    try{b=new Bike(canvas.current!,initial,main?releases.current:{},false,!main)}
    catch{setError("无法启动 3D，请启用 WebGL 2。");return}
    if(main)releases.current={};
    // The explorer and the workbench use the unmodified chassis pose.
    // Hide bolt-ons while parts are separated, then bind to the new kit.
    const extras=main?new Equipment(b.scene,b,true):undefined;
    let bound:Bike["body"];
    if(extras){
      b.accessoryPose=world=>{
        if(!b.body)return;
        if(b.body!==bound){
          bound=b.body;extras.sync(forSelection(bound.selection));
        }
        const shown=b.frame.level==="assembly"&&!b.frame.progress&&!b.inspect.detached;
        for(const {mesh} of b.additional.values())mesh.visible=shown;
        if(shown)extras.place(world,defaultFit);
      };
      b.onAccessory=id=>window.dispatchEvent(new CustomEvent("bike-lab",{detail:id}));
    }
    b.change=refresh;
    setBike(b);attach(b);
    const detach=observeU3(canvas.current!.parentElement!,b.layoutChanged);
    if(new URLSearchParams(location.search).has("test"))Object.assign(window,{i1:b,state:useView});
    return ()=>{
      if(main&&isRoad(useView.getState().slotSelection)===road)releases.current=b.motion?.returns(performance.now())??{};
      b.accessoryPose=b.onAccessory=undefined;
      extras?.dispose();detach();attach();b.destroy();Reflect.deleteProperty(window,"i1");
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
  const specific=road?roadPart(host||id||"",group?.selection)??roadPart(target?.knowledge.primaryContentId??"",group?.selection):undefined;
  const summary=specific?.spec??knowledge.find(k=>k.partId===(target?.knowledge.primaryContentId??(host||id)))?.summaryZh;
  const bolt=id && /faceBolt|rearBolt|preload/.test(id);
  const gears=body?.systemId==="drivetrain" && !!group?.drivetrain;
  const brake=id ? group?.brake.byId(id) : undefined;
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
  const p=f?.progress??0;
  const stage=bike?.openChain?(p-releaseEnd)/(1-releaseEnd):p;
  const assembly=stage<0 ? (p<.018?"链销穿过内外链板，把相邻的链节连起来。":"链条绕过牙盘和飞轮，把脚踏的转动传到后轮。观察打开的链条从齿间退出。"):
    stage<.18?"碟片固定在轮毂上，卡钳连接前叉或后车架。留意它们如何分开。":
    stage<.47?"沿轮轴看向轮毂。轮轴把轮组定位在前叉和后叉的安装点之间。":
    stage<.86?"转向部件沿舵管分离。把立把车把的转动传给前叉，碗组承托舵管。":
    "车架是安装基准。点选总成进入局部，再选「近看单件」查看配合处。";
  const brakeRole=brake?.role;
  const brakeTip=brakeRole==="bolt"?"盘钉穿过碟片，固定到花鼓。切到单件看孔轴。":
    brakeRole==="rotor"?"碟片随车轮转动，在卡钳两块来令片之间通过。":
    brakeRole==="caliper"||brakeRole==="inner"||brakeRole==="outer"?"卡钳里的来令片从碟片两侧夹紧，摩擦让车轮减速。":
    "刹把通过管线控制卡钳。回到合拢的整车，在「联动」中拖动刹车。";
  const line=id===rear?"后拨位于飞轮下方，导轮引导链条换挡，张力轮收紧链条。":brake?brakeTip:gears?summary??"看曲柄、链条和飞轮如何传递动力。":wheel?(f?.level==="part"?(wheelset===wheelsets[2]?"气嘴帽沿轴拔出，合拢时直线压回。":wheelset===wheelsets[1]?"观察快拆杆、弹簧和调节螺母。螺纹为示意。":"沿轴观察杆件。端头和螺纹缺少依据。"):wheel.role==="tyre"?"轮胎包住轮圈外缘。展开局部，观察胎唇与轮圈的配合。":"辐条把轮圈和花鼓连在一起。切到单件看轮轴或气嘴帽。"):
    frame?(seat(body)?(id?.includes(".rail_")?"座弓固定在坐垫下方。拖动观察座杆与座夹。":"切到局部看坐垫分离，单件看座杆先退出、座夹再移开。"):"车架保持固定。头管与车头共用，焊缝、孔位与内部结构为示意。"):
    bolt?(f?.level==="part"?"拖动滑杆，看螺栓如何沿孔轴退出和回装。":f&&note(f)):body?
    (seat(body)?"座管与坐垫随总成移出，切到局部观察两者的间距。":summary??"打开零件知识，查看所属总成和调校台。"):
    f?.level==="assembly"&&!id?assembly:f?.level==="part"&&!id?"七颗螺栓沿孔轴移出。点选一颗近看杆身与螺纹。":f&&note(f);
  const frontIssue=bike?.detail==="builtin"
    ? fork===forks[0].variantId?"简化车头缺少独立支点，转向和气叉压缩已停用。":"简化车头缺少独立支点，转向已停用。"
    : bike?.motion?.brake?.status.front.gap?"前刹缺少支点，转向和前刹已停用。":"";
  const tools=nav.panel!=="tools"?null:<div className="i-panel">
    <details><summary>{road?"快速定位":"快速换件与定位"}</summary>
    {!road&&<div className="i-row"><select disabled={bike?.shifting} aria-label="前叉" value={fork} onChange={e=>void bike?.load(e.target.value)}>
      {forks.map((v,i)=><option key={v.variantId} value={v.variantId}>{["气压叉","弹簧叉","硬叉"][i]}</option>)}
    </select>
    </div>}
    {group&&<><div className="i-row">
      {["saddle.rail_left","seatpost.collar","frame.head_tube"].map(k=>group.a&&
        <button data-u2-pick="" key={k} aria-pressed={id===k} onClick={()=>{bike!.select(k);bike!.level("part");bike!.view()}}>{group.a.labels[k]}</button>)}
    </div>
    <div className="i-row">{!road&&<select disabled={bike?.shifting} aria-label="轮组配置" value={wheelset} onChange={e=>void bike!.load(fork,e.target.value)}>
      {wheelsets.map((v,i)=><option key={v} value={v}>{["29″ 有内胎","27.5″ 快拆","29″ 真空"][i]}</option>)}
    </select>}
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
    </details>
    {bike && f && <div className="i-front">
      {frontIssue && <p className="i-unbound" role="status">{frontIssue}</p>}
      <label>转向 {+bike.actual.angleDeg.toFixed(1)}°
        <input type="range" aria-label="转向角度" disabled={!!f.progress || !bike.steeringAvailable} min={-45} max={45} value={bike.front.angleDeg}
          onChange={e=>bike.setFront({angleDeg:Number(e.target.value)})}/></label>
      {fork!==forks[2].variantId && <label>{fork===forks[0].variantId?"气叉":"弹簧叉"}压缩示意 {+bike.actual.compressionMm.toFixed(1)} mm
        <input type="range" aria-label={fork===forks[0].variantId?"气叉压缩":"弹簧叉压缩"} disabled={!!f.progress || !bike.steeringAvailable} min={0} max={previewMm} step={.5} value={bike.front.compressionMm}
          onChange={e=>bike.setFront({compressionMm:Number(e.target.value)})}/></label>}
      <div className="i-row"><button disabled={!!f.progress || !bike.steeringAvailable} onClick={()=>bike.setFront({angleDeg:0,compressionMm:0})}>回正</button>
        {!frontIssue && <span>拆解时回正，合拢后恢复。{fork===forks[2].variantId?"硬叉无避震行程。":f.level==="assembly"&&!bike.inspect.detached?"压叉时双轮贴地，车头下沉。":"局部以车架为参照。"}</span>}</div>
    </div>}
    {bike?.inspect.detached&&<p role="status">有选件已移出。请在「观察」中回装或重置后再演示踩踏。</p>}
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
      <p>线管按配置连接手把控制件与执行机构，随转向变化。局部查看或分解时收起。前轮无转速输入。</p>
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
        : bike?.openChain?"链条先打开，再逐节退出。合拢时回到停踏位置。":"分解保留停踏相位。闭合链环的示意路径可能穿过后叉。")}
      动画仅用于辨认零件，不能作为实车拆卸路线。没有提示的区段也未验证连续间隙。
    </p>}
    <p>拖动旋转，滚轮或双指缩放。复位视角保留进度，合拢回到整车。</p>
    <p>前叉、把立和碗组用于展示相邻件的配合，间隙和材质未标定。杆长、牙距及孔径为结构示意，不展示内部锚固。刹车和控制线管仅示意连接关系。硬尾、软尾与座组均为结构示意。轮胎、花鼓和辐条为示意。{gears||group?.drivetrain?"后拨与飞轮为分件示意。":"当前配置采用简化传动。"}拆解时传动分层，碟片随轮，卡钳先移开。</p></details>
  </div>;
  function send(action:Command){
    if(action.type==="guide" && bike)return guide(bike);
    if(action.type==="home")return;
    if(action.type==="aid"){bike?.stop();return nav.open("aid")}
    if(action.type==="retry"){setBike(undefined);reload();return}
    if(action.type==="resume"){nav.close();return}
    if(!bike || !bike.frame)return;
    if(bike.shifting && ["play","seek","level"].includes(action.type))return;
    switch(action.type){
      case "pause":return bike.stop();
      case "play":if(bike.inspect.detached)bike.inspect.reset();bike.stop();return bike.play(false,action.backwards);
      case "view":return bike.view();
      case "seek":if(bike.inspect.detached)bike.inspect.reset();bike.stop();patch({explosion:action.progress});break;
      case "level":bike.level(action.level);bike.view();break;
      case "pick":
        if(bike.parts.some(p=>p.partId===action.id)){
          bike.stop();bike.select(action.id);bike.level("local");bike.view();
        }
        break;
      case "reset":
      case "whole":
        bike.inspect.reset();
        bike.stop();
        patch({explosion:action.type==="reset"?0:bike.frame.progress,highlight:[],cameraId:""});
        home();
        break;
    }
  }
  const configuration=group?.selection;
  const profile=road?"弯把 · 2×12 · 700×"+roadWidth(configuration)+"C":configuration&&[
    configuration["slot.rear_frame"]==="full_sus_horst_29"?"软尾":"硬尾",
    configuration["slot.drivetrain_rear"]==="single_speed_kit"?"单速":
      (configuration["slot.drivetrain_front"].includes("2x")?"2×":"1×")+(configuration["slot.drivetrain_rear"].includes("12s")?"12":"11"),
    configuration["slot.wheelset"].includes("275")?"27.5″":"29″"
  ].join(" · ");
  const context=visit?.context;
  const free=context && context.step===null;
  // Keep the floating controls stable while only the scrub position changes.
  const quick=useMemo(()=>bike&&group&&<Quick bike={bike} locked={isVisit} go={t=>{choose(t);bike.stop();nav.open("tools")}}/>,
    [bike,group,id,isVisit,nav,bike?.inspect.labelled,group?.drive.supported,bike?.shifting]);
  return <div id="i1">
    <U3Shell shifting={bike?.shifting} nav={nav} parts={bike?.parts??empty} selected={id??""} level={f?.level??"assembly"}
      progress={f?.progress??0} playing={!!bike?.playing} backwards={!!bike?.backwards}
      manual={f?.camera==="manual"} loading={active&&!f} error={active?(error||bike?.error):undefined}
      send={send} explanation={bike?.shifting?(bike.riding?"正在换挡，落链后可继续拆解。":"换挡已暂停。打开操作面板，继续踩踏后完成换挡。"):specific?.spec??(road&&!id&&p===0?"点「踩踏与换挡」试双盘变速，选「看弯把」观察手变拨片。":line)}
      guideAvailable={!visit && id===rear && !missing && !reason}
      context={context?.step?{name:"后拨指南",step:context.step,total:context.total}:undefined}
      unavailable={message || (stale?"配置已变化，旧参数已失效。":(visit||id===rear)?reason || (missing?"当前整车没有可用的后拨锚点。":""):"")}
      profile={profile} road={road}
      switchBike={active&&!isVisit&&!scene.overview&&!scene.aid?switchBike:undefined}
      switchLocked={bike?.comparing||bike?.busy}
      returnLabel={scene.returnLabel}
      quick={quick}
      tools={bike&&f&&group?<Studio bike={bike} tab={tab} choose={choose} open={openDesk} close={nav.close} locked={isVisit}>{tools}</Studio>:tools} canvas={active?<canvas ref={canvas} aria-label="整车拆看"/>:null}
      notice={<>
        {location.protocol!=="file:" && <OfflineStatusBadge/>}
        <span className={limit?.whole?"i-fit-status":undefined}>
          {limit?.message ? <strong className="i-fit-note">仅示意 · {limit.message}，勿照此拆卸</strong> : "结构示意"}
          {bike?.comparing?" · 配置 B 预览":""}
          {!!f?.progress&&f.level==="assembly"&&<span>{bike?.openChain?" · 开链示意，非拆卸工序":" · 闭链可能穿过后叉，非拆卸工序"}</span>}{frontIssue?" · 转向已停用":bike?.failures.length?" · 已降级":""}
        </span>
        {!isVisit&&!nav.panel&&bike?.motion&&!f?.progress&&Object.keys(bike.motion.issues).length>0&&
          <button className="iv-ride-alert" onClick={()=>{choose("action");nav.open("tools")}}>
            {bike.motion.symptom||Object.values(bike.motion.issues)[0]} · 查看调校</button>}
        {scene.overview && bike && <div className="i-row">
          <span>{scene.overview.userMessageZh}</span>
          <button onClick={()=>guide(bike)}>开始第 1 步</button>
          <button onClick={nav.close}>关闭概览</button>
        </div>}
        {id && !isVisit && !scene.overview && !nav.panel && <button onClick={()=>{choose("learn");nav.open("tools")}}>部件百科</button>}
        {free && <button onClick={nav.close}>返回调校台</button>}
        {r && !missing && !stale && <div className="entry-reading">
          调校模拟 · {positionText(r)}
          {r.warnings.map(w=><strong key={w.code}>{w.stop?"停止":r.limits.includes(w.code)?"限制":"告警"} · {warningText(w,r)}</strong>)}
        </div>}
      </>}/>
  </div>;
}

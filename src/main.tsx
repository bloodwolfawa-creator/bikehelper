import {
  Component,
  type ReactNode,
  Suspense,
  lazy,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { createRoot } from "react-dom/client";
import {
  Move3d,
  Info,
  RotateCcw,
} from "lucide-react";
import {
  AssemblyResolver,
  defaultSelection,
  SwappableSlotRegistry,
} from "./data/assembly";
import type {
  SwappableSlotDefinition,
} from "./data/schema";
import {
  mergeChecklists,
  mergeGuides,
  mergeSymptoms,
  mergeTopics,
} from "./data/knowledge";
import { L2SubsystemRegistry } from "./engine/subsystems";
import { BenchBar,BenchTools,BenchTabs,type Tab } from "./ui/BenchPanel";
import { Workbench, CameraTools } from "./ui/Workbench";
import {
  Explorer,
  InspectionPanel,
  PrinciplePanel,
  RepairPanel,
} from "./ui/Panels";
import { TopicEntryCard, TopicPanel } from "./ui/Topics";
import { loadSafetyData } from "./ui/safety/dataBridge";
import type { SafetyData } from "./ui/safety/types";
import { registerSw } from "./pwa";
import { loadGarage } from "./utils/garageStorage";
import {resumeBuild} from "./v5/equipment/plans";
import {guide as rearGuide,inspect,resolveRear,type Visit} from "./v4/integration/pilot";

import {modes as panelMode,type View,type Panel} from "./ui/shell/u3";
import {MainLink,type Scene} from "./features/link/main";
import {PilotGuide,startStep} from "./v4/integration/PilotGuide";
import type { Destination } from "./v4/integration/Studio";
import type {Bike as SceneBike} from "./v4/integration/Bike";
import "./v4/integration/entry.css";
import { openBench, useView } from "./state";
import { isRoad, roadLabel, roadSelection, roadCogs } from "./data/road";
import { activateGarageBike, restoreGarageBike } from "./v4/integration/garage";
import { discardReplaced, type Returns } from "./v4/integration/brakeReturn";
import "./styles/workshop.css";
const DeskScene = lazy(()=>import("./v4/integration/DeskScene"));
const SafetyHubPanel = lazy(() =>
  import("./ui/safety").then((m) => ({ default: m.SafetyHubPanel })),
);
const ToolsHubPanel = lazy(() =>
  import("./ui/tools").then((m) => ({ default: m.ToolsHubPanel })),
);
const modes = ["部件百科","修车与保养","安全检车","机械原理","安全急救","实用工具"];
const variantOf = (slot: SwappableSlotDefinition, variantId: string) =>
  slot.variants.find((v) => v.variantId === variantId) ?? slot.variants[0];
interface DeskActions {
  ride:(id:string,teeth?:number)=>void;
  focusPart:(id:string,label:string)=>void;
  onActivate: typeof activateGarageBike;
  explore: (visit?:Visit)=>void;

  noticeText?:string;
}
function ToolContent({ride,focusPart,explore,noticeText,onActivate}:DeskActions) {
  const step=useView(s=>s.guideStep);
  const [terms, setTerms] = useState(false),
    [safety, setSafety] = useState<SafetyData | null>(null);
  const mode = useView((s) => s.mode),
    topic = useView((s) => s.topic),
    guide = useView((s) => s.guide),
    selection = useView((s) => s.slotSelection),
    benchId = useView((s) => s.bench),
    parts = useMemo(() => AssemblyResolver(selection), [selection]);
  const chosen=useView(s=>s.selected);
  const highlighted=useView(s=>s.highlight);
  const rearContext=!isRoad(selection)&&(guide===rearGuide.guideId || (!guide && benchId==="drivetrain_shift"));
  const reason=resolveRear(selection,rearContext && step?step:1).reason;
  const bench = useMemo(() => {
    const def = L2SubsystemRegistry.find(
      (b) => b.id === benchId && b.availableWhen(selection),
    );
    return (
      def && {
        ...def,
        parts: def.parts.filter(
          (p) => !p.availableWhen || p.availableWhen(selection),
        ).map(p=>{
          if(!isRoad(selection))return p;
          if(p.id==="l2.bb.chainring")return {...p,label:"50 / 34T 公路双盘",description:"两片齿盘随右曲柄一起转动。前拨移动链条，选用其中一片传力。"};
          if(p.id.endsWith(".cassette")||p.id==="l2.hub.cassette_stack")
            return {...p,label:"12 速公路飞轮",description:"由外向内排列 11T 至 "+roadCogs(selection)[0]+"T 共十二片飞轮，锁环在最外侧。"};
          return p;
        }),
      }
    );
  }, [benchId, selection]);
  const targetIds=bench?[...bench.parents,...highlighted]:[...highlighted,chosen];
  const localTarget=targetIds.map(k=>parts.find(p=>p.partId===k||p.baseId===k)).find(Boolean);
  // L1 ↔ L2 切换会改变文档高度，浏览器把 scrollY 钳到新的最大值，用户会落在
  // 页面底部而不是工作台。提交后立刻回顶，画布与返回入口立即可见。
  const inL2 = !!benchId;
  const [tab,choose]=useState<Tab>("动手调");
  const [big,enlarge]=useState(false), [pins,showPins]=useState(true);
  const guideOn=mode===1&&!!guide;
  useLayoutEffect(()=>{
    choose(guideOn?"指南":"动手调");
    enlarge(false);showPins(true);
  },[benchId,guideOn]);
  useLayoutEffect(()=>{document.querySelector(".tb-side")?.scrollTo(0,0)},[tab,benchId]);
  const wasInL2 = useRef(inL2);
  useLayoutEffect(() => {
    if (wasInL2.current === inL2) return;
    document.querySelector(".u3 .u2-sheet")?.scrollTo(0,0);
    wasInL2.current = inL2;
    window.scrollTo(0, 0);
  }, [inL2]);
  // The safety pack is the second half of every knowledge list, so it is
  // loaded once here and handed to the panels that merge it.
  useEffect(() => {
    let alive = true;
    loadSafetyData()
      .then((data) => alive && setSafety(data))
      .catch(() => alive && setSafety(null));

    return () => {
      alive = false;
    };
  }, []);
  const guides = useMemo(() => mergeGuides(safety?.guides ?? []), [safety]);
  const symptoms = useMemo(
    () => mergeSymptoms(safety?.symptoms ?? []),
    [safety],
  );
  const checklists = useMemo(
    () => mergeChecklists(safety?.checklists ?? []),
    [safety],
  );
  const topics = useMemo(() => mergeTopics(safety?.topics ?? []), [safety]);
  const changed = SwappableSlotRegistry.filter(
    (s) => selection[s.slotId] !== s.defaultVariantId,
  );
  return (
    <>

      {!bench&&<div className="safety">
        <Info />
        规格与扭矩以零件本体刻字或原厂手册为准；碳纤维部件严禁套用铝合金扭矩。
        本站内容为科普与检修参考，不替代执业医疗诊断：出现危及生命或难以判断的急症，立即停骑并拨打
        120。
      </div>}
      {noticeText&&<p role="status" className="entry-msg">{noticeText}</p>}
      <main data-bench={!!bench} data-big={big} data-pins={pins} className={bench?"i-business tb-zone":"i-business"}>
        {bench&&<BenchBar bench={bench} locate={rearContext ?
          <button className="tb-locate" aria-label="在整车上看后拨" disabled={!!reason||(!step&&!!guide)}
            onClick={()=>{const visit=inspect(useView.getState());if(visit)explore(visit)}}>定位</button> :
          localTarget&&<button className="tb-locate" aria-label={"在整车定位 · "+localTarget.nameZh}
            onClick={()=>focusPart(localTarget.partId,step?"返回第 "+step+" 步":"返回调校台")}>定位</button>}/>}
        <section className={bench?"tb-stage":"studio"}>
          {!bench&&
          <div className="studio-head">
            <div>
              <h1>{modes[mode]}</h1>
                <details className="config-strip"><summary>查看整车配置</summary><p>
                  {SwappableSlotRegistry.map((slot) => (
                    <span
                      key={slot.slotId}
                      className={
                        selection[slot.slotId] === slot.defaultVariantId
                          ? "config-chip config-chip--default"
                          : "config-chip config-chip--changed"
                      }
                    >
                      {slot.nameZh}
                      <b>{isRoad(selection)?roadLabel(selection,slot.slotId):variantOf(slot, selection[slot.slotId]).nameZh}</b>
                    </span>
                  ))}
                  {!isRoad(selection)&&changed.length < SwappableSlotRegistry.length && (
                    <span className="config-chip config-chip--rest">
                      {changed.length
                        ? "其余 " +
                          (SwappableSlotRegistry.length - changed.length) +
                          " 项默认"
                        : SwappableSlotRegistry.length + " 槽位默认预设"}
                    </span>
                  )}
                </p></details>
            </div>
            <div className="entry-tools">
              {localTarget && (mode===0||!!step||!!highlighted.length)&&
                <button className="entry-go" onClick={()=>focusPart(localTarget.partId,step?"返回第 "+step+" 步":"返回"+modes[mode])}>
                  在整车定位 · {localTarget.nameZh}</button>}
              {mode===0 && <details className="i-benches"><summary>零件调校</summary>
                {L2SubsystemRegistry.map(b=><button key={b.id} disabled={!b.availableWhen(selection)} onClick={()=>openBench(b.id)}>{b.title}</button>)}
              </details>}
              <details><summary>视角工具</summary><CameraTools bench={!!bench} /></details>
            </div>
            {reason && (rearContext || mode===0) && <p role="status">{reason}</p>}
          </div>}
          <Suspense fallback={<p className="note">正在装入三维工作台…</p>}>
            <DeskScene bench={bench}/>
          </Suspense>
          {bench?<BenchTools ride={ride} bench={bench} pins={pins} showPins={()=>showPins(!pins)} big={big} enlarge={()=>enlarge(!big)}/>:
            <><div className="orbit-hint"><Move3d />拖动旋转 · 滚轮或双指缩放</div><Workbench parts={parts}/></>}
        </section>
        <aside className={bench?"tb-side":undefined}>
          {bench&&<BenchTabs key={bench.id} bench={bench} tab={tab} choose={choose} guide={guideOn}/>}
          <div hidden={!!bench&&tab!=="指南"}>
            {/* A guide step can drive an L2 bench, so the player has to stay readable while one is open. */}
            <div hidden={!!bench && !(mode === 1 && guide)}>
              {topic ? (
                <TopicPanel
                  parts={parts}
                  topics={topics}
                  guides={guides}
                  symptoms={symptoms}
                  checklists={checklists}
                  safety={safety}
                />
              ) : mode === 0 ? (
                <>
                  {!guide&&<details className="i-topics"><summary>知识专题</summary>
                    <TopicEntryCard parts={parts} topics={topics} />
                  </details>}
                  <Explorer parts={parts} terms={terms} />
                  <label className="terms">
                    <input
                      type="checkbox"
                      checked={terms}
                      onChange={(e) => setTerms(e.target.checked)}
                    />
                    显示英文术语
                  </label>
                </>
              ) : mode === 1 ? (
                <>
                  {!guide&&<details className="i-topics"><summary>知识专题</summary>
                    <TopicEntryCard parts={parts} topics={topics} />
                  </details>}
                  <div id="guide-steps"><RepairPanel guides={guides} symptoms={symptoms} /></div>
                </>
              ) : mode === 2 ? (
                <InspectionPanel
                  parts={parts}
                  checklists={checklists}
                  safety={safety}
                />
              ) : mode === 3 ? (
                <PrinciplePanel parts={parts} guides={guides} />
              ) : mode === 4 ? (
                <Suspense fallback={<p className="note">正在加载安全急救…</p>}>
                  <SafetyHubPanel data={safety ?? undefined} />
                </Suspense>
              ) : (
                <Suspense fallback={<p className="note">正在加载实用工具…</p>}>
                  <ToolsHubPanel onActivate={onActivate} />
                </Suspense>
              )}
            </div>
          </div>
        </aside>
      </main>
    </>
  );
}
const Explore=lazy(()=>import("./v4/integration/Explore"));
const Lab=lazy(()=>import("./v5/Lab"));
const small=["find","guide","tools","more","slots"] as const;
type Sheet=typeof small[number];
const business:Record<number,Panel>={0:"explore",1:"repair",2:"inspect",3:"principle",5:"utilities"};
function Entry(){
  const destination=useRef<string|undefined>(undefined);
  const attachment=useRef<string|undefined>(undefined);
  const [lab,setLab]=useState(()=>!new URLSearchParams(location.search).has("structure"));
  useEffect(()=>{
    const back=(e:Event)=>{
      const id=(e as CustomEvent).detail;
      if(typeof id==="string"&&id.startsWith("tune:")){
        for(let depth=0;depth<5&&link.active;depth++)link.back();
      }
      if(typeof id==="string")attachment.current=id;
      else attachment.current="tab:车库";
      setLab(true);
    };
    window.addEventListener("bike-lab",back);
    return ()=>window.removeEventListener("bike-lab",back);
  },[]);
  const [value,receive]=useState<Scene>();
  const [link]=useState(()=>new MainLink(receive));
  const scene=value??link.current;
  const {surface,aid}=scene;
  const [focusSheet,showFocusSheet]=useState<"find"|"tools"|null>(null);
  useEffect(()=>{if(surface!=="focus")showFocusSheet(null)},[surface]);
  const [sheet,setSheet]=useState<Sheet>("find");
  const [pilot,asPilot]=useState(false);
  const [problem,notify]=useState(restored?"":"存档中的配件不兼容，已使用默认装配。");
  // Two profiles can have identical slots. A vehicle switch must also
  // discard the previous vehicle's return pose and held brake inputs.
  const changedBike=useRef(false);
  const releases=useRef<Returns>({});
  useEffect(()=>useView.subscribe((s,old)=>{
    if(s.slotSelection!==old.slotSelection)discardReplaced(releases.current,s.slotSelection);
  }),[]);
  const mountain=useRef(defaultSelection);
  const roadBike=useRef(roadSelection);
  function activate(slots:Record<string,string>){
    if(!activateGarageBike(slots))return false;
    mountain.current=defaultSelection;
    roadBike.current=roadSelection;
    releases.current={};
    changedBike.current=true;
    return true;
  }
  const [body]=useState(()=>document.createElement("div"));
  const bike=useRef<SceneBike|undefined>(undefined);
  const selection=useView(s=>s.slotSelection);
  const live=surface==="bike"||surface==="overview"||surface==="find"||surface==="focus";
  const guide=surface==="pilot" || (surface===1&&pilot&&!scene.message);
  const panel:View=aid?"aid":surface==="find"?(sheet==="slots"?"tools":sheet):surface==="focus"?focusSheet:live?null:guide?"rear":business[Number(surface)];
  const reason=resolveRear(selection).reason;
  useEffect(()=>{
    if(location.protocol!=="file:")void registerSw();
    if(new URLSearchParams(location.search).has("test"))Object.assign(window,{state:useView});
    return link.bind(window);
  },[link]);
  function close(){
    notify("");
    if(!aid&&surface==="focus"&&focusSheet){showFocusSheet(null);return}
    link.close();
  }
  function open(to:Panel){
    const b=bike.current;
    notify("");
    if(aid)return close();
    if(to==="aid"){
      if(b?.frame)b.snapshot();
      link.open(4,b);
      return;
    }
    if(surface==="focus"){
      if(to==="find"||to==="tools"){showFocusSheet(to);return}
      if(to==="guide"){showFocusSheet(null);link.back();return}
      notify("请先返回原步骤或调校台。");
      return;
    }
    if((small as readonly string[]).includes(to)){
      // U3 has four lightweight sheets over one live scene. J owns a single
      // transient history entry for all of them, including browser Back.
      if(!live){
        link.close();
        nextSheet.current=to as Sheet;
        return;
      }
      setSheet(to as Sheet);
      const bad=link.open("find",b);
      if(bad)notify(bad.message);
      return;
    }
    if(to==="rear" && !panel && b?.selected==="rear_derailleur"){
      const bad=link.open("overview",b);
      if(bad)notify(bad.message);
      return;
    }
    const id=b?.selected, host=id&&(b?.body?.knowledge.get(id)??id);
    const part=host&&AssemblyResolver(selection).find(p=>p.partId===host||p.partId===b?.parts.find(item=>item.partId===host)?.baseId);
    const mode=to==="rear"?1:panelMode[to as keyof typeof panelMode];
    const enter=()=>{
      const bad=link.open(mode,b);
      if(bad){notify(bad.message);return}
      asPilot(to==="rear"&&!reason);
      if(mode===0&&part)useView.setState({selected:part.partId,highlight:[part.partId]});
      if(to==="rear"&&!reason)startStep(1);
    };
    if(b)b.openPanel(enter);
    else enter();
  }
  const nextSheet=useRef<Sheet|undefined>(undefined);
  const trial=useRef<{id:string;teeth?:number}|undefined>(undefined);
  function ride(id:string,teeth?:number){
    trial.current={id,teeth};
    nextSheet.current="tools";
    releases.current={};
    link.ride();
  }
  function ready(mount:Scene,b:SceneBike){
    if(mount.aid)return;
    link.ready(mount,b);
    if(destination.current&&mount.surface==="bike"&&b.frame){
      const bench=destination.current;
      destination.current=undefined;
      requestAnimationFrame(()=>{
        if(bike.current===b&&L2SubsystemRegistry.some(d=>d.id===bench&&d.availableWhen(selection)))openDesk({bench});
      });
    }
    if(changedBike.current && mount.surface==="bike" && b.frame){
      b.backwards=false;
      b.frame.resumeCamera=undefined;
      changedBike.current=false;
    }
    if(nextSheet.current&&mount.surface==="bike"&&b.frame){
      const to=nextSheet.current;
      nextSheet.current=undefined;
      setSheet(to);
      link.open("find",b);
      const request=trial.current;
      trial.current=undefined;
      // Wait for the dock to reserve its safe area and finishMount to publish the bike.
      if(request)requestAnimationFrame(()=>{
        if(bike.current===b && !b.busy)b.testRide(request.id,request.teeth);
      });
    }
  }
  function openDesk(to:Destination){
    const b=bike.current;
    if(!b || surface==="focus")return;
    if(to.guide===rearGuide.guideId && !reason){open("rear");return}
    b.openPanel(()=>{
      const bad=link.open(to.guide?1:0,b);
      if(bad){notify(bad.message);return}
      asPilot(false);
      if(to.part)useView.setState({selected:to.part,highlight:[to.part]});
      if(to.bench)openBench(to.bench);
      if(to.guide)useView.setState({guide:to.guide});
    });
  }
  function locate(){
    const state=useView.getState();
    const bad=state.guide?link.locate("guide",state.guideStep):link.locate("tuning",null);
    if(bad)notify(bad.message);
  }
  function switchBike(){
    const b=bike.current;
    if(!b||b.busy||b.comparing||aid||surface!=="bike"&&surface!=="find")return;
    const road=isRoad(selection);
    if(road)roadBike.current=selection;
    else mountain.current=selection;
    // Mount a new scene. No held brake, camera, part selection, gear shift
    // or release clock from the previous model belongs to this one.
    b.openPanel(()=>{
      if(surface==="find")link.close();
      activateGarageBike(road?mountain.current:roadBike.current);
      changedBike.current=true;
      releases.current={};
      notify("");
    });
  }
  // Keep the ride controller and its drive checkpoints alive through a
  // visit to a tuning bench. A new garage bike still mounts a new session.
  const inLab=lab&&!aid;
  function resume(to:string){
    // A focused part can have both a guide and a sheet below it. Unwind
    // through MainLink so it restores the saved pose and history entry.
    for(let depth=0;depth<5&&link.active;depth++)link.back();
    showFocusSheet(null);destination.current=undefined;
    attachment.current="tab:"+to;setLab(true);
  }
  const station=<Suspense key="v5" fallback={<p role="status">正在准备车库…</p>}>
    <Lab slots={selection} active={inLab} attachment={attachment} resume={resume}
      structure={bench=>{destination.current=bench;changedBike.current=true;setLab(false)}}/>
  </Suspense>;
  if(inLab)return <div className="v5-shell">{station}</div>;
  const message=problem||scene.message||"";
  const active=live;
  // Keep local form fields and the live guide step mounted when emergency help interrupts a tool.
  const content=aid?<Suspense fallback={<p>正在加载安全急救…</p>}><SafetyHubPanel/></Suspense>:
    <div ref={node=>{if(node&&body.parentElement!==node)node.appendChild(body)}}/>;
  return <div className="v5-shell">
    {station}
    <div className="v5-structured">
    {!live&&createPortal(guide?
      <PilotGuide reverse={false} message={message} open={action=>{
        if(action==="aid")open("aid");
        else if(action==="model")locate();
        else close();
      }}/>:
      <div className="i-route"><ToolContent ride={ride} focusPart={(id,label)=>link.focusPart(id,label)} key={surface===5?"utilities":String(surface)+(scene.message??"")} onActivate={activate} explore={locate} noticeText={message}/></div>,body)}
    <Suspense fallback={<p role="status">正在装入整车…</p>}>
      <Explore key={isRoad(selection)?"road":"mtb"} switchBike={switchBike} showCompare={surface==="find"&&sheet==="slots"} openDesk={openDesk} releases={releases} initial={changedBike.current?undefined:scene.initial} scene={scene} ready={ready} event={scene.event}
        message={message} active={active} attach={b=>{bike.current=b}}
        guide={b=>{const bad=link.start(b,1);if(bad)notify(bad.message)}}
        nav={{panel,open,close,content,reason,tune:()=>openDesk({bench:L2SubsystemRegistry.find(d=>d.availableWhen(selection))?.id})}}/>
    </Suspense>
    </div>
  </div>;
}
// A missing model chunk must not take down the independently cached emergency reader.
// A fresh document retries the module graph even when the browser remembers an import failure.
class LoadBoundary extends Component<{children:ReactNode; fallback:ReactNode}> {
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true}}
  render(){return this.state.failed?this.props.fallback:this.props.children}
}
function Recovery(){
  const [aid,showAid]=useState(false);
  return <main className="i-recovery">
    <nav aria-label="整车功能">
      <strong>BikeHelper</strong>
      <button onClick={()=>showAid(!aid)}>{aid?"关闭面板":"急救"}</button>
      <button onClick={()=>location.reload()}>重试</button>
    </nav>
    <p role="alert">页面未能完整加载。请检查网络连接后重试。</p>
    {aid && <LoadBoundary fallback={<p role="alert">急救资料未能加载。请联网后重试。</p>}>
      <Suspense fallback={<p role="status">正在加载安全急救…</p>}><SafetyHubPanel/></Suspense>
    </LoadBoundary>}
  </main>;
}
const restored=restoreGarageBike();
const lastBuild=!new URLSearchParams(location.search).has("structure")&&resumeBuild();
if(lastBuild)activateGarageBike(lastBuild);
else if(!loadGarage().activeBikeId&&!new URLSearchParams(location.search).has("structure")&&
  Object.entries(defaultSelection).every(([k,v])=>useView.getState().slotSelection[k]===v))
  activateGarageBike({...defaultSelection,"slot.rear_frame":"full_sus_horst_29"});
createRoot(document.getElementById("root")!).render(<LoadBoundary fallback={<Recovery/>}><Entry /></LoadBoundary>);

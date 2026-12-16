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
  SwappableSlotRegistry,
} from "./data/assembly";
import { baseParts } from "./data/catalog";
import { partNames } from "./data/v2-ids";
import type {
  SlotVariantSpec,
  SwappableSlotDefinition,
} from "./data/schema";
import {
  mergeChecklists,
  mergeGuides,
  mergeSymptoms,
  mergeTopics,
} from "./data/knowledge";
import { variantAvailable } from "./engine/variants";
import { L2SubsystemRegistry } from "./engine/subsystems";
import { applySag } from "./engine/overlays/fittingOverlay";
import { Viewport } from "./ui/Viewport";
import { Workbench, L2WorkbenchShell, CameraTools } from "./ui/Workbench";
import {
  DetailPanel,
  Explorer,
  InspectionPanel,
  PrinciplePanel,
  RepairPanel,
} from "./ui/Panels";
import { TopicEntryCard, TopicPanel } from "./ui/Topics";
import { loadSafetyData } from "./ui/safety/dataBridge";
import type { SafetyData } from "./ui/safety/types";
import { registerSw } from "./pwa";
import {guide as rearGuide,inspect,resolveRear,type Visit} from "./v4/integration/pilot";

import {modes as panelMode,type View,type Panel} from "./ui/shell/u3";
import {MainLink,type Scene} from "./features/link/main";
import {PilotGuide,startStep} from "./v4/integration/PilotGuide";
import type { Destination } from "./v4/integration/Studio";
import type {Bike as SceneBike} from "./v4/integration/Bike";
import "./v4/integration/entry.css";
import { changeSlot, openBench, useView } from "./state";
import { activateGarageBike, restoreGarageBike } from "./v4/integration/garage";
import { discardReplaced, type Returns } from "./v4/integration/brakeReturn";
import "./styles/workshop.css";
const SafetyHubPanel = lazy(() =>
  import("./ui/safety").then((m) => ({ default: m.SafetyHubPanel })),
);
const ToolsHubPanel = lazy(() =>
  import("./ui/tools").then((m) => ({ default: m.ToolsHubPanel })),
);
const FittingOverlay = lazy(() =>
  import("./ui/tools").then((m) => ({ default: m.FittingOverlay })),
);
const modes = ["部件百科","修车与保养","安全检车","机械原理","安全急救","实用工具"];
const variantOf = (slot: SwappableSlotDefinition, variantId: string) =>
  slot.variants.find((v) => v.variantId === variantId) ?? slot.variants[0];
/** Everything a variant changes, derived from the registry so new variants need no UI code. */
function variantHints(v: SlotVariantSpec) {
  const hints: string[] = [];
  const mounted = (v.extraParts ?? []).map((p) => p.nameZh);
  if (mounted.length) hints.push("自动挂载：" + mounted.join("、"));
  const swapped: string[] = [],
    removed: string[] = [];
  for (const [from, to] of Object.entries(v.partOverrides ?? {})) {
    const name = baseParts.find((p) => p.partId === from)?.nameZh ?? from;
    if (to === null) removed.push(name);
    else swapped.push(name + " → " + (partNames[to] ?? to));
  }
  if (swapped.length) hints.push("换装：" + swapped.join("；"));
  if (removed.length) hints.push("卸下：" + removed.join("、"));
  for (const [slotId, allowed] of Object.entries(v.requires ?? {})) {
    const slot = SwappableSlotRegistry.find((s) => s.slotId === slotId);
    const names = allowed
      .map((id) => (slot ? variantOf(slot, id).nameZh : id))
      .join(" / ");
    hints.push(
      "兼容约束：" +
        (slot?.nameZh ?? slotId) +
        "需为「" +
        names +
        "」，不满足时自动回切",
    );
  }
  return hints;
}

interface DeskActions {
  focusPart:(id:string,label:string)=>void;
  onActivate: typeof activateGarageBike;
  explore: (visit?:Visit)=>void;
  slotsOpen:boolean;

  noticeText?:string;
}
function ToolContent({focusPart,explore,slotsOpen:slots,noticeText,onActivate}:DeskActions) {
  const step=useView(s=>s.guideStep);
  const [terms, setTerms] = useState(false),
    [notice, setNotice] = useState<{ slotId?: string; text: string } | null>(
      null,
    ),
    [safety, setSafety] = useState<SafetyData | null>(null);
  const mode = useView((s) => s.mode),
    topic = useView((s) => s.topic),
    guide = useView((s) => s.guide),
    selection = useView((s) => s.slotSelection),
    benchId = useView((s) => s.bench),
    parts = useMemo(() => AssemblyResolver(selection), [selection]);
  const chosen=useView(s=>s.selected);
  const highlighted=useView(s=>s.highlight);
  const rearContext=guide===rearGuide.guideId || (!guide && benchId==="drivetrain_shift");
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
        ),
      }
    );
  }, [benchId, selection]);
  const targetIds=bench?[...bench.parents,...highlighted]:[...highlighted,chosen];
  const localTarget=targetIds.map(k=>parts.find(p=>p.partId===k||p.baseId===k)).find(p=>p &&
    !["shifter_cable","shifter_left_cable","dropper_remote"].includes(p.partId));
  // L1 ↔ L2 切换会改变文档高度，浏览器把 scrollY 钳到新的最大值，用户会落在
  // 页面底部而不是工作台。提交后立刻回顶，画布与返回入口立即可见。
  const inL2 = !!benchId;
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
  /** Report what the compatibility resolver actually did, never what was asked for. */
  function applySlot(slotId: string, variantId: string) {
    const before = useView.getState().slotSelection,
      beforeParts = AssemblyResolver(before);
    changeSlot(slotId, variantId);
    const after = useView.getState().slotSelection,
      afterParts = AssemblyResolver(after);
    const notes: string[] = [];
    for (const slot of SwappableSlotRegistry) {
      if (slot.slotId === slotId || before[slot.slotId] === after[slot.slotId])
        continue;
      notes.push(
        "联动 " + slot.nameZh + " → " + variantOf(slot, after[slot.slotId]).nameZh,
      );
    }
    const added = afterParts
      .filter((p) => !beforeParts.some((b) => b.partId === p.partId))
      .map((p) => p.nameZh);
    const removed = beforeParts
      .filter((p) => !afterParts.some((a) => a.partId === p.partId))
      .map((p) => p.nameZh);
    if (added.length) notes.push("已挂载 " + added.join("、"));
    if (removed.length) notes.push("已卸下 " + removed.join("、"));
    setNotice({ slotId, text: notes.join("；") });
  }
  function resetSlots() {
    for (const slot of SwappableSlotRegistry)
      if (useView.getState().slotSelection[slot.slotId] !== slot.defaultVariantId)
        changeSlot(slot.slotId, slot.defaultVariantId);
    setNotice({ text: "已复位为默认预设" });
  }
  return (
    <>

      <div className="safety">
        <Info />
        规格与扭矩以零件本体刻字或原厂手册为准；碳纤维部件严禁套用铝合金扭矩。
        本站内容为科普与检修参考，不替代执业医疗诊断：出现危及生命或难以判断的急症，立即停骑并拨打
        120。
      </div>
      {noticeText&&<p role="status" className="entry-msg">{noticeText}</p>}
      <main data-bench={!!bench} className={slots?"i-slots":"i-business"}>
        {!slots && <section className="studio">
          <div className="studio-head">
            <div>
              {(bench||step>0&&rearContext) && <small>{rearContext && step ? "后拨指南 · 第 "+step+" / 6 步" : modes[mode]}</small>}
              <h1>{rearContext && step ? rearGuide.steps[step-1]?.titleZh : bench ? bench.title : modes[mode]}</h1>
              {bench ? (
                rearContext && step ? <a className="entry-next" href="#guide-steps" onClick={e=>{e.preventDefault();document.getElementById("guide-steps")?.scrollIntoView({block:"start"})}}>查看本步说明与安全提示 ↓</a> : <p>{bench.subtitle}</p>
              ) : (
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
                      <b>{variantOf(slot, selection[slot.slotId]).nameZh}</b>
                    </span>
                  ))}
                  {changed.length < SwappableSlotRegistry.length && (
                    <span className="config-chip config-chip--rest">
                      {changed.length
                        ? "其余 " +
                          (SwappableSlotRegistry.length - changed.length) +
                          " 项默认"
                        : SwappableSlotRegistry.length + " 槽位默认预设"}
                    </span>
                  )}
                </p></details>
              )}
            </div>
            <div className="entry-tools">
              {localTarget && !(rearContext&&bench) && (mode===0||!!step||!!highlighted.length||!!bench)&&
                <button className="entry-go" onClick={()=>focusPart(localTarget.partId,step?"返回第 "+step+" 步":bench?"返回调校台":"返回"+modes[mode])}>
                  在整车定位 · {localTarget.nameZh}</button>}
              {rearContext && bench && <button className="entry-go" disabled={!!reason||(!step && !!guide)}
                onClick={()=>{const visit=inspect(useView.getState());if(visit)explore(visit)}}>在整车上看后拨</button>}

              {!bench && mode===0 && <details className="i-benches"><summary>零件调校</summary>
                {L2SubsystemRegistry.map(b=><button key={b.id} disabled={!b.availableWhen(selection)} onClick={()=>openBench(b.id)}>{b.title}</button>)}
              </details>}
              <details><summary>视角工具</summary><CameraTools bench={!!bench} /></details>
            </div>
            {reason && (rearContext || mode===0) && <p role="status">{reason}</p>}
          </div>
          <Viewport
            parts={parts}
            bench={bench}
            applySag={applySag}
            fittingOverlay={
              <Suspense fallback={null}>
                <FittingOverlay />
              </Suspense>
            }
          />
          <div className="orbit-hint">
            <Move3d />
            拖动旋转 · 滚轮或双指缩放
          </div>
          {bench ? (
            <L2WorkbenchShell definition={bench} />
          ) : (
            <Workbench parts={parts} />
          )}
        </section>}
        <aside>
          {slots && (
            <>
              <h2>整车配置</h2>
              <p className="slot-intro">
                选择配件即更新配置。回到整车可查看换件结果。部分组件沿用示意模型。
              </p>
              <div className="slot-summary">
                {SwappableSlotRegistry.map((slot) => (
                  <div className="slot-summary__row" key={slot.slotId}>
                    <span>{slot.nameZh}</span>
                    <b>{variantOf(slot, selection[slot.slotId]).nameZh}</b>
                    {selection[slot.slotId] !== slot.defaultVariantId && (
                      <em>已改</em>
                    )}
                  </div>
                ))}
              </div>
              <div className="row slot-actions">
                <button
                  className="slot-reset"
                  disabled={!changed.length}
                  onClick={resetSlots}
                >
                  <RotateCcw />
                  复位默认预设
                </button>
                <span className="mono ml-auto">
                  已改 {changed.length} / {SwappableSlotRegistry.length}
                </span>
              </div>
              {notice && !notice.slotId && (
                <p className="note slot-notice">{notice.text}</p>
              )}
              {SwappableSlotRegistry.map((slot) => (
                <section className="slot-card" key={slot.slotId}>
                  <h3>
                    {slot.nameZh}
                    <small>{slot.nameEn}</small>
                  </h3>
                  {slot.variants.map((v) => {
                    const available = variantAvailable(v);
                    return (
                      <div className="slot-variant" key={v.variantId}>
                        <div className="slot-variant__head">
                          <button
                            disabled={!available}
                            aria-pressed={selection[slot.slotId] === v.variantId}
                            onClick={() => applySlot(slot.slotId, v.variantId)}
                          >
                            {v.nameZh}
                          </button>
                          {!available && (
                            <span className="bh-level bh-level--reserved">
                              预留
                            </span>
                          )}
                        </div>
                        {variantHints(v).map((hint) => (
                          <p className="slot-hint" key={hint}>
                            {hint}
                          </p>
                        ))}
                      </div>
                    );
                  })}
                  {notice?.slotId === slot.slotId && notice.text && (
                    <p className="note slot-notice">{notice.text}</p>
                  )}
                </section>
              ))}
            </>
          )}
          {!slots && <div>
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
            {bench && <DetailPanel bench={bench} />}
          </div>}
        </aside>
      </main>
    </>
  );
}
const Explore=lazy(()=>import("./v4/integration/Explore"));
const small=["find","guide","tools","more"] as const;
type Sheet=typeof small[number];
const business:Record<number,Panel>={0:"explore",1:"repair",2:"inspect",3:"principle",5:"utilities"};
function Entry(){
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
  function activate(slots:Record<string,string>){
    if(!activateGarageBike(slots))return false;
    releases.current={};
    changedBike.current=true;
    return true;
  }
  const [body]=useState(()=>document.createElement("div"));
  const bike=useRef<SceneBike|undefined>(undefined);
  const selection=useView(s=>s.slotSelection);
  const live=surface==="bike"||surface==="overview"||surface==="find"||surface==="focus";
  const guide=surface==="pilot" || (surface===1&&pilot&&!scene.message);
  const panel:View=aid?"aid":surface==="find"?sheet:surface==="focus"?focusSheet:live?null:guide?"rear":surface==="slots"?"slots":business[Number(surface)];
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
    const mode=to==="slots"?"slots":to==="rear"?1:panelMode[to as keyof typeof panelMode];
    const enter=()=>{
      const bad=link.open(mode,b);
      if(bad){notify(bad.message);return}
      asPilot(to==="rear"&&!reason);
      if(mode===0&&part)useView.setState({selected:part.partId,highlight:[part.partId]});
      if(to==="rear"&&!reason)startStep(1);
    };
    if(b && (mode===0 || mode==="slots"))b.openPanel(enter);
    else enter();
  }
  const nextSheet=useRef<Sheet|undefined>(undefined);
  function ready(mount:Scene,b:SceneBike){
    if(mount.aid)return;
    link.ready(mount,b);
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
  const message=problem||scene.message||"";
  const active=live;
  // Keep local form fields and the live guide step mounted when emergency help interrupts a tool.
  const content=aid?<Suspense fallback={<p>正在加载安全急救…</p>}><SafetyHubPanel/></Suspense>:
    <div ref={node=>{if(node&&body.parentElement!==node)node.appendChild(body)}}/>;
  return <>
    {!live&&createPortal(guide?
      <PilotGuide reverse={false} message={message} open={action=>{
        if(action==="aid")open("aid");
        else if(action==="model")locate();
        else close();
      }}/>:
      <div className="i-route"><ToolContent focusPart={(id,label)=>link.focusPart(id,label)} key={surface===5?"utilities":String(surface)+(scene.message??"")} onActivate={activate} explore={locate} slotsOpen={surface==="slots"} noticeText={message}/></div>,body)}
    <Suspense fallback={<p role="status">正在装入整车…</p>}>
      <Explore openDesk={openDesk} releases={releases} initial={changedBike.current?undefined:scene.initial} scene={scene} ready={ready} event={scene.event}
        message={message} active={active} attach={b=>{bike.current=b}}
        guide={b=>{const bad=link.start(b,1);if(bad)notify(bad.message)}}
        nav={{panel,open,close,content,reason}}/>
    </Suspense>
  </>;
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
createRoot(document.getElementById("root")!).render(<LoadBoundary fallback={<Recovery/>}><Entry /></LoadBoundary>);

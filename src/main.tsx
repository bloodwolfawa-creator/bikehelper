import {
  Suspense,
  lazy,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createRoot } from "react-dom/client";
import {
  Bike,
  Box,
  BookOpen,
  Calculator,
  ClipboardCheck,
  HeartPulse,
  SlidersHorizontal,
  Wrench,
  Move3d,
  X,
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
import { OfflineStatusBadge, registerSw } from "./pwa";
import { changeSlot, navigate, useView } from "./state";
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

const modes = [
  { label: "结构探索", icon: Box },
  { label: "修车与保养", icon: Wrench },
  { label: "安全检车", icon: ClipboardCheck },
  { label: "机械原理", icon: BookOpen },
  { label: "安全急救", icon: HeartPulse },
  { label: "实用工具", icon: Calculator },
];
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
function App() {
  const [slots, setSlots] = useState(false),
    [terms, setTerms] = useState(true),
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
  // L1 ↔ L2 切换会改变文档高度，浏览器把 scrollY 钳到新的最大值，用户会落在
  // 页面底部而不是工作台。提交后立刻回顶，画布与返回入口立即可见。
  const inL2 = !!benchId;
  const wasInL2 = useRef(inL2);
  useLayoutEffect(() => {
    if (wasInL2.current === inL2) return;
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
    void registerSw();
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
      <header className="app-header">
        <div className="brand">
          <Bike />
          <b>BikeHelper</b>
        </div>
        <nav>
          {modes.map(({ label, icon: Icon }, i) => (
            <button
              key={label}
              aria-current={mode === i ? "page" : undefined}
              onClick={() => {
                navigate(i);
                setSlots(false);
              }}
            >
              <Icon />
              {label}
            </button>
          ))}
        </nav>
        <OfflineStatusBadge />
        <button
          className="slot-button"
          aria-expanded={slots}
          onClick={() => setSlots(!slots)}
        >
          <SlidersHorizontal />
          槽位配置
          <span className="slot-count mono" aria-hidden="true">
            {changed.length}/{SwappableSlotRegistry.length}
          </span>
        </button>
      </header>
      <div className="safety">
        <Info />
        规格与扭矩以零件本体刻字或原厂手册为准；碳纤维部件严禁套用铝合金扭矩。
        本站内容为科普与检修参考，不替代执业医疗诊断：出现危及生命或难以判断的急症，立即停骑并拨打
        120。
      </div>
      <main>
        <section className="studio">
          <div className="studio-head">
            <div>
              <small>{bench ? "SUBSYSTEM / L2" : "ASSEMBLY / L1"}</small>
              <h1>{bench ? bench.title + "工作台" : "山地车"}</h1>
              {bench ? (
                <p>{bench.subtitle}</p>
              ) : (
                <p className="config-strip">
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
                </p>
              )}
            </div>
            <CameraTools bench={!!bench} />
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
        </section>
        <aside>
          {slots && (
            <>
              <div className="row">
                <div className="eyeline">
                  装配注册表 · {SwappableSlotRegistry.length} 槽位
                </div>
                <button
                  className="ml-auto"
                  aria-label="关闭槽位配置"
                  onClick={() => setSlots(false)}
                >
                  <X />
                </button>
              </div>
              <h2>槽位配置</h2>
              <p className="slot-intro">
                仅山地车车架几何被锁死，其余 {SwappableSlotRegistry.length}{" "}
                个槽位均可实时替换，3D 实体与知识内容同步切换。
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
          <div hidden={slots}>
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
                  <TopicEntryCard parts={parts} topics={topics} />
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
                  <TopicEntryCard parts={parts} topics={topics} />
                  <RepairPanel guides={guides} symptoms={symptoms} />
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
                  <ToolsHubPanel />
                </Suspense>
              )}
            </div>
            {bench && <DetailPanel bench={bench} />}
          </div>
        </aside>
      </main>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);

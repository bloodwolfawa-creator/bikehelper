import { useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Bike,
  Box,
  BookOpen,
  ClipboardCheck,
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
import { variantAvailable } from "./engine/variants";
import { L2SubsystemRegistry } from "./engine/subsystems";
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
import { changeSlot, navigate, useView } from "./state";
import "./styles/workshop.css";
const modes = [
  { label: "结构探索", icon: Box },
  { label: "修车与保养", icon: Wrench },
  { label: "安全检车", icon: ClipboardCheck },
  { label: "机械原理", icon: BookOpen },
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
    );
  const mode = useView((s) => s.mode),
    topic = useView((s) => s.topic),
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
      <header>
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
        规格与扭矩以零件本体刻字或原厂手册为准；碳纤维部件严禁套用铝合金扭矩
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
          <Viewport parts={parts} bench={bench} />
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
            <div hidden={!!bench}>
              {topic ? (
                <TopicPanel parts={parts} />
              ) : mode === 0 ? (
                <>
                  <TopicEntryCard parts={parts} />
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
                  <TopicEntryCard parts={parts} />
                  <RepairPanel parts={parts} />
                </>
              ) : mode === 2 ? (
                <InspectionPanel parts={parts} />
              ) : (
                <PrinciplePanel parts={parts} />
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

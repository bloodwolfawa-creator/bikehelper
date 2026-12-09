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
} from "lucide-react";
import {
  AssemblyResolver,
  SwappableSlotRegistry,
  selectedVariants,
} from "./data/assembly";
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
function App() {
  const [slots, setSlots] = useState(false),
    [terms, setTerms] = useState(true);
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
              <p>
                {bench
                  ? bench.subtitle
                  : selectedVariants(selection)
                      .map((v) => v.nameZh)
                      .join(" · ")}
              </p>
            </div>
            <CameraTools bench={!!bench} />
          </div>
          <Viewport parts={parts} bench={bench} />
          <div className="orbit-hint">
            <Move3d />
            拖动旋转 · 滚轮或双指缩放
          </div>
          {bench ? <L2WorkbenchShell definition={bench} /> : <Workbench />}
        </section>
        <aside>
          {slots && (
            <>
              <div className="row">
                <div className="eyeline">装配注册表</div>
                <button
                  className="ml-auto"
                  aria-label="关闭槽位配置"
                  onClick={() => setSlots(false)}
                >
                  <X />
                </button>
              </div>
              <h2>槽位配置</h2>
              {SwappableSlotRegistry.map((s) => (
                <section className="slot-card" key={s.slotId}>
                  <h3>{s.nameZh}</h3>
                  {s.variants.map((v) => (
                    <button
                      key={v.variantId}
                      disabled={!variantAvailable(v)}
                      aria-pressed={selection[s.slotId] === v.variantId}
                      onClick={() => changeSlot(s.slotId, v.variantId)}
                    >
                      {v.nameZh}
                      {!variantAvailable(v) ? " · 扩展预留" : ""}
                    </button>
                  ))}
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
                  <TopicEntryCard />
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
                  <TopicEntryCard />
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

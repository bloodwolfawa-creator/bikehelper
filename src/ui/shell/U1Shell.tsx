import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Bike, ChevronDown, ChevronUp, HeartPulse, SlidersHorizontal, X } from "lucide-react";
import type { AssemblyPart } from "../../data/assembly";
import { home, navigate, patch, useView } from "../../state";
import { FindParts } from "./FindParts";
import { breakpointFor } from "./layout";
import { measureLayout, type U1LayoutReport } from "./measure";
import "./shell.css";

export type PanelKey =
  | "structure"
  | "guide"
  | "inspection"
  | "principle"
  | "safety"
  | "tools"
  | "garage";
/** Panels that are a V3 mode; the rest are shell-local and leave the mode alone. */
const MODE_OF: Partial<Record<PanelKey, number>> = {
  structure: 0,
  guide: 1,
  inspection: 2,
  principle: 3,
  safety: 4,
  tools: 5,
};
const MODES: { key: PanelKey; label: string }[] = [
  { key: "structure", label: "结构探索" },
  { key: "guide", label: "修车与保养" },
  { key: "inspection", label: "安全检车" },
  { key: "principle", label: "机械原理" },
  { key: "safety", label: "安全急救" },
  { key: "tools", label: "实用工具" },
];
const MORE: { key: PanelKey; label: string }[] = [
  { key: "inspection", label: "安全检车" },
  { key: "principle", label: "机械原理" },
  { key: "tools", label: "实用工具" },
];
const TABS = [
  ["structure", "结构"],
  ["find", "找件"],
  ["guide", "指南"],
  ["tuning", "调校"],
  ["garage", "车库"],
  ["more", "更多"],
] as const;
type Tab = (typeof TABS)[number][0];

export interface U1ShellProps {
  parts: AssemblyPart[];
  canvas: React.ReactNode;
  /** 拆装与调校控制区. */
  dock: React.ReactNode;
  notice: React.ReactNode;
  title: React.ReactNode;
  cameraTools: React.ReactNode;
  slotsPanel: React.ReactNode;
  panel: (key: PanelKey) => React.ReactNode;
  offline?: React.ReactNode;
  /** Compact fallback: the dock returns to the flow under the canvas. */
  compact?: boolean;
  onLayout?: (report: U1LayoutReport) => void;
}

export function U1Shell({
  parts,
  canvas,
  dock,
  notice,
  title,
  cameraTools,
  slotsPanel,
  panel,
  offline,
  compact = false,
  onLayout,
}: U1ShellProps) {
  const root = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLDivElement>(null);
  const dockFull = useRef<HTMLDivElement>(null);
  const rail = useRef<HTMLElement>(null);
  const sheetBody = useRef<HTMLDivElement>(null);
  const mode = useView((s) => s.mode);
  const bench = useView((s) => s.bench);
  const progress = useView((s) => (s.bench ? s.spread : s.explosion));
  const [narrow, setNarrow] = useState(
    () => breakpointFor(window.innerWidth) === "narrow",
  );
  const [active, setActive] = useState<PanelKey>("structure");
  const [slots, setSlots] = useState(false);
  const [stowed, setStowed] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [tab, setTab] = useState<Tab | null>(null);
  const [shed, setShed] = useState<string[]>([]);
  const [report, setReport] = useState<U1LayoutReport | null>(null);

  useEffect(() => {
    const sync = () => setNarrow(breakpointFor(window.innerWidth) === "narrow");
    window.addEventListener("resize", sync);
    return () => window.removeEventListener("resize", sync);
  }, []);

  // A guide step or a topic can move the shared mode without going through
  // the shell, so the visible panel follows the store.
  useEffect(() => {
    const key = (Object.keys(MODE_OF) as PanelKey[]).find(
      (k) => MODE_OF[k] === mode,
    );
    if (key) setActive(key);
  }, [mode]);

  const open = (key: PanelKey) => {
    setActive(key);
    if (MODE_OF[key] !== undefined) navigate(MODE_OF[key]!);
  };

  // 进退回顶: whatever the reader scrolled before, a new bench or panel starts
  // at its own top instead of inheriting the previous scroll position.
  useEffect(() => {
    dockFull.current?.scrollTo(0, 0);
  }, [bench]);
  useEffect(() => {
    rail.current?.scrollTo(0, 0);
  }, [active, slots]);
  useEffect(() => {
    sheetBody.current?.scrollTo(0, 0);
  }, [tab, active]);

  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    let frame = 0;
    const run = () => {
      const next = measureLayout(el);
      setReport(next);
      onLayout?.(next);
      // Shed the secondary chrome once, then re-measure; the safety notice
      // and the first-aid entry are never candidates.
      if (next.insufficient && !shed.length) setShed(["head", "find"]);
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(run);
    };
    schedule();
    const observer = new ResizeObserver(schedule);
    observer.observe(el);
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("resize", schedule);
    };
  }, [onLayout, shed, stowed, expanded, tab, slots, compact, narrow, parts]);

  const sheetOpen = narrow && tab !== null && tab !== "find";
  const shedHead = shed.includes("head");
  const shedFind = shed.includes("find");
  const dockLabel = useMemo(
    () => (bench ? "工位拆解" : "整车拆解") + " " + Math.round(progress * 100) + "%",
    [bench, progress],
  );
  const progressLabel = bench ? "工位拆解" : "整车拆解";
  const setProgress = (percent: number) =>
    patch(bench ? { spread: percent / 100 } : { explosion: percent / 100 });

  return (
    <div
      className="u1"
      ref={root}
      data-u1-compact={compact ? "true" : "false"}
      data-u1-shed={shed.join(",")}
      data-u1-breakpoint={narrow ? "narrow" : "wide"}
    >
      <header className="u1-top">
        <div className="brand">
          <Bike />
          <b>BikeHelper</b>
        </div>
        {!narrow && (
          <nav className="u1-modes" aria-label="功能">
            {MODES.map((m) => (
              <button
                key={m.key}
                type="button"
                aria-current={active === m.key ? "page" : undefined}
                onClick={() => open(m.key)}
              >
                {m.label}
              </button>
            ))}
          </nav>
        )}
        {/* 急救 stays one step from the top bar and is never folded into 更多. */}
        <button
          type="button"
          className="u1-urgent"
          aria-pressed={active === "safety"}
          onClick={() => open("safety")}
        >
          <HeartPulse />
          急救
        </button>
        <button
          type="button"
          className="u1-slots"
          aria-expanded={slots}
          onClick={() => setSlots(!slots)}
        >
          <SlidersHorizontal />
          槽位
        </button>
        {offline}
      </header>
      <div className="u1-notice">{notice}</div>
      {narrow && (
        <div className="u1-findband" ref={search} hidden={shedFind}>
          <FindParts parts={parts} variant="band" />
        </div>
      )}
      <div className="u1-body">
        <section className="u1-stage">
          <div className="u1-canvas" data-u1-canvas>
            {canvas}
          </div>
          {!shedHead && (
            <div className="u1-head" data-u1-occlusion="top">
              {title}
              {cameraTools}
            </div>
          )}
          <div
            className="u1-dock"
            data-u1-occlusion="bottom"
            data-state={stowed ? "stowed" : expanded ? "expanded" : "default"}
          >
            <div className="u1-dock__bar">
              <span className="mono">{stowed ? dockLabel : "拆装与调校"}</span>
              <button
                type="button"
                className="u1-dock__stow"
                aria-expanded={!stowed}
                aria-label={stowed ? "展开控制区" : "收纳控制区"}
                onClick={() => setStowed(!stowed)}
              >
                {stowed ? <ChevronUp /> : <ChevronDown />}
                {stowed ? "展开" : "收纳"}
              </button>
            </div>
            {!stowed && (
              <div className="u1-dock__compact">
                <label className="u1-slider">
                  <span>{progressLabel}</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    aria-label={progressLabel}
                    value={Math.round(progress * 100)}
                    onChange={(e) => setProgress(+e.target.value)}
                  />
                  <b className="mono">{Math.round(progress * 100)}%</b>
                </label>
                {/* 复位视角 lives in the head; 合拢 is the separate, wider reset. */}
                <button
                  type="button"
                  onClick={() => {
                    patch({ explosion: 0, spread: 0, highlight: [], cameraId: "" });
                    home();
                  }}
                >
                  合拢
                </button>
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={() => setExpanded(!expanded)}
                >
                  {expanded ? "收起控制区" : "完整控制区"}
                </button>
              </div>
            )}
            {!stowed && expanded && (
              <div className="u1-dock__full" ref={dockFull}>
                {dock}
              </div>
            )}
          </div>
          {sheetOpen && (
            <div className="u1-sheet" data-u1-occlusion="bottom">
              <div className="u1-sheet__bar">
                <strong>
                  {tab === "more"
                    ? "更多"
                    : (MODES.find((m) => m.key === active)?.label ?? "车库")}
                </strong>
                <button
                  type="button"
                  aria-label="关闭面板"
                  onClick={() => setTab(null)}
                >
                  <X />
                </button>
              </div>
              <div className="u1-sheet__body" ref={sheetBody}>
                {tab === "more" ? (
                  <div className="u1-more">
                    {MORE.map((m) => (
                      <button key={m.key} type="button" onClick={() => open(m.key)}>
                        {m.label}
                      </button>
                    ))}
                  </div>
                ) : (
                  panel(active)
                )}
              </div>
            </div>
          )}
        </section>
        {!narrow && (
          <aside className="u1-rail" ref={rail}>
            {slots ? (
              slotsPanel
            ) : (
              <>
                <FindParts parts={parts} variant="rail" />
                <div className="u1-panel">{panel(active)}</div>
              </>
            )}
          </aside>
        )}
      </div>
      {narrow && (
        <nav className="u1-tabbar" aria-label="主导航">
          {TABS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={tab === id}
              onClick={() => {
                setTab(tab === id ? null : id);
                if (id === "structure") open("structure");
                else if (id === "guide") open("guide");
                else if (id === "garage") setActive("garage");
                else if (id === "tuning") {
                  setStowed(false);
                  setExpanded(true);
                }
                else if (id === "find")
                  search.current?.querySelector("input")?.focus();
              }}
            >
              {label}
            </button>
          ))}
        </nav>
      )}
    </div>
  );
}

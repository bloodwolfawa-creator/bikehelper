import { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ChevronRight,
  ScanLine,
  ShieldAlert,
  Wrench,
  Search,
} from "lucide-react";
import { hydraulic, mechanical, type AssemblyPart } from "../data/assembly";
import { systemNames } from "../data/catalog";
import {
  L2SubsystemRegistry,
  type L2SubsystemDefinition,
} from "../engine/subsystems";
import knowledge from "../data/parts-knowledge.json";
import guides from "../data/repair-maintenance-guides.json";
import symptoms from "../data/symptom-mappings.json";
import inspections from "../data/inspection-checklists.json";
import principles from "../data/mechanical-principles.json";
import type { PartKnowledgeEntry, RepairStep } from "../data/schema";
import { changeBrake, locate, openBench, patch, useView } from "../state";

function benchFor(id: string, brake: string) {
  return (
    brake === hydraulic &&
    L2SubsystemRegistry.find((d) => d.parents.includes(id))
  );
}
export function Explorer({
  parts,
  terms,
}: {
  parts: AssemblyPart[];
  terms: boolean;
}) {
  const s = useView(),
    p = parts.find((x) => x.partId === s.selected) ?? parts[0];
  const info = knowledge.find((k) => k.partId === p.partId) as
    | PartKnowledgeEntry
    | undefined;
  const detail = benchFor(p.partId, s.brake);
  return (
    <>
      <div className="eyeline">{systemNames[p.systemId]} / 部件百科</div>
      <h2>{p.nameZh}</h2>
      {terms && <small>{p.nameEn}</small>}
      <p>{info?.summaryZh}</p>
      <h3>自检要点</h3>
      <p>{info?.wearAndInspectionZh.join(" ")}</p>
      <details>
        <summary>进阶规格与扭矩</summary>
        <p className="mono">
          {info?.advancedSpecs.commonStandards.join(" · ")}
        </p>
        {info?.advancedSpecs.torqueSpecs.length ? (
          info.advancedSpecs.torqueSpecs.map((t) => (
            <p key={t.fastenerZh}>
              {t.applicableSpec} · {t.fastenerZh} ·{" "}
              <span className="mono">{t.rangeNm ?? "以本体刻字为准"}</span>{" "}
              <a href={t.sourceDocRef.url}>型号出处</a>
            </p>
          ))
        ) : (
          <p>此预设未指定紧固件型号，扭矩以本体刻字或原厂手册为准。</p>
        )}
      </details>
      {detail && (
        <button className="primary" onClick={() => openBench(detail.id)}>
          <ScanLine />
          进入液压碟刹 L2
        </button>
      )}
      <h3>
        整车部件 <em>{parts.length}</em>
      </h3>
      <div className="part-list">
        {Object.entries(systemNames).map(([id, name]) => (
          <details key={id} open={id === p.systemId || undefined}>
            <summary>{name}</summary>
            {parts
              .filter((x) => x.systemId === id)
              .map((x) => (
                <button
                  key={x.partId}
                  aria-pressed={x.partId === p.partId}
                  onClick={() => locate([x.partId])}
                >
                  {x.nameZh}
                  <span>
                    {benchFor(x.partId, s.brake)
                      ? "L2"
                      : [
                            "cassette",
                            "headset_assembly",
                            "wheel_rear_rim_hub",
                            "rear_derailleur",
                            "bottom_bracket",
                          ].includes(x.baseId)
                        ? "L2 预留"
                        : ""}
                  </span>
                </button>
              ))}
          </details>
        ))}
      </div>
      {!detail && s.brake === hydraulic && (
        <button
          className="primary"
          onClick={() => openBench(L2SubsystemRegistry[0].id)}
        >
          <ScanLine />
          液压碟刹工作台
        </button>
      )}
    </>
  );
}
export function DetailPanel({ bench }: { bench: L2SubsystemDefinition }) {
  const selected = useView((s) => s.detail),
    part = bench.parts.find((p) => p.id === selected);
  const entry = knowledge.find((k) => k.partId === selected);
  return (
    <>
      <div className="eyeline">L2 / 零件工作台</div>
      <h2>{part?.label ?? bench.title}</h2>
      <p>
        {entry?.summaryZh ??
          part?.description ??
          "移动捏刹把滑块，观察活塞和来令片从两侧接近碟片。偏心示意放大了间隙变化。"}
      </p>
      <h3>
        零件目录 <em>{bench.parts.length}</em>
      </h3>
      <div className="part-list">
        {bench.parts.map((p) => (
          <button
            key={p.id}
            aria-pressed={p.id === selected}
            onClick={() => patch({ detail: p.id })}
          >
            {p.label}
            <ChevronRight />
          </button>
        ))}
      </div>
    </>
  );
}
function resolved(ids: string[], parts: AssemblyPart[]) {
  return ids.map(
    (id) => parts.find((p) => p.baseId === id || p.partId === id)?.partId ?? id,
  );
}
export function RepairPanel({ parts }: { parts: AssemblyPart[] }) {
  const brake = useView((s) => s.brake);
  const [query, setQuery] = useState(""),
    [category, setCategory] = useState(""),
    [active, setActive] = useState(""),
    [index, setIndex] = useState(0);
  const requested = guides.find((g) => g.guideId === active);
  const guide =
    requested?.variant && requested.variant !== brake
      ? guides.find((g) => g.variant === brake)
      : requested;
  function visit(g: (typeof guides)[number], i: number) {
    const step = g.steps[i];
    setIndex(i);
    setActive(g.guideId);
    if (g.variant && g.variant !== brake) changeBrake(g.variant);
    const ids =
      g.variant && g.variant !== brake
        ? step.highlightPartIds
        : resolved(step.highlightPartIds, parts);
    locate(ids, step.targetExplodeLevel);
  }
  if (guide) {
    const step: RepairStep = guide.steps[index];
    return (
      <>
        <button className="back" onClick={() => setActive("")}>
          <ArrowLeft />
          全部指南
        </button>
        <h2>{guide.titleZh}</h2>
        <p className="warning">
          <ShieldAlert />
          {guide.globalSafetyBannerZh}
        </p>
        <div className="row">
          <Wrench />
          {guide.toolsRequired.join(" · ")}
        </div>
        <div className="step">
          <small>
            步骤 {index + 1} / {guide.steps.length}
          </small>
          <progress value={index + 1} max={guide.steps.length} />
          <h3>{step.titleZh}</h3>
          <p>{step.actionZh}</p>
        </div>
        {step.enterL2SubsystemId && brake === hydraulic && (
          <button onClick={() => openBench(step.enterL2SubsystemId!)}>
            <ScanLine />
            观察内部结构
          </button>
        )}
        {index === guide.steps.length - 1 && (
          <p className="note">修后复检 · {guide.postRepairCheckZh.join(" ")}</p>
        )}
        <div className="row">
          <button disabled={!index} onClick={() => visit(guide, index - 1)}>
            上一步
          </button>
          {index < guide.steps.length - 1 ? (
            <button className="primary" onClick={() => visit(guide, index + 1)}>
              下一步
              <ArrowRight />
            </button>
          ) : (
            <button className="primary" onClick={() => setActive("")}>
              完成复检
            </button>
          )}
        </div>
      </>
    );
  }
  const ids = symptoms
    .filter((s) => s.titleZh.includes(query.trim()))
    .flatMap((s) => s.possibleCauses.map((c) => c.recommendedGuideId));
  return (
    <>
      <div className="eyeline">维修指南 / 症状反查</div>
      <h2>修车与保养</h2>
      <label className="search">
        <Search />
        <input
          aria-label="搜索故障症状"
          placeholder="输入症状，例如「蹭碟」"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      <select
        aria-label="维修分类"
        value={category}
        onChange={(e) => setCategory(e.target.value)}
      >
        <option value="">所有系统</option>
        {Object.entries(systemNames).map(([id, name]) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </select>
      <div className="part-list">
        {guides
          .filter(
            (g) =>
              (!category || g.category === category) &&
              (g.titleZh.includes(query.trim()) || ids.includes(g.guideId)),
          )
          .sort(
            (a, b) => Number(b.variant === brake) - Number(a.variant === brake),
          )
          .map((g) => (
            <button key={g.guideId} onClick={() => visit(g, 0)}>
              {g.titleZh}
              <ChevronRight />
            </button>
          ))}
      </div>
    </>
  );
}
export function InspectionPanel({ parts }: { parts: AssemblyPart[] }) {
  const [id, setId] = useState(inspections[0].id),
    [checked, setChecked] = useState<Record<string, boolean>>({});
  const list = inspections.find((l) => l.id === id)!,
    key = (v: string) => id + "/" + v;
  const count = list.items.filter((i) => checked[key(i.id)]).length;
  return (
    <>
      <div className="eyeline">检车清单 / 场景</div>
      <h2>安全检车</h2>
      <select
        value={id}
        aria-label="检车场景"
        onChange={(e) => setId(e.target.value)}
      >
        {inspections.map((l) => (
          <option key={l.id} value={l.id}>
            {l.titleZh}
          </option>
        ))}
      </select>
      <h3>
        已通过 {count} / {list.items.length}
      </h3>
      <progress max={list.items.length} value={count} />
      <p className="warning">安全红线项有异常时，停骑并排除故障。</p>
      {list.items.map((i) => (
        <div className="check" key={i.id}>
          <input
            aria-label={"通过" + i.titleZh}
            type="checkbox"
            checked={!!checked[key(i.id)]}
            onChange={(e) => {
              setChecked({ ...checked, [key(i.id)]: e.target.checked });
              locate(resolved(i.targetPartIds, parts), 0);
            }}
          />
          <button onClick={() => locate(resolved(i.targetPartIds, parts), 0)}>
            <small>
              {i.severity === "safety_critical" ? "安全红线" : "体验项"}
            </small>
            <strong>{i.titleZh}</strong>
            <span>{i.actionZh}</span>
          </button>
        </div>
      ))}
    </>
  );
}
export function PrinciplePanel({ parts }: { parts: AssemblyPart[] }) {
  const [active, setActive] = useState(0),
    brake = useView((s) => s.brake),
    p = principles[active],
    cable = active === 0 && brake === mechanical;
  return (
    <>
      <div className="eyeline">原理图解 / {p.topic}</div>
      <h2>{cable ? "拉线与悬臂夹紧" : p.titleZh}</h2>
      <div className="formula">
        {cable ? "拉线 → 悬臂 → 活动片" : p.formula}
      </div>
      <p>
        {cable
          ? "刹把收紧钢索，悬臂转动并推动单侧来令片。盘片轻微挠曲，接触固定片后产生夹紧力；固定片间隙过大时行程会变长。"
          : p.body}
      </p>
      <button
        className="primary"
        onClick={() =>
          active === 0 && !cable
            ? openBench(L2SubsystemRegistry[0].id)
            : locate(resolved(p.highlightPartIds, parts), 0.24)
        }
      >
        <ScanLine />
        在模型上查看
      </button>
      <h3>原理目录</h3>
      <div className="part-list">
        {principles.map((x, i) => (
          <button
            key={x.titleZh}
            aria-pressed={i === active}
            onClick={() => {
              setActive(i);
              locate(resolved(x.highlightPartIds, parts), 0.18);
            }}
          >
            {i === 0 && brake === mechanical ? "拉线与悬臂夹紧" : x.titleZh}
            <ChevronRight />
          </button>
        ))}
      </div>
    </>
  );
}

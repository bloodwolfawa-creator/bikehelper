import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ChevronRight,
  ScanLine,
  ShieldAlert,
  Wrench,
  Search,
} from "lucide-react";
import {
  AssemblyResolver,
  legacyGuideRequirements,
  legacyPrincipleOverrides,
  SwappableSlotRegistry,
  type AssemblyPart,
} from "../data/assembly";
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
import type {
  MechanicalPrinciple,
  PartKnowledgeEntry,
  RepairGuideFlow,
  RepairStep,
} from "../data/schema";
import {
  changeSlot,
  selectDetail,
  locate,
  openBench,
  patch,
  useView,
} from "../state";

// JSON imports widen `verificationStatus` to string, so accept the loose shape.
type LooseClaim = {
  claimZh: string;
  sourceDocRef: { publisher: string; docCodeOrTitle: string; url: string };
};

function VerifiedRefs({ refs }: { refs?: LooseClaim[] }) {
  if (!refs?.length) return null;
  return (
    <details>
      <summary>一手核验口径</summary>
      {refs.map((r) => (
        <p key={r.claimZh}>
          {r.claimZh}{" "}
          <a href={r.sourceDocRef.url}>
            {r.sourceDocRef.publisher} · {r.sourceDocRef.docCodeOrTitle}
          </a>
        </p>
      ))}
    </details>
  );
}

function KnowledgeCard({ info }: { info: PartKnowledgeEntry }) {
  return (
    <>
      {" "}
      <p>{info?.summaryZh}</p>
      <p>{info?.workingPrincipleZh}</p>
      <h3>自检要点</h3>
      <p>{info?.wearAndInspectionZh.join(" ")}</p>
      <details>
        <summary>进阶规格与扭矩</summary>
        <p className="mono">
          {info?.advancedSpecs.commonStandards.join(" · ")}
        </p>
        <p>{info?.advancedSpecs.compatibilityTipsZh.join(" ")}</p>
        {info?.advancedSpecs.torqueSpecs.length ? (
          info.advancedSpecs.torqueSpecs.map((t) => (
            <p key={t.fastenerZh + t.applicableSpec}>
              {t.applicableSpec} · {t.fastenerZh} ·{" "}
              <span className="mono">{t.rangeNm ?? "以本体刻字为准"}</span>{" "}
              {t.toolSize} {t.tighteningPattern} {t.safetyNoteZh}{" "}
              {t.sourceDocRef.url ? (
                <a href={t.sourceDocRef.url}>
                  {t.sourceDocRef.publisher} · {t.sourceDocRef.docCodeOrTitle}
                </a>
              ) : (
                <span>
                  {t.sourceDocRef.publisher} · {t.sourceDocRef.docCodeOrTitle}
                </span>
              )}
            </p>
          ))
        ) : (
          <p>此预设未指定紧固件型号，扭矩以本体刻字或原厂手册为准。</p>
        )}
      </details>
      <VerifiedRefs refs={info?.advancedSpecs.verifiedRefs} />
    </>
  );
}
type BenchParent = Pick<AssemblyPart, "partId" | "baseId">;
const owns = (d: L2SubsystemDefinition, part: BenchParent) =>
  d.parents.some((id) => id === part.partId || id === part.baseId);
/** The L2 bench a part can enter right now, matched by current or base id. */
export function benchFor(part: BenchParent, selection: Record<string, string>) {
  return L2SubsystemRegistry.find(
    (d) => d.availableWhen(selection) && owns(d, part),
  );
}
/** The bench that owns this part but is switched off by the current variants. */
function benchBlocked(
  part: BenchParent,
  selection: Record<string, string>,
) {
  return L2SubsystemRegistry.find(
    (d) => !d.availableWhen(selection) && owns(d, part),
  );
}
function variantNameZh(slotId: string, selection: Record<string, string>) {
  const slot = SwappableSlotRegistry.find((s) => s.slotId === slotId);
  const id = selection[slotId];
  return slot?.variants.find((v) => v.variantId === id)?.nameZh ?? id;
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
  const detail = benchFor(p, s.slotSelection),
    blocked = detail ? undefined : benchBlocked(p, s.slotSelection);
  return (
    <>
      <div className="eyeline">{systemNames[p.systemId]} / 部件百科</div>
      <h2>{p.nameZh}</h2>
      {terms && <small>{p.nameEn}</small>}
      {info && <KnowledgeCard info={info} />}
      {detail && (
        <button className="primary" onClick={() => openBench(detail.id)}>
          <ScanLine />
          进入{detail.title} L2
        </button>
      )}
      {blocked && (
        <div className="bh-alert bh-alert--pro bh-hatch bench-blocked">
          <div>
            <span className="bh-alert__title">当前变体无 L2 工作台</span>
            「{blocked.title}」工作台不适用于当前槽位变体「
            {variantNameZh(p.slotId, s.slotSelection)}」。
          </div>
        </div>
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
                  {benchFor(x, s.slotSelection) && (
                    <span className="bh-level">进入 L2</span>
                  )}
                </button>
              ))}
          </details>
        ))}
      </div>
      <h3>
        L2 深度拆解工作台{" "}
        <em>
          {
            L2SubsystemRegistry.filter((d) => d.availableWhen(s.slotSelection))
              .length
          }
        </em>
      </h3>
      {L2SubsystemRegistry.filter(
        (d) => d !== detail && d.availableWhen(s.slotSelection),
      ).map((d) => (
        <div className="bench-entry" key={d.id}>
          <button className="primary" onClick={() => openBench(d.id)}>
            <ScanLine />
            {d.title}工作台
          </button>
          <small>{d.subtitle}</small>
        </div>
      ))}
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
      {entry ? (
        <KnowledgeCard info={entry as PartKnowledgeEntry} />
      ) : (
        <p>{part?.description ?? bench.subtitle}</p>
      )}
      <h3>
        零件目录 <em>{bench.parts.length}</em>
      </h3>
      <div className="part-list">
        {bench.parts.map((p) => (
          <button
            key={p.id}
            aria-pressed={p.id === selected}
            onClick={() => selectDetail(p.id)}
          >
            {p.label}
            <ChevronRight />
          </button>
        ))}
      </div>
    </>
  );
}
export function resolved(ids: string[], parts: AssemblyPart[]) {
  const parent = (id: string) =>
    L2SubsystemRegistry.map((d) => d.resolveParent(id, parts)).find(Boolean) ??
    id;
  return [
    ...new Set(
      ids
        .map(parent)
        .map(
          (id) => parts.find((p) => p.baseId === id || p.partId === id)?.partId,
        )
        .filter((id): id is string => !!id),
    ),
  ];
}
function findDetail(ids: string[], requested?: string) {
  const selection = useView.getState().slotSelection;
  const bench = L2SubsystemRegistry.find(
    (d) =>
      d.availableWhen(selection) &&
      (d.id === requested ||
        d.parts.some(
          (p) =>
            ids.includes(p.id) &&
            (!p.availableWhen || p.availableWhen(selection)),
        )),
  );
  if (bench)
    return {
      bench,
      id: bench.parts.find(
        (p) =>
          ids.includes(p.id) &&
          (!p.availableWhen || p.availableWhen(selection)),
      )?.id,
    };
}
function focusDetail(ids: string[], requested?: string) {
  const match = findDetail(ids, requested);
  if (!match) return;
  openBench(match.bench.id);
  if (match.id) selectDetail(match.id);
}
type GuideConfiguration = Pick<RepairGuideFlow, "guideId" | "slotRequirements">;
function requirements(g: GuideConfiguration) {
  return g.slotRequirements ?? legacyGuideRequirements[g.guideId] ?? {};
}
const categories = (id: string) =>
  symptoms
    .filter((s) => s.possibleCauses.some((c) => c.recommendedGuideId === id))
    .map((s) => s.category);
export function RepairPanel({ parts }: { parts: AssemblyPart[] }) {
  const selection = useView((s) => s.slotSelection);
  const requestedId = useView((s) => s.guide);
  const [query, setQuery] = useState(""),
    [category, setCategory] = useState(""),
    [active, setActive] = useState(""),
    [index, setIndex] = useState(0);
  const requested = guides.find((g) => g.guideId === active);
  const matches = (g: GuideConfiguration) =>
    Object.entries(requirements(g)).every(
      ([slot, id]) => selection[slot] === id,
    );
  const guide =
    requested && !matches(requested)
      ? guides.find(
          (g) =>
            legacyGuideRequirements[requested.guideId] &&
            legacyGuideRequirements[g.guideId] &&
            matches(g),
        )
      : requested;
  const current = Math.min(index, (guide?.steps.length ?? 1) - 1);
  function visit(g: (typeof guides)[number], i: number) {
    const step = g.steps[i];
    setIndex(i);
    setActive(g.guideId);
    patch({ guide: g.guideId });
    for (const [slot, id] of Object.entries(requirements(g))) {
      if (useView.getState().slotSelection[slot] !== id) changeSlot(slot, id);
    }
    const ids = resolved(
      step.highlightPartIds,
      AssemblyResolver(useView.getState().slotSelection),
    );
    locate(ids, step.targetExplodeLevel, true);
  }
  // A topic or another panel can request a guide by id; open it at step one.
  useEffect(() => {
    const g = guides.find((x) => x.guideId === requestedId);
    if (g && g.guideId !== active) visit(g, 0);
  }, [requestedId]);
  if (guide) {
    const step: RepairStep = guide.steps[current];
    return (
      <>
        <button
          className="back"
          onClick={() => {
            setActive("");
            patch({ guide: "" });
          }}
        >
          <ArrowLeft />
          全部指南
        </button>
        <h2>{guide.titleZh}</h2>
        <small>
          {guide.difficulty === "beginner" ? "入门" : "进阶"} · 约{" "}
          {guide.estimatedMinutes} 分钟
        </small>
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
            步骤 {current + 1} / {guide.steps.length}
          </small>
          <progress value={current + 1} max={guide.steps.length} />
          <h3>{step.titleZh}</h3>
          <p>{step.actionZh}</p>
          {(step.requiredTools?.length ?? 0) > 0 && step.requiredTools && (
            <small>{step.requiredTools.join(" · ")}</small>
          )}
          {step.pitfallWarningZh && (
            <p className="note">{step.pitfallWarningZh}</p>
          )}
          {step.stopAndShopConditionZh && (
            <p className="warning">{step.stopAndShopConditionZh}</p>
          )}
        </div>
        {findDetail(step.highlightPartIds, step.enterL2SubsystemId) && (
          <button
            onClick={() =>
              focusDetail(step.highlightPartIds, step.enterL2SubsystemId)
            }
          >
            <ScanLine />
            观察内部结构
          </button>
        )}
        {current === guide.steps.length - 1 && (
          <p className="note">修后复检 · {guide.postRepairCheckZh.join(" ")}</p>
        )}
        <VerifiedRefs refs={guide.verifiedRefs} />
        <div className="row">
          <button disabled={!current} onClick={() => visit(guide, current - 1)}>
            上一步
          </button>
          {current < guide.steps.length - 1 ? (
            <button
              className="primary"
              onClick={() => visit(guide, current + 1)}
            >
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
  const matched = symptoms.filter(
    (s) =>
      s.titleZh.includes(query.trim()) ||
      s.possibleCauses.some((c) => c.causeZh.includes(query.trim())),
  );
  const ids = matched.flatMap((s) =>
    s.possibleCauses.map((c) => c.recommendedGuideId),
  );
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
      {query.trim() &&
        matched
          .filter((s) => !category || s.category === category)
          .map((sym) => (
            <details key={sym.symptomId}>
              <summary>{sym.titleZh}</summary>
              {sym.possibleCauses.map((c) => (
                <p key={c.causeZh}>
                  {c.causeZh}{" "}
                  <button
                    onClick={() => locate(resolved(c.targetPartIds, parts))}
                  >
                    定位部件
                  </button>
                </p>
              ))}
            </details>
          ))}
      <div className="part-list">
        {guides
          .filter(
            (g) =>
              (!category || categories(g.guideId).includes(category)) &&
              (g.titleZh.includes(query.trim()) || ids.includes(g.guideId)),
          )
          .sort((a, b) => Number(matches(b)) - Number(matches(a)))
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
  const requestedId = useView((s) => s.checklist);
  const [id, setId] = useState(inspections[0].checklistId),
    [checked, setChecked] = useState<Record<string, boolean>>({});
  useEffect(() => {
    if (requestedId && requestedId !== id) setId(requestedId);
  }, [requestedId]);
  const list = inspections.find((l) => l.checklistId === id)!,
    key = (v: string) => id + "/" + v;
  const count = list.items.filter((i) => checked[key(i.itemId)]).length;
  return (
    <>
      <div className="eyeline">检车清单 / 场景</div>
      <h2>安全检车</h2>
      <select
        value={id}
        aria-label="检车场景"
        onChange={(e) => {
          setId(e.target.value);
          patch({ checklist: e.target.value });
        }}
      >
        {inspections.map((l) => (
          <option key={l.checklistId} value={l.checklistId}>
            {l.titleZh}
          </option>
        ))}
      </select>
      <p>{list.scenarioZh}</p>
      <h3>
        已通过 {count} / {list.items.length}
      </h3>
      <progress max={list.items.length} value={count} />
      <p className="warning">{list.globalSafetyBannerZh}</p>
      {count === list.items.length && <p>{list.completionNoteZh}</p>}
      {list.items.map((i, index) => (
        <div className="check" key={i.itemId}>
          <input
            aria-label={`${list.titleZh} · 通过第 ${index + 1} 项 · ${i.actionZh}`}
            type="checkbox"
            checked={!!checked[key(i.itemId)]}
            onChange={(e) => {
              setChecked({ ...checked, [key(i.itemId)]: e.target.checked });
              locate(resolved(i.targetPartIds, parts), 0);
            }}
          />
          <button onClick={() => locate(resolved(i.targetPartIds, parts), 0)}>
            <small
              className={
                i.severity === "safety_critical"
                  ? "bh-tag bh-tag--must"
                  : "bh-tag bh-tag--nice"
              }
            >
              {i.severity === "safety_critical" ? "安全红线" : "体验项"}
            </small>
            <strong>
              {systemNames[i.category as keyof typeof systemNames]}
            </strong>
            <span>{i.actionZh}</span>
            <span>通过条件 · {i.passCriteriaZh}</span>
            <span>异常处理 · {i.failActionZh}</span>
          </button>
        </div>
      ))}
    </>
  );
}
export function PrinciplePanel({ parts }: { parts: AssemblyPart[] }) {
  const [active, setActive] = useState(0);
  const selection = useView((s) => s.slotSelection);
  const resolve = (base: MechanicalPrinciple): MechanicalPrinciple => {
    const legacy: Record<string, MechanicalPrinciple["variantOverrides"]> =
      legacyPrincipleOverrides;
    const overrides = base.variantOverrides ?? legacy[base.principleId];
    return Object.assign(
      {},
      base,
      ...Object.values(selection).map((id) => overrides?.[id]),
    );
  };
  const p = resolve(principles[active]);
  return (
    <>
      <div className="eyeline">
        原理图解 / {active + 1} / {principles.length}
      </div>
      <h2>{p.titleZh}</h2>

      <p>{p.coreMechanismZh}</p>
      <details>
        <summary>原理与维修的联系</summary>
        <p>{p.visualCueZh}</p>
        <p>{p.analogyZh}</p>
        {p.commonMisconceptionsZh.map((m) => (
          <p key={m.misconceptionZh}>
            <strong>{m.misconceptionZh}</strong>
            <br />
            {m.correctionZh}
          </p>
        ))}
        {p.whyThisRepair.map((link) => (
          <p key={link.guideId}>
            {guides.find((g) => g.guideId === link.guideId)?.titleZh} ·{" "}
            {link.explanationZh}
          </p>
        ))}
      </details>
      <button
        className="primary"
        onClick={() =>
          findDetail(p.highlightPartIds)
            ? focusDetail(p.highlightPartIds)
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
              locate(resolved(resolve(x).highlightPartIds, parts), 0.18);
            }}
          >
            {resolve(x).titleZh}
            <ChevronRight />
          </button>
        ))}
      </div>
    </>
  );
}

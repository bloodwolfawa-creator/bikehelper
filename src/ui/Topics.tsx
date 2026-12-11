import { Suspense, lazy, useState } from "react";
import {
  ArrowLeft,
  BookOpen,
  ChevronRight,
  ClipboardCheck,
  ScanLine,
  Wrench,
} from "lucide-react";
import type { AssemblyPart } from "../data/assembly";
import { baseParts, systemNames } from "../data/catalog";
import { partNames } from "../data/v2-ids";
import type {
  InspectionChecklist,
  RepairGuideFlow,
  SymptomMapping,
  TopicDefinition,
} from "../data/schema";
import principles from "../data/mechanical-principles.json";
import { resolved } from "./Panels";
import { SafetyTopicOverlay } from "./safety/SafetyTopicOverlay";
import { toRiskDefinitions } from "./safety/riskLevels";
import type { SafetyData } from "./safety/types";
import {
  focusTopic,
  locate,
  openChecklist,
  openGuide,
  patch,
  useView,
} from "../state";

const SafetyReader = lazy(() =>
  import("./safety").then((m) => ({ default: m.SafetyReader })),
);

/** The sidebar entry point. One card per configured topic, so more topics are a data change. */
export function TopicEntryCard({
  parts,
  topics,
}: {
  parts: AssemblyPart[];
  topics: TopicDefinition[];
}) {
  const open = useView((s) => s.topic);
  return (
    <>
      {topics.map((t) => (
        <button
          className="topic-card"
          key={t.topicId}
          aria-pressed={open === t.topicId}
          onClick={() =>
            open === t.topicId ? patch({ topic: "" }) : focusTopic(t)
          }
        >
          <small>专题 · {systemNames[t.systemId]}</small>
          <strong>{t.titleZh}</strong>
          <span>{t.taglineZh}</span>
          <em>
            {
              t.focusPartIds.filter((id) =>
                parts.some((p) => p.partId === id || p.baseId === id),
              ).length
            }{" "}
            部件 · {t.guideIds.length} 流程 · {t.symptomIds.length} 症状 ·{" "}
            {t.inspectionItemIds.length} 检车项
          </em>
        </button>
      ))}
    </>
  );
}

export function TopicPanel({
  parts,
  topics,
  guides,
  symptoms,
  checklists,
  safety,
}: {
  parts: AssemblyPart[];
  topics: TopicDefinition[];
  guides: RepairGuideFlow[];
  symptoms: SymptomMapping[];
  checklists: InspectionChecklist[];
  safety: SafetyData | null;
}) {
  const id = useView((s) => s.topic),
    [chapter, setChapter] = useState(""),
    topic = topics.find((t) => t.topicId === id) ?? topics[0];
  const safetyTopic = safety?.topics.find((t) => t.topicId === topic.topicId);
  const topicPrinciples = principles.filter((p) =>
    topic.principleIds.includes(p.principleId),
  );
  const topicGuides = guides.filter((g) => topic.guideIds.includes(g.guideId));
  const topicSymptoms = symptoms.filter((s) =>
    topic.symptomIds.includes(s.symptomId),
  );
  const topicChecks = checklists.flatMap((list) =>
    list.items
      .filter((i) => topic.inspectionItemIds.includes(i.itemId))
      .map((item) => ({ list, item })),
  );
  const mounted = (partId: string) =>
    parts.find((p) => p.partId === partId || p.baseId === partId);
  const partName = (partId: string) =>
    mounted(partId)?.nameZh ??
    partNames[partId] ??
    baseParts.find((p) => p.partId === partId)?.nameZh ??
    partId;
  const focus = (ids: string[], explosion?: number) => {
    const targets = resolved(ids, parts);
    if (targets.length) locate(targets, explosion);
  };
  const missing = topic.focusPartIds.filter((partId) => !mounted(partId));

  if (chapter)
    return (
      <Suspense fallback={<p className="note">正在加载章节…</p>}>
        <SafetyReader chapterId={chapter} onBack={() => setChapter("")} />
      </Suspense>
    );

  return (
    <>
      <button className="back" onClick={() => patch({ topic: "" })}>
        <ArrowLeft />
        返回面板
      </button>
      {topics.length > 1 && (
        <div className="topic-switch" role="group" aria-label="专题切换">
          {topics.map((t) => (
            <button
              key={t.topicId}
              aria-pressed={t.topicId === topic.topicId}
              onClick={() => focusTopic(t)}
            >
              {t.titleZh}
            </button>
          ))}
        </div>
      )}
      <div className="eyeline">专题 / {systemNames[topic.systemId]}</div>
      <h2>{topic.titleZh}</h2>
      <p>{topic.taglineZh}</p>

      {safetyTopic && safety ? (
        <SafetyTopicOverlay
          topic={safetyTopic}
          checklists={safety.checklists}
          guides={safety.guides}
          symptoms={safety.symptoms}
          definitions={toRiskDefinitions(safety.riskLevels)}
          onOpenChapter={setChapter}
          onOpenGuide={openGuide}
          onLocate={(ids) => focus(ids, 0)}
        />
      ) : (
        <>
          <button className="primary" onClick={() => focusTopic(topic)}>
            <ScanLine />
            聚焦{systemNames[topic.systemId]}系统并隔离高亮
          </button>

          <h3>
            协同结构 <em>{topic.focusPartIds.length - missing.length}</em>
          </h3>
          <div className="part-list">
            {topic.focusPartIds.map((partId) => {
              const part = mounted(partId);
              return part ? (
                <button key={partId} onClick={() => locate([part.partId])}>
                  {part.nameZh}
                  <ChevronRight />
                </button>
              ) : (
                <p className="part-missing" key={partId}>
                  {partName(partId)}
                  <span>其他槽位变体</span>
                </p>
              );
            })}
          </div>
          {missing.length > 0 && (
            <p className="note">
              另有 {missing.length}{" "}
              个部件属于其他槽位变体，在槽位配置中切换后即可查看。
            </p>
          )}

          <h3>
            工作原理 <em>{topicPrinciples.length}</em>
          </h3>
          {topicPrinciples.map((p) => (
            <details key={p.principleId}>
              <summary>
                <BookOpen />
                {p.titleZh}
              </summary>
              <p>{p.coreMechanismZh}</p>
              <p>{p.analogyZh}</p>
              {p.commonMisconceptionsZh.map((m) => (
                <p key={m.misconceptionZh}>
                  <strong>{m.misconceptionZh}</strong>
                  <br />
                  {m.correctionZh}
                </p>
              ))}
              <button onClick={() => focus(p.highlightPartIds, 0.18)}>
                <ScanLine />
                在模型上查看
              </button>
            </details>
          ))}

          <h3>
            直达维修流程 <em>{topicGuides.length}</em>
          </h3>
          <div className="part-list">
            {topicGuides.map((g) => (
              <button key={g.guideId} onClick={() => openGuide(g.guideId)}>
                <Wrench />
                {g.titleZh}
                <ChevronRight />
              </button>
            ))}
          </div>

          <h3>
            相关故障症状 <em>{topicSymptoms.length}</em>
          </h3>
          {topicSymptoms.map((s) => (
            <details key={s.symptomId}>
              <summary>{s.titleZh}</summary>
              {s.possibleCauses.map((c) => (
                <p key={c.causeZh}>
                  {c.causeZh}{" "}
                  <button onClick={() => focus(c.targetPartIds)}>定位部件</button>{" "}
                  <button onClick={() => openGuide(c.recommendedGuideId)}>
                    打开流程
                  </button>
                </p>
              ))}
            </details>
          ))}

          <h3>
            相关检车项 <em>{topicChecks.length}</em>
          </h3>
          {topicChecks.map(({ list, item }) => (
            <button
              className="topic-check"
              key={item.itemId}
              onClick={() => {
                focus(item.targetPartIds, 0);
                openChecklist(list.checklistId);
              }}
            >
              <small
                className={
                  item.severity === "safety_critical"
                    ? "bh-tag bh-tag--must"
                    : "bh-tag bh-tag--nice"
                }
              >
                {item.severity === "safety_critical" ? "安全红线" : "体验项"}
              </small>
              <strong>{list.titleZh}</strong>
              <span>{item.actionZh}</span>
              <span>通过条件 · {item.passCriteriaZh}</span>
              <span className="topic-check__go">
                <ClipboardCheck />
                打开该检车清单
              </span>
            </button>
          ))}

          <h3>
            后期扩展预留 <em>{topic.extensionSlots.length}</em>
          </h3>
          {topic.extensionSlots.map((slot) => (
            <section className="slot-card" key={slot.slotId}>
              <h4>
                {slot.titleZh} <span>扩展预留</span>
              </h4>
              <p>{slot.noteZh}</p>
            </section>
          ))}
        </>
      )}
    </>
  );
}

import { RiskBadge } from "./RiskBadge";
import {
  SafetyChecklistItemView,
  type RiskDefinitions,
  type SafetyItemActions,
} from "./SafetyChecklistView";
import type {
  SafetyChecklist,
  SafetyGuide,
  SafetySymptom,
  SafetyTopic,
} from "./types";
import "../../styles/safety.css";

/**
 * 安全专题的红黄绿叠加层：等级徽章、完整章节入口、相关检车项 / 流程 / 症状，
 * 供 `Topics.tsx` 挂载。宿主的标题与标语仍由宿主渲染。
 */
export function SafetyTopicOverlay({
  topic,
  checklists,
  guides,
  symptoms,
  definitions,
  onOpenChapter,
  onOpenGuide,
  onLocate,
}: {
  topic: SafetyTopic;
  checklists: SafetyChecklist[];
  guides: SafetyGuide[];
  symptoms: SafetySymptom[];
  definitions?: RiskDefinitions;
  onOpenChapter?: (chapterId: string) => void;
} & SafetyItemActions) {
  const items = checklists.flatMap((list) =>
    list.items.filter((item) => topic.inspectionItemIds.includes(item.itemId)),
  );
  const topicGuides = guides.filter((guide) =>
    topic.guideIds.includes(guide.guideId),
  );
  const topicSymptoms = symptoms.filter((symptom) =>
    topic.symptomIds.includes(symptom.symptomId),
  );
  return (
    <div className="bh-safety-topic">
      {(topic.supportedRiskLevels?.length ?? 0) > 0 && (
        <div className="bh-safety-topic__levels">
          {topic.supportedRiskLevels!.map((level) => (
            <RiskBadge
              definition={definitions?.[level]}
              key={level}
              riskLevel={level}
            />
          ))}
        </div>
      )}
      {topic.markdownChapterId && onOpenChapter && (
        <button
          className="bh-safety-topic__chapter"
          onClick={() => onOpenChapter(topic.markdownChapterId!)}
        >
          阅读完整章节
        </button>
      )}

      {items.length > 0 && (
        <>
          <h3>
            相关检车项 <em>{items.length}</em>
          </h3>
          <ul className="bh-safety-items">
            {items.map((item) => (
              <SafetyChecklistItemView
                definitions={definitions}
                item={item}
                key={item.itemId}
                onLocate={onLocate}
                onOpenGuide={onOpenGuide}
              />
            ))}
          </ul>
        </>
      )}

      {topicGuides.length > 0 && (
        <>
          <h3>
            直达流程 <em>{topicGuides.length}</em>
          </h3>
          <div className="part-list">
            {topicGuides.map((guide) => (
              <button
                key={guide.guideId}
                onClick={() => onOpenGuide?.(guide.guideId)}
              >
                {guide.titleZh}
              </button>
            ))}
          </div>
        </>
      )}

      {topicSymptoms.length > 0 && (
        <>
          <h3>
            相关症状 <em>{topicSymptoms.length}</em>
          </h3>
          <ul className="bh-safety-items">
            {topicSymptoms.map((symptom) => (
              <li className="bh-safety-item" key={symptom.symptomId}>
                <div className="bh-safety-item__head">
                  {symptom.riskLevel && (
                    <RiskBadge
                      actionDomain={symptom.actionDomain}
                      definition={definitions?.[symptom.riskLevel]}
                      riskLevel={symptom.riskLevel}
                    />
                  )}
                  <strong>{symptom.titleZh}</strong>
                </div>
                {symptom.possibleCauses.map((cause) => (
                  <p className="bh-safety-item__action" key={cause.causeZh}>
                    {cause.causeZh}
                    {cause.emergencyStopZh && ` 立即处置 · ${cause.emergencyStopZh}`}
                  </p>
                ))}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

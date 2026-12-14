import type { InspectionChecklistItem, RiskLevel } from "../../data/schema";
import { RiskBadge, RiskBanner, RiskCard } from "./RiskBadge";
import type { RiskLevelDefinition, SafetyChecklist } from "./types";
import "../../styles/safety.css";

export type RiskDefinitions = Partial<Record<RiskLevel, RiskLevelDefinition>>;

export type SafetyItemActions = {
  onLocate?: (partIds: string[]) => void;
  onOpenGuide?: (guideId: string) => void;
};

/**
 * 单个检查项：附录 A.7 —— `riskLevel` 与 `severity` 并存时由 `riskLevel` 决定
 * 红黄绿颜色与默认动作，`severity` 只作为重要性元数据保留，不覆盖安全等级。
 */
export function SafetyChecklistItemView({
  item,
  definitions,
  onLocate,
  onOpenGuide,
}: {
  item: InspectionChecklistItem;
  definitions?: RiskDefinitions;
} & SafetyItemActions) {
  const definition = item.riskLevel ? definitions?.[item.riskLevel] : undefined;
  return (
    <li className="bh-safety-item">
      <div className="bh-safety-item__head">
        {item.riskLevel && (
          <RiskBadge
            riskLevel={item.riskLevel}
            actionDomain={item.actionDomain}
            definition={definition}
          />
        )}
        <span
          className={
            item.severity === "safety_critical"
              ? "bh-tag bh-tag--must"
              : "bh-tag bh-tag--nice"
          }
        >
          {item.severity === "safety_critical" ? "安全红线" : "体验项"}
        </span>
      </div>
      <p className="bh-safety-item__action">{item.actionZh}</p>
      <p className="bh-safety-item__criteria">通过条件 · {item.passCriteriaZh}</p>
      {item.riskLevel ? (
        <RiskCard
          riskLevel={item.riskLevel}
          actionDomain={item.actionDomain}
          definition={definition}
          body={item.failActionZh}
        />
      ) : (
        <p className="bh-safety-item__fail">不通过时 · {item.failActionZh}</p>
      )}
      {(onLocate && item.targetPartIds.length > 0) ||
      (onOpenGuide && item.recommendedGuideId) ? (
        <div className="bh-safety-item__actions">
          {onLocate && item.targetPartIds.length > 0 && (
            <button onClick={() => onLocate(item.targetPartIds)}>定位部件</button>
          )}
          {onOpenGuide && item.recommendedGuideId && (
            <button onClick={() => onOpenGuide(item.recommendedGuideId!)}>
              打开流程
            </button>
          )}
        </div>
      ) : null}
    </li>
  );
}

/** 整份安全清单的红黄绿视图，供 `Panels.tsx` 挂载。 */
export function SafetyChecklistView({
  checklist,
  definitions,
  onLocate,
  onOpenGuide,
}: {
  checklist: SafetyChecklist;
  definitions?: RiskDefinitions;
} & SafetyItemActions) {
  return (
    <section className="bh-safety-checklist">
      <h3>{checklist.titleZh}</h3>
      <p className="bh-safety-checklist__scenario">{checklist.scenarioZh}</p>
      <RiskBanner text={checklist.globalSafetyBannerZh} />
      <ul className="bh-safety-items">
        {checklist.items.map((item) => (
          <SafetyChecklistItemView
            definitions={definitions}
            item={item}
            key={item.itemId}
            onLocate={onLocate}
            onOpenGuide={onOpenGuide}
          />
        ))}
      </ul>
      <p className="bh-safety-checklist__note">{checklist.completionNoteZh}</p>
    </section>
  );
}

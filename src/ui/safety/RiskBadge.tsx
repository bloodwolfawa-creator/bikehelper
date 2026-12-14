import type { ReactNode } from "react";
import type { RiskLevel, SafetyDomainType } from "../../data/schema";
import {
  ACTION_DOMAIN_CLASS,
  ACTION_DOMAIN_COPY,
  RISK_LEVEL_COPY,
} from "./riskLevels";
import type { RiskLevelDefinition } from "./types";
import "../../styles/safety.css";

const domainClass = (riskLevel: RiskLevel, domain?: SafetyDomainType) =>
  riskLevel === "red" && domain ? ` bh-risk--${ACTION_DOMAIN_CLASS[domain]}` : "";

const cardDomainClass = (riskLevel: RiskLevel, domain?: SafetyDomainType) =>
  riskLevel === "red" && domain
    ? ` bh-risk-card--${ACTION_DOMAIN_CLASS[domain]}`
    : "";

function levelCopy(riskLevel: RiskLevel, definition?: RiskLevelDefinition) {
  return definition ?? RISK_LEVEL_COPY[riskLevel];
}

/**
 * 等级徽章：形状（CSS 统一产出）+ 文字标签双通道，色觉障碍用户不依赖颜色。
 * `riskLevel` 与 `severity` 并存时由 `riskLevel` 决定颜色（附录 A.7）。
 */
export function RiskBadge({
  riskLevel,
  actionDomain,
  definition,
  label,
}: {
  riskLevel: RiskLevel;
  actionDomain?: SafetyDomainType;
  definition?: RiskLevelDefinition;
  label?: string;
}) {
  const copy = levelCopy(riskLevel, definition);
  const domain = actionDomain ? ` · ${ACTION_DOMAIN_COPY[actionDomain].labelZh}` : "";
  return (
    <span
      className={`bh-risk bh-risk--${riskLevel}${domainClass(riskLevel, actionDomain)}`}
    >
      <span className="bh-risk__glyph" aria-hidden="true" />
      <span className="bh-risk__label">
        {label ?? copy.titleZh}
        {domain}
      </span>
    </span>
  );
}

/** 「拨打 120」实心红按钮：全站唯一允许用实心红的按钮，只允许出现在医疗急救域。 */
function EmergencyCall() {
  return (
    <a className="bh-safety-call bh-btn--emergency" href="tel:120">
      拨打 120
    </a>
  );
}

/**
 * 风险卡片：等级决定颜色与默认动作；医疗 120 / 机械停骑 / 环境熔断靠形态分流，
 * 只有医疗急救域会渲染「拨打 120」按钮。
 */
export function RiskCard({
  riskLevel,
  actionDomain,
  definition,
  title,
  body,
  children,
}: {
  riskLevel: RiskLevel;
  actionDomain?: SafetyDomainType;
  definition?: RiskLevelDefinition;
  title?: string;
  body?: string;
  children?: ReactNode;
}) {
  const copy = levelCopy(riskLevel, definition);
  return (
    <article
      className={`bh-risk-card bh-risk-card--${riskLevel}${cardDomainClass(
        riskLevel,
        actionDomain,
      )}`}
    >
      <span className="bh-risk-card__glyph" aria-hidden="true" />
      <div className="bh-risk-card__title">{title ?? copy.titleZh}</div>
      <p className="bh-risk-card__body">{body ?? copy.actionZh}</p>
      {(actionDomain === "medical" || children) && (
        <div className="bh-risk-card__action">
          {actionDomain === "medical" && <EmergencyCall />}
          {children}
        </div>
      )}
    </article>
  );
}

/** 置顶风险横幅，用于清单级全局安全提示。 */
export function RiskBanner({ text }: { text: string }) {
  return (
    <p className="bh-risk-banner bh-safety-banner">
      <span>{text}</span>
    </p>
  );
}

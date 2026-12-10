import type { RiskLevel, SafetyDomainType } from "../../data/schema";
import type { RiskLevelDefinition, RiskLevelsData } from "./types";

/**
 * IF-V3-05 §2.4：等级文案与 V2.1 附录 A.4 一致，不得改写。
 * 仅在 `risk-levels.json` 未提供定义时兜底；数据侧定义优先。
 */
export const RISK_LEVEL_COPY: Record<
  RiskLevel,
  { titleZh: string; actionZh: string; requiresStopRide: boolean }
> = {
  green: {
    titleZh: "当前可控",
    actionZh: "按方案执行并持续复核，条件恶化立即升级。",
    requiresStopRide: false,
  },
  yellow: {
    titleZh: "立即停骑评估",
    actionZh: "转移至安全处，消除风险、下撤或求医。",
    requiresStopRide: true,
  },
  red: {
    titleZh: "立即停骑并按情形呼救",
    actionZh: "执行现场安全与急救流程；危及生命或难以判断时拨打 120。",
    requiresStopRide: true,
  },
};

/** IF-V3-05 §3：三个行动域共用同一红色相，只靠形态分流。 */
export const ACTION_DOMAIN_COPY: Record<SafetyDomainType, { labelZh: string }> = {
  medical: { labelZh: "医疗急救" },
  mechanical: { labelZh: "机械停骑检修" },
  environmental: { labelZh: "环境熔断" },
};

/** 行动域修饰类只在红色上生效，`environmental` 对应契约类名 `--environment`。 */
export const ACTION_DOMAIN_CLASS: Record<SafetyDomainType, string> = {
  medical: "medical",
  mechanical: "mechanical",
  environmental: "environment",
};

/** 把 `risk-levels.json` 折成按等级索引的表，供徽章 / 卡片优先取数据侧文案。 */
export const toRiskDefinitions = (data?: RiskLevelsData) =>
  Object.fromEntries(
    (data?.riskLevels ?? []).map((definition) => [
      definition.riskLevel,
      definition,
    ]),
  ) as Partial<Record<RiskLevel, RiskLevelDefinition>>;

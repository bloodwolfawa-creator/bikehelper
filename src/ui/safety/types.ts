import type {
  InspectionChecklist,
  RepairGuideFlow,
  RiskLevel,
  SafetyDomainType,
  SymptomMapping,
  TopicDefinition,
} from "../../data/schema";
import type { SafetyDataModule } from "../contracts";

export type { RiskLevel, SafetyDomainType };

/** 附录 A.4 的全局等级定义，对应 `src/data/safety/risk-levels.json`。 */
export interface RiskLevelDefinition {
  riskLevel: RiskLevel;
  titleZh: string;
  actionZh: string;
  requiresStopRide: boolean;
  defaultAction: string;
}

export interface RiskLevelsData {
  riskLevels: RiskLevelDefinition[];
  decisionPriority?: string[];
}

/**
 * 对应 `src/data/safety/quick-nav-30s.json`：路边 30 秒总导航、所有人都不能做的事、
 * 紧急呼救 6W 速查框与院前安全科普声明。字段名即 UI 侧消费契约。
 */
export interface SafetyQuickNavData {
  titleZh: string;
  sceneOrderZh: string[];
  rows: Array<{
    riskLevel: RiskLevel;
    labelZh: string;
    signalZh: string;
    actionZh: string;
  }>;
  prohibitedZh: string;
  call6w: {
    titleZh: string;
    introZh: string;
    items: Array<{ keyZh: string; valueZh: string }>;
  };
  disclaimer: { titleZh: string; bodyZh: string };
}

/** `IF-V3-03` 的 `SafetyDataModule` 加上本模块直接消费的两份导航数据。 */
export interface SafetyData extends SafetyDataModule {
  riskLevels?: RiskLevelsData;
  quickNav?: SafetyQuickNavData;
}

export type SafetyTopic = TopicDefinition;
export type SafetyChecklist = InspectionChecklist;
export type SafetyGuide = RepairGuideFlow;
export type SafetySymptom = SymptomMapping;

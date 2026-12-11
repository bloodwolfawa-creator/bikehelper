import type {
  InspectionChecklist,
  InspectionChecklistItem,
  KnowledgeOrigin,
  RepairGuideFlow,
  RepairStep,
  RiskLevel,
  SafetyDomainType,
  SourceDocRef,
  SymptomMapping,
  SystemId,
  TopicDefinition,
  Vec3,
} from "./schema";
import rawGuides from "./repair-maintenance-guides.json";
import rawSymptoms from "./symptom-mappings.json";
import rawChecklists from "./inspection-checklists.json";
import rawTopics from "./topics.json";

/**
 * A JSON import widens `Vec3` to `number[]` and every literal union to
 * `string`, so the camera flight, the risk badges and the system filters
 * cannot use the files directly. Every pack goes through these adapters
 * instead of a cast, and an unexpected value fails loudly at load.
 */

const SYSTEM_IDS = [
  "frame_cockpit",
  "suspension",
  "braking",
  "drivetrain",
  "wheelset",
  "rider_safety",
] as const;
const RISK_LEVELS = ["green", "yellow", "red"] as const;
const ACTION_DOMAINS = ["medical", "mechanical", "environmental"] as const;
const ORIGINS = ["oem_primary", "field_practice"] as const;
const DIFFICULTIES = ["beginner", "intermediate"] as const;
const VERIFICATION = ["verified_primary", "pending_searcher_check"] as const;
const SEVERITIES = ["safety_critical", "ride_experience"] as const;
const LIKELIHOODS = ["high", "medium", "low"] as const;
const EXTENSION_STATUS = ["reserved"] as const;

function literal<T extends string>(
  value: string | undefined,
  allowed: readonly T[],
  label: string,
): T | undefined {
  if (value === undefined) return undefined;
  if (!(allowed as readonly string[]).includes(value))
    throw new Error(`未知取值「${value}」：${label}`);
  return value as T;
}

function required<T extends string>(
  value: string,
  allowed: readonly T[],
  label: string,
): T {
  return literal(value, allowed, label)!;
}

function vec3(value: number[], label: string): Vec3 {
  const [x, y, z] = value;
  if (value.length !== 3 || ![x, y, z].every(Number.isFinite))
    throw new Error(`相机预设不是有限三元组：${label}`);
  return [x, y, z];
}

/* --- 维修指南 --------------------------------------------------------------- */

interface RawStep {
  stepIndex: number;
  titleZh: string;
  actionZh: string;
  pitfallWarningZh?: string;
  stopAndShopConditionZh?: string;
  requiredTools?: string[];
  highlightPartIds: string[];
  dimOtherParts?: boolean;
  targetExplodeLevel: number;
  enterL2SubsystemId?: string;
  l2ParamsPreset?: Record<string, number>;
  cameraPreset?: { position: number[]; target: number[] };
  torqueRefIndices?: number[];
}

interface RawClaim {
  claimZh: string;
  sourceDocRef: {
    publisher: string;
    docCodeOrTitle: string;
    url: string;
    verificationStatus: string;
  };
}

export interface RawGuide {
  guideId: string;
  titleZh: string;
  difficulty: string;
  estimatedMinutes: number;
  toolsRequired: string[];
  globalSafetyBannerZh: string;
  steps: RawStep[];
  postRepairCheckZh: string[];
  knowledgeOrigin?: string;
  riskLevel?: string;
  actionDomain?: string;
  slotRequirements?: Record<string, string>;
  verifiedRefs?: RawClaim[];
}

function narrowStep(raw: RawStep, label: string): RepairStep {
  return {
    stepIndex: raw.stepIndex,
    titleZh: raw.titleZh,
    actionZh: raw.actionZh,
    highlightPartIds: [...raw.highlightPartIds],
    targetExplodeLevel: raw.targetExplodeLevel,
    ...(raw.pitfallWarningZh ? { pitfallWarningZh: raw.pitfallWarningZh } : {}),
    ...(raw.stopAndShopConditionZh
      ? { stopAndShopConditionZh: raw.stopAndShopConditionZh }
      : {}),
    ...(raw.requiredTools ? { requiredTools: [...raw.requiredTools] } : {}),
    ...(raw.dimOtherParts !== undefined
      ? { dimOtherParts: raw.dimOtherParts }
      : {}),
    ...(raw.enterL2SubsystemId
      ? { enterL2SubsystemId: raw.enterL2SubsystemId }
      : {}),
    ...(raw.l2ParamsPreset ? { l2ParamsPreset: { ...raw.l2ParamsPreset } } : {}),
    ...(raw.cameraPreset
      ? {
          cameraPreset: {
            position: vec3(raw.cameraPreset.position, label + " 相机位置"),
            target: vec3(raw.cameraPreset.target, label + " 相机目标"),
          },
        }
      : {}),
    ...(raw.torqueRefIndices
      ? { torqueRefIndices: [...raw.torqueRefIndices] }
      : {}),
  };
}

function narrowClaim(raw: RawClaim, label: string) {
  const sourceDocRef: SourceDocRef = {
    publisher: raw.sourceDocRef.publisher,
    docCodeOrTitle: raw.sourceDocRef.docCodeOrTitle,
    url: raw.sourceDocRef.url,
    verificationStatus: required(
      raw.sourceDocRef.verificationStatus,
      VERIFICATION,
      label + " 核验状态",
    ),
  };
  return { claimZh: raw.claimZh, sourceDocRef };
}

export function narrowGuide(raw: RawGuide): RepairGuideFlow {
  const label = raw.guideId;
  const knowledgeOrigin = literal(raw.knowledgeOrigin, ORIGINS, label + " 来源");
  const riskLevel = literal(raw.riskLevel, RISK_LEVELS, label + " 风险等级");
  const actionDomain = literal(
    raw.actionDomain,
    ACTION_DOMAINS,
    label + " 行动域",
  );
  return {
    guideId: raw.guideId,
    titleZh: raw.titleZh,
    difficulty: required(raw.difficulty, DIFFICULTIES, label + " 难度"),
    estimatedMinutes: raw.estimatedMinutes,
    toolsRequired: [...raw.toolsRequired],
    globalSafetyBannerZh: raw.globalSafetyBannerZh,
    steps: raw.steps.map((step) => narrowStep(step, label)),
    postRepairCheckZh: [...raw.postRepairCheckZh],
    ...(knowledgeOrigin ? { knowledgeOrigin } : {}),
    ...(riskLevel ? { riskLevel } : {}),
    ...(actionDomain ? { actionDomain } : {}),
    ...(raw.slotRequirements
      ? { slotRequirements: { ...raw.slotRequirements } }
      : {}),
    ...(raw.verifiedRefs
      ? {
          verifiedRefs: raw.verifiedRefs.map((claim) =>
            narrowClaim(claim, label),
          ),
        }
      : {}),
  };
}

export const mechanicalGuides: RepairGuideFlow[] = rawGuides.map((guide) =>
  narrowGuide(guide),
);

/**
 * The safety pack owns every id it defines, so the mechanical copy of a shared
 * id is dropped rather than rendered twice.
 */
export function mergeGuides(safety: readonly RawGuide[]): RepairGuideFlow[] {
  const owned = new Set(safety.map((guide) => guide.guideId));
  return [
    ...mechanicalGuides.filter((guide) => !owned.has(guide.guideId)),
    ...safety.map((guide) => narrowGuide(guide)),
  ];
}

/* --- 症状反查 --------------------------------------------------------------- */

interface RawCause {
  causeZh: string;
  emergencyStopZh?: string;
  likelihood: string;
  targetPartIds: string[];
  recommendedGuideId: string;
}

export interface RawSymptom {
  symptomId: string;
  titleZh: string;
  category: string;
  riskLevel?: string;
  actionDomain?: string;
  possibleCauses: RawCause[];
}

export function narrowSymptom(raw: RawSymptom): SymptomMapping {
  const label = raw.symptomId;
  const riskLevel = literal(raw.riskLevel, RISK_LEVELS, label + " 风险等级");
  const actionDomain = literal(
    raw.actionDomain,
    ACTION_DOMAINS,
    label + " 行动域",
  );
  return {
    symptomId: raw.symptomId,
    titleZh: raw.titleZh,
    category: required(raw.category, SYSTEM_IDS, label + " 系统"),
    possibleCauses: raw.possibleCauses.map((cause) => ({
      causeZh: cause.causeZh,
      likelihood: required(cause.likelihood, LIKELIHOODS, label + " 概率"),
      targetPartIds: [...cause.targetPartIds],
      recommendedGuideId: cause.recommendedGuideId,
      ...(cause.emergencyStopZh
        ? { emergencyStopZh: cause.emergencyStopZh }
        : {}),
    })),
    ...(riskLevel ? { riskLevel } : {}),
    ...(actionDomain ? { actionDomain } : {}),
  };
}

export const mechanicalSymptoms: SymptomMapping[] = rawSymptoms.map((symptom) =>
  narrowSymptom(symptom),
);

export function mergeSymptoms(
  safety: readonly RawSymptom[],
): SymptomMapping[] {
  return [
    ...mechanicalSymptoms,
    ...safety.map((symptom) => narrowSymptom(symptom)),
  ];
}

/* --- 检车清单 --------------------------------------------------------------- */

interface RawItem {
  itemId: string;
  category: string;
  targetPartIds: string[];
  severity: string;
  riskLevel?: string;
  actionDomain?: string;
  actionZh: string;
  passCriteriaZh: string;
  failActionZh: string;
  recommendedGuideId?: string;
}

export interface RawChecklist {
  checklistId: string;
  titleZh: string;
  scenarioZh: string;
  globalSafetyBannerZh: string;
  completionNoteZh: string;
  items: RawItem[];
}

function narrowItem(raw: RawItem, label: string): InspectionChecklistItem {
  const riskLevel = literal(raw.riskLevel, RISK_LEVELS, label + " 风险等级");
  const actionDomain = literal(
    raw.actionDomain,
    ACTION_DOMAINS,
    label + " 行动域",
  );
  return {
    itemId: raw.itemId,
    category:
      raw.category === "weather"
        ? "weather"
        : required(raw.category, SYSTEM_IDS, label + " 系统"),
    targetPartIds: [...raw.targetPartIds],
    severity: required(raw.severity, SEVERITIES, label + " 重要性"),
    actionZh: raw.actionZh,
    passCriteriaZh: raw.passCriteriaZh,
    failActionZh: raw.failActionZh,
    ...(riskLevel ? { riskLevel } : {}),
    ...(actionDomain ? { actionDomain } : {}),
    ...(raw.recommendedGuideId
      ? { recommendedGuideId: raw.recommendedGuideId }
      : {}),
  };
}

export function narrowChecklist(raw: RawChecklist): InspectionChecklist {
  return {
    checklistId: raw.checklistId,
    titleZh: raw.titleZh,
    scenarioZh: raw.scenarioZh,
    globalSafetyBannerZh: raw.globalSafetyBannerZh,
    completionNoteZh: raw.completionNoteZh,
    items: raw.items.map((item) => narrowItem(item, raw.checklistId)),
  };
}

export const mechanicalChecklists: InspectionChecklist[] = rawChecklists.map(
  (list) => narrowChecklist(list),
);

export function mergeChecklists(
  safety: readonly RawChecklist[],
): InspectionChecklist[] {
  return [
    ...mechanicalChecklists,
    ...safety.map((list) => narrowChecklist(list)),
  ];
}

/* --- 专题 ------------------------------------------------------------------- */

export interface RawTopic {
  topicId: string;
  titleZh: string;
  taglineZh: string;
  systemId: string;
  supportedRiskLevels?: string[];
  markdownChapterId?: string;
  focusPartIds: string[];
  principleIds: string[];
  guideIds: string[];
  symptomIds: string[];
  inspectionItemIds: string[];
  extensionSlots: Array<{
    slotId: string;
    titleZh: string;
    status: string;
    noteZh: string;
  }>;
}

export function narrowTopic(raw: RawTopic): TopicDefinition {
  const label = raw.topicId;
  return {
    topicId: raw.topicId,
    titleZh: raw.titleZh,
    taglineZh: raw.taglineZh,
    systemId: required(raw.systemId, SYSTEM_IDS, label + " 系统"),
    focusPartIds: [...raw.focusPartIds],
    principleIds: [...raw.principleIds],
    guideIds: [...raw.guideIds],
    symptomIds: [...raw.symptomIds],
    inspectionItemIds: [...raw.inspectionItemIds],
    extensionSlots: raw.extensionSlots.map((slot) => ({
      slotId: slot.slotId,
      titleZh: slot.titleZh,
      status: required(slot.status, EXTENSION_STATUS, label + " 扩展状态"),
      noteZh: slot.noteZh,
    })),
    ...(raw.supportedRiskLevels
      ? {
          supportedRiskLevels: raw.supportedRiskLevels.map((level) =>
            required(level, RISK_LEVELS, label + " 风险等级"),
          ),
        }
      : {}),
    ...(raw.markdownChapterId
      ? { markdownChapterId: raw.markdownChapterId }
      : {}),
  };
}

export const mechanicalTopics: TopicDefinition[] = rawTopics.map((topic) =>
  narrowTopic(topic),
);

export function mergeTopics(safety: readonly RawTopic[]): TopicDefinition[] {
  return [...mechanicalTopics, ...safety.map((topic) => narrowTopic(topic))];
}

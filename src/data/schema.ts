import type { Part } from "./catalog";
export type SystemId =
  | "frame_cockpit"
  | "suspension"
  | "braking"
  | "drivetrain"
  | "wheelset"
  | "rider_safety";

export type RiskLevel = "green" | "yellow" | "red";
export type SafetyDomainType = "medical" | "mechanical" | "environmental";
export type KnowledgeOrigin = "oem_primary" | "field_practice";

export type Vec3 = [number, number, number];

export interface SwappableSlotDefinition {
  slotId: string;
  nameZh: string;
  nameEn: string;
  mountPointId: string;
  mountOrigin: Vec3;
  defaultVariantId: string;
  variants: SlotVariantSpec[];
}

export interface SlotVariantSpec {
  variantId: string;
  nameZh: string;
  nameEn: string;
  availability: "implemented_v1" | "implemented_v2" | "schema_reserved";
  partIds: string[];
  partOverrides?: Record<string, string | null>;
  extraParts?: Part[];
  geometryHints?: Record<string, number>;
  armControlLabel?: string;
  requires?: Record<string, string[]>;
  descriptionZh: string;
}

export interface BikePresetManifest {
  presetId: string;
  category: "mtb";
  nameZh: string;
  nameEn: string;
  activeSlots: Record<string, string>;
  defaultL2SubsystemId: string;
}

export interface AssetBindingSpec {
  mode: "procedural" | "glb";

  proceduralGeneratorKey?: string;
  proceduralParams?: Record<string, number | string | boolean>;

  glbUrl?: string;
  glbNodeNames?: string[];
  licenseMeta: {
    license: "MIT-Original" | "CC0-1.0" | "CC-BY-4.0";
    sourceUrl?: string;
    author?: string;
    sha256Prefix?: string;
    modificationsNote?: string;
  };
}

export interface PartNodeSpec {
  partId: string;
  level: "L1" | "L2";
  parentPartId?: string;
  systemId: SystemId;
  slotId?: string;
  nameZh: string;
  nameEn: string;

  explodeStage: 0 | 1 | 2;
  explodeOffset: Vec3;
  pivotLocal?: Vec3;

  cameraFocus: { position: Vec3; target: Vec3 };
  hasL2Detail?: boolean;
  l2SubsystemId?: string;
  supportsCutaway?: boolean;
  asset: AssetBindingSpec;
}

export interface SourceDocRef {
  publisher: string;
  docCodeOrTitle: string;
  url: string;
  verificationStatus: "verified_primary" | "pending_searcher_check";
}

export interface TorqueSpecRecord {
  fastenerZh: string;
  applicableSpec: string;
  rangeNm: string | null;
  toolSize: string;
  tighteningPattern?: string;
  safetyNoteZh?: string;
  sourceDocRef: SourceDocRef;
}

/** A prose fact that has been checked against a primary document. */
export interface VerifiedClaim {
  claimZh: string;
  sourceDocRef: SourceDocRef;
}

export interface PartKnowledgeEntry {
  knowledgeOrigin?: KnowledgeOrigin;
  partId: string;
  summaryZh: string;
  workingPrincipleZh: string;
  wearAndInspectionZh: string[];
  advancedSpecs: {
    commonStandards: string[];
    compatibilityTipsZh: string[];
    torqueSpecs: TorqueSpecRecord[];
    verifiedRefs?: VerifiedClaim[];
  };
  relatedGuideIds: string[];
}

export interface SymptomMapping {
  riskLevel?: RiskLevel;
  actionDomain?: SafetyDomainType;
  symptomId: string;
  titleZh: string;
  category: SystemId;
  possibleCauses: Array<{
    causeZh: string;
    emergencyStopZh?: string;
    likelihood: "high" | "medium" | "low";
    targetPartIds: string[];
    recommendedGuideId: string;
  }>;
}

export interface RepairStep {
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
  cameraPreset?: { position: Vec3; target: Vec3 };
  torqueRefIndices?: number[];
}

export interface RepairGuideFlow {
  knowledgeOrigin?: KnowledgeOrigin;
  riskLevel?: RiskLevel;
  actionDomain?: SafetyDomainType;
  slotRequirements?: Record<string, string>;
  guideId: string;
  titleZh: string;
  difficulty: "beginner" | "intermediate";
  estimatedMinutes: number;
  toolsRequired: string[];
  globalSafetyBannerZh: string;
  steps: RepairStep[];
  postRepairCheckZh: string[];
  verifiedRefs?: VerifiedClaim[];
}

/**
 * A curated cross-system entry point. Everything the panel shows is resolved
 * from these ids, so adding a topic is a data change, not a code change.
 */
export interface TopicDefinition {
  topicId: string;
  supportedRiskLevels?: RiskLevel[];
  markdownChapterId?: string;
  titleZh: string;
  taglineZh: string;
  systemId: SystemId;
  focusPartIds: string[];
  principleIds: string[];
  guideIds: string[];
  symptomIds: string[];
  inspectionItemIds: string[];
  extensionSlots: Array<{
    slotId: string;
    titleZh: string;
    status: "reserved";
    noteZh: string;
  }>;
}

export interface MechanicalPrinciple {
  knowledgeOrigin?: KnowledgeOrigin;
  principleId: string;
  titleZh: string;
  coreMechanismZh: string;
  analogyZh: string;
  visualCueZh: string;
  highlightPartIds: string[];
  commonMisconceptionsZh: { misconceptionZh: string; correctionZh: string }[];
  whyThisRepair: {
    guideId: string;
    stepIndexes: number[];
    explanationZh: string;
  }[];
  variantOverrides?: Record<
    string,
    Partial<Omit<MechanicalPrinciple, "principleId" | "variantOverrides">>
  >;
}

export interface InspectionChecklistItem {
  itemId: string;
  category: SystemId | "weather";
  severity: "safety_critical" | "ride_experience";
  targetPartIds: string[];
  riskLevel?: RiskLevel;
  actionDomain?: SafetyDomainType;
  actionZh: string;
  passCriteriaZh: string;
  failActionZh: string;
  recommendedGuideId?: string;
}

export interface InspectionChecklist {
  checklistId: string;
  titleZh: string;
  scenarioZh: string;
  globalSafetyBannerZh: string;
  items: InspectionChecklistItem[];
  completionNoteZh: string;
}

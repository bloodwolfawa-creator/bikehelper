export type SystemId =
  | "frame_cockpit"
  | "suspension"
  | "braking"
  | "drivetrain"
  | "wheelset";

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
  availability: "implemented_v1" | "schema_reserved";
  partIds: string[];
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

export interface TorqueSpecRecord {
  fastenerZh: string;
  applicableSpec: string;
  rangeNm: string | null;
  toolSize: string;
  tighteningPattern?: string;
  safetyNoteZh?: string;
  sourceDocRef: {
    publisher: string;
    docCodeOrTitle: string;
    url: string;
    verificationStatus: "verified_primary" | "pending_searcher_check";
  };
}

export interface PartKnowledgeEntry {
  partId: string;
  summaryZh: string;
  workingPrincipleZh: string;
  wearAndInspectionZh: string[];
  advancedSpecs: {
    commonStandards: string[];
    compatibilityTipsZh: string[];
    torqueSpecs: TorqueSpecRecord[];
  };
  relatedGuideIds: string[];
}

export interface SymptomMapping {
  symptomId: string;
  titleZh: string;
  category: SystemId;
  possibleCauses: Array<{
    causeZh: string;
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
  cameraPreset?: { position: Vec3; target: Vec3 };
  torqueRefIndices?: number[];
}

export interface RepairGuideFlow {
  guideId: string;
  titleZh: string;
  difficulty: "beginner" | "intermediate";
  estimatedMinutes: number;
  toolsRequired: string[];
  globalSafetyBannerZh: string;
  steps: RepairStep[];
  postRepairCheckZh: string[];
}

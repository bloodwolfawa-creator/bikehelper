import type { ComponentType } from "react";
import type { RepairGuideFlow, RepairStep, InspectionChecklist, TopicDefinition,
  SymptomMapping, PartKnowledgeEntry, MechanicalPrinciple } from "../data/schema";
import type { L2Params, L2SubsystemDefinition, SimulationState } from "../engine/subsystems/types";
import type { simulatorParamKeys } from "../data/v3-ids";
import type { Unit } from "../engine/sceneTypes";

export type SimulatorId = keyof typeof simulatorParamKeys;
export type SimulatorParam<K extends SimulatorId> = typeof simulatorParamKeys[K][number];

export interface SimulatorModule<K extends SimulatorId> {
  bench: L2SubsystemDefinition & { id: K };
  Hud: ComponentType<{
    params: L2Params;
    onChange: (key: SimulatorParam<K>, value: number) => void;
    state: SimulationState;
  }>;
}

export interface SafetyDataModule {
  topics: TopicDefinition[];
  checklists: InspectionChecklist[];
  guides: RepairGuideFlow[];
  symptoms: SymptomMapping[];
}
export interface V3SlotModules {
  simulators: { [K in SimulatorId]: () => Promise<SimulatorModule<K>> };
  guidePlayer: () => Promise<{
    applyStep: (guide: RepairGuideFlow, step: RepairStep) => void;
    GuidePlayerBar: ComponentType<{ guide: RepairGuideFlow }>;
    SymptomCauseList: ComponentType<{ symptom: SymptomMapping }>;
  }>;
  tools: () => Promise<{
    ToolsHubPanel: ComponentType;
    FittingOverlay: ComponentType;
    applySag: (unit: Unit, fraction: number) => void;
  }>;
  safetyData: () => Promise<SafetyDataModule>;
  safetyReader: () => Promise<{ SafetyHubPanel: ComponentType }>;
  knowledge: () => Promise<{
    parts: PartKnowledgeEntry[];
    guides: RepairGuideFlow[];
    symptoms: SymptomMapping[];
    principles: MechanicalPrinciple[];
  }>;
  pwa: () => Promise<{ registerSw: () => Promise<void>; OfflineStatusBadge: ComponentType }>;
}

import type { ComponentType } from "react";
import type { RepairGuideFlow, InspectionChecklist, TopicDefinition,
  SymptomMapping } from "../data/schema";
import type { L2Params, L2SubsystemDefinition, SimulationState } from "../engine/subsystems/types";
import type { simulatorParamKeys } from "../data/v3-ids";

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

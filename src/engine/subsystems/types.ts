import type { MeshStandardMaterial, Object3D } from "three";
import type { AssemblyPart } from "../../data/assembly";
import type { Vec3 } from "../../data/schema";
import type { Fabricator } from "../geometry";
import type { Unit } from "../sceneTypes";

export type L2Params = Record<string, number>;
interface ControlBase {
  key: string;
  label: string;
  initial: number;
}
export type L2ControlSpec = ControlBase & (
  | { kind: "slider" | "toggle" }
  | { kind: "segmented"; options: readonly { value: number; label: string }[] }
);
export interface SimulationState {
  readings: Record<string, number>;
  warnings: readonly { code: string; messageZh: string; stop: boolean }[];
}
export interface DetailPart {
  id: string;
  label: string;
  description: string;
  axis: Vec3;
  // For an existing subassembly, bind its pivoted Object3D instead of baking it.
  subPartId?: string;
  build?: (fabricator: Fabricator, selection?:Record<string,string>) => void;
  availableWhen?: (selection: Record<string, string>) => boolean;
}
export interface L2SubsystemDefinition {
  id: string;
  title: string;
  subtitle: string;
  parents: string[];
  parts: DetailPart[];
  controls: L2ControlSpec[];
  evaluateState?: (params: L2Params) => SimulationState;
  defaultCamera: {
    target: Vec3;
    direction: Vec3;
    width: number;
    height: number;
  };
  availableWhen: (selection: Record<string, string>) => boolean;
  resolveParent: (id: string, parts: AssemblyPart[]) => string | undefined;
  buildGroups?: (selection: Record<string, string>) => Unit[];
  animate: (unit: Unit, params: L2Params, dt: number) => void;
}
export interface SubPartBinding {
  id: string;
  object: Object3D;
  materials: MeshStandardMaterial[];
  origin: Vec3;
  axis: Vec3;
}

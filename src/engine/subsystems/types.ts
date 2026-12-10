import type { MeshStandardMaterial, Object3D } from "three";
import type { AssemblyPart } from "../../data/assembly";
import type { Vec3 } from "../../data/schema";
import type { Fabricator } from "../geometry";
import type { Unit } from "../sceneTypes";

export type L2Params = Record<string, number>;
export interface L2ControlSpec {
  key: string;
  kind: "slider" | "toggle";
  label: string;
  initial: number;
}
export interface DetailPart {
  id: string;
  label: string;
  description: string;
  axis: Vec3;
  // For an existing subassembly, bind its pivoted Object3D instead of baking it.
  subPartId?: string;
  build?: (fabricator: Fabricator) => void;
  availableWhen?: (selection: Record<string, string>) => boolean;
}
export interface L2SubsystemDefinition {
  id: string;
  title: string;
  subtitle: string;
  parents: string[];
  parts: DetailPart[];
  controls: L2ControlSpec[];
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

import type { Matrix4, Texture } from "three";
import type { SystemId, Vec3 } from "../../data/schema";
import type { Unit } from "../../engine/sceneTypes";
import type { SimulationState } from "../../engine/subsystems/types";

export const interfaceVersion = "1.1";
export const baseline = "22ad1e3f90c9add744cad96e0e6f5e7d3823583d16d033f11154a3588ebab3dc";

export interface Source {
  ref: string;
  difference: string;
  accuracy: "fixture" | "A" | "B" | "unknown";
  license: string;
  rights: Record<"view" | "adapt" | "redistribute", "yes" | "no" | "unknown">;
}

// IF01. Column-major matrices, as returned by THREE.Matrix4.toArray().
export type Matrix = Matrix4["elements"];
export type Space = "bike" | "headset_threadless";
export interface Part {
  partId: string;
  parentId: string | null;
  assembly: SystemId;
  slotId: string;
  variantId: string | null;
  space: Space;
  /** Host in another space. Never a matrix parent. */
  hostId?: string;
  local: Matrix;
  world: Matrix;
  rest: Matrix;
  pivotLocal: Vec3;
  axisLocal: Vec3;
  mates: string[];
  dependsOn: string[];
  visibleBox: { min: Vec3; max: Vec3 };
  source: Source;
}

// IF02. Slots refer to source materials unless the user explicitly selects a finish.
export interface Surface {
  slot: string;
  colorLinear: Vec3;
  metalness: number;
  roughness: number;
  maps: { usage: string; textureId: string; colorSpace: Texture["colorSpace"]; uv: number }[];
}
export interface Asset {
  assetId: string;
  lod: "builtin" | "low" | "high";
  payload: { sha256: string; bytes: number } | null; // null only for built-ins
  nodes: { path: string; partId: string; slots: string[] }[];
  surfaces: Surface[];
  fallbackId: string;
  source: Source;
}
export interface Lease {
  units: Unit[];
  release(): void;
}
export type AssetUse = keyof Source["rights"];
export type LoadAsset = (asset: Asset, signal: AbortSignal, finishId?: string) => Promise<Lease>;

// IF03. CSS pixels relative to the canvas.
export interface Rect { x: number; y: number; width: number; height: number }
export type CameraOwner = "auto" | "manual" | "guide" | "bench";
export type ResetScope = "view" | "assembly";
export interface Interaction {
  safeArea: Rect;
  occlusions: Rect[];
  selectedId: string | null;
  level: "assembly" | "local" | "part";
  progress: number;
  order: string[];
  anchors: readonly Part[];
  camera: CameraOwner;
  /** Dedicated owner to resume when a manual gesture ends with a reset. */
  resumeCamera?: "guide" | "bench";
}
export type Offsets = ReadonlyMap<string, Matrix4>;
export interface Adapters {
  load?: LoadAsset;
  motion?: (frame: Interaction, paused: ReadonlySet<string>) => Offsets;
  explode?: (frame: Interaction) => Offsets;
  fit?: (frame: Interaction, world: ReadonlyMap<string, Matrix4>) => { position: Vec3; target: Vec3 };
}

// IF04. Public gears and steps are one-based, independent of solver indices.
export interface Tuning {
  configId: string;
  targetGear: number;
  selectedGear: number;
  actualGear: number;
  teeth: number;
  gapMm: number;
  simulationBandMm: readonly [number, number];
  modelReference: string | null;
  limits: string[];
  warnings: SimulationState["warnings"];
  step: number | null;
  event: "adjust" | "step" | "replay";
}

// IF05. Keep review data out of the rendering layer.
export interface Link {
  partId: string;
  kind: "guide" | "symptom" | "principle" | "tuning";
  contentId: string;
  step: number | null;
  anchorId: string;
  variants: Record<string, string[]>;
  returnTo: { route: string; selectedId: string; camera: CameraOwner; progress: number };
  compatibility: { status: "unknown" } | { status: "allowed" | "blocked"; basis: string };
  metadata: { review: "pending" | "checked"; sources: string[] };
}

// IF06. Generated after commit, outside the tree to avoid a self-referential hash.
export interface Evidence {
  baseline: string;
  candidate: string;
  inputs: string[];
  lineage: string[];
  paths: string[];
  environment: Record<string, string>;
  checks: { command: string; expected: string; actual: string; logs: string[]; screenshots: string[] }[];
  untested: string[];
  rollback: string;
  owners: Record<string, string>;
}

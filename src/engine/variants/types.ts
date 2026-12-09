import type { AssemblyPart } from "../../data/assembly";
import type { Unit } from "../sceneTypes";

// Return undefined for parts handled by the base recipe (including unchanged parts).
export type VariantBuilder = (
  part: AssemblyPart,
  assembly: readonly AssemblyPart[],
) => Unit[] | undefined;

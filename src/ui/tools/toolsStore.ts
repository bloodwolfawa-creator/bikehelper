import { create } from "zustand";
import type { SaddleCoefficient } from "../../utils/calculators";

/** What the 3D fitting overlay draws; shared by the panel and the canvas. */
export interface FittingOverlayParams {
  inseamMm: number | null;
  coefficient: SaddleCoefficient;
  showSaddle: boolean;
  showHeel: boolean;
  showKops: boolean;
  showLever: boolean;
}

interface ToolsState {
  fitting: FittingOverlayParams;
  setFitting: (patch: Partial<FittingOverlayParams>) => void;
}

/**
 * The overlay lives in the canvas root while the panel lives in the app root,
 * so the two share a store instead of props.
 */
export const useTools = create<ToolsState>((set) => ({
  fitting: {
    inseamMm: null,
    coefficient: 0.88,
    showSaddle: true,
    showHeel: true,
    showKops: true,
    showLever: true,
  },
  setFitting: (patch) => set((s) => ({ fitting: { ...s.fitting, ...patch } })),
}));

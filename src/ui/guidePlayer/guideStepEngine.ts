import {
  AssemblyResolver,
  legacyGuideRequirements,
  type AssemblyPart,
} from "../../data/assembly";
import type { RepairGuideFlow, RepairStep } from "../../data/schema";
import {
  L2SubsystemRegistry,
  type L2SubsystemDefinition,
} from "../../engine/subsystems";
import { changeSlot, home, locate, openBench, patch, useView } from "../../state";

type GuideConfiguration = Pick<RepairGuideFlow, "guideId" | "slotRequirements">;

/** How long a replayed step sits in its neutral pose before it re-runs. */
const REPLAY_RESET_MS = 180;
let pendingReplay: number | undefined;

/** The slot variants a guide needs before the parts its steps name exist. */
export function guideRequirements(
  guide: GuideConfiguration,
): Record<string, string> {
  return guide.slotRequirements ?? legacyGuideRequirements[guide.guideId] ?? {};
}

/**
 * Authored ids may name a base part, a variant part or an L2 detail part.
 * Map each onto the id the live assembly actually carries.
 */
export function resolvePartIds(ids: string[], parts: AssemblyPart[]): string[] {
  const parent = (id: string) =>
    L2SubsystemRegistry.map((d) => d.resolveParent(id, parts)).find(Boolean) ??
    id;
  return [
    ...new Set(
      ids
        .map(parent)
        .map(
          (id) => parts.find((p) => p.baseId === id || p.partId === id)?.partId,
        )
        .filter((id): id is string => !!id),
    ),
  ];
}

/** The L2 bench a step asks for, when the current variants allow it. */
export function availableBench(
  id: string | undefined,
): L2SubsystemDefinition | undefined {
  if (!id) return undefined;
  const selection = useView.getState().slotSelection;
  return L2SubsystemRegistry.find(
    (d) => d.id === id && d.availableWhen(selection),
  );
}

export function cancelReplay() {
  if (pendingReplay === undefined) return;
  window.clearTimeout(pendingReplay);
  pendingReplay = undefined;
}

/**
 * Drive the 3D view for one step: slot configuration, explode level, camera
 * flight, orange work-target highlight and — when the step declares one — the
 * L2 bench with its parameter preset.
 */
export function applyStep(guide: RepairGuideFlow, step: RepairStep): void {
  cancelReplay();
  for (const [slotId, variantId] of Object.entries(guideRequirements(guide)))
    if (useView.getState().slotSelection[slotId] !== variantId)
      changeSlot(slotId, variantId);
  const ids = resolvePartIds(
    step.highlightPartIds,
    AssemblyResolver(useView.getState().slotSelection),
  );
  if (ids.length) locate(ids, step.targetExplodeLevel, true);
  else {
    // A long-tail step can name parts no current variant carries: keep the
    // explode level and fall back to the whole bike rather than flying nowhere.
    patch({
      bench: "",
      highlight: [],
      workTarget: false,
      filter: "",
      explosion: step.targetExplodeLevel,
    });
    home();
  }
  const bench = availableBench(step.enterL2SubsystemId);
  if (bench) openBench(bench.id, step.l2ParamsPreset);
  // openBench() and locate() both reset the view, so the authored preset has to
  // be the last write for the camera to fly to it.
  if (step.cameraPreset) patch({ cameraPreset: step.cameraPreset });
}

/** Re-run the current step's 3D motion from a neutral pose. */
export function replayStep(guide: RepairGuideFlow, step: RepairStep): void {
  cancelReplay();
  patch({ highlight: [], workTarget: false, explosion: 0 });
  home();
  pendingReplay = window.setTimeout(() => {
    pendingReplay = undefined;
    applyStep(guide, step);
  }, REPLAY_RESET_MS);
}

/** Autoplay dwell: a long action stays on screen long enough to be read. */
export function stepDwellMs(step: RepairStep): number {
  return Math.min(9000, 3200 + step.actionZh.length * 70);
}

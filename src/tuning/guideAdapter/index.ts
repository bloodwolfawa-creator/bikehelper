import { useLayoutEffect } from "react";
import { mechanicalGuides } from "../../data/knowledge";
import { LAST_GEAR, drivetrainTunerBench } from "../../engine/simulators/drivetrainTuner";
import type { L2Params } from "../../engine/subsystems/types";
import { patch, useView } from "../../state";

const indexing = mechanicalGuides.find(g => g.guideId === "repair.rear_derailleur_indexing");

/** V3 的六步把两端都写成 0.5。工位按飞轮索引限位，不能把这对旧值用于整段行程。 */
export function adaptGuideLimits(guide: string, preset: L2Params): L2Params {
  if (!indexing || guide !== indexing.guideId ||
      preset.highLimit !== 0.5 || preset.lowLimit !== 0.5 ||
      !indexing.steps.some(s => s.stepIndex <= 6 && s.l2ParamsPreset === preset)) {
    return preset;
  }
  return { ...preset, highLimit: 0, lowLimit: LAST_GEAR };
}

/** openBench 直接传入原步骤对象。只在首帧前适配该对象，重播会重新传入原件。
 * patch 将副本合入 l2Params，使动画、求解器与 HUD 始终读同一份工位参数。 */
export function useRearGuide(params: L2Params) {
  const preset = useView(s => s.l2ParamsPreset);
  const guide = useView(s => s.guide);
  useLayoutEffect(() => {
    const live = useView.getState();
    if (!preset || live.bench !== drivetrainTunerBench.id || live.guide !== guide ||
        live.l2Params !== params || live.l2ParamsPreset !== preset) return;
    const next = adaptGuideLimits(guide, preset);
    if (next !== preset) patch({ l2ParamsPreset: next });
  }, [guide, preset, params]);

  return preset;
}

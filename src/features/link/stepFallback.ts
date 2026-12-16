import { AssemblyResolver, SwappableSlotRegistry } from "../../data/assembly";
import { mechanicalGuides } from "../../data/knowledge";
import { resolvePartIds } from "../../ui/guidePlayer/guideStepEngine";
import type { Selection } from "./rear";

const suspension = "repair.suspension_sag_care";
const tubeless = "repair.tubeless_sealant_service";
const back = "可返回全部指南，或关闭面板回到整车。";
const unknown = "暂时无法确认这一步对应的零件。" + back;

/** Optional inline notice for the three audited legacy steps. This does not
 * open any route, invent a focus anchor, change a slot or alter the player. */
export function stepFallback(guideId: string, step: number, slots: Selection): string | undefined {
  const shock = guideId === suspension && step === 5;
  const tyre = guideId === tubeless && (step === 2 || step === 4);
  if (!shock && !tyre) return;

  // AssemblyResolver may default a missing slot or throw on an unknown variant.
  for (const slot of SwappableSlotRegistry) {
    const variant = slot.variants.find(v => v.variantId === slots[slot.slotId]);
    if (!variant || Object.entries(variant.requires ?? {}).some(([k, ids]) => !ids.includes(slots[k])))
      return unknown;
  }
  const guide = mechanicalGuides.find(g => g.guideId === guideId);
  const targets = guide?.steps.find(s => s.stepIndex === step)?.highlightPartIds;
  if (!targets?.includes(shock ? "rear_shock" : "tires_tubeless")) return unknown;
  if (resolvePartIds(targets, AssemblyResolver(slots)).length) return;

  if (shock && slots["slot.rear_frame"] === "hardtail_alloy_29")
    return "当前是硬尾车架，没有后胆，本步不适用。" + back;
  if (tyre && ["wheelset_29_boost_ta_tube", "wheelset_275_qr_tube"].includes(slots["slot.wheelset"]))
    return "当前轮组使用内胎，真空胎补液步骤不适用。" + back;
  return unknown;
}

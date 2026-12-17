import { roadIdentity } from "../../data/road";
import { AssemblyResolver, SwappableSlotRegistry } from "../../data/assembly";
import { baseParts } from "../../data/catalog";
import { mechanicalGuides } from "../../data/knowledge";
import { drivetrainTunerBench, GEARS, gearsFor } from "../../engine/simulators/drivetrainTuner";
import type { L2Params } from "../../engine/subsystems/types";
import { readTuning } from "../../v4/foundation/bridge";
import type { Link, Tuning } from "../../v4/foundation/contracts";
import { resolveRear as pilot } from "../../v4/integration/pilot";
import labels from "./rear-six-r4-presentation.json";

export const rearId = "rear_derailleur";
export const guideId = "repair.rear_derailleur_indexing";
export const rearGuide = mechanicalGuides.find(g => g.guideId === guideId);
export const benchId = drivetrainTunerBench.id;
const rearSlot = "slot.drivetrain_rear";
const eleven = "cassette_11s_11_51t_rd";
const partName = baseParts.find(p => p.partId === rearId)?.nameZh ?? "后拨";
export type Selection = Record<string, string>;
export type Source = "guide" | "tuning" | "model";
export interface Request {
  step: number | null;
  partId: string;
  contentId: string;
  anchorId?: string;
}

export function unavailable(message: string) {
  return { ok: false as const, message, action: "返回原处", target: "stay" as const };
}
export type Failure = ReturnType<typeof unavailable>;

export function configId(slots: Selection) {
  return roadIdentity(slots)+SwappableSlotRegistry.map(s => slots[s.slotId]).join("/");
}

// Reject incomplete selections before AssemblyResolver can fill defaults.
export function checkRear(slots: Selection) {
  for (const slot of SwappableSlotRegistry) {
    const chosen = slot.variants.find(v => v.variantId === slots[slot.slotId]);
    if (!chosen || Object.entries(chosen.requires ?? {}).some(([key, ids]) => !ids.includes(slots[key])))
      return unavailable("无法确认这组零件是否适用。请先检查槽位配置。");
  }
  if (!drivetrainTunerBench.availableWhen(slots))
    return unavailable("单速车没有后拨，可回整车查看当前传动。");
  if (slots[rearSlot] !== eleven || configId(slots) !== labels.configId)
    return unavailable("后拨定位仅核验了默认 11 速配置。已保留当前配置。");
  if (!AssemblyResolver(slots).some(p => p.partId === rearId))
    return unavailable("当前装配找不到后拨，请回整车查看已有零件。");
}

// Only the checked, selectable rear target is open. Other focus records
// (including the linkage group) are not additional selectable parts.
function caption(step: number) {
  const key = guideId + "#" + step;
  const rows = labels.entries.filter(row => row.runtimeStepKey === key &&
    row.guideId === guideId && row.step === step && row.partId === rearId &&
    row.anchorId === rearId && row.selectablePartId === rearId);
  if (rows.length !== 1) return;
  return { ...rows[0].visible,
    ...labels.stepNotices.find(row => row.runtimeStepKey === key)?.visible };
}

/** Use I1's checked anchor and primary selection, not the V3 camera preset. */
export function resolveRear(slots: Selection, req: Request) {
  const unavailableSlot = checkRear(slots);
  if (unavailableSlot) return unavailableSlot;
  const { partId, step, contentId, anchorId } = req;
  if (partId !== rearId) return unavailable("这个零件暂未关联六步调校。请在整车中点选后拨。");
  if (!rearGuide || contentId !== rearGuide.guideId || rearGuide.steps.length !== 6 ||
      !Number.isInteger(step) || !step || step < 1 || step > 6)
    return unavailable("没有找到对应步骤，请返回指南列表重新选择。");
  const current = rearGuide.steps[step - 1];
  const record = pilot(slots, step);
  if (!record.link) return unavailable(record.reason);
  const key = record.source;
  const link = record.link as Link;
  if (key.stepKey !== contentId + "#" + step || !caption(step) || current.stepIndex !== step ||
      !current.highlightPartIds.includes(partId) || current.enterL2SubsystemId !== benchId ||
      !current.l2ParamsPreset || !key || key.targetGear !== current.l2ParamsPreset.gearIndex + 1 ||
      !GEARS[key.targetGear - 1])
    return unavailable("本步没有可用的后拨调校内容，请回指南查看原文。");
  if (link.anchorId !== partId || !current.cameraPreset ||
      (anchorId !== undefined && anchorId !== link.anchorId) ||
      link.returnTo.route !== "guide/" + contentId ||
      link.returnTo.camera !== "guide" || link.returnTo.progress !== current.targetExplodeLevel)
    return unavailable("本步暂时无法定位后拨，可返回原处继续查看。");
  if (link.compatibility.status !== "allowed" || !link.compatibility.basis.trim() ||
      !link.variants[rearSlot]?.includes(eleven) ||
      !Object.entries(link.variants).every(([slot, ids]) => ids.includes(slots[slot])))
    return unavailable("当前配置与这一步的对应关系还不能确认，请保留原配置。");
  return { ok: true as const, link, guide: rearGuide, current, targetGear: key.targetGear };
}

export function forStep(step: number, partId = rearId): Request {
  return { step, partId, contentId: guideId };
}

// Display strings are separate from the event's technical identifiers.
export function describeRear(source: Source, step: number | null) {
  const total = rearGuide?.steps.length ?? 0;
  const title = step ? rearGuide?.steps[step - 1]?.titleZh ?? "" : "";
  const position = step ? "第 " + step + " 步，共 " + total + " 步" : "自由调校";
  const from = { guide: "维修指南", tuning: "后拨调校台", model: "整车拆看" }[source];
  const visible = step ? caption(step) : undefined;
  return {
    source, from, step, total, position, title, partName: visible?.shortNameZh ?? partName,
    sourceStep: visible?.sourceStepZh, focusLimit: visible?.focusLimitZh,
    returnAction: source === "model" ? "返回整车" : visible?.returnActionZh ?? "返回调校台",
    returnHint: source === "model" ? "回到先前的整车视角。" : visible?.returnHintZh,
    action: source === "model" ? "查看后拨调校" : "在整车中看后拨",
    returnLabel: source === "model" ? "返回整车" :
      source === "tuning" ? "返回调校台" : "返回第 " + step + " 步",
    returnTarget: source,
    note: "整车仅展示结构，档位与间距为调校台模拟读数。",
  };
}

export function readings(slots: Selection, params: L2Params, step: number | null, event: Tuning["event"]) {
  const target = step === null ? undefined : rearGuide?.steps[step - 1]?.l2ParamsPreset?.gearIndex;
  // readTuning delegates to the live solver. A manual gear click is not a new guide target.
  const value = readTuning(params, slots, step, event, target === undefined ? undefined : target + 1);
  return { ...value, targetTeeth: gearsFor(params)[value.targetGear - 1], params: { ...params } };
}

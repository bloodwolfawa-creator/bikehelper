import { roadIdentity } from "../../data/road";
import {AssemblyResolver, SwappableSlotRegistry} from "../../data/assembly";
import {mechanicalGuides} from "../../data/knowledge";
import {useView} from "../../state";
import {readTuning} from "../foundation/bridge";
import rules from "./k01/rear-six-r4-if05-links.json";
import mapping from "./k01/rear-six-r4-map.json";
import policy from "./k01/return-policy.json";
import tuning from "../k0/tuning/rear-derailleur-if04.json";
import type {BikeView} from "./Bike";

export const rear="rear_derailleur";
export const guide=mechanicalGuides.find(g=>g.guideId===tuning.guideId)!;
export type Desk=ReturnType<typeof useView.getState>;
export function config(selection:Desk["slotSelection"]){
  return roadIdentity(selection)+SwappableSlotRegistry.map(s=>selection[s.slotId]).join("/");
}

// Verify the business anchor before leaving the desk. The renderer also
// verifies its mounted geometry under that anchor once the lease resolves.
export function resolveRear(selection:Desk["slotSelection"], step=1, links=rules.links){
  if(!AssemblyResolver(selection).some(p=>p.partId===rear))
    return {reason:"当前配置没有适用的后拨，保留原配置。"};
  const source=tuning.steps.find(s=>s.step===step);
  const authored=guide?.steps.find(s=>s.stepIndex===step);
  const row=mapping.steps.find(s=>s.step===step && s.contentId===guide.guideId);
  const target=row?.targets.find(t=>t.partId===rear && t.selectablePartId===rear && t.focusStatus==="checked");
  const link=links.find(l=>l.partId===rear && l.contentId===guide?.guideId && l.step===step && l.kind==="tuning");
  if(!link || !source || !authored?.highlightPartIds.includes(rear) ||
    !target || link.anchorId!==target.anchorId || target.anchorId!==rear || row?.runtimeStepKey!==source.stepKey || link.returnTo.selectedId!==row.returnContext.primarySelectedId ||
    link.returnTo.route!=="guide/"+guide.guideId || link.returnTo.progress!==authored.targetExplodeLevel)
    return {reason:"这一步暂时找不到对应位置，请留在当前页面。"};
  if(link.compatibility.status!=="allowed" || Object.entries(link.variants).some(([k,v])=>!v.includes(selection[k])) ||
      config(selection)!==policy.pilotConfiguration.configId || mapping.configId!==tuning.configId)
    return {reason:"后拨指南仅对默认 11 速配置开放，可在工作台查看配置。"};
  return {source,link,target};
}
export function inspect(s:Desk){
  const step=s.guide===guide.guideId?s.guideStep:null;
  const record=resolveRear(s.slotSelection,step??1);
  if(!record.link || s.bench!=="drivetrain_shift" || (s.guide && !step))return;
  const reading=readTuning(s.l2Params,s.slotSelection,step,s.l2ParamsPreset?"step":"adjust",
    step?record.source.targetGear:undefined);
  const view:BikeView={selected:rear,level:"part",progress:step?record.link.returnTo.progress:s.spread,
    facing:"auto",camera:"auto"};
  return {view,reading,step,anchorId:record.target.anchorId,back:step?"返回第 "+step+" 步":"返回调校台"};
}
export type Visit=NonNullable<ReturnType<typeof inspect>>;

import type { Interaction } from "../foundation/contracts";
import type { Body } from "./body";

// d33/d34 cover these six specific assemblies at both detail levels.
export function measuredHorst(body: Body) {
  const s = body.selection;
  return s["slot.rear_frame"] === "full_sus_horst_29" &&
    s["slot.fork"] === "coil_fork_100mm" &&
    s["slot.drivetrain_front"] === "crankset_2x_36_26t" &&
    s["slot.drivetrain_rear"] === "cassette_12s_10_51t_rd" &&
    s["slot.brakes"] === "mechanical_disc_single_piston" &&
    ["rigid_seatpost_alloy", "dropper_post_internal"].includes(s["slot.seatpost"]) &&
    ["wheelset_29_boost_ta_tube", "wheelset_275_qr_tube", "wheelset_29_boost_ta_tubeless"]
      .includes(s["slot.wheelset"]) &&
    body.frameId === "frame_full_sus" &&
    body.items.some(({anchor}) => anchor.partId===body.rearHost && anchor.hostId === body.frameId &&
      anchor.variantId === s["slot.rear_frame"]) &&
    body.wheels.anchors.some(a => a.wheel === "rear" && a.role === "body" && a.variantId === s["slot.wheelset"]);
}

// Retain handoff warnings as history. Discrete regression samples do
// not establish continuous clearance.
// The support is the actual rear frame, not the cockpit's frame_main.
export function rearRisk(body: Body) {
  if(!measuredHorst(body))return "";
  switch(body.selection["slot.wheelset"]){
    case "wheelset_275_qr_tube":return "快拆飞轮与右侧叉端板曾穿插，连续扫转仍待确认";
    case "wheelset_29_boost_ta_tubeless":return "真空后胎与链条曾穿插，连续转动净空仍待确认";
    default:return "抽轴时曾与左叉端板穿插，连续抽出净空仍待确认";
  }
}

export function rearNotice(body: Body, frame: Interaction, gap: string | null) {
  if (!gap) return "";
  const host = gap === "slot.rear_frame";
  const id = host ? body.rearHost : gap;
  const anchor = frame.anchors.find(a => a.partId === id);
  if (!anchor && !id.startsWith("slot.") && !id.endsWith("/clearance"))
    return "模型缺少安装点，后轮保持静止。";
  if (host) {
    if(body.frameId==="frame_full_sus" && anchor?.hostId===body.frameId &&
       anchor.variantId===body.selection["slot.rear_frame"]){
      const mount=body.wheels.anchors.find(p=>p.wheel==="rear" && p.role==="mount");
      const caliper=body.brake.anchors.find(p=>p.side==="rear" && p.role==="caliper");
      if(![mount,caliper].every(p=>p && frame.anchors.some(a=>a.partId===p.partId && a.parentId===id)))
        return "后轮或后卡钳缺少有效安装点，后轮保持静止，后刹停用。";
      const risk=rearRisk(body);
      if(risk)return "模型中"+risk+"，后轮保持静止，后刹停用。";
      return "此软尾组合的转动净空尚未确认，后轮保持静止，后刹停用。";
    }
    return "车架与后轮的安装信息不匹配，后轮保持静止。";
  }
  return "后轮或后刹的装配信息不匹配，后轮保持静止。";
}

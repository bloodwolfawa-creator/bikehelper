import type { Bike } from "./Bike";
import { releaseEnd } from "../../motion/drive/feed";
import { measuredHorst, rearRisk } from "./rearNotice";

// These are ranges containing sampled intersections, not a collision solver.
// Use the displayed lease, not the requested slots during a replacement.
export function assemblyLimit(bike?: Bike) {
  const slots = bike?.body?.selection;
  if (!bike?.frame || !slots || slots["slot.rear_frame"] !== "full_sus_horst_29") return;
  const wheel = slots["slot.wheelset"];
  const qr = wheel === "wheelset_275_qr_tube";
  const tubeless = wheel === "wheelset_29_boost_ta_tubeless";
  if (!qr && !tubeless && wheel !== "wheelset_29_boost_ta_tube") return;

  const double12 = slots["slot.drivetrain_front"] === "crankset_2x_36_26t" &&
    slots["slot.drivetrain_rear"] === "cassette_12s_10_51t_rd";
  const {level, progress:p} = bike.frame;
  const whole = level === "assembly";
  // The chain opens on the display clock. The axle and hanger use the
  // delayed assembly clock from planBike, including during rewinds.
  const x = whole && bike.body?.drive.canFeed ? Math.max(0,(p-releaseEnd)/(1-releaseEnd)) : p;
  const measured = !!bike.body && measuredHorst(bike.body);
  const rigid = slots["slot.seatpost"] === "rigid_seatpost_alloy";
  const tyreAtRest = tubeless && rigid && !bike.body?.rigidSeatRelief;
  const chain = whole && double12 && !bike.motion?.trial?.active;
  // Retain the original warning windows even after fitting the press
  // profile to all down tubes. Discrete checks only cover sampled poses.
  const fitted = tubeless && !rigid;
  const atStart = chain && measured && !fitted && p <= .005;
  // The outer plates reach the stay before the pins and leave later.
  // Warn over the starting phase in playback, which can skip this band.
  const opening = chain && bike.openChain && p>0 && p<=releaseEnd;
  const playing = !!bike.playing && x > 0 && x <= .14;
  const startBand = chain && (playing || (qr ? x >= .03 && x <= .04 : x >= .03225 && x <= .04675));
  const hold = bike.motion?.hold;
  const message = hold?.lost
    ? "链条状态失效，请重新载入"
    : whole && hold?.active && x <= .14 ? "停踏试验中链条可能穿插"
    : whole && tyreAtRest && p === 0
    ? (atStart ? "后胎和链条与车架穿插" : "后胎与车架座管穿插")
    : atStart ? "旧版链条与车架穿插，当前连续净空仍待确认"
    : opening ? "开链分离中，连续净空仍待确认"
    : startBand && bike.openChain ? "旧版闭环链条曾穿过后叉，开链路径仅经抽样检查"
    : startBand ? "起步时链条可能与后叉穿插"
    : measured && whole && (qr ? x<=.38 : tubeless ? x===0 : x>=.005 && x<=.06)
      ? rearRisk(bike.body!)
    : "";
  return {whole,qr,measured,double12,tyreAtRest,hold:!!hold,message};
}

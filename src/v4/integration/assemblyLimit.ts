import type { Bike } from "./Bike";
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
  const measured = !!bike.body && measuredHorst(bike.body);
  const rigid = slots["slot.seatpost"] === "rigid_seatpost_alloy";
  const tyreAtRest = tubeless && rigid && !bike.body?.rigidSeatRelief;
  const chain = whole && double12 && !bike.motion?.trial?.active;
  // The fitted down tube is only present on the sealed dropper recipe.
  // The other 29" controls also have start-up crossings near the frame.
  const fitted = tubeless && !rigid;
  const atStart = chain && measured && !fitted && p <= .005;
  // The outer plates reach the stay before the pins and leave later.
  // Warn over the starting phase in playback, which can skip this band.
  const playing = !!bike.playing && p > 0 && p <= .14;
  const startBand = chain && (playing || (qr ? p >= .03 && p <= .04 : p >= .03225 && p <= .04675));
  const hold = bike.motion?.hold;
  const message = hold?.lost
    ? "链条状态失效，请重新载入"
    : whole && hold?.active && p <= .14 ? "停踏试验中链条可能穿插"
    : whole && tyreAtRest && p === 0
    ? (atStart ? "后胎和链条与车架穿插" : "后胎与车架座管穿插")
    : atStart ? "链条与车架穿插"
    : startBand ? "起步时链条可能与后叉穿插"
    : measured && whole && (qr ? p<=.38 : tubeless ? p===0 : p>=.005 && p<=.06)
      ? rearRisk(bike.body!)
    : "";
  return {whole,qr,measured,double12,tyreAtRest,hold:!!hold,message};
}

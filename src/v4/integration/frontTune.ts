import { hydraulic, mechanical } from "../../data/assembly";
import { solveDiscBrake } from "../../engine/simulators/discBrakeTuner";
import type { BrakeTuning } from "../../motion/brake";
import { previewDeg, type FrontPose } from "../../motion/steer";

type Settings = Record<string, number>;
type Tune = Partial<Record<string, Settings>>;
const unit = (n: number) => Math.min(1, Math.max(0, n));
const identity = (pull: number) => pull;

// Only run the bench's contact search when settings or hardware change.
// Display damping and drag are illustrative, not measured stopping forces.
function tunedBrake(p: Settings | undefined, model: string, faults: Record<string, string>): BrakeTuning | undefined {
  const type = model === hydraulic ? 0 : model === mechanical ? 1 : -1;
  if (!p || type < 0 || (p.brakeType ?? type) !== type) return;
  if (!p.caliperOffset && !p.bleedPortOpen && (!type || !p.fixedPadTurns)) return;
  const full = solveDiscBrake({ brakeType: type, leverTravel: 1, caliperOffset: p.caliperOffset ?? 0,
    fixedPadTurns: p.fixedPadTurns ?? 0, bleedPortOpen: p.bleedPortOpen ?? 0 });
  const gap = Math.min(full.baseInnerMm + full.offsetMm, full.baseOuterMm - full.offsetMm);
  const drag = gap <= 0.05 ? 0.08 + 0.34 * unit((0.05 - gap) / 0.4) : 0;
  const offset = full.offsetMm / full.baseOuterMm;
  const innerAdjust = 1 - full.baseInnerMm / full.baseOuterMm;
  const cable = full.lockringLoose;
  const air = full.airInCircuit;
  const slip = (pull: number) => cable ? unit((pull - 0.05) * 1.4) : 0;
  // Keep tiny centering corrections continuous with the standard brake
  // control. A backed-off adjuster adds dead travel before seating.
  const weight = unit(Math.max(Math.abs(offset), Math.abs(innerAdjust), cable || air ? 1 : 0));
  const reach = full.clamped ? 1 / Math.max(0.01, full.leverToClamp) : 1 - 0.55 * air;
  const travel = (pull: number) => pull * (1 - weight) + weight * unit(pull * (1 - slip(pull)) * reach);
  const warning = cable ? "线缆滑脱" : air ? "刹把发软" : !full.clamped ? "闸程过长" : "";
  if (drag || warning) faults.hydraulic_disc = drag ? (warning ? "蹭碟 · " + warning : "蹭碟") : warning;
  else if (Math.abs(full.offsetMm) >= 0.02) faults.hydraulic_disc = "卡钳偏心";

  // Model take-up separately from lever rotation. At most light contact
  // until both pads seat. A leaking line or a loose cable cannot lock.
  const contact = full.leverToContact, bite = full.leverToClamp;
  function resistance(pull: number) {
    const stroke = pull * (1 - slip(pull));
    const touching = unit((stroke - contact) / Math.max(0.01, bite - contact));
    const squeeze = full.clamped ? unit((stroke - bite) / Math.max(1e-6, 1 - bite)) : 0;
    const applied = (0.12 * touching + 0.88 * squeeze) * (1 - air * 0.7);
    if (pull === 1 && full.clamped && !air) return 1;
    return drag + (1 - drag) * ((1 - weight) * pull + weight * applied);
  }
  return { offset, innerAdjust, travel, resistance };
}

export function frontTune(tune: Tune, selection: Readonly<Record<string, string>>) {
  const faults: Record<string, string> = {};
  const brake = tunedBrake(tune.hydraulic_disc, selection["slot.brakes"], faults);
  const head = tune.headset_threadless;
  const seated = Math.round((head?.spacerHeightMm ?? 15) / 5) >= 3;
  const force = head?.effectivePreload ?? (seated ? head?.topCapPreload ?? 0.5 : 0);
  const clamp = Math.min(head?.stemClampLeft ?? 1, head?.stemClampRight ?? 1);
  const slack = Math.max(unit((0.3 - force) / 0.3), clamp < 0.95 ? 1 - 0.8 * clamp : 0);
  const binding = unit((force - 0.7) / 0.3);
  if (slack || binding || head?.violation) faults.headset_threadless =
    !seated ? "垫圈不足" : clamp < 0.95 ? "把立未夹紧" : slack ? "碗组旷量" : binding ? "转向发涩" : "预压未生效";

  const fork = selection["slot.fork"] === "air_suspension_120mm_boost" ? tune.air_suspension_fork : undefined;
  const locked = !!fork?.lockout, slow = !!fork?._slow;
  if (locked || slow) faults.air_suspension_fork = locked ? "前叉锁死" : "慢回弹";

  let phase = 0, easing = false, symptom = "";
  return {
    faults, brake, resistance: brake?.resistance ?? identity,
    get easing() { return easing; },
    get symptom() { return symptom; },
    // Picking and fitting can preview a frame more than once. Advance the
    // steering oscillation only when Motion presents the frame.
    pose(front: FrontPose, previous: FrontPose, dt: number, moving: boolean, paused: boolean) {
      const seconds = Number.isFinite(dt) ? Math.max(0, dt) : 0;
      const wobble = !paused && moving && slack > 0;
      const next = wobble ? (phase + 11 * seconds) % (Math.PI * 2) : 0;
      let angleDeg = front.angleDeg, compressionMm = front.compressionMm;
      let steering = false, returning = false;
      if (!paused) {
        if (wobble) angleDeg = Math.max(-previewDeg, Math.min(previewDeg, angleDeg + 2.8 * slack * Math.sin(next)));
        if (binding) {
          const residual = (previous.angleDeg - angleDeg) * Math.exp(-seconds / (0.04 + 0.25 * binding));
          steering = Math.abs(residual) > 0.05;
          if (steering) angleDeg += residual;
        }
        if (locked) compressionMm *= 0.04;
        if (slow && compressionMm < previous.compressionMm) {
          const residual = (previous.compressionMm - compressionMm) * Math.exp(-7 * seconds);
          returning = residual > 0.05;
          if (returning) compressionMm += residual;
        }
      }
      return {
        target: { angleDeg, compressionMm },
        commit() {
          phase = next;
          easing = steering || returning;
          symptom = paused ? "" : steering ? "转向发涩" : returning ? "慢回弹" :
            locked && front.compressionMm > 0 ? "前叉锁死" : wobble ? "车头晃动" :
            moving && brake && brake.resistance(0) > 0 ? "蹭碟拖滞" : "";
        },
      };
    },
  };
}

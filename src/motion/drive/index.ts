import { Matrix4 } from "three";
import { LAST_GEAR } from "../../engine/simulators/drivetrainTuner";
import type { Adapters, Offsets } from "../../v4/foundation/contracts";
import { bind } from "./anchors";
import { addDerailleur, linkage } from "./linkage";
import { effectivePitch, loopAt, sampleLoop } from "./loop";
import { RING, TAU, solveDrive, type DriveInput, type DriveSolution } from "./solve";

export { solveDrive, effectivePitch };
export type { DriveInput, DriveSolution };

const rest = () => ({ crankRad: 0, cassetteRad: 0, wheelRad: 0, chainTravel: 0, chainPins: 0 });
export interface DriveSample {
  state: DriveSolution;
  status: DriveSolution["status"] | "exploded" | "unbound" | "rebind" | "recovering";
  phase: ReturnType<typeof rest>;
  /** Only available for a complete, verified 51T path. */
  chain: ReturnType<typeof sampleLoop> | null;
  chainStatus: "active" | "unbound" | "shifted" | "pin-count" | "static";
  derailleur: "split" | "static";
}

type Motion = NonNullable<Adapters["motion"]>;

/** One controller per bike. update supplies a time slice; only IF03 motion
 * can consume it, after X has computed the paused subtree. Repeated calls
 * for picking or fitting never advance time a second time. */
export function createDrive() {
  let input: DriveInput | undefined;
  let dt = 0;
  let last: DriveSample | undefined;
  let revision = "";
  let bound: { crank: boolean; cassette: boolean; split: boolean } | undefined;
  let loopOrigin = 0, linkedAt = 0;
  let phase = rest();
  let resume = false;
  let recovery = 1;

  function update(next: DriveInput) {
    input = { ...next, params: { ...next.params }, selection: next.selection && { ...next.selection } };
    dt = next.dt;
  }

  const motion: Motion = (frame, paused): Offsets => {
    const offsets = new Map<string, Matrix4>();
    if (!input) return offsets;
    const elapsed = dt;
    dt = 0;
    const anchors = bind(frame, paused);
    const { variant, crank, cassette, split, loop } = anchors;
    // Pending selection and visible assets can change on different frames.
    // Never invoke the 11s tuner for a 2x / 12s / single-speed frame.
    const state: DriveSolution = variant
      ? { status: variant.variantId === "single_speed_kit" ? "single-speed" : "unsupported" }
      : solveDrive(input);
    const hold = (status: DriveSample["status"]) => {
      phase = rest();
      resume = true;
      last = { state, status, phase, chain: null, chainStatus: "static", derailleur: "static" };
      return offsets;
    };
    // A1.1's subparts are not in frame.anchors. Never silently fall
    // back to the old face datum or old planar path on those leases.
    if (frame.anchors.some(a => a.source.ref.startsWith("BikeHelper drive A1.1"))) return hold("unbound");
    if (state.status !== "ok") return hold(state.status);
    if (anchors.blocked) return hold("exploded");
    if (!crank && !cassette && !split) return hold("unbound");

    // A missing local anchor must not snap still-valid neighbours back
    // to zero. Re-seat when a new rigid assembly actually becomes ready.
    const changed = bound && (revision !== (input.revision ?? "") ||
      (!bound.crank && crank) || (!bound.cassette && cassette) || (!bound.split && split));
    bound = { crank, cassette, split };
    revision = input.revision ?? "";
    const reset = changed || resume;
    if (reset) {
      // First clear frame = the new rest matrices. Discard all downtime.
      phase = rest();
      loopOrigin = linkedAt = 0;
      recovery = 0;
      resume = false;
    }
    const seconds = reset ? 0 : elapsed;
    const rebind = recovery === 0 && (seconds === 0 || input.mode === "paused");
    if (input.mode !== "paused") recovery = Math.min(1, recovery + seconds / 0.15);
    const { rates, pose } = state;
    const travel = phase.chainTravel + rates.chain * seconds;
    const next = {
      crankRad: phase.crankRad + rates.crank * seconds,
      cassetteRad: phase.cassetteRad + rates.cassette * seconds,
      wheelRad: phase.wheelRad + rates.wheel * seconds,
      chainTravel: travel,
      chainPins: travel / effectivePitch,
    };
    if (!Object.values(next).every(Number.isFinite)) return hold("invalid-input");
    const skipped = phase.crankRad !== linkedAt;
    phase = next;
    if (crank) offsets.set("crankset_1x", new Matrix4().makeRotationZ(phase.crankRad));
    if (cassette) offsets.set("cassette", new Matrix4().makeRotationZ(phase.cassetteRad));
    // Ease only the return from static assembly, never interpolate a
    // fictitious shift curve between cogs. Recovery time is UI time.
    const blend = recovery * recovery * (3 - 2 * recovery);
    const joint = split ? linkage({ bAngle: pose.bAngle * blend, swing: pose.swing * blend }) : undefined;
    if (joint) addDerailleur(offsets, anchors, joint, phase.crankRad);

    const at51 = Math.abs(pose.index - LAST_GEAR) < 1e-6;
    const pins = loop && at51 ? loopAt(joint) : null;
    // The diagnostic pin count uses mean chord length as in the oracle.
    // For display, exactly 32 links must pass per turn, without long-term
    // phase drift from pitch-circle arc vs chord or the closure correction.
    // Reset only after actual travel off the supported path. Pausing
    // and restoring a limit at the same crank angle costs no links.
    if (pins) {
      if (skipped) loopOrigin = phase.crankRad;
      linkedAt = phase.crankRad;
    }
    const links = ((loopOrigin - phase.crankRad) / TAU) * RING;
    const chain = pins ? sampleLoop(pins, links) : null;
    last = {
      status: rebind ? "rebind" : recovery < 1 ? "recovering" : "ok", state, phase, chain,
      chainStatus: !loop ? "unbound" : !at51 ? "shifted" : !pins ? "pin-count" : "active",
      derailleur: split ? "split" : "static",
    };
    return offsets;
  };

  return { update, motion, get sample() { return last; } };
}

export { createA11Drive, type DriveGeometry, type FormalInput, type FormalSample } from "./formal";

import { Matrix4 } from "three";
import type { Adapters, Offsets, Tuning } from "../../v4/foundation/contracts";
import { driveMember } from "./anchors";
import { align, jointDeltas } from "./alignment";
import { inspect, type DriveGeometry, type Profile } from "./geometry";
import { linkage } from "./linkage";
import { route, travel } from "./route";
import { driveRates, solveDrive, TAU, type DriveInput } from "./solve";

export type { DriveGeometry } from "./geometry";
export interface FormalInput extends DriveInput {
  /** For X2 offsets below the top-level IF01 tree. */
  pausedJoints?: ReadonlySet<string>;
}

const rest = () => ({ crankRad: 0, cassetteRad: 0, wheelRad: 0, chainTravel: 0 });
export interface FormalSample {
  status: "static" | "rebind" | "recovering" | "ok";
  reason?: string;
  /** IF04 only on the actual 1x11 tuner. */
  tuning?: Tuning;
  teeth?: number;
  rates?: NonNullable<ReturnType<typeof driveRates>>;
  guideTargetZ?: number;
  phase: ReturnType<typeof rest>;
  joints: Offsets;
  chain: ReturnType<typeof travel> | null;
  chainStatus: "active" | "not-seated" | "not-closed" | "interference" | "static";
}

function fixedRequest(p: Profile, input: DriveInput) {
  const { params, targetGear, step, event } = input;
  if (step != null || (event && event !== "adjust")) return false;
  if (p.single) return targetGear == null && Object.keys(params).length === 0;
  // Doubles and 12s are proven on their largest cog only. Never reinterpret
  // 11s limits, barrel or front shift inputs as a 12s tuner.
  return (targetGear == null || targetGear === p.speeds)
    && Object.keys(params).every(k => k === "gearIndex" && params[k] === p.speeds - 1);
}

/** A1.1 supplies whole-part anchors and a separate hierarchy of joints.
 * Only whole-part offsets belong in IF03; the two submesh tables in sample
 * are absolute deltas from rest, applied once by the sole compositor. */
export function createA11Drive(geometry: DriveGeometry) {
  let binding = inspect(geometry);
  let input: FormalInput | undefined;
  let sample: FormalSample | undefined;
  let phase = rest();
  let revision: string | undefined;
  let dt = 0, recovery = 1, origin = 0, restart = false, justBound = false;
  let linkedAt = 0;
  let cached: { index: number; gap: number; alignment: ReturnType<typeof align> } | undefined;

  function replace(next: DriveGeometry) {
    binding = inspect(next);
    cached = undefined;
    input = sample = undefined;
    restart = true;
  }
  function update(next: FormalInput) {
    input = { ...next, params: { ...next.params }, selection: next.selection && { ...next.selection },
      pausedJoints: next.pausedJoints && new Set(next.pausedJoints) };
    justBound = false;
    dt = next.dt;
  }
  const motion: NonNullable<Adapters["motion"]> = (frame, paused) => {
    const out = new Map<string, Matrix4>();
    const elapsed = dt;
    dt = 0;
    let tuning: Tuning | undefined;
    const stop = (reason: string) => {
      restart = true;
      phase = rest();
      sample = { status: "static", reason, tuning, phase, joints: new Map(),
        chain: null, chainStatus: "static" };
      return out;
    };
    if (!input) return stop("no-input");
    const p = binding;
    if (!p.ok) return stop(p.reason);
    if (!p.accepts(frame)) return stop("frame-mismatch");
    if ((input.selection?.["slot.drivetrain_front"] ?? p.front) !== p.front ||
        (input.selection?.["slot.drivetrain_rear"] ?? p.rear) !== p.rear)
      return stop("kit-mismatch");
    const conflict = [...paused, ...(input.pausedJoints ?? [])].some(id => driveMember(frame, p.ids, id));
    let teeth = p.cogs[0].teeth, index = p.speeds - 1;
    let alignment: ReturnType<typeof align> = null;
    if (p.speeds === 11 && p.ring === 32) {
      const state = solveDrive(input);
      tuning = state.tuning;
      if (state.status !== "ok") return stop(state.reason ?? state.status);
      teeth = state.tuning.teeth;
      index = state.pose.index;
      if (teeth !== p.cogs[p.speeds - 1 - state.pose.seated].teeth) return stop("wrong-cog");
      if (!cached || cached.index !== index || cached.gap !== state.tuning.gapMm) {
        cached = { index, gap: state.tuning.gapMm, alignment: align(p, state.pose, state.tuning.gapMm) };
      }
      alignment = cached.alignment;
      if (!alignment) return stop("outside-stack");
    } else if (!fixedRequest(p, input)) return stop("unsupported-shift");
    if (conflict || (frame.level === "part" && frame.progress > 0 &&
      frame.selectedId !== null && driveMember(frame, p.ids, frame.selectedId))) return stop("exploded");
    const rates = driveRates(input, p.ring, teeth);
    if (!rates) return stop("invalid-input");
    const rev = input.revision ?? "";
    if (justBound && !restart) return out;
    if (restart || (revision !== undefined && revision !== rev)) {
      phase = rest();
      recovery = origin = linkedAt = 0;
      restart = false;
      justBound = true;
      revision = rev;
      sample = { status: "rebind", tuning, teeth, phase, joints: new Map(),
        chain: null, chainStatus: "static" };
      return out;
    }
    revision = rev;
    if (input.mode !== "paused") recovery = Math.min(1, recovery + elapsed / .15);
    const next = {
      crankRad: phase.crankRad + rates.crank * elapsed,
      cassetteRad: phase.cassetteRad + rates.cassette * elapsed,
      wheelRad: phase.wheelRad + rates.wheel * elapsed,
      chainTravel: phase.chainTravel + rates.chain * elapsed,
    };
    const links = -(next.crankRad - origin) * p.ring / TAU;
    if (![...Object.values(next), links].every(Number.isFinite)) return stop("invalid-input");
    // A paused limit adjustment can temporarily invalidate the route
    // without moving the crank. Preserve its phase and the first live dt.
    const skipped = phase.crankRad !== linkedAt;
    phase = next;
    const blend = recovery * recovery * (3 - 2 * recovery);
    const joint = alignment && linkage({ bAngle: alignment.bAngle * blend,
      swing: alignment.swing * blend }, p.plane);
    const joints = jointDeltas(p, joint, phase.crankRad);
    const seated = Number.isInteger(index) && (recovery === 1 || index === p.speeds - 1);
    const candidate = seated ? route(p, joint, index) : null;
    // A1.1: the inboard outer plates on a closed 45T loop intersect
    // the 51T neighbour. Keep the measured guide and ratio, but never
    // animate through that cog. Requalify with the next chain/stack.
    const interference = !!candidate && teeth === 45 && p.cogs[0].teeth === 51;
    const path = interference ? null : candidate;
    if (path) {
      if (skipped) origin = phase.crankRad;
      linkedAt = phase.crankRad;
    }
    const chain = path ? travel(p, path, skipped ? 0 : links) : null;
    out.set(p.crank, new Matrix4().makeRotationZ(phase.crankRad));
    out.set(p.cog, new Matrix4().makeRotationZ(phase.cassetteRad));
    sample = { status: recovery < 1 ? "recovering" : "ok", phase, tuning, teeth, rates, joints,
      guideTargetZ: alignment?.targetZ, chain,
      chainStatus: !seated ? "not-seated" : interference ? "interference" : chain ? "active" : "not-closed" };
    return out;
  };
  return { replace, update, motion, get sample() { return sample; } };
}

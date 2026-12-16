import { Matrix4 } from "three";
import type { Adapters, Offsets, Tuning } from "../../v4/foundation/contracts";
import { driveMember } from "./anchors";
import { align, jointDeltas } from "./alignment";
import { inspect, type DriveGeometry, type Profile } from "./geometry";
import { linkage } from "./linkage";
import { secondPosition } from "./mounted";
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
export function createA11Drive(geometry: DriveGeometry, { mounted = false } = {}) {
  let binding = inspect(geometry);
  let second = mounted && binding.ok ? secondPosition(binding) : undefined;
  let input: FormalInput | undefined;
  let sample: FormalSample | undefined;
  let phase = rest();
  let revision: string | undefined;
  let dt = 0, recovery = 1, origin = 0, restart = false, justBound = false;
  let linkedAt = 0;
  let cached: { index: number; gap: number; alignment: ReturnType<typeof align> } | undefined;

  function replace(next: DriveGeometry) {
    binding = inspect(next);
    second = mounted && binding.ok ? secondPosition(binding) : undefined;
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
      if (!cached.alignment) return stop("outside-stack");
      // The whole-bike demo uses the actual mounted pulley axes. Starting
      // it must not apply a fresh B-gap adjustment on the first pedal tick.
      // The tuning bench continues to solve the moving linkage separately.
      if (!mounted || index !== p.speeds - 1) alignment = cached.alignment;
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
    const engaged = index===9 && teeth===45 ? second : undefined;
    const joint = engaged?.joint ?? (alignment && linkage({ bAngle: alignment.bAngle * blend,
      swing: alignment.swing * blend }, p.plane));
    const joints = jointDeltas(p, joint, phase.crankRad, engaged);
    const seated = Number.isInteger(index) && (recovery === 1 || index === p.speeds - 1);
    const candidate = seated ? engaged?.path ?? route(p, joint, index) : null;
    // Only the revised two-position assembly has clearance and a solved
    // cage angle on 45T. The independent tuner retains its old guard.
    const interference = !engaged && !!candidate && teeth === 45 && p.cogs[0].teeth === 51;
    const path = interference ? null : candidate;
    if (path) {
      if (skipped) origin = phase.crankRad;
      linkedAt = phase.crankRad;
    }
    const chain = path ? travel(p, path, (skipped ? 0 : links) + (engaged?.shift ?? 0)) : null;
    if (chain && second && sample?.teeth !== teeth) {
      // Re-seat to the nearest valley without advancing the wheel or pedals.
      const period=TAU/teeth;
      const target=phase.crankRad*p.ring/teeth + (engaged?.cogAngle ?? 0);
      phase.cassetteRad=target+Math.round((phase.cassetteRad-target)/period)*period;
    }
    out.set(p.crank, new Matrix4().makeRotationZ(phase.crankRad));
    out.set(p.cog, new Matrix4().makeRotationZ(phase.cassetteRad));
    sample = { status: recovery < 1 ? "recovering" : "ok", phase, tuning, teeth, rates, joints,
      guideTargetZ: alignment?.targetZ, chain,
      chainStatus: !seated ? "not-seated" : interference ? "interference" : chain ? "active" : "not-closed" };
    return out;
  };
  // Exploded-view preview. Read the installed route and the last committed
  // riding phase without writing to the simulation clock, tuner or brakes.
  function feed(advance: number) {
    const p = binding;
    if (!mounted || !p.ok || sample?.chainStatus!=="active" || !sample.chain || !sample.teeth) return;
    const engaged = sample.teeth===45 ? second : undefined;
    const path = engaged?.path ?? route(p,null,p.speeds-1);
    if (!path) return;
    const crank = phase.crankRad-advance*TAU/p.ring;
    const angle = -advance*TAU/sample.teeth;
    const offsets = new Map([
      [p.crank,new Matrix4().makeRotationZ(crank)],
      [p.cog,new Matrix4().makeRotationZ(phase.cassetteRad+angle)]
    ]);
    return { offsets, angle, joints: jointDeltas(p,engaged?.joint ?? null,crank,engaged),
      track: travel(p,path,sample.chain.phase+advance) };
  }
  return { replace, update, motion, feed, get secondReady(){ return !!second; }, get sample() { return sample; } };
}

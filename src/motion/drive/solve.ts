import { defaultSelection } from "../../data/assembly";
import { CHAIN_Z, pitchRadius } from "../../engine/frameDatums";
import { RD_CHAIN_PLANE_Z } from "../../engine/bike";
import { cogZ, GEARS, viewOf } from "../../engine/simulators/drivetrainTuner";
import type { L2Params } from "../../engine/subsystems/types";
import { readTuning } from "../../v4/foundation/bridge";
import type { Tuning } from "../../v4/foundation/contracts";

export const FRONT = "crankset_1x_32t_narrow_wide";
export const REAR = "cassette_11s_11_51t_rd";
export const RING = 32;
export const PULLEY = 11;
export const TAU = Math.PI * 2;

export interface DriveInput {
  /** Seconds since the last presented frame. No wall-clock catch-up. */
  dt: number;
  cadenceRpm: number;
  mode: "run" | "paused" | "reverse" | "coast";
  /** Forward magnitude. E-brake / I1 owns the actual wheel transform. */
  wheelRpm?: number;
  /** Already adapted by D-01. Do not auto-fix manual limits here. */
  params: L2Params;
  selection?: Record<string, string>;
  step?: number | null;
  event?: Tuning["event"];
  targetGear?: number;
  /** New instance of the same drive, even if the slot IDs did not change. */
  revision?: string;
}

export function solveDrive(input: DriveInput) {
  const { selection = defaultSelection, params } = input;
  const rear = selection["slot.drivetrain_rear"] ?? defaultSelection["slot.drivetrain_rear"];
  const front = selection["slot.drivetrain_front"] ?? defaultSelection["slot.drivetrain_front"];
  if (rear === "single_speed_kit") return { status: "single-speed" } as const;
  if (front !== FRONT || rear !== REAR) return { status: "unsupported" } as const;

  const gear = (params.gearIndex ?? GEARS.length - 1) + 1;
  const validGear = (n: number) => Number.isInteger(n) && n >= 1 && n <= GEARS.length;
  if (!Object.values(params).every(Number.isFinite) || !validGear(gear)
    || !validGear(input.targetGear ?? gear)
    || (input.step != null && (!Number.isInteger(input.step) || input.step < 1)))
    return { status: "invalid-state" } as const;

  const tuning = readTuning(params, selection, input.step, input.event, input.targetGear);
  const { index, seated, bAngle, swing, barrelExt } = viewOf(params);
  // F1R1 extrudes a cog from cogZ, but centres each pulley prism on that
  // datum. The IF04 coordinate is *not* the middle of the tooth face.
  const pose = {
    index, seated, bAngle, swing, barrelExt,
    guideZ: cogZ(index), cogFaceZ: cogZ(seated),
    cogCentreZ: cogZ(seated) + (CHAIN_Z - RD_CHAIN_PLANE_Z),
  };
  const fault = tuning.warnings.find(w => w.stop || w.code === "limits_crossed");
  if (fault) return { status: "stopped", reason: fault.code, tuning, pose } as const;

  const rates = driveRates(input, RING, tuning.teeth);
  if (!rates) return { status: "invalid-input", tuning, pose } as const;
  return { status: "ok", tuning, pose, rates } as const;
}

/** Also used for measured fixed routes, without calling the 11s tuner. */
export function driveRates(input: DriveInput, ring: number, teeth: number) {
  const { cadenceRpm, wheelRpm = 0, mode, dt } = input;
  if (!["run", "reverse", "paused", "coast"].includes(mode)
    || !Number.isFinite(dt) || dt < 0 || !Number.isFinite(wheelRpm) || wheelRpm < 0
    || !Number.isFinite(cadenceRpm) || cadenceRpm < 20 || cadenceRpm > 220)
    return null;

  // Forward from +Z is clockwise. Reverse rewinds the animation; it is
  // not a claim about backpedalling. A free wheel never drives the crank.
  const sign = mode === "paused" ? 0 : mode === "reverse" ? -1 : 1;
  const crank = mode === "coast" ? 0 : -sign * cadenceRpm * TAU / 60;
  const ratio = ring / teeth;
  const cassette = crank * ratio;
  const freeWheel = -sign * wheelRpm * TAU / 60;
  const overrun = mode === "coast" || Math.abs(freeWheel) > Math.abs(cassette);
  const rates = {
    crank, cassette, ratio, wheel: overrun ? freeWheel : cassette, overrun,
    // Model units per second, not metres per second.
    chain: -crank * pitchRadius(ring),
  };
  if (![crank, cassette, rates.wheel, rates.chain].every(x => Number.isFinite(x * dt)))
    return null;
  return rates;
}

export type DriveSolution = ReturnType<typeof solveDrive>;
export type ShiftPose = Extract<DriveSolution, { status: "ok" }>["pose"];

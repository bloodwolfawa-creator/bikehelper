/** Rates are signed radians/s about local +Z. Forward on the bike is negative. */
export type Side = "front" | "rear";
export type Pair<T> = Readonly<Record<Side, T>>;
export type Source =
  | { kind: "coast"; reverse?: boolean }
  | { kind: "phase"; wheelRad: number; epoch: string };

export interface AxisState {
  readonly angle: number;
  readonly omega: number;
  readonly pull: number;
  readonly phase?: number;
  readonly epoch?: string;
  readonly suspended: boolean;
}
export function initialAxis(omega = 0, angle = 0): AxisState {
  if (![angle, omega].every(Number.isFinite)) throw new RangeError("Invalid brake seed");
  return { angle, omega, pull: 0, suspended: false };
}

export interface AxisInput {
  dt: number;
  pressure: number;
  /** Effective wheel resistance. A rubbing brake can drag with its lever at rest. */
  resistance?: number;
  source: Source;
  pause: boolean;
}

/** Display transfer only. A source is either a free wheel, or a single
 * unwrapped external phase (e.g. drive.sample.phase.wheelRad). Never add both.
 * No energy, hydraulic pressure, torque or stopping distance is inferred. */
export function advanceAxis(prev: AxisState, input: AxisInput) {
  const { dt, pressure, source } = input;
  const resistance = input.resistance ?? pressure;
  const suspend = (status: "invalid" | "paused") =>
    ({ status, state: { ...prev, suspended: true } } as const);
  if (!source) return suspend("invalid");
  const driven = source.kind === "phase";
  if (!Number.isFinite(dt) || dt < 0 || !Number.isFinite(pressure) || pressure < 0 || pressure > 1 ||
      !Number.isFinite(resistance) || resistance < 0 || resistance > 1 ||
      (driven ? !Number.isFinite(source.wheelRad) || typeof source.epoch !== "string"
        : source.kind !== "coast")) return suspend("invalid");
  if (input.pause) return suspend("paused");

  const clock = driven ? { phase: source.wheelRad, epoch: source.epoch } : {};
  // A fresh phase is only a reference. Coast can consume the current display
  // interval on resume, but reject a stale gap (> V3's 0.1 s display horizon).
  if ((prev.suspended && (driven || dt > 0.1)) ||
      (driven && (prev.epoch !== source.epoch || prev.phase === undefined))
      || (!driven && prev.phase !== undefined)) {
    const { angle, omega, pull } = prev;
    return { status: "sync", state: { angle, omega, pull, ...clock, suspended: false } } as const;
  }
  if (dt === 0) return { status: "hold", state: { ...prev, ...clock, suspended: false } } as const;

  // A full squeeze stops coasting. Only an explicit moving source can restart
  // it. Partial coasting fades exponentially, independent of frame subdivision.
  let omega: number, step: number;
  if (driven) {
    step = (source.wheelRad - prev.phase!) * (1 - resistance);
    omega = step / dt;
  } else if (resistance === 1) {
    omega = step = 0;
  } else {
    const decay = -Math.log1p(-resistance);
    omega = prev.omega * Math.exp(-decay * dt);
    step = prev.omega * (decay ? -Math.expm1(-decay * dt) / decay : dt);
    if (source.reverse) step = -step;
  }
  const angle = prev.angle + step;
  if (![angle, omega].every(Number.isFinite)) return suspend("invalid");
  // Same presentation easing as the V3 arm (Viewport.tsx), with exact endpoints.
  const residual = (prev.pull - pressure) * Math.exp(-12 * Math.min(0.1, dt));
  const pull = Math.abs(residual) < 1e-6 ? pressure : pressure + residual;
  return { status: "active", state: { angle, omega, pull, ...clock, suspended: false } } as const;
}

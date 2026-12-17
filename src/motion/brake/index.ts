import { Matrix4 } from "three";
import type { Interaction, Offsets } from "../../v4/foundation/contracts";
import { bindSide } from "./bind";
import { advanceAxis, initialAxis, type AxisState, type Pair, type Side, type Source } from "./state";

export type { Pair, Side, Source };
/** Normalized, precomputed for this installed caliper. Dimensions here
 * are fractions of each D2 lining's nominal (exaggerated) clearance. */
export interface BrakeTuning {
  offset: number;
  innerAdjust: number;
  travel: (pull: number) => number;
  resistance: (pull: number) => number;
}
export interface BrakeInput {
  tuning?: BrakeTuning;
  /** Seconds since the preceding displayed frame. */
  dt: number;
  selection: Readonly<Record<string, string>>;
  /** Change on replacement of the same geometry, per side if needed. */
  revision?: Partial<Pair<string>>;
  paused?: boolean;
  /** Optional IF04 context from the host. Never changes a gear or a solver. */
  event?: "adjust" | "step" | "replay";
  step?: number | null;
  pressure: Pair<number>;
  source: Pair<Source>;
}
interface Memory {
  axis: AxisState;
  binding?: string;
}
export type BrakeState = Pair<Memory>;
export function initialBrake(omega: Pair<number> = { front: 0, rear: 0 },
    angle: Pair<number> = { front: 0, rear: 0 }): BrakeState {
  return { front: { axis: initialAxis(omega.front, angle.front) },
    rear: { axis: initialAxis(omega.rear, angle.rear) } };
}

/** Pure preview: commit result.state once per presented frame. Use the same
 * previous state for repeated picking / fitting. paused can contain just the
 * X roots or the full F1 paused set. No frame, anchor or mesh is mutated. */
export function sampleBrake(previous: BrakeState, frame: Interaction,
    paused: ReadonlySet<string>, input: BrakeInput) {
  const parts = new Map(frame.anchors.map(p => [p.partId, p]));
  const offsets = new Map<string, Matrix4>();
  const held = new Map<string, Matrix4>();
  const blocked = new Set(paused);
  for (const id of frame.order) {
    const parent = parts.get(id)?.parentId;
    if (parent && blocked.has(parent)) blocked.add(id);
  }

  function sample(side: Side) {
    const old = previous[side];
    const result = bindSide(parts, input.selection, side);
    if ("gap" in result) {
      return { status: "unbound" as const, gap: result.gap, chain: null,
        memory: { ...old, axis: { ...old.axis, suspended: true } } };
    }
    const { chain } = result;
    const binding = JSON.stringify([chain.body, chain.caliper, chain.host,
      input.selection["slot.rear_frame"], input.revision?.[side]]);
    const swapped = old.binding !== undefined && old.binding !== binding;
    const conflict = chain.affected.some(id => blocked.has(id));
    // A release may arrive after the last animation tick before teardown.
    // Finish only that side's return. Keep held commands and wheel phase.
    const released = input.pressure[side] === 0 && (frame.progress > 0 || swapped);
    const axis = released ? { ...old.axis, pull: 0 } : old.axis;
    const tune = !input.paused && !conflict && !swapped && frame.progress === 0 ? input.tuning : undefined;
    const next = advanceAxis(swapped ? { ...axis, suspended: true } : axis, {
      dt: input.dt, source: input.source[side], pressure: input.pressure[side],
      resistance: tune?.resistance(input.pressure[side]),
      pause: !!input.paused || conflict,
    });
    const { angle, pull } = next.state;
    // Paused mechanical bases are separate from live IF03 deltas. I1 uses
    // these only on transient rest copies, never in the motion map.
    function put(id: string, delta: Matrix4) {
      (blocked.has(id) ? held : offsets).set(id, delta);
    }
    if (angle !== 0) put(chain.body, new Matrix4().makeRotationZ(angle));
    if (pull !== 0) {
      // Both drop-bar blades pivot back about Z. Flat bars use mirrored Y pivots.
      put(chain.blade, input.selection["bike.type"]==="road" && !chain.mechanical
        ? new Matrix4().makeRotationZ(-.30 * pull)
        : new Matrix4().makeRotationY((side === "front" ? -0.3 : 0.3) * pull));
    }
    if (pull || tune) {
      // The mount and its children share a local Z axis. Subtract inherited
      // travel at either lining's stop so even extreme setups cannot pass
      // through the rotor. A cable's inner adjuster never follows its arm.
      const outer = chain.outerGap - 1e-6, inner = chain.innerGap - 1e-6;
      const offset = tune?.offset ?? 0;
      const shift = Math.max(-inner, Math.min(outer, offset * (offset > 0 ? outer : inner)));
      const travel = tune?.travel(pull) ?? pull;
      const outerZ = (outer - shift) * travel;
      let innerZ = (inner + shift) * travel;
      if (chain.arm) {
        // D2 exaggerates the two sides by different amounts. After an
        // outward shift, scale the adjuster against its new clearance.
        const adjust = tune?.innerAdjust ?? 0;
        const scale = offset > 0 ? (inner + shift) / (1 + offset) : inner;
        innerZ = adjust ? inner + shift - Math.max(0, 1 + offset - adjust) * scale : 0;
      }
      if (shift) put(chain.caliper, new Matrix4().makeTranslation(0, 0, shift));
      if (outerZ) put(chain.outer, new Matrix4().makeTranslation(0, 0, outerZ));
      if (innerZ) put(chain.inner, new Matrix4().makeTranslation(0, 0, -innerZ));
      if (chain.arm && travel)
        put(chain.arm, new Matrix4().makeRotationZ(-0.1 * Math.min(1, travel)));
    }
    return { status: conflict ? "exploded" as const : next.status, gap: null, chain,
      memory: { axis: next.state, binding } };
  }
  const front = sample("front"), rear = sample("rear");
  const state: BrakeState = { front: front.memory, rear: rear.memory };
  function reading(side: Side, sample: typeof front) {
    const requested = input.pressure[side];
    return { requested: Number.isFinite(requested) ? requested : null, actual: state[side].axis.pull,
      wheelRad: state[side].axis.angle, status: sample.status, gap: sample.gap };
  }
  const status = { configId: input.selection["slot.brakes"], modelReference: null,
    step: input.step ?? null, event: input.event ?? null,
    front: reading("front", front), rear: reading("rear", rear) };
  return {
    state, status,
    front, rear, offsets: offsets as Offsets, held: held as Offsets,
  };
}
export type BrakeSample = ReturnType<typeof sampleBrake>;

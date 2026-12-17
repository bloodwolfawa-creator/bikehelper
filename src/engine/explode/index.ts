import { Matrix4, Vector3 } from "three";
import type { Interaction, Part } from "../../v4/foundation/contracts";
import { changeView, orderParts } from "../../v4/foundation/frame";
import { steeringAxis, tolerance, unitsPerMm } from "../../v4/foundation/head";

const bench = "l2.headset.";
const levels = ["assembly", "local", "part"] as const;
type Level = Interaction["level"];

interface Joint {
  id: string;
  parent: string;
  level: Level;
  start: number;
  gap: number;
  /** Checked world direction for branches that do not run along the stack. */
  axis?: Vector3;
}

// Display clearances in the fixture's mm scale. No lower-bearing separation,
// fictitious faceplate, sideways bar slide or simulated fork compression.
const stack = ([
  { id: "spacer", parent: "dust_cover", level: "assembly", start: 0, gap: 8 },
  { id: "spacer_below_2", parent: "spacer", level: "local", start: 0.10, gap: 6 },
  { id: "stem_clamp", parent: "spacer_below_2", level: "local", start: 0.20, gap: 7 },
  { id: "spacer_above", parent: "stem_clamp", level: "local", start: 0.30, gap: 7 },
  { id: "top_cap", parent: "spacer_above", level: "local", start: 0.40, gap: 7 },
  { id: "preload_bolt", parent: "top_cap", level: "part", start: 0.55, gap: 10 },
] satisfies Joint[]).map(j => ({ ...j, id: bench + j.id, parent: bench + j.parent }));

// G1 has three spacers BELOW the stem, unlike the bench. Keep the H1
// distances here so the per-interface X2 gains are applied only once.
// H1 supplies only the socket heads. These are illustration distances from
// their seats, NOT shaft lengths. The face stays on the bar (its own Z axis
// is the bar axis). Bolt offsets are relative to the moving clamp.
const sockets: Joint[] = [
  ...["0L", "0R", "2L", "2R"].map(key => ({
    id: "g1.faceBolt" + key, parent: "g1.face", level: "part" as const,
    start: 0.24, gap: 12, axis: new Vector3(1, 0, 0),
  })),
  ...["1", "2"].map(key => ({
    id: "g1.rearBolt" + key, parent: "g1.back", level: "part" as const,
    start: 0.24, gap: 12, axis: new Vector3(0, 0, 1),
  })),
];
const g1Stack: Joint[] = [
  { id: "g1.bottom", parent: "headset_assembly", level: "assembly", start: 0, gap: 7.5 },
  { id: "g1.middle", parent: "g1.bottom", level: "local", start: 0.06, gap: 4.8 },
  { id: "g1.top", parent: "g1.middle", level: "local", start: 0.12, gap: 4.8 },
  { id: "stem", parent: "g1.top", level: "local", start: 0.18, gap: 9.6 },
  { id: "g1.cap", parent: "stem", level: "local", start: 0.26, gap: 11.6 },
  { id: "g1.preload", parent: "g1.cap", level: "part", start: 0.42, gap: 4 },
  ...sockets,
];

// travel.json G2 v1.0. Scene units, parent-relative and already
// inclusive of the 0.022 display clearance. Never use the tier gain here.
const pullEnd = 0.32;
const g2Travel = new Map([
  ...sockets.map(j => [j.id, j.parent === "g1.face" ? 0.074 : 0.084] as const),
  ["g1.preload", 0.078] as const,
]);
const g2Source = (p?: Part) => /\bG2 v1\.0\b/.test(p?.source.ref ?? "");

function offset(p: Part, distance: number) {
  // Convert a world clearance to a local delta even for a rotated/scaled parent.
  const basis = new Matrix4().fromArray(p.world);
  const unit = new Vector3(...p.axisLocal).applyMatrix4(basis)
    .sub(new Vector3().setFromMatrixPosition(basis));
  return new Matrix4().makeTranslation(...new Vector3(...p.axisLocal)
    .multiplyScalar(distance / unit.length()).toArray());
}

function matches(p: Part | undefined, parent: Part | undefined, axis: Vector3) {
  if (!p || !parent || p.parentId !== parent.partId || !p.mates.includes(parent.partId)) return false;
  const basis = new Matrix4().fromArray(p.world);
  const rest = new Matrix4().fromArray(parent.world).multiply(new Matrix4().fromArray(p.rest));
  return Math.abs(basis.determinant()) > tolerance &&
    rest.elements.every((n, i) => Math.abs(n - p.world[i]) < tolerance) &&
    new Vector3(...p.axisLocal).transformDirection(basis).distanceTo(axis) <= tolerance;
}

function ease(progress: number, start: number) {
  const u = Math.max(0, (progress - start) / (1 - start));
  return u * u * (3 - 2 * u);
}

// IF03 display travel. The input is a single, unscaled parent-relative
// separation, in the caller's units. No scaling of rest transforms or meshes.
const gain = { assembly: 1.25, local: 1.3, part: 1.4 };
export function separation(level: Level, gap: number, progress: number, start = 0) {
  if (!(progress >= 0 && progress <= 1 && start >= 0 && start < 1 && Number.isFinite(gap)))
    throw new RangeError("Invalid separation");
  return gap * gain[level] * ease(progress, start);
}

/** Stateless local offsets. A child inherits its parent's movement exactly once
 * through F1 compose. Reverse scrubbing traverses the same positions. */
export function planHead(frame: Interaction) {
  const { anchors, selectedId, progress } = frame;
  if (!(progress >= 0 && progress <= 1)) throw new RangeError("Invalid progress");
  const bike = anchors[0]?.space === "bike";
  const byId = new Map(anchors.map(p => [p.partId, p]));
  const axis = bike ? new Vector3(...steeringAxis) : new Vector3(0, 1, 0);
  const g1 = bike && anchors.some(p => p.partId.startsWith("g1."));
  const g2 = g1 && anchors.some(p => g2Travel.has(p.partId) && g2Source(p));
  const joints: Joint[] = g1 ? g1Stack : bike
    ? [{ id: "stem", parent: "headset_assembly", level: "assembly", start: 0, gap: 32 }]
    : stack;
  const offsets = new Map<string, Matrix4>();
  let level = frame.level;
  let fault: string | undefined;

  for (const j of joints) {
    if (levels.indexOf(j.level) > levels.indexOf(level)) break;
    const child = byId.get(j.id), parent = byId.get(j.parent);
    const mixed = g2 && g2Travel.has(j.id) && (!g2Source(child) || !g2Source(parent));
    if (mixed || !matches(child, parent, j.axis ?? axis)) {
      // Whole affected tier falls back, including valid siblings in that tier.
      fault = j.id;
      level = j.level === "part" ? "local" : "assembly";
      break;
    }
  }
  const locked = fault === joints[0].id;
  // In part view pull the seven complete fasteners before any stack
  // displacement. Reverse follows the same curve: align, then insert.
  // Later transverse motion is inherited from each parent via compose.
  const extract = g2 && level === "part";
  const stackProgress = extract ? Math.max(0, (progress - pullEnd) / (1 - pullEnd)) : progress;
  if (!locked && progress > 0) for (const j of joints) {
    if (levels.indexOf(j.level) > levels.indexOf(level)) break;
    const p = byId.get(j.id)!;
    const pull = extract ? g2Travel.get(j.id) : undefined;
    if (pull !== undefined) {
      offsets.set(j.id, offset(p, pull * ease(Math.min(1, progress / pullEnd), 0)));
      continue;
    }
    // B0 has only one separable upper joint on the bike. Enlarge that gap
    // modestly for close-ups. Detailed stack IDs exist in the bench only.
    const focused = selectedId ?? (bike ? "stem" : bench + "top_cap");
    const extra = g1 ? Number(level === "part" && focused === j.id) :
      (bike && level !== "assembly" ? 8 : 0) +
      (level === "part" && focused === j.id ? 4 : 0);
    const travel = separation(j.level, j.gap + extra, stackProgress, j.start);
    if (travel > 0) offsets.set(j.id, offset(p, travel * unitsPerMm[p.space]));
  }

  const focus = new Set<string>();
  const muted = new Set<string>();
  const reference = g1 ? "frame_main" : bike ? "headset_assembly" : bench + "head_tube";
  const primary = selectedId ?? (bike ? "stem" : bench + "top_cap");
  const selected = byId.get(primary);
  for (const p of anchors) {
    const id = p.partId;
    if (g1 && id.startsWith("brake_levers")) continue; // G1's unverified static hose is hidden.
    // A face / stem selection should keep the clamp in view without fitting
    // both distant grip tips. Selecting the handlebar itself still fits both.
    const mate = selectedId && selected?.mates.includes(id) && !(g1 && id === "handlebar_grips");
    const key = id === reference || id === primary || mate;
    const upper = joints.some(j => j.id === id);
    if (g1) {
      const core = upper || ["headset_assembly", "g1.steerer", "g1.back", "g1.face"].includes(id);
      const base = ["g1.lower", "g1.race", "suspension_fork"].includes(id);
      if (level === "assembly" || core || key || (level === "local" && base)) focus.add(id);
      if (level === "part" && !key && !upper && !core && !base) muted.add(id);
      continue;
    }
    const detail = bike ? id === "handlebar_grips" || p.slotId === "slot.fork" : id === bench + "dust_cover";
    if (level === "assembly" || key || upper || (detail && level === "local")) focus.add(id);
    if (level !== "assembly" && !key && !(level === "local" && (upper || detail))) muted.add(id);
  }
  return { offsets, level, muted, focus, fault, locked };
}

export const explode = (frame: Interaction) => planHead(frame).offsets;

/** Validate a replacement before releasing the previous lease. Keep the last
 * good reference at rest on malformed input. The caller discards the bad lease. */
export function replaceHead(previous: Interaction, incoming: readonly Part[]) {
  let order: string[];
  try {
    order = orderParts(incoming);
    if (!incoming.length || incoming.some(p => p.space !== previous.anchors[0]?.space ||
      Math.abs(new Matrix4().fromArray(p.world).determinant()) <= tolerance ||
      Math.abs(new Matrix4().fromArray(p.rest).determinant()) <= tolerance))
      throw new Error("Empty, singular or cross-space replacement");
  } catch (error) {
    return { accepted: false, frame: changeView(previous, "assembly"), error: String(error) };
  }
  const selected = previous.anchors.find(p => p.partId === previous.selectedId);
  const next = incoming.find(p => p.partId === previous.selectedId) ??
    (selected?.slotId === "slot.fork" ? incoming.find(p => p.slotId === selected.slotId && !p.partId.startsWith("g1.")) : undefined);
  const frame = { ...previous, order, anchors: incoming, selectedId: next?.partId ?? null };
  return { accepted: true, frame };
}

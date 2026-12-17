import { Matrix4, type InstancedMesh } from "three";
import type { FormalSample } from "./formal";
import { prepareChainRelease } from "./release";
import { checkReport, captureRelease, type ReleaseModel } from "./releaseEvidence";

/** One complete state of the displayed assembly. Null means the verified
 * factory pose before the drive has ever advanced. No inferred gears. */
export interface ReleaseFrame {
  enabled?: boolean;
  sourceRevision: string;
  lease: object;
  exclusive: boolean;
  level: string;
  selectedId: string | null;
  detail: string;
  selection: Readonly<Record<string, string>>;
  config: string;
  supported: boolean;
  stopped: boolean;
  shifting: boolean;
  ring: number;
  teeth: number;
  sample: Pick<FormalSample, "status" | "chainStatus" | "teeth" | "phase" | "chain"> | null;
  progress: number;
  meshes: readonly InstancedMesh[];
  /** The four actual F1 world matrices in plate/roller/pin order. */
  roots: readonly Matrix4[];
}

// Evidence: 1.1.2 base1 and open-held1 only. Do not alias a different
// revision, a neighbouring phase or a whole crank turn to either pose.
const revision = "bcef09b6ce518daae72eb5a8ef87ef75c6b3c1bc43c78b37da1500ea2273853e";
const kit = {
  "slot.rear_frame": "full_sus_horst_29",
  "slot.fork": "coil_fork_100mm",
  "slot.drivetrain_front": "crankset_2x_36_26t",
  "slot.drivetrain_rear": "cassette_12s_10_51t_rd",
  "slot.brakes": "mechanical_disc_single_piston",
  "slot.wheelset": "wheelset_29_boost_ta_tubeless",
  "slot.seatpost": "dropper_post_internal",
};
const sizes = [972, 972, 76, 64];
const signatures = {
  rest: [0xd5dd7d79, 0x828e9001, 0xf8190e70, 0xf8190e70],
  held: [0x5a5ad2f1, 0x59b97db9, 0x231c5cf0, 0x231c5cf0],
};
// Keep a lease exclusive even if another adapter presents cloned meshes.
const owners = new WeakSet<object>();

// Float32 word checksum guards against capturing the wrong table (notably
// after parkChain). Geometry, actual gearing and the live phase are separate checks.
function signature(a: Float32Array) {
  let h = 0x811c9dc5;
  for (const w of new Uint32Array(a.buffer, a.byteOffset, a.length))
    h = Math.imul(h ^ w, 0x01000193);
  return h >>> 0;
}

function compatible(f: ReleaseFrame) {
  if (!f.lease || typeof f.lease !== "object" || f.level !== "assembly" || f.selectedId !== null ||
      f.detail !== "high" || f.config !== "front_2x_rear_12s" ||
      f.supported !== true || f.stopped !== true || f.shifting !== false ||
      f.ring !== 36 || f.teeth !== 51 ||
      !f.selection || Object.keys(f.selection).length !== Object.keys(kit).length ||
      !Object.entries(kit).every(([k, v]) => f.selection[k] === v)) return false;
  return true;
}

type Measured = NonNullable<ReturnType<typeof captureRelease>>;
function pose(f: ReleaseFrame, proof?: Measured) {
  if (f.enabled !== true || f.exclusive !== true || !compatible(f)) return null;
  if (proof) return proof.current(f) ? (f.sample === null ? "rest" : "held") : null;
  if (f.sourceRevision !== revision) return null;
  const s = f.sample;
  if (s === null) return "rest";
  if (s?.status !== "ok" || s.chainStatus !== "active" || s.teeth !== 51 ||
      s.chain?.phase !== 14.400000000000006) return null;
  const p = s.phase;
  return p?.crankRad === -2.5132741228718345 &&
    p.cassetteRad === -1.774075851438942 && p.wheelRad === -1.774075851438942 &&
    p.chainTravel === 0.38352660169479824 ? "held" : null;
}

function zAt(p: number) {
  const u = Math.min(1, p / .76);
  return 1.219 * u * (2 - u);
}

// The original assembly track has no lateral or vertical motion during
// release. Later X2 may translate the complete loop down. Never add Z twice.
function commonZ(f: ReleaseFrame) {
  const p = f.progress;
  if (!Number.isFinite(p) || p < 0 || p > 1 || f.roots?.length !== 4 || !f.roots[0]) return null;
  const v = Math.max(0, (p - .36) / .64);
  const expected = new Matrix4().makeTranslation(0, -.74 * v * v * (3 - 2 * v),
    zAt(p));
  for (const m of f.roots) {
    if (!m || m.elements.length !== 16 || m.elements.some((v, j) => !Number.isFinite(v) ||
        Math.abs(v - expected.elements[j]) > 1e-10)) return null;
  }
  return f.roots[0].elements[14];
}

function ready(f: ReleaseFrame) {
  return f.progress === 0 && commonZ(f) === 0 && f.meshes?.length === 4 &&
    Array.from(f.meshes).every((m,k) => m?.isInstancedMesh && m.count === 132 &&
      m.geometry?.attributes.position?.count === sizes[k] && m.instanceMatrix?.count === 132 &&
      m.instanceMatrix.itemSize === 16 && m.instanceMatrix.array instanceof Float32Array &&
      m.instanceMatrix.array.length === 132 * 16);
}

/** Offline probe only. Returns fresh buffers, never a writer or a session. */
export async function trialChainRelease(f: ReleaseFrame, model: ReleaseModel) {
  try {
    if (!compatible(f) || !ready(f)) return null;
    const capture = captureRelease(f, model);
    if (!capture) return null;
    return {
      binding: await capture.binding,
      sample(progress: number, roots: readonly Matrix4[]) {
        const z = commonZ({ ...f, progress, roots });
        return z === null ? null : capture.sample(progress, z);
      },
    };
  } catch { return null; }
}

/** Explicit measured path. Pin the report independently of the candidate.
 * Failure does not fall through to legacy authorization. */
export async function beginMeasuredChainRelease(f: ReleaseFrame, model: ReleaseModel,
  report: string, pinnedReportSha256: string) {
  try {
    if (f.enabled !== true || f.exclusive !== true || !compatible(f) || !ready(f)) return null;
    const proof = captureRelease(f, model);
    if (!proof || await checkReport(proof, report, pinnedReportSha256, zAt) !== "verified") return null;
    // The scene may have advanced during the asynchronous digests.
    if (!ready(f) || !proof.atOrigin(f)) return null;
    return arm(f, proof);
  } catch { return null; }
}

type Publish = (absolute: readonly Float32Array[]) => void;
export type ReleaseResult = "applied" | "unchanged" | "closed" | "rewind" | "lost";

/** Arm at zero, before parkChain. The sole compositor copies a complete
 * batch synchronously. For a layer/gear change, rewind on the OLD binding
 * before committing the change. Discard only when the old lease is retired. */
export function beginChainRelease(frame: ReleaseFrame) {
  return arm(frame);
}

function arm(frame: ReleaseFrame, proof?: Measured) {
  const mode = pose(frame, proof);
  if (!mode || !ready(frame))
    return null;
  const lease = frame.lease, meshes = Array.from(frame.meshes);
  if (owners.has(lease) || meshes.some(m => owners.has(m.instanceMatrix.array.buffer))) return null;
  if (proof ? meshes.some((m,k) => !m.instanceMatrix.array.every((v,i) => v === proof.source[k][i]))
            : meshes.some((m,k) => signature(m.instanceMatrix.array as Float32Array) !== signatures[mode][k]))
    return null;
  const attrs = meshes.map(m => m.instanceMatrix);
  const geometries = meshes.map(m => m.geometry);
  const arrays = attrs.map(a => a.array as Float32Array);
  const buffers = arrays.map(a => a.buffer);
  if (new Set(buffers).size !== 4) return null;
  const tables = meshes.map(m => Array.from({length: m.count}, (_, i) => {
    const matrix = new Matrix4();
    m.getMatrixAt(i, matrix);
    return matrix;
  }));
  const release = prepareChainRelease({ tables, crankRad: frame.sample?.phase.crankRad ?? 0,
    single: false, double: true, rear: "horst" });
  if (!release) return null;

  const { sample } = release;
  const source = arrays.map(a => a.slice());
  let last = source, progress = 0, withdrawing = false, closed = false, publishing = false;
  const matches = (rows: readonly Float32Array[]) =>
    arrays.every((a, k) => a.length === rows[k].length && a.every((v, i) => v === rows[k][i]));
  owners.add(lease);
  buffers.forEach(b => owners.add(b));
  function discard() {
    if (closed) return;
    closed = true;
    owners.delete(lease);
    buffers.forEach(b => owners.delete(b));
  }
  function present(f: ReleaseFrame, publish: Publish): ReleaseResult {
    if (closed) return "closed";
    if (publishing) return "unchanged";
    const p = f.progress;
    if (f.lease !== lease || f.exclusive !== true || f.meshes?.length !== 4 ||
        meshes.some((m,k) => m !== f.meshes[k] || m.instanceMatrix !== attrs[k] ||
          m.geometry !== geometries[k] || m.count !== 132 || attrs[k].array !== arrays[k]) || !matches(last)) {
      discard();
      return "lost";
    }
    const z = commonZ(f);
    if (pose(f, proof) !== mode || z === null || (withdrawing && p > progress)) {
      withdrawing = true;
      return "rewind";
    }
    if (p === progress && (p !== 0 || !withdrawing)) return "unchanged";
    let next = source;
    if (p > 0 && p < .14) {
      next = arrays.map(a => new Float32Array(a.length));
      sample(p, z, (k, i, m) => next[k].set(m.elements, 16 * i));
    }
    const changed = !matches(next);
    if (changed) {
      publishing = true;
      try {
        publish(next.map(a => a.slice()));
        if (!matches(next)) {
          discard();
          return "lost";
        }
      } catch (e) {
        discard();
        throw e;
      } finally {
        publishing = false;
      }
    }
    last = next;
    progress = p;
    if (p === 0) {
      discard();
      return "closed";
    }
    return changed ? "applied" : "unchanged";
  }
  return { mode, present, rewind: () => { withdrawing = true; }, discard };
}

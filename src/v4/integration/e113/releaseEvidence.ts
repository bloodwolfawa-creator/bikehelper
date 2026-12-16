import { Matrix4, type BufferAttribute, type Mesh, type Object3D } from "three";
import { prepareChainRelease } from "./release";
import type { ReleaseFrame } from "./releaseGuard";

const parts = ["frame_full_sus", "crankset_2x", "cassette_12s", "rear_derailleur",
  "front_derailleur", "pedals"] as const;
export interface ReleaseModel {
  /** SHA-256 of the frozen input build, independently identified by the host. */
  artifactSha256: string;
  parts: Readonly<Record<typeof parts[number], Object3D>>;
}

// Normalized progress. Include the early frame conflict, both sides of the
// stay crossing and the return to the original X2 path.
export const releaseStations = Object.freeze([0, .001, .002, .005, .0085, .01, .012, .03, .03225, .0325,
  .03275, .033, .035, .04, .045, .046, .04625, .0465, .04675, .047, .052, .095, .14, 1]);

export interface ReleaseReport {
  sourceRevision: string;
  artifactSha256: string;
  binding: string;
  samples: {
    progress: number;
    forward: string;
    reverse: string;
    // Full instance counts and unresolved crossings in outer/inner/roller/pin order.
    checked: number[];
    unresolved: number[];
  }[];
  restoreError: number;
  duplicateWrites: number;
}

const hex = (s: string) => typeof s === "string" && /^[a-f0-9]{64}$/.test(s) && !/^0+$/.test(s);
const bytes = (a: ArrayBufferView) => new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
async function digest(data: Blob) {
  const sum = await crypto.subtle.digest("SHA-256", await data.arrayBuffer());
  return Array.from(new Uint8Array(sum), b => b.toString(16).padStart(2, "0")).join("");
}

export const releaseTableHash = (rows: readonly Float32Array[]) =>
  digest(new Blob(rows.map(row => bytes(row).slice())));

function identity(f: ReleaseFrame, model: ReleaseModel) {
  const s = f.sample;
  const phase = s === null ? null : [s?.phase?.crankRad, s?.phase?.cassetteRad,
    s?.phase?.wheelRad, s?.phase?.chainTravel, s?.chain?.phase];
  if (!hex(model?.artifactSha256) || typeof f.sourceRevision !== "string" ||
      !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(f.sourceRevision) || /^0+$/.test(f.sourceRevision) ||
      (phase && (!phase.every(Number.isFinite) || s?.status !== "ok" ||
        s.chainStatus !== "active" || s.teeth !== 51))) return null;
  return JSON.stringify(["E1-1.1.4", f.sourceRevision, model.artifactSha256, f.detail,
    f.config, Object.entries(f.selection).sort(), f.ring, f.teeth, phase]);
}

// Capture actual collision surfaces, not name/count proxies. No updateMatrix,
// clone of the scene graph, or writes to the visible instance attributes.
function surfaces(f: ReleaseFrame, model: ReleaseModel) {
  const roots = [...f.meshes, ...parts.map(k => model.parts[k])];
  const payload: BlobPart[] = [];
  const checks: (() => boolean)[] = [];
  const origins: (() => boolean)[] = [];
  const meta: unknown[] = [];
  const visited = new Set<Object3D>();
  function attribute(a: BufferAttribute) {
    if (!a.isBufferAttribute || !a.count || a.normalized) throw Error("unsupported surface");
    const original = a.array, data = bytes(original).slice();
    const { itemSize, count, version } = a;
    payload.push(data);
    checks.push(() => {
      if (a.array !== original || a.count !== count || a.itemSize !== itemSize ||
          a.version !== version || a.normalized) return false;
      const live = bytes(original);
      if (live.length !== data.length) return false;
      for (let i = 0; i < live.length; i++) if (live[i] !== data[i]) return false;
      return true;
    });
    return [original.constructor.name, itemSize, count, data.length];
  }
  roots.forEach((root, k) => {
    let count = 0;
    root.traverse(o => {
      if (visited.has(o) || !o.matrixWorld.elements.every(Number.isFinite)) throw Error("surface");
      visited.add(o);
      const origin = o.matrixWorld.clone();
      origins.push(() => origin.equals(o.matrixWorld));
      const children = o.children.slice();
      checks.push(() => o.children.length === children.length && children.every((c,i) => c === o.children[i]));
      const m = o as Mesh;
      if (!m.isMesh) return;
      if (k >= 4 && "instanceMatrix" in m) throw Error("unsupported instance");
      const g = m.geometry, pos = g.attributes.position as BufferAttribute, idx = g.index;
      const { start, count: length } = g.drawRange;
      if (pos.itemSize !== 3 || (idx && idx.itemSize !== 1)) throw Error("shape");
      checks.push(() => m.geometry === g && g.attributes.position === pos && g.index === idx &&
        g.drawRange.start === start && g.drawRange.count === length);
      meta.push([k, count++, m.name, m.matrixWorld.toArray(), start, length,
        attribute(pos), idx && attribute(idx)]);
    });
    if (!count) throw Error("missing surface");
  });
  return { payload, meta, atOrigin: () => origins.every(test => test()), current: () => parts.every((k,i) => model.parts[k] === roots[i+4])
    && checks.every(test => test()) };
}

export function captureRelease(f: ReleaseFrame, model: ReleaseModel) {
  const id = identity(f, model);
  if (!id || !model.parts || !globalThis.crypto?.subtle) return null;
  const geometry = surfaces(f, model);
  const { lease, sourceRevision } = f, { artifactSha256 } = model;
  const meshes = Array.from(f.meshes);
  const arrays = meshes.map(m => m.instanceMatrix.array as Float32Array);
  const source = arrays.map(a => a.slice());
  const origin = f.roots.map(m => m.clone());
  const tables = source.map(row => Array.from({ length: 132 }, (_, i) => new Matrix4().fromArray(row, i*16)));
  const chain = f.sample?.chain;
  if (chain && (chain.pins.length !== 132 || tables[3].some((m,i) =>
    ![...chain.pins[i],chain.heights[i]].every((v,j) => Number.isFinite(v) &&
      Math.abs(v - m.elements[12+j]) < 1e-5)))) return null;
  const release = prepareChainRelease({ tables, crankRad: f.sample?.phase.crankRad ?? 0,
    single: false, double: true, rear: "horst" });
  if (!release) return null;
  const header = JSON.stringify([id, f.roots.map(m => m.toArray()), release.seams,
    meshes.map(m => [m.count, m.instanceMatrix.count, m.instanceMatrix.itemSize]), geometry.meta]);
  const binding = digest(new Blob([header, ...geometry.payload, ...source]));
  const sample = (p: number, z: number) => {
    const rows = source.map(row => new Float32Array(row.length));
    release.sample(p, z, (k, i, m) => rows[k].set(m.elements, i*16));
    return rows;
  };
  const current = (next: ReleaseFrame) => next.lease === lease && identity(next, model) === id &&
    meshes.every((m,i) => next.meshes[i] === m && m.instanceMatrix.array === arrays[i]) && geometry.current();
  const atOrigin = (next: ReleaseFrame) =>
    origin.every((m,i) => m.equals(next.roots[i])) && geometry.atOrigin();
  return { binding, sample, current, source, atOrigin, sourceRevision, artifactSha256 };
}

// The caller pins a digest of the independently reviewed measurement file.
// A candidate or a report's self-declared success is never a permit.
export async function checkReport(capture: NonNullable<ReturnType<typeof captureRelease>>,
  raw: string, pinned: string, zAt: (progress: number) => number) {
  if (!hex(pinned) || typeof raw !== "string" || await digest(new Blob([raw])) !== pinned) return "untrusted";
  const report: ReleaseReport = JSON.parse(raw);
  if (report.sourceRevision !== capture.sourceRevision || report.artifactSha256 !== capture.artifactSha256 ||
      report.binding !== await capture.binding) return "mismatch";
  if (report.restoreError !== 0 || report.duplicateWrites !== 0 || !Array.isArray(report.samples) ||
      !releaseStations.every(p => report.samples.some(s => s.progress === p))) return "incomplete";
  let conflicts = false;
  const seen = new Set<number>();
  for (const s of report.samples) {
    const p = s.progress;
    if (!Number.isFinite(p) || p < 0 || p > 1 || seen.has(p) ||
        !Array.isArray(s.checked) || s.checked.length !== 4 || !s.checked.every(n => n === 132) ||
        !Array.isArray(s.unresolved) || s.unresolved.length !== 4 || !s.unresolved.every(n => Number.isInteger(n) && n >= 0) ||
        s.forward !== s.reverse || s.forward !== await releaseTableHash(capture.sample(p, zAt(p)))) return "invalid-sample";
    if (s.unresolved.some(n => n > 0)) conflicts = true;
    seen.add(p);
  }
  return conflicts ? "unresolved" : "verified";
}

import { InstancedMesh } from "three";
import { inspect } from "../../../motion/drive/geometry";
import type { Interaction } from "../../foundation/contracts";
import type { Body } from "../body";
import { beginChainRelease, type ReleaseFrame } from "./releaseGuard";

// Frozen inputs for this integration check. No URL override or alias to
// an older assembly. Keep the release guard active.
export const assemblySource = "6fa84bf15f853db2acd49789a1873565b952f8f3cca47282e50e38ab01514788";

export function releaseProbe(body: Body, detail: string) {
  const lease = body.drivetrain;
  if (!lease || !body.drive.supported) return;
  const profile = inspect(lease);
  if (!profile.ok) return;
  const {ring, cogs} = profile;
  const {config} = lease;
  const meshes = body.items.filter(i => i.unit.id === profile.chain)
    .map(i => i.unit.mesh).filter((m): m is InstancedMesh => m instanceof InstancedMesh);
  if (meshes.length !== 4) return;

  let atZero: ReleaseFrame | undefined;
  let result: "idle" | "ineligible" | "rejected" | "admitted" = "idle";
  function observe(frame: Interaction, running: boolean, parking: boolean) {
    // Only use a completed, stopped, zero-progress draw of this lease. A
    // resumed nonzero view must not invent the missing pre-park snapshot.
    if (frame.progress !== 0) return;
    atZero = undefined;
    const sample = body.drive.sample;
    if (parking || running || frame.level !== "assembly" || frame.selectedId ||
        (sample && !("joints" in sample))) return;
    atZero = {
      enabled: true, sourceRevision: assemblySource, lease: body,
      level: frame.level, selectedId: frame.selectedId, progress: frame.progress,
      detail, selection: body.selection, config,
      supported: body.drive.supported, stopped: !running, exclusive: true,
      // This recipe has only the fixed largest cog. There is no tuner input.
      shifting: sample != null && sample.status !== "ok", ring,
      teeth: sample ? sample.teeth ?? NaN : cogs[0].teeth,
      sample: sample ?? null, meshes, roots: meshes.map(m => m.matrix.clone()),
    };
  }
  function beforePark(frame: Interaction, running: boolean, parking: boolean) {
    const frozen = atZero;
    atZero = undefined;
    if (!frozen) return;
    if (parking || running || frame.level !== "assembly" || frame.selectedId ||
        frozen.sample !== (body.drive.sample ?? null) ||
        meshes.some((m,i) => !m.visible || !m.matrix.equals(frozen.roots[i]))) {
      result = "ineligible";
      return;
    }
    // Admission only. Never pass a refusal to the 1.1.2 writer. A future
    // compatible version needs its own verified present/rewind lifecycle.
    const session = beginChainRelease(frozen);
    result = session ? "admitted" : "rejected";
    session?.discard();
  }
  return { observe, beforePark, get result() { return result; } };
}

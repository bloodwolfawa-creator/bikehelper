import { roadIdentity } from "../../data/road";
import { MeshStandardMaterial, Texture } from "three";
import { defaultSelection, SwappableSlotRegistry } from "../../data/assembly";
import { B_GAP_GREEN, gearsFor, drivetrainTunerBench, readDrivetrain } from "../../engine/simulators/drivetrainTuner";
import { release, type Unit } from "../../engine/sceneTypes";
import type { L2Params } from "../../engine/subsystems/types";
import type { Adapters, Asset, AssetUse, Lease, Link, Space, Surface, Tuning } from "./contracts";
import { sourceFor, type NodeBinding } from "./head";

export function describeSurface(slot: string, material: MeshStandardMaterial): Surface {
  return {
    slot, colorLinear: [material.color.r, material.color.g, material.color.b], metalness: material.metalness,
    roughness: material.roughness,
    maps: Object.entries(material).flatMap(([usage, texture]) =>
      texture instanceof Texture ? [{
        usage, textureId: texture.name || slot + "/" + usage,
        colorSpace: texture.colorSpace, uv: texture.channel,
      }] : []),
  };
}

export function builtIn(space: Space, nodes: NodeBinding[]): Asset {
  const slots = new Map<MeshStandardMaterial, string>();
  const assetId = "B0/" + space;
  const bindings = nodes.map(({ path, partId, mesh }) => ({
    path, partId,
    slots: [mesh.material].flat().map(material => {
      if (!(material instanceof MeshStandardMaterial)) throw new Error("Unsupported material " + path);
      if (!slots.has(material)) slots.set(material, "surface-" + slots.size);
      return slots.get(material)!;
    }),
  }));
  return {
    assetId, lod: "builtin", payload: null, nodes: bindings, fallbackId: assetId,
    surfaces: Array.from(slots, ([m, slot]) => describeSurface(slot, m)),
    source: sourceFor(space),
  };
}

function nonBlank(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function known(value: unknown) {
  return nonBlank(value) && !/^(unknown|pending|unverified|n\/a|未知|待核|不明)$/i.test(value.trim());
}

/** A load always displays the asset. Selecting a finish also needs adaptation
 * rights. Binary assets default to the bundle policy unless explicitly previewed. */
export async function acquire(asset: Asset, adapters: Adapters, signal: AbortSignal,
  finishId?: string, usage: AssetUse = asset.lod === "builtin" ? "view" : "redistribute") {
  if (!adapters.load) throw new Error("Missing asset adapter");
  signal.throwIfAborted();
  const { source, payload, lod } = asset;
  if (!nonBlank(asset.assetId) || !nonBlank(asset.fallbackId))
    throw new Error("Missing asset or fallback ID");
  if (finishId !== undefined && !nonBlank(finishId)) throw new Error("Invalid finish ID");
  if (!known(source?.ref) || !known(source?.license)) throw new Error("Unknown asset source or license");
  if (!["view", "adapt", "redistribute"].includes(usage) ||
      source.rights?.view !== "yes" || source.rights[usage] !== "yes" ||
      (finishId !== undefined && source.rights.adapt !== "yes"))
    throw new Error("Asset use not authorized");
  if (lod === "builtin") {
    if (payload !== null) throw new Error("Invalid builtin asset identity");
  } else if ((lod !== "high" && lod !== "low") || !payload ||
      typeof payload.sha256 !== "string" || !/^[0-9a-f]{64}$/i.test(payload.sha256) ||
      !Number.isSafeInteger(payload.bytes) || payload.bytes <= 0) {
    throw new Error("Invalid asset identity");
  }
  const paths = new Set(asset.nodes.map(node => node.path));
  const slots = new Set(asset.surfaces.map(s => s.slot));
  if (!paths.size || paths.size !== asset.nodes.length || slots.size !== asset.surfaces.length ||
      asset.nodes.some(n => !n.partId || !n.path || !n.slots.length || n.slots.some(s => !slots.has(s))))
    throw new Error("Invalid asset binding");
  const lease = await adapters.load(asset, signal, finishId);
  if (signal.aborted) {
    lease.release();
    signal.throwIfAborted();
  }
  return lease;
}

/** For a fresh, exclusively owned B0 fixture only. */
export function ownBuiltin(units: Unit[]): Lease {
  let live = true;
  return { units, release() { if (live) { live = false; release(units); } } };
}

export function readTuning(params: L2Params, selection = defaultSelection,
  step: number | null = null, event: Tuning["event"] = "adjust",
  targetGear = (params.gearIndex ?? gearsFor(params).length-1) + 1): Tuning {
  if (!drivetrainTunerBench.availableWhen(selection)) throw new Error("Unavailable drivetrain bench");
  const { readings, warnings } = readDrivetrain(params);
  return {
    configId: roadIdentity(selection)+SwappableSlotRegistry.map(s => selection[s.slotId] ?? s.defaultVariantId).join("/"),
    targetGear, selectedGear: (params.gearIndex ?? gearsFor(params).length-1) + 1,
    actualGear: readings.seated + 1, teeth: readings.cogTeeth, gapMm: readings.bGapMm,
    simulationBandMm: B_GAP_GREEN, modelReference: null,
    limits: warnings.map(w => w.code).filter(c => c.includes("limit") || c === "cable_unclamped"),
    warnings, step, event,
  };
}

export function validateLink(link: Link, ids: ReadonlySet<string>, content: ReadonlySet<string>) {
  if (![link.partId, link.anchorId, link.returnTo.selectedId].every(id => ids.has(id)) ||
      !content.has(link.contentId)) throw new Error("Unresolved link " + link.contentId);
  if (link.compatibility.status !== "unknown" && !link.compatibility.basis.trim())
    throw new Error("Missing compatibility basis");
  for (const [slotId, variants] of Object.entries(link.variants)) {
    const slot = SwappableSlotRegistry.find(s => s.slotId === slotId);
    if (!slot || !variants.length || variants.some(id => !slot.variants.some(v => v.variantId === id)))
      throw new Error("Unknown variant " + slotId);
  }
}

import { acquire } from "../../v4/foundation/bridge";
import type { Asset, AssetUse, Lease } from "../../v4/foundation/contracts";
import type { Unit } from "../sceneTypes";
import { builtin } from "./binding";
import { decode, verify } from "./glb";
import { instantiate } from "./instance";
import { withinBudget, type Budget } from "./budget";
import { ModelPool } from "../../cache/v4/pool";
import { ByteCache, type CacheOptions } from "../../cache/v4/bytes";

export type Entry = { asset: Asset } & (
  { build: (signal: AbortSignal) => Unit[] | Promise<Unit[]>; textureIds?: "identity" } | { url: string }
);
export type Selection = Lease & { assetId: string; lod: Asset["lod"]; failures: string[] };

export interface LibraryOptions extends Budget { cache?: CacheOptions }

async function fetchModel(entry: Entry & { url: string }, signal: AbortSignal,
  budget: Budget, cache?: ByteCache) {
  const { asset, url } = entry;
  const payload = asset.payload!;
  if (payload.bytes > (budget.maxBytes ?? Infinity)) throw new Error("Payload budget exceeded");
  const target = new URL(url, document.baseURI);
  if (target.origin !== location.origin || !["https:", "http:"].includes(target.protocol))
    throw new Error("Expected a local model URL");
  let bytes = await cache?.read(asset, data => verify(data, payload));
  let persist = false;
  signal.throwIfAborted();
  if (!bytes) {
    // Bypass the older network-first runtime cache. It cannot check IF02 hashes.
    const response = await fetch(target, { signal, mode:"same-origin", redirect:"error", cache:"no-store" });
    if (!response.ok) throw new Error("HTTP " + response.status);
    bytes = await response.arrayBuffer();
    await verify(bytes, payload);
    persist = !/no-store/i.test(response.headers.get("cache-control") ?? "");
  }
  const model = await decode(asset, bytes, signal);
  try {
    withinBudget(model, budget);
    if (persist) await cache?.write(asset, bytes, signal);
    return model;
  } catch (error) {
    model.release();
    throw error;
  }
}

const rank = { high: 2, low: 1, builtin: 0 };

export function createAssetLibrary(entries: readonly Entry[], options: LibraryOptions = {}) {
  const pool = new ModelPool();
  const cache = new ByteCache(options.cache);
  const { cache: _, ...budget } = options;
  if (Object.values(budget).some(v => v !== undefined && (!Number.isSafeInteger(v) || v < 0)))
    throw new Error("Invalid model budget");
  // The caller supplies a reviewed, per-variant catalogue. Never follow a
  // fallback across parts or let an incoming request override its rights.
  const registry = new Map(entries.map(e => [e.asset.assetId, { ...e, asset: structuredClone(e.asset) }]));
  if (registry.size !== entries.length) throw new Error("Duplicate asset ID");
  for (const { asset } of registry.values()) {
    const next = registry.get(asset.fallbackId)?.asset;
    if (!next || (asset.lod === "builtin" ? next.lod !== "builtin" || next.fallbackId !== next.assetId
      : !(rank[next.lod] < rank[asset.lod])) ||
        !asset.nodes.every(n => n.partId.trim() && n.path.trim() &&
          next.nodes.some(other => other.partId === n.partId)))
      throw new Error("Invalid asset fallback: " + asset.assetId);
  }

  async function open(id: string, signal: AbortSignal, usage?: AssetUse,
    maxLod: Asset["lod"] = "high"): Promise<Selection> {
    let entry = registry.get(id);
    if (!entry) throw new Error("Unknown asset ID");
    if (!Object.hasOwn(rank,maxLod)) throw new Error("Unknown LOD");
    const use = usage ?? (entry.asset.lod === "builtin" ? "view" : "redistribute");
    const failures: string[] = [];
    while (rank[entry.asset.lod] > rank[maxLod]) entry = registry.get(entry.asset.fallbackId)!;
    for (;;) {
      const current: Entry = entry;
      const asset: Asset = current.asset;
      let started = false;
      try {
        // IF02 rejects invalid declarations and unauthorized uses before I/O.
        // Recheck each fallback independently with the same requested use.
        const result = await acquire(asset, { async load() {
          started = true;
          return pool.borrow(asset.assetId, signal, async shared => {
            if ("build" in current && asset.lod === "builtin")
              return builtin(asset, await current.build(shared), current.textureIds);
            if ("url" in current && asset.lod !== "builtin")
              return fetchModel(current, shared, budget, use === "redistribute" ? cache : undefined);
            throw new Error("Source type mismatch");
          }, instantiate);
        } }, signal, undefined, use);
        return { ...result, assetId: asset.assetId, lod: asset.lod, failures };
      } catch (error) {
        signal.throwIfAborted();
        if (!started || asset.assetId === asset.fallbackId) throw error;
        failures.push(asset.assetId + ": " + String(error));
        entry = registry.get(asset.fallbackId)!;
      }
    }
  }
  /** One selected lease per display slot. Keep the previous model on error,
   * and abort a pending request when the user makes another selection. */
  function slot() {
    let pending: AbortController | undefined;
    let current: Selection | undefined;
    function clear() {
      pending?.abort();
      pending = undefined;
      current?.release();
      current = undefined;
    }
    async function select(id: string, maxLod?: Asset["lod"], usage?: AssetUse) {
      pending?.abort();
      const controller = pending = new AbortController();
      try {
        const next = await open(id, controller.signal, usage, maxLod);
        if (controller.signal.aborted) {
          next.release();
          controller.signal.throwIfAborted();
        }
        current?.release();
        current = next;
        return next;
      } finally {
        if (pending === controller) pending = undefined;
      }
    }
    return { select, clear };
  }
  return { open, slot, clearCache: () => cache.clear(), stats: () => ({ ...pool.stats(), cache: cache.stats() }) };
}

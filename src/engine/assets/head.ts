import { acquire } from "../../v4/foundation/bridge";
import type { Asset, AssetUse, Lease } from "../../v4/foundation/contracts";
import type { NodeBinding } from "../../v4/foundation/head";
import { bindings } from "./binding";
import { withinBudget, type Budget } from "./budget";

type Detail = "low" | "high";
type Head = Lease & { asset: Asset; nodes: NodeBinding[] };
type Variant<T extends Head> = { asset: Asset; build: (signal: AbortSignal) => Promise<T> };

function validate(model: Head, expected: Asset) {
  const { asset } = model;
  if (asset.assetId !== expected.assetId || asset.lod !== "builtin" || asset.payload !== null ||
      asset.fallbackId !== expected.fallbackId || asset.source.ref !== expected.source.ref ||
      asset.source.license !== expected.source.license ||
      (["view","adapt","redistribute"] as const).some(k => asset.source.rights[k] !== expected.source.rights[k]))
    throw new Error("Unexpected procedural source");
  const map = bindings(expected);
  for (const { path,partId,mesh } of model.nodes) {
    [mesh.material].flat().forEach((material,i) => map.claim(path,i,mesh,material,partId));
  }
  map.complete();
}

/** G1 and F1 own their complete objects, including pick()'s WeakMap, pivots,
 * frame, hidden nodes and release(). Never clone or synthesize a binary LOD.
 * One slot per fork/hose combination, one consumer. Use clear() on unmount. */
export function createHeadSlot<G extends Head, B extends Head>(
  entries: { high: Variant<G>; low: Variant<G>; builtin: Variant<B> },
  options: Pick<Budget, "maxTriangles" | "maxTextureBytes"> = {}, usage: AssetUse = "redistribute") {
  const { high, low, builtin } = structuredClone({
    high:entries.high.asset, low:entries.low.asset, builtin:entries.builtin.asset,
  });
  const descriptors = { high, low, builtin };
  const ids = (a: Asset) => new Set(a.nodes.map(n => n.partId));
  const hi = ids(high), lo = ids(low);
  if (Object.values(descriptors).some(a => a.lod !== "builtin" || a.fallbackId !== builtin.assetId) ||
      builtin.fallbackId !== builtin.assetId || high.assetId === low.assetId ||
      !high.assetId.endsWith("/high") || low.assetId !== high.assetId.slice(0,-4) + "low" ||
      hi.size !== lo.size || [...hi].some(id => !lo.has(id)))
    throw new Error("Incompatible head variants");
  const budget = { ...options };
  if (Object.values(budget).some(v => v !== undefined && (!Number.isSafeInteger(v) || v < 0)))
    throw new Error("Invalid detail budget");

  type Level = Detail | "builtin";
  type Selected = { detail: Detail; model: G; failures: string[] } |
    { detail: "builtin"; model: B; failures: string[] };
  let current: Selected | undefined;
  const borrowed = new WeakSet<Head>();
  let pending: { detail: Level; controller: AbortController; task: Promise<Selected> } | undefined;

  async function load(request: Level, signal: AbortSignal): Promise<Selected> {
    const failures: string[] = [];
    const order: Level[] = ["high","low","builtin"];
    for (const detail of order.slice(order.indexOf(request))) {
      signal.throwIfAborted();
      if (current?.detail === detail) return { ...current, failures };
      const asset = descriptors[detail];
      let started = false;
      try {
        const model = await acquire(asset, { async load() {
          started = true;
          const result = await entries[detail].build(signal);
          try {
            signal.throwIfAborted();
            validate(result, asset);
            if (detail !== "builtin") withinBudget(result, budget);
            return result;
          } catch (error) {
            result.release();
            throw error;
          }
        } }, signal, undefined, usage);
        return detail === "builtin" ? { detail, model:model as B, failures } : { detail, model:model as G, failures };
      } catch (error) {
        signal.throwIfAborted();
        if (!started || detail === "builtin") throw error;
        failures.push(asset.assetId + ": " + String(error));
      }
    }
    throw new Error("No head fallback");
  }

  function select(detail: Level) {
    if (!Object.hasOwn(descriptors,detail)) throw new Error("Unknown detail");
    if (pending?.detail === detail) return pending.task;
    pending?.controller.abort();
    const controller = new AbortController();
    const task = load(detail,controller.signal).then(next => {
      if (controller.signal.aborted) {
        if (!borrowed.has(next.model)) next.model.release();
        controller.signal.throwIfAborted();
      }
      if (current?.model !== next.model) current?.model.release();
      borrowed.add(next.model);
      current = next;
      return next;
    }).finally(() => { if (pending?.controller === controller) pending = undefined; });
    pending = { detail, controller, task };
    return task;
  }
  function clear() {
    pending?.controller.abort();
    pending = undefined;
    current?.model.release();
    current = undefined;
  }
  return { select,clear };
}

import type { Asset } from "../../v4/foundation/contracts";

export interface CacheOptions {
  /** Dedicated per catalogue and deployment. Never point this at the app shell. */
  name: string;
  bytes: number;
}

/** Optional bounded FIFO of verified bytes. Never stores GPU or decoded objects.
 * All operations are scoped to our own cache, independent of the V3 SW. */
export class ByteCache {
  private readonly name: string;
  private readonly limit: number;
  private queue = Promise.resolve();
  private hits = 0;
  private invalid = 0;
  private errors = 0;
  private evictions = 0;

  constructor(options?: CacheOptions) {
    this.name = "bh.assets.v4." + (options?.name ?? "");
    this.limit = options?.bytes ?? 0;
    if (!Number.isSafeInteger(this.limit) || this.limit < 0 || (options && !options.name.trim()))
      throw new Error("Invalid asset cache configuration");
  }

  stats() { return { hits:this.hits, invalid:this.invalid, errors:this.errors, evictions:this.evictions }; }

  private key(asset: Asset) {
    const { sha256, bytes } = asset.payload!;
    return new URL("/__bh_v4/" + [asset.assetId, asset.lod, bytes, sha256.toLowerCase()]
      .map(v => encodeURIComponent(v)).join("/"), location.origin).href;
  }

  async read(asset: Asset, verify: (data: ArrayBuffer) => Promise<void>) {
    if (asset.payload!.bytes > this.limit) return;
    try {
      const cache = await caches.open(this.name);
      const key = this.key(asset);
      const response = await cache.match(key);
      if (!response) return;
      try {
        const data = await response.arrayBuffer();
        await verify(data);
        this.hits++;
        return data;
      } catch {
        this.invalid++;
        await cache.delete(key);
      }
    } catch { this.errors++; } // Quota or privacy mode must not block the foreground request.
  }

  write(asset: Asset, data: ArrayBuffer, signal: AbortSignal) {
    if (data.byteLength > this.limit) return;
    return this.serialize(async () => {
      if (signal.aborted) return;
      const cache = await caches.open(this.name);
      const key = this.key(asset);
      if (await cache.match(key)) return;
      const keys = await cache.keys();
      let total = data.byteLength;
      for (const request of [...keys].reverse()) {
        const size = Number((await cache.match(request))?.headers.get("x-bh-bytes"));
        if (size > 0 && total + size <= this.limit) total += size;
        else { await cache.delete(request); this.evictions++; }
      }
      if (!signal.aborted) await cache.put(key, new Response(data, {
        headers: { "x-bh-bytes": String(data.byteLength), "Content-Type":"model/gltf-binary" },
      }));
    });
  }

  clear() {
    if (this.limit) return this.serialize(async () => { await caches.delete(this.name); });
  }

  private serialize(action: () => Promise<void>) {
    this.queue = this.queue.then(action).catch(() => { this.errors++; });
    return this.queue;
  }
}

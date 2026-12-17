import type { Lease } from "../../v4/foundation/contracts";

interface Active {
  controller: AbortController;
  task: Promise<Lease>;
  refs: number;
  ready?: Lease;
}

/** Scoped to one immutable catalogue. Hold decoded data only while in use.
 * A single cancelled subscriber must not tear down another one's parse. */
export class ModelPool {
  private readonly active = new Map<string, Active>();
  private starts = 0;
  private releases = 0;
  private cancelled = 0;

  stats() {
    return { starts: this.starts, releases: this.releases, cancelled: this.cancelled,
      refs: Array.from(this.active.values(), v => v.refs).reduce((a,b) => a+b, 0),
      active: this.active.size };
  }

  borrow(key: string, signal: AbortSignal, factory: (signal: AbortSignal) => Promise<Lease>,
    instantiate: (source: Lease, drop: () => void) => Lease): Promise<Lease> {
    signal.throwIfAborted();
    let entry = this.active.get(key);
    if (!entry) {
      const controller = new AbortController();
      const task = Promise.resolve().then(() => {
        controller.signal.throwIfAborted();
        return factory(controller.signal);
      });
      const created: Active = { controller, task, refs: 0 };
      task.then(model => { created.ready = model; }, () => {});
      entry = created;
      this.active.set(key, entry);
      this.starts++;
    }
    const shared = entry;
    shared.refs++;
    const drop = () => {
      if (--shared.refs) return;
      this.active.delete(key);
      shared.controller.abort();
      // A non-cancellable decoder or procedural builder can still finish late.
      const release = (model: Lease) => { model.release(); this.releases++; };
      if (shared.ready) release(shared.ready);
      else shared.task.then(release, () => {});
    };
    return new Promise((resolve, reject) => {
      function fail(error: unknown) {
        signal.removeEventListener("abort", cancel);
        drop();
        reject(error);
      }
      const cancel = () => {
        this.cancelled++;
        fail(signal.reason);
      };
      signal.addEventListener("abort", cancel, { once: true });
      shared.task.then(model => {
        if (signal.aborted) return;
        signal.removeEventListener("abort", cancel);
        try { resolve(instantiate(model, drop)); }
        catch (error) { fail(error); }
      }, error => { if (!signal.aborted) fail(error); });
    });
  }
}

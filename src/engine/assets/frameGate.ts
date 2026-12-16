/**
 * Bound queued work on a continuously animated WebGL 2 bench. Poll once per
 * animation frame. Never wait on the CPU or enqueue a second stale pose.
 * Scope to one model/context. Fences are optional, drawing is the fallback.
 */
export function createFrameGate(gl: WebGL2RenderingContext) {
  let pending: WebGLSync | null = null;
  function clear() {
    if (pending) gl.deleteSync(pending);
    pending = null;
  }
  return {
    ready() {
      if (!pending) return true;
      if (gl.clientWaitSync(pending, 0, 0) === gl.TIMEOUT_EXPIRED) return false;
      clear();
      return true;
    },
    submitted() {
      pending = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    },
    clear,
  };
}

/** One transient history entry for all panels. No route, snapshot or guide
 * state survives reload or Forward. Explicit close and popstate share back(). */
export function bindHistory(win: Window, active: () => boolean, back: () => void) {
  const h = win.history;
  const marked = () => h.state?.bikeHelperPanel === 1;
  let pending = false;
  const sync = () => {
    if (pending || active() === marked()) return;
    try {
      if (active()) h.pushState({ ...h.state, bikeHelperPanel:1 }, "");
      else {
        pending = true;
        h.back();
      }
    } catch { pending = false; } // restricted file preview: still allow explicit close
  };
  const pop = () => {
    const user = !pending && !marked();
    pending = false;
    if (user && active()) back();
    sync(); // re-arm after a nested exit or rapid close/reopen
  };
  const escape = (e: KeyboardEvent) => {
    if (e.key !== "Escape" || e.defaultPrevented || e.repeat || !active()) return;
    e.preventDefault();
    back();
  };
  win.addEventListener("popstate",pop);
  win.addEventListener("keydown",escape);
  sync();
  return { sync, dispose() {
    win.removeEventListener("popstate",pop);
    win.removeEventListener("keydown",escape);
  } };
}

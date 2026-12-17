import {
  CHROME_GAP,
  MIN_SAFE_HEIGHT,
  designLayout,
  type Breakpoint,
  type DesignLayout,
  type Rect,
} from "./layout";

export interface U1LayoutReport {
  viewport: { width: number; height: number };
  breakpoint: Breakpoint;
  /** The compact fallback keeps the dock in flow instead of over the canvas. */
  compact: boolean;
  /** Viewport coordinates. */
  canvas: Rect;
  /** Canvas coordinates. This pair is what IF03 hands to X. */
  safeArea: Rect;
  occlusions: Rect[];
  design: DesignLayout;
  /** Chrome dropped to keep a frameable area; never the safety notice. */
  shed: string[];
  /** True when even the shed layout cannot hold MIN_SAFE_HEIGHT. */
  insufficient: boolean;
  /** Fractions of the viewport, for the baseline comparison only. */
  coverage: { canvas: number; safe: number };
}

const rectOf = (el: Element, origin: { left: number; top: number }): Rect => {
  const b = el.getBoundingClientRect();
  return {
    x: b.left - origin.left,
    y: b.top - origin.top,
    width: b.width,
    height: b.height,
  };
};
const clip = (r: Rect, bounds: Rect): Rect | null => {
  const x = Math.max(r.x, bounds.x);
  const y = Math.max(r.y, bounds.y);
  const right = Math.min(r.x + r.width, bounds.x + bounds.width);
  const bottom = Math.min(r.y + r.height, bounds.y + bounds.height);
  return right - x > 0 && bottom - y > 0
    ? { x, y, width: right - x, height: bottom - y }
    : null;
};

/**
 * Reads what the browser actually painted. Design values are the floor: the
 * top edge rises to the lowest painted chrome plus a gap, the bottom edge
 * drops to the highest painted chrome minus a gap, and a side band is never
 * crossed, so X always receives one continuous rectangle.
 */
export function measureLayout(root: HTMLElement): U1LayoutReport {
  const viewport = { width: window.innerWidth, height: window.innerHeight };
  const design = designLayout(viewport.width, viewport.height);
  const canvasEl = root.querySelector("[data-u1-canvas]");
  const origin = canvasEl?.getBoundingClientRect();
  const canvas: Rect = origin
    ? {
        x: origin.left,
        y: origin.top,
        width: origin.width,
        height: origin.height,
      }
    : design.canvas;
  const compact = root.getAttribute("data-u1-compact") === "true";

  const occlusions: Rect[] = [];
  let top = design.safeArea.y;
  let bottom = design.safeArea.y + design.safeArea.height;
  const safeMid = design.safeArea.y + design.safeArea.height / 2;
  for (const el of root.querySelectorAll("[data-u1-occlusion]")) {
    const raw = rectOf(el, origin ?? { left: canvas.x, top: canvas.y });
    if (!raw.width || !raw.height) continue;
    const r = clip(raw, { x: 0, y: 0, width: canvas.width, height: canvas.height });
    if (!r) continue;
    occlusions.push(r);
    // A band only moves the safe area when it actually crosses its column.
    const crosses =
      r.x < design.safeArea.x + design.safeArea.width &&
      r.x + r.width > design.safeArea.x;
    if (!crosses) continue;
    const band =
      el.getAttribute("data-u1-occlusion") ||
      (r.y + r.height / 2 < safeMid ? "top" : "bottom");
    if (band === "top") top = Math.max(top, r.y + r.height + CHROME_GAP);
    else if (band === "bottom") bottom = Math.min(bottom, r.y - CHROME_GAP);
  }
  const shed = (root.getAttribute("data-u1-shed") ?? "")
    .split(",")
    .filter(Boolean);

  const safeHeight = Math.max(0, bottom - top);
  const area = viewport.width * viewport.height;
  return {
    viewport,
    breakpoint: design.breakpoint,
    compact,
    canvas,
    safeArea: {
      x: design.safeArea.x,
      y: top,
      width: design.safeArea.width,
      height: safeHeight,
    },
    occlusions,
    design,
    shed,
    insufficient: safeHeight < MIN_SAFE_HEIGHT,
    coverage: {
      canvas: area ? (canvas.width * canvas.height) / area : 0,
      safe: area ? (design.safeArea.width * safeHeight) / area : 0,
    },
  };
}

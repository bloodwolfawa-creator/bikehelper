/**
 * U1 layout contract. CSS pixels throughout.
 *
 * Design values are the T1 v1.0 §01 table; every row of that table is
 * reproduced by the formulas below, so a new viewport only needs a formula
 * change. Design values are a floor, never the answer: `measure.ts` clamps
 * them against the rectangles the browser actually paints.
 */
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}
export type Breakpoint = "wide" | "narrow";

/** T1 fixes one breakpoint; 768–1199 is defined but was never exported. */
export const WIDE_MIN_WIDTH = 1200;
/** Kept between painted chrome and the safe area, on top of the design reserve. */
export const CHROME_GAP = 8;
/** Below this the stage cannot hold a framed model and the shell sheds chrome. */
export const MIN_SAFE_HEIGHT = 160;

export interface DesignLayout {
  breakpoint: Breakpoint;
  /** Viewport coordinates. */
  canvas: Rect;
  /** Canvas coordinates, as IF03 requires. */
  safeArea: Rect;
  dock: Rect;
}

export const breakpointFor = (viewportWidth: number): Breakpoint =>
  viewportWidth >= WIDE_MIN_WIDTH ? "wide" : "narrow";

/** Both breakpoints inset by max(16, round(0.04 W)); the canvas width is W. */
export const sideInset = (canvasWidth: number) =>
  Math.max(16, Math.round(canvasWidth * 0.04));

const WIDE = {
  top: 96, // 64 header + 32 notice
  rail: 360,
  headReserve: 104,
  dockWidth: 700,
  dockHeight: 104,
  dockBottom: 20,
  /** Design safe-area floor: dock top minus 16. */
  safeBottom: 140,
} as const;
const NARROW = {
  top: 180, // 52 header + 76 notice + 52 find row
  tabbar: 52,
  headReserve: 68,
  dockSide: 12,
  dockHeight: 92,
  dockBottom: 12,
  /** Design safe-area floor: dock top minus 12. */
  safeBottom: 116,
} as const;

export function designLayout(
  viewportWidth: number,
  viewportHeight: number,
): DesignLayout {
  const breakpoint = breakpointFor(viewportWidth);
  const height = Math.max(0, viewportHeight);
  if (breakpoint === "wide") {
    const canvasWidth = Math.max(0, viewportWidth - WIDE.rail);
    const canvasHeight = Math.max(0, height - WIDE.top);
    const inset = sideInset(canvasWidth);
    return {
      breakpoint,
      canvas: { x: 0, y: WIDE.top, width: canvasWidth, height: canvasHeight },
      safeArea: {
        x: inset,
        y: WIDE.headReserve,
        width: Math.max(0, canvasWidth - inset * 2),
        height: Math.max(0, canvasHeight - WIDE.safeBottom - WIDE.headReserve),
      },
      dock: {
        x: Math.round((canvasWidth - WIDE.dockWidth) / 2),
        y: canvasHeight - WIDE.dockBottom - WIDE.dockHeight,
        width: Math.min(WIDE.dockWidth, canvasWidth),
        height: WIDE.dockHeight,
      },
    };
  }
  const canvasWidth = Math.max(0, viewportWidth);
  const canvasHeight = Math.max(0, height - NARROW.top - NARROW.tabbar);
  const inset = sideInset(canvasWidth);
  return {
    breakpoint,
    canvas: { x: 0, y: NARROW.top, width: canvasWidth, height: canvasHeight },
    safeArea: {
      x: inset,
      y: NARROW.headReserve,
      width: Math.max(0, canvasWidth - inset * 2),
      height: Math.max(0, canvasHeight - NARROW.safeBottom - NARROW.headReserve),
    },
    dock: {
      x: NARROW.dockSide,
      y: canvasHeight - NARROW.dockBottom - NARROW.dockHeight,
      width: Math.max(0, canvasWidth - NARROW.dockSide * 2),
      height: NARROW.dockHeight,
    },
  };
}

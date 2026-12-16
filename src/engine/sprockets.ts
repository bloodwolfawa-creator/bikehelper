import { Shape } from "three";
import { pinPositions, type Sprocket } from "./chain";
import { CHAIN_PITCH as pitch, pitchRadius, REAR_X, AXLE_Y, BB } from "./frameDatums";

// Only the active sprockets need the roller seat. Preserve the pitch
// circles, ring count, hub datums and tooth tips of the existing drawings.
export const toothWidth = 0.102 * pitch;
const tau = Math.PI * 2;
const pulley = pitchRadius(11);
const reach = pitchRadius(51) * 1.05 + 0.012 + pulley;
export const GUIDE: [number, number] = [
  REAR_X + Math.cos(-1.815) * reach,
  AXLE_Y + Math.sin(-1.815) * reach,
];
export const TENSION: [number, number] = [
  GUIDE[0] + 0.19 * Math.cos(-0.9076),
  GUIDE[1] + 0.19 * Math.sin(-0.9076),
];

export function mountedLoop(ring: number, single = false): Sprocket[] {
  const path: Sprocket[] = [
    { c: [REAR_X, AXLE_Y], r: pitchRadius(single ? 18 : 51), dir: -1 },
    { c: [BB[0], BB[1]], r: pitchRadius(ring), dir: -1 },
    { c: single ? [-1.22, 0.64] : TENSION, r: pulley, dir: -1 },
  ];
  if (!single) path.push({ c: GUIDE, r: pulley, dir: 1 });
  return path;
}

// Closing the chain to an even link count distributes a small pitch error
// across each arc. Centre the valleys on the actual seated pin angles modulo
// a tooth period. Clocking must stay fixed as the entire sprocket rotates.
export function toothSeats(ring: number, single = false) {
  return routeSeats(mountedLoop(ring, single));
}

export function routeSeats(path: Sprocket[]) {
  const pins = pinPositions(path, pitch);
  return path.map(({c:[x,y],r}) => {
    const n = Math.round(Math.PI / Math.asin(pitch / (2 * r)));
    let sine = 0, cosine = 0;
    for (const [a,b] of pins) {
      if (Math.abs(Math.hypot(a-x,b-y)-r) > 1e-7) continue;
      const angle = n * Math.atan2(b-y,a-x);
      sine += Math.sin(angle);
      cosine += Math.cos(angle);
    }
    return Math.atan2(sine, cosine) / n;
  });
}

// A roller is 0.30 pitches in radius. The old fixed percentage of the
// outside diameter left less room than that, especially on small cogs.
// Round the pocket down to a 0.36-pitch root and taper the working flanks.
export function seatedShape(teeth: number, outside: number, phase: number) {
  const shape = new Shape(), radius = pitchRadius(teeth);
  // Rollers approaching tangentially sweep further along the tip of the
  // largest cog. Its maximum half-pocket envelope is 0.488 tooth periods.
  const tip = teeth >= 45 ? 0.493 : teeth >= 24 ? 0.48 : 0.46;
  const section = [
    [-tip, outside], [-0.429, radius], [-0.374, radius - 0.22*pitch],
    [-0.23, radius - 0.33*pitch], [0, radius - 0.36*pitch],
    [0.23, radius - 0.33*pitch], [0.374, radius - 0.22*pitch],
    [0.429, radius], [tip, outside],
  ];
  for (let i=0; i<teeth; ++i) {
    section.forEach(([fraction,r],j) => {
      const angle = phase + (i + fraction) * tau / teeth;
      const x = r * Math.cos(angle), y = r * Math.sin(angle);
      if (i || j) shape.lineTo(x,y);
      else shape.moveTo(x,y);
    });
  }
  shape.closePath();
  return shape;
}

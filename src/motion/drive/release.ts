import { Matrix4 } from "three";
import { AXLE_Y, BB, REAR_X, SEAT } from "../../engine/frameDatums";

type Table = readonly (readonly Matrix4[])[];
type Shift = readonly [number, number];
export interface ChainSnapshot {
  /** Four unparented instance tables, captured ONCE before parkChain.
   * Outer plates, inner plates, rollers, pins, including any held drive. */
  tables: Table;
  crankRad: number;
  rear: "hardtail" | "horst";
  single: boolean;
  double: boolean;
}

// Drawing offsets in model space for the r5.1 fixtures. These open a few
// seams at pins; they are not a model of a flexible or stretched chain.
const still: Shift = [0, 0];
const singleTail: Shift = [-.03, .06], singleExit: Shift = [.022, -.12];
const ringTail: Shift = [-.087, .024], ringTop: Shift = [.023, .087];
const clearCage: Shift = [.12, -.028], clearTab: Shift = [.12, -.045];
const behindBridge: Shift = [.1, .095], aheadOfBridge: Shift = [.06, .12];
const ringFace: Shift = [.103, .024], ringBottom: Shift = [-.025, -.09];
const armLeft: Shift = [-.105, .006], armRight: Shift = [.085, .075];
const stack: Shift = [-.06, .04], overStay: Shift = [.135, .023];
const underRocker: Shift = [.075, -.045], tensioner: Shift = [-.015, -.09];
const guideLeft: Shift = [-.11, 0], guideRight: Shift = [.115, -.023];
const guideLow: Shift = [.115, -.052];
const pulleyLeft: Shift = [-.09, -.035], pulleyBottom: Shift = [0, -.075];

// Split the upper run where its side projection crosses the *mounted*
// stay. Horst pivot positions are from engine/variants/rearFrame.ts.
function sectionFor(input: ChainSnapshot) {
  const horst = input.rear === "horst";
  const [ax, ay] = horst ? [-1.335, .9] : [REAR_X, AXLE_Y];
  const [bx, by] = horst ? [-.74, 1.16] : SEAT;
  const theta = input.crankRad - Math.PI / 4;
  const armAcrossReturn = Math.sin(theta) > .7 && Math.cos(theta) < 0;
  const pins = input.tables[3];
  const rearwardCage = !input.single && pins.some(({elements: v}) =>
    v[13] >= .53 && v[13] < .59 && v[12] < REAR_X - .04);
  // 36T cage on the Horst fixture. Choose one exit for the entire
  // short arc by the position of its entry seam relative to the bridge.
  const nearBridge = horst && input.double && pins.some((m, i) => {
    const next = pins[(i+1) % pins.length].elements;
    const x = (m.elements[12]+next[12])/2 - BB[0];
    return x >= .035 && x < .043 && m.elements[13] > BB[1];
  });
  return (x: number, y: number): Shift => {
    if (x > SEAT[0]) {
      if (input.single && x > BB[0] + .055 && y < BB[1] - .08) return singleExit;
      if (y <= BB[1] - Math.max(0, x - BB[0])) return ringBottom;
      if (armAcrossReturn) return x < BB[0] - .08 ? armLeft : armRight;
      if (x < BB[0] + .035) return input.single ? singleTail : ringTail;
      if (x >= BB[0] + .1) return ringFace;
      if (!input.double) return ringTop;
      if (!horst) return clearCage;
      if (x > BB[0] + .08) return clearTab;
      return nearBridge ? behindBridge : aheadOfBridge;
    }
    if (input.single && y < AXLE_Y - .025 && x < REAR_X + .3) return tensioner;
    if (y > AXLE_Y - .1) {
      if (x < REAR_X) return stack;
      if ((x-ax)*(by-ay) < (y-ay)*(bx-ax)) return stack;
      if (x < REAR_X + .4) return horst ? underRocker : overStay;
    } else if (x < REAR_X + .25) {
      if (y > .53) {
        if (rearwardCage && x <= REAR_X - .06 && x > REAR_X - .1) return guideLow;
        return x > REAR_X - .06 ? guideRight : guideLeft;
      }
      return x < REAR_X + .03 ? pulleyLeft : pulleyBottom;
    }
    return still;
  };
}

function ramp(p: number, start: number, end: number) {
  const u = Math.min(1, Math.max(0, (p - start) / (end - start)));
  return u * u * (3 - 2 * u);
}

/** Opt-in whole-bike explosion only. No mesh writes or IF03 root offsets.
 * Output is an absolute local instance matrix, not a delta to accumulate.
 * Recreate on a new lease or riding snapshot. Only the r5.1 plate order and
 * a shared translation of the four roots are supported. */
export function prepareChainRelease(input: ChainSnapshot) {
  const { tables, single, crankRad } = input;
  const count = tables[3]?.length;
  if (!Number.isFinite(crankRad) || tables.length !== 4 ||
      (input.rear !== "horst" && input.rear !== "hardtail") || (single && input.double) ||
      (single ? count !== 108 : count !== 130 && count !== 132) ||
      tables.some(row => row.length !== count || Array.from(row).some(m => !m?.elements.every(Number.isFinite))))
    return null;
  const source = tables.map(row => row.map(m => m.clone()));
  const section = sectionFor(input);
  const shifts: Shift[] = [];
  for (let i = 0; i < count; i++) {
    const a = source[3][i].elements, b = source[3][(i+1) % count].elements;
    const slot = i - i % 2, plates = source[1 - i % 2];
    for (let j = 12; j <= 14; j++) {
      const centre = (plates[slot].elements[j] + plates[slot+1].elements[j]) / 2;
      if (Math.abs(source[2][i].elements[j] - a[j]) > 1e-5 ||
          Math.abs(centre - (a[j]+b[j])/2) > 1e-5) return null;
    }
    shifts.push(section((a[12]+b[12])/2, (a[13]+b[13])/2));
  }
  const seams = shifts.flatMap((s,i) => s !== shifts[(i+count-1) % count] ? [i] : []);
  // Plate pairs are consecutive; outer/inner start on odd/even pins.
  // The roller and pin at the start of a link travel with that link.
  const positions = source.map((row,k) =>
    row.map((_,i) => shifts[k < 2 ? i - i % 2 + 1 - k : i]));
  return {
    count, seams,
    /** rootZ is the actual X2 displacement, not the chain plane z.
     * Keep the whole-bike root and cancel only its early axial travel.
     * At 14% the unchanged X2 trajectory carries the held loop again. */
    sample(progress: number, rootZ: number,
      write: (group: number, index: number, matrix: Matrix4) => void) {
      if (!(progress >= 0 && progress <= 1) || !Number.isFinite(rootZ)) throw new RangeError("chain pose");
      const spread = ramp(progress, 0, .012) * (1 - ramp(progress, .095, .14));
      const dz = -rootZ * (1 - ramp(progress, .012, .052));
      const temp = new Matrix4();
      for (const [k,row] of source.entries()) {
        for (let i = 0; i < count; i++) {
          const [x,y] = positions[k][i];
          temp.copy(row[i]);
          temp.elements[12] += x * spread;
          temp.elements[13] += y * spread;
          // Lift clear of the down tube once past the cage bridge.
          if (positions[k][i] === behindBridge) temp.elements[13] += .105 * ramp(spread, .5, 1);
          temp.elements[14] += dz;
          // Like InstancedMesh.setMatrixAt, the consumer must copy now.
          write(k, i, temp);
        }
      }
    },
  };
}

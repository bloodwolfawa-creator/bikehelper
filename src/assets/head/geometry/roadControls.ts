import { Vector3 } from "three";
import type { Vec3 } from "../../../data/schema";
import { HEAD, mm } from "../../../engine/frameDatums";

// All coordinates are in assembled bike space. The front brake and rear
// derailleur share the right hood. The brake blade swings about Z, and
// the smaller paddle below the hood swings inboard about X.
export function roadControls(sign:number,barWidth=400) {
  // Change the straight section on each side. Leave the hose outlets
  // beneath the bar tops in place, and translate each hood as a unit.
  const offset=mm((barWidth-400)/2);
  const point=(x:number,y:number,z:number):Vec3=>[x, HEAD[1]+y, sign*z];
  return {
    offset,
    band:point(1.055,.117,.479+offset),
    tangent:new Vector3(.026,-.074,.006*sign).normalize().toArray(),
    blade:point(1.213,.125,.466+offset),
    paddle:point(1.191,.110,.438+offset),
    hose:point(.893,.172,.168),
    outlet:point(.88,.173,.206),
  };
}

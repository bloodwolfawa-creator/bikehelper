import { Matrix4, Vector3 } from "three";
import { CROWN, FRONT_AXLE, mm } from "../../engine/frameDatums";
import { tolerance } from "../../v4/foundation/head";
import type { Part } from "../../v4/foundation/contracts";

// Schematic range for the split air and coil forks, with clear arch and recessed lowers.
// The catalogue's nominal 120 mm travel is not a verified assembly limit.
export const previewMm = 60;
const leg = new Vector3(...CROWN).sub(new Vector3(...FRONT_AXLE)).normalize();
export const sliders = ["g1.arch", "g1.legL", "g1.legR"] as const;

export function forkLimit(fork: Part, parts: ReadonlyMap<string, Part>) {
  if (fork.partId === "fork_rigid_carbon") return "rigid";
  if (fork.partId === "fork_coil" && !parts.has("g1.legL")) return "unsplit-coil";
  // A dust seal is a child of the slider. It must inherit the stroke once.
  const expected = [
    ...sliders.map(id => [id, fork.partId]),
    ["g1.upperTubeL", fork.partId], ["g1.upperTubeR", fork.partId],
    ["g1.wiperL", "g1.legL"], ["g1.wiperR", "g1.legR"],
  ];
  for (const [id, parent] of expected) {
    const p = parts.get(id);
    if (!p || p.parentId !== parent || p.variantId !== fork.variantId ||
        new Vector3(...p.axisLocal).transformDirection(new Matrix4().fromArray(p.world))
          .distanceTo(leg) > tolerance) return "lower-anchors";
  }
  return null;
}

/** Translation in the unsteered bike space. Steering rotates this vector too. */
export function stroke(mmShown: number) {
  return new Matrix4().makeTranslation(...leg.clone().multiplyScalar(mm(mmShown)).toArray());
}

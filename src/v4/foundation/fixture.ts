import { AssemblyResolver, defaultSelection } from "../../data/assembly";
import { ProceduralBikeAdapter } from "../../engine/bike";
import { buildBench } from "../../engine/subsystems";
import { headsetTunerBench } from "../../engine/simulators/headsetTuner";
import { builtIn, ownBuiltin } from "./bridge";
import { bindHead, isHead } from "./head";
import { orderParts } from "./frame";
import type { Interaction, Rect, Space } from "./contracts";

/** A slice may replace the consumer without changing B0's registry or viewer. */
export async function fixture(space: Space, safeArea: Rect, selection = defaultSelection) {
  const assembly = AssemblyResolver(selection);
  const lease = ownBuiltin(space === "bike"
    ? await new ProceduralBikeAdapter().load(assembly.filter(isHead))
    : buildBench(headsetTunerBench, selection));
  try {
    const { parts, nodes, pick } = bindHead(space, assembly, lease.units);
    const frame: Interaction = {
      safeArea, occlusions: [], selectedId: null, level: "assembly", progress: 0,
      anchors: parts, order: orderParts(parts), camera: space === "bike" ? "auto" : "bench",
    };
    return { frame, nodes, pick, asset: builtIn(space, nodes), ...lease };
  } catch (error) {
    lease.release();
    throw error;
  }
}

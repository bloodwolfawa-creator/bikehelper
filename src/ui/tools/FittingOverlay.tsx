import { useEffect, useMemo } from "react";
import { Html } from "@react-three/drei";
import { buildFittingOverlay } from "../../engine/overlays/fittingOverlay";
import { useTools } from "./toolsStore";

/**
 * Mounted inside the r3f canvas by `Viewport`; the panel lives in another React
 * root, so the parameters come from the shared store. The whole overlay is
 * three GL objects, and the labels are DOM nodes that cost no draw call.
 */
export function FittingOverlay() {
  const params = useTools((s) => s.fitting);
  const overlay = useMemo(() => buildFittingOverlay(params), [params]);
  useEffect(() => overlay.dispose, [overlay]);
  return (
    <>
      <primitive object={overlay.group} />
      {overlay.labels.map((label) => (
        <Html
          key={label.textZh}
          position={label.position}
          center
          zIndexRange={[10, 0]}
          className={`bh-fit-label bh-fit-label--${label.tone}`}
        >
          {label.textZh}
        </Html>
      ))}
    </>
  );
}

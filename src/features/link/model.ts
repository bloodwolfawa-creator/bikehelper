import { Mesh, MeshStandardMaterial } from "three";
import { updateHighlight } from "../../engine/subsystems/interaction";
import { useView } from "../../state";
import type { Bike } from "../../v4/integration/Bike";
import { configId, rearId } from "./rear";

export function hasRear(bike: Bike) {
  const body = bike.body;
  if (!body || !bike.frame || bike.error ||
      configId(body.selection) !== configId(useView.getState().slotSelection)) return false;
  return bike.parts.some(p => p.partId === rearId) && body.anchors.some(a => a.partId === rearId) &&
    body.items.some(({ unit, anchor }) =>
    unit.id === rearId && anchor.hostId === rearId &&
    body.anchors.some(a => a.partId === anchor.partId && a.parentId === rearId));
}

// Copy numeric values only. No WebGL object, lease or event listener survives the page.
export function captureBike(bike: Bike) {
  bike.stop();
  const { camera, resumeCamera, level, progress } = bike.frame;
  return {
    selectedId: bike.selected, camera, resumeCamera, level, progress,
    position: bike.camera.position.toArray(), target: bike.target.toArray(),
    facing: bike.facing, backwards: bike.backwards,
  };
}
export type BikePlace = ReturnType<typeof captureBike>;

/** r4's per-joint pass cancels the parent highlight, and four finish slots also
 * belong to the cassette. Tint private draw copies, never the lease's originals.
 * Install in a layout effect keyed by bike, body, selection and task mode. */
export function markRear(bike: Bike, workTarget: boolean) {
  const body = bike.body;
  const unit = body?.items.find(i => i.unit.id === rearId)?.unit;
  if (!unit || bike.selected !== rearId || !hasRear(bike)) return;
  const copies = new Map<MeshStandardMaterial, MeshStandardMaterial>();
  const restore: (() => void)[] = [];
  function tint(m: MeshStandardMaterial) {
    if (!(m instanceof MeshStandardMaterial)) return m;
    if (!copies.has(m)) copies.set(m, m.clone());
    return copies.get(m)!;
  }
  unit.mesh.traverse(mesh => {
    if (!(mesh instanceof Mesh)) return;
    const original = mesh.material;
    const colored = Array.isArray(original) ? original.map(tint) : tint(original);
    mesh.material = colored;
    restore.push(() => { if (mesh.material === colored) mesh.material = original; });
  });
  updateHighlight({ ...unit, materials: [...copies.values()], subParts: [] }, rearId, "", workTarget);
  bike.render();
  return () => {
    restore.forEach(reset => reset());
    copies.forEach(material => material.dispose());
    if (body === bike.body && unit.mesh.parent && bike.canvas.isConnected) bike.render();
  };
}

export function presentRear(bike: Bike, progress: number, place?: BikePlace) {
  bike.stop();
  // r4's frame.selectedId is specific to the head. Body hits go through Bike.select.
  bike.select(rearId);
  useView.setState({ explosion: place?.progress ?? progress });
  bike.frame.camera = place?.camera ?? "auto";
  bike.frame.resumeCamera = place?.resumeCamera;
  bike.level(place?.level ?? "part");
  bike.facing = place?.facing ?? "auto";
  bike.backwards = place?.backwards ?? false;
  if (place && place.camera !== "auto") {
    bike.camera.position.fromArray(place.position);
    bike.target.fromArray(place.target);
    bike.camera.lookAt(bike.target);
    bike.draw();
    bike.change();
  } else {
    // Refit through X2 using the live canvas and occlusions, never a guide-space pose.
    bike.view(bike.facing);
  }
}

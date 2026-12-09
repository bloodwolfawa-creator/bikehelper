import type { Box3, Object3D } from "three";
import { INTERACTION_STATES } from "../materials";
import type { Unit } from "../sceneTypes";

export function pickDetail(object: Object3D | null, fallback: string) {
  while (object) {
    if (object.userData.detailId) return String(object.userData.detailId);
    object = object.parent;
  }
  return fallback;
}

export function updateHighlight(unit: Unit, selectedId: string, hoveredId: string, workTarget: boolean) {
  function apply(id: string, materials: Unit["materials"]) {
    const selected = id === selectedId;
    const state = selected
      ? workTarget ? INTERACTION_STATES.target : INTERACTION_STATES.selected
      : INTERACTION_STATES.hover;
    const { color, intensity } = state.emissive;
    const strength = typeof intensity === "number" ? intensity : intensity[1];
    for (const material of materials) {
      material.emissive.set(color);
      material.emissiveIntensity = selected || id === hoveredId ? strength : 0;
    }
  }
  apply(unit.id, unit.materials);
  for (const part of unit.subParts ?? []) apply(part.id, part.materials);
}

export function subPartWorldBox(object: Object3D, box: Box3) {
  // Animation just moved the assembly and its nested pivots in this frame.
  object.updateWorldMatrix(true, false);
  return box.setFromObject(object);
}

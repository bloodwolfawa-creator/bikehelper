import { isRoad,roadSelection,roadKeys,roadOptions } from "../../data/road";
import { SwappableSlotRegistry } from "../../data/assembly";
import { useView } from "../../state";
import { loadGarage } from "../../utils/garageStorage";

type Selection = Record<string, string>;

// A v1 record may be partial. Missing slots come from the registry, never
// from the previously mounted bicycle. Validate before publishing any slot.
export function garageSelection(saved: Selection): Selection | undefined {
  if(isRoad(saved)){
    const slots={...roadSelection};
    for(const key of roadKeys){
      const value=saved[key];
      if(value===undefined)continue;
      if(!roadOptions[key].some(n=>String(n)===value))return;
      slots[key]=value;
    }
    if(Object.entries(slots).some(([k,v])=>saved[k]!==undefined&&saved[k]!==v))return;
    return slots;
  }
  const slots: Selection = {};
  for (const slot of SwappableSlotRegistry) {
    const id = saved[slot.slotId] ?? slot.defaultVariantId;
    if (!slot.variants.some(v => v.variantId === id)) return;
    slots[slot.slotId] = id;
  }
  for (const slot of SwappableSlotRegistry) {
    const variant = slot.variants.find(v => v.variantId === slots[slot.slotId])!;
    for (const [key, allowed] of Object.entries(variant.requires ?? {}))
      if (!allowed.includes(slots[key])) return;
  }
  return slots;
}

// Called before the first mount or while the live canvas is unmounted.
// Persisted records contain no rider input, camera, guide or brake state.
export function activateGarageBike(saved: Selection) {
  const slotSelection = garageSelection(saved);
  if (!slotSelection) return false;
  useView.setState({
    slotSelection, selected:"", highlight:[], cameraId:"", explosion:0, spin:false,
    pressure:0, guide:"", guideStep:0, resumeGuide:false, l2Params:{}, l2ParamsPreset:undefined,
    bench:"", detail:"", cameraPreset:undefined, spread:0, workTarget:false,
  });
  return true;
}

export function restoreGarageBike() {
  const {activeBikeId,bikes} = loadGarage();
  const active = bikes.find(b => b.id === activeBikeId);
  return !active || activateGarageBike(active.slotSelection);
}

import {
  Color, DataTexture, DirectionalLight, LinearFilter, Mesh, MeshBasicMaterial, MeshPhysicalMaterial,
  MeshStandardMaterial, PlaneGeometry, Scene, Vector3, type Object3D,
} from "three";
import type { Unit } from "../../engine/sceneTypes";
import type { Body } from "./body";
import type { Model } from "../head/model";
import { FinishBatches } from "./finishBatches";
import { decorate, wordmark, type Surface } from "./finishLivery";

// sRGB swatches describe paint only. Material type, engineering limits and part IDs
// remain those of the actual loadout. Even the weave is an illustrative wrap.
export const finishSchemes = [
  { id: "original", name: "原配", frame: "#9099a3", fork: "#171e26", rim: "#495863" },
  { id: "lagoon", name: "深海青", frame: "#068b91", fork: "#243544", rim: "#34717a" },
  { id: "ember", name: "熔岩橙", frame: "#ea5924", fork: "#26272e", rim: "#b86a3b" },
  { id: "cobalt", name: "群青蓝", frame: "#315acc", fork: "#a6b9cc", rim: "#374d87" },
  { id: "pearl", name: "珍珠白", frame: "#e3e8e7", fork: "#697886", rim: "#929ba9" },
  { id: "moss", name: "苔原绿", frame: "#687c48", fork: "#d1b075", rim: "#806e4c" },
  { id: "carbon", name: "碳纹黑", frame: "#353e49", fork: "#272d36", rim: "#202934" },
] as const;
export type FinishScheme = typeof finishSchemes[number]["id"];
export type FinishZone = "frame" | "fork" | "rim";
type Selection = Record<FinishZone, FinishScheme>;
// Per-tab preference survives leaving and re-opening the 3D view. Never persist
// confidential garage data or keep a reference to a scene in the shared state.
const preferences:Record<"mtb"|"road",Selection>={
  mtb:{frame:"lagoon",fork:"lagoon",rim:"lagoon"},
  road:{frame:"pearl",fork:"pearl",rim:"carbon"},
};

/** One small, analytically shaded contact patch per tyre. Reuse the environment
 * and directional rig mounted by Stage, without rendering another depth pass. */
function contact(scene: Scene, tyres: Object3D[]) {
  const n = 64, pixels = new Uint8Array(n * n * 4);
  for (let i = 0; i < n*n; i++) {
    const x = (i % n + .5) * 2 / n - 1;
    const y = (Math.floor(i / n) + .5) * 2 / n - 1;
    const r2 = x*x + y*y;
    pixels[4*i+3] = 255 * (.65 * Math.exp(-27*r2) + .35 * Math.exp(-5*r2));
  }
  const map = new DataTexture(pixels, n, n);
  map.magFilter = map.minFilter = LinearFilter;
  map.needsUpdate = true;
  const geometry = new PlaneGeometry(1.36, .64);
  geometry.rotateX(-Math.PI/2);
  const ink = new MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false });
  const feet = tyres.map(tyre => {
    const spot = new Mesh(geometry, ink);
    spot.name = "Tyre contact";
    scene.add(spot);
    // Geometry is centred on the axle. Use the radial envelope rather than
    // the rotated bounding square, which pulses while the wheel spins.
    let radius = 0;
    for (const part of tyre.children) {
      if (!(part instanceof Mesh)) continue;
      const p = part.geometry.attributes.position;
      for (let i=0; i<p.count; i++) radius = Math.max(radius, p.getX(i)**2 + p.getY(i)**2);
    }
    return { tyre, spot, radius: Math.sqrt(radius) };
  });
  return {
    update(progress: number) {
      ink.opacity = .95 * Math.max(0, 1 - progress * 12);
      for (const { tyre, spot, radius } of feet) {
        spot.visible = tyre.visible && radius > 0 && ink.opacity > 0;
        if (!spot.visible) continue;
        spot.position.setFromMatrixPosition(tyre.matrix);
        spot.position.y -= radius + .001;
        // Local Z is the wheel axle, invariant under rolling.
        spot.rotation.y = Math.atan2(tyre.matrix.elements[8], tyre.matrix.elements[10]);
      }
    },
    release() {
      for (const { spot } of feet) spot.removeFromParent();
      map.dispose();
      ink.dispose();
      geometry.dispose();
    },
  };
}

type FixedFinish = "tread" | "casing" | "cog" | "chain" | "ring" | "rotor" | "pedal";
type Binding = {
  mesh: Mesh;
  zone: FinishZone | "hardware";
  surface: Surface | FixedFinish;
  origin: Vector3;
  source?: MeshStandardMaterial;
  copy?: MeshStandardMaterial;
  id?: FinishScheme;
};

// Fixed metal/rubber finishes suit the light studio backdrop. Keep the same
// illumination and hardware on both sides of a paint comparison.
function hardware(copy: MeshStandardMaterial, surface: FixedFinish) {
  switch (surface) {
    case "casing": copy.color.set("#171e26"); copy.roughness=.78; break;
    case "tread": copy.color.set("#282f36"); copy.roughness=.84; break;
    case "chain":
      // The pin heads retain their glint; inner and outer plates have
      // different reflectance so individual links remain discernible.
      copy.color.multiplyScalar(copy.roughness < .25 ? .32 : .112);
      copy.metalness=.68;
      copy.roughness=Math.max(.34, copy.roughness);
      break;
    case "rotor": copy.color.multiplyScalar(.17); copy.roughness=.40; break;
    case "cog": copy.color.multiplyScalar(.18); copy.roughness=.41; break;
    case "ring": copy.color.multiplyScalar(.17); copy.roughness=.38; break;
    case "pedal": copy.color.multiplyScalar(.12); break;
  }
}
function classify(unit: Unit, mesh: Mesh): [Binding["zone"], Binding["surface"]] | undefined {
  if (mesh.userData.wheel && (mesh.name === "tread" || mesh.name === "casing"))
    return ["hardware", mesh.name];
  if (mesh.userData.role === "rotor") return ["hardware", "rotor"];
  if (/^(cassette|cassette_12s|single_speed_cog)$/.test(unit.id) && (mesh.name === "cog" || mesh === unit.mesh)) return ["hardware", "cog"];
  if (/^chain_(1x|12s)$/.test(unit.id)) return ["hardware", "chain"];
  if (unit.id === "pedals") return ["hardware", "pedal"];
  if (/^crankset_|^bottom_bracket/.test(unit.id)) return ["hardware", "ring"];
  const key = mesh.userData.g1Key;
  if (key === "tube") return ["frame", "enamel"];
  if (unit.id === "frame_main" || unit.id === "frame_full_sus") return ["frame", "bakedFrame"];
  if (unit.id === "frame.down_tube") return ["frame", "downtube"];
  if (unit.id.startsWith("frame.")) return ["frame", "enamel"];
  if (mesh.name === "rim" && mesh.userData.wheel) return ["rim", "rim"];
  if (key === "legL" || key === "legR") {
    if (mesh.name === "lower") return ["fork", "lower"];
    if (mesh.name === "blade") return ["fork", "rigid"];
    return; // Metal axle ends keep their original surface.
  }
  if (key === "arch" || mesh.name === "crown") return ["fork", "enamel"];
  if (unit.id === "fork_rigid_carbon") return ["fork", "rigid"];
  if (unit.id === "fork_coil" || unit.id === "suspension_fork") return ["fork", "bakedFork"];
}

export class BikeFinish {
  private batches = new FinishBatches();
  compare = false;
  private readonly bindings: Binding[] = [];
  private readonly cleanup: (() => void)[] = [];
  private shadow?: ReturnType<typeof contact>;
  private label?: ReturnType<typeof wordmark>;

  private model:"mtb"|"road"="mtb";
  get current(): Readonly<Selection> { return preferences[this.model]; }
  set(id: FinishScheme, zone?: FinishZone) {
    if (!finishSchemes.some(s => s.id === id)) return;
    preferences[this.model] = zone ? { ...this.current, [zone]: id } : { frame: id, fork: id, rim: id };
    this.compare = false;
  }

  mount(scene: Scene, body: Body, model: Model) {
    this.release();
    this.model=body.selection["bike.type"]==="road"?"road":"mtb";
    // Stage already owns a PMREM studio. Lift the aluminium edges and keep the
    // key neutral against the blue backdrop. Restore the exact previous rig.
    const intensity = scene.environmentIntensity;
    scene.environmentIntensity = .72;
    this.cleanup.push(() => { scene.environmentIntensity = intensity; });
    for (const light of scene.children) {
      if (!(light instanceof DirectionalLight)) continue;
      const oldColor = light.color.clone();
      light.color.setHex(light.castShadow ? 0xfff3df : light.position.z < 0 ? 0xd6eaff : 0xe1ebff);
      this.cleanup.push(() => light.color.copy(oldColor));
    }
    const tyres: Object3D[] = [];
    const bind = (unit: Unit) => {
      if (unit.mesh.userData.role === "tyre") tyres.push(unit.mesh);
      unit.mesh.traverse(mesh => {
        if (!(mesh instanceof Mesh) || !(mesh.material instanceof MeshStandardMaterial)) return;
        const target = classify(unit, mesh);
        if (!target) return;
        const [zone, surface] = target;
        if (zone === "frame" && !mesh.receiveShadow) {
          mesh.receiveShadow = true;
          this.cleanup.push(() => { mesh.receiveShadow = false; });
        }
        this.bindings.push({ mesh, zone, surface, origin: new Vector3(...unit.origin) });
      });
    };
    model.units.forEach(bind);
    for (const { unit } of body.items) {
      bind(unit);
      if (unit.mesh.children.length) this.batches.add(unit, mesh=>classify(unit,mesh)?.[1] ?? "");
    }
    this.shadow = contact(scene, tyres);
    this.label = wordmark();
  }

  // Wrap only the synchronous render. The selection, ghosting and lease code
  // outside the draw always sees the original material references.
  draw(progress: number, drawScene: () => void) {
    this.shadow?.update(progress);
    const swaps: Binding[] = [];
    try {
      this.batches.begin();
      for (const b of this.bindings) {
        if (!b.mesh.visible) continue;
        const source = b.mesh.material;
        const id = b.zone === "hardware" || this.compare ? "original" : this.current[b.zone];
        if ((id === "original" && b.zone !== "hardware") || !(source instanceof MeshStandardMaterial)) continue;
        // A new selection may replace the material itself. Keep at most one
        // private copy per surface, never a cache keyed by temporary highlights.
        if (b.source !== source || !b.copy || b.id !== id) {
          b.copy?.dispose();
          const copy = source.clone();
          if (b.zone === "hardware") {
            if(!(b.mesh.userData.roadTyre && b.surface==="casing"))
              hardware(copy, b.surface as FixedFinish);
          } else {
            const palette = finishSchemes.find(s => s.id === id)!;
            const color = new Color(palette[b.zone]);
            const carbon = id === "carbon" || b.surface === "rigid";
            copy.roughness = carbon ? .37 : b.zone === "rim" ? .33 : .28;
            copy.metalness = carbon ? .24 : b.zone === "rim" ? .78 : .49;
            if (copy instanceof MeshPhysicalMaterial) {
              copy.clearcoat = b.zone === "rim" ? .22 : .59;
              copy.clearcoatRoughness = carbon ? .29 : .19;
            }
            decorate(source, copy, b.surface as Surface, color, carbon, b.origin, this.label, this.model==="road");
          }
          b.source = source;
          b.copy = copy;
          b.id = id;
        }
        b.copy.clippingPlanes = source.clippingPlanes;
        b.copy.emissive.copy(source.emissive);
        b.copy.emissiveIntensity = source.emissiveIntensity;
        b.mesh.material = b.copy;
        swaps.push(b);
      }
      drawScene();
    } finally {
      this.batches.end();
      for (const b of swaps) b.mesh.material = b.source!;
    }
  }

  release() {
    this.batches.dispose();
    for (const b of this.bindings) b.copy?.dispose();
    this.bindings.length = 0;
    this.shadow?.release();
    this.label?.dispose();
    this.shadow = undefined;
    this.label = undefined;
    for (const restore of this.cleanup.splice(0)) restore();
  }
}

import { Matrix4, Mesh, Vector3, type BufferGeometry } from "three";
import { lace } from "../../assets/systems/wheels/geometry";
import { BB, mm } from "../../engine/frameDatums";
import { TRUING_LIMITS, truingField, type TruingField } from "../../engine/simulators/wheelTruingBench";
import { bbBench, leftGapMm } from "../../engine/subsystems/bottomBracketCrank";
import { hubBench, missedDrive } from "../../engine/subsystems/rearHubCassette";
import type { BrakeSample, BrakeState } from "../../motion/brake";
import type { Body } from "./body";

type Tune = Partial<Record<string, Record<string, number>>>;
type Surface = { mesh: Mesh; original: BufferGeometry; tuned: BufferGeometry };
const maxGap = leftGapMm({ bb_preload: 0 });
const bottom = -Math.PI / 2;
const rim = new Set(["rim", "left-lip", "right-lip", "casing", "tread"]);

// Leave the authored assets, rest anchors and merged finish batches intact.
// Only switch geometry when parking, restoring or changing an adjustment.
function show(parts: Surface[], active: boolean) {
  for (const { mesh, original, tuned } of parts) {
    const geometry = active ? tuned : original;
    if (mesh.geometry === geometry) continue;
    mesh.geometry = geometry;
    if (tuned.morphAttributes.position) {
      if (active) mesh.updateMorphTargets();
      else {
        mesh.morphTargetInfluences = undefined;
        mesh.morphTargetDictionary = undefined;
      }
    }
  }
}

function release(parts: Surface[]) {
  show(parts, false);
  for (const { tuned } of parts) tuned.dispose();
  parts.length = 0;
}

// The affected sector rotates with the rear rim. The hub, rotor, axle and
// valve (opposite the affected sector) all retain their original bindings.
function shapeWheel(body: Body, field: TruingField, broken: boolean): Surface[] {
  const qr = body.selection["slot.wheelset"] === "wheelset_275_qr_tube";
  const radius = body.wheels.dimensions.find(d => d.wheel === "rear")!.spokeRadius;
  // Same visual gain as the truing stand. Limit it on stacked faults.
  const gain = mm(Math.min(TRUING_LIMITS.exaggeration,
    15 / Math.max(Math.abs(field.lateralMm(bottom)), Math.abs(field.radialMm(bottom)))));
  function displacement(a: number, out: Vector3) {
    const radial = gain * field.radialMm(a);
    return out.set(radial * Math.cos(a), radial * Math.sin(a), gain * field.lateralMm(a));
  }
  // Each merged wire/nipple batch follows the order of the original lacing.
  // Interpolate from a fixed hub end to the displaced nipple, even on QR.
  const wires = (side: number) => lace(qr, radius, side, true).map(w => {
    const start = w.point(0), end = w.point(1), axis = end.clone().sub(start);
    axis.divideScalar(axis.lengthSq());
    return { start, axis, delta: displacement(Math.atan2(end.y, end.x), new Vector3()) };
  });
  const left = wires(-1), right = wires(1);
  const delta = new Vector3(), p = new Vector3(), result: Surface[] = [];
  for (const { mesh: root } of body.wheels.units) {
    if (root.userData.wheel !== "rear") continue;
    for (const mesh of root.children) {
      if (!(mesh instanceof Mesh)) continue;
      const name = mesh.name, missing = broken && name.endsWith("-left");
      const head = missing && name === "heads-left";
      const spoke = name.startsWith("spokes-") || name.startsWith("nipples-") || head;
      if (!spoke && !rim.has(name)) continue;
      const original = mesh.geometry, tuned = original.clone();
      const attr = tuned.getAttribute("position");
      const lines = name.endsWith("-left") ? left : right;
      const stride = attr.count / lines.length;
      if (spoke && missing) {
        // The bench breaks hole 24 of 32, at the bottom of the left flange.
        const first = 3 * attr.count / 4;
        tuned.setIndex(Array.from({ length: attr.count - stride }, (_, i) => i < first ? i : i + stride));
      }
      if (!head) {
        for (let i = 0; i < attr.count; i++) {
          p.fromBufferAttribute(attr, i);
          if (spoke) {
            const line = lines[Math.floor(i / stride)];
            const t = delta.subVectors(p, line.start).dot(line.axis);
            delta.copy(line.delta).multiplyScalar(Math.max(0, Math.min(1, t)));
          } else displacement(Math.atan2(p.y, p.x), delta);
          p.add(delta);
          attr.setXYZ(i, p.x, p.y, p.z);
        }
        tuned.computeVertexNormals();
      }
      tuned.computeBoundingBox();
      tuned.computeBoundingSphere();
      result.push({ mesh, original, tuned });
    }
  }
  return result;
}

// The crank asset bakes both arms and the chainring into one mesh. A single
// morph weight lets the loose left arm and pedal rock together, keeping
// every drive-side vertex seated on the original chain path.
function looseArm(body: Body): Surface[] {
  const result: Surface[] = [];
  for (const { id, mesh } of body.drivetrain.units) {
    if ((id !== "crankset_1x" && id !== "crankset_2x" && id !== "pedals") || !(mesh instanceof Mesh)) continue;
    const original = mesh.geometry, tuned = original.clone();
    const target = tuned.getAttribute("position").clone();
    const pivot = new Vector3(...BB).setZ(-.15), axis = new Vector3(1, 0, 0), p = new Vector3();
    for (let i = 0; i < target.count; i++) {
      if (target.getZ(i) >= 0) continue;
      p.fromBufferAttribute(target, i).sub(pivot).applyAxisAngle(axis, -.09).add(pivot);
      target.setXYZ(i, p.x, p.y, p.z - mm(maxGap));
    }
    tuned.morphAttributes.position = [target];
    tuned.computeBoundingBox();
    tuned.computeBoundingSphere();
    result.push({ mesh, original, tuned });
  }
  return result;
}

export class RollingTune {
  private body?: Body;
  private wheel: Surface[] = [];
  private arm: Surface[] = [];
  private field?: TruingField;
  private broken = false;
  private wheelPulse = "";
  private pedaling = false;
  private slip = 0;
  private gap = 0;
  private diagnostics: Record<string, string> = {};
  get issues(): Readonly<Record<string, string>> { return this.diagnostics; }
  get fault() { return Object.values(this.diagnostics).join(" · "); }
  symptom = "";

  setTuning(tune: Tune = {}) {
    this.symptom = "";
    const issues: Record<string, string> = {};
    const w = tune.wheel_truing ?? {}, field = truingField(w);
    const lateral = field.lateralMm(bottom), radial = field.radialMm(bottom);
    const broken = !!w.brokenSpoke;
    if (lateral !== this.field?.lateralMm(bottom) || radial !== this.field?.radialMm(bottom) ||
        broken !== this.broken) release(this.wheel);
    this.field = Math.max(Math.abs(lateral), Math.abs(radial)) > 1e-6 || broken ? field : undefined;
    this.broken = broken;
    this.wheelPulse = Math.abs(lateral) > Math.abs(radial) ? "后轮左右摆动" : "后轮上下跳动";
    if (this.field || w.rimDeformed) {
      issues.wheel_truing = "后轮" + [
        broken && "断条", w.rimDeformed && "轮圈变形",
        Math.abs(lateral) > 1e-6 && "侧摆 " + Math.abs(lateral).toFixed(2) + " mm",
        Math.abs(radial) > 1e-6 && "径跳 " + Math.abs(radial).toFixed(2) + " mm",
      ].filter(Boolean).join(" · ");
    }
    this.slip = tune.rear_hub_freehub?.pawlSlip ?? 0;
    if (this.slip > 0) issues.rear_hub_freehub = "棘爪打滑，间歇失去驱动";
    this.gap = Math.min(maxGap, leftGapMm(tune.bottom_bracket_crank ?? {}));
    if (this.gap > 0) issues.bottom_bracket_crank = "左曲柄间隙 " + this.gap.toFixed(2) + " mm";
    else release(this.arm);
    this.diagnostics = issues;
  }

  apply(body: Body, previous: BrakeState, brake: BrakeSample, offsets: Map<string, Matrix4>,
        dt: number, driving: boolean, paused: boolean) {
    if (this.body !== body) {
      this.dispose();
      this.body = body;
    }
    if (this.field && !paused && !this.wheel.length)
      this.wheel = shapeWheel(body, this.field, this.broken);
    show(this.wheel, !paused);
    const prior = previous.rear.axis, next = brake.state.rear.axis;
    if (driving && !paused && dt === 0) return;
    this.pedaling = driving && !paused && next.phase !== prior.phase;
    this.symptom = "";
    const { chain, status } = brake.rear;
    if (paused || !driving || !chain || status !== "active" || dt <= 0 ||
        prior.phase === undefined || next.phase === undefined) return;
    // Brake attenuation is already in the input. Keep phase as the unwrapped
    // cassette reference, changing only the rear wheel's actual displacement.
    const step = next.angle - prior.angle;
    if (!step) return;
    const missed = this.slip > 0 && hubBench.availableWhen(body.selection)
      ? missedDrive(prior.phase, step, this.slip) : 0;
    if (missed) {
      const angle = prior.angle + (step - missed);
      brake.state.rear.axis = { ...next, angle, omega: (step - missed) / dt };
      brake.status.rear.wheelRad = angle;
      if (angle) offsets.set(chain.body, new Matrix4().makeRotationZ(angle));
      else offsets.delete(chain.body);
      this.symptom = "棘爪滑脱，飞轮空转";
    } else if (this.field && Math.cos(next.angle) > .94) {
      this.symptom = this.wheelPulse;
    }
  }

  crank(body: Body, offsets: Map<string, Matrix4>, paused: boolean) {
    if (!(this.gap > 0)) return;
    const active = !paused && bbBench.availableWhen(body.selection);
    if (active && !this.arm.length) this.arm = looseArm(body);
    show(this.arm, active);
    if (!active) return;
    const pedal = offsets.get("crankset_1x")??offsets.get("crankset_2x");
    const load = .5 + .5 * (pedal?.elements[1] ?? 0);
    const weight = load * this.gap / maxGap;
    for (const { mesh } of this.arm) mesh.morphTargetInfluences![0] = weight;
    if (this.pedaling && load > .9 && !this.symptom) this.symptom = "左曲柄晃动";
  }

  dispose() {
    release(this.wheel);
    release(this.arm);
    this.body = undefined;
    this.pedaling = false;
    this.symptom = "";
  }
}

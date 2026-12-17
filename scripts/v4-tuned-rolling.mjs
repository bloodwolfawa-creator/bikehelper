// Exercise real wheel and drive assets. Include parking, camera-only previews,
// coasting and repair in the same session so stale deltas cannot hide on reset.
import assert from "node:assert/strict";
import { Matrix4, Vector3 } from "three";
import { bike, defaultSelection, load, vite } from "./v4-chain-fixture.mjs";

const { createWheels, variants } = await load("assets/systems/wheels/index");
const { buildBench, hubBench } = await load("engine/subsystems/index");
const { missedDrive } = await load("engine/subsystems/rearHubCassette");
const { release } = await load("engine/sceneTypes");
const { mm } = await load("engine/frameDatums");
const { RollingTune } = await load("v4/integration/rollingTune");
const { initialBrake, sampleBrake } = await load("motion/brake/index");
const near = (a, b, eps = 1e-8) => assert.ok(Math.abs(a - b) < eps, a + " != " + b);
const tau = 2 * Math.PI;
const neutral = { lateralRunout: 0, radialRunout: 0 };
const bent = { lateralRunout: .5, radialRunout: .5 };
const fixed = { ...bent, leftNippleTurns: 1.5, rightNippleTurns: .5 };

function hub() {
  // Dead arcs integrate in either direction even if dt spans several teeth.
  for (const slip of [.1, .5, 1]) for (const angle of [-7, 9]) {
    const step = -2.7 * angle;
    let sum = 0;
    for (let i = 0; i < 97; i++) sum += missedDrive(angle + i * step / 97, step / 97, slip);
    near(sum, missedDrive(angle, step, slip));
    near(-sum, missedDrive(angle + step, -step, slip));
  }
  const units = buildBench(hubBench), shell = units.find(u => u.id.endsWith(".hub_shell"));
  const cassette = units.find(u => u.id.endsWith(".cassette_stack"));
  const move = (dt, drive_mode = 1, pawlSlip = 1) => {
    const p = { hub_speed: 1, drive_mode, pawlSlip };
    for (const unit of units) hubBench.animate(unit, p, dt);
    return hubBench.evaluateState(p);
  };
  try {
    const state = move(0);
    near(state.readings.hubRpm, 10);
    near(state.readings.cassetteRpm, 30);
    assert.ok(state.warnings.some(w => w.code === "hub.pawl_slip"));
    move(.25);
    const stopped = shell.mesh.rotation.z;
    move(.25);
    near(shell.mesh.rotation.z, stopped);
    near(cassette.mesh.rotation.z, Math.PI / 2);
    move(1.5);
    near(shell.mesh.rotation.z, tau / 3);
    near(cassette.mesh.rotation.z, tau);
    move(.25, 0);
    near(shell.mesh.rotation.z, tau / 3 + tau / 8);
    near(cassette.mesh.rotation.z, tau);
    assert.deepEqual(move(.25, 1, 0).warnings, []);
    near(shell.mesh.rotation.z, tau / 3 + tau / 4);
    near(cassette.mesh.rotation.z, tau + tau / 8);
    move(.04);
    assert.ok(Math.abs(Math.sin(24 * (shell.mesh.rotation.z - cassette.mesh.rotation.z))) > .05);
    move(.1, 1, 0);
    near(Math.cos(24 * (shell.mesh.rotation.z - cassette.mesh.rotation.z)), 1);
  } finally { release(units); }
}

function wheel(variant, detail) {
  const wheels = createWheels(variant, detail);
  const body = { wheels, selection: { ...defaultSelection, "slot.wheelset": variant } };
  const get = (name, side = "rear") => wheels.units.filter(u => u.mesh.userData.wheel === side)
    .flatMap(u => u.mesh.children).find(m => m.name === name);
  const originals = new Map(wheels.units.flatMap(u => u.mesh.children.map(m => [m, m.geometry])));
  const pristine = () => { for (const [mesh, geometry] of originals) assert.equal(mesh.geometry, geometry); };
  const tuning = new RollingTune();
  const draw = (wheel_truing, paused = false) => {
    tuning.setTuning({ wheel_truing });
    const axes = initialBrake();
    tuning.apply(body, axes, {state: axes, rear: {}}, new Map(), 0, false, paused);
  };
  try {
    draw(neutral);
    pristine();
    assert.deepEqual(tuning.issues, {});
    draw(bent);
    assert.ok(tuning.issues.wheel_truing);
    const casing = get("casing"), warped = casing.geometry;
    const before = originals.get(casing).getAttribute("position");
    const after = warped.getAttribute("position");
    let i = 0;
    for (let j = 1; j < before.count; j++) if (before.getY(j) < before.getY(i)) i = j;
    near(after.getZ(i) - before.getZ(i), mm(5), 1e-6);
    near(after.getY(i) - before.getY(i), -mm(5), 1e-6);
    for (const m of [get("casing", "front"), get("shell"), get("left-flange")])
      assert.equal(m.geometry, originals.get(m));
    for (const name of ["left-lip", "right-lip", "rim", "spokes-left", "nipples-right", "tread"])
      assert.notEqual(get(name).geometry, originals.get(get(name)));
    draw(bent, true);
    pristine();
    draw(bent);
    assert.equal(casing.geometry, warped);
    let disposed = 0;
    warped.addEventListener("dispose", () => disposed++);
    draw(fixed);
    assert.equal(tuning.fault, "");
    assert.equal(disposed, 1);
    pristine();
    draw({brokenSpoke: 1, rimDeformed: 1});
    for (const part of ["heads", "spokes", "nipples"]) {
      const g = get(part + "-left").geometry, count = variant === variants[1] ? 12 : 16;
      assert.equal(g.index.count, g.attributes.position.count * (count - 1) / count);
      assert.ok(g.attributes.position.array.every(Number.isFinite));
      assert.equal(get(part + "-right").geometry.index, null);
    }
    tuning.dispose();
    pristine();
  } finally { tuning.dispose(); wheels.release(); }
}

async function ride() {
  const rig = await bike(defaultSelection);
  const { body } = rig;
  const frame = rig.draw();
  const rolling = new RollingTune();
  const parts = ["crankset_1x", "pedals"].map(id => body.drivetrain.units.find(u => u.id === id).mesh);
  const orig = parts.map(m => m.geometry);
  const restore = () => parts.forEach((m, i) => {
    assert.equal(m.geometry, orig[i]);
    assert.equal(m.morphTargetInfluences, undefined);
  });
  const tune = { rear_hub_freehub: { pawlSlip: 1 }, bottom_bracket_crank: { bb_preload: 0 },
    wheel_truing: bent };
  let previous = initialBrake();
  function sample(phase, dt = .05, pressure = 0, paused = false) {
    const driving = phase !== null;
    const brake = sampleBrake(previous, frame, new Set(), {
      selection: body.selection, dt, paused, pressure: { front: 0, rear: pressure },
      source: {front: {kind: "coast"}, rear: driving ? {kind: "phase", epoch: "a", wheelRad: phase} : {kind: "coast"}},
    });
    const offsets = new Map(brake.offsets);
    rolling.apply(body, previous, brake, offsets, dt, driving, paused);
    const crank = new Matrix4().makeRotationZ(phase ?? 0);
    offsets.set("crankset_1x", crank);
    rolling.crank(body, offsets, paused);
    assert.equal(offsets.get("crankset_1x"), crank);
    const angle = brake.state.rear.axis.angle;
    near(angle, brake.status.rear.wheelRad);
    const actual = offsets.get(brake.rear.chain.body) ?? new Matrix4();
    assert.ok(actual.equals(new Matrix4().makeRotationZ(angle)));
    previous = brake.state;
    return angle;
  }
  try {
    rolling.setTuning(tune);
    assert.equal(Object.keys(rolling.issues).length, 3);
    sample(0);
    const a = sample(-Math.PI / 3);
    near(a, -Math.PI / 6);
    near(sample(-Math.PI / 2), a);
    assert.match(rolling.symptom, /棘爪/);
    near(sample(-Math.PI / 2, 0), a);
    for (const m of parts) near(m.morphTargetInfluences[0], 0);
    near(sample(-Math.PI / 2, .05, 1), a);
    near(sample(-Math.PI / 2, .05, 0, true), a);
    restore();
    near(sample(-Math.PI / 2), a);
    const b = sample(-3 * Math.PI / 2);
    near(b - a, -Math.PI / 3);
    for (const [i, mesh] of parts.entries()) {
      near(mesh.morphTargetInfluences[0], 1);
      const source = orig[i].getAttribute("position");
      let left = 0, right = 0;
      for (let j = 0; j < source.count; j++) {
        const p = new Vector3().fromBufferAttribute(source, j);
        const gap = mesh.getVertexPosition(j, new Vector3()).distanceTo(p);
        if (p.z < 0) left = Math.max(left, gap);
        else right = Math.max(right, gap);
      }
      assert.ok(left > mm(4));
      near(right, 0);
    }
    sample(-tau);
    const engaged = sample(-tau - .1);
    near(sample(null), engaged);
    near(sample(null), engaged - .1);
    rolling.setTuning({rear_hub_freehub: {pawlSlip: 0}, bottom_bracket_crank: {bb_preload: 1},
      wheel_truing: fixed});
    restore();
    assert.deepEqual(rolling.issues, {});
    const repaired = sample(-tau - .1);
    near(sample(-tau - 2), repaired - 1.9);
    assert.equal(rolling.symptom, "");
    rolling.setTuning(tune);
    sample(-tau - 2);
    rolling.dispose();
    restore();
  } finally { rolling.dispose(); rig.close(); }
}

async function assembled() {
  const rig = await bike(defaultSelection);
  const { body, motion, draw } = rig;
  const rear = body.wheels.units.find(u => u.mesh.userData.wheel === "rear" &&
    u.mesh.userData.role === "body").mesh;
  const tyre = body.wheels.units.find(u => u.mesh.userData.wheel === "rear" &&
    u.mesh.userData.role === "tyre").mesh.getObjectByName("casing");
  const crank = body.drivetrain.units.find(u => u.id === "crankset_1x").mesh;
  const casing = tyre.geometry, arm = crank.geometry;
  const wheel = () => motion.brake.status.rear.wheelRad;
  const drive = () => body.drive.sample.phase.wheelRad;
  const pedal = () => draw(0, 1 / 60, true);
  try {
    draw();
    motion.rolling.setTuning({wheel_truing: bent, rear_hub_freehub: {pawlSlip: 1},
      bottom_bracket_crank: {bb_preload: 0}});
    assert.equal(Object.keys(motion.issues).length, 3);
    let stopped = 0, engaged = 0;
    const values = [];
    for (let i = 0; i < 120; i++) {
      const before = wheel();
      pedal();
      values.push(crank.morphTargetInfluences[0]);
      if (before === wheel()) {
        stopped++;
        assert.match(motion.symptom, /棘爪/);
      } else engaged++;
      near(rear.matrixWorld.elements[0], Math.cos(wheel()));
      near(rear.matrixWorld.elements[1], Math.sin(wheel()));
      near(wheel(), drive() - missedDrive(0, drive(), 1));
    }
    assert.ok(Math.min(...values) < .01 && Math.max(...values) > .99);
    assert.ok(stopped > 20 && engaged > 20);
    const tuned = tyre.geometry;
    assert.notEqual(tuned, casing);
    const angle = wheel(), phase = drive();
    motion.setPressure("rear", 1, 0);
    for (let i = 0; i < 5; i++) pedal();
    near(wheel(), angle);
    near(drive(), phase);
    motion.setPressure("rear", 0, 0);
    draw(.55);
    assert.equal(tyre.geometry, casing);
    assert.equal(crank.geometry, arm);
    draw();
    near(wheel(), angle);
    assert.equal(tyre.geometry, tuned);
    motion.rolling.setTuning({wheel_truing: fixed});
    draw();
    assert.equal(tyre.geometry, casing);
    assert.equal(crank.geometry, arm);
    assert.deepEqual(motion.issues, {});
    for (let i = 0; i < 90; i++) {
      pedal();
      near(wheel() - angle, drive() - phase);
      assert.equal(motion.symptom, "");
    }
  } finally { motion.rolling.dispose(); rig.close(); }
}

try {
  hub();
  for (const variant of variants) for (const detail of ["low", "high"]) wheel(variant, detail);
  await ride();
  await assembled();
  console.log("Rolling faults: 6 wheel pairs, ratchet slip, pedal play, coast, brake, park and repair passed.");
} finally { await vite.close(); }

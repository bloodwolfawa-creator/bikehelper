// Drive the same unit order and coordinate reset as DetailStage. These tests
// check geometry and state together, without depending on HUD strings.
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { createServer } from "vite";

const server = await createServer({
  server: { middlewareMode: true, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] },
});
const load = name => server.ssrLoadModule("/src/engine/" + name + ".ts");
const close = (a,b) => assert.ok(Math.abs(a-b) < 1e-6, a + " != " + b);
try {
  const { L2SubsystemRegistry, buildBench } = await load("subsystems/index");
  const { release } = await load("sceneTypes");
  const { cogZ } = await load("simulators/drivetrainTuner");
  const { solveDiscBrake } = await load("simulators/discBrakeTuner");
  const { REAR_X, AXLE_Y, CHAIN_Z } = await load("frameDatums");
  const { RD_CHAIN_PLANE_Z } = await load("bike");
  const centre = i => cogZ(i) + CHAIN_Z - RD_CHAIN_PLANE_Z;
  let frames = 0;
  function bench(id, prefix, check) {
    const def = L2SubsystemRegistry.find(d => d.id === id);
    const units = buildBench(def);
    const part = key => units.find(u => u.id === "l2." + prefix + "." + key)?.mesh ??
      units.flatMap(u => u.subParts ?? []).find(p => p.id === "l2." + prefix + "." + key).object;
    function frame(params, spread = 0, dt = 1/60) {
      for (const u of units) {
        u.mesh.position.fromArray(u.origin).addScaledVector(new Vector3(...u.major), spread);
        for (const sub of u.subParts ?? []) {
          sub.object.position.fromArray(sub.origin).addScaledVector(new Vector3(...sub.axis), spread);
        }
        def.animate(u, params, dt);
        u.mesh.updateMatrixWorld(true);
        assert.ok(u.mesh.matrixWorld.elements.every(Number.isFinite), u.id);
      }
      frames++;
      return def.evaluateState(params);
    }
    try {
      check(frame, part);
    } finally {
      release(units);
    }
  }

  bench("hydraulic_disc", "brake", (frame, part) => {
    for (const brakeType of [0,1,2,3]) {
      for (const caliperOffset of [-0.35,0,0.25]) {
        for (const leverTravel of [0,0.3,0.8,1]) {
          const p = { brakeType, caliperOffset, leverTravel };
          frame(p);
          const s = solveDiscBrake(p);
          const inner = part("brake_pad_left").position.z - 0.0387;
          const outer = part("brake_pad_right").position.z + 0.0387;
          close(inner, -0.0187 - (s.gapInnerMm-s.advanceInnerMm)*0.08);
          close(outer, 0.0187 + (s.gapOuterMm-s.advanceOuterMm)*0.08);
          if (s.clamped) close(outer-inner, 0.0374);
          assert.equal(part("mech_arm_outer").layers.isEnabled(0), brakeType===1 || brakeType===2);
          assert.equal(part("hybrid_arm").layers.isEnabled(0), brakeType===3);
        }
      }
    }
    const p = { brakeType:2, caliperOffset:0 };
    const cable = part("mech_cable").geometry.attributes.position.array;
    frame(p);
    const rest = cable.slice();
    frame({...p, leverTravel:1});
    assert.notDeepEqual(cable, rest);
    frame(p);
    assert.deepEqual(cable, rest);
    frame({rotorInstalled:0, leverTravel:1});
    close(part("brake_pad_left").position.z - 0.0387, part("brake_pad_right").position.z + 0.0387);
  });

  bench("drivetrain_shift", "drivetrain", (frame, part) => {
    const gear = {gearIndex:10, chainPlay:0};
    frame(gear);
    const rollers = part("chain").children[1].instanceMatrix.array;
    const first = rollers.slice();
    close(first[14], centre(10));
    frame(gear);
    assert.deepEqual(rollers, first);
    frame({...gear, chainPlay:1});
    assert.notDeepEqual(rollers, first);
    const cassette = part("cassette");
    const axle = new Vector3(REAR_X, AXLE_Y, 0);
    close(cassette.localToWorld(axle.clone()).distanceTo(axle),0);
    assert.ok(cassette.rotation.z < 0);
    close(part("guide_pulley_group").rotation.z, -part("tension_pulley_group").rotation.z);
    const paused = rollers.slice();
    frame(gear);
    assert.deepEqual(rollers, paused);
    const loose = {gearIndex:0, chainPlay:0};
    frame(loose);
    assert.ok(rollers[14] > centre(10) && rollers[14] < centre(0));
    for (let i=0; i<90; i++) frame(loose);
    close(rollers[14], centre(0));
    assert.ok(Math.abs(part("guide_pulley_group").getWorldPosition(new Vector3()).z - centre(0)) < 0.0001);
    const rest = part("parallelogram_group").position.clone();
    frame(loose,1);
    assert.ok(part("parallelogram_group").position.distanceTo(rest) > 0.1);
    frame(loose);
    close(part("parallelogram_group").position.distanceTo(rest),0);
    const keys = part("rig").children.map(m=>m.userData.tuneKey);
    for (const key of ["highLimit","lowLimit","bGapMm","barrelTurns"]) assert.ok(keys.includes(key));
    for (let gearIndex=0; gearIndex<=10; gearIndex++) {
      for(let i=0; i<18; i++) frame({gearIndex, chainPlay:1}, 0, 0.08);
      close(rollers[14], centre(gearIndex));
    }
  });

  bench("headset_threadless", "headset", (frame, part) => {
    frame({topCapPreload:0});
    const bolt = part("preload_bolt");
    const atRest = bolt.rotation.y;
    const state = frame({topCapPreload:0.5});
    assert.ok(Math.abs(bolt.rotation.y-atRest)>1);
    close(part("crown_race_steerer").position.y,0);
    close(state.readings.playMm,0);
    frame({topCapPreload:0.5,stemClampLeft:1,stemClampRight:1});
    const bad = frame({topCapPreload:0.9,stemClampLeft:1,stemClampRight:1});
    assert.ok(bad.warnings.some(w=>w.stop));
    assert.ok(part("star_nut").getObjectByName("star_nut_alert").visible);
    frame({spacerHeightMm:5});
    assert.equal(part("spacer_above").visible,false);
    frame({spacerHeightMm:15});
    assert.equal(part("spacer_above").visible,true);
  });

  bench("wheel_truing", "truing", (frame, part) => {
    const neutral = {rimAngle:0, leftNippleTurns:0};
    frame(neutral);
    const nipples = part("nipples_left").children[0].instanceMatrix;
    const rest = nipples.array.slice();
    const fault = {rimAngle:0, leftNippleTurns:0.25};
    const state = frame(fault);
    close(state.readings.lateralMm, -0.25);
    assert.ok(nipples.array.some((v,i) => i%16 < 12 && Math.abs(v-rest[i])>0.2));
    const version = nipples.version;
    const moved = frame({...fault,rimAngle:0.5});
    close(moved.readings.lateralMm, 0);
    assert.equal(nipples.version,version);
    close(part("nipples_left").rotation.z, Math.PI);
    frame(neutral);
    assert.deepEqual(nipples.array, rest);
  });
  console.log({ benches:4, frames });
} finally {
  await server.close();
}

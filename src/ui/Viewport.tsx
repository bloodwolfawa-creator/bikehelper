import { tyreGroundOffset } from "../engine/frameDatums";
import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer, OrbitControls } from "@react-three/drei";
import type { OrbitControls as Orbit } from "three-stdlib";
import * as T from "three";
import { ProceduralBikeAdapter } from "../engine/bike";
import { buildBench, type L2SubsystemDefinition } from "../engine/subsystems";
import { pickDetail, subPartWorldBox, updateHighlight } from "../engine/subsystems/interaction";
import { release, type AssetAdapter, type Unit } from "../engine/sceneTypes";
import type { ThreeEvent } from "@react-three/fiber";
import type { AssemblyPart } from "../data/assembly";
import { patch, locate, selectDetail, useView } from "../state";

import {
  LIGHTING_RIG as rig,
  RENDERER_CONFIG as renderer,
} from "../engine/materials";

// Only silhouette-producing L1 components need a shadow pass.
const shadowCasters = new Set([
  "frame_main",
  "suspension_fork",
  "tires_tubes",
  "wheel_front_rim_hub",
  "wheel_rear_rim_hub",
  "crankset_1x",
  "saddle",
]);
const defaultAdapter = new ProceduralBikeAdapter();
import {createFrameGate} from "../engine/assets/frameGate";
import {createOverviewCache} from "../engine/assets/overview";
interface Props {
  parts: AssemblyPart[];
  bench?: L2SubsystemDefinition;
  adapter?: AssetAdapter;
  applySag?: (unit: Unit, fraction: number) => void;
  fittingOverlay?: React.ReactNode;
}
function Model({
  parts,
  bench,
  adapter = defaultAdapter,
  applySag,
  fittingOverlay,
  overview,
  onHover,
  onError,
}: { overview:ReturnType<typeof createOverviewCache>; onHover: (s: string) => void; onError: (s: string) => void } & Props) {
  const [units, setUnits] = useState<Unit[]>([]);
  const refs = useRef<Orbit>(null);
  const showFitting = useView(s => s.fittingOverlay);
  const animation = useRef({
    explosion: 0,
    pressure: 0,
    last: -1,
    following: false,
  });
  const hovered = useRef("");
  const {size,gl}=useThree();
  const gate=useMemo(()=>(!bench && adapter===defaultAdapter)||bench?.id==="drivetrain_shift"
    ?createFrameGate(gl.getContext() as WebGL2RenderingContext):undefined,[bench,gl,adapter]);
  useEffect(()=>()=>gate?.clear(),[gate]);
  const vectors = useMemo(
    () => ({
      target: new T.Vector3(),
      eye: new T.Vector3(),
      direction: new T.Vector3(),
      box: new T.Box3(),
      point: new T.Vector3(),
    }),
    [],
  );
  const system = useMemo(
    () => new Map(parts.map((p) => [p.partId, p.systemId])),
    [parts],
  );
  const groundOffset = useMemo(() => bench ? 0 : tyreGroundOffset(units), [units, bench]);
  const groundY = useRef(0);
  useEffect(() => {
    let cancelled = false,
      owned: Unit[] = [];
    setUnits([]);
    onHover("");
    onError("");
    const reuse=!bench && adapter===defaultAdapter;
    const relinquish=reuse?overview.park:release;
    const load = async () => {
      const start=performance.now();
      const result = bench
        ? buildBench(bench, useView.getState().slotSelection)
        : reuse?await overview.take(parts,adapter):await adapter.load(parts);
      if (cancelled) {
        relinquish(result);
        return;
      }
      if(reuse && applySag)for(const unit of result)applySag(unit,0);
      const casters = new Set(
        parts.filter((p) => shadowCasters.has(p.baseId)).map((p) => p.partId),
      );
      for (const unit of result)
        unit.mesh.traverse((object) => {
          if (object instanceof T.Mesh)
            object.castShadow = !!bench || casters.has(unit.id);
        });
      gl.domElement.dataset.source=bench?"bench":reuse?"overview":"custom";
      gl.domElement.dataset.modelMs=String(Math.round(performance.now()-start));
      owned = result;
      groundY.current = result.length
        ? Math.min(...result.map((u) => u.box.min.y + u.origin[1])) + (bench ? 0 : tyreGroundOffset(result))
        : 0;
      setUnits(result);
      animation.current.last = -1;
    };
    load().catch((e) => {
      if (!cancelled) onError(String(e));
    });
    return () => {
      cancelled = true;
      relinquish(owned);
    };
  }, [parts, bench, adapter, onHover, onError, overview, applySag, gl]);
  useEffect(() => {
    patch({ focus: useView.getState().focus + 1 });
  }, [size.width, size.height]);
  useFrame(({ camera }, dt) => {
    const s = useView.getState(),
      a = animation.current,
      t = 1 - Math.exp(-Math.min(dt, 0.1) * 12);
    a.explosion = T.MathUtils.lerp(
      a.explosion,
      bench ? s.spread : s.explosion,
      t,
    );
    a.pressure = T.MathUtils.lerp(a.pressure, s.pressure, t);
    const first = bench ? a.explosion : Math.min(1, 2 * a.explosion),
      second = bench ? 0 : Math.max(0, 2 * a.explosion - 1);
    for (const u of units) {
      const { mesh, origin, major, minor } = u;
      mesh.position.set(
        origin[0] + major[0] * first + minor[0] * second,
        origin[1] + major[1] * first + minor[1] * second,
        origin[2] + major[2] * first + minor[2] * second,
      );
      for (const part of u.subParts ?? []) {
        part.object.position.set(...part.origin);
        part.object.position.x += part.axis[0] * first;
        part.object.position.y += part.axis[1] * first;
        part.object.position.z += part.axis[2] * first;
      }
      if (bench) bench.animate(u, s.l2Params, dt);
      else applySag?.(u, s.sagCompression);
      if (u.arm) mesh.rotation.z = a.pressure * 0.43;
      if (u.spin && s.spin) mesh.rotation.z -= dt * 0.9;
      mesh.visible = !!bench || !s.filter || system.get(u.id) === s.filter;
      const selectedId = bench ? s.detail : s.highlight.includes(u.id) ? u.id : "";
      updateHighlight(u, selectedId, hovered.current, s.workTarget && !bench);
    }
    const orbit = refs.current;
    if (!orbit || !units.length) return;
    if (a.last !== s.focus) {
      a.last = s.focus;
      a.following = true;
    }
    if (a.following) {
      const { target, eye, direction, box, point } = vectors;
      const unit = units.find((u) => u.id === s.cameraId);
      const child =
        bench && s.cameraId
          ? units
              .find((u) => u.subParts?.some((p) => p.id === s.cameraId))
              ?.subParts?.find((p) => p.id === s.cameraId)
          : undefined;
      if (child) {
        subPartWorldBox(child.object, box).getCenter(target);
      } else if (unit) {
        unit.box.getCenter(point);
        target.copy(point).add(unit.mesh.position);
        target.y += groundOffset;
      } else if (bench) target.set(...bench.defaultCamera.target);
      else target.set(0, 1.04 + groundOffset, 0);
      const aspect = size.width / Math.max(1, size.height);
      const height = bench?.defaultCamera.height ?? 2.9,
        width = bench?.defaultCamera.width ?? 5.35;
      let distance = Math.max(height, width / aspect) * 1.43;
      if (unit || child) {
        if (unit) box.copy(unit.box);
        distance = Math.max(
          1.55,
          box.getSize(point).length() * 1.35,
          1.6 / aspect,
        );
      }
      if (bench) direction.set(...bench.defaultCamera.direction);
      else direction.set(0.23, 0.19, 1);
      direction.normalize();
      eye.copy(target).addScaledVector(direction, distance);
      if (s.cameraPreset) {
        eye.set(...s.cameraPreset.position);
        target.set(...s.cameraPreset.target);
      }
      camera.position.lerp(eye, t);
      orbit.target.lerp(target, t);
      orbit.update();
      if (
        camera.position.distanceTo(eye) < 0.008 &&
        orbit.target.distanceTo(target) < 0.006
      )
        a.following = false;
    }
  });
  useFrame(({ scene, camera }) => {
    if(gate && !gate.ready())return;
    gl.info.reset();
    gl.render(scene, camera);
    gate?.submitted();
    if (!units.length) return;
    gl.domElement.dataset.frame = String(
      Number(gl.domElement.dataset.frame ?? 0) + 1,
    );
    gl.domElement.dataset.calls = String(gl.info.render.calls);
    gl.domElement.dataset.geometries = String(gl.info.memory.geometries);
    if (!bench) gl.domElement.dataset.groundY = groundY.current.toFixed(4);
    else delete gl.domElement.dataset.groundY;
  }, 1);
  return (
    <>
      <ambientLight
        color={rig.ambient.color}
        intensity={rig.ambient.intensity}
      />
      <directionalLight
        position={rig.key.position}
        intensity={rig.key.intensity}
        color={rig.key.color}
        castShadow
        shadow-bias={rig.key.shadowBias}
      />
      {[rig.fill, rig.rim].map((light) => (
        <directionalLight
          key={light.color}
          position={light.position}
          color={light.color}
          intensity={light.intensity}
        />
      ))}
      <group position={[0, groundOffset, 0]}>
        {!bench && showFitting && fittingOverlay}
        {units.map((u, i) => (
          <primitive
            key={u.id + i}
            // Chain plates are far thinner than a shadow-map texel; receiving
            // shadows on them only produces acne.
            receiveShadow={!(u.mesh instanceof T.InstancedMesh)}
            object={u.mesh}
            dispose={null}
            onPointerMove={(e: ThreeEvent<PointerEvent>) => {
              e.stopPropagation();
              hovered.current = pickDetail(e.object, u.id);
              onHover(hovered.current);
            }}
            onPointerOut={() => {
              hovered.current = "";
              onHover("");
            }}
            onClick={(e: ThreeEvent<MouseEvent>) => {
              e.stopPropagation();
              if (e.delta > 5) return;
              if (bench) selectDetail(pickDetail(e.object, u.id));
              else locate([u.id]);
            }}
          />
        ))}
      </group>
      <OrbitControls
        ref={refs}
        makeDefault
        enableDamping
        minDistance={0.65}
        maxDistance={18}
        onStart={() => {
          animation.current.following = false;
        }}
      />
    </>
  );
}
export function Viewport(props: Props) {
  const overview=useMemo(createOverviewCache,[]);
  useEffect(()=>()=>overview.clear(),[overview]);
  const [hover, setHover] = useState(""),
    [error, setError] = useState("");
  // drei re-bakes the environment cube map whenever the children array changes
  // identity, which would fire on every hover state update here.
  const environment = useMemo(
    () => (
      <Environment frames={1} resolution={rig.environment.resolution}>
        {rig.lightformers.map((l, i) => (
          <Lightformer
            key={i}
            form={l.form}
            position={[...l.position]}
            scale={[...l.scale]}
            target={[...l.target]}
            intensity={l.intensity}
            color={l.color}
          />
        ))}
      </Environment>
    ),
    [],
  );
  const label =
    props.bench?.parts.find((p) => p.id === hover)?.label ??
    props.parts.find((p) => p.partId === hover)?.nameZh;
  return (
    <div className="canvas-wrap">
      <Canvas
        onCreated={({ gl }) => {
          gl.info.autoReset = false;
          gl.toneMappingExposure = renderer.gl.toneMappingExposure;
        }}
        shadows
        dpr={renderer.dpr}
        camera={{ position: [1, 1.9, 6], fov: 40, near: 0.02, far: 70 }}
        gl={{ antialias: true, alpha: true }}
        fallback={<p>浏览器需要启用 WebGL 才能显示模型。</p>}
      >
        {environment}
        <Model
          key={props.bench?.id ?? props.parts.map((p) => p.partId).join("/")}
          {...props}
          overview={overview}
          onHover={setHover}
          onError={setError}
        />
      </Canvas>
      {label && <output className="hover-label">{label}</output>}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}

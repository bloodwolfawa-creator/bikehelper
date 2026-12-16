import {readings,guideId} from "../features/link";
import {displayState} from "../v4/integration/presentation";
import { Suspense, lazy, useMemo } from "react";
import { ArrowLeft, Focus, Layers, RotateCw, ScanLine } from "lucide-react";
import { selectedVariants, type AssemblyPart } from "../data/assembly";
import { systemNames } from "../data/catalog";
import type { SystemId } from "../data/schema";
import {
  L2SubsystemRegistry,
  type L2Params,
  type L2SubsystemDefinition,
  type SimulationState,
} from "../engine/subsystems";
import { benchFor } from "./Panels";
import { home, openBench, patch, useView } from "../state";

/** Each tuner HUD keeps its own param key union, so they are loaded one by one. */
const TunerHuds = {
  hydraulic_disc: lazy(() =>
    import("./simulators/DiscBrakeTunerHud").then((m) => ({
      default: m.discBrakeSimulator.Hud,
    })),
  ),
  drivetrain_shift: lazy(() =>
    import("./simulators/DrivetrainTunerHud").then((m) => ({
      default: m.drivetrainTunerModule.Hud,
    })),
  ),
  headset_threadless: lazy(() =>
    import("./simulators/HeadsetTunerHud").then((m) => ({
      default: m.headsetSimulatorModule.Hud,
    })),
  ),
  wheel_truing: lazy(() =>
    import("./simulators/WheelTruingHud").then((m) => ({
      default: m.wheelTruingModule.Hud,
    })),
  ),
};
/** The truing HUD ships its own 返回整车 and 零件爆炸 controls. */
const HUD_OWNS_CHROME = new Set(["wheel_truing"]);
const IDLE_STATE: SimulationState = { readings: {}, warnings: [] };
const LOADING = <p className="note">正在加载调校台…</p>;

function Slider({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
}) {
  return (
    <label className="slider">
      <span>
        {label} <b>{Math.round(value * 100)}%</b>
      </span>
      <input
        aria-label={label}
        type="range"
        min="0"
        max="100"
        value={Math.round(value * 100)}
        onChange={(e) => onChange(+e.target.value / 100)}
      />
    </label>
  );
}
export function L2WorkbenchShell({
  definition: d,
}: {
  definition: L2SubsystemDefinition;
}) {
  const s = useView();
  const value = (key: string, initial: number) => s.l2Params[key] ?? initial;
  const tuner = d.id in TunerHuds;
  const ownsChrome = HUD_OWNS_CHROME.has(d.id);
  const state = useMemo(
    () => d.evaluateState?.(s.l2Params) ?? IDLE_STATE,
    [d, s.l2Params],
  );
  const position=d.id==="drivetrain_shift"
    ? readings(s.slotSelection,s.l2Params,s.guide===guideId?s.guideStep:null,s.l2ParamsPreset?"step":"adjust")
    : undefined;
  const onChange = (key: string, value: number) =>
    patch({
      l2Params: { ...useView.getState().l2Params, [key]: value },
    });
  return (
    <div className="hud">
      <div className="row">
        {!ownsChrome && (
          <button
            onClick={() => {
              patch({ bench: "" });
              home();
            }}
          >
            <ArrowLeft />
            返回整车
          </button>
        )}
        {!tuner &&
          d.controls
            .filter((c) => c.kind === "toggle")
            .map((c) => (
              <button
                key={c.key}
                aria-pressed={!!value(c.key, c.initial)}
                onClick={() =>
                  patch({
                    l2Params: {
                      ...s.l2Params,
                      [c.key]: Number(!value(c.key, c.initial)),
                    },
                  })
                }
              >
                {c.label}
              </button>
            ))}
      </div>
      <div className="hud-slots" role="group" aria-label="L2 工作台">
        {L2SubsystemRegistry.map((b) => (
          <button
            key={b.id}
            className="hud-slot"
            aria-pressed={b.id === d.id}
            disabled={!b.availableWhen(s.slotSelection)}
            onClick={() => openBench(b.id)}
          >
            {b.title}
          </button>
        ))}
      </div>
      {d.id === "hydraulic_disc" && (
        <Suspense fallback={LOADING}>
          <TunerHuds.hydraulic_disc
            params={s.l2Params}
            onChange={onChange}
            state={state}
          />
        </Suspense>
      )}
      {d.id === "drivetrain_shift" && (
        <Suspense fallback={LOADING}>
          <TunerHuds.drivetrain_shift
            params={s.l2Params}
            onChange={onChange}
            state={position?displayState(state,position):state}
          />
        </Suspense>
      )}
      {d.id === "headset_threadless" && (
        <Suspense fallback={LOADING}>
          <TunerHuds.headset_threadless
            params={s.l2Params}
            onChange={onChange}
            state={state}
          />
        </Suspense>
      )}
      {d.id === "wheel_truing" && (
        <Suspense fallback={LOADING}>
          <TunerHuds.wheel_truing
            params={s.l2Params}
            onChange={onChange}
            state={state}
          />
        </Suspense>
      )}
      {!tuner && (
        <div className="hud-controls">
          <Slider
            label="零件爆炸"
            value={s.spread}
            onChange={(spread) => patch({ spread })}
          />
          {d.controls
            .filter((c) => c.kind === "slider")
            .map((c) => (
              <Slider
                key={c.key}
                label={c.label}
                value={value(c.key, c.initial)}
                onChange={(v) =>
                  patch({ l2Params: { ...s.l2Params, [c.key]: v } })
                }
              />
            ))}
        </div>
      )}
      {tuner && !ownsChrome && (
        <div className="hud-controls">
          <Slider
            label="零件爆炸"
            value={s.spread}
            onChange={(spread) => patch({ spread })}
          />
        </div>
      )}
    </div>
  );
}
export function Workbench({ parts }: { parts: AssemblyPart[] }) {
  const s = useView();
  const armControl = selectedVariants(s.slotSelection).find(
    (v) => v.armControlLabel,
  )?.armControlLabel;
  const selected = useMemo(
    () => parts.find((p) => p.partId === s.selected) ?? parts[0],
    [parts, s.selected],
  );
  const detail = benchFor(selected, s.slotSelection);
  return (
    <div className="hud">
      <div className="row">
        <Layers />
        <strong>{s.cameraId && !s.filter && !s.cameraPreset && !s.fittingOverlay ? "局部分解" : "整车分解"}</strong>
        <span className="ml-auto mono">
          {s.explosion <= 0
            ? "合拢"
            : s.explosion === 1 ? "完全展开" : "展开中"}
        </span>
      </div>
      <Slider
        label="模型分解进度"
        value={s.explosion}
        onChange={(explosion) => patch({ explosion })}
      />
      <div className="scale">
        <span>0 · 合拢</span>
        <span>100 · 展开</span>
      </div>
      {armControl && (
        <Slider
          label={armControl}
          value={s.pressure}
          onChange={(pressure) => patch({ pressure })}
        />
      )}
      <div className="filters">
        {(
          [
            "",
            ...Object.keys(systemNames).filter((id) =>
              parts.some((p) => p.systemId === id),
            ),
          ] as (SystemId | "")[]
        ).map((id) => (
          <button
            key={id}
            aria-pressed={s.filter === id}
            onClick={() => {
              patch({ filter: id });
              home();
            }}
          >
            {id ? systemNames[id] : "全车"}
          </button>
        ))}
      </div>
      {detail && (
        <button className="target" onClick={() => openBench(detail.id)}>
          <ScanLine />
          打开调校台 · {detail.title}
        </button>
      )}
    </div>
  );
}
export function CameraTools({ bench }: { bench: boolean }) {
  const spin = useView((s) => s.spin);
  return (
    <div className="camera-tools">
      <button title="复位视角" aria-label="复位视角" onClick={home}>
        <Focus />
      </button>
      {!bench && (
        <button
          title="转动车轮"
          aria-label="转动车轮"
          aria-pressed={spin}
          onClick={() => patch({ spin: !spin })}
        >
          <RotateCw />
        </button>
      )}
    </div>
  );
}

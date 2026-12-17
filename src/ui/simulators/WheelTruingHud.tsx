import { useMemo, type ComponentProps, type ReactNode, type PointerEvent } from "react";
import { simulatorParamKeys } from "../../data/v3-ids";
import type { L2Params } from "../../engine/subsystems/types";
import {
  TRUING_LIMITS,
  TRUING_STOP_MESSAGE,
  truingWaveform,
  wheelTruingBench,
} from "../../engine/simulators/wheelTruingBench";
import { useView } from "../../state";
import type { SimulatorModule } from "../contracts";
import "../../styles/sim-controls.css";
import "../../styles/sim-truing.css";

type HudProps = ComponentProps<SimulatorModule<"wheel_truing">["Hud"]>;

const [ANGLE, LEFT, RIGHT, LATERAL, RADIAL, BROKEN, DEFORMED] = simulatorParamKeys.wheel_truing;

const WAVE_W = 320;
const WAVE_H = 76;
const WAVE_SPAN = 2.6;

const signed = (n: number) => {
  const v = Math.abs(n) < 0.005 ? 0 : n;
  return `${v > 0 ? "+" : ""}${v.toFixed(2)}`;
};
const level = (mm: number) =>
  Math.abs(mm) > 1 ? "danger" : Math.abs(mm) >= TRUING_LIMITS.gapMm ? "warn" : undefined;

function Ctrl({
  label,
  hint,
  readout,
  state,
  children,
}: {
  label: string;
  hint?: string;
  readout: string;
  state?: "warn" | "danger";
  children?: ReactNode;
}) {
  return (
    <div className="bh-tuner-ctrl">
      <span className="bh-tuner-ctrl__label">
        {label}
        {hint && <span className="bh-tuner-ctrl__hint">{hint}</span>}
      </span>
      {children}
      <output className="bh-tuner-ctrl__readout" data-state={state}>
        {readout}
      </output>
    </div>
  );
}

function Range({
  label,
  value,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (n: number) => void;
}) {
  return (
    <input
      type="range"
      aria-label={label}
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(+e.target.value)}
    />
  );
}

/** Runout scale: the green band is the caliper gap, the red bands sit beyond 1 mm. */
function Gauge({ value, max }: { value: number; max: number }) {
  const at = (v: number) => `${50 + (Math.max(-max, Math.min(max, v)) / max) * 50}%`;
  const width = (from: number, to: number) => `${((to - from) / (2 * max)) * 100}%`;
  const gap = TRUING_LIMITS.gapMm;
  return (
    <div className="bh-truing-meter">
      <div className="bh-tuner-gauge">
        <span
          className="bh-tuner-gauge__band"
          style={{ left: at(-gap), width: width(-gap, gap) }}
        />
        <span
          className="bh-tuner-gauge__band bh-tuner-gauge__band--danger"
          style={{ left: at(-max), width: width(-max, -1) }}
        />
        <span
          className="bh-tuner-gauge__band bh-tuner-gauge__band--danger"
          style={{ left: at(1), width: width(1, max) }}
        />
        <span className="bh-tuner-gauge__marker" style={{ left: at(value) }} />
      </div>
      <div className="bh-tuner-gauge__scale">
        <span>-{max} mm</span>
        <span>0</span>
        <span>+{max} mm</span>
      </div>
    </div>
  );
}

/** Relative spoke tension of the work region; the band marks the nominal window. */
function TensionBar({ value }: { value: number }) {
  const at = `${Math.max(0, Math.min(1, value)) * 100}%`;
  return (
    <div className="bh-truing-meter">
      <div className="bh-tuner-gauge">
        <span className="bh-tuner-gauge__band" style={{ left: "40%", width: "20%" }} />
        <span className="bh-tuner-gauge__marker" style={{ left: at }} />
      </div>
      <div className="bh-tuner-gauge__scale">
        <span>松</span>
        <span>名义</span>
        <span>紧</span>
      </div>
    </div>
  );
}

/** What the indicator would read over one full turn of the wheel. */
function Waveform({ params, angle, seek }: { params: L2Params; angle: number; seek: (n: number) => void }) {
  // The labelled angle slider below the plot is the keyboard equivalent.
  function scrub(e: PointerEvent<SVGSVGElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    const t = Math.max(0, Math.min(1, (e.clientX - box.left) / box.width));
    seek(Math.round(t * 400) / 400);
  }
  const points = useMemo(() => truingWaveform(params, 72), [params]);
  const mid = WAVE_H / 2;
  const y = (mm: number) =>
    mid - (Math.max(-WAVE_SPAN, Math.min(WAVE_SPAN, mm)) / WAVE_SPAN) * (mid - 6);
  const line = (key: "lateralMm" | "radialMm") =>
    points
      .map((p, i) => `${i ? "L" : "M"}${(p.wheelAngle * WAVE_W).toFixed(1)} ${y(p[key]).toFixed(1)}`)
      .join(" ");
  const cursor = angle * WAVE_W;
  return (
    <svg
      className="bh-truing-wave"
      viewBox={`0 0 ${WAVE_W} ${WAVE_H}`}
      role="img"
      onPointerDown={(e) => {
        if (!e.isPrimary || e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        scrub(e);
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) scrub(e);
      }}
      aria-label="轮圈转一圈时卡尺读数的波形：实线为侧向偏摆，虚线为径向跳动，竖线为当前转角"
    >
      <line className="bh-truing-wave__axis" x1="0" y1={mid} x2={WAVE_W} y2={mid} />
      <path className="bh-truing-wave__lateral" d={line("lateralMm")} />
      <path className="bh-truing-wave__radial" d={line("radialMm")} />
      <line className="bh-truing-wave__cursor" x1={cursor} y1="0" x2={cursor} y2={WAVE_H} />
    </svg>
  );
}

export function WheelTruingHud({ params, onChange, state }: HudProps) {
  const preset = useView((s) => s.l2ParamsPreset);
  const angle = params[ANGLE] ?? 0,
    left = params[LEFT] ?? 0,
    right = params[RIGHT] ?? 0,
    lateralFault = params[LATERAL] ?? 0,
    radialFault = params[RADIAL] ?? 0,
    broken = !!params[BROKEN],
    deformed = !!params[DEFORMED],
    r = state.readings,
    lateralMm = r.lateralMm ?? 0,
    radialMm = r.radialMm ?? 0,
    touchLateral = r.touchLateral ?? 0,
    touchRadial = r.touchRadial ?? 0,
    stop = state.warnings.some((w) => w.stop),
    lateralPull = right - left,
    radialPull = -(left + right) * 0.5;

  const lateralHint =
    touchLateral < 0
      ? "卡尺处 · 轮圈偏左，已触碰左侧测头"
      : touchLateral > 0
        ? "卡尺处 · 轮圈偏右，已触碰右侧测头"
        : "卡尺处 · 未触碰测头";
  const radialHint = touchRadial ? "卡尺处 · 高点顶住顶杆" : "卡尺处 · 未触碰顶杆";
  const { turns, turnStep } = TRUING_LIMITS;
  const tightenBoth = (delta: number) => {
    onChange(LEFT, left + delta);
    onChange(RIGHT, right + delta);
  };

  return (
    <section className="bh-tuner bh-fine bh-truing" aria-label="辐条拿龙">
      {preset && <p className="bh-tuner-preset">已载入指南参数，可手动微调。</p>}

      <div className="bh-tuner__body">
        <Waveform params={params} angle={angle} seek={(t) => onChange(ANGLE, t)} />
        <p className="bh-truing-legend">拖动波形转轮 · 实线为侧摆，虚线为径跳</p>
        <Ctrl label="轮圈转角" readout={`${Math.round(angle * 360)}°`}>
          <Range label="轮圈转角" value={angle} min={0} max={1} step={0.0025} onChange={(v) => onChange(ANGLE, v)} />
        </Ctrl>

        {([["左侧辐条帽", LEFT, left], ["右侧辐条帽", RIGHT, right]] as const)
          .map(([label, key, value]) => (
            <Ctrl key={key} label={label} readout={`${signed(value)} 圈`}>
              <div className="bh-tuner-dial">
                <button type="button" disabled={value <= -turns}
                  aria-label={`${label}旋松四分之一圈`} onClick={() => onChange(key, value - turnStep)}>松 ¼</button>
                <Range label={label} value={value} min={-turns} max={turns} step={turnStep}
                  onChange={(v) => onChange(key, v)} />
                <button type="button" disabled={value >= turns}
                  aria-label={`${label}旋紧四分之一圈`} onClick={() => onChange(key, value + turnStep)}>紧 ¼</button>
              </div>
            </Ctrl>
          ))}
        <div className="bh-truing-toggles">
          <button type="button" disabled={Math.min(left, right) <= -turns}
            onClick={() => tightenBoth(-turnStep)}>两侧同松 ¼ 圈</button>
          <button type="button" disabled={Math.max(left, right) >= turns}
            onClick={() => tightenBoth(turnStep)}>两侧同紧 ¼ 圈</button>
        </div>
        <p className="bh-truing-pull">
          {lateralPull === 0 ? "侧向未移动" : `轮圈被拉向${lateralPull > 0 ? "右" : "左"}侧 ${Math.abs(lateralPull).toFixed(2)} mm`}
          {" · "}径向 {signed(radialPull)} mm
        </p>

        <Ctrl
          label="侧向偏摆故障"
          readout={`${(lateralFault * TRUING_LIMITS.faultMaxMm).toFixed(2)} mm`}
        >
          <Range label="侧向偏摆故障" value={lateralFault} min={0} max={1} step={0.05} onChange={(v) => onChange(LATERAL, v)} />
        </Ctrl>

        <Ctrl
          label="径向跳动故障"
          readout={`${(radialFault * TRUING_LIMITS.faultMaxMm).toFixed(2)} mm`}
        >
          <Range label="径向跳动故障" value={radialFault} min={0} max={1} step={0.05} onChange={(v) => onChange(RADIAL, v)} />
        </Ctrl>

        <div className="bh-truing-toggles">
          <button className="bh-btn" aria-pressed={broken} onClick={() => onChange(BROKEN, broken ? 0 : 1)}>
            断条
          </button>
          <button className="bh-btn" aria-pressed={deformed} onClick={() => onChange(DEFORMED, deformed ? 0 : 1)}>
            轮圈严重变形
          </button>
        </div>

        <div className="bh-tuner-alert bh-alert bh-alert--pro bh-hatch" data-visible={stop} role="alert">
          <div>
            <span className="bh-alert__title">安全红线 · 停止自行调校</span>
            {TRUING_STOP_MESSAGE}
          </div>
        </div>

        <Ctrl label="侧向读数" hint={lateralHint} readout={`${signed(lateralMm)} mm`} state={level(lateralMm)}>
          <Gauge value={lateralMm} max={2} />
        </Ctrl>

        <Ctrl label="径向读数" hint={radialHint} readout={`${signed(radialMm)} mm`} state={level(radialMm)}>
          <Gauge value={radialMm} max={2} />
        </Ctrl>

        <Ctrl
          label="左侧相对张力"
          hint="作业区平均，名义张力为 100%"
          readout={`${Math.round((r.leftTension ?? 0.5) * 200)}%`}
        >
          <TensionBar value={r.leftTension ?? 0.5} />
        </Ctrl>
        <Ctrl
          label="右侧相对张力"
          hint="作业区平均，名义张力为 100%"
          readout={`${Math.round((r.rightTension ?? 0.5) * 200)}%`}
        >
          <TensionBar value={r.rightTension ?? 0.5} />
        </Ctrl>
      </div>

      <details>
        <summary>偏摆、跳动和辐条帽旋向</summary>
        <ul className="bh-truing-notes">
          <li>紧左侧辐条帽，轮圈向左移；紧右侧，轮圈向右移——哪一侧偏了，就紧对侧法兰的辐条。</li>
          <li>轮圈高点（上下跳）需两侧同紧，把轮圈拉回圆心；低点则两侧同松，再复查侧向。</li>
          <li>
            辐条帽为右旋螺纹，方向必须绑定观察端：从胎侧（轮圈外侧）看顺时针为旋紧；从花鼓侧（轮圈内侧）看逆时针为旋紧。
          </li>
          <li>辐条颜色越亮张力越高；每次只动四分之一圈，转一圈复查一次。</li>
        </ul>
      </details>
    </section>
  );
}

export const wheelTruingModule: SimulatorModule<"wheel_truing"> = {
  bench: wheelTruingBench,
  Hud: WheelTruingHud,
};

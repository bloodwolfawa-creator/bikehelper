import { useMemo, type ComponentProps, type ReactNode } from "react";
import { ArrowLeft, RotateCcw } from "lucide-react";
import { simulatorParamKeys } from "../../data/v3-ids";
import type { L2Params } from "../../engine/subsystems/types";
import {
  TRUING_LIMITS,
  TRUING_STOP_MESSAGE,
  truingWaveform,
  wheelTruingBench,
} from "../../engine/simulators/wheelTruingBench";
import { home, patch, useView } from "../../state";
import type { SimulatorModule, SimulatorParam } from "../contracts";
import "../../styles/sim-truing.css";

type HudProps = ComponentProps<SimulatorModule<"wheel_truing">["Hud"]>;
type Param = SimulatorParam<"wheel_truing">;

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
function Waveform({ params, angle }: { params: L2Params; angle: number }) {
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
  const spread = useView((s) => s.spread);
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
  const dirLabel = (turns: number) => (turns > 0 ? "旋紧" : turns < 0 ? "旋松" : "未动");

  return (
    <div className="hud bh-tuner bh-truing">
      <div className="bh-truing-actions">
        <button
          className="bh-btn"
          onClick={() => {
            patch({ bench: "" });
            home();
          }}
        >
          <ArrowLeft />
          返回整车
        </button>
        <button
          className="bh-btn"
          onClick={() => {
            for (const c of wheelTruingBench.controls) onChange(c.key as Param, c.initial);
            patch({ spread: 0 });
          }}
        >
          <RotateCcw />
          复位参数
        </button>
      </div>

      <div className="bh-tuner__head">
        <span className="bh-tuner__title">{wheelTruingBench.title}</span>
        <span className="bh-tuner__subtitle">{wheelTruingBench.subtitle}</span>
      </div>

      {preset && <p className="bh-tuner-preset">参数由指南步骤接管，拖动滑杆会覆盖当前步骤的设定。</p>}

      <div className="bh-tuner__body">
        <Ctrl label="轮圈转角" hint="转动轮圈，观察卡尺处的读数" readout={`${Math.round(angle * 360)}°`}>
          <Range label="轮圈转角" value={angle} min={0} max={1} step={0.0025} onChange={(v) => onChange(ANGLE, v)} />
        </Ctrl>

        <Ctrl label="左侧辐条帽" hint="紧左侧 → 轮圈向左移" readout={`${signed(left)} 圈`}>
          <div className="bh-tuner-dial">
            <Range
              label="左侧辐条帽"
              value={left}
              min={-TRUING_LIMITS.turns}
              max={TRUING_LIMITS.turns}
              step={TRUING_LIMITS.turnStep}
              onChange={(v) => onChange(LEFT, v)}
            />
            <span className="bh-tuner-dial__dir" data-dir={left > 0 ? "in" : left < 0 ? "out" : undefined}>
              {dirLabel(left)}
            </span>
          </div>
        </Ctrl>

        <Ctrl label="右侧辐条帽" hint="紧右侧 → 轮圈向右移" readout={`${signed(right)} 圈`}>
          <div className="bh-tuner-dial">
            <Range
              label="右侧辐条帽"
              value={right}
              min={-TRUING_LIMITS.turns}
              max={TRUING_LIMITS.turns}
              step={TRUING_LIMITS.turnStep}
              onChange={(v) => onChange(RIGHT, v)}
            />
            <span className="bh-tuner-dial__dir" data-dir={right > 0 ? "in" : right < 0 ? "out" : undefined}>
              {dirLabel(right)}
            </span>
          </div>
        </Ctrl>

        <Ctrl
          label="侧向偏摆故障"
          hint="注入的左右龙幅度"
          readout={`${(lateralFault * TRUING_LIMITS.faultMaxMm).toFixed(2)} mm`}
        >
          <Range label="侧向偏摆故障" value={lateralFault} min={0} max={1} step={0.05} onChange={(v) => onChange(LATERAL, v)} />
        </Ctrl>

        <Ctrl
          label="径向跳动故障"
          hint="注入的上下跳幅度"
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

        <Ctrl label="零件爆炸" readout={`${Math.round(spread * 100)}%`}>
          <Range label="零件爆炸" value={spread} min={0} max={1} step={0.01} onChange={(spread) => patch({ spread })} />
        </Ctrl>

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

      <p className="bh-truing-pull">
        当前修正：
        {lateralPull > 0
          ? `轮圈被拉向右侧 ${lateralPull.toFixed(2)} mm`
          : lateralPull < 0
            ? `轮圈被拉向左侧 ${Math.abs(lateralPull).toFixed(2)} mm`
            : "轮圈未发生侧向位移"}
        ；径向 {signed(radialPull)} mm（负值表示拉回圆心）。
      </p>

      <Waveform params={params} angle={angle} />
      <p className="bh-truing-legend">实线为侧向偏摆，虚线为径向跳动，竖线为当前转角。</p>

      <ul className="bh-truing-notes">
        <li>紧左侧辐条帽，轮圈向左移；紧右侧，轮圈向右移——哪一侧偏了，就紧对侧法兰的辐条。</li>
        <li>轮圈高点（上下跳）需两侧同紧，把轮圈拉回圆心；低点则两侧同松，再复查侧向。</li>
        <li>
          辐条帽为右旋螺纹，方向必须绑定观察端：从胎侧（轮圈外侧）看顺时针为旋紧；从花鼓侧（轮圈内侧）看逆时针为旋紧。
        </li>
        <li>辐条颜色越亮张力越高；每次只动四分之一圈，转一圈复查一次。</li>
      </ul>

      <div
        className="bh-tuner-alert bh-alert bh-alert--pro bh-hatch"
        data-visible={stop}
        role="alert"
      >
        <div>
          <span className="bh-alert__title">安全红线 · 停止自行调校</span>
          {TRUING_STOP_MESSAGE}
        </div>
      </div>
    </div>
  );
}

export const wheelTruingModule: SimulatorModule<"wheel_truing"> = {
  bench: wheelTruingBench,
  Hud: WheelTruingHud,
};

/// <reference types="vite/client" />
import "../../styles/sim-drivetrain.css";
import { patch } from "../../state";
import { useRearGuide } from "../../tuning/guideAdapter";
import type { L2Params, SimulationState } from "../../engine/subsystems/types";
import {
  BARREL_PITCH_MM,
  BARREL_RANGE,
  B_GAP_GREEN,
  B_GAP_RANGE,
  GEARS,
  LAST_GEAR,
  LIMIT_MAX,
  LIMIT_MIN,
  PRESS_RANGE,
  drivetrainTunerBench,
} from "../../engine/simulators/drivetrainTuner";
import type { SimulatorModule, SimulatorParam } from "../contracts";

type Key = SimulatorParam<"drivetrain_shift">;
type ReadoutState = "warn" | "danger" | undefined;

const LIMIT_STEP = 0.25;
const BARREL_STEP = 0.25;
const GAP_STEP = 0.5;
const GAP_BAND = `模拟区间 ${B_GAP_GREEN[0]}–${B_GAP_GREEN[1]} mm`;

/** 告警优先级：越靠前越先占用告警条，避免常驻的模型上限提示盖住真实违规。 */
const PRIORITY = [
  "spoke_strike",
  "chain_drop_out",
  "wind_shifter",
  "wind_warn",
  "cable_unclamped",
  "limits_crossed",
  "h_limit_tight",
  "l_limit_tight",
  "barrel_tight",
  "b_gap_tight",
  "b_gap_loose",
  "b_gap_model_limit",
];
const rank = (code: string) => {
  const i = PRIORITY.indexOf(code);
  return i < 0 ? PRIORITY.length : i;
};

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const signed = (n: number, digits: number) =>
  `${n > 0 ? "+" : ""}${n.toFixed(digits)}`;

function Dial({
  label,
  inLabel,
  outLabel,
  onIn,
  onOut,
}: {
  label: string;
  inLabel: string;
  outLabel: string;
  onIn: () => void;
  onOut: () => void;
}) {
  return (
    <div className="bh-tuner-dial bh-dt-dial" role="group" aria-label={label}>
      <button
        type="button"
        className="bh-tuner-dial__dir bh-touch"
        data-dir="in"
        onClick={onIn}
      >
        {inLabel}
      </button>
      <button
        type="button"
        className="bh-tuner-dial__dir bh-touch"
        data-dir="out"
        onClick={onOut}
      >
        {outLabel}
      </button>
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
      className="bh-dt-range"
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

function Control({
  label,
  readout,
  hint,
  children,
}: {
  label: string;
  readout: React.ReactNode;
  hint: string;
  children: React.ReactNode;
}) {
  return (
    <section className="bh-tuner-ctrl bh-dt-ctrl">
      <div className="bh-dt-ctrl__top">
        <span className="bh-tuner-ctrl__label">{label}</span>
        {readout}
      </div>
      {children}
      <p className="bh-tuner-ctrl__hint bh-dt-hint">{hint}</p>
    </section>
  );
}

export function DrivetrainTunerHud({ params, onChange: changeParam, state }: {
  params: L2Params;
  onChange: (key: Key, value: number) => void;
  state: SimulationState;
}) {
  const preset = useRearGuide(params);
  const onChange = (key: Key, value: number) => {
    if (preset) patch({ l2ParamsPreset: undefined });
    changeParam(key, value);
  };
  const r = state.readings;
  const gear = params.gearIndex ?? LAST_GEAR;
  const barrel = params.barrelTurns ?? 0;
  const high = params.highLimit ?? 0;
  const low = params.lowLimit ?? LAST_GEAR;
  const clamped = (params.cableClamped ?? 1) >= 0.5;
  const presses = params.shiftInput ?? 0;
  const gap = r.bGapMm ?? params.bGapMm ?? 9;
  const hasGear = Number.isInteger(r.seated) && Number.isFinite(r.cogTeeth);
  const housingMm = r.housingMm ?? barrel * BARREL_PITCH_MM;

  const stateOf = (...codes: string[]): ReadoutState =>
    state.warnings.some((w) => w.stop && codes.includes(w.code))
      ? "danger"
      : state.warnings.some((w) => codes.includes(w.code))
        ? "warn"
        : undefined;

  const top = [...state.warnings].sort((a, b) => rank(a.code) - rank(b.code))[0];
  const modelLimit = state.warnings.find((w) => w.code === "b_gap_model_limit");
  const alertVariant = top
    ? top.stop
      ? "danger"
      : top.code === "cable_unclamped"
        ? "note"
        : "carbon"
    : "";

  const span = B_GAP_RANGE[1] - B_GAP_RANGE[0];
  const pct = (mm: number) => (clamp(mm, B_GAP_RANGE[0], B_GAP_RANGE[1]) - B_GAP_RANGE[0]) / span * 100;
  const gapState = stateOf("b_gap_tight", "b_gap_loose");

  const set = (key: Key, value: number, lo: number, hi: number) =>
    onChange(key, clamp(value, lo, hi));

  return (
    <div className="bh-tuner bh-dt">
      {/* 用 div 而非 header：workshop.css 的元素选择器 header 会把本标题区变成 64px 的 flex 行。 */}
      <div className="bh-tuner__head">
        <h2 className="bh-tuner__title">{drivetrainTunerBench.title}</h2>
        <p className="bh-tuner__subtitle">{drivetrainTunerBench.subtitle}</p>
      </div>

      <div className="bh-tuner__body bh-dt__body">
        {preset && (
          <p className="bh-tuner-preset bh-dt-preset">
            指南分步联播正在驱动本调校台：参数由步骤预设给出，手动调节即接管。
          </p>
        )}

        <div
          className={`bh-tuner-alert bh-alert bh-dt-alert${alertVariant ? ` bh-alert--${alertVariant}` : ""}`}
          data-visible={top ? "true" : "false"}
          role="status"
          aria-live="polite"
        >
          {top?.messageZh ?? ""}
        </div>

        <Control
          label="档位"
          readout={
            <span className="bh-tuner-ctrl__readout bh-dt-readout">
              {hasGear ? `第 ${r.seated + 1} 档 · ${r.cogTeeth}T` : "等待读数"}
            </span>
          }
          hint={hasGear && r.seated !== gear
            ? `已选第 ${gear + 1} 档，实际落在第 ${r.seated + 1} 档。按钮表示所选档位。`
            : "档位 1 = 最小飞轮（最外侧），档位 11 = 最大飞轮（最内侧）。上档即上大飞轮、爬坡更省力。"}
        >
          <div className="bh-dt-gears" role="group" aria-label="档位">
            {GEARS.map((teeth, index) => (
              <button
                key={teeth}
                type="button"
                className="bh-touch"
                aria-pressed={index === gear}
                onClick={() => set("gearIndex", index, 0, LAST_GEAR)}
              >
                {index + 1} · {teeth}T
              </button>
            ))}
          </div>
          <div className="bh-dt-actions">
            <button
              type="button"
              className="bh-touch"
              disabled={!clamped || gear >= LAST_GEAR}
              onClick={() => set("gearIndex", gear + 1, 0, LAST_GEAR)}
            >
              推杆 · 上大飞轮
            </button>
            <button
              type="button"
              className="bh-touch"
              disabled={!clamped || gear <= 0}
              onClick={() => set("gearIndex", gear - 1, 0, LAST_GEAR)}
            >
              释线拨杆 · 下小飞轮
            </button>
          </div>
        </Control>

        <Control
          label="H 限位螺钉"
          readout={
            <span
              className="bh-tuner-ctrl__readout bh-dt-readout"
              data-state={stateOf("chain_drop_out", "h_limit_tight")}
            >
              限位 {high.toFixed(2)} 档位
            </span>
          }
          hint="H 管最小飞轮一侧。旋入把限位向内收，过紧会到不了最小飞轮；旋出向外放，过松链条会向外掉链。"
        >
          <Dial
            label="H 限位螺钉"
            inLabel="旋入 · 收紧"
            outLabel="旋出 · 放松"
            onIn={() => set("highLimit", high + LIMIT_STEP, LIMIT_MIN, LIMIT_MAX)}
            onOut={() => set("highLimit", high - LIMIT_STEP, LIMIT_MIN, LIMIT_MAX)}
          />
          <Range
            label="H 限位档位"
            value={high}
            min={LIMIT_MIN}
            max={LIMIT_MAX}
            step={LIMIT_STEP}
            onChange={(n) => set("highLimit", n, LIMIT_MIN, LIMIT_MAX)}
          />
        </Control>

        <Control
          label="L 限位螺钉"
          readout={
            <span
              className="bh-tuner-ctrl__readout bh-dt-readout"
              data-state={stateOf("spoke_strike", "l_limit_tight")}
            >
              限位 {low.toFixed(2)} 档位
            </span>
          }
          hint="L 管最大飞轮一侧。旋入把限位向内收，过紧会到不了最大飞轮；旋出向外放，过松链条会向内打辐条。"
        >
          <Dial
            label="L 限位螺钉"
            inLabel="旋入 · 收紧"
            outLabel="旋出 · 放松"
            onIn={() => set("lowLimit", low - LIMIT_STEP, LIMIT_MIN, LIMIT_MAX)}
            onOut={() => set("lowLimit", low + LIMIT_STEP, LIMIT_MIN, LIMIT_MAX)}
          />
          <Range
            label="L 限位档位"
            value={low}
            min={LIMIT_MIN}
            max={LIMIT_MAX}
            step={LIMIT_STEP}
            onChange={(n) => set("lowLimit", n, LIMIT_MIN, LIMIT_MAX)}
          />
        </Control>

        <Control
          label="微调旋钮（线管有效长度）"
          readout={
            <span
              className="bh-tuner-ctrl__readout bh-dt-readout"
              data-state={stateOf("chain_drop_out", "spoke_strike")}
            >
              线管 {signed(housingMm, 1)} mm
            </span>
          }
          hint="旋出= 线管变长 = 拉线收紧 = 上大飞轮；旋入= 线管变短 = 拉线放松 = 下小飞轮。上紧下松。"
        >
          <Dial
            label="微调旋钮"
            inLabel="旋入 · 变松"
            outLabel="旋出 · 变紧"
            onIn={() => set("barrelTurns", barrel - BARREL_STEP, BARREL_RANGE[0], BARREL_RANGE[1])}
            onOut={() => set("barrelTurns", barrel + BARREL_STEP, BARREL_RANGE[0], BARREL_RANGE[1])}
          />
          <Range
            label="微调旋钮圈数"
            value={barrel}
            min={BARREL_RANGE[0]}
            max={BARREL_RANGE[1]}
            step={BARREL_STEP}
            onChange={(n) => set("barrelTurns", n, BARREL_RANGE[0], BARREL_RANGE[1])}
          />
          <p className="bh-dt-trend" data-trend={barrel > 0 ? "up" : barrel < 0 ? "down" : "flat"}>
            {barrel > 0
              ? "▲ 拉线收紧 · 上大飞轮"
              : barrel < 0
                ? "▼ 拉线放松 · 下小飞轮"
                : "■ 中立 · 线管为原长"}
          </p>
        </Control>

        <Control
          label="B 张力螺钉（导轮 ↔ 最大飞轮齿尖）"
          readout={
            <span
              className="bh-tuner-ctrl__readout bh-dt-readout"
              data-state={gapState}
            >
              B 间距 {gap.toFixed(1)} mm
            </span>
          }
          hint="锁入把后拨本体推离吊耳凸台，间隙增大；旋出间隙减小。绿色仅作模拟，车型标准请查对应说明。"
        >
          <div
            className="bh-tuner-gauge bh-dt-gauge"
            role="img"
            aria-label={`B 间距 ${gap.toFixed(1)} 毫米，${GAP_BAND}`}
          >
            <span
              className="bh-tuner-gauge__band bh-tuner-gauge__band--danger"
              style={{ left: "0%", width: `${pct(B_GAP_GREEN[0])}%` }}
            />
            <span
              className="bh-tuner-gauge__band"
              style={{
                left: `${pct(B_GAP_GREEN[0])}%`,
                width: `${pct(B_GAP_GREEN[1]) - pct(B_GAP_GREEN[0])}%`,
              }}
            />
            <span
              className="bh-tuner-gauge__band bh-tuner-gauge__band--danger"
              style={{
                left: `${pct(B_GAP_GREEN[1])}%`,
                width: `${100 - pct(B_GAP_GREEN[1])}%`,
              }}
            />
            <span
              className="bh-tuner-gauge__marker"
              style={{ left: `${pct(gap)}%` }}
            />
          </div>
          <span className="bh-tuner-gauge__scale bh-dt-scale">
            {B_GAP_RANGE[0]} mm · {GAP_BAND} · {B_GAP_RANGE[1]} mm
          </span>
          <Dial
            label="B 张力螺钉"
            inLabel="锁入 · 间隙增大"
            outLabel="旋出 · 间隙减小"
            onIn={() => set("bGapMm", (params.bGapMm ?? 9) + GAP_STEP, B_GAP_RANGE[0], B_GAP_RANGE[1])}
            onOut={() => set("bGapMm", (params.bGapMm ?? 9) - GAP_STEP, B_GAP_RANGE[0], B_GAP_RANGE[1])}
          />
          <Range
            label="B 间距"
            value={params.bGapMm ?? 9}
            min={B_GAP_RANGE[0]}
            max={B_GAP_RANGE[1]}
            step={GAP_STEP}
            onChange={(n) => set("bGapMm", n, B_GAP_RANGE[0], B_GAP_RANGE[1])}
          />
          {modelLimit && <p className="bh-dt-note">{modelLimit.messageZh}</p>}
        </Control>

        <Control
          label="线头锁紧"
          readout={
            <span
              className="bh-tuner-ctrl__readout bh-dt-readout"
              data-state={stateOf("wind_shifter", "wind_warn", "cable_unclamped")}
            >
              {clamped ? "已锁紧" : "未锁紧"}
            </span>
          }
          hint="线头未在后拨夹线座锁紧时，拉线只会空滑：导轮停在 H 限位不动，指拨按得越多，线芯越容易卷进指拨。"
        >
          <div className="bh-dt-actions">
            <button
              type="button"
              className="bh-touch"
              aria-pressed={clamped}
              onClick={() => onChange("cableClamped", clamped ? 0 : 1)}
            >
              {clamped ? "松开夹线座" : "锁紧夹线座"}
            </button>
            <button
              type="button"
              className="bh-touch"
              disabled={clamped}
              onClick={() => set("shiftInput", presses + 1, PRESS_RANGE[0], PRESS_RANGE[1])}
            >
              按动指拨（{presses} 次）
            </button>
          </div>
          <button
            type="button"
            className="bh-touch bh-dt-rewire"
            disabled={presses <= 0}
            onClick={() => onChange("shiftInput", 0)}
          >
            重新走线 · 清零按动次数
          </button>
        </Control>
      </div>
    </div>
  );
}

export const drivetrainTunerModule: SimulatorModule<"drivetrain_shift"> = {
  bench: drivetrainTunerBench,
  Hud: DrivetrainTunerHud,
};

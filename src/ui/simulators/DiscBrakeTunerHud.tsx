import { useEffect } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";
import type { Vec3 } from "../../data/schema";
import {
  ALIGNMENT_METHODS,
  BRAKE_TYPES,
  DISC_BRAKE_DEFAULTS,
  discBrakeBench,
  discBrakeParam,
  solveDiscBrake,
  type DiscBrakeParam,
  type DiscBrakeSolution,
} from "../../engine/simulators/discBrakeTuner";
import type { L2Params, SimulationState } from "../../engine/subsystems/types";
import { patch, useView } from "../../state";
import type { SimulatorModule } from "../contracts";
import "../../styles/sim-discbrake.css";

export interface DiscBrakeTunerHudProps {
  params: L2Params;
  onChange: (key: DiscBrakeParam, value: number) => void;
  state: SimulationState;
}

const RUB_LIMIT_MM = 0.05;
const GAP_MAX_MM = 0.8;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const mm = (v: number) => `${v.toFixed(2)} mm`;
const pct = (v: number) => `${Math.round(clamp(v, 0, 1) * 100)}%`;

/** 读数越界态必须同时给文字说明：提示文字随状态改写。 */
function gapState(value: number): "danger" | "warn" | undefined {
  if (value <= 0) return "danger";
  if (value <= RUB_LIMIT_MM || value > GAP_MAX_MM) return "warn";
  return undefined;
}

function Gauge({
  value,
  max,
  danger,
}: {
  value: number;
  max: number;
  danger?: number;
}) {
  const at = (v: number) => `${clamp(v / max, 0, 1) * 100}%`;
  return (
    <div className="bh-tuner-gauge">
      {danger !== undefined && (
        <span
          className="bh-tuner-gauge__band bh-tuner-gauge__band--danger"
          style={{ left: 0, width: at(danger) }}
        />
      )}
      <span className="bh-tuner-gauge__marker" style={{ left: at(value) }} />
    </div>
  );
}

function Segmented({
  label,
  hint,
  options,
  value,
  onPick,
}: {
  label: string;
  hint: string;
  options: readonly { value: number; label: string }[];
  value: number;
  onPick: (value: number) => void;
}) {
  return (
    <div className="bh-tuner-ctrl sim-discbrake__row">
      <div className="bh-tuner-ctrl__label">
        {label}
        <span className="bh-tuner-ctrl__hint">{hint}</span>
      </div>
      <div className="sim-discbrake__group" role="group" aria-label={label}>
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            className="bh-capsule"
            aria-pressed={option.value === value}
            onClick={() => onPick(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
      <span className="bh-tuner-ctrl__readout" />
    </div>
  );
}

function SliderRow({
  label,
  hint,
  value,
  min,
  max,
  step,
  readout,
  state,
  onChange,
}: {
  label: string;
  hint: string;
  value: number;
  min: number;
  max: number;
  step: number;
  readout: string;
  state?: "warn" | "danger";
  onChange: (value: number) => void;
}) {
  return (
    <label className="bh-tuner-ctrl sim-discbrake__row">
      <span className="bh-tuner-ctrl__label">
        {label}
        <span className="bh-tuner-ctrl__hint">{hint}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(+e.target.value)}
      />
      <output className="bh-tuner-ctrl__readout" data-state={state}>
        {readout}
      </output>
    </label>
  );
}

/** 旋钮类控件：方向必须显式标注，旋入 / 旋出各给一个步进按钮。 */
function DialRow({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint: string;
  value: number;
  onChange: (value: number) => void;
}) {
  const step = (delta: number) => onChange(clamp(value + delta, -1, 2));
  return (
    <div className="bh-tuner-ctrl sim-discbrake__row">
      <div className="bh-tuner-ctrl__label">
        {label}
        <span className="bh-tuner-ctrl__hint">{hint}</span>
      </div>
      <div className="bh-tuner-dial">
        <button
          type="button"
          className="bh-btn bh-btn--sm bh-tuner-dial__dir"
          data-dir="in"
          onClick={() => step(0.25)}
        >
          旋入
        </button>
        <input
          type="range"
          aria-label={label}
          min={-1}
          max={2}
          step={0.25}
          value={value}
          onChange={(e) => onChange(+e.target.value)}
        />
        <button
          type="button"
          className="bh-btn bh-btn--sm bh-tuner-dial__dir"
          data-dir="out"
          onClick={() => step(-0.25)}
        >
          旋出
        </button>
      </div>
      <output className="bh-tuner-ctrl__readout">
        {value > 0 ? `+${value.toFixed(2)}` : value.toFixed(2)} 圈
      </output>
    </div>
  );
}

function SwitchRow({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  onChange: (value: number) => void;
}) {
  return (
    <div className="bh-tuner-ctrl sim-discbrake__row">
      <div className="bh-tuner-ctrl__label">
        {label}
        <span className="bh-tuner-ctrl__hint">{hint}</span>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        className="bh-switch sim-discbrake__switch"
        onClick={() => onChange(checked ? 0 : 1)}
      >
        <span className="bh-switch__track">
          <span className="bh-switch__thumb" />
        </span>
        {checked ? "已打开" : "已关闭"}
      </button>
      <span className="bh-tuner-ctrl__readout" />
    </div>
  );
}

interface StepItem {
  title: string;
  hint: string;
  done: boolean;
  manual?: boolean;
}

function Steps({ title, items }: { title: string; items: StepItem[] }) {
  const current = items.findIndex((item) => !item.done);
  return (
    <div className="bh-tuner-steps">
      <p className="bh-tuner__subtitle">{title}</p>
      <ol className="bh-tuner-steps__list">
        {items.map((item, index) => (
          <li
            key={item.title}
            className="bh-tuner-steps__item"
            data-state={
              item.done ? "done" : index === current ? "current" : "todo"
            }
          >
            <span className="bh-num">{index + 1}</span>
            <span className="sim-discbrake__step">
              {item.title}
              <small className="bh-tuner-ctrl__hint">{item.hint}</small>
            </span>
            {item.manual && <em className="sim-discbrake__manual">实操</em>}
          </li>
        ))}
      </ol>
    </div>
  );
}

const PRO_BOUNDARY = new Set(["open_circuit", "rotor_removed"]);

const WARNING_TITLES: Record<string, string> = {
  rotor_removed: "碟片已拔除",
  piston_over_travel: "活塞过行程贴死",
  pad_collision: "来令片相撞",
  lockring_loose: "三槽对齐风险",
  cable_slip: "刹车线滑脱",
  open_circuit: "注油口未封闭",
  open_circuit_air: "油路进气",
  pad_rub_inner: "内侧蹭碟",
  pad_rub_outer: "外侧蹭碟",
  pad_preload_inner: "内侧来令片压紧",
  pad_preload_outer: "外侧来令片压紧",
  gap_too_large: "间隙过大",
  lever_travel_long: "闸程过长",
  caliper_off_center: "卡钳未居中",
};

function alertVariant(warning: DiscBrakeSolution["warnings"][number]) {
  if (warning.stop) return "bh-alert--danger";
  if (PRO_BOUNDARY.has(warning.code)) return "bh-alert--pro";
  return "bh-alert--carbon";
}

function methodSteps(
  s: DiscBrakeSolution,
  backlight: boolean,
  offsetLoose: boolean,
  travel: number,
): StepItem[] {
  const equal = Math.abs(s.gapInnerMm - s.gapOuterMm) < 0.02;
  if (backlight)
    return [
      {
        title: "松开两颗 PM 螺栓",
        hint: "卡钳可横向滑动后，才能微调居中。",
        done: offsetLoose,
      },
      {
        title: "在卡钳后方放白屏光源",
        hint: "本工位自动点亮手机白屏；透过卡钳窗口看两侧缝隙透出的光带。",
        done: true,
      },
      {
        title: "微调卡钳，直到两侧光带等宽",
        hint: `当前内侧 ${mm(s.gapInnerMm)} / 外侧 ${mm(s.gapOuterMm)}。`,
        done: equal,
      },
      {
        title: "按扭矩交替锁紧两颗 PM 螺栓",
        hint: "把偏移归零后锁紧；若光带仍不等宽，用微调旋钮修正固定片。",
        done: !offsetLoose && equal,
      },
    ];
  return [
    {
      title: "松开两颗 PM 螺栓",
      hint: "松开后卡钳才能被来令片带正。",
      done: offsetLoose,
    },
    {
      title: "捏紧刹把，让来令片夹住碟片",
      hint: "两侧来令片夹紧碟片时，卡钳会自动居中。",
      done: travel >= 0.9 && s.clamped,
    },
    {
      title: "保持捏紧，按扭矩交替锁紧 PM 螺栓",
      hint: "锁紧后再松开刹把，卡钳应停在居中位置。",
      done: !offsetLoose && travel >= 0.9,
    },
    {
      title: "松开刹把复测",
      hint: `两侧静态间隙：内侧 ${mm(s.gapInnerMm)} / 外侧 ${mm(s.gapOuterMm)}。`,
      done: !offsetLoose && equal && travel < 0.05,
    },
  ];
}

function singleArmSteps(s: DiscBrakeSolution, turns: number): StepItem[] {
  return [
    {
      title: "把刹车线固定到摆臂下端的锚固螺栓",
      hint: "本工位已按规范预设固线；实际作业先确认线头无滑脱。",
      done: true,
      manual: true,
    },
    {
      title: "旋进内侧微调旋钮，直到固定片轻触碟片",
      hint: `定出闸程；当前 ${turns > 0 ? `+${turns.toFixed(2)}` : turns.toFixed(2)} 圈，内侧间隙 ${mm(s.gapInnerMm)}。`,
      done: s.baseInnerMm <= 0.1 && s.baseInnerMm >= 0,
    },
    {
      title: "再旋进 1/4–1/2 圈，把来令片压紧在碟片上",
      hint: `压紧后才能锁片固定螺栓；当前过压 ${mm(Math.max(0, -s.baseInnerMm))}。`,
      done: s.baseInnerMm < 0,
    },
    {
      title: "保持压紧，锁紧片固定螺栓",
      hint: "锁紧动作以实操为准；本工位无对应参数，锁紧后固定片位置即被锁定。",
      done: false,
      manual: true,
    },
    {
      title: "把内侧微调旋钮旋出相同圈数",
      hint: `旋出后固定侧留出间隙；当前内侧间隙 ${mm(s.gapInnerMm)}。`,
      done: s.baseInnerMm > 0.05 && s.baseInnerMm <= 0.2,
    },
  ];
}

const TYPE_NOTES = [
  "双活塞对置：两侧活塞同步夹紧，碟片不会被推弯。",
  "单边线碟：外侧来令片把碟片推向内侧固定片，碟片会向内侧挠曲。",
  "双边线碟：两侧摆臂同步夹紧；两侧间隙不等时碟片仍会被推弯。",
  "线拉油碟：线臂驱动集成油压本体，臂侧活塞推外侧来令片，内侧为固定片。",
];

export function DiscBrakeTunerHud({
  params,
  onChange,
  state,
}: DiscBrakeTunerHudProps) {
  const s = solveDiscBrake(params);
  const preset = useView((view) => view.l2ParamsPreset);
  const backlight = discBrakeParam(params, "alignmentMethod") === 1;
  const travel = discBrakeParam(params, "leverTravel");
  const turns = discBrakeParam(params, "fixedPadTurns");
  const movingTurns = discBrakeParam(params, "movingPadTurns");
  const offsetLoose = Math.abs(s.offsetMm) >= 0.02;
  const typeInfo = BRAKE_TYPES[s.brakeType];
  const warning = state.warnings[0] ?? s.warnings[0];
  const centered = !offsetLoose && Math.abs(s.gapInnerMm - s.gapOuterMm) < 0.02;

  // 背光法要顺着碟片切向看卡钳窗口（视线穿过窗口后正好落在手机白屏上），
  // 锁紧环异常要看刹把；其余情况回到工位默认机位。机位距离不小于 OrbitControls 的 minDistance。
  useEffect(() => {
    const view: { position: Vec3; target: Vec3 } | null = s.lockringLoose
      ? { position: [1.45, 0.68, 0.55], target: [0.98, 0.5, 0] }
      : backlight
        ? { position: [0.72, 0.5, 0], target: [0, 0.46, 0] }
        : null;
    patch({
      cameraPreset: view ?? undefined,
      focus: useView.getState().focus + 1,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backlight, s.lockringLoose]);

  const portLabel = s.hydraulic ? "注油口开放" : "刹把锁紧环未贴紧";
  const portHint = s.hydraulic
    ? "油路与大气相通；倒置或捏刹把会把空气吸进主缸。"
    : "锁紧环未贴紧刹把本体时三槽对齐，刹车线可在负载下滑脱。";

  return (
    <section className="bh-tuner" aria-label="碟刹调碟与闸程调校台">
      <header className="bh-tuner__head">
        <h2 className="bh-tuner__title">碟刹调碟与闸程</h2>
        <p className="bh-tuner__subtitle">
          {typeInfo.label} · {ALIGNMENT_METHODS[backlight ? 1 : 0].label}
        </p>
        <button
          type="button"
          className="bh-btn bh-btn--ghost bh-btn--sm sim-discbrake__reset"
          onClick={() =>
            (Object.keys(DISC_BRAKE_DEFAULTS) as DiscBrakeParam[]).forEach(
              (key) => onChange(key, DISC_BRAKE_DEFAULTS[key]),
            )
          }
        >
          <RotateCcw />
          复位
        </button>
      </header>

      <div className="bh-tuner__body">
        {preset && (
          <p className="bh-tuner-preset">
            参数由指南步骤接管：当前读数来自联播步骤，仍可手动微调。
          </p>
        )}

        <div
          className={`bh-alert bh-tuner-alert ${warning ? alertVariant(warning) : ""}`}
          data-visible={warning ? "true" : "false"}
          role={warning ? "alert" : undefined}
        >
          <AlertTriangle className="bh-alert__icon" />
          <div>
            <strong className="bh-alert__title">
              {warning ? (WARNING_TITLES[warning.code] ?? warning.code) : "无违规提示"}
            </strong>
            {warning?.messageZh}
          </div>
        </div>

        <Segmented
          label="碟刹制式"
          hint="切换后活塞 / 摆臂与碟片受力方式随之改变。"
          options={BRAKE_TYPES}
          value={s.brakeType}
          onPick={(value) => onChange("brakeType", value)}
        />
        <p className="bh-tuner-ctrl__hint">{TYPE_NOTES[s.brakeType]}</p>

        <Segmented
          label="调碟方法"
          hint="标准法靠捏紧自动居中；背光法靠两侧光带等宽。"
          options={ALIGNMENT_METHODS}
          value={backlight ? 1 : 0}
          onPick={(value) => onChange("alignmentMethod", value)}
        />

        <SliderRow
          label="卡钳横向偏移"
          hint={
            offsetLoose
              ? "PM 螺栓松开态：正值 = 卡钳偏向外侧。"
              : "已回到居中位：PM 螺栓视为已锁紧。"
          }
          value={s.offsetMm}
          min={-0.6}
          max={0.6}
          step={0.05}
          readout={`${s.offsetMm > 0 ? "+" : ""}${s.offsetMm.toFixed(2)} mm`}
          onChange={(value) => onChange("caliperOffset", value)}
        />

        <SliderRow
          label="刹把行程"
          hint={
            s.clamped
              ? "两侧来令片已夹住碟片。"
              : s.contact
                ? "单侧已接触碟片，另一侧仍有间隙。"
                : "未接触碟片。"
          }
          value={travel}
          min={0}
          max={1}
          step={0.01}
          readout={pct(travel)}
          onChange={(value) => onChange("leverTravel", value)}
        />

        {s.cable && !s.hydraulic && (
          <DialRow
            label="内侧微调旋钮"
            hint="↺ 旋入把固定片推向碟片，↻ 旋出留出间隙。"
            value={turns}
            onChange={(value) => onChange("fixedPadTurns", value)}
          />
        )}
        {s.dualArm && (
          <DialRow
            label="外侧微调旋钮"
            hint="↺ 旋入把外侧片推向碟片，↻ 旋出留出间隙。"
            value={movingTurns}
            onChange={(value) => onChange("movingPadTurns", value)}
          />
        )}

        <SwitchRow
          label="碟片在位"
          hint="拔除碟片后空捏刹把会触发过行程演示。"
          checked={s.rotorInstalled}
          onChange={(value) => onChange("rotorInstalled", value)}
        />
        <SwitchRow
          label={portLabel}
          hint={portHint}
          checked={s.portOpen}
          onChange={(value) => onChange("bleedPortOpen", value)}
        />
        <SwitchRow
          label="车身倒置"
          hint={
            s.hydraulic
              ? s.portOpen
                ? "注油口开放时倒置，空气会被吸入油路。"
                : "油壶靠隔膜补偿，不与大气相通；仅在注油口开放或隔膜破损时倒置才会进气。"
              : "线碟没有油路，倒置不会进气，但会改变线管走向。"
          }
          checked={s.inverted}
          onChange={(value) => onChange("inverted", value)}
        />

        <div className="bh-tuner-ctrl sim-discbrake__row">
          <div className="bh-tuner-ctrl__label">
            内侧静态间隙
            <span className="bh-tuner-ctrl__hint">
              {s.baseInnerMm < 0
                ? `旋钮把来令片压紧在碟片上（过压 ${mm(-s.baseInnerMm)}）`
                : s.gapInnerMm <= RUB_LIMIT_MM
                  ? "间隙过小：持续蹭碟"
                  : s.gapInnerMm > GAP_MAX_MM
                    ? "间隙过大：闸程过长"
                    : "来令片与碟片之间，未捏刹把"}
            </span>
          </div>
          <div className="sim-discbrake__gauge">
            <Gauge value={s.gapInnerMm} max={GAP_MAX_MM} danger={RUB_LIMIT_MM} />
            <div className="bh-tuner-gauge__scale">
              <span>0</span>
              <span>{mm(GAP_MAX_MM)}</span>
            </div>
          </div>
          <output
            className="bh-tuner-ctrl__readout"
            data-state={gapState(s.gapInnerMm)}
          >
            {mm(s.gapInnerMm)}
          </output>
        </div>

        <div className="bh-tuner-ctrl sim-discbrake__row">
          <div className="bh-tuner-ctrl__label">
            外侧静态间隙
            <span className="bh-tuner-ctrl__hint">
              {s.baseOuterMm < 0
                ? `旋钮把来令片压紧在碟片上（过压 ${mm(-s.baseOuterMm)}）`
                : s.gapOuterMm <= RUB_LIMIT_MM
                  ? "间隙过小：持续蹭碟"
                  : s.gapOuterMm > GAP_MAX_MM
                    ? "间隙过大：闸程过长"
                    : "来令片与碟片之间，未捏刹把"}
            </span>
          </div>
          <div className="sim-discbrake__gauge">
            <Gauge value={s.gapOuterMm} max={GAP_MAX_MM} danger={RUB_LIMIT_MM} />
            <div className="bh-tuner-gauge__scale">
              <span>0</span>
              <span>{mm(GAP_MAX_MM)}</span>
            </div>
          </div>
          <output
            className="bh-tuner-ctrl__readout"
            data-state={gapState(s.gapOuterMm)}
          >
            {mm(s.gapOuterMm)}
          </output>
        </div>

        <div className="bh-tuner-ctrl sim-discbrake__row">
          <div className="bh-tuner-ctrl__label">
            碟片位移
            <span className="bh-tuner-ctrl__hint">
              {Math.abs(s.rotorShiftMm) < 0.005
                ? "碟片未被推弯"
                : s.rotorShiftMm < 0
                  ? "碟片被外侧来令片推向内侧"
                  : "碟片被内侧来令片推向外侧"}
            </span>
          </div>
          <Gauge
            value={Math.abs(s.rotorShiftMm)}
            max={0.6}
            danger={0}
          />
          <output className="bh-tuner-ctrl__readout">
            {mm(Math.abs(s.rotorShiftMm))}
          </output>
        </div>

        <div className="bh-tuner-ctrl sim-discbrake__row">
          <div className="bh-tuner-ctrl__label">
            闸程
            <span className="bh-tuner-ctrl__hint">
              首次接触 {pct(s.leverToContact)} · 完全夹紧 {pct(s.leverToClamp)}
            </span>
          </div>
          <div className="sim-discbrake__gauge">
            <Gauge value={travel} max={1} danger={0} />
            <div className="bh-tuner-gauge__scale">
              <span>0</span>
              <span>100%</span>
            </div>
          </div>
          <output className="bh-tuner-ctrl__readout">{pct(s.leverToClamp)}</output>
        </div>

        <div className="bh-tuner-ctrl sim-discbrake__row">
          <div className="bh-tuner-ctrl__label">
            调校状态
            <span className="bh-tuner-ctrl__hint">
              {centered
                ? "卡钳居中、两侧间隙一致"
                : "卡钳未居中或两侧间隙不一致"}
            </span>
          </div>
          <div className="sim-discbrake__group">
            <span className="bh-capsule" aria-pressed={centered}>
              {centered ? "已居中" : "未居中"}
            </span>
          </div>
          <span className="bh-tuner-ctrl__readout" />
        </div>

        <Steps
          title={backlight ? "瞎眼背光调碟法" : "标准调碟法"}
          items={methodSteps(s, backlight, offsetLoose, travel)}
        />
        {s.brakeType === 1 && (
          <Steps
            title="单边线碟专属流程"
            items={singleArmSteps(s, turns)}
          />
        )}
      </div>
    </section>
  );
}

/** S4-A 直接挂载：bench + Hud 组成一个 SimulatorModule。 */
export const discBrakeSimulator: SimulatorModule<"hydraulic_disc"> = {
  bench: discBrakeBench,
  Hud: DiscBrakeTunerHud,
};

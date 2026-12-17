import { AlertTriangle } from "lucide-react";
import {
  ALIGNMENT_METHODS,
  BRAKE_TYPES,
  discBrakeBench,
  discBrakeParam,
  solveDiscBrake,
  type DiscBrakeParam,
  type DiscBrakeSolution,
} from "../../engine/simulators/discBrakeTuner";
import type { L2Params, SimulationState } from "../../engine/subsystems/types";
import { patch, useView } from "../../state";
import type { SimulatorModule } from "../contracts";
import "../../styles/sim-controls.css";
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
  options,
  value,
  onPick,
}: {
  label: string;
  options: readonly { value: number; label: string }[];
  value: number;
  onPick: (value: number) => void;
}) {
  return (
    <div className="sim-discbrake__group" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onPick(option.value)}
        >
          {option.label}
        </button>
      ))}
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
    <label className="bh-tuner-ctrl">
      <span className="bh-tuner-ctrl__label">
        {label}
        <span className="bh-tuner-ctrl__hint">{hint}</span>
      </span>
      <input
        type="range"
        aria-label={label}
        aria-valuetext={readout}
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
    <div className="bh-tuner-ctrl">
      <div className="bh-tuner-ctrl__label">
        {label}
        <span className="bh-tuner-ctrl__hint">{hint}</span>
      </div>
      <div className="bh-tuner-dial">
        <button
          type="button"
          className="bh-btn bh-btn--sm bh-tuner-dial__dir"
          aria-label={`${label}旋入四分之一圈`}
          disabled={value >= 2}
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
          aria-label={`${label}旋出四分之一圈`}
          disabled={value <= -1}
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
    <div className="sim-discbrake__switch-row">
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
  const warning = state.warnings.find((w) => w.stop) ?? state.warnings[0] ?? s.warnings[0];
  const centered = !offsetLoose && Math.abs(s.gapInnerMm - s.gapOuterMm) < 0.02;

  // Only a user-requested method or hardware change may reframe this bench.
  // Opening the desk, a guide transition or dragging a part retains its own view.
  function choose(key: "alignmentMethod" | "bleedPortOpen" | "brakeType", value: number) {
    const next = { ...params, [key]: value };
    const loose = solveDiscBrake(next).lockringLoose;
    onChange(key, value);
    if (key !== "alignmentMethod" && loose === s.lockringLoose) return;
    patch({
      cameraPreset: loose
        ? { position: [1.45, 0.68, 0.55], target: [0.98, 0.5, 0] }
        : next.alignmentMethod === 1
          ? { position: [0.72, 0.5, 0], target: [0, 0.46, 0] }
          : undefined,
      focus: useView.getState().focus + 1,
    });
  }

  const portLabel = s.hydraulic ? "注油口开放" : "刹把锁紧环未贴紧";
  const portHint = s.hydraulic
    ? "开放时倒置或捏刹把会吸入空气。"
    : "三槽对齐时刹车线有滑脱风险。";

  return (
    <section className="bh-tuner bh-fine" aria-label="碟刹调碟与闸程调校台">
      <div className="bh-tuner__body">
        {preset && (
          <p className="bh-tuner-preset">
            已载入指南参数，可手动微调。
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
          options={BRAKE_TYPES}
          value={s.brakeType}
          onPick={(value) => choose("brakeType", value)}
        />

        <Segmented
          label="调碟方法"
          options={ALIGNMENT_METHODS}
          value={backlight ? 1 : 0}
          onPick={(value) => choose("alignmentMethod", value)}
        />

        <SliderRow
          label="卡钳横向偏移"
          hint={
            offsetLoose
              ? "PM 螺栓已松开，正值偏外。"
              : centered ? "已回到居中位：PM 螺栓视为已锁紧。" : "卡钳居中，两侧间隙仍不等。"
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
            !s.rotorInstalled ? "碟片已拔除，勿空捏刹把。"
              : s.clamped ? "两侧来令片已夹住碟片。"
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

        <div className="sim-discbrake__travel" role="group" aria-label="对比刹把行程">
          <button type="button" onClick={() => onChange("leverTravel", 0)}>松开</button>
          <button
            type="button"
            disabled={!s.rotorInstalled || s.portOpen || s.leverToContact >= 1}
            onClick={() => onChange("leverTravel", Math.ceil(s.leverToContact * 100) / 100)}
          >初触 {pct(Math.ceil(s.leverToContact * 100) / 100)}</button>
          <button type="button" disabled={!s.rotorInstalled || s.portOpen}
            onClick={() => onChange("leverTravel", 1)}>捏到底</button>
        </div>

        {s.cable && !s.hydraulic && (
          <DialRow
            label="内侧微调旋钮"
            hint="每次 ¼ 圈，旋入靠近碟片。"
            value={turns}
            onChange={(value) => onChange("fixedPadTurns", value)}
          />
        )}
        {s.dualArm && (
          <DialRow
            label="外侧微调旋钮"
            hint="每次 ¼ 圈，旋入靠近碟片。"
            value={movingTurns}
            onChange={(value) => onChange("movingPadTurns", value)}
          />
        )}

        <div className="sim-discbrake__measurements">
          {([["内侧", s.gapInnerMm, s.baseInnerMm], ["外侧", s.gapOuterMm, s.baseOuterMm]] as const)
            .map(([side, gap, base]) => (
              <div key={side}>
                <span>{side}静态间隙</span>
                <output className="bh-tuner-ctrl__readout" data-state={gapState(gap)}>{mm(gap)}</output>
                <Gauge value={gap} max={GAP_MAX_MM} danger={RUB_LIMIT_MM} />
                <small>{base < 0 ? `过压 ${mm(-base)}` : gap <= RUB_LIMIT_MM ? "蹭碟" : gap > GAP_MAX_MM ? "间隙过大" : "未蹭碟"}</small>
              </div>
            ))}
        </div>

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
          onChange={(value) => choose("bleedPortOpen", value)}
        />
        <SwitchRow
          label="车身倒置"
          hint={
            s.hydraulic
              ? s.portOpen
                ? "注油口开放时倒置，空气会被吸入油路。"
                : "模型中油路封闭，倒置不进气。"
              : "线碟没有油路。"
          }
          checked={s.inverted}
          onChange={(value) => onChange("inverted", value)}
        />

        <div className="bh-tuner-ctrl">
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

        <div className="bh-tuner-ctrl">
          <div className="bh-tuner-ctrl__label">
            当前行程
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
          <output className="bh-tuner-ctrl__readout">{pct(travel)}</output>
        </div>

        <details>
          <summary>调碟原理与步骤</summary>
          <p>{TYPE_NOTES[s.brakeType]}</p>
          <Steps
            title={backlight ? "背光调碟法" : "标准调碟法"}
            items={methodSteps(s, backlight, offsetLoose, travel)}
          />
          {s.brakeType === 1 && (
            <Steps title="单边线碟专属流程" items={singleArmSteps(s, turns)} />
          )}
        </details>
      </div>
    </section>
  );
}

/** S4-A 直接挂载：bench + Hud 组成一个 SimulatorModule。 */
export const discBrakeSimulator: SimulatorModule<"hydraulic_disc"> = {
  bench: discBrakeBench,
  Hud: DiscBrakeTunerHud,
};

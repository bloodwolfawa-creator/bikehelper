/**
 * S3-A3 碗组预压与晃/涩调校台 HUD。
 *
 * 结构与语义色全部走 IF-V3-05：骨架用 .bh-tuner*，警示块复用 V2 的四种
 * .bh-alert 变体，本文件只补碗组专属的排版类，颜色一律取 token。
 */
import { useView } from "../../state";
import {
  HEADSET_PARAM_INITIALS,
  HEADSET_STACK_OPTIONS,
  borrowSteps,
  headsetSteps,
  headsetTunerBench,
  type HeadsetStep,
} from "../../engine/simulators/headsetTuner";
import type {
  L2Params,
  SimulationState,
} from "../../engine/subsystems/types";
import type { SimulatorModule, SimulatorParam } from "../contracts";
import "../../styles/sim-headset.css";

type ParamKey = SimulatorParam<"headset_threadless">;
type Warning = SimulationState["warnings"][number];

const WARNING_TITLES: Record<string, string> = {
  "headset.stem_clamped_preload": "严禁硬拧 · 花芯滑脱",
  "headset.cap_bottomed": "顶盖顶死舵管",
  "headset.carbon_plug": "碳纤维舵管",
  "headset.borrow_emergency": "借垫圈应急边界",
  "headset.play": "仍有旷量",
  "headset.binding": "预压过紧",
  "headset.uneven_clamp": "两侧夹紧不均",
  "headset.misaligned": "车把未对正",
};
const WARNING_VARIANTS: Record<string, string> = {
  "headset.stem_clamped_preload": "bh-alert--danger",
  "headset.cap_bottomed": "bh-alert--danger",
  "headset.carbon_plug": "bh-alert--carbon",
  "headset.borrow_emergency": "bh-alert--pro",
};
const CARBON = "headset.carbon_plug";

/**
 * 警示条固定两格，避免出现 / 消失时 HUD 重排。违规时第二格固定给碳纤维舵管
 * 提示——硬拧警告必须同时带上这条。
 */
function pickAlerts(warnings: readonly Warning[]): (Warning | undefined)[] {
  const carbon = warnings.find((w) => w.code === CARBON);
  const rest = warnings.filter((w) => w.code !== CARBON);
  const primary = rest.find((w) => w.stop) ?? rest[0];
  return [primary, carbon ?? rest.find((w) => w !== primary)];
}

const pct = (n: number | undefined) => `${Math.round(n ?? 0)}%`;
const mm = (n: number | undefined, digits = 1) => `${(n ?? 0).toFixed(digits)} mm`;

function StepList({ steps }: { steps: HeadsetStep[] }) {
  return (
    <ol className="bh-tuner-steps__list">
      {steps.map((s) => (
        <li
          key={s.key}
          className="bh-tuner-steps__item bh-headset-step"
          data-state={s.state}
        >
          <span className="bh-headset-step__text">
            {s.titleZh}
            <small className="bh-tuner-ctrl__hint">{s.hintZh}</small>
          </span>
        </li>
      ))}
    </ol>
  );
}

export function HeadsetTunerHud({
  params,
  onChange,
  state,
}: {
  params: L2Params;
  onChange: (key: ParamKey, value: number) => void;
  state: SimulationState;
}) {
  const preset = useView((s) => s.l2ParamsPreset);
  const r = state.readings;
  const left = params.stemClampLeft ?? HEADSET_PARAM_INITIALS.stemClampLeft;
  const right = params.stemClampRight ?? HEADSET_PARAM_INITIALS.stemClampRight;
  const preload = params.topCapPreload ?? HEADSET_PARAM_INITIALS.topCapPreload;
  const stackMm =
    params.spacerHeightMm ?? HEADSET_PARAM_INITIALS.spacerHeightMm;
  const rock = (params.rockTest ?? 0) > 0.5;
  const steer = (params.steerTest ?? 0) > 0.5;
  const alerts = pickAlerts(state.warnings);
  const steps = headsetSteps(r);
  const borrow = borrowSteps(r);
  const violation = r.violation === 1;
  const inBand = r.forcePct >= 30 && r.forcePct <= 70;
  const preloadState = violation
    ? "danger"
    : inBand
      ? undefined
      : "warn";
  // 按显示值判色：浮点误差会让正好 3.0 mm 的余量被算成 < 3 而误报黄色。
  const gap = Math.round((r.gapMm ?? 0) * 10) / 10;
  const gapState = gap < 1 ? "danger" : gap < 3 ? "warn" : undefined;

  /** 交替锁紧：永远先推进进度落后的一颗。 */
  const alternate = () => {
    if (left <= right)
      onChange("stemClampLeft", Math.min(1, left + 0.25));
    else onChange("stemClampRight", Math.min(1, right + 0.25));
  };

  return (
    <section className="bh-tuner bh-headset" aria-label="碗组预压与晃/涩调校台">
      <header className="bh-tuner__head">
        <h2 className="bh-tuner__title">碗组预压与晃/涩调校台</h2>
        <span className="bh-tuner__subtitle">IS 集成座圈 · 预压与把立载荷分离</span>
      </header>

      {preset && (
        <p className="bh-tuner-preset">
          参数由指南步骤接管：当前步骤已把预压与把立状态写进调校台。
        </p>
      )}

      {[0, 1].map((i) => {
        const w = alerts[i];
        return (
          <div
            key={i}
            className={`bh-alert bh-tuner-alert ${w ? (WARNING_VARIANTS[w.code] ?? "") : ""}`}
            data-visible={w ? "true" : "false"}
            role={w?.stop ? "alert" : undefined}
            aria-hidden={w ? undefined : true}
          >
            <div>
              <span className="bh-alert__title">
                {w ? (WARNING_TITLES[w.code] ?? w.code) : ""}
              </span>
              {w?.messageZh ?? ""}
            </div>
          </div>
        );
      })}

      <div className="bh-tuner-steps">
        <StepList steps={steps} />
      </div>

      <div className="bh-tuner__body">
        <div className="bh-tuner-ctrl">
          <label className="bh-tuner-ctrl__label" htmlFor="bh-headset-clamp-left">
            把立夹紧螺栓 ①
            <span className="bh-tuner-ctrl__hint">
              预压前必须松开；调完后与 ② 交替分次锁紧
            </span>
          </label>
          <input
            id="bh-headset-clamp-left"
            type="range"
            min={0}
            max={100}
            step={5}
            value={Math.round(left * 100)}
            onChange={(e) => onChange("stemClampLeft", Number(e.target.value) / 100)}
          />
          <output className="bh-tuner-ctrl__readout">{pct(left * 100)}</output>
        </div>

        <div className="bh-tuner-ctrl">
          <label className="bh-tuner-ctrl__label" htmlFor="bh-headset-clamp-right">
            把立夹紧螺栓 ②
            <span className="bh-tuner-ctrl__hint">
              预压前必须松开；调完后与 ① 交替分次锁紧
            </span>
          </label>
          <input
            id="bh-headset-clamp-right"
            type="range"
            min={0}
            max={100}
            step={5}
            value={Math.round(right * 100)}
            onChange={(e) => onChange("stemClampRight", Number(e.target.value) / 100)}
          />
          <output className="bh-tuner-ctrl__readout">{pct(right * 100)}</output>
        </div>

        <div className="bh-tuner-ctrl">
          <label className="bh-tuner-ctrl__label" htmlFor="bh-headset-preload">
            花芯预压螺栓
            <span className="bh-tuner-ctrl__hint">
              0–30% 旷量晃动 · 30–70% 顺滑无晃 · 70–100% 过紧发涩
            </span>
          </label>
          <div className="bh-headset-preload">
            <input
              id="bh-headset-preload"
              type="range"
              min={0}
              max={100}
              step={1}
              value={Math.round(preload * 100)}
              onChange={(e) =>
                onChange("topCapPreload", Number(e.target.value) / 100)
              }
            />
            <div
              className="bh-tuner-gauge"
              role="img"
              aria-label={`预压 ${Math.round(preload * 100)}%，顺滑区 30–70%`}
            >
              <span
                className="bh-tuner-gauge__band bh-tuner-gauge__band--danger"
                style={{ left: "0%", width: "30%" }}
              />
              <span
                className="bh-tuner-gauge__band"
                style={{ left: "30%", width: "40%" }}
              />
              <span
                className="bh-tuner-gauge__band bh-tuner-gauge__band--danger"
                style={{ left: "70%", width: "30%" }}
              />
              <span
                className="bh-tuner-gauge__marker"
                style={{ left: `${preload * 100}%` }}
              />
            </div>
            <div className="bh-headset-scale" aria-hidden="true">
              <span style={{ left: "0%" }}>0</span>
              <span style={{ left: "30%" }}>30</span>
              <span style={{ left: "70%" }}>70</span>
              <span style={{ left: "100%" }}>100</span>
            </div>
          </div>
          <output
            className="bh-tuner-ctrl__readout"
            data-state={preloadState}
          >
            {pct(preload * 100)}
          </output>
        </div>

        <div className="bh-tuner-ctrl">
          <span className="bh-tuner-ctrl__label" id="bh-headset-stack-label">
            垫圈栈高度
            <span className="bh-tuner-ctrl__hint">
              把立或最上垫圈须高出舵管端面约 3–5 mm（Cane Creek 文中指导值）
            </span>
          </span>
          <div
            className="bh-headset-seg"
            role="group"
            aria-labelledby="bh-headset-stack-label"
          >
            {HEADSET_STACK_OPTIONS.map((o) => (
              <button
                key={o.value}
                type="button"
                className="bh-headset-seg__btn bh-touch"
                aria-pressed={stackMm === o.value}
                onClick={() => onChange("spacerHeightMm", o.value)}
              >
                {o.label}
              </button>
            ))}
          </div>
          <output className="bh-tuner-ctrl__readout">{mm(r.stackMm, 0)}</output>
        </div>

        <div className="bh-tuner-ctrl">
          <span className="bh-tuner-ctrl__label">
            晃动测试
            <span className="bh-tuner-ctrl__hint" id="bh-headset-rock-hint">
              捏紧前刹，前后推拉车把
            </span>
          </span>
          <button
            type="button"
            className="bh-headset-toggle bh-touch"
            aria-pressed={rock}
            aria-describedby="bh-headset-rock-hint"
            onClick={() => onChange("rockTest", rock ? 0 : 1)}
          >
            {rock ? "测试中 · 点击停止" : "开始晃动测试"}
          </button>
          <output
            className="bh-tuner-ctrl__readout"
            data-state={(r.playMm ?? 0) > 0.05 ? "warn" : undefined}
          >
            {mm(r.playMm, 2)}
          </output>
        </div>

        <div className="bh-tuner-ctrl">
          <span className="bh-tuner-ctrl__label">
            转向测试
            <span className="bh-tuner-ctrl__hint" id="bh-headset-steer-hint">
              左右摆动车把，看是否发涩滞顿
            </span>
          </span>
          <button
            type="button"
            className="bh-headset-toggle bh-touch"
            aria-pressed={steer}
            aria-describedby="bh-headset-steer-hint"
            onClick={() => onChange("steerTest", steer ? 0 : 1)}
          >
            {steer ? "测试中 · 点击停止" : "开始转向测试"}
          </button>
          <output
            className="bh-tuner-ctrl__readout"
            data-state={(r.bindingPct ?? 0) > 5 ? "warn" : undefined}
          >
            {pct(r.bindingPct)}
          </output>
        </div>
      </div>

      <div className="bh-headset-actions">
        <button
          type="button"
          className="bh-btn bh-touch"
          onClick={() => {
            onChange("stemClampLeft", 0);
            onChange("stemClampRight", 0);
          }}
        >
          松开双钉
        </button>
        <button type="button" className="bh-btn bh-touch" onClick={alternate}>
          交替锁紧一格
        </button>
      </div>

      <div className="bh-headset-readouts">
        <div className="bh-headset-readout">
          <span>舵管端面余量</span>
          <b data-state={gapState}>{mm(r.gapMm)}</b>
        </div>
        <div className="bh-headset-readout">
          <span>轴承压紧力</span>
          <b data-state={inBand ? undefined : "warn"}>{pct(r.forcePct)}</b>
        </div>
        <div className="bh-headset-readout">
          <span>把立夹紧</span>
          <b>{pct(r.clampPct)}</b>
        </div>
        <div className="bh-headset-readout">
          <span>花芯上移</span>
          <b data-state={violation ? "danger" : undefined}>{mm(r.slipMm)}</b>
        </div>
      </div>
      <p className="bh-headset-note">
        3D 里的旷量位移按 20 倍示意放大，读数一律是真实毫米值。
      </p>

      <section className="bh-headset-borrow" aria-label="借垫圈急救">
        <h3 className="bh-headset-borrow__title">借垫圈急救（仅应急）</h3>
        <StepList steps={borrow} />
        <p className="bh-headset-borrow__note">
          仅应急：撤走借来的垫圈后，预压载荷由把立夹紧力暂时维持；回驻地后必须补齐垫圈并重新预压。
        </p>
      </section>

      <section className="bh-headset-chain" aria-label="受力链">
        <h3 className="bh-headset-chain__title">预压与把立载荷分离</h3>
        <ul className="bh-headset-chain__list">
          <li>
            <span className="bh-headset-chain__dir">↓</span>
            预压链：顶盖 → 垫圈 / 把立 → 开口紧迫环 → 上培林 → 头管
          </li>
          <li>
            <span className="bh-headset-chain__dir">↑</span>
            反力链：花芯 → 舵管 → 前叉下档 → 下培林 → 头管
          </li>
          <li>
            <span className="bh-headset-chain__dir">↔</span>
            把立夹紧：只管转向位置与径向夹紧，不参与轴向预压
          </li>
        </ul>
      </section>
    </section>
  );
}

export const headsetSimulatorModule: SimulatorModule<"headset_threadless"> = {
  bench: headsetTunerBench,
  Hud: HeadsetTunerHud,
};

import { useEffect, useMemo, useState } from "react";
import {
  MODEL_CRANK_LENGTH_MM,
  MODEL_SADDLE_HEIGHT_MM,
} from "../../engine/overlays/fittingOverlay";
import { patch, useView } from "../../state";
import {
  APPROX_COEFFICIENT,
  LEMOND_COEFFICIENT,
  LEVER_BAND_DEG,
  fitting,
  parseNumericInput,
  type SaddleCoefficient,
} from "../../utils/calculators";
import { NumberField, ValueCard } from "./NumberField";
import { useTools } from "./toolsStore";

const TOGGLES = [
  { key: "showSaddle", labelZh: "座高尺寸线" },
  { key: "showHeel", labelZh: "脚跟参考" },
  { key: "showKops", labelZh: "KOPS 垂线" },
  { key: "showLever", labelZh: "刹把扇区" },
] as const;

/**
 * Fitting starting references. Every number here is a field-practice starting
 * point, never a universal optimum; the 3D overlay draws them on the 1:1
 * frame coordinates.
 */
export function BikeFittingRuler({fit}:{fit?:import("../../engine/overlays/fittingOverlay").CurrentFit}) {
  const showOverlay = useView((s) => s.fittingOverlay);
  const params = useTools((s) => s.fitting);
  const setFitting = useTools((s) => s.setFitting);

  const [inseam, setInseam] = useState("");
  const [coefficient, setCoefficient] = useState<SaddleCoefficient>(LEMOND_COEFFICIENT);
  const [leverAngle, setLeverAngle] = useState("");

  const outcome = useMemo(
    () =>
      fitting({
        inseamMm: parseNumericInput(inseam),
        coefficient,
        leverAngleDeg: parseNumericInput(leverAngle),
      }),
    [inseam, coefficient, leverAngle],
  );

  const inseamIssue = outcome.issues.some((issue) => issue.field === "inseamMm");
  const overlayInseam = inseamIssue ? null : parseNumericInput(inseam);

  useEffect(() => {
    setFitting({ inseamMm: overlayInseam, coefficient });
  }, [overlayInseam, coefficient, setFitting]);

  useEffect(()=>()=>patch({fittingOverlay:false}),[]);
  const invalid = outcome.status === "invalid";

  return (
    <div className="bh-tools__section">
      <h3 className="bh-tools__title">座高与刹把起始参考</h3>
      <div className="bh-calc">
        <div className="bh-calc__grid">
          <NumberField
            labelZh="内腿长"
            unitZh="mm"
            value={inseam}
            onChange={setInseam}
            issueZh={outcome.issues.find((i) => i.field === "inseamMm")?.messageZh}
            hintZh="500–1100"
          />
          <label className="bh-calc-input">
            <span className="bh-tools__label">系数</span>
            <select
              className="bh-calc-input__field"
              value={coefficient}
              onChange={(e) => setCoefficient(Number(e.target.value) as SaddleCoefficient)}
            >
              <option value={LEMOND_COEFFICIENT}>0.883（LeMond）</option>
              <option value={APPROX_COEFFICIENT}>0.88（近似起点变体）</option>
            </select>
          </label>
          <NumberField
            labelZh="刹把倾角"
            unitZh="°"
            value={leverAngle}
            onChange={setLeverAngle}
            issueZh={outcome.issues.find((i) => i.field === "leverAngleDeg")?.messageZh}
            hintZh={`可选，0–90；观察带 ${LEVER_BAND_DEG.min}–${LEVER_BAND_DEG.max}`}
          />
        </div>

        <div className="bh-calc__grid">
          <ValueCard
            labelZh="座高（当前系数）"
            value={outcome.saddleHeightMm === null ? "—" : String(outcome.saddleHeightMm)}
            unitZh="mm"
            state={invalid ? "invalid" : undefined}
            rangeZh={
              invalid
                ? outcome.issues.map((issue) => issue.messageZh).join("；")
                : `${coefficient} × 内腿长`
            }
            noteZh="沿座管方向，从五通中心量到坐垫顶面中心。"
          />
          <ValueCard
            labelZh="0.883 × 内腿长"
            value={outcome.lemondMm === null ? "—" : String(outcome.lemondMm)}
            unitZh="mm"
            noteZh="LeMond 起点值。"
          />
          <ValueCard
            labelZh="0.88 × 内腿长"
            value={outcome.approxMm === null ? "—" : String(outcome.approxMm)}
            unitZh="mm"
            noteZh="近似起点变体，不与 0.883 等价，也不更优。"
          />
          <ValueCard
            labelZh="刹把倾角"
            value={outcome.leverAngleDeg === null ? "—" : String(outcome.leverAngleDeg)}
            unitZh="°"
            state={outcome.status === "out-of-range" ? "out-of-range" : undefined}
            rangeZh={
              outcome.leverAngleDeg === null
                ? "未填写，不做判断"
                : outcome.leverInBand
                  ? `落在 ${LEVER_BAND_DEG.min}–${LEVER_BAND_DEG.max}° 候选观察带`
                  : `超出 ${LEVER_BAND_DEG.min}–${LEVER_BAND_DEG.max}° 候选观察带`
            }
            noteZh="公开原文直接支持的是「约 45°、握刹时手腕保持直」。"
          />
        </div>

        <div className="bh-tools__row">
          <button
            type="button"
            className="bh-btn bh-btn--primary bh-touch"
            aria-pressed={showOverlay}
            onClick={() => patch({ fittingOverlay: !showOverlay })}
          >
            {showOverlay ? "关闭 3D 标注" : "在 3D 中显示标注"}
          </button>
          {TOGGLES.map((toggle) => (
            <button
              key={toggle.key}
              type="button"
              className="bh-capsule bh-touch"
              aria-pressed={params[toggle.key]}
              onClick={() => setFitting({ [toggle.key]: !params[toggle.key] })}
            >
              {toggle.labelZh}
            </button>
          ))}
        </div>

        <div className="bh-tools__note">
          <strong className="bh-tools__note-title">模型当前几何（示意）</strong>
          <p>
            当前座高 {fit?.saddle??MODEL_SADDLE_HEIGHT_MM} mm，曲柄 {fit?.crank??MODEL_CRANK_LENGTH_MM} mm。标注用于对照。
          </p>
          <ul className="bh-tools__list">
            {outcome.notesZh.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

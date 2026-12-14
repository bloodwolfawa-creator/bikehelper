import { useEffect, useMemo, useState } from "react";
import { FORK_TRAVEL_MM } from "../../engine/overlays/fittingOverlay";
import { patch, useView } from "../../state";
import {
  parseNumericInput,
  sag,
  tyrePressure,
  type CalcIssue,
  type RideCategory,
  type SagEnd,
  type Surface,
  type TyreSetup,
  type WheelLabel,
} from "../../utils/calculators";
import { NumberField, ValueCard } from "./NumberField";

const issueOf = (issues: CalcIssue[], field: string) =>
  issues.find((issue) => issue.field === field)?.messageZh;

const CATEGORY_LABEL: Record<RideCategory, string> = {
  unspecified: "不指定类别",
  xc: "XC（15–20%）",
  trail: "Trail（20–25%）",
  enduro: "Enduro（25–30%）",
};

/**
 * Tyre pressure and sag. Pressure never returns a number — IF-V3-06 v1.0 has
 * no verified public closed form — so this shows the load, the size mapping
 * and what has to be looked up. The sag fraction is pushed into the shared
 * view state, which `Viewport` feeds to `applySag` every frame.
 */
export function TireSagCalculator() {
  const selection = useView((s) => s.slotSelection);
  const wheelVariant = selection["slot.wheelset"] ?? "";
  const wheelLabel: WheelLabel = wheelVariant.includes("275") ? "27.5" : "29";
  const setup: TyreSetup = wheelVariant.includes("tubeless") ? "tubeless" : "tube";
  const forkTravelMm = FORK_TRAVEL_MM[selection["slot.fork"] ?? ""] ?? 0;
  const hasShock = selection["slot.rear_frame"] === "full_sus_horst_29";

  const [rider, setRider] = useState("");
  const [bike, setBike] = useState("");
  const [carried, setCarried] = useState("");
  const [frontWidth, setFrontWidth] = useState("");
  const [rearWidth, setRearWidth] = useState("");
  const [surface, setSurface] = useState<Surface>("dry");

  const [endChoice, setEndChoice] = useState<SagEnd>("fork");
  const [displacement, setDisplacement] = useState("");
  const [shockTravel, setShockTravel] = useState("");
  const [category, setCategory] = useState<RideCategory>("unspecified");

  const end: SagEnd = endChoice === "shock" && hasShock ? "shock" : "fork";
  const travelMm = end === "fork" ? forkTravelMm || null : parseNumericInput(shockTravel);

  const pressure = useMemo(
    () =>
      tyrePressure({
        riderMassKg: parseNumericInput(rider),
        bikeMassKg: parseNumericInput(bike),
        carriedMassKg: parseNumericInput(carried),
        frontTyreWidthMm: parseNumericInput(frontWidth),
        rearTyreWidthMm: parseNumericInput(rearWidth),
        wheelLabel,
        setup,
        surface,
      }),
    [rider, bike, carried, frontWidth, rearWidth, wheelLabel, setup, surface],
  );

  const sagOutcome = useMemo(
    () => sag({ end, displacementMm: parseNumericInput(displacement), travelMm, category }),
    [end, displacement, travelMm, category],
  );

  useEffect(() => {
    patch({ sagCompression: sagOutcome.fraction ?? 0 });
  }, [sagOutcome.fraction]);

  const pressureInvalid = pressure.status === "invalid";
  const sagInvalid = sagOutcome.status === "invalid";

  return (
    <div className="bh-tools__section">
      <h3 className="bh-tools__title">胎压参考</h3>
      <p className="bh-tools__lead">
        当前轮组：{wheelLabel} 英寸 · {setup === "tubeless" ? "真空" : "内胎"} ·{" "}
        {surface === "wet" ? "湿滑路面" : "干燥路面"}（随装配选择自动读取）
      </p>
      <div className="bh-calc">
        <div className="bh-calc__grid">
          <NumberField
            labelZh="车手体重"
            unitZh="kg"
            value={rider}
            onChange={setRider}
            issueZh={issueOf(pressure.issues, "riderMassKg")}
            hintZh="30–180"
          />
          <NumberField
            labelZh="整车重量"
            unitZh="kg"
            value={bike}
            onChange={setBike}
            issueZh={issueOf(pressure.issues, "bikeMassKg")}
            hintZh="5–40"
          />
          <NumberField
            labelZh="携带物重量"
            unitZh="kg"
            value={carried}
            onChange={setCarried}
            issueZh={issueOf(pressure.issues, "carriedMassKg")}
            hintZh="0–60"
          />
          <NumberField
            labelZh="前胎宽"
            unitZh="mm"
            value={frontWidth}
            onChange={setFrontWidth}
            issueZh={issueOf(pressure.issues, "frontTyreWidthMm")}
            hintZh="25–130，按胎侧规格"
          />
          <NumberField
            labelZh="后胎宽"
            unitZh="mm"
            value={rearWidth}
            onChange={setRearWidth}
            issueZh={issueOf(pressure.issues, "rearTyreWidthMm")}
            hintZh="25–130，按胎侧规格"
          />
          <label className="bh-calc-input">
            <span className="bh-tools__label">路面</span>
            <select
              className="bh-calc-input__field"
              value={surface}
              onChange={(e) => setSurface(e.target.value as Surface)}
            >
              <option value="dry">干燥</option>
              <option value="wet">湿滑</option>
            </select>
          </label>
        </div>

        <div className="bh-calc__grid">
          <ValueCard
            labelZh="载荷合计"
            value={pressure.totalMassKg === null ? "—" : pressure.totalMassKg.toFixed(1)}
            unitZh="kg"
            state={pressureInvalid ? "invalid" : undefined}
            rangeZh={
              pressureInvalid
                ? pressure.issues.map((issue) => issue.messageZh).join("；")
                : "车手 + 整车 + 携带物"
            }
            noteZh="这是轮胎要承载的总质量，不是压力值。"
          />
          <ValueCard
            labelZh="胎圈座直径 BSD"
            value={String(pressure.bsdMm ?? "—")}
            unitZh="mm"
            noteZh={`${wheelLabel} 英寸是规格标签，映射到 ETRTO 胎圈座直径，不是精确滚动外径。`}
          />
        </div>

        <div className="bh-tools__note">
          <strong className="bh-tools__note-title">本项不输出压力数值</strong>
          <p>{pressure.boundaryZh}</p>
          <ul className="bh-tools__list">
            {pressure.lookupZh.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      </div>

      <h3 className="bh-tools__title">避震下沉（sag）</h3>
      <div className="bh-calc">
        <div className="bh-calc__grid">
          <label className="bh-calc-input">
            <span className="bh-tools__label">测量端</span>
            <select
              className="bh-calc-input__field"
              value={end}
              onChange={(e) => setEndChoice(e.target.value as SagEnd)}
            >
              <option value="fork">前叉（总行程）</option>
              <option value="shock" disabled={!hasShock}>
                后胆（冲程）{hasShock ? "" : " · 当前车架无后胆"}
              </option>
            </select>
          </label>
          <NumberField
            labelZh="实测下沉位移"
            unitZh="mm"
            value={displacement}
            onChange={setDisplacement}
            issueZh={issueOf(sagOutcome.issues, "displacementMm")}
            hintZh="O 圈位移，0–300"
          />
          {end === "fork" ? (
            <div className="bh-calc-input">
              <span className="bh-tools__label">适用总行程（mm）</span>
              <span className="bh-calc-input__field bh-tools__readonly">
                {forkTravelMm || "当前为硬叉，无避震行程"}
              </span>
              <span className="bh-tools__hint">取自当前前叉型号</span>
            </div>
          ) : (
            <NumberField
              labelZh="后胆冲程"
              unitZh="mm"
              value={shockTravel}
              onChange={setShockTravel}
              issueZh={issueOf(sagOutcome.issues, "travelMm")}
              hintZh="按厂商定义填写，1–300"
            />
          )}
          <label className="bh-calc-input">
            <span className="bh-tools__label">参考类别</span>
            <select
              className="bh-calc-input__field"
              value={category}
              onChange={(e) => setCategory(e.target.value as RideCategory)}
            >
              {(Object.keys(CATEGORY_LABEL) as RideCategory[]).map((key) => (
                <option key={key} value={key}>
                  {CATEGORY_LABEL[key]}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="bh-calc__grid">
          <ValueCard
            labelZh="下沉比例"
            value={sagOutcome.sagPercent === null ? "—" : String(sagOutcome.sagPercent)}
            unitZh="%"
            state={
              sagInvalid
                ? "invalid"
                : sagOutcome.status === "out-of-range"
                  ? "out-of-range"
                  : undefined
            }
            rangeZh={
              sagInvalid
                ? sagOutcome.issues.map((issue) => issue.messageZh).join("；")
                : sagOutcome.band
                  ? `参考带 ${sagOutcome.band.min}–${sagOutcome.band.max}%（${
                      sagOutcome.inBand ? "落在带内" : "超出参考带"
                    }）`
                  : "未指定类别，不做带内判断"
            }
            noteZh={sagOutcome.noteZh}
          />
          <ValueCard
            labelZh="3D 联动"
            value={sagOutcome.fraction === null ? "—" : "已驱动"}
            noteZh="同一比例实时作用于 3D 前叉与后胆，仅为示意，不代表实测姿态。"
          />
        </div>
      </div>
    </div>
  );
}

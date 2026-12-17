import { useMemo, useState } from "react";
import { isRoad,ROAD_RINGS,roadCogs,roadWidth } from "../../data/road";
import { useView } from "../../state";
import {
  BSD_MM,
  gear,
  parseNumericInput,
  type CrossChain,
  type WheelLabel,
} from "../../utils/calculators";
import { NumberField, ValueCard } from "./NumberField";

/** Tooth counts the 3D model builds, largest cog first (`bike.ts`, `variants/*`). */
const FRONT_TEETH: Record<string, number[]> = {
  crankset_1x_32t_narrow_wide: [32],
  crankset_2x_36_26t: [36, 26],
};
const REAR_TEETH: Record<string, number[]> = {
  cassette_11s_11_51t_rd: [51, 45, 38, 32, 28, 24, 21, 18, 15, 13, 11],
  cassette_12s_10_51t_rd: [51, 45, 39, 33, 28, 24, 21, 18, 16, 14, 12, 10],
  single_speed_kit: [18],
};

/**
 * Gear maths only: public engineering identities, computed exactly. The
 * tooth counts come from the current assembly, so switching 1x/2x or
 * 11s/12s/single speed re-reads the options without any manual entry.
 */
export function GearRatioCalculator() {
  const selection = useView((s) => s.slotSelection);
  const road=isRoad(selection);
  const frontOptions = road?ROAD_RINGS:FRONT_TEETH[selection["slot.drivetrain_front"] ?? ""] ?? [];
  const rearOptions = road?roadCogs(selection):REAR_TEETH[selection["slot.drivetrain_rear"] ?? ""] ?? [];
  const wheelVariant = selection["slot.wheelset"] ?? "";
  const wheelLabel: WheelLabel = wheelVariant.includes("275") ? "27.5" : "29";

  const [frontIndex, setFrontIndex] = useState(0);
  const [rearIndex, setRearIndex] = useState(5);
  const [cadence, setCadence] = useState("90");
  const [rollout, setRollout] = useState("");
  const [tyreWidth, setTyreWidth] = useState(road?String(roadWidth(selection)):"");

  const frontSlot = Math.min(frontIndex, Math.max(0, frontOptions.length - 1));
  const rearSlot = Math.min(rearIndex, Math.max(0, rearOptions.length - 1));
  const chainringTeeth = frontOptions[frontSlot] ?? null;
  const sprocketTeeth = rearOptions[rearSlot] ?? null;

  const crossChain: CrossChain =
    frontOptions.length > 1 && rearOptions.length > 1
      ? frontSlot === 0 && rearSlot === 0
        ? "big-big"
        : frontSlot === frontOptions.length - 1 && rearSlot === rearOptions.length-1
          ? "small-small"
          : "none"
      : "none";

  const outcome = useMemo(
    () =>
      gear({
        chainringTeeth,
        sprocketTeeth,
        cadenceRpm: parseNumericInput(cadence),
        rolloutM: parseNumericInput(rollout),
        bsdMm: BSD_MM[wheelLabel],
        nominalTyreWidthMm: parseNumericInput(tyreWidth),
        crossChain,
      }),
    [chainringTeeth, sprocketTeeth, cadence, rollout, tyreWidth, wheelLabel, crossChain],
  );

  const invalid = outcome.status === "invalid";
  const frontLabel = frontOptions.length ? `${frontOptions.join("/")}T` : "未识别";
  const rearLabel = !rearOptions.length
    ? "未识别"
    : rearOptions.length > 1
      ? `${rearOptions.length} 速 ${rearOptions[0]}–${rearOptions[rearOptions.length - 1]}T`
      : `单速 ${rearOptions[0]}T`;
  const show = (value: number | null, digits: number) =>
    value === null ? "—" : value.toFixed(digits);

  return (
    <div className="bh-tools__section">
      <h3 className="bh-tools__title">齿比 · 行程 · 速度</h3>
      <p className="bh-tools__lead">
        当前传动：{frontLabel} · {rearLabel} · {road?"700C":wheelLabel+" 英寸"}轮组（随装配选择自动读取）
      </p>
      <div className="bh-calc">
        <div className="bh-calc__grid">
          <label className="bh-calc-input">
            <span className="bh-tools__label">牙盘</span>
            <select
              className="bh-calc-input__field"
              value={frontSlot}
              onChange={(e) => setFrontIndex(Number(e.target.value))}
            >
              {frontOptions.map((teeth, i) => (
                <option key={teeth} value={i}>
                  {teeth}T
                </option>
              ))}
            </select>
          </label>
          <label className="bh-calc-input">
            <span className="bh-tools__label">飞轮</span>
            <select
              className="bh-calc-input__field"
              value={rearSlot}
              onChange={(e) => setRearIndex(Number(e.target.value))}
            >
              {rearOptions.map((teeth, i) => (
                <option key={teeth} value={i}>
                  {teeth}T
                </option>
              ))}
            </select>
          </label>
          <NumberField
            labelZh="踏频"
            unitZh="rpm"
            value={cadence}
            onChange={setCadence}
            issueZh={outcome.issues.find((i) => i.field === "cadenceRpm")?.messageZh}
            hintZh="20–220"
          />
          <NumberField
            labelZh="实测滚动周长"
            unitZh="m"
            value={rollout}
            onChange={setRollout}
            issueZh={outcome.issues.find((i) => i.field === "rolloutM")?.messageZh}
            hintZh="留空则用名义估算，1–3.5"
          />
          {rollout.trim() ? null : (
            <NumberField
              labelZh="名义胎宽"
              unitZh="mm"
              value={tyreWidth}
              onChange={setTyreWidth}
              issueZh={outcome.issues.find((i) => i.field === "nominalTyreWidthMm")?.messageZh}
              hintZh="仅估算周长时使用，20–130"
            />
          )}
        </div>

        <div className="bh-calc__grid">
          <ValueCard
            labelZh="传动比 R"
            value={show(outcome.ratio, 3)}
            noteZh="牙盘齿数 ÷ 飞轮齿数"
          />
          <ValueCard
            labelZh="发展距离"
            value={show(outcome.developmentM, 3)}
            unitZh="m"
            noteZh="曲柄每转一圈车轮前进的距离"
          />
          <ValueCard
            labelZh="齿英寸"
            value={show(outcome.gearInches, 2)}
            unitZh="in"
            noteZh="R × 有效滚动外径"
          />
          <ValueCard
            labelZh="有效滚动外径"
            value={show(outcome.effectiveDiameterIn, 2)}
            unitZh="in"
            noteZh="由滚动周长换算，不是胎圈座直径"
          />
          <ValueCard
            labelZh="理论速度"
            value={show(outcome.speedKmh, 2)}
            unitZh="km/h"
            noteZh="无滑移理论值，不含花鼓效率、胎滑与风阻"
          />
          <ValueCard
            labelZh="滚动周长"
            value={show(outcome.circumferenceM, 3)}
            unitZh="m"
            state={invalid ? "invalid" : undefined}
            rangeZh={
              invalid
                ? outcome.issues.map((issue) => issue.messageZh).join("；")
                : outcome.circumferenceSource === "measured"
                  ? "来源：实测 rollout"
                  : "来源：名义估算（BSD + 2×胎宽），不反映胎纹、内宽与载荷"
            }
          />
        </div>

        {outcome.crossChainNoteZh ? (
          <div className="bh-tools__note">
            <strong className="bh-tools__note-title">
              {outcome.crossChain === "big-big" ? "大牙盘 + 最大飞轮" : "小牙盘 + 最小飞轮"}
            </strong>
            <p>{outcome.crossChainNoteZh}</p>
          </div>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Boundary self-check for the three calculators.
 *
 * Every case here is one of the acceptance boundaries of this stage: no NaN /
 * Infinity for empty, zero, negative or absurd input; no fabricated tyre
 * pressure; the IF-V3-06 v1.0 worked examples reproduced; sag never clamped
 * into a category band. It is pure, so both the panel and a Node run can
 * execute it.
 */

import {
  fitting,
  gear,
  parseNumericInput,
  sag,
  tyrePressure,
} from "../../utils/calculators";

export interface BoundaryCheck {
  id: string;
  nameZh: string;
  pass: boolean;
  detailZh: string;
}

/** True when no number anywhere in the value is NaN or Infinity. */
function allFinite(value: unknown): boolean {
  if (typeof value === "number") return Number.isFinite(value);
  if (Array.isArray(value)) return value.every(allFinite);
  if (value && typeof value === "object") return Object.values(value).every(allFinite);
  return true;
}

export function runBoundaryChecks(): BoundaryCheck[] {
  const checks: BoundaryCheck[] = [];
  const add = (id: string, nameZh: string, pass: boolean, detailZh: string) =>
    checks.push({ id, nameZh, pass, detailZh });

  const validTyre = tyrePressure({
    riderMassKg: 75,
    bikeMassKg: 13,
    carriedMassKg: 2,
    frontTyreWidthMm: 60,
    rearTyreWidthMm: 60,
    wheelLabel: "29",
    setup: "tubeless",
    surface: "dry",
  });
  add(
    "tyre-no-number",
    "胎压不输出压力数值",
    validTyre.frontReferencePsi === null &&
      validTyre.rearReferencePsi === null &&
      validTyre.totalMassKg === 90,
    `载荷合计 ${validTyre.totalMassKg} kg，前后参考压力保持 null`,
  );

  const badTyre = tyrePressure({
    riderMassKg: null,
    bikeMassKg: 0,
    carriedMassKg: -5,
    frontTyreWidthMm: 1e9,
    rearTyreWidthMm: Number.NaN,
    wheelLabel: "27.5",
    setup: "tube",
    surface: "wet",
  });
  add(
    "tyre-invalid",
    "空值 / 0 / 负值 / 超大值不产生 NaN",
    badTyre.status === "invalid" &&
      badTyre.totalMassKg === null &&
      allFinite(badTyre) &&
      badTyre.issues.length >= 4,
    `issues ${badTyre.issues.length} 条，载荷合计 ${badTyre.totalMassKg}`,
  );

  const worked = gear({
    chainringTeeth: 34,
    sprocketTeeth: 17,
    cadenceRpm: 90,
    rolloutM: 2.305,
    bsdMm: null,
    nominalTyreWidthMm: null,
    crossChain: "none",
  });
  add(
    "gear-worked-example",
    "IF-V3-06 复算例 34/17",
    worked.status === "ok" &&
      worked.ratio === 2 &&
      worked.developmentM === 4.61 &&
      Math.abs((worked.effectiveDiameterIn ?? 0) - 28.9) <= 0.05 &&
      Math.abs((worked.gearInches ?? 0) - 57.8) <= 0.05 &&
      worked.speedKmh === 24.89,
    `R=${worked.ratio}，development=${worked.developmentM} m，D_eff=${worked.effectiveDiameterIn} in，` +
      `齿英寸=${worked.gearInches}，90 rpm → ${worked.speedKmh} km/h（原文 ≈28.90 / ≈57.80）`,
  );

  const estimated = gear({
    chainringTeeth: 32,
    sprocketTeeth: 18,
    cadenceRpm: 90,
    rolloutM: null,
    bsdMm: 622,
    nominalTyreWidthMm: 61,
    crossChain: "none",
  });
  add(
    "gear-estimated",
    "缺实测时标记为估算",
    estimated.status === "ok" &&
      estimated.circumferenceSource === "estimated" &&
      estimated.circumferenceM === 2.337,
    `C=${estimated.circumferenceM} m，来源 ${estimated.circumferenceSource}`,
  );

  const badGear = gear({
    chainringTeeth: 0,
    sprocketTeeth: -11,
    cadenceRpm: Number.POSITIVE_INFINITY,
    rolloutM: null,
    bsdMm: 622,
    nominalTyreWidthMm: null,
    crossChain: "none",
  });
  add(
    "gear-invalid",
    "齿数 0 / 负值 / 非有限踏频不计算",
    badGear.status === "invalid" && allFinite(badGear) && badGear.ratio === null,
    `issues ${badGear.issues.length} 条，R=${badGear.ratio}`,
  );

  const crossChain = gear({
    chainringTeeth: 36,
    sprocketTeeth: 11,
    cadenceRpm: 90,
    rolloutM: 2.305,
    bsdMm: null,
    nominalTyreWidthMm: null,
    crossChain: "big-big",
  });
  add(
    "gear-cross-chain",
    "交叉链只给提示，不改数值",
    crossChain.status === "ok" &&
      crossChain.crossChainNoteZh.includes("掉链") &&
      crossChain.ratio === 3.273,
    `big-big 提示已给出，R 仍为 ${crossChain.ratio}`,
  );

  const forkSag = sag({ end: "fork", displacementMm: 32, travelMm: 160, category: "trail" });
  const shockSag = sag({ end: "shock", displacementMm: 15, travelMm: 50, category: "enduro" });
  add(
    "sag-examples",
    "sag 复算例 32/160 与 15/50",
    forkSag.sagPercent === 20 && shockSag.sagPercent === 30,
    `前叉 ${forkSag.sagPercent}%，后胆 ${shockSag.sagPercent}%`,
  );

  const overTravel = sag({ end: "fork", displacementMm: 200, travelMm: 160, category: "trail" });
  add(
    "sag-over-travel",
    "位移大于行程时拒绝计算",
    overTravel.status === "invalid" && overTravel.sagPercent === null && allFinite(overTravel),
    `status=${overTravel.status}，issues ${overTravel.issues.length} 条`,
  );

  const outOfBand = sag({ end: "fork", displacementMm: 60, travelMm: 100, category: "xc" });
  add(
    "sag-no-clamp",
    "超出类别参考带时不钳位",
    outOfBand.status === "out-of-range" &&
      outOfBand.sagPercent === 60 &&
      outOfBand.inBand === false,
    `XC 带 15–20%，实测 ${outOfBand.sagPercent}% 保持原值`,
  );

  const fit = fitting({ inseamMm: 800, coefficient: 0.883, leverAngleDeg: null });
  add(
    "fitting-coefficients",
    "0.883 与 0.88 并列输出且不相等",
    fit.status === "ok" && fit.lemondMm === 706 && fit.approxMm === 704 && fit.leverInBand === null,
    `0.883 → ${fit.lemondMm} mm，0.88 → ${fit.approxMm} mm`,
  );

  const badFit = fitting({ inseamMm: -1, coefficient: 0.883, leverAngleDeg: 120 });
  add(
    "fitting-invalid",
    "内腿长越界与刹把角越界不计算",
    badFit.status === "invalid" && allFinite(badFit) && badFit.saddleHeightMm === null,
    `issues ${badFit.issues.length} 条`,
  );

  add(
    "parse-input",
    "输入解析拒绝空串与非法字符",
    parseNumericInput("") === null &&
      parseNumericInput("abc") === null &&
      parseNumericInput("12.5") === 12.5 &&
      parseNumericInput(Number.NaN) === null,
    "空串 / abc / NaN → null，12.5 → 12.5",
  );

  return checks;
}

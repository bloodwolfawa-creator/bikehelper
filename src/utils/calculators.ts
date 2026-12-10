/**
 * Pure calculation engine for the three V3 tools.
 *
 * Every exported function takes already-parsed inputs and returns a result
 * object whose numeric fields are `null` unless the whole input set is valid.
 * Nothing here can produce NaN, Infinity or an out-of-range number: an input
 * that is missing, non-finite, non-integer or outside its range rejects the
 * whole calculation and reports a range hint instead.
 *
 * Evidence boundary (IF-V3-06 v1.0, section 4):
 * - tyre pressure has no verified public closed-form formula, so this module
 *   never returns a pressure number — only what has to be looked up;
 * - sag bands and the fitting coefficients are field-practice starting points,
 *   never OEM specifications;
 * - gear maths is a public engineering identity and may be computed exactly.
 */

export type CalcStatus = "ok" | "invalid" | "out-of-range";

export interface CalcIssue {
  field: string;
  messageZh: string;
}

export interface CalcOutcome {
  status: CalcStatus;
  issues: CalcIssue[];
}

/** Text from an input box, or a number from code. Anything unparseable is null. */
export function parseNumericInput(raw: string | number | null | undefined): number | null {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : null;
}

interface FieldSpec {
  field: string;
  labelZh: string;
  min: number;
  max: number;
  integer?: boolean;
}

/** Reads one field; pushes a range hint and returns null when it is unusable. */
function read(spec: FieldSpec, value: number | null | undefined, issues: CalcIssue[]): number | null {
  const { field, labelZh, min, max, integer } = spec;
  if (value === null || value === undefined) {
    issues.push({ field, messageZh: `${labelZh}未填写` });
    return null;
  }
  if (!Number.isFinite(value)) {
    issues.push({ field, messageZh: `${labelZh}不是有效数字` });
    return null;
  }
  if (integer && !Number.isInteger(value)) {
    issues.push({ field, messageZh: `${labelZh}必须为整数` });
    return null;
  }
  if (value < min || value > max) {
    issues.push({ field, messageZh: `${labelZh}需在 ${min}–${max} 之间` });
    return null;
  }
  return value;
}

const round = (value: number, digits: number) => {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};

/* --- Tyre pressure ---------------------------------------------------------- */

export type WheelLabel = "29" | "27.5";
export type TyreSetup = "tube" | "tubeless";
export type Surface = "dry" | "wet";

/** ETRTO bead seat diameter for the two wheel sizes the assembly models. */
export const BSD_MM: Record<WheelLabel, number> = { "29": 622, "27.5": 584 };

export interface TyrePressureInput {
  riderMassKg: number | null;
  bikeMassKg: number | null;
  carriedMassKg: number | null;
  frontTyreWidthMm: number | null;
  rearTyreWidthMm: number | null;
  wheelLabel: WheelLabel;
  setup: TyreSetup;
  surface: Surface;
}

export interface TyrePressureOutcome extends CalcOutcome {
  /** Rider + bike + carried mass, the load the tyre has to carry. */
  totalMassKg: number | null;
  /** Bead seat diameter of the selected wheel label — a size mapping, not a rolling diameter. */
  bsdMm: number | null;
  /** Always null: no verified public formula covers this input set. */
  frontReferencePsi: null;
  rearReferencePsi: null;
  lookupZh: string[];
  boundaryZh: string;
}

const TYRE_FIELDS = {
  riderMassKg: { field: "riderMassKg", labelZh: "车手体重", min: 30, max: 180 },
  bikeMassKg: { field: "bikeMassKg", labelZh: "整车重量", min: 5, max: 40 },
  carriedMassKg: { field: "carriedMassKg", labelZh: "携带物重量", min: 0, max: 60 },
  frontTyreWidthMm: { field: "frontTyreWidthMm", labelZh: "前胎宽", min: 25, max: 130 },
  rearTyreWidthMm: { field: "rearTyreWidthMm", labelZh: "后胎宽", min: 25, max: 130 },
} as const satisfies Record<string, FieldSpec>;

/**
 * There is no verified public closed-form tyre pressure formula, so this
 * returns the load, the size mapping and the list of sources that do govern
 * the answer — never a fabricated pressure.
 */
export function tyrePressure(input: TyrePressureInput): TyrePressureOutcome {
  const issues: CalcIssue[] = [];
  const rider = read(TYRE_FIELDS.riderMassKg, input.riderMassKg, issues);
  const bike = read(TYRE_FIELDS.bikeMassKg, input.bikeMassKg, issues);
  const carried = read(TYRE_FIELDS.carriedMassKg, input.carriedMassKg, issues);
  read(TYRE_FIELDS.frontTyreWidthMm, input.frontTyreWidthMm, issues);
  read(TYRE_FIELDS.rearTyreWidthMm, input.rearTyreWidthMm, issues);
  const valid = issues.length === 0;
  const bsdMm = BSD_MM[input.wheelLabel] ?? null;
  return {
    status: valid ? "ok" : "invalid",
    issues,
    totalMassKg: valid ? round((rider ?? 0) + (bike ?? 0) + (carried ?? 0), 1) : null,
    bsdMm,
    frontReferencePsi: null,
    rearReferencePsi: null,
    lookupZh: [
      "胎侧标注的最小 / 最大压力（本项优先级最高）",
      "轮圈或轮组厂商的最大允许压力",
      "整车手册与前叉腿 / 厂商序列号图表",
      "轮胎或轮组厂商的公开计算器（如 Zipp）按本配置给出的起点值",
    ],
    boundaryZh:
      "缺少覆盖本配置的公开原厂公式，因此不输出压力数值；" +
      "胎侧、轮圈与整车手册冲突时停止，不取平均数。",
  };
}

/* --- Suspension sag --------------------------------------------------------- */

export type SagEnd = "fork" | "shock";
export type RideCategory = "xc" | "trail" | "enduro" | "unspecified";

/** Field-practice starting bands, not cross-model OEM specifications. */
export const SAG_BANDS: Record<Exclude<RideCategory, "unspecified">, { min: number; max: number }> = {
  xc: { min: 15, max: 20 },
  trail: { min: 20, max: 25 },
  enduro: { min: 25, max: 30 },
};

export interface SagInput {
  end: SagEnd;
  /** O-ring displacement actually measured, in mm. */
  displacementMm: number | null;
  /** Applicable total travel: fork travel, or shock stroke as the manual defines it. */
  travelMm: number | null;
  category: RideCategory;
}

export interface SagOutcome extends CalcOutcome {
  /** Whole percent for display — sag is not shown with fake decimal precision. */
  sagPercent: number | null;
  /** Unrounded fraction of travel, for driving the 3D model. */
  fraction: number | null;
  band: { min: number; max: number } | null;
  inBand: boolean | null;
  noteZh: string;
}

const SAG_FIELDS = {
  displacementMm: { field: "displacementMm", labelZh: "实测下沉位移", min: 0, max: 300 },
  travelMm: { field: "travelMm", labelZh: "适用总行程", min: 1, max: 300 },
} as const satisfies Record<string, FieldSpec>;

/** sag_percent = displacement / applicable total travel × 100. */
export function sag(input: SagInput): SagOutcome {
  const issues: CalcIssue[] = [];
  const displacement = read(SAG_FIELDS.displacementMm, input.displacementMm, issues);
  const travel = read(SAG_FIELDS.travelMm, input.travelMm, issues);
  if (displacement !== null && travel !== null && displacement > travel) {
    issues.push({
      field: "displacementMm",
      messageZh: "实测下沉位移不能大于适用总行程",
    });
  }
  const band = input.category === "unspecified" ? null : SAG_BANDS[input.category];
  const denominatorZh =
    input.end === "fork"
      ? "分母须为该前叉的总行程"
      : "分母须为该后胆的行程 / 冲程，不得与后轮行程互换";
  if (issues.length || displacement === null || travel === null) {
    return {
      status: "invalid",
      issues,
      sagPercent: null,
      fraction: null,
      band,
      inBand: null,
      noteZh: `${denominatorZh}；超出型号范围时以原厂表为准。`,
    };
  }
  const fraction = displacement / travel;
  const sagPercent = Math.round(fraction * 100);
  const inBand = band ? sagPercent >= band.min && sagPercent <= band.max : null;
  return {
    status: inBand === false ? "out-of-range" : "ok",
    issues: [],
    sagPercent,
    fraction,
    band,
    inBand,
    noteZh:
      (inBand === false
        ? "超出该类别参考带，以原厂型号表为准，不强行钳位；"
        : "") + `${denominatorZh}；参考带只是起点，不是跨型号原厂规范。`,
  };
}

/* --- Gear ratio, development and speed -------------------------------------- */

export type CrossChain = "none" | "big-big" | "small-small";

export interface GearInput {
  chainringTeeth: number | null;
  sprocketTeeth: number | null;
  cadenceRpm: number | null;
  /** Measured rolling circumference under load at the usual pressure. */
  rolloutM: number | null;
  /** Bead seat diameter, used only when no rollout was measured. */
  bsdMm: number | null;
  nominalTyreWidthMm: number | null;
  crossChain: CrossChain;
}

export interface GearOutcome extends CalcOutcome {
  ratio: number | null;
  developmentM: number | null;
  gearInches: number | null;
  effectiveDiameterIn: number | null;
  speedKmh: number | null;
  circumferenceM: number | null;
  circumferenceSource: "measured" | "estimated" | null;
  crossChain: CrossChain;
  crossChainNoteZh: string;
}

const GEAR_FIELDS = {
  chainringTeeth: { field: "chainringTeeth", labelZh: "牙盘齿数", min: 10, max: 60, integer: true },
  sprocketTeeth: { field: "sprocketTeeth", labelZh: "飞轮齿数", min: 9, max: 60, integer: true },
  cadenceRpm: { field: "cadenceRpm", labelZh: "踏频", min: 20, max: 220 },
  rolloutM: { field: "rolloutM", labelZh: "实测滚动周长", min: 1, max: 3.5 },
  bsdMm: { field: "bsdMm", labelZh: "胎圈座直径", min: 400, max: 700 },
  nominalTyreWidthMm: { field: "nominalTyreWidthMm", labelZh: "名义胎宽", min: 20, max: 130 },
} as const satisfies Record<string, FieldSpec>;

const CROSS_CHAIN_NOTES: Record<CrossChain, string> = {
  none: "",
  "big-big":
    "大牙盘 + 最小飞轮：即使调整正确也可能摩擦；放松 H 限位又可能掉链，不能靠调限位强消交叉链。",
  "small-small":
    "小牙盘 + 最大飞轮：同等级公开证据未补齐，仅作一般提示，以整车 / 传动手册为准。",
};

/**
 * Public engineering identities:
 *   R = chainring / sprocket
 *   development = R × circumference
 *   gear inches = R × effective diameter (in)
 *   speed = cadence × R × circumference × 60 / 1000
 * Speed is theoretical and ignores slip, hub efficiency and drag.
 */
export function gear(input: GearInput): GearOutcome {
  const issues: CalcIssue[] = [];
  const chainring = read(GEAR_FIELDS.chainringTeeth, input.chainringTeeth, issues);
  const sprocket = read(GEAR_FIELDS.sprocketTeeth, input.sprocketTeeth, issues);
  const cadence = read(GEAR_FIELDS.cadenceRpm, input.cadenceRpm, issues);
  // A missing rollout is not an error: it selects the nominal estimate below.
  const measured =
    input.rolloutM === null || input.rolloutM === undefined
      ? null
      : read(GEAR_FIELDS.rolloutM, input.rolloutM, issues);

  let circumferenceM = measured;
  let circumferenceSource: GearOutcome["circumferenceSource"] =
    measured === null ? null : "measured";
  if (measured === null) {
    const bsd = read(GEAR_FIELDS.bsdMm, input.bsdMm, issues);
    const width = read(GEAR_FIELDS.nominalTyreWidthMm, input.nominalTyreWidthMm, issues);
    if (bsd !== null && width !== null) {
      circumferenceM = (Math.PI * (bsd + 2 * width)) / 1000;
      circumferenceSource = "estimated";
    }
  }

  const crossChainNoteZh = CROSS_CHAIN_NOTES[input.crossChain];
  if (issues.length || chainring === null || sprocket === null || cadence === null || circumferenceM === null) {
    return {
      status: "invalid",
      issues,
      ratio: null,
      developmentM: null,
      gearInches: null,
      effectiveDiameterIn: null,
      speedKmh: null,
      circumferenceM: null,
      circumferenceSource: null,
      crossChain: input.crossChain,
      crossChainNoteZh,
    };
  }

  const ratio = chainring / sprocket;
  const effectiveDiameterIn = (circumferenceM * 1000) / (Math.PI * 25.4);
  return {
    status: "ok",
    issues: [],
    ratio: round(ratio, 3),
    developmentM: round(ratio * circumferenceM, 3),
    gearInches: round(ratio * effectiveDiameterIn, 2),
    effectiveDiameterIn: round(effectiveDiameterIn, 2),
    speedKmh: round((cadence * ratio * circumferenceM * 60) / 1000, 2),
    circumferenceM: round(circumferenceM, 3),
    circumferenceSource,
    crossChain: input.crossChain,
    crossChainNoteZh,
  };
}

/* --- Bike fitting starting references --------------------------------------- */

export type SaddleCoefficient = 0.88 | 0.883;

/** LeMond: 0.883 × inseam, measured along the seat tube from BB to saddle top. */
export const LEMOND_COEFFICIENT: SaddleCoefficient = 0.883;
/** Approximate starting variant; not equivalent to, and not better than, 0.883. */
export const APPROX_COEFFICIENT: SaddleCoefficient = 0.88;
/** Candidate observation band for the lever angle; not a universal optimum. */
export const LEVER_BAND_DEG = { min: 30, max: 45 } as const;

export interface FittingInput {
  inseamMm: number | null;
  coefficient: SaddleCoefficient;
  leverAngleDeg: number | null;
}

export interface FittingOutcome extends CalcOutcome {
  /** Active coefficient applied to the inseam. */
  saddleHeightMm: number | null;
  lemondMm: number | null;
  approxMm: number | null;
  leverAngleDeg: number | null;
  leverInBand: boolean | null;
  notesZh: string[];
}

const FITTING_FIELDS = {
  inseamMm: { field: "inseamMm", labelZh: "内腿长", min: 500, max: 1100 },
  leverAngleDeg: { field: "leverAngleDeg", labelZh: "刹把倾角", min: 0, max: 90 },
} as const satisfies Record<string, FieldSpec>;

export function fitting(input: FittingInput): FittingOutcome {
  const issues: CalcIssue[] = [];
  const inseam = read(FITTING_FIELDS.inseamMm, input.inseamMm, issues);
  // The lever angle is optional; only a value outside its range is an issue.
  const leverAngle =
    input.leverAngleDeg === null || input.leverAngleDeg === undefined
      ? null
      : read(FITTING_FIELDS.leverAngleDeg, input.leverAngleDeg, issues);
  const notesZh = [
    "座高沿座管方向从五通中心量到坐垫顶面中心；鞋、脚踏、坐垫压缩与测量姿势都会改变结果。",
    "0.88 只是近似起点变体，不与 0.883 等价，也不更优。",
    "KOPS 仅作前后位置起点，不把「膝盖正好过脚踏轴」当作合格线。",
    "刹把 30°–45° 是候选起始观察带，公开原文直接支持的是「约 45°、握刹时手腕保持直」。",
    "一次只小幅改变一个变量并短距离复测；舒适且无痛优先于任何角度。",
  ];
  if (issues.length || inseam === null) {
    return {
      status: "invalid",
      issues,
      saddleHeightMm: null,
      lemondMm: null,
      approxMm: null,
      leverAngleDeg: leverAngle,
      leverInBand: null,
      notesZh,
    };
  }
  const leverInBand =
    leverAngle === null
      ? null
      : leverAngle >= LEVER_BAND_DEG.min && leverAngle <= LEVER_BAND_DEG.max;
  return {
    status: leverInBand === false ? "out-of-range" : "ok",
    issues: [],
    saddleHeightMm: round(inseam * input.coefficient, 0),
    lemondMm: round(inseam * LEMOND_COEFFICIENT, 0),
    approxMm: round(inseam * APPROX_COEFFICIENT, 0),
    leverAngleDeg: leverAngle,
    leverInBand,
    notesZh,
  };
}

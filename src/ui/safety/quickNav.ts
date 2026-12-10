import type { RiskLevel } from "../../data/schema";
import type { SafetyQuickNavData } from "./types";

/**
 * `src/data/safety/quick-nav-30s.json` 是 S3-D 的落仓形状，UI 消费的是
 * `SafetyQuickNavData`。这里只做无损改写：数组整体合并成一句，条目一条不丢；
 * 字段缺失或取值越界在加载时抛出，不退化成空态。
 */

/** 顶层 `disclaimerZh` 只有正文，标题由导航卡自己给出。 */
const DISCLAIMER_TITLE_ZH = "院前安全科普声明";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function text(value: unknown, label: string): string {
  if (typeof value !== "string" || value.length === 0)
    throw new Error(`quick-nav-30s.json 字段缺失：${label}`);
  return value;
}

function list(value: unknown, label: string): unknown[] {
  if (!Array.isArray(value))
    throw new Error(`quick-nav-30s.json 字段不是数组：${label}`);
  return value;
}

function record(value: unknown, label: string): Record<string, unknown> {
  if (!isRecord(value))
    throw new Error(`quick-nav-30s.json 字段不是对象：${label}`);
  return value;
}

function riskLevel(value: unknown, label: string): RiskLevel {
  const level = text(value, label);
  if (level !== "green" && level !== "yellow" && level !== "red")
    throw new Error(`quick-nav-30s.json 风险等级越界：${label} = ${level}`);
  return level;
}

function texts(value: unknown, label: string, separator: string): string {
  return list(value, label)
    .map((entry, index) => text(entry, `${label}[${index}]`))
    .join(separator);
}

export function toQuickNavData(raw: unknown): SafetyQuickNavData {
  const root = record(raw, "根对象");
  const call = record(root.emergencyCall6W, "emergencyCall6W");
  return {
    titleZh: text(root.titleZh, "titleZh"),
    sceneOrderZh: list(root.sceneOrderZh, "sceneOrderZh").map((entry, index) =>
      text(entry, `sceneOrderZh[${index}]`),
    ),
    rows: list(root.levels, "levels").map((entry, index) => {
      const level = record(entry, `levels[${index}]`);
      return {
        riskLevel: riskLevel(level.riskLevel, `levels[${index}].riskLevel`),
        labelZh: text(level.titleZh, `levels[${index}].titleZh`),
        signalZh: texts(
          level.signalsZh,
          `levels[${index}].signalsZh`,
          "、",
        ),
        actionZh: text(level.actionZh, `levels[${index}].actionZh`),
      };
    }),
    prohibitedZh: texts(root.neverForEveryoneZh, "neverForEveryoneZh", "；"),
    call6w: {
      titleZh: text(call.titleZh, "emergencyCall6W.titleZh"),
      introZh: text(call.introZh, "emergencyCall6W.introZh"),
      items: list(call.items, "emergencyCall6W.items").map((entry, index) => {
        const item = record(entry, `emergencyCall6W.items[${index}]`);
        const key = text(item.key, `emergencyCall6W.items[${index}].key`);
        const title = text(
          item.titleZh,
          `emergencyCall6W.items[${index}].titleZh`,
        );
        return {
          keyZh: `${key} · ${title}`,
          valueZh: text(
            item.contentZh,
            `emergencyCall6W.items[${index}].contentZh`,
          ),
        };
      }),
    },
    disclaimer: {
      titleZh: DISCLAIMER_TITLE_ZH,
      bodyZh: text(root.disclaimerZh, "disclaimerZh"),
    },
  };
}

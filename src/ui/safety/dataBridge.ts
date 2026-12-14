import type { SafetyData, RiskLevelsData } from "./types";
import type {
  SafetyChecklist,
  SafetyGuide,
  SafetySymptom,
  SafetyTopic,
} from "./types";
import { toQuickNavData } from "./quickNav";

/**
 * IF-V3-07 的数据文件按文件名消费；`import.meta.glob` 让每个 JSON / 章节 MD
 * 各自成为独立异步块，数据未落仓时本模块仍可编译与渲染空态。
 */
const jsonFiles = import.meta.glob<{ default: unknown }>(
  "../../data/safety/*.json",
);
const chapterFiles = import.meta.glob<string>(
  "../../data/safety/chapters/*.md",
  { query: "?raw", import: "default" },
);

const fileName = (path: string) => path.slice(path.lastIndexOf("/") + 1);

const findKey = (files: Record<string, unknown>, name: string) =>
  Object.keys(files).find((key) => fileName(key) === name);

async function loadJson<T>(name: string): Promise<T | undefined> {
  const key = findKey(jsonFiles, name);
  if (!key) return undefined;
  const module = await jsonFiles[key]();
  return module.default as T;
}

export const hasSafetyData = () => Object.keys(jsonFiles).length > 0;

export async function loadSafetyData(): Promise<SafetyData> {
  const [riskLevels, quickNav, topics, checklists, guides, symptoms] =
    await Promise.all([
      loadJson<RiskLevelsData>("risk-levels.json"),
      loadJson<unknown>("quick-nav-30s.json"),
      loadJson<SafetyTopic[]>("safety-topics.json"),
      loadJson<SafetyChecklist[]>("safety-checklists.json"),
      loadJson<SafetyGuide[]>("safety-guides.json"),
      loadJson<SafetySymptom[]>("safety-symptoms.json"),
    ]);
  return {
    riskLevels,
    // A missing file leaves the card out; a malformed one fails loudly.
    quickNav: quickNav === undefined ? undefined : toQuickNavData(quickNav),
    topics: topics ?? [],
    checklists: checklists ?? [],
    guides: guides ?? [],
    symptoms: symptoms ?? [],
  };
}

/** `markdownChapterId` 只取文件名部分，容忍上游带目录或 `.md` 后缀。 */
export function loadChapter(chapterId: string): Promise<string> | null {
  const name = `${chapterId.replace(/^.*\//, "").replace(/\.md$/, "")}.md`;
  const key = findKey(chapterFiles, name);
  return key ? chapterFiles[key]() : null;
}

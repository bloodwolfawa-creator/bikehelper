import { useEffect, useMemo, useState } from "react";
import { loadSafetyData } from "./dataBridge";
import { SafetyQuickNav } from "./SafetyQuickNav";
import { SafetyReader } from "./SafetyReader";
import type { SafetyData } from "./types";
import "../../styles/safety.css";

/**
 * `IF-V3-03` 的 `safetyReader` 插槽入口：路边 30 秒速查与完整章节入口并存。
 * 未显式传入数据时按 `IF-V3-07` 的文件名自行异步加载。
 */
export function SafetyHubPanel({ data }: { data?: SafetyData }) {
  const [loaded, setLoaded] = useState<SafetyData | null>(data ?? null);
  const [chapterId, setChapterId] = useState("");

  useEffect(() => {
    if (data) {
      setLoaded(data);
      return;
    }
    let alive = true;
    loadSafetyData()
      .then((result) => alive && setLoaded(result))
      .catch(() => alive && setLoaded(null));
    return () => {
      alive = false;
    };
  }, [data]);

  const chapters = useMemo(
    () => (loaded?.topics ?? []).filter((topic) => topic.markdownChapterId),
    [loaded],
  );

  if (chapterId)
    return <SafetyReader chapterId={chapterId} onBack={() => setChapterId("")} />;
  if (!loaded) return <p className="bh-safety-md__status">正在加载安全数据…</p>;

  return (
    <div className="bh-safety-hub">
      {loaded.quickNav && <SafetyQuickNav data={loaded.quickNav} />}
      {chapters.length > 0 && (
        <section className="bh-safety-chapters">
          <h3>
            完整章节 <em>{chapters.length}</em>
          </h3>
          <div className="part-list">
            {chapters.map((topic) => (
              <button
                key={topic.topicId}
                onClick={() => setChapterId(topic.markdownChapterId!)}
              >
                {topic.titleZh}
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Pause,
  Play,
  RotateCcw,
  ScanLine,
  ShieldAlert,
  Wrench,
} from "lucide-react";
import type { RepairGuideFlow } from "../../data/schema";
import { openBench, patch, useView } from "../../state";
import {
  applyStep,
  availableBench,
  cancelReplay,
  replayStep,
  stepDwellMs,
  stepNotice,
} from "./guideStepEngine";
import "../../styles/guide-player.css";

/**
 * The whole open-guide view: header, the active step, the step list and the
 * playback controls. It owns the step cursor, so every 3D move goes through
 * applyStep().
 */
export function GuidePlayerBar({ guide }: { guide: RepairGuideFlow }) {
  const steps = guide.steps;
  const benchId = useView((s) => s.bench);
  const index = useView(s => Math.max(0,s.guideStep - 1));
  const setIndex = (i:number) => patch({guideStep:i+1});
  const [playing, setPlaying] = useState(false);
  const overview=useView(s=>s.resumeGuide && s.guide===guide.guideId && s.guideStep===0);
  const current = Math.min(index, steps.length - 1);
  const step = steps[current];
  const selection = useView(s => s.slotSelection);
  const reason = stepNotice(guide, step, selection);
  const heading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    if (reason && !overview) heading.current?.scrollIntoView({block:"center"});
  }, [current, reason, overview]);
  const last = current === steps.length - 1;
  const bench = availableBench(step.enterL2SubsystemId);

  // A returning inspection already carries the original, possibly
  // hand-edited bench. Reapplying the authored preset would erase it.
  useEffect(() => {
    const state=useView.getState();
    setPlaying(false);
    if(overview)return cancelReplay;
    if(state.resumeGuide && state.guide===guide.guideId && state.guideStep===step.stepIndex){
      patch({resumeGuide:false});
    }else{
      setIndex(0);
      applyStep(guide, steps[0]);
    }
    return cancelReplay;
  }, [guide.guideId]);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(
      () => {
        if (last) setPlaying(false);
        else {
          setIndex(current + 1);
          applyStep(guide, steps[current + 1]);
        }
      },
      stepDwellMs(step),
    );
    return () => window.clearTimeout(timer);
  }, [playing, current, guide.guideId]);

  /** Any manual move stops autoplay so the player never fights the user. */
  function go(next: number) {
    setPlaying(false);
    // Re-selecting the current step from the list does not change the
    // effect dependencies. Bring its configuration notice back into view.
    if (next === current && reason) heading.current?.scrollIntoView({block:"center"});
    patch({resumeGuide:false});
    setIndex(next);
    applyStep(guide, steps[next]);
  }

  function replay() {
    setPlaying(false);
    replayStep(guide, step);
  }

  return (
    <div className="gp">
      <h2>{guide.titleZh}</h2>
      <small>
        {guide.difficulty === "beginner" ? "入门" : "进阶"} · 约{" "}
        {guide.estimatedMinutes} 分钟
      </small>
      <p className="warning">
        <ShieldAlert />
        {guide.globalSafetyBannerZh}
      </p>
      <div className="row gp-tools">
        <Wrench />
        {guide.toolsRequired.join(" · ")}
      </div>

      {overview?<button className="primary" onClick={()=>go(0)}>开始第 1 步</button>:<>
      <div className="gp-head">
        <div className="gp-head__meta">
          步骤 <b>{current + 1}</b> / {steps.length}
        </div>
        <progress value={current + 1} max={steps.length} />
      </div>

      <div className="gp-step">
        <h3 ref={heading}>{step.titleZh}</h3>
        {reason && <p className="note gp-unavailable" role="status">{reason}</p>}
        <p>{step.actionZh}</p>
        {(step.requiredTools?.length ?? 0) > 0 && (
          <p className="gp-tools">本步工具 · {step.requiredTools?.join(" · ")}</p>
        )}
        {step.pitfallWarningZh && <p className="note">{step.pitfallWarningZh}</p>}
        {step.stopAndShopConditionZh && (
          <p className="warning">{step.stopAndShopConditionZh}</p>
        )}
      </div>

      {bench && benchId !== bench.id && (
        <button
          className="target"
          onClick={() => openBench(bench.id, step.l2ParamsPreset)}
        >
          <ScanLine />
          查看{bench.title.replace(/调校台$/, "")}演示
        </button>
      )}
      {bench && benchId === bench.id && (
        <p className="gp-live">
          <ScanLine />
          {bench.title.replace(/调校台$/, "")}演示 · 不改动本车
        </p>
      )}

      </>}
      <ol className="gp-steps">
        {steps.map((s, i) => (
          <li key={s.stepIndex}>
            <button
              aria-current={!overview && i === current ? "step" : undefined}
              onClick={() => go(i)}
            >
              <span className="gp-steps__index">{s.stepIndex}</span>
              {s.titleZh}
              {s.enterL2SubsystemId && <span className="bh-level">试动</span>}
            </button>
          </li>
        ))}
      </ol>

      {!overview && <>
      {last && (
        <p className="note">修后复检 · {guide.postRepairCheckZh.join(" ")}</p>
      )}

      <div className="row gp-controls">
        <button disabled={!current} onClick={() => go(current - 1)}>
          <ArrowLeft />
          上一步
        </button>
        {!last && (
          <button className="primary" onClick={() => go(current + 1)}>
            下一步
            <ArrowRight />
          </button>
        )}
      </div>
      <div className="row gp-controls">
        <button aria-pressed={playing} onClick={() => setPlaying(!playing)}>
          {playing ? <Pause /> : <Play />}
          {playing ? "暂停联播" : "自动分步联播"}
        </button>
        <button onClick={replay}>
          <RotateCcw />
          重播本步 3D 动作
        </button>
      </div>
      </>}
    </div>
  );
}

import { useMemo, useState } from "react";
import { runBoundaryChecks } from "./boundaryChecks";
import { BikeFittingRuler } from "./BikeFittingRuler";
import { GearRatioCalculator } from "./GearRatioCalculator";
import { MyGaragePanel, type GarageActions } from "./MyGaragePanel";
import { TireSagCalculator } from "./TireSagCalculator";
import "../../styles/tools.css";

const TABS = [
  { id: "tyre", labelZh: "胎压 / sag" },
  { id: "gear", labelZh: "齿比" },
  { id: "fitting", labelZh: "座高与刹把" },
  { id: "garage", labelZh: "我的爱车" },
] as const;

type TabId = (typeof TABS)[number]["id"];

/** The three linked calculators plus 「我的爱车」, mounted by the app shell. */
export function ToolsHubPanel({onActivate}: GarageActions) {
  const [tab, setTab] = useState<TabId>("tyre");
  const [showChecks, setShowChecks] = useState(false);
  const checks = useMemo(() => (showChecks ? runBoundaryChecks() : []), [showChecks]);
  const failed = checks.filter((check) => !check.pass).length;

  return (
    <section className="bh-tools bh-panel">
      <header className="bh-tools__head">
        <h2 className="bh-tools__heading">实用工具</h2>
        <p className="bh-tools__disclaimer">公开通用参考，以零件刻字与原厂标牌为准</p>
      </header>

      <nav className="bh-tools__tabs">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            className="bh-capsule bh-touch"
            aria-pressed={tab === item.id}
            onClick={() => setTab(item.id)}
          >
            {item.labelZh}
          </button>
        ))}
      </nav>

      {tab === "tyre" ? <TireSagCalculator /> : null}
      {tab === "gear" ? <GearRatioCalculator /> : null}
      {tab === "fitting" ? <BikeFittingRuler /> : null}
      {tab === "garage" ? <MyGaragePanel onActivate={onActivate} /> : null}

      <footer className="bh-tools__foot">
        <button
          type="button"
          className="bh-btn bh-btn--sm bh-touch"
          aria-expanded={showChecks}
          onClick={() => setShowChecks((value) => !value)}
        >
          {showChecks ? "收起边界自检" : "运行边界自检"}
        </button>
        {showChecks ? (
          <div className="bh-tools__checks">
            <p className="bh-tools__lead">
              {checks.length - failed}/{checks.length} 项通过
            </p>
            {checks.map((check) => (
              <div className="bh-tools__check" key={check.id} data-pass={check.pass}>
                <span className="bh-tools__check-name">
                  {check.pass ? "通过" : "未通过"} · {check.nameZh}
                </span>
                <span className="bh-tools__check-detail">{check.detailZh}</span>
              </div>
            ))}
          </div>
        ) : null}
      </footer>
    </section>
  );
}

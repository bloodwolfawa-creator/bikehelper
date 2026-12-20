import { useState } from "react";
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
export function ToolsHubPanel({onActivate,start="tyre",fit}: GarageActions&{start?:TabId;fit?:import("../../engine/overlays/fittingOverlay").CurrentFit}) {
  const [tab, setTab] = useState<TabId>(start);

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
      {tab === "fitting" ? <BikeFittingRuler fit={fit}/> : null}
      {tab === "garage" ? <MyGaragePanel onActivate={onActivate} /> : null}

    </section>
  );
}

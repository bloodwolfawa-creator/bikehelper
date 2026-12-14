import { useState } from "react";
import type { RiskLevel } from "../../data/schema";
import { RiskBadge } from "./RiskBadge";
import type { SafetyQuickNavData } from "./types";
import "../../styles/safety.css";

const OFFLINE_NOTE_ZH = "本模块为离线研判规则，实时预警以官方发布为准";

const rowClass = (riskLevel: RiskLevel) =>
  `bh-quicknav__row${riskLevel === "green" ? "" : ` bh-quicknav__row--${riskLevel}`}`;

/**
 * 路边 30 秒红 / 黄 / 绿总导航 + 置顶可一键展开的 6W 紧急呼救速查框
 * + 院前安全科普免责横幅 + 离线天气研判提示。
 */
export function SafetyQuickNav({ data }: { data: SafetyQuickNavData }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="bh-safety-quicknav">
      <h2>{data.titleZh}</h2>
      <ol className="bh-quicknav__order">
        {data.sceneOrderZh.map((scene) => (
          <li key={scene}>{scene}</li>
        ))}
      </ol>

      <section className="bh-call6w">
        <div className="bh-call6w__head">
          <h3 className="bh-call6w__title">{data.call6w.titleZh}</h3>
          <button
            className="bh-safety-toggle bh-touch"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            {open ? "收起 6W 速查" : "展开 6W 速查"}
          </button>
        </div>
        <p className="bh-safety-call6w__intro">{data.call6w.introZh}</p>
        {open && (
          <div className="bh-call6w__grid">
            {data.call6w.items.map((item) => (
              <div className="bh-call6w__item" key={item.keyZh}>
                <span className="bh-call6w__key">{item.keyZh}</span>
                <span className="bh-call6w__val">{item.valueZh}</span>
              </div>
            ))}
          </div>
        )}
        <div className="bh-call6w__cta">
          <a className="bh-safety-call bh-btn--emergency" href="tel:120">
            拨打 120
          </a>
        </div>
      </section>

      <div className="bh-disclaimer">
        <div>
          <strong className="bh-disclaimer__title">
            {data.disclaimer.titleZh}
          </strong>
          {data.disclaimer.bodyZh}
        </div>
      </div>

      <div className="bh-quicknav">
        {data.rows.map((row) => (
          <div className={rowClass(row.riskLevel)} key={row.riskLevel}>
            <span className="bh-quicknav__label">
              <RiskBadge riskLevel={row.riskLevel} label={row.labelZh} />
            </span>
            <span className="bh-quicknav__signal">{row.signalZh}</span>
            <span className="bh-quicknav__action">{row.actionZh}</span>
          </div>
        ))}
      </div>

      <p className="bh-safety-prohibited">{data.prohibitedZh}</p>

      <p className="bh-offline-note">{OFFLINE_NOTE_ZH}</p>
    </div>
  );
}

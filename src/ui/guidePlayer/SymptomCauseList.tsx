import { useMemo } from "react";
import { LocateFixed, ShieldAlert, Siren, Wrench } from "lucide-react";
import { AssemblyResolver } from "../../data/assembly";
import type { SymptomMapping } from "../../data/schema";
import { locate, openGuide, useView } from "../../state";
import { resolvePartIds } from "./guideStepEngine";
import "../../styles/guide-player.css";

type Cause = SymptomMapping["possibleCauses"][number];

/** Every likelihood renders as a badge; the raw enum never reaches the page. */
const LIKELIHOOD_ZH: Record<Cause["likelihood"], string> = {
  high: "高概率",
  medium: "中概率",
  low: "低概率",
};

/** Braking that no longer stops the bike, in the words the packs actually use. */
const BRAKE_FAILURE_ZH =
  /刹不住|失效|失灵|无制动力|制动力(?:很弱|不足|丧失|下降)/;

export function isBrakeFailureSymptom(symptom: SymptomMapping): boolean {
  if (symptom.category !== "braking") return false;
  if (symptom.riskLevel === "red") return true;
  return (
    BRAKE_FAILURE_ZH.test(symptom.titleZh) ||
    symptom.possibleCauses.some(
      (cause) =>
        !!cause.emergencyStopZh ||
        cause.recommendedGuideId.includes("brake_failure") ||
        BRAKE_FAILURE_ZH.test(cause.causeZh),
    )
  );
}

export function showsEmergencyTriage(symptom: SymptomMapping): boolean {
  return symptom.riskLevel === "red" || isBrakeFailureSymptom(symptom);
}

/** A crash and a dead brake need different first moves, so name both. */
function EmergencyTriage({ symptom }: { symptom: SymptomMapping }) {
  const injured =
    symptom.actionDomain === "medical" || symptom.category === "rider_safety";
  return (
    <div className="bh-alert bh-alert--danger gp-triage" role="alert">
      <Siren className="bh-alert__icon" />
      <div>
        <span className="bh-alert__title">急症分流 · 先分清是哪一种</span>
        <p className={injured ? "gp-triage__lead" : undefined}>
          <b>已摔车受伤或有人倒地</b>：立即拨打 120，说清位置、伤情和人数；
          疑似颈椎受伤者不要搬动。
        </p>
        <p className={injured ? undefined : "gp-triage__lead"}>
          <b>刹车失效但无人受伤</b>：立即停骑，推行到安全处再检查或送修，
          不要继续下坡或高速骑行。
        </p>
      </div>
    </div>
  );
}

export function SymptomCauseList({ symptom, onLocate=locate, onGuide=openGuide, canOpen }: {
  symptom: SymptomMapping;
  onLocate?: (ids: string[]) => void;
  onGuide?: (id: string) => void;
  canOpen?: (id: string) => boolean;
}) {
  const selection = useView((s) => s.slotSelection);
  const parts = useMemo(() => AssemblyResolver(selection), [selection]);
  return (
    <div className="gp-causes">
      {showsEmergencyTriage(symptom) && <EmergencyTriage symptom={symptom} />}
      {symptom.possibleCauses.map((cause) => {
        const ids = resolvePartIds(cause.targetPartIds, parts);
        return (
          <div className="gp-cause" key={cause.causeZh}>
            <span
              className={`gp-likelihood gp-likelihood--${cause.likelihood}`}
            >
              {LIKELIHOOD_ZH[cause.likelihood]}
            </span>
            <p>{cause.causeZh}</p>
            {cause.emergencyStopZh && (
              <p className="gp-stopline">
                <ShieldAlert />
                {cause.emergencyStopZh}
              </p>
            )}
            <div className="row gp-cause__actions">
              {ids.length > 0 && (
                <button onClick={() => onLocate(ids)}>
                  <LocateFixed />
                  定位部件
                </button>
              )}
              <button disabled={canOpen && !canOpen(cause.recommendedGuideId)} onClick={() => onGuide(cause.recommendedGuideId)}>
                <Wrench />
                {canOpen && !canOpen(cause.recommendedGuideId)?"需核对配置":"打开指南"}
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

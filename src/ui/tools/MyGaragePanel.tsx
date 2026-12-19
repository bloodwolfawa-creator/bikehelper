import { useState, type CSSProperties } from "react";
import {forSelection,namedBuild,remember,signature} from "../../v5/equipment/plans";
import {measure} from "../../v5/equipment/catalog";
import { isRoad, roadRim, roadWidth, roadBar, roadCogs } from "../../data/road";
import { useView } from "../../state";
import { parseNumericInput } from "../../utils/calculators";
import {
  addBike,
  addDistance,
  clearGarageData,
  exportCheckCard,
  loadGarage,
  maintenance,
  markChainChecked,
  markChainCleaned,
  removeBike,
  saveGarage,
  setActiveBike,
  storageStatus,
  type BikeProfile,
  type GarageState,
  type StorageStatus,
} from "../../utils/garageStorage";

function download(text: string, filename: string, mime: string) {
  const url = URL.createObjectURL(new Blob([text], { type: `${mime};charset=utf-8` }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

function MaintenanceBar({ bike }: { bike: BikeProfile }) {
  return (
    <>
      {maintenance(bike).map((item) => {
        const ticks = item.startKm < item.endKm ? [item.startKm / item.endKm, 1] : [1];
        return (
          <div className="bh-maint" key={item.key}>
            <div className="bh-maint__head">
              <span className="bh-maint__label">{item.labelZh}</span>
              <span className="bh-maint__readout">距上次 {item.sinceKm.toFixed(1)} km</span>
            </div>
            <div className="bh-maint__track">
              <div
                className="bh-maint__fill"
                style={{ "--bh-maint-pct": `${(item.progress * 100).toFixed(1)}%` } as CSSProperties}
              />
              {ticks.map((tick) => (
                <span
                  key={tick}
                  className="bh-maint__tick"
                  style={{ left: `${(tick * 100).toFixed(1)}%` }}
                />
              ))}
            </div>
            <div className="bh-maint__scale">
              <span>0</span>
              <span>{item.endKm} km</span>
            </div>
            <span className="bh-maint__due">{item.dueTextZh}</span>
            <p className="bh-tools__hint">{item.noteZh}</p>
          </div>
        );
      })}
    </>
  );
}

/**
 * 「我的爱车」. Everything stays in this browser's localStorage under the
 * `bikehelper.v5.` prefix; nothing is uploaded. When storage is unavailable the
 * panel keeps an in-memory copy and says so.
 */
export interface GarageActions {
  onActivate?: (slots: BikeProfile["slotSelection"]) => boolean;
}
export function MyGaragePanel({onActivate}: GarageActions) {
  const selection = useView((s) => s.slotSelection);
  const current=forSelection(selection);
  const sameSetup=(bike:BikeProfile)=>{
    const plan=namedBuild(bike);
    return !!plan&&signature(plan.slots)===signature(selection)&&plan.family===current.family&&
      JSON.stringify(plan.kit)===JSON.stringify(current.kit);
  };
  const label=(bike:BikeProfile)=>{
    const plan=namedBuild(bike);
    if(!plan)return "未识别配置";
    const n=measure(plan.kit).count;
    return plan.family+(n?" · "+n+" 件附件":"");
  };
  const [state, setState] = useState<GarageState>(() => loadGarage());
  const [status, setStatus] = useState<StorageStatus>(() => storageStatus());
  const [name, setName] = useState("");
  const [km, setKm] = useState("");
  const [preview, setPreview] = useState<{ format: "text" | "markdown"; text: string } | null>(
    null,
  );
  const [confirmClear, setConfirmClear] = useState(false);
  const [invalid, setInvalid] = useState(false);

  const commit = (next: GarageState) => {
    const active = next.bikes.find(b => b.id === next.activeBikeId);
    if (active && next.activeBikeId !== state.activeBikeId && onActivate) {
      const ok = onActivate(active.slotSelection);
      setInvalid(!ok);
      if (!ok && next.bikes.length === state.bikes.length) return;
    }
    setState(next);
    setStatus(saveGarage(next));
    if(active&&next.activeBikeId!==state.activeBikeId){
      const plan=namedBuild(active);
      if(plan&&!remember(plan))setStatus({available:false,reasonZh:"本地存储受限，最新改动仅本次有效。"});
    }
  };

  const exportCard = (format: "text" | "markdown") => {
    const text = exportCheckCard(state, format);
    setPreview({ format, text });
    download(
      text,
      format === "markdown" ? "bikehelper-骑行前自查卡.md" : "bikehelper-骑行前自查卡.txt",
      format === "markdown" ? "text/markdown" : "text/plain",
    );
  };

  return (
    <div className="bh-tools__section">
      <h3 className="bh-tools__title">我的爱车</h3>
      {status.available ? null : <p className="bh-storage-note">{status.reasonZh}</p>}
      {invalid && <p role="status" className="bh-storage-note">存档中的配件不兼容，保留原装配。</p>}

      <div className="bh-garage">
        <div className="bh-calc__grid">
          <label className="bh-calc-input">
            <span className="bh-tools__label">车辆名称</span>
            <input
              className="bh-calc-input__field"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="例如：通勤车"
            />
          </label>
          <div className="bh-calc-input">
            <span className="bh-tools__label">当前装配</span>
            <button
              type="button"
              className="bh-btn bh-btn--primary bh-touch"
              onClick={() => {
                commit(addBike(state, name, selection,current));
                setName("");
              }}
            >
              保存为新车
            </button>
            <span className="bh-tools__hint">保存当前{current.family}与附件配置，下次打开时加载</span>
          </div>
        </div>

        {state.bikes.length === 0 ? (
          <p className="bh-tools__lead">还没有保存任何车辆。</p>
        ) : (
          state.bikes.map((bike) => (
            <article className="bh-garage-card" key={bike.id}>
              <div className="bh-garage-card__head">
                <span className="bh-garage-card__name">{bike.nameZh}</span>
                <span className="bh-garage-card__meta">
                  {label(bike)} · 累计 {bike.odometerKm.toFixed(1)} km
                  {bike.id === state.activeBikeId ? (sameSetup(bike)?" · 当前":" · 下次加载") : ""}
                </span>
              </div>
              {isRoad(bike.slotSelection)&&<p className="bh-tools__hint">
                11–{roadCogs(bike.slotSelection)[0]}T · 框高 {roadRim(bike.slotSelection)} mm · 700×{roadWidth(bike.slotSelection)}C · 把宽 {roadBar(bike.slotSelection)} mm
              </p>}
              <MaintenanceBar bike={bike} />
              <div className="bh-tools__row">
                <label className="bh-calc-input bh-tools__inline">
                  <span className="bh-tools__label">本次骑行（km）</span>
                  <input
                    className="bh-calc-input__field"
                    inputMode="decimal"
                    value={km}
                    onChange={(e) => setKm(e.target.value)}
                  />
                </label>
                <button
                  type="button"
                  className="bh-btn bh-touch"
                  onClick={() => {
                    const value = parseNumericInput(km);
                    if (value === null) return;
                    commit(addDistance(state, bike.id, value));
                    setKm("");
                  }}
                >
                  累加里程
                </button>
                <button
                  type="button"
                  className="bh-btn bh-touch"
                  onClick={() => commit(markChainCleaned(state, bike.id))}
                >
                  已清洁上油
                </button>
                <button
                  type="button"
                  className="bh-btn bh-touch"
                  onClick={() => commit(markChainChecked(state, bike.id))}
                >
                  已量尺查链
                </button>
                {bike.id === state.activeBikeId ? (!sameSetup(bike)&&onActivate&&
                  <button type="button" className="bh-btn bh-btn--ghost bh-touch"
                    onClick={()=>{
                      const plan=namedBuild(bike),ok=!!plan&&onActivate(plan.slots);
                      if(ok&&plan)remember(plan);
                      setInvalid(!ok);
                    }}>
                    {isRoad(bike.slotSelection)===isRoad(selection)?"恢复已存配置":"恢复车型"}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="bh-btn bh-btn--ghost bh-touch"
                    onClick={() => commit(setActiveBike(state, bike.id))}
                  >
                    设为当前
                  </button>
                )}
                <button
                  type="button"
                  className="bh-btn bh-btn--ghost bh-touch"
                  onClick={() => commit(removeBike(state, bike.id))}
                >
                  删除
                </button>
              </div>
            </article>
          ))
        )}

        <div className="bh-tools__row">
          <button type="button" className="bh-btn bh-touch" onClick={() => exportCard("text")}>
            导出纯文本自查卡
          </button>
          <button type="button" className="bh-btn bh-touch" onClick={() => exportCard("markdown")}>
            导出 Markdown 自查卡
          </button>
          <button
            type="button"
            className="bh-btn bh-btn--ghost bh-touch"
            onClick={() => {
              if (!confirmClear) {
                setConfirmClear(true);
                return;
              }
              setConfirmClear(false);
              setPreview(null);
              setState(clearGarageData());
              setStatus(storageStatus());
            }}
          >
            {confirmClear ? "再点一次确认清除全部本地数据" : "一键清除全部本地数据"}
          </button>
          {confirmClear ? (
            <button
              type="button"
              className="bh-btn bh-btn--ghost bh-touch"
              onClick={() => setConfirmClear(false)}
            >
              取消
            </button>
          ) : null}
        </div>

        {preview ? (
          <pre className="bh-tools__preview" data-format={preview.format}>
            {preview.text}
          </pre>
        ) : null}

        <div className="bh-tools__note">
          <strong className="bh-tools__note-title">隐私边界</strong>
          <p>
            车辆、里程、保养和调校记录仅保存到本机浏览器。「一键清除」会删除{" "}
            <code>bikehelper.v3.</code> 和 <code>bikehelper.v4.tuning.</code> 下的数据。
          </p>
        </div>
      </div>
    </div>
  );
}

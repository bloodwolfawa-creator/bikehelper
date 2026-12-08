import { ArrowLeft, Focus, Layers, RotateCw } from "lucide-react";
import { mechanical } from "../data/assembly";
import { systemNames } from "../data/catalog";
import type { SystemId } from "../data/schema";
import type { L2SubsystemDefinition } from "../engine/subsystems";
import { home, patch, useView } from "../state";
function Slider({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
}) {
  return (
    <label className="slider">
      <span>
        {label} <b>{Math.round(value * 100)}%</b>
      </span>
      <input
        aria-label={label}
        type="range"
        min="0"
        max="100"
        value={Math.round(value * 100)}
        onChange={(e) => onChange(+e.target.value / 100)}
      />
    </label>
  );
}
export function L2WorkbenchShell({
  definition: d,
}: {
  definition: L2SubsystemDefinition;
}) {
  const s = useView();
  return (
    <div className="hud">
      <div className="row">
        <button
          onClick={() => {
            patch({ bench: "" });
            home();
          }}
        >
          <ArrowLeft />
          返回整车
        </button>
        <button aria-pressed={s.cut} onClick={() => patch({ cut: !s.cut })}>
          {d.controls.shell}
        </button>
        <button
          aria-pressed={s.offset}
          onClick={() => patch({ offset: !s.offset })}
        >
          {d.controls.offset}
        </button>
      </div>
      <Slider
        label="零件爆炸"
        value={s.spread}
        onChange={(spread) => patch({ spread })}
      />
      <Slider
        label={d.controls.squeeze}
        value={s.pressure}
        onChange={(pressure) => patch({ pressure })}
      />
    </div>
  );
}
export function Workbench() {
  const s = useView();
  return (
    <div className="hud">
      <div className="row">
        <Layers />
        <strong>爆炸拆解</strong>
        <span className="ml-auto mono">
          {s.explosion <= 0
            ? "组装"
            : s.explosion <= 0.5
              ? "总成展开"
              : "次级展开"}
        </span>
      </div>
      <Slider
        label="整车爆炸度"
        value={s.explosion}
        onChange={(explosion) => patch({ explosion })}
      />
      <div className="scale">
        <span>0 · 组装</span>
        <span>50 · 总成</span>
        <span>100 · 细拆</span>
      </div>
      {s.brake === mechanical && (
        <Slider
          label="拉动线碟悬臂"
          value={s.pressure}
          onChange={(pressure) => patch({ pressure })}
        />
      )}
      <div className="filters">
        {(["", ...Object.keys(systemNames)] as (SystemId | "")[]).map((id) => (
          <button
            key={id}
            aria-pressed={s.filter === id}
            onClick={() => {
              patch({ filter: id });
              home();
            }}
          >
            {id ? systemNames[id] : "全车"}
          </button>
        ))}
      </div>
    </div>
  );
}
export function CameraTools({ bench }: { bench: boolean }) {
  const spin = useView((s) => s.spin);
  return (
    <div className="camera-tools">
      <button title="复位视角" aria-label="复位视角" onClick={home}>
        <Focus />
      </button>
      {!bench && (
        <button
          title="转动车轮"
          aria-label="转动车轮"
          aria-pressed={spin}
          onClick={() => patch({ spin: !spin })}
        >
          <RotateCw />
        </button>
      )}
    </div>
  );
}

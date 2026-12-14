import { useId } from "react";

interface Props {
  labelZh: string;
  unitZh?: string;
  value: string;
  onChange: (raw: string) => void;
  issueZh?: string;
  hintZh?: string;
}

/** One labelled numeric input on the `.bh-calc-input` contract. */
export function NumberField({ labelZh, unitZh, value, onChange, issueZh, hintZh }: Props) {
  const id = useId();
  return (
    <label className="bh-calc-input" htmlFor={id}>
      <span className="bh-tools__label">
        {labelZh}
        {unitZh ? `（${unitZh}）` : ""}
      </span>
      <input
        id={id}
        className="bh-calc-input__field"
        inputMode="decimal"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={issueZh ? "true" : undefined}
      />
      {issueZh ? (
        <span className="bh-calc-input__error">{issueZh}</span>
      ) : hintZh ? (
        <span className="bh-tools__hint">{hintZh}</span>
      ) : null}
    </label>
  );
}

interface CardProps {
  labelZh: string;
  value: string;
  unitZh?: string;
  state?: "invalid" | "out-of-range";
  rangeZh?: string;
  noteZh?: string;
}

/** One read-out on the `.bh-calc-card` contract; never renders NaN. */
export function ValueCard({ labelZh, value, unitZh, state, rangeZh, noteZh }: CardProps) {
  return (
    <div className="bh-calc-card" data-state={state}>
      <span className="bh-calc-card__label">{labelZh}</span>
      <span className="bh-calc-card__value">
        {state === "invalid" ? "—" : value}
        {unitZh && state !== "invalid" ? <span className="bh-calc-card__unit">{unitZh}</span> : null}
      </span>
      {rangeZh ? <span className="bh-calc-card__range">{rangeZh}</span> : null}
      {noteZh ? <span className="bh-calc-card__note">{noteZh}</span> : null}
    </div>
  );
}

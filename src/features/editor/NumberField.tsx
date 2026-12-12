export default function NumberField({ label, value, onChange, min, step = 1, suffix }: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  min?: number;
  step?: number;
  suffix?: string;
}) {
  return <label className="field-label">
    {label}
    <span className="number-wrap">
      <input type="number" value={Number.isFinite(value) ? Math.round(value * 100) / 100 : 0}
        min={min} step={step} onChange={e => {
          const n = Number(e.target.value);
          if (Number.isFinite(n)) onChange(min === undefined ? n : Math.max(min, n));
        }}/>
      {suffix && <em>{suffix}</em>}
    </span>
  </label>;
}

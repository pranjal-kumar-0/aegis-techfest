/**
 * Segmented control. Props: options ({value, label}[]), value, onChange(value), ariaLabel.
 * Generic over the value type; selected option is a white pill on a well background.
 */
import s from "./ui.module.css";

export type SegmentedProps<T extends string> = {
  options: ReadonlyArray<{ value: T; label: string }>;
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
};

export function Segmented<T extends string>({ options, value, onChange, ariaLabel }: SegmentedProps<T>) {
  return (
    <div className={s.seg} role="group" aria-label={ariaLabel}>
      {options.map((o) => (
        <button key={o.value} type="button" className={`${s.segBtn} ${o.value === value ? s.segOn : ""}`} aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

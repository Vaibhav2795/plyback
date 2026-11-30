import { cx } from './cx';
import styles from './TextToggle.module.css';

export interface ToggleOption<T extends string | number> {
  value: T;
  label: string;
  disabled?: boolean;
  /** Shown on hover, typically to explain why an option is disabled. */
  tooltip?: string;
}

interface Props<T extends string | number> {
  options: ToggleOption<T>[];
  value: T | null;
  onChange: (value: T) => void;
  label: string;
  className?: string;
}

export function TextToggle<T extends string | number>({ options, value, onChange, label, className }: Props<T>) {
  return (
    <div className={cx(styles.group, className)} role="group" aria-label={label}>
      {options.map((option) => (
        // The wrapper carries the tooltip, since disabled buttons do not always show one.
        <span key={option.value} title={option.tooltip}>
          <button type="button" aria-pressed={option.value === value} disabled={option.disabled} onClick={() => onChange(option.value)}>
            {option.label}
          </button>
        </span>
      ))}
    </div>
  );
}

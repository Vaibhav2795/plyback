'use client';

import { useEffect, useRef } from 'react';
import { cx } from './cx';
import styles from './SegmentedControl.module.css';

export interface Option<T extends string> {
  value: T;
  label: string;
  disabled?: boolean;
}

interface Props<T extends string> {
  options: readonly Option<T>[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  className?: string;
}

export function SegmentedControl<T extends string>({ options, value, onChange, label, className }: Props<T>) {
  const group = useRef<HTMLDivElement>(null);
  const active = useRef<HTMLButtonElement>(null);
  // Where the row scrolls sideways (phones), keep the chosen option in view. Only the row scrolls.
  useEffect(() => {
    const row = group.current;
    const button = active.current;
    if (!row || !button || row.scrollWidth <= row.clientWidth) return;
    const left = button.offsetLeft - row.offsetLeft;
    if (left < row.scrollLeft || left + button.offsetWidth > row.scrollLeft + row.clientWidth)
      row.scrollTo({ left: left - (row.clientWidth - button.offsetWidth) / 2, behavior: 'smooth' });
  }, [value]);
  return (
    <div ref={group} className={cx(styles.group, className)} role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          ref={option.value === value ? active : undefined}
          type="button"
          aria-pressed={option.value === value}
          disabled={option.disabled}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

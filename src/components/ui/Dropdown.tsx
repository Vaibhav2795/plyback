'use client';

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { useEventListener } from '@/hooks/useEventListener';
import { cx } from './cx';
import { registerDialog } from './overlays';
import type { Option } from './SegmentedControl';
import styles from './Dropdown.module.css';

interface Props<T extends string> {
  options: readonly Option<T>[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  buttonClassName?: string;
}

/** A styled replacement for <select>, operable by keyboard and screen readers. */
export function Dropdown<T extends string>({ options, value, onChange, label, buttonClassName }: Props<T>) {
  const id = useId();
  const [open, setOpen] = useState(false);
  // While open it counts as an overlay, so floating buttons step aside.
  useEffect(() => (open ? registerDialog() : undefined), [open]);
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLUListElement>(null);
  const selected = options.find((o) => o.value === value) ?? options[0];

  useEffect(() => {
    if (open) menu.current?.focus({ preventScroll: true });
  }, [open]);
  useEventListener('pointerdown', (event) => !root.current?.contains(event.target as Node) && setOpen(false));

  const show = () => {
    setActive(Math.max(0, options.indexOf(selected)));
    setOpen(true);
  };
  /** Focus returns only for keyboard use, so a mouse click never leaves a focus style. */
  const close = (refocus: boolean) => {
    setOpen(false);
    if (refocus) button.current?.focus();
  };
  const choose = (index: number, refocus: boolean) => {
    close(refocus);
    if (options[index].value !== value) onChange(options[index].value);
  };
  const move = (index: number) => setActive((index + options.length) % options.length);

  const onButtonKey = (event: KeyboardEvent) => {
    // Keep these keys from also driving the replay board.
    if (['Enter', ' ', 'ArrowUp', 'ArrowDown'].includes(event.key)) event.stopPropagation();
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      show();
    }
  };
  const onMenuKey = (event: KeyboardEvent) => {
    if (event.key === 'Tab') return close(false);
    const actions: Record<string, () => void> = {
      ArrowDown: () => move(active + 1),
      ArrowUp: () => move(active - 1),
      Home: () => move(0),
      End: () => move(options.length - 1),
      Enter: () => choose(active, true),
      ' ': () => choose(active, true),
      Escape: () => close(true),
    };
    if (!actions[event.key]) return;
    event.preventDefault();
    event.stopPropagation();
    actions[event.key]();
  };

  return (
    <div className={styles.dropdown} ref={root} onBlur={(event) => !root.current?.contains(event.relatedTarget) && setOpen(false)}>
      <button
        ref={button}
        type="button"
        className={cx(styles.button, buttonClassName)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-label={`${label}: ${selected.label}`}
        // A click made with Enter or Space has detail 0.
        onClick={(event) => (open ? close(event.detail === 0) : show())}
        onKeyDown={onButtonKey}
      >
        <span>{selected.label}</span>
        <i aria-hidden="true" />
      </button>
      <ul
        ref={menu}
        id={`${id}-list`}
        className={styles.menu}
        role="listbox"
        aria-label={label}
        aria-activedescendant={`${id}-${options[active]?.value}`}
        tabIndex={-1}
        hidden={!open}
        onKeyDown={onMenuKey}
        // Keep the pointer from moving focus around while picking.
        onPointerDown={(event) => event.preventDefault()}
      >
        {options.map((option, index) => (
          <li
            key={option.value}
            id={`${id}-${option.value}`}
            role="option"
            aria-selected={option.value === value}
            className={cx(index === active && styles.active)}
            onPointerMove={() => setActive(index)}
            onClick={() => choose(index, false)}
            onKeyDown={onMenuKey}
          >
            {option.label}
          </li>
        ))}
      </ul>
    </div>
  );
}

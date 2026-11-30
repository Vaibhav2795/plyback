'use client';

import { useRef, type KeyboardEvent, type MouseEvent } from 'react';

/**
 * Keyboard behaviour for a role="tablist": arrows, Home and End move and select,
 * and only the selected tab is in the Tab order.
 */
export function useTabList<T extends string>(keys: readonly T[], selected: T, select: (key: T) => void) {
  const buttons = useRef(new Map<T, HTMLButtonElement>());
  const onKeyDown = (event: KeyboardEvent) => {
    const index = keys.indexOf(selected);
    const targets: Record<string, number> = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: keys.length - 1 };
    if (!(event.key in targets)) return;
    // Also stops the replay board treating these as move keys.
    event.preventDefault();
    const next = keys[(targets[event.key] + keys.length) % keys.length];
    select(next);
    buttons.current.get(next)?.focus();
  };
  const tabProps = (key: T) => ({
    type: 'button' as const,
    role: 'tab',
    'aria-selected': key === selected,
    tabIndex: key === selected ? 0 : -1,
    ref: (element: HTMLButtonElement | null) => {
      if (element) buttons.current.set(key, element);
      else buttons.current.delete(key);
    },
    onClick: (event: MouseEvent<HTMLButtonElement>) => {
      select(key);
      // A mouse click (detail > 0) must not leave focus behind, or the arrow keys
      // would change tabs when the visitor means to step through moves.
      if (event.detail > 0) event.currentTarget.blur();
    },
  });
  return { listProps: { role: 'tablist', onKeyDown }, tabProps };
}

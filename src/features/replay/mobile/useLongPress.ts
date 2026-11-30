'use client';

import { useRef } from 'react';

const HOLD_MS = 500;

/** Tap runs `onTap`; holding for half a second runs `onHold` instead (and not the tap). */
export function useLongPress(onTap: () => void, onHold: () => void) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const held = useRef(false);
  const cancel = () => clearTimeout(timer.current);
  return {
    onPointerDown: () => {
      held.current = false;
      cancel();
      timer.current = setTimeout(() => {
        held.current = true;
        onHold();
      }, HOLD_MS);
    },
    onPointerUp: cancel,
    onPointerLeave: cancel,
    onPointerCancel: cancel,
    // Keyboard and screen readers click without pointer events: always a tap.
    onClick: () => {
      if (held.current) held.current = false;
      else onTap();
    },
    onContextMenu: (event: { preventDefault: () => void }) => event.preventDefault(),
  };
}

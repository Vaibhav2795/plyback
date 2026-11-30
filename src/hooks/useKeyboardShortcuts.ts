'use client';

import { useEventListener } from './useEventListener';

export interface ReplayShortcuts {
  previous: () => void;
  next: () => void;
  first: () => void;
  last: () => void;
  togglePlay: () => void;
  flip: () => void;
  nextTurningPoint: () => void;
  previousTurningPoint: () => void;
}

const KEYS: Record<string, keyof ReplayShortcuts> = {
  ArrowLeft: 'previous',
  ArrowRight: 'next',
  Home: 'first',
  End: 'last',
  ' ': 'togglePlay',
  f: 'flip',
  F: 'flip',
  n: 'nextTurningPoint',
  N: 'nextTurningPoint',
  p: 'previousTurningPoint',
  P: 'previousTurningPoint',
};

/** ← → Home End Space F N P on the replay screen. Ignored while typing. */
export function useKeyboardShortcuts(actions: ReplayShortcuts, enabled: boolean) {
  useEventListener('keydown', (event) => {
    const action = KEYS[event.key];
    const target = event.target as HTMLElement;
    if (!enabled || !action || event.defaultPrevented || /INPUT|SELECT|TEXTAREA/.test(target.tagName)) return;
    actions[action]();
    event.preventDefault();
  });
}

'use client';

// Keeps the screen on while a board is in use (Screen Wake Lock: Chrome, Edge, Safari 16.4+).
// The browser drops the lock whenever the tab is hidden; it is asked for again on return.
// With `idleMs`, the lock lets go after that long without a touch, click or key, so a phone
// left on a table can still sleep, and comes back with the next interaction.
import { useEffect } from 'react';

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
}
type WakeLockNavigator = Navigator & { wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> } };

const ACTIVITY = ['pointerdown', 'keydown'] as const;

/** On a board without a game going on (a review, a finished game): awake until this long without a touch. */
export const BOARD_IDLE_MS = 10 * 60_000;

/** Keeps the screen on while `enabled`; with `idleMs`, only until that long without interaction. */
export function useWakeLock(enabled: boolean, idleMs?: number) {
  useEffect(() => {
    const wakeLock = (navigator as WakeLockNavigator).wakeLock;
    if (!enabled || !wakeLock) return;
    let lock: WakeLockSentinelLike | null = null;
    let wanted = true;
    let idleTimer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;

    const acquire = async () => {
      if (stopped || !wanted || document.hidden || (lock && !lock.released)) return;
      try {
        const next = await wakeLock.request('screen');
        // Stopped or gone idle while asking: give it straight back.
        if (stopped || !wanted) void next.release().catch(() => {});
        else lock = next;
      } catch {
        // Refused (battery saver, no user activation yet, unsupported frame): the screen sleeps as usual.
      }
    };
    const release = () => {
      const held = lock;
      lock = null;
      if (held && !held.released) void held.release().catch(() => {});
    };
    const restartIdle = () => {
      if (!idleMs) return;
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        wanted = false;
        release();
      }, idleMs);
    };
    const onActivity = () => {
      wanted = true;
      restartIdle();
      void acquire();
    };
    const onVisibility = () => {
      if (document.hidden) return;
      restartIdle();
      void acquire();
    };

    void acquire();
    restartIdle();
    document.addEventListener('visibilitychange', onVisibility);
    for (const type of ACTIVITY) window.addEventListener(type, onActivity, { passive: true });
    return () => {
      stopped = true;
      clearTimeout(idleTimer);
      document.removeEventListener('visibilitychange', onVisibility);
      for (const type of ACTIVITY) window.removeEventListener(type, onActivity);
      release();
    };
  }, [enabled, idleMs]);
}

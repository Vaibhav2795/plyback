'use client';

import { useEffect, useRef, useState, useSyncExternalStore, type RefObject } from 'react';
import { cx } from '@/components/ui/cx';
import { useOverlayState } from '@/components/ui/overlays';
import { useScreen } from '@/features/shell/useScreen';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useGameSession } from '@/state/GameSession';
import { KOFI_URL } from './config';
import { KofiButton } from './KofiButton';
import styles from './KofiFloat.module.css';

const HIDDEN_KEY = 'cr:kofi-hidden';
const APPEAR_MS = 2000;

// Hidden for the rest of the session (sessionStorage), shared by everything that reads it.
const listeners = new Set<() => void>();
function hiddenThisSession() {
  try {
    return sessionStorage.getItem(HIDDEN_KEY) === '1';
  } catch {
    return false;
  }
}
function hideForSession() {
  try {
    sessionStorage.setItem(HIDDEN_KEY, '1');
  } catch {
    // Without storage it stays hidden until the page reloads.
  }
  hiddenOverride = true;
  listeners.forEach((listener) => listener());
}
let hiddenOverride = false;
const useHidden = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => hiddenOverride || hiddenThisSession(),
    () => false,
  );

/**
 * Larger screens only: on a phone there's no free corner, so it would always cover something (phones
 * get "Support" in the menu and the footer instead). Not while a player loads, nor in Replay on tablets.
 */
function useAllowedHere() {
  // Phones held either way up.
  const phone = useMediaQuery('(max-width: 600px), (pointer: coarse) and (max-height: 500px)');
  const tablet = useMediaQuery('(max-width: 900px)');
  const screen = useScreen();
  const { tab } = useGameSession();
  if (screen === 'loading' || phone) return false;
  return !(tablet && screen === 'app' && tab === 'review');
}

const SETTLE_MS = 250;

/** True while the page is being scrolled down; false on scroll up and once scrolling stops. */
function useScrollingDown() {
  const [down, setDown] = useState(false);
  useEffect(() => {
    let last = window.scrollY;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onScroll = () => {
      const y = window.scrollY;
      if (Math.abs(y - last) > 4) setDown(y > last);
      last = y;
      clearTimeout(timer);
      timer = setTimeout(() => setDown(false), SETTLE_MS);
    };
    addEventListener('scroll', onScroll, { passive: true });
    return () => {
      removeEventListener('scroll', onScroll);
      clearTimeout(timer);
    };
  }, []);
  return down;
}

const INTERACTIVE = 'a[href], button, input, select, textarea, [role="button"], [tabindex]:not([tabindex="-1"])';

/**
 * True while something clickable sits under the button (a live game card, a list row), so it can
 * step aside instead of covering it. Checked on scroll, resize and whenever the page changes.
 */
function useCoversContent(float: RefObject<HTMLDivElement | null>, active: boolean) {
  const [covers, setCovers] = useState(false);
  useEffect(() => {
    if (!active) return;
    let frame = 0;
    const check = () => {
      frame = 0;
      const own = float.current;
      const box = own?.getBoundingClientRect();
      if (!own || !box?.width) return;
      // Its corners and centre, a little inside the rounded edges.
      const [left, right, top, bottom] = [box.left + 8, box.right - 8, box.top + 8, box.bottom - 8];
      const points = [
        [left, top],
        [right, top],
        [left, bottom],
        [right, bottom],
        [(left + right) / 2, (top + bottom) / 2],
      ];
      setCovers(points.some(([x, y]) => document.elementsFromPoint(x, y).some((under) => !own.contains(under) && under.closest(INTERACTIVE))));
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(check);
    };
    schedule();
    addEventListener('scroll', schedule, { passive: true });
    addEventListener('resize', schedule);
    const changes = new MutationObserver(schedule);
    changes.observe(document.body, { childList: true, subtree: true });
    return () => {
      cancelAnimationFrame(frame);
      removeEventListener('scroll', schedule);
      removeEventListener('resize', schedule);
      changes.disconnect();
    };
  }, [active, float]);
  return active && covers;
}

/** A floating "Buy me a coffee" link, shown two seconds after the page loads, out of the way of anything clickable. */
export function KofiFloat() {
  const [ready, setReady] = useState(false);
  const hidden = useHidden();
  const overlay = useOverlayState();
  const allowed = useAllowedHere();
  const scrollingDown = useScrollingDown();
  const float = useRef<HTMLDivElement>(null);
  const covers = useCoversContent(float, ready && allowed && !overlay);

  useEffect(() => {
    const timer = setTimeout(() => setReady(true), APPEAR_MS);
    return () => clearTimeout(timer);
  }, []);

  if (!KOFI_URL || hidden) return null;
  return (
    <>
      {/* Present from the start (before the button fades in), so pages can keep room for it without jumping. */}
      <span data-kofi-reserve="" hidden />
      {ready && allowed && (
        <>
          {/* Room at the end of the page, so the button never covers the last row. */}
          <div className={styles.spacer} aria-hidden="true" />
          <div ref={float} className={cx(styles.float, (scrollingDown || covers) && styles.away)} hidden={overlay}>
            <KofiButton className={styles.link} aria-label="Support Plyback on Ko-fi">
              <span aria-hidden="true">☕</span>
              <span className={styles.label}> Buy me a coffee</span>
            </KofiButton>
            <button type="button" className={styles.hide} aria-label="Hide" onClick={hideForSession}>
              ×
            </button>
          </div>
        </>
      )}
    </>
  );
}

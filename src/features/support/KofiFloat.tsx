'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useState, useSyncExternalStore } from 'react';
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
 * Every page, except while a player loads, Replay on phones and tablets, and a live broadcast game
 * on phones (their controls take the bottom).
 */
function useAllowedHere() {
  const narrow = useMediaQuery('(max-width: 900px), (pointer: coarse) and (max-height: 500px)');
  const phone = useMediaQuery('(max-width: 600px)');
  const screen = useScreen();
  const pathname = usePathname();
  const { tab } = useGameSession();
  if (screen === 'loading') return false;
  if (phone && pathname.startsWith('/live/broadcast/')) return false;
  return !(narrow && screen === 'app' && tab === 'review');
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

/** A floating "Buy me a coffee" link, shown two seconds after the page loads. */
export function KofiFloat() {
  const [ready, setReady] = useState(false);
  const hidden = useHidden();
  const overlay = useOverlayState();
  const allowed = useAllowedHere();
  const scrollingDown = useScrollingDown();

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
          <div className={cx(styles.float, scrollingDown && styles.away)} hidden={overlay}>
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

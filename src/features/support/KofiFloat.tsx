'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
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

/** Every page, except while a player loads, and Replay on phones and tablets (its controls take the bottom). */
function useAllowedHere() {
  const narrow = useMediaQuery('(max-width: 900px), (pointer: coarse) and (max-height: 500px)');
  const screen = useScreen();
  const { tab } = useGameSession();
  if (screen === 'loading') return false;
  return !(narrow && screen === 'app' && tab === 'review');
}

/** A floating "Buy me a coffee" link, shown two seconds after the page loads. */
export function KofiFloat() {
  const [ready, setReady] = useState(false);
  const hidden = useHidden();
  const overlay = useOverlayState();
  const allowed = useAllowedHere();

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
          <div className={styles.float} hidden={overlay}>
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

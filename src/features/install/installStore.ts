'use client';

// The captured install prompt, and the rules for when the drawer may open by itself.
import { useSyncExternalStore } from 'react';
import { openSheet } from '@/components/ui/overlays';
import { readStorage, writeStorage } from '@/lib/storage';
import { isInAppBrowser, isIos, isMobile, isStandalone } from './environment';

export const INSTALL_SHEET = 'install';
const STATE_KEY = 'cr:install';
const VISITS_KEY = 'cr:visits';
const DAY = 864e5;
const SNOOZE_DAYS = 14;
const MAX_DISMISSALS = 3;

export interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}
declare global {
  interface Window {
    /** Set by the early script in the root layout, before React starts. */
    __plybackInstall?: { prompt: InstallPromptEvent | null; installed: boolean };
  }
}

interface Stored {
  dismissals: number;
  lastDismissed: number;
  installed: boolean;
}
const stored = (): Stored => ({ dismissals: 0, lastDismissed: 0, installed: false, ...readStorage<Partial<Stored>>(STATE_KEY) });

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  window.addEventListener('plyback-install', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('plyback-install', listener);
  };
};
const early = () => (typeof window === 'undefined' ? undefined : window.__plybackInstall);

export const installPrompt = () => early()?.prompt ?? null;
export const useInstallPrompt = () => useSyncExternalStore(subscribe, installPrompt, () => null);

/** Which version of the drawer this browser gets. */
export type InstallVariant = 'prompt' | 'ios' | 'inapp';
export function installVariant(): InstallVariant {
  if (isInAppBrowser()) return 'inapp';
  if (installPrompt()) return 'prompt';
  return isIos() ? 'ios' : 'inapp';
}

/** Installed already, or reported installed by this browser. */
export const isInstalled = () => isStandalone() || stored().installed || !!early()?.installed;
export const useInstalled = () => useSyncExternalStore(subscribe, isInstalled, () => true);

export function markInstalled() {
  writeStorage(STATE_KEY, { ...stored(), installed: true });
  notify();
}

/** "Not now", a swipe down, the backdrop or Esc. */
export function recordDismissal() {
  const state = stored();
  writeStorage(STATE_KEY, { ...state, dismissals: state.dismissals + 1, lastDismissed: Date.now() });
}

/** Counts this visit once per browser session, and returns the total. */
export function countVisit(): number {
  try {
    if (sessionStorage.getItem(VISITS_KEY)) return readStorage<number>(VISITS_KEY) ?? 1;
    sessionStorage.setItem(VISITS_KEY, '1');
  } catch {
    // Private browsing may refuse sessionStorage; count the visit anyway.
  }
  const visits = (readStorage<number>(VISITS_KEY) ?? 0) + 1;
  writeStorage(VISITS_KEY, visits);
  return visits;
}

let shownThisSession = false;

/** Whether the rules allow the drawer to open without being asked for. */
export function allowedToShow(): boolean {
  if (shownThisSession || !isMobile() || isInstalled()) return false;
  const { dismissals, lastDismissed } = stored();
  return dismissals < MAX_DISMISSALS && Date.now() - lastDismissed > SNOOZE_DAYS * DAY;
}

/**
 * Unprompted, the drawer only opens where there is something to do: the browser can
 * install (its prompt may arrive a little later), it is Safari on iOS, or an in-app
 * browser that needs sending elsewhere.
 */
export const worthShowing = () => !!installPrompt() || isIos() || isInAppBrowser();

export function showAutomatically() {
  shownThisSession = true;
  openSheet(INSTALL_SHEET);
}

/** Opens the install drawer now, ignoring the timing rules. */
export const openInstallSheet = () => openSheet(INSTALL_SHEET);

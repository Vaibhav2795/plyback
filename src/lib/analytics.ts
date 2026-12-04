// Privacy-friendly counts through GoatCounter, when NEXT_PUBLIC_GOATCOUNTER is set.
// count.js is loaded with no_onload, so every page view is counted here, once.
import type { LiveChannel } from '@/lib/live/types';
import type { Platform } from '@/types';

/** The full count address, e.g. https://plyback.goatcounter.com/count. Empty disables analytics. */
export const GOATCOUNTER_URL = process.env.NEXT_PUBLIC_GOATCOUNTER?.trim() ?? '';

/** Development only: NEXT_PUBLIC_GOATCOUNTER_DEBUG=1 counts from any address, localhost included. */
export const GOATCOUNTER_DEBUG = process.env.NODE_ENV !== 'production' && process.env.NEXT_PUBLIC_GOATCOUNTER_DEBUG === '1';

/** Only the live site is counted, never localhost or preview deployments. */
const LIVE_HOSTS = new Set(['plyback.xyz', 'www.plyback.xyz']);

export const countingAllowed = () => !!GOATCOUNTER_URL && typeof window !== 'undefined' && (GOATCOUNTER_DEBUG || LIVE_HOSTS.has(window.location.hostname));

export type AnalyticsEvent =
  | `analyse-${Platform}`
  | 'game-replayed'
  | 'pgn-pasted'
  | 'top-players-opened'
  | 'live-lobby-opened'
  | `live-game-opened-${LiveChannel | 'broadcast'}`
  | 'compare-opened'
  | 'kofi-clicked'
  | 'theme-light'
  | 'theme-dark'
  | 'habits-report'
  | 'practice-solved'
  | 'explore-line'
  | 'share-open'
  | 'review-shared-link'
  | 'review-shared-image'
  | 'review-exported-pgn'
  | 'review-reanalysed'
  | 'review-link-invalid'
  | 'install'
  | 'install-drawer-shown'
  | 'install-accepted'
  | 'install-dismissed'
  | 'install-ios-instructions-shown'
  | 'install-link-copied';

const RETRY_MS = 250;
const GIVE_UP_MS = 15_000;
let waiting: GoatCounterCount[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;
let startedWaiting = 0;

function send(vars: GoatCounterCount) {
  try {
    window.goatcounter?.count?.(vars);
  } catch {
    // Analytics must never break the app.
  }
}

/** Sends queued counts once count.js has loaded; gives up quietly if it never does (e.g. an adblocker). */
function flush() {
  timer = undefined;
  if (window.goatcounter?.count) {
    const ready = waiting;
    waiting = [];
    ready.forEach(send);
  } else if (Date.now() - startedWaiting < GIVE_UP_MS) {
    timer = setTimeout(flush, RETRY_MS);
  } else {
    waiting = [];
  }
}

function count(vars: GoatCounterCount) {
  if (!countingAllowed()) return;
  if (window.goatcounter?.count && !waiting.length) return send(vars);
  if (!waiting.length) startedWaiting = Date.now();
  waiting.push(vars);
  timer ??= setTimeout(flush, RETRY_MS);
}

/** Records a named event. No usernames, games or other personal data are sent. */
export function track(event: AnalyticsEvent) {
  count({ path: event, title: event, event: true });
}

/** Records a page view. `path` should come from pagePath(); the title falls back to the path. */
export function trackPageview(path: string, title?: string) {
  count({ path, title: title || path });
}

// Query parameters worth keeping, all short: compare (a, b, as, bs) and share links (li, cc, u, m, ply, side).
const KEPT_PARAMS = new Set(['a', 'b', 'as', 'bs', 'li', 'cc', 'u', 'm', 'ply', 'side']);
const SAFE_VALUE = /^[\w.-]{1,40}$/;

/**
 * The path to count: the pathname plus only known, short, plain query parameters.
 * Anything else (PGNs, tokens, long text) is dropped; the #hash is never included.
 */
export function pagePath(pathname: string, search: string) {
  const kept = new URLSearchParams();
  new URLSearchParams(search).forEach((value, key) => {
    if (KEPT_PARAMS.has(key) && SAFE_VALUE.test(value)) kept.append(key, value);
  });
  const query = kept.toString();
  return pathname + (query ? `?${query}` : '');
}

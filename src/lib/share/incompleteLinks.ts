// Incomplete review links (/r/c/{user}, /r/c/{user}/{yyyy}[/{mm}], /r/c, /r/l, /r) redirect on the
// server with a 308, so people, crawlers and link previews all land somewhere useful.
import { after, NextResponse, type NextRequest } from 'next/server';
import { GOATCOUNTER_URL } from '@/lib/analytics';

const LIVE_HOSTS = new Set(['plyback.xyz', 'www.plyback.xyz']);

/** Keeps campaign params (utm_*) and drops everything else. */
function campaignQuery(request: NextRequest): string {
  const kept = new URLSearchParams();
  request.nextUrl.searchParams.forEach((value, key) => key.startsWith('utm_') && kept.append(key, value));
  const query = kept.toString();
  return query ? `?${query}` : '';
}

/** Counts "review-link-invalid" in GoatCounter from the server, after the response (live site only). */
function countInvalid(request: NextRequest) {
  const host = request.headers.get('host')?.split(':')[0] ?? '';
  if (!GOATCOUNTER_URL || !LIVE_HOSTS.has(host)) return;
  const url = `${GOATCOUNTER_URL}?p=review-link-invalid&t=review-link-invalid&e=true&rnd=${Math.random().toString(36).slice(2)}`;
  after(() => fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(2000) }).catch(() => {}));
}

/** A 308 to `path` (with utm_* kept), counted as an invalid review link. */
export function redirectIncomplete(request: NextRequest, path: string) {
  countInvalid(request);
  return NextResponse.redirect(new URL(`${path}${campaignQuery(request)}`, request.url), 308);
}

/** The player's page for a username from the address, or home when it isn't one. */
export const playerPathFor = (user: string) => (/^[\w-]{1,40}$/.test(user) ? `/player/${encodeURIComponent(user.toLowerCase())}` : '/');

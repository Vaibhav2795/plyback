// Short links to a reviewed game: /r/c/{user}/{yyyy}/{mm}/{id} (Chess.com), /r/l/{id} (Lichess)
// and /r/p?g={compressed PGN} (pasted games), with the review's numbers as display-only params.
import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from 'lz-string';
import { compactPgn } from '@/lib/chess/pgn';
import type { GameRecord } from '@/types';
import { encodePgnFragment } from './links';
import { writeCardParams } from './reviewCard';
import { writeSummary, type ReviewSummary } from './reviewSummary';

/** Longer links break in some apps; pasted games over this offer only the image and PGN. */
export const MAX_LINK_LENGTH = 2000;

export type ReviewTarget =
  { kind: 'chesscom'; user: string; year: number; month: number; id: string } | { kind: 'lichess'; id: string } | { kind: 'pgn'; pgn: string };

/**
 * A Chess.com game id from any of its address formats: /game/live/{id}, /game/daily/{id},
 * /game/{id}, the older /live/game/{id} and /daily/game/{id}, and /analysis/game/live/{id}.
 */
export function chesscomGameId(url: string): string | null {
  return url.match(/chess\.com\/(?:analysis\/)?(?:game\/(?:live\/|daily\/)?|live\/game\/|daily\/game\/)(\d+)/)?.[1] ?? null;
}

/** In development, says why a game could not get its proper link (the caller falls back safely). */
function reportIncomplete(record: GameRecord, missing: string) {
  if (process.env.NODE_ENV !== 'production') console.error(`[plyback] Can't build a Chess.com review link for ${record.url}: missing ${missing}.`);
}

/**
 * Where a game can be found again, or null when it can't be addressed at all. Never partial: a
 * Chess.com game missing its player or end date is addressed by its PGN instead.
 */
export function reviewTarget(record: GameRecord): ReviewTarget | null {
  const lichess = record.url.match(/lichess\.org\/([A-Za-z0-9]{8})/);
  if (lichess && !record.imported) return { kind: 'lichess', id: lichess[1] };
  const id = chesscomGameId(record.url);
  if (id && !record.imported) {
    // Chess.com files games by the month they ended, in UTC.
    const ended = new Date(record.endedAt);
    const user = (record.username ?? '').trim().toLowerCase();
    if (!user) reportIncomplete(record, 'the player');
    else if (!Number.isFinite(ended.getTime()) || ended.getUTCFullYear() < 2000) reportIncomplete(record, 'the date');
    else return { kind: 'chesscom', user, year: ended.getUTCFullYear(), month: ended.getUTCMonth() + 1, id };
  }
  return record.source.pgn?.trim() ? { kind: 'pgn', pgn: compactPgn(record.source.pgn) } : null;
}

/** Where to go instead when a game has no review link: its player's page, or home. */
export function fallbackPath(record: GameRecord): string {
  const user = (record.username ?? '').trim();
  if (!user) return '/';
  return `/${record.source.site === 'lichess' || /lichess\.org/.test(record.url) ? 'lichess' : 'player'}/${encodeURIComponent(user)}`;
}

/** The path and own query of a target, without the summary. */
export function targetPath(target: ReviewTarget): string {
  if (target.kind === 'chesscom') return `/r/c/${encodeURIComponent(target.user)}/${target.year}/${String(target.month).padStart(2, '0')}/${target.id}`;
  if (target.kind === 'lichess') return `/r/l/${target.id}`;
  return `/r/p?g=${compressToEncodedURIComponent(target.pgn)}`;
}

/**
 * The link to share, or tooLong when a pasted game does not fit in a link. It carries the card's
 * data (names, ratings, result, final position…), so its preview image renders without fetching.
 */
export function reviewLink(record: GameRecord, summary: ReviewSummary | null, origin: string, fen: string) {
  const target = reviewTarget(record);
  // No review link for this game: the player's page instead, and the caller says so.
  if (!target) return { url: `${origin}${fallbackPath(record)}`, tooLong: false, fallback: true };
  const path = targetPath(target);
  const [pathname, own = ''] = path.split('?');
  const query = new URLSearchParams(own);
  // Whose side the board is seen from, when it is Black.
  if (record.colour === 'black') query.set('side', 'b');
  if (summary) writeSummary(query, summary);
  writeCardParams(query, record.source, fen);
  // Commas are fine in a query and keep "w=0,1,3" readable.
  const search = query.toString().replace(/%2C/gi, ',');
  const url = `${origin}${pathname}${search ? `?${search}` : ''}`;
  return { url, tooLong: url.length > MAX_LINK_LENGTH, fallback: false };
}

type Query = Record<string, string | string[] | undefined>;
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/** Reads a /r/ route's segments and query back into a target, or null when malformed. */
export function readTarget(kind: string, segments: string[], query: Query): ReviewTarget | null {
  if (kind === 'c') {
    const [user, year, month, id] = segments.map(decodeURIComponent);
    if (!/^[\w-]{1,40}$/.test(user ?? '') || !/^\d{4}$/.test(year ?? '') || !/^(0[1-9]|1[0-2])$/.test(month ?? '') || !/^\d{1,15}$/.test(id ?? '')) return null;
    return { kind: 'chesscom', user: user.toLowerCase(), year: Number(year), month: Number(month), id };
  }
  if (kind === 'l') return /^[A-Za-z0-9]{8}$/.test(segments[0] ?? '') ? { kind: 'lichess', id: segments[0] } : null;
  if (kind === 'p') {
    const pgn = decompressFromEncodedURIComponent(one(query.g) ?? '');
    return pgn && /\d\.\s*\S/.test(pgn) ? { kind: 'pgn', pgn } : null;
  }
  return null;
}

/** The /replay address that opens the target in the app (the format older share links use). */
export function replayAddress(target: ReviewTarget, blackSide: boolean): string {
  const query = new URLSearchParams();
  let hash = '';
  if (target.kind === 'lichess') query.set('li', target.id);
  else if (target.kind === 'chesscom') {
    query.set('cc', target.id);
    query.set('u', target.user);
    query.set('m', `${target.year}-${String(target.month).padStart(2, '0')}`);
  } else hash = `#pgn=${encodePgnFragment(target.pgn)}`;
  query.set('ply', '0');
  if (blackSide) query.set('side', 'b');
  return `/replay?${query}${hash}`;
}

/** Params the preview image uses: the card's data, the side and the summary. */
const CARD_PARAMS = ['wn', 'bn', 'wr', 'br', 'r', 'f', 's', 'tc', 'd', 'side', 'wa', 'ba', 'w', 'b'];

/**
 * The preview image's path: where to find the game (k, u, y, mo, id, or g for a pasted PGN),
 * plus any card params the link carries. With card params the image needs no fetching; a clean
 * address bar link has none, so the image route reads the game itself.
 */
export function reviewImagePath(query: Query, target: ReviewTarget | null): string {
  const out = new URLSearchParams();
  if (target?.kind === 'chesscom') {
    out.set('k', 'c');
    out.set('u', target.user);
    out.set('y', String(target.year));
    out.set('mo', String(target.month).padStart(2, '0'));
    out.set('id', target.id);
  } else if (target?.kind === 'lichess') {
    out.set('k', 'l');
    out.set('id', target.id);
  } else if (target?.kind === 'pgn') {
    out.set('k', 'p');
    out.set('g', one(query.g) ?? compressToEncodedURIComponent(target.pgn));
  }
  for (const key of CARD_PARAMS) {
    const value = one(query[key]);
    if (value && value.length <= 80) out.set(key, value);
  }
  return `/r/og?${out.toString().replace(/%2C/gi, ',')}`;
}

/** Reads reviewImagePath's query back into a target. */
export function readImageTarget(query: Query): ReviewTarget | null {
  const k = one(query.k);
  if (k === 'c') return readTarget('c', [one(query.u) ?? '', one(query.y) ?? '', one(query.mo) ?? '', one(query.id) ?? ''], query);
  if (k === 'l') return readTarget('l', [one(query.id) ?? ''], query);
  if (k === 'p') return readTarget('p', [], query);
  return null;
}

// ── The address bar ─────────────────────────────────────────────────────────────────────────────
// Every open review has a clean, shareable address: the target path, ?side=b when the board is
// seen from Black, and ?m={ply} for the move on the board. No preview params.

/** The address of a review at a move: /r/c/hikaru/2026/11/123?side=b&m=24. */
export function reviewUrl(record: GameRecord, ply = 0): string {
  const target = reviewTarget(record);
  if (!target) return fallbackPath(record);
  const [pathname, own = ''] = targetPath(target).split('?');
  const query = new URLSearchParams(own);
  if (record.colour === 'black') query.set('side', 'b');
  if (ply > 0) query.set('m', String(ply));
  const search = query.toString();
  return `${pathname}${search ? `?${search}` : ''}`;
}

/** The move asked for by ?m, or 0. */
export function plyFromQuery(query: Query): number {
  const value = Number(one(query.m));
  return Number.isInteger(value) && value > 0 && value < 2000 ? value : 0;
}

/** Whether an address (path and query) is this review's, whatever the move (and, if asked, side). */
export function isReviewAddress(record: GameRecord, pathname: string, search: string, { ignoreSide = false } = {}): boolean {
  // A game without a review link has no address of its own (reviewUrl gives its player's page).
  if (!reviewTarget(record)) return false;
  const strip = (url: string) => {
    const [path, query = ''] = url.split('?');
    const params = new URLSearchParams(query);
    params.delete('m');
    if (ignoreSide) params.delete('side');
    params.sort();
    return `${decodeURIComponent(path).toLowerCase()}?${params}`;
  };
  return strip(reviewUrl(record)) === strip(`${pathname}${search.startsWith('?') || !search ? search : `?${search}`}`);
}

/** Whether two targets name the same game (never, when either is missing). */
export function sameTarget(a: ReviewTarget | null, b: ReviewTarget | null): boolean {
  if (!a || !b) return false;
  if (a.kind === 'chesscom' && b.kind === 'chesscom') return a.id === b.id;
  if (a.kind === 'lichess' && b.kind === 'lichess') return a.id === b.id;
  if (a.kind === 'pgn' && b.kind === 'pgn') return compactPgn(a.pgn) === compactPgn(b.pgn);
  return false;
}

/** Paths at the top level that are Plyback's own, never Lichess game ids. */
const RESERVED = new Set(['player', 'lichess', 'replay', 'compare', 'r']);

/**
 * plyback.xyz/{Lichess id}, /{id}/white or /{id}/black → /r/l/{id}. Lichess game ids are 8
 * characters; a 12-character id (a player's own game link) is the game id plus 4 more.
 */
export function lichessShortcut(id: string, colour?: string): string | null {
  if (!/^[A-Za-z0-9]{8}([A-Za-z0-9]{4})?$/.test(id) || RESERVED.has(id.toLowerCase())) return null;
  if (colour !== undefined && colour !== 'white' && colour !== 'black') return null;
  return `/r/l/${id.slice(0, 8)}${colour === 'black' ? '?side=b' : ''}`;
}

// Server side of /api/explorer/masters: asks the Lichess Masters database with our token
// (LICHESS_TOKEN, never sent to the browser). Each position is kept for 7 days (the database
// changes rarely), in memory and in Next's data cache. Calls to Lichess go one at a time with a
// short gap, and pause for a minute after a 429.
import { parseMasterPosition, type MasterPosition } from '@/lib/api/explorer';
import { MASTERS_MOVES } from '@/config/book';
import { API_HEADERS } from '@/lib/site';

export const MASTERS_TTL_S = 7 * 24 * 3600;
const MIN_GAP_MS = 250;
const RATE_LIMIT_PAUSE_MS = 60_000;
const MEMORY_LIMIT = 5000;

export class MastersRateLimited extends Error {}

/** A FEN as the database is asked for it: no move counters. Null when it isn't a FEN. */
export function normaliseFen(fen: string | null): string | null {
  const text = (fen ?? '').trim();
  if (text.length > 100) return null;
  const match = text.match(/^([1-8pnbrqkPNBRQK]+(?:\/[1-8pnbrqkPNBRQK]+){7}) ([wb]) (-|[KQkq]{1,4}) (-|[a-h][36])(?: \d+ \d+)?$/);
  return match ? `${match[1]} ${match[2]} ${match[3]} ${match[4]} 0 1` : null;
}

const memory = new Map<string, { at: number; position: MasterPosition }>();
const inFlight = new Map<string, Promise<MasterPosition>>();
let queue: Promise<unknown> = Promise.resolve();
let lastCall = 0;
let pausedUntil = 0;

function remember(fen: string, position: MasterPosition) {
  if (memory.size >= MEMORY_LIMIT) memory.delete(memory.keys().next().value as string);
  memory.set(fen, { at: Date.now(), position });
}

async function ask(fen: string): Promise<MasterPosition> {
  const wait = lastCall + MIN_GAP_MS - Date.now();
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  if (Date.now() < pausedUntil) throw new MastersRateLimited();
  lastCall = Date.now();
  const token = process.env.LICHESS_TOKEN?.trim();
  const response = await fetch(`https://explorer.lichess.ovh/masters?fen=${encodeURIComponent(fen)}&topGames=15&moves=${MASTERS_MOVES}`, {
    headers: { ...API_HEADERS, Accept: 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    next: { revalidate: MASTERS_TTL_S },
    signal: AbortSignal.timeout(8000),
  });
  if (response.status === 429) {
    pausedUntil = Date.now() + RATE_LIMIT_PAUSE_MS;
    throw new MastersRateLimited();
  }
  if (!response.ok) throw new Error(`Explorer answered ${response.status}`);
  return parseMasterPosition(await response.json());
}

/** The database's answer for a normalised FEN. Concurrent asks for one position share a call. */
export function getMasters(fen: string): Promise<MasterPosition> {
  const known = memory.get(fen);
  if (known && Date.now() - known.at < MASTERS_TTL_S * 1000) return Promise.resolve(known.position);
  const pending = inFlight.get(fen);
  if (pending) return pending;
  const call = queue
    .catch(() => undefined)
    .then(() => ask(fen))
    .then((position) => {
      remember(fen, position);
      return position;
    })
    .finally(() => inFlight.delete(fen));
  queue = call.catch(() => undefined);
  inFlight.set(fen, call);
  return call;
}

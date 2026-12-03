// Builds the live lobby from Lichess on the server, so many visitors share one set of requests.
// At most two requests at a time (TV and broadcasts, each in sequence), the result is kept for
// 30 seconds, and a 429 pauses everything for a minute while the last lobby keeps being served.
import { API_HEADERS } from '@/lib/site';
import { asObject, asString } from '@/lib/api/parse';
import { mergeGames, parseTvGame } from './parse';
import { weeklyViews } from './popularity';
import { parseTopBroadcasts, rankTournaments, roughRank, roundStats, shownRound, type LiveTournament } from './tournaments';
import { LIVE_CHANNELS, type LiveGame, type LiveLobby } from './types';

const BASE = 'https://lichess.org';
/** How long one lobby is served before it is rebuilt. */
export const LOBBY_TTL_MS = 30_000;
/** Past this, a lobby is too old to serve while a new one is built. */
const STALE_LIMIT_MS = 5 * 60_000;
const RATE_LIMIT_PAUSE_MS = 60_000;
const GAMES_PER_CHANNEL = 12;
/** The active broadcasts list is fetched at most once a minute. */
export const TOP_TTL_MS = 60_000;
/** A live round's details (live games, top board) are refreshed each minute… */
const LIVE_ROUND_TTL_MS = 60_000;
/** …a finished or upcoming round's players don't change, so they are kept longer. */
const OTHER_ROUND_TTL_MS = 20 * 60_000;
/** Tournaments shown, each with its round's details (one request each when not cached). */
export const MAX_TOURNAMENTS = 20;

export class RateLimited extends Error {}

let pausedUntil = 0;

async function get(url: string, accept: string, init: RequestInit = {}): Promise<string> {
  if (Date.now() < pausedUntil) throw new RateLimited('Lichess asked us to slow down');
  const response = await fetch(url, {
    ...init,
    headers: { ...API_HEADERS, Accept: accept, ...init.headers },
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  });
  if (response.status === 429) {
    pausedUntil = Date.now() + RATE_LIMIT_PAUSE_MS;
    throw new RateLimited('Lichess asked us to slow down');
  }
  if (!response.ok) throw new Error(`Lichess answered ${response.status} for ${new URL(url).pathname}`);
  return response.text();
}

function ndjson(text: string): unknown[] {
  const out: unknown[] = [];
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    try {
      out.push(JSON.parse(line));
    } catch {
      // A broken line loses one game, not the lobby.
    }
  }
  return out;
}

const NDJSON = 'application/x-ndjson';
const notNull = <T>(value: T | null): value is T => value !== null;

/** TV games: each channel's best ongoing games plus each channel's current main game. */
async function tvGames(): Promise<{ games: LiveGame[]; featured: string[] }> {
  const channels = asObject(JSON.parse(await get(`${BASE}/api/tv/channels`, 'application/json')));
  const featured = LIVE_CHANNELS.map((channel) => asString(asObject(channels[channel]).gameId)).filter((id): id is string => !!id);
  const lists: LiveGame[][] = [];
  for (const channel of LIVE_CHANNELS) {
    const text = await get(`${BASE}/api/tv/${channel}?nb=${GAMES_PER_CHANNEL}&moves=true&clocks=true&tags=false&opening=false`, NDJSON).catch((error) => {
      if (error instanceof RateLimited) throw error;
      return '';
    });
    lists.push(
      ndjson(text)
        .map((game) => parseTvGame(game, channel))
        .filter(notNull),
    );
  }
  // A channel's main game is nearly always in its list; fetch any that aren't, in one request.
  const listed = new Set(lists.flat().map((game) => game.id));
  const missing = featured.filter((id) => !listed.has(id));
  if (missing.length) {
    const text = await get(`${BASE}/api/games/export/_ids?moves=true&clocks=true&tags=false`, NDJSON, { method: 'POST', body: missing.join(',') }).catch(
      () => '',
    );
    lists.push(
      ndjson(text)
        .map((game) => {
          const parsed = parseTvGame(game);
          const channel = LIVE_CHANNELS.find((c) => asString(asObject(channels[c]).gameId) === parsed?.id);
          return parsed && channel ? { ...parsed, channels: [channel] } : parsed;
        })
        .filter(notNull),
    );
  }
  return { games: mergeGames(lists), featured };
}

let top: { at: number; list: LiveTournament[] } | null = null;
const rounds = new Map<string, { at: number; data: unknown }>();

/** A round's details, from the cache when fresh enough. Null when Lichess didn't answer. */
async function roundDetails(id: string, ongoing: boolean, now: number): Promise<unknown | null> {
  const known = rounds.get(id);
  if (known && now - known.at < (ongoing ? LIVE_ROUND_TTL_MS : OTHER_ROUND_TTL_MS)) return known.data;
  const text = await get(`${BASE}/api/broadcast/-/-/${id}`, 'application/json').catch((error) => {
    if (error instanceof RateLimited) throw error;
    return '';
  });
  if (!text) return known?.data ?? null;
  const data: unknown = JSON.parse(text);
  rounds.set(id, { at: now, data });
  // Old rounds go once there are many.
  if (rounds.size > 200) for (const [key, value] of rounds) if (now - value.at > OTHER_ROUND_TTL_MS) rounds.delete(key);
  return data;
}

/**
 * Lichess's active broadcasts (/api/broadcast/top), ranked: the first 20 in a rough order get
 * their round's details (average rating, GMs, live games, top board), then the final ranking.
 */
async function topBroadcasts(now: number): Promise<LiveTournament[]> {
  if (!top || now - top.at >= TOP_TTL_MS) top = { at: now, list: parseTopBroadcasts(JSON.parse(await get(`${BASE}/api/broadcast/top`, 'application/json'))) };
  return top.list;
}

/** Whether a tour id is one of Lichess's active broadcasts (so only real events are counted). */
export async function isActiveTour(id: string): Promise<boolean> {
  return (await topBroadcasts(Date.now())).some((t) => t.id === id);
}

async function tournaments(): Promise<{ list: LiveTournament[]; more: number }> {
  const now = Date.now();
  await topBroadcasts(now);
  if (!top) return { list: [], more: 0 };
  const views = await weeklyViews(now).catch(() => ({}) as Record<string, number>);
  const chosen = roughRank(top.list).slice(0, MAX_TOURNAMENTS);
  const list: LiveTournament[] = [];
  for (const t of chosen) {
    const round = shownRound(t);
    const data = await roundDetails(round.id, round.ongoing, now);
    list.push({ ...t, views: views[t.id] ?? 0, stats: data ? roundStats(data, t, now) : null });
  }
  return { list: rankTournaments(list), more: top.list.length - list.length };
}

/**
 * Fetches a fresh lobby: TV games and broadcasts in two lanes side by side (each one request at a
 * time, so never more than two at once). One part failing still gives the other.
 */
export async function buildLobby(): Promise<LiveLobby> {
  const [tv, tours] = await Promise.allSettled([tvGames(), tournaments()]);
  if (tv.status === 'rejected' && tours.status === 'rejected') {
    throw tv.reason instanceof RateLimited || tours.reason instanceof RateLimited
      ? new RateLimited('Lichess asked us to slow down')
      : new Error('Lichess could not be reached');
  }
  // TV games are the lobby: a rate limit there fails it, so the last good one is served.
  if (tv.status === 'rejected' && tv.reason instanceof RateLimited) throw tv.reason;
  const games = tv.status === 'fulfilled' ? tv.value : null;
  return {
    fetchedAt: Date.now(),
    games: games?.games ?? [],
    featured: games?.featured ?? [],
    tournaments: tours.status === 'fulfilled' ? tours.value.list : [],
    moreTournaments: tours.status === 'fulfilled' ? tours.value.more : 0,
  };
}

let cached: LiveLobby | null = null;
let building: Promise<LiveLobby> | null = null;

function rebuild(): Promise<LiveLobby> {
  building ??= buildLobby()
    .then((lobby) => (cached = lobby))
    .finally(() => (building = null));
  return building;
}

/**
 * The lobby, at most 30 seconds old when Lichess is reachable. A lobby up to 5 minutes old is
 * served at once while a fresh one is built, so no visitor waits on Lichess after the first.
 */
export async function getLobby(): Promise<LiveLobby> {
  const age = cached ? Date.now() - cached.fetchedAt : Infinity;
  if (cached && age < LOBBY_TTL_MS) return cached;
  if (cached && age < STALE_LIMIT_MS) {
    rebuild().catch(() => {});
    return cached;
  }
  return rebuild();
}

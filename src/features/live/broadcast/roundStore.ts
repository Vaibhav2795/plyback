'use client';

// One broadcast round in the browser: a single stream of its PGN
// (/api/stream/broadcast/round/{id}.pgn sends every board, then a board's whole PGN each time it
// gets a move), shared by the game being watched and the strip of the round's other boards.
// The round's details (federations, FIDE ids) are fetched once, and the standings when a game
// ends. Switching boards keeps the stream: it closes 10 seconds after the last page leaves.
// The round's details are fetched again every minute while the page is visible, for each board's
// think time (how long the side to move has been thinking), which runs the clocks.
import { useSyncExternalStore } from 'react';
import { asArray, asNumber, asObject, asString } from '@/lib/api/parse';
import { feedFromPgn, type Feed } from '@/lib/live/feed';
import { thinkKey, type ThinkSample } from '@/lib/live/timing';
import { pause, untilVisible, whileVisible } from '@/lib/visibility';

const BASE = 'https://lichess.org';
const RATE_LIMIT_MS = 60_000;
const MAX_BACKOFF_MS = 60_000;
const CLOSE_AFTER_MS = 10_000;
/** How often the round's details (and so the think times) are fetched again. */
const RESYNC_MS = 60_000;

export interface RoundBoard {
  id: string;
  /** Board number in the round, from the Round tag ("2.3" is board 3). */
  board: number;
  feed: Feed;
  pgn: string;
  /**
   * When its newest move reached us (ms); null when the board was already like this when the page
   * first saw it, so how long ago that move was played is unknown.
   */
  receivedAt: number | null;
  /** Made from the round's pairings, before the stream sent the game. */
  pairing?: boolean;
}

export interface RoundPlayer {
  fed?: string;
  fideId?: number;
}

export interface Standing {
  rank: number;
  name: string;
  title?: string;
  rating?: number;
  fed?: string;
  score: number;
  played: number;
}

export interface RoundState {
  status: 'connecting' | 'live' | 'error' | 'missing';
  boards: RoundBoard[];
  tour: { id: string; name: string; url: string } | null;
  /** The event's time control as written in its details ("40 moves in 90 min f.b. …"), if given. */
  timeControl: string | null;
  roundName: string;
  /** Federation and FIDE id by player name. */
  players: Record<string, RoundPlayer>;
  standings: Standing[] | null;
  /** Think time per board, from the round's details. */
  think: Record<string, ThinkSample>;
  /** The broadcast's deliberate delay in seconds, when it says. */
  delay: number | null;
  /** When the round is scheduled to start (ms), if it says. */
  startsAt: number | null;
  /** Each board's current position by game id, from the round's details: shown when its PGN can't be read to the end. */
  fens: Record<string, string>;
}

/** Splits streamed text into complete PGNs (games end with two blank lines) and the rest. */
export function splitPgns(buffer: string): { games: string[]; rest: string } {
  const parts = buffer.split(/\n\s*\n\s*\n/);
  const rest = parts.pop() ?? '';
  return { games: parts.map((p) => p.trim()).filter((p) => p.startsWith('[')), rest };
}

/** A board's chapter id, from its GameURL (or Site) tag. */
export function boardIdOf(pgn: string): string | null {
  const url = pgn.match(/^\[GameURL "([^"]+)"\]/m)?.[1] ?? pgn.match(/^\[Site "(https:\/\/lichess\.org\/[^"]+)"\]/m)?.[1];
  return url?.match(/\/([A-Za-z0-9]{8})\/?$/)?.[1] ?? null;
}

/** "2.3" → 3. */
export const boardNumberOf = (pgn: string) => Number(pgn.match(/^\[Round "[^".]*\.(\d+)"\]/m)?.[1]) || 0;

/** Each board's think time from the round's details (/api/broadcast/-/-/{id}), stamped `at`. */
export function parseThinkTimes(data: unknown, at: number): Record<string, ThinkSample> {
  const out: Record<string, ThinkSample> = {};
  for (const value of asArray(asObject(data).games)) {
    const game = asObject(value);
    const id = asString(game.id);
    const fen = asString(game.fen);
    const thinkTime = asNumber(game.thinkTime);
    if (id && fen && thinkTime != null && asString(game.status) === '*') out[id] = { key: thinkKey(fen), thinkTime, fetchedAt: at };
  }
  return out;
}

/** Each board's current position from the round's details. */
export function parseLatestFens(data: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  for (const value of asArray(asObject(data).games)) {
    const game = asObject(value);
    const id = asString(game.id);
    const fen = asString(game.fen);
    if (id && fen) out[id] = fen;
  }
  return out;
}

/**
 * The round's games as PGNs with no moves, from its details: a round that hasn't started has its
 * pairings there before the stream sends anything. Each gets the players' names, titles, ratings
 * and FIDE ids, its board number (its place in the list) and its address.
 */
export function pairingPgns(data: unknown): string[] {
  const body = asObject(data);
  const roundUrl = asString(asObject(body.round).url) ?? '';
  return asArray(body.games).flatMap((value, i) => {
    const game = asObject(value);
    const id = asString(game.id);
    const [white, black] = asArray(game.players).map(asObject);
    if (!id || !white || !black) return [];
    const tags: [string, string | number | undefined][] = [
      ['Round', `?.${i + 1}`],
      ['White', asString(white.name) ?? 'White'],
      ['Black', asString(black.name) ?? 'Black'],
      ['Result', asString(game.status) && asString(game.status) !== '*' ? asString(game.status) : '*'],
      ['WhiteTitle', asString(white.title)],
      ['BlackTitle', asString(black.title)],
      ['WhiteElo', asNumber(white.rating)],
      ['BlackElo', asNumber(black.rating)],
      ['WhiteFideId', asNumber(white.fideId)],
      ['BlackFideId', asNumber(black.fideId)],
      ['GameURL', roundUrl ? `${roundUrl}/${id}` : `https://lichess.org/broadcast/-/-/-/${id}`],
    ];
    const head = tags.flatMap(([key, v]) => (v == null || v === '' ? [] : [`[${key} "${String(v).replace(/"/g, "'")}"]`]));
    return [`${head.join('\n')}\n\n*`];
  });
}

/** Standings from /broadcast/{tourId}/players, or null when the broadcast gives none. */
export function parseStandings(data: unknown): Standing[] | null {
  const rows = asArray(data)
    .map(asObject)
    .filter((row) => asString(row.name) && asNumber(row.score) != null)
    .map((row, i) => ({
      rank: asNumber(row.rank) ?? i + 1,
      name: asString(row.name) as string,
      title: asString(row.title),
      rating: asNumber(row.rating),
      fed: asString(row.fed),
      score: asNumber(row.score) as number,
      played: asNumber(row.played) ?? 0,
    }));
  return rows.length ? rows.sort((a, b) => a.rank - b.rank) : null;
}

interface Store {
  state: RoundState;
  /** The last standings request failed (a 429, a network error): try again on the next refresh. */
  standingsFailed?: boolean;
  listeners: Set<() => void>;
  users: number;
  controller: AbortController | null;
  closeTimer?: ReturnType<typeof setTimeout>;
  resyncTimer?: ReturnType<typeof setInterval>;
  subscribe: (listener: () => void) => () => void;
  snapshot: () => RoundState;
}

const stores = new Map<string, Store>();

const empty = (): RoundState => ({
  status: 'connecting',
  boards: [],
  tour: null,
  timeControl: null,
  roundName: '',
  players: {},
  standings: null,
  think: {},
  delay: null,
  startsAt: null,
  fens: {},
});

function update(store: Store, patch: Partial<RoundState>) {
  store.state = { ...store.state, ...patch };
  store.listeners.forEach((listener) => listener());
}

/** `pairing`: a game from the round's details, kept only until the stream sends the real one. */
function setBoard(store: Store, pgn: string, pairing = false) {
  const id = boardIdOf(pgn);
  if (!id) return;
  const known = store.state.boards.find((b) => b.id === id);
  if (known?.pgn === pgn || (pairing && known)) return;
  const feed = feedFromPgn(pgn);
  // A new move restarts the thinking; the same moves again (a fixed tag, a result) don't. A game
  // the stream sends for the first time (opening the page, even after its pairing was shown) didn't
  // get its last move just now, so it has no arrival time.
  const firstSight = !known || (known.pairing && !pairing);
  const receivedAt = firstSight ? null : known.feed.moves.length === feed.moves.length ? known.receivedAt : Date.now();
  const board: RoundBoard = { id, board: boardNumberOf(pgn), pgn, feed, receivedAt, ...(pairing && { pairing: true }) };
  const boards = known ? store.state.boards.map((b) => (b.id === id ? board : b)) : [...store.state.boards, board].sort((a, b) => a.board - b.board);
  update(store, { boards, status: 'live' });
  // A game just ended: the standings have changed.
  if (known && !known.feed.result && board.feed.result) loadStandings(store);
}

async function loadStandings(store: Store) {
  const tour = store.state.tour;
  if (!tour) return;
  try {
    // Through our server: Lichess allows this one from localhost only (see the route).
    const response = await fetch(`/api/broadcast/players?tour=${encodeURIComponent(tour.id)}`);
    // A 404 means the broadcast has no standings; anything else not OK is worth another try.
    store.standingsFailed = !response.ok && response.status !== 404;
    if (response.ok) update(store, { standings: parseStandings(await response.json()) });
  } catch {
    // The standings are extra; the round works without them. Asked again on the next refresh.
    store.standingsFailed = true;
  }
}

async function loadDetails(store: Store, round: string, first: boolean) {
  try {
    const response = await fetch(`${BASE}/api/broadcast/-/-/${round}`);
    if (!response.ok) return;
    const json: unknown = await response.json();
    const think = parseThinkTimes(json, Date.now());
    const data = asObject(json);
    const tour = asObject(data.tour);
    const players: Record<string, RoundPlayer> = {};
    for (const game of asArray(data.games))
      for (const value of asArray(asObject(game).players)) {
        const player = asObject(value);
        const name = asString(player.name);
        if (name) players[name] = { fed: asString(player.fed), fideId: asNumber(player.fideId) };
      }
    update(store, {
      tour: asString(tour.id) ? { id: asString(tour.id) as string, name: asString(tour.name) ?? '', url: asString(tour.url) ?? `${BASE}/broadcast` } : null,
      roundName: asString(asObject(data.round).name) ?? '',
      timeControl: asString(asObject(tour.info).tc) ?? null,
      players,
      think,
      delay: asNumber(asObject(data.round).delay) ?? null,
      startsAt: asNumber(asObject(data.round).startsAt) ?? null,
      fens: parseLatestFens(json),
    });
    // Games the stream hasn't sent yet (a round not started): shown from the pairings until it does.
    const known = new Set(store.state.boards.map((b) => b.id));
    for (const pgn of pairingPgns(json)) if (!known.has(boardIdOf(pgn) ?? '')) setBoard(store, pgn, true);
    if (first || store.standingsFailed) loadStandings(store);
  } catch {
    // Names and boards still come from the stream.
  }
}

/** Follows the round's stream. Closed while the tab is hidden and reopened when it is back (see lib/visibility). */
async function follow(store: Store, round: string, signal: AbortSignal) {
  let failures = 0;
  while (!signal.aborted) {
    await untilVisible(signal);
    if (signal.aborted) return;
    let delay: number;
    const connection = whileVisible(signal);
    try {
      const response = await fetch(`${BASE}/api/stream/broadcast/round/${round}.pgn`, { signal: connection.signal });
      if (response.status === 404) return update(store, { status: 'missing' });
      if (!response.ok || !response.body) throw Object.assign(new Error(), { status: response.status });
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      for (;;) {
        const { done, value } = await reader.read();
        buffer += done ? '\n\n\n' : decoder.decode(value, { stream: true });
        const { games, rest } = splitPgns(buffer);
        buffer = rest;
        games.forEach((pgn) => setBoard(store, pgn));
        failures = 0;
        if (done) break;
      }
      // The stream ends with the round; otherwise reconnect.
      if (store.state.boards.length && store.state.boards.every((b) => b.feed.result)) return;
      delay = Math.min(MAX_BACKOFF_MS, 2000 * 2 ** failures++);
    } catch (error) {
      if (signal.aborted) return;
      // Hidden: closed on purpose. Catch up on what was missed, then reconnect when it is back.
      if (connection.hidden()) {
        failures = 0;
        await untilVisible(signal);
        if (!signal.aborted) loadDetails(store, round, false);
        continue;
      }
      const status = (error as { status?: number }).status;
      delay = status === 429 ? RATE_LIMIT_MS : Math.min(MAX_BACKOFF_MS, 2000 * 2 ** failures++);
      if (!store.state.boards.length) update(store, { status: 'error' });
    } finally {
      connection.dispose();
    }
    await pause(delay + Math.random() * 1000, signal);
  }
}

function storeFor(round: string): Store {
  const existing = stores.get(round);
  if (existing) return existing;
  const store: Store = {
    state: empty(),
    listeners: new Set(),
    users: 0,
    controller: null,
    subscribe: (listener) => {
      store.listeners.add(listener);
      clearTimeout(store.closeTimer);
      if (store.users++ === 0 && !store.controller) {
        store.controller = new AbortController();
        loadDetails(store, round, true);
        follow(store, round, store.controller.signal);
        store.resyncTimer = setInterval(() => {
          if (!document.hidden) loadDetails(store, round, false);
        }, RESYNC_MS);
      }
      return () => {
        store.listeners.delete(listener);
        if (--store.users === 0)
          store.closeTimer = setTimeout(() => {
            store.controller?.abort();
            store.controller = null;
            clearInterval(store.resyncTimer);
            stores.delete(round);
          }, CLOSE_AFTER_MS);
      };
    },
    snapshot: () => store.state,
  };
  stores.set(round, store);
  return store;
}

/** The round, live. */
export function useRound(round: string): RoundState {
  const store = storeFor(round);
  return useSyncExternalStore(store.subscribe, store.snapshot, store.snapshot);
}

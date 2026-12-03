'use client';

// The live lobby in the browser, shared by /live and the home page's strip. It refreshes every
// 60s while a page using it is open and visible, and pauses while the tab is hidden. Updates from
// the games stream and the position poll (liveUpdates.ts) are laid over the last lobby.
import { useSyncExternalStore } from 'react';
import type { LiveGame, LiveLobby } from '@/lib/live/types';

export const REFRESH_MS = 60_000;

/** What the stream and the poll learned about a game since the lobby was fetched. */
export type GameUpdate = Partial<Pick<LiveGame, 'fen' | 'lastMove' | 'ply' | 'clockAt' | 'result' | 'termination' | 'white' | 'black'>>;

export interface LiveState {
  lobby: LiveLobby | null;
  /** Set when the last refresh failed; the previous lobby, if any, is still shown. */
  error: string;
  loading: boolean;
  updates: Record<string, GameUpdate>;
}

let state: LiveState = { lobby: null, error: '', loading: false, updates: {} };
const listeners = new Set<() => void>();
let users = 0;
let timer: ReturnType<typeof setInterval> | undefined;
let lastFetch = 0;
let inFlight: Promise<void> | null = null;

function set(next: Partial<LiveState>) {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
}

/** TV games shown as finished: dropped from the lobby at its next refresh. */
const finished = new Set<string>();

/** The lobby as received, without the TV games already shown as finished. */
function withoutFinished(lobby: LiveLobby): LiveLobby {
  const games = lobby.games.filter((game) => !finished.has(game.id));
  for (const game of games) if (game.result) finished.add(game.id);
  return { ...lobby, games };
}

/** Keeps only updates newer than the lobby's own data. */
function freshUpdates(lobby: LiveLobby, updates: Record<string, GameUpdate>) {
  const byId = new Map(lobby.games.map((game) => [game.id, game]));
  const kept: Record<string, GameUpdate> = {};
  for (const [id, update] of Object.entries(updates)) {
    const game = byId.get(id);
    if (game && ((update.ply ?? 0) > game.ply || (update.result && !game.result))) kept[id] = update;
  }
  return kept;
}

export function refreshLobby(): Promise<void> {
  inFlight ??= (async () => {
    lastFetch = Date.now();
    set({ loading: true });
    try {
      const response = await fetch('/api/live');
      const body = await response.json().catch(() => ({}));
      if (!response.ok || !body.games) throw new Error(body.error || "Live games couldn't be loaded from Lichess.");
      const lobby = withoutFinished(body as LiveLobby);
      set({ lobby, error: '', loading: false, updates: freshUpdates(lobby, state.updates) });
    } catch (error) {
      set({ error: error instanceof Error ? error.message : "Live games couldn't be loaded.", loading: false });
    } finally {
      inFlight = null;
    }
  })();
  return inFlight;
}

function onVisibility() {
  if (!document.hidden && Date.now() - lastFetch >= REFRESH_MS) refreshLobby();
}

function start() {
  if (!state.lobby || Date.now() - lastFetch >= REFRESH_MS) refreshLobby();
  timer = setInterval(() => !document.hidden && refreshLobby(), REFRESH_MS);
  document.addEventListener('visibilitychange', onVisibility);
}

function stop() {
  clearInterval(timer);
  document.removeEventListener('visibilitychange', onVisibility);
}

/** Subscribing also keeps the lobby refreshing, while at least one page uses it. Stable, so React subscribes once. */
function subscribe(listener: () => void) {
  listeners.add(listener);
  if (users++ === 0) start();
  return () => {
    listeners.delete(listener);
    if (--users === 0) stop();
  };
}

const snapshot = () => state;

export function useLiveLobby(): LiveState {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

/** Records what the stream or poll learned about a game. */
export function applyUpdate(id: string, update: GameUpdate) {
  const current = state.updates[id];
  // Never step back to an older position.
  if (current?.ply != null && update.ply != null && update.ply < current.ply) return;
  if (update.result) finished.add(id);
  set({ updates: { ...state.updates, [id]: { ...current, ...update } } });
}

/** A game as last known: the lobby's copy with any newer update laid over it. */
export const withUpdate = (game: LiveGame, updates: Record<string, GameUpdate>): LiveGame => {
  const update = updates[game.id];
  return update ? { ...game, ...update } : game;
};

/** Current state, outside React. */
export const liveState = () => state;

// ── One shared clock tick for every running clock on the page ─────────────────────────────────

let now = Date.now();
const tickers = new Set<() => void>();
let tick: ReturnType<typeof setInterval> | undefined;

function subscribeToTick(listener: () => void) {
  tickers.add(listener);
  if (tickers.size === 1) {
    now = Date.now();
    tick = setInterval(() => {
      now = Date.now();
      tickers.forEach((t) => t());
    }, 1000);
  }
  return () => {
    tickers.delete(listener);
    if (!tickers.size) clearInterval(tick);
  };
}

const currentTime = () => now;
const noTime = () => 0;

/** The time, updated each second while any component is using it. */
export function useNow(): number {
  return useSyncExternalStore(subscribeToTick, currentTime, noTime);
}

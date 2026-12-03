'use client';

// Keeps the visible lobby cards current, without one connection per game:
// - One shared stream (POST /api/stream/games/{streamId}) of the visible games' starts and
//   finishes, so a finished game shows its result at once. New ids join it with …/add.
// - One batched request (POST /api/games/export/_ids) every 15s for the visible games' moves and
//   clocks, which the stream doesn't carry. Lichess delays ongoing games there by 3 moves, so a
//   card only moves forward when that is newer than what it shows.
// Only games on screen (IntersectionObserver) are watched, at most 30. Both reconnect with backoff
// and wait at least a minute after a 429. Both stop while the tab is hidden.
import { useEffect, type RefObject } from 'react';
import { parseStatusEvent, parseTvGame } from '@/lib/live/parse';
import type { LiveGame } from '@/lib/live/types';
import { applyUpdate, liveState } from './liveStore';

const BASE = 'https://lichess.org';
const MAX_WATCHED = 30;
/** A stream that has had this many ids added is replaced by a fresh one with only the visible ones. */
const MAX_STREAMED = 90;
const POLL_MS = 15_000;
const RATE_LIMIT_MS = 60_000;
const MAX_BACKOFF_MS = 60_000;

class RateLimited extends Error {}

const visible = new Set<string>();
const games = new Map<string, Pick<LiveGame, 'id' | 'kind'>>();

/** The games to watch: visible, still being played, Lichess games (broadcast boards aren't). */
function wanted(): string[] {
  const { updates, lobby } = liveState();
  const results = new Map(lobby?.games.map((game) => [game.id, game.result]));
  return [...visible].filter((id) => games.get(id)?.kind === 'game' && !results.get(id) && !updates[id]?.result).slice(0, MAX_WATCHED);
}

// ── The shared status stream ──────────────────────────────────────────────────────────────────

let stream: AbortController | null = null;
let streamId = '';
let streamed = new Set<string>();
let failures = 0;
let reconnectTimer: ReturnType<typeof setTimeout> | undefined;

/** Tries again after `delay`; while one is pending, nothing else opens a stream. */
function reconnectLater(delay: number) {
  clearTimeout(reconnectTimer);
  reconnectTimer = setTimeout(() => {
    reconnectTimer = undefined;
    syncStream();
  }, delay);
}

const backoff = () => Math.min(MAX_BACKOFF_MS, 2000 * 2 ** failures++) + Math.random() * 1000;

async function readLines(response: Response, onLine: (data: unknown) => void) {
  const reader = (response.body as ReadableStream<Uint8Array>).getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      if (!line.trim()) continue;
      try {
        onLine(JSON.parse(line));
      } catch {
        // Skip a broken line.
      }
    }
  }
}

function onStatus(data: unknown) {
  const event = parseStatusEvent(data);
  if (event?.result) applyUpdate(event.id, { result: event.result, termination: event.termination, clockAt: null });
}

async function openStream(ids: string[]) {
  const controller = new AbortController();
  stream = controller;
  streamId = `plyback-${Math.random().toString(36).slice(2, 12)}`;
  streamed = new Set(ids);
  let delay = 0;
  try {
    const response = await fetch(`${BASE}/api/stream/games/${streamId}`, { method: 'POST', body: ids.join(','), signal: controller.signal });
    if (response.status === 429) throw new RateLimited();
    if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`);
    failures = 0;
    await readLines(response, onStatus);
    // Lichess closed it: open a new one soon.
    delay = backoff();
  } catch (error) {
    if (controller.signal.aborted) return;
    delay = error instanceof RateLimited ? RATE_LIMIT_MS + Math.random() * 5000 : backoff();
  }
  if (stream !== controller) return;
  stream = null;
  reconnectLater(delay);
}

function closeStream() {
  stream?.abort();
  stream = null;
  streamed = new Set();
}

async function addToStream(ids: string[]) {
  ids.forEach((id) => streamed.add(id));
  const response = await fetch(`${BASE}/api/stream/games/${streamId}/add`, { method: 'POST', body: ids.join(',') }).catch(() => null);
  // The stream is gone or Lichess refused: start again with what is visible.
  if (!response?.ok) {
    closeStream();
    reconnectLater(response?.status === 429 ? RATE_LIMIT_MS : backoff());
  }
}

function syncStream() {
  if (document.hidden) return closeStream();
  const ids = wanted();
  if (!ids.length) return;
  if (!stream) {
    // A reconnect is already scheduled (backing off): let it run.
    if (!reconnectTimer) openStream(ids);
    return;
  }
  const added = ids.filter((id) => !streamed.has(id));
  if (!added.length) return;
  if (streamed.size + added.length > MAX_STREAMED) {
    closeStream();
    openStream(ids);
  } else addToStream(added);
}

// ── Moves and clocks, in one request for all visible games ────────────────────────────────────

let pollTimer: ReturnType<typeof setInterval> | undefined;
let polling = false;
let pollPausedUntil = 0;

async function poll() {
  if (polling || document.hidden || Date.now() < pollPausedUntil) return;
  const ids = wanted();
  if (!ids.length) return;
  polling = true;
  try {
    const response = await fetch(`${BASE}/api/games/export/_ids?moves=true&clocks=true&tags=false`, {
      method: 'POST',
      body: ids.join(','),
      headers: { Accept: 'application/x-ndjson' },
    });
    if (response.status === 429) {
      pollPausedUntil = Date.now() + RATE_LIMIT_MS;
      return;
    }
    if (!response.ok || !response.body) return;
    const { lobby, updates } = liveState();
    const shown = new Map(lobby?.games.map((game) => [game.id, game.ply]));
    await readLines(response, (data) => {
      const game = parseTvGame(data);
      if (!game) return;
      const known = updates[game.id]?.ply ?? shown.get(game.id) ?? 0;
      if (game.ply > known || game.result) {
        applyUpdate(game.id, {
          fen: game.fen,
          lastMove: game.lastMove,
          ply: game.ply,
          clockAt: game.clockAt,
          result: game.result,
          white: game.white,
          black: game.black,
        });
      }
    });
  } catch {
    // Try again next time.
  } finally {
    polling = false;
  }
}

// ── Which cards are on screen ─────────────────────────────────────────────────────────────────

let observer: IntersectionObserver | null = null;
let syncTimer: ReturnType<typeof setTimeout> | undefined;
let watchers = 0;
let watching = false;
/** Pending shutdown once no card is mounted: switching tabs remounts every card, and the stream stays. */
let stopTimer: ReturnType<typeof setTimeout> | undefined;
const STOP_AFTER_MS = 10_000;

function scheduleSync() {
  clearTimeout(syncTimer);
  syncTimer = setTimeout(syncStream, 400);
}

function onVisibility() {
  if (document.hidden) closeStream();
  else {
    scheduleSync();
    poll();
  }
}

function getObserver() {
  observer ??= new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const id = (entry.target as HTMLElement).dataset.liveId;
        if (!id) continue;
        if (entry.isIntersecting) visible.add(id);
        else visible.delete(id);
      }
      scheduleSync();
    },
    { rootMargin: '120px 0px' },
  );
  return observer;
}

function startWatching() {
  clearTimeout(stopTimer);
  stopTimer = undefined;
  if (watching) return;
  watching = true;
  pollTimer = setInterval(poll, POLL_MS);
  document.addEventListener('visibilitychange', onVisibility);
}

function stopWatching() {
  watching = false;
  clearInterval(pollTimer);
  clearTimeout(syncTimer);
  clearTimeout(reconnectTimer);
  reconnectTimer = undefined;
  document.removeEventListener('visibilitychange', onVisibility);
  closeStream();
  observer?.disconnect();
  observer = null;
  visible.clear();
}

/** Watches a card's game while it is on screen. The element needs data-live-id. */
export function useWatchedGame(game: Pick<LiveGame, 'id' | 'kind'>, ref: RefObject<HTMLElement | null>) {
  const { id, kind } = game;
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    games.set(id, { id, kind });
    if (watchers++ === 0) startWatching();
    const io = getObserver();
    io.observe(element);
    return () => {
      io.unobserve(element);
      visible.delete(id);
      games.delete(id);
      if (--watchers === 0) stopTimer = setTimeout(stopWatching, STOP_AFTER_MS);
      else scheduleSync();
    };
  }, [id, kind, ref]);
}

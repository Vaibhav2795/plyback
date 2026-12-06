'use client';

// Follows one live game. A Lichess game: one stream (/api/stream/game/{id}) that replays the
// moves so far, then sends each new one; reconnects with backoff (a minute after a 429).
// Closed while the tab is hidden and reopened as soon as it is back (see lib/visibility).
// (Broadcast boards follow their round's stream instead: see broadcast/roundStore.ts.)
import { useEffect, useState } from 'react';
import { applyStreamLine, emptyFeed, historyFromMoves, START_FEN, withHistory, type Feed } from '@/lib/live/feed';
import { pause, untilVisible, whileVisible } from '@/lib/visibility';

const BASE = 'https://lichess.org';
const RATE_LIMIT_MS = 60_000;
const MAX_BACKOFF_MS = 60_000;

export type FeedStatus = 'connecting' | 'live' | 'over' | 'missing' | 'error';

export interface FeedState {
  feed: Feed;
  status: FeedStatus;
}

class HttpError extends Error {
  constructor(readonly status: number) {
    super(`HTTP ${status}`);
  }
}

const backoff = (failures: number) => Math.min(MAX_BACKOFF_MS, 2000 * 2 ** failures) + Math.random() * 1000;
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

/** The moves so far from an export (Lichess delays ongoing games there by 3 moves). */
async function fetchHistory(id: string, signal: AbortSignal) {
  const response = await fetch(`${BASE}/game/export/${id}?moves=true&tags=false&clocks=false&evals=false&opening=false`, {
    headers: { Accept: 'application/json' },
    signal,
  });
  if (!response.ok) throw new HttpError(response.status);
  const data = (await response.json()) as { moves?: string };
  return historyFromMoves(data.moves ?? '');
}

/** A Lichess game, move by move. When the stream starts mid-game, the earlier moves are fetched once. */
export function useGameFeed(id: string): FeedState {
  const [state, setState] = useState<FeedState>({ feed: emptyFeed(), status: 'connecting' });
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let history: ReturnType<typeof historyFromMoves> | null = null;
    let askedForHistory = false;
    let feed = emptyFeed();
    const publish = () => {
      const shown = history ? withHistory(feed, history) : feed;
      setState({ feed: shown, status: feed.result ? 'over' : 'live' });
    };
    (async () => {
      let failures = 0;
      while (!signal.aborted) {
        await untilVisible(signal);
        if (signal.aborted) return;
        // Each connection sends the game again from where it starts.
        feed = emptyFeed();
        let delay = 0;
        const connection = whileVisible(signal);
        try {
          const response = await fetch(`${BASE}/api/stream/game/${id}`, { signal: connection.signal });
          if (!response.ok || !response.body) throw new HttpError(response.status);
          await readLines(response, (line) => {
            feed = applyStreamLine(feed, line, Date.now());
            failures = 0;
            if (!askedForHistory && feed.fens.length && feed.fens[0] !== START_FEN) {
              askedForHistory = true;
              fetchHistory(id, signal)
                .then((moves) => {
                  history = moves;
                  publish();
                })
                .catch(() => {});
            }
            publish();
          });
          // Lichess closes the stream when the game ends.
          if (feed.result || signal.aborted) return;
          delay = backoff(failures++);
        } catch (error) {
          if (signal.aborted) return;
          // Hidden: closed on purpose. Reconnect, from the start of the game, when it is back.
          if (connection.hidden()) {
            failures = 0;
            continue;
          }
          const status = error instanceof HttpError ? error.status : 0;
          if (status === 404) {
            setState((old) => ({ ...old, status: 'missing' }));
            return;
          }
          setState((old) => ({ ...old, status: old.feed.fens.length ? old.status : 'error' }));
          delay = status === 429 ? RATE_LIMIT_MS : backoff(failures++);
        } finally {
          connection.dispose();
        }
        await pause(delay, signal);
      }
    })();
    return () => controller.abort();
  }, [id]);
  return state;
}

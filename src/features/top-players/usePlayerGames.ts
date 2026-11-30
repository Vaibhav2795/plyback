'use client';

// One player's games, newest first, fetched a month at a time and paged.
import { useCallback, useEffect, useState } from 'react';
import { fetchArchives, fetchMonth } from '@/lib/api/chesscom';
import { failureMessage } from '@/lib/api/http';
import { TOP_GAMES_PAGE } from '@/lib/constants';
import { useSessionCache } from '@/state/sessionMemory';
import type { SourceGame } from '@/types';

export interface PagedGames {
  archives: string[];
  /** The next archive to fetch, counting down. */
  next: number;
  games: SourceGame[];
  shown: number;
  done: boolean;
}

const playable = (g: SourceGame) => g.rules === 'chess' && !!g.pgn && !!g.white && !!g.black;

/** Fetches months until there is a full page to show. */
async function fill(state: PagedGames): Promise<PagedGames> {
  const games = state.games.slice();
  let { next, done } = state;
  while (!done && games.length < state.shown + TOP_GAMES_PAGE) {
    if (next < 0) {
      done = true;
      break;
    }
    const month = await fetchMonth(state.archives[next--]);
    games.push(...month.filter(playable).sort((a, b) => b.end_time - a.end_time));
  }
  return { ...state, games, next, done };
}

const nextPage = async (state: PagedGames) => {
  const filled = await fill(state);
  return { ...filled, shown: Math.min(filled.games.length, filled.shown + TOP_GAMES_PAGE) };
};

type Load =
  | { username: string; state: 'loading' }
  | { username: string; state: 'failed'; error: string }
  | { username: string; state: 'ready'; pages: PagedGames; busy: boolean; moreError: string };

export function usePlayerGames(username: string | null) {
  const cache = useSessionCache('tops.games', () => new Map<string, PagedGames>());
  const initial = (name: string): Load => {
    const pages = cache.get(name);
    return pages ? { username: name, state: 'ready', pages, busy: false, moreError: '' } : { username: name, state: 'loading' };
  };
  const [load, setLoad] = useState<Load>(() => initial(username ?? ''));
  if (username && load.username !== username) setLoad(initial(username));

  useEffect(() => {
    if (!username || cache.has(username)) return;
    let wanted = true;
    fetchArchives(username)
      .then((archives) => nextPage({ archives, next: archives.length - 1, games: [], shown: 0, done: false }))
      .then((pages) => {
        cache.set(username, pages);
        if (wanted) setLoad({ username, state: 'ready', pages, busy: false, moreError: '' });
      })
      .catch((error: unknown) => wanted && setLoad({ username, state: 'failed', error: failureMessage('load games', error) }));
    return () => {
      wanted = false;
    };
  }, [username, cache]);

  const more = useCallback(async () => {
    if (load.state !== 'ready' || load.busy) return;
    const { username: name, pages } = load;
    setLoad({ ...load, busy: true, moreError: '' });
    try {
      const next = await nextPage(pages);
      cache.set(name, next);
      setLoad((old) => (old.username === name ? { username: name, state: 'ready', pages: next, busy: false, moreError: '' } : old));
    } catch (error) {
      setLoad((old) => (old.username === name ? { username: name, state: 'ready', pages, busy: false, moreError: failureMessage('load more', error) } : old));
    }
  }, [load, cache]);

  return { load, more };
}

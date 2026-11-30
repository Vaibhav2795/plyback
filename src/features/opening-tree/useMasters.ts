'use client';

// Master-game counts for a position, when the visitor has saved a Lichess token.
import { useEffect, useState } from 'react';
import { useStoredState } from '@/hooks/useStoredState';
import { ExplorerError, fetchMasters } from '@/lib/api/explorer';
import { STORAGE_KEYS } from '@/lib/constants';
import { useSessionCache } from '@/state/sessionMemory';

export type Masters = { moves?: Map<string, number>; error?: string };

function messageFor(error: unknown) {
  if (error instanceof ExplorerError) return error.status === 401 ? 'Lichess rejected the saved token.' : 'Master games are unavailable right now.';
  return 'Could not reach Lichess.';
}

export function useMasters(fen: string | undefined) {
  const [token] = useStoredState<string>(STORAGE_KEYS.lichessToken, '');
  const cache = useSessionCache('tree.masters', () => new Map<string, Masters>());
  const [, setLoaded] = useState(0);

  useEffect(() => {
    if (!fen || !token || cache.has(fen)) return;
    fetchMasters(fen, token, 'moves=30&topGames=0')
      .then((position) => cache.set(fen, { moves: new Map(position.moves.map((m) => [m.san, m.white + m.draws + m.black])) }))
      .catch((error: unknown) => cache.set(fen, { error: messageFor(error) }))
      .finally(() => setLoaded((n) => n + 1));
  }, [fen, token, cache]);

  return { token, masters: fen ? cache.get(fen) : undefined };
}

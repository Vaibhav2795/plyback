'use client';

import { useEffect } from 'react';
import { fetchLeaderboards } from '@/lib/api/chesscom';
import { failureMessage } from '@/lib/api/http';
import { useSessionState } from '@/state/sessionMemory';
import type { Leaderboards } from '@/types';

const CATEGORIES = [
  ['live_blitz', 'Blitz'],
  ['live_bullet', 'Bullet'],
  ['live_rapid', 'Rapid'],
  ['daily', 'Daily'],
  ['live_blitz960', 'Chess960'],
  ['tactics', 'Puzzles'],
] as const;

export function useLeaderboards() {
  const [boards, setBoards] = useSessionState<Leaderboards | null>('tops.boards', null);
  const [error, setError] = useSessionState('tops.error', '');
  useEffect(() => {
    if (boards) return;
    fetchLeaderboards()
      .then(setBoards)
      .catch((problem: unknown) => setError(failureMessage('load the leaderboard', problem)));
  }, [boards, setBoards, setError]);
  const categories = CATEGORIES.filter(([key]) => boards?.[key]?.length).map(([value, label]) => ({ value: value as string, label: label as string }));
  return { boards, categories, error: boards ? '' : error };
}

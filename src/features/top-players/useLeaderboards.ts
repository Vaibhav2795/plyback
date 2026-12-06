'use client';

import { useEffect, useState } from 'react';
import { fetchLeaderboards } from '@/lib/api/chesscom';
import { ApiError } from '@/lib/api/http';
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

/** What went wrong, in plain words. */
function leaderboardError(problem: unknown) {
  if (problem instanceof ApiError && problem.kind === 'ratelimit') return 'Chess.com is rate-limiting requests. Wait a minute and try again.';
  return "Chess.com didn't send the leaderboard. Check your connection and try again.";
}

export function useLeaderboards() {
  const [boards, setBoards] = useSessionState<Leaderboards | null>('tops.boards', null);
  const [error, setError] = useSessionState('tops.error', '');
  // Bumped by "Try again".
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (boards) return;
    fetchLeaderboards()
      .then(setBoards)
      .catch((problem: unknown) => setError(leaderboardError(problem)));
  }, [boards, setBoards, setError, attempt]);
  const categories = CATEGORIES.filter(([key]) => boards?.[key]?.length).map(([value, label]) => ({ value: value as string, label: label as string }));
  const retry = () => {
    setError('');
    setAttempt((n) => n + 1);
  };
  return { boards, categories, error: boards ? '' : error, retry };
}

'use client';

import { useCallback } from 'react';
import { EmptyGames } from '@/features/player/EmptyGames';
import { useReview } from '@/features/replay/ReviewProvider';
import { useGameSession } from '@/state/GameSession';
import { usePlayerSession } from '@/state/PlayerSession';
import type { GameRecord } from '@/types';
import { FilteredGames } from './FilteredGames';

export function GamesPanel() {
  const { data } = usePlayerSession();
  const { openGame } = useGameSession();
  const { depth } = useReview();
  const open = useCallback((game: GameRecord) => openGame(game), [openGame]);
  return <FilteredGames games={data.games} depth={depth} onOpen={open} empty={(filtered) => <EmptyGames filtered={filtered} />} />;
}

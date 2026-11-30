'use client';

import { useMemo } from 'react';
import { PAGE_SIZE } from '@/lib/constants';
import { filterGames, NO_FILTERS, type GameFilterValues } from '@/lib/stats/aggregate';
import { useSessionState } from '@/state/sessionMemory';
import type { GameRecord } from '@/types';
import { GameFilters } from './GameFilters';
import { GamesList } from './GamesList';
import { LoadMoreButton } from './LoadMoreButton';
import styles from './Games.module.css';

interface Props {
  games: GameRecord[];
  depth: number;
  onOpen: (game: GameRecord) => void;
  empty: (filtered: boolean) => React.ReactNode;
}

/** Filters, the paged table and "show more". Filters reset when the games change. */
export function FilteredGames({ games, depth, onOpen, empty }: Props) {
  const [view, setView] = useSessionState<{ filters: GameFilterValues; shown: number }>('games.view', { filters: NO_FILTERS, shown: PAGE_SIZE }, games);
  const { filters, shown } = view;
  const matching = useMemo(() => filterGames(games, filters), [games, filters]);
  const speeds = useMemo(() => [...new Set(games.map((g) => g.timeClass))], [games]);
  return (
    <>
      <GameFilters filters={filters} speeds={speeds} onChange={(change) => setView({ filters: { ...filters, ...change }, shown: PAGE_SIZE })} />
      <div className={styles.list}>
        {matching.length ? (
          <GamesList games={matching.slice(0, shown)} depth={depth} onOpen={onOpen} groupByDay hideType={!!filters.speed} />
        ) : (
          empty(games.length > 0)
        )}
      </div>
      <LoadMoreButton total={matching.length} shown={shown} onMore={() => setView({ filters, shown: shown + PAGE_SIZE })} />
    </>
  );
}

'use client';

import { useCallback, useMemo } from 'react';
import text from '@/components/ui/text.module.css';
import { EmptyGames } from '@/features/player/EmptyGames';
import { useReview } from '@/features/replay/ReviewProvider';
import { PAGE_SIZE, PERIODS } from '@/lib/constants';
import { capitalize, plural } from '@/lib/format';
import { NO_FILTERS, standardGames } from '@/lib/stats/aggregate';
import { useGameSession } from '@/state/GameSession';
import { usePlayerSession } from '@/state/PlayerSession';
import { useSessionState } from '@/state/sessionMemory';
import type { GameRecord } from '@/types';
import { BestWins } from './BestWins';
import { GameEndings } from './GameEndings';
import { HeadToHeadTable } from './HeadToHeadTable';
import { Insights } from './Insights';
import { OpeningsTable } from './OpeningsTable';
import { OpponentStrength } from './OpponentStrength';
import { RatingCard } from './RatingCard';
import { ResultsTable } from './ResultsTable';
import { StatTiles } from './StatTiles';
import { WhenYouPlay } from './WhenYouPlay';
import styles from './Overview.module.css';

/** Opens the Games tab searching for one opponent. */
function useShowOpponent(all: GameRecord[]) {
  const { selectTab } = useGameSession();
  const [, setGamesView] = useSessionState('games.view', { filters: NO_FILTERS, shown: PAGE_SIZE }, all);
  return useCallback(
    (opponent: string) => {
      setGamesView({ filters: { ...NO_FILTERS, query: opponent }, shown: PAGE_SIZE });
      selectTab('games');
      window.scrollTo({ top: 0 });
    },
    [setGamesView, selectTab],
  );
}

export function Overview() {
  const { player, data, period } = usePlayerSession();
  const { openGame } = useGameSession();
  const { depth } = useReview();
  const games = useMemo(() => standardGames(data.games), [data.games]);
  const previous = useMemo(() => standardGames(data.previous), [data.previous]);
  const showOpponent = useShowOpponent(data.games);
  const open = useCallback((game: GameRecord) => openGame(game), [openGame]);
  if (!player) return null;
  const owner = `${player.platform}:${player.username}`;
  return (
    <>
      <div className={styles.head}>
        <h2>Overview</h2>
        <span className={text.small}>
          {capitalize(PERIODS[period].label)} · {plural(games.length, 'game')}
        </span>
      </div>
      {games.length === 0 ? (
        <EmptyGames />
      ) : (
        <div className={styles.bento}>
          <StatTiles games={games} previous={previous} period={period} platform={player.platform} />
          <RatingCard games={games} stats={player.stats} owner={owner} />
          <ResultsTable games={games} />
          <GameEndings games={games} />
          <OpeningsTable games={games} />
          <OpponentStrength games={games} />
          <WhenYouPlay games={games} />
          <Insights games={games} />
          <HeadToHeadTable games={games} onShowGames={showOpponent} />
          <BestWins games={games} depth={depth} onOpen={open} />
        </div>
      )}
    </>
  );
}

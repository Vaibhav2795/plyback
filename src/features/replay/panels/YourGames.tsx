'use client';

import { useEffect, useState } from 'react';
import { ResultBadge } from '@/components/ui/Labels';
import { Spinner } from '@/components/ui/Spinner';
import text from '@/components/ui/text.module.css';
import { positionKey } from '@/lib/chess/fen';
import { EXPLORER_PLIES } from '@/lib/constants';
import { shortDate } from '@/lib/format';
import { buildPositionIndex, type PositionEntry, type PositionIndex } from '@/lib/stats/positionIndex';
import { useGameSession } from '@/state/GameSession';
import { usePlayerSession } from '@/state/PlayerSession';
import { useSessionCache } from '@/state/sessionMemory';
import type { GameRecord, Review } from '@/types';
import { useReview } from '../ReviewProvider';
import { ResultSplit } from './ResultSplit';
import styles from './Explorer.module.css';

/** The index of the loaded games, built once per set of games. */
function usePositionIndex(games: GameRecord[]) {
  const cache = useSessionCache('explorer.index', () => new WeakMap<GameRecord[], PositionIndex>());
  const [progress, setProgress] = useState({ done: 0, total: games.length });
  const [, setBuilt] = useState(0);
  useEffect(() => {
    if (cache.has(games)) return;
    let wanted = true;
    buildPositionIndex(games, (done, total) => wanted && setProgress({ done, total })).then((index) => {
      cache.set(games, index);
      if (wanted) setBuilt((n) => n + 1);
    });
    return () => {
      wanted = false;
    };
  }, [games, cache]);
  return { index: cache.get(games), progress };
}

function Moves({ entry, played }: { entry: PositionEntry; played: string | undefined }) {
  const moves = [...entry.moves.values()].sort((a, b) => b.games - a.games);
  if (!moves.length) return null;
  return (
    <table className={styles.table}>
      <thead>
        <tr>
          <th>Move</th>
          <th className={styles.number}>Games</th>
          <th>White / Draw / Black</th>
        </tr>
      </thead>
      <tbody>
        {moves.map((move) => (
          <tr key={move.san} className={move.san === played ? styles.played : undefined}>
            <td>
              <b>{move.san}</b>
            </td>
            <td className={styles.number}>{move.games}</td>
            <td>
              <ResultSplit white={move.white} draws={move.draws} black={move.black} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function OtherGames({ entry, current }: { entry: PositionEntry; current: string }) {
  const { openGame } = useGameSession();
  const others = entry.games.filter((g) => g.record.url !== current);
  if (!others.length) return null;
  return (
    <div>
      <p className={styles.section}>Your other games from this position</p>
      <div className={styles.list}>
        {others.slice(0, 12).map(({ record, ply }) => (
          <button key={record.url} type="button" onClick={() => openGame(record, { ply })}>
            <ResultBadge result={record.result} />
            <span>
              vs {record.opponent} ({record.opponentRating})
            </span>
            <span className={`${styles.right} ${text.mute}`}>{shortDate(record.endedAt)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function YourGames({ review }: { review: Review }) {
  const { data } = usePlayerSession();
  const { board } = useReview();
  const { index, progress } = usePositionIndex(data.games);
  if (!index) {
    return (
      <p className={text.small}>
        <Spinner inline={{ offset: -3, gap: 6 }} />
        Indexing your games… {progress.done}/{progress.total}
      </p>
    );
  }
  const entry = index.get(positionKey(review.fens[board.ply]));
  if (!entry) {
    return (
      <p className={text.small}>
        {board.ply > EXPLORER_PLIES
          ? `Your games are indexed for the first ${EXPLORER_PLIES / 2} moves only.`
          : "You haven't reached this position in any other loaded game."}
      </p>
    );
  }
  return (
    <>
      <p className={styles.note}>
        This position appeared in <b>{entry.games.length}</b> of your loaded games{entry.games.length > 1 ? '' : ' (only this one)'}. Highlighted: the move
        played in this game.
      </p>
      <Moves entry={entry} played={review.moves[board.ply]?.san} />
      <OtherGames entry={entry} current={review.record.url} />
    </>
  );
}

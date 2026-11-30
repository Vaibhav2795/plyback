'use client';

import { useEffect, useState } from 'react';
import { ResultBadge } from '@/components/ui/Labels';
import { Menu } from '@/components/ui/Menu';
import { MiniBoard } from '@/components/ui/MiniBoard';
import { openDeepSheet } from '@/features/deep/DeepSheet';
import { cancelDeep, useDeepJob } from '@/features/deep/deepStore';
import { downloadPgn, reviewFromSaved } from '@/features/share/reviewActions';
import { openReviewShare } from '@/features/share/shareStore';
import { notifyStorageChanged, useStoredState } from '@/hooks/useStoredState';
import { SAVED_GAMES_SHOWN, STORAGE_KEYS } from '@/lib/constants';
import { percent, relativeDay } from '@/lib/format';
import { addMissingFens, type SavedGame } from '@/lib/savedGames';
import { toRecord } from '@/lib/stats/records';
import { useGameSession } from '@/state/GameSession';
import { deleteWithUndo } from './clearReviews';
import styles from './Home.module.css';

const NONE: SavedGame[] = [];

function SavedRow({ entry }: { entry: SavedGame }) {
  const { openStandalone } = useGameSession();
  const job = useDeepJob();
  const game = toRecord(entry.g, entry.user);
  const running = job?.url === entry.g.url && job.state === 'running' ? job : null;
  const { white, black } = entry.g;
  return (
    <div className={styles.savedRow}>
      <button type="button" className={styles.savedOpen} onClick={() => openStandalone(game, 'saved')}>
        <MiniBoard fen={entry.fen ?? null} flipped={game.colour === 'black'} className={styles.thumb} />
        <span className={styles.savedText}>
          <span className={styles.players}>
            <span>{white.username}</span>
            <span>
              <span className={styles.vs}> vs </span>
              {black.username}
            </span>
          </span>
          <span className={styles.meta}>
            <ResultBadge result={game.result} /> · {relativeDay(game.endedAt)}
          </span>
          {running && (
            <span className={styles.rowProgress}>
              <span>
                Depth {running.depth} · {percent(running.done, running.total)}%
              </span>
              <span className={styles.rowTrack}>
                <i style={{ width: `${percent(running.done, running.total)}%` }} />
              </span>
            </span>
          )}
        </span>
      </button>
      <Menu
        label={`Actions for ${white.username} vs ${black.username}`}
        className={styles.rowMenu}
        items={[
          { label: 'Share…', onSelect: () => openReviewShare(reviewFromSaved(entry)) },
          { label: 'Export PGN', onSelect: () => downloadPgn(reviewFromSaved(entry)) },
          running
            ? { label: 'Cancel re-analysis', onSelect: cancelDeep }
            : { label: 'Re-analyse deeper…', onSelect: () => openDeepSheet(game, reviewFromSaved(entry).fens.length) },
          { label: 'Delete', danger: true, onSelect: () => deleteWithUndo([entry.g.url]) },
        ]}
      />
    </div>
  );
}

export function SavedGames() {
  const [saved] = useStoredState<SavedGame[]>(STORAGE_KEYS.saved, NONE);
  const [showAll, setShowAll] = useState(false);
  // Older saves have no final position yet: work it out once and store it.
  const missing = saved.some((s) => !s.fen);
  useEffect(() => {
    if (!missing) return;
    addMissingFens();
    notifyStorageChanged();
  }, [missing]);
  if (!saved.length) return null;
  // Newest game first, whenever it was opened.
  const sorted = [...saved].sort((a, b) => b.g.end_time - a.g.end_time);
  const shown = showAll ? sorted : sorted.slice(0, SAVED_GAMES_SHOWN);
  return (
    <div className={styles.section}>
      <p className={styles.sectionLabel}>Continue reviewing</p>
      <div className={styles.savedList}>
        {shown.map((entry) => (
          <SavedRow key={entry.g.url} entry={entry} />
        ))}
      </div>
      {sorted.length > SAVED_GAMES_SHOWN && (
        <button type="button" className={styles.textLink} aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>
          {showAll ? 'Show less' : `View all (${sorted.length})`}
        </button>
      )}
    </div>
  );
}

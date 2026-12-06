'use client';

import text from '@/components/ui/text.module.css';
import { notifyStorageChanged, useStoredState } from '@/hooks/useStoredState';
import { SITE_NAMES, STORAGE_KEYS } from '@/lib/constants';
import { forgetPlayer, restorePlayer } from '@/lib/savedGames';
import { showUndo } from '@/features/shell/undoStore';
import { usePlayerSession } from '@/state/PlayerSession';
import styles from './Home.module.css';

const SUGGESTIONS = ['hikaru', 'magnuscarlsen', 'lichess:drnykterstein'];
const NONE: string[] = [];

/** Recently searched players, or a few to try. */
export function TryChips() {
  const { search, setSearch, openPlayer } = usePlayerSession();
  const [recent] = useStoredState<string[]>(STORAGE_KEYS.recent, NONE);
  const removable = recent.length > 0;
  const entries = removable ? recent : SUGGESTIONS;
  return (
    <div className={styles.section}>
      <p className={styles.sectionLabel}>{removable ? 'Recent players' : 'Try'}</p>
      {/* A fresh row when suggestions give way to recent players, so sideways scroll-snap starts at the first chip. */}
      <div key={removable ? 'recent' : 'try'} className={`${styles.chips} scroll-fade`}>
        {entries.map((entry) => {
          const lichess = entry.startsWith('lichess:');
          const username = lichess ? entry.slice(8) : entry;
          const platform = lichess ? 'lichess' : 'chesscom';
          return (
            <span key={entry} className={styles.chip}>
              <button
                type="button"
                className={styles.chipName}
                onClick={() => {
                  setSearch({ username, platform });
                  openPlayer(username, platform);
                }}
              >
                {username}
                {/* Name the site only when it differs from the one selected above. */}
                {platform !== search.platform && <span className={text.mute}> {SITE_NAMES[platform]}</span>}
              </button>
              {removable && (
                <button
                  type="button"
                  className={styles.chipRemove}
                  aria-label={`Remove ${username} from recent players`}
                  onClick={() => {
                    const index = forgetPlayer(entry);
                    notifyStorageChanged();
                    showUndo(`Removed ${username}`, () => {
                      restorePlayer(entry, index);
                      notifyStorageChanged();
                    });
                  }}
                >
                  ✕
                </button>
              )}
            </span>
          );
        })}
      </div>
    </div>
  );
}

'use client';

import { Spinner } from '@/components/ui/Spinner';
import text from '@/components/ui/text.module.css';
import { useModals } from '@/features/shell/ModalsProvider';
import { SavedGames } from './SavedGames';
import { SearchForm } from './SearchForm';
import { TryChips } from './TryChips';
import styles from './Home.module.css';

/** `error` and `opening` report a shared link that is loading or could not be opened. */
export function Hero({ error, opening }: { error?: string; opening?: boolean }) {
  const { openImport } = useModals();
  // A player who can't be loaded is reported on their own page; this is for shared links.
  const message = error ?? '';
  return (
    <div className={styles.hero}>
      <p className={styles.kicker}>Free · no sign-up · runs in your browser</p>
      <h1>Review every game you play.</h1>
      <p className={styles.lead}>
        Engine-rated moves and plain-English explanations for your Chess.com or Lichess games, any game link or PGN, or the world&apos;s top players.
      </p>
      <SearchForm variant="hero" />
      <button type="button" className={styles.textLink} onClick={openImport}>
        or paste a PGN / game link
      </button>
      {message && (
        <p className={styles.error} role="alert">
          {message}
        </p>
      )}
      {opening && (
        <p className={text.small}>
          <Spinner inline={{ size: 12, offset: -2, gap: 4 }} /> Opening the shared game…
        </p>
      )}
      <TryChips />
      <SavedGames />
    </div>
  );
}

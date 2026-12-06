'use client';

// A review link opening: the loading card in place of the page behind, like a player's loading
// screen, until the game is fetched and shown (or found missing).
import { Spinner } from '@/components/ui/Spinner';
import styles from '@/features/shell/Loading.module.css';

export function ReviewLoading() {
  return (
    <section className={styles.screen}>
      <div className={styles.card} role="status" aria-live="polite">
        <div className={styles.player}>
          <Spinner inline={{ size: 28 }} />
          <div>
            <b>Opening the game…</b>
            <span className={styles.small}>Fetching the moves, then the engine rates every one.</span>
          </div>
        </div>
      </div>
    </section>
  );
}

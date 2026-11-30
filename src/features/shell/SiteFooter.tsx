import { ClearSavedReviews } from '@/features/home/clearReviews';
import { REPO_URL } from '@/lib/site';
import styles from './SiteFooter.module.css';

export function SiteFooter() {
  return (
    <footer className={styles.footer}>
      <p className={styles.clear}>
        <ClearSavedReviews variant="footer" />
      </p>
      Not affiliated with Chess.com or Lichess · Game data from the Chess.com and Lichess public APIs · Analysis by Stockfish (GPLv3) · Pieces by Colin M.L.
      Burnett (CC BY-SA)
      {REPO_URL && (
        <>
          {' · '}
          <a className={styles.source} href={REPO_URL} target="_blank" rel="noopener noreferrer">
            Source code
          </a>
        </>
      )}
    </footer>
  );
}

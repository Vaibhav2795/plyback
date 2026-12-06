import { ClearSavedReviews } from '@/features/home/clearReviews';
import { KofiButton } from '@/features/support/KofiButton';
import { KOFI_URL } from '@/features/support/config';
import { REPO_URL } from '@/lib/site';
import styles from './SiteFooter.module.css';

/** The credits the licences and the sites ask for, each kept whole when the line wraps. */
const CREDITS = [
  'Not affiliated with Chess.com or Lichess',
  'Games from their public APIs',
  'Analysis by Stockfish (GPLv3)',
  'Pieces by Colin M.L. Burnett (CC BY-SA)',
];

/** Two rows: things to do (support, source, clearing saved reviews), then the small print. */
export function SiteFooter() {
  return (
    <footer className={styles.footer}>
      <p className={styles.links}>
        {/* The way to support Plyback on phones, where there's no floating coffee button. */}
        {KOFI_URL && <KofiButton className={styles.link}>Support Plyback</KofiButton>}
        {REPO_URL && (
          <a className={styles.link} href={REPO_URL} target="_blank" rel="noopener noreferrer">
            Source code
          </a>
        )}
        <ClearSavedReviews variant="footer" />
      </p>
      <p className={styles.credits}>
        {CREDITS.map((credit) => (
          <span key={credit}>{credit}</span>
        ))}
      </p>
    </footer>
  );
}

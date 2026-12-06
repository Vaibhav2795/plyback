'use client';

// The review's page-level actions, in the page header beside the tabs (or the shared game's title):
// the way back for a borrowed game, and the link and share buttons. Phones have their own in the
// replay screen.
import { Button } from '@/components/ui/Button';
import { cx } from '@/components/ui/cx';
import { openReviewShare } from '@/features/share/shareStore';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useGameSession, type Guest } from '@/state/GameSession';
import { usePlayerSession } from '@/state/PlayerSession';
import { useReview } from './ReviewProvider';
import { copyReviewLink } from './useReviewAddress';
import styles from './Layout.module.css';

/** Narrow screens, and phones on their side (short, touch). */
export const PHONE_LAYOUT = '(max-width: 600px), (pointer: coarse) and (max-height: 500px)';

function backLabel(guest: Guest, hasPlayer: boolean) {
  if (guest.from === 'tops') return '← Back to Top players';
  if (guest.from === 'compare') return '← Back to the comparison';
  return !hasPlayer || guest.from === 'saved' ? '← Back to home' : '← Back to your games';
}

export function ReviewActions({ className }: { className?: string }) {
  const { open, review, board } = useReview();
  const { goBack } = useGameSession();
  const { player } = usePlayerSession();
  const phone = useMediaQuery(PHONE_LAYOUT);
  if (phone || !open) return null;
  return (
    <span className={cx(styles.actions, className)}>
      {open.guest && (
        // An action (it may go back in history), so a button that looks like a link.
        <button type="button" className={styles.back} onClick={goBack}>
          {backLabel(open.guest, !!player)}
        </button>
      )}
      <Button size="small" onClick={() => copyReviewLink(open, board.ply)}>
        Copy link
      </Button>
      {review && (
        <Button size="small" onClick={() => openReviewShare(review)}>
          Share
        </Button>
      )}
    </span>
  );
}

'use client';

import dynamic from 'next/dynamic';
import { useEffect } from 'react';
import { Card, CardHeader } from '@/components/ui/Card';
import { useOverlayState } from '@/components/ui/overlays';
import text from '@/components/ui/text.module.css';
import { Button } from '@/components/ui/Button';
import { openReviewShare } from '@/features/share/shareStore';
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { MobileReplay } from './mobile/MobileReplay';
import { copyReviewLink, useMoveInAddress } from './useReviewAddress';
import { useGameSession, type Guest } from '@/state/GameSession';
import { usePlayerSession } from '@/state/PlayerSession';
import { Board } from './Board';
import { EvalBar } from './EvalBar';
import { EvalGraph } from './EvalGraph';
import { MoveControls } from './MoveControls';
import { MoveList } from './MoveList';
import { PanelTabs } from './PanelTabs';
import { PlayerBar } from './PlayerBar';
import { useReview } from './ReviewProvider';
import styles from './Layout.module.css';

/** Narrow screens, and phones on their side (short, touch). */
const PHONE_LAYOUT = '(max-width: 600px), (pointer: coarse) and (max-height: 500px)';

const ShareDialog = dynamic(() => import('@/features/share/ShareDialog'), { ssr: false });

function backLabel(guest: Guest, hasPlayer: boolean) {
  if (guest.from === 'tops') return '← Back to Top players';
  if (guest.from === 'compare') return '← Back to the comparison';
  return !hasPlayer || guest.from === 'saved' ? '← Back to home' : '← Back to your games';
}

function BackLink({ guest }: { guest: Guest }) {
  const { goBack } = useGameSession();
  const { player } = usePlayerSession();
  return (
    // An action (it may go back in history), so a button that looks like the link it replaces.
    <button type="button" className={styles.back} onClick={goBack}>
      {backLabel(guest, !!player)}
    </button>
  );
}

/** One line above the board on small screens, where the card is out of view. */
function useCue() {
  const { review, board } = useReview();
  const { challenge, variation } = board;
  if (variation) return 'Trying your own line. Tap « to leave it.';
  if (!challenge || !review) return '';
  if (challenge.message) return challenge.message;
  return challenge.revealed
    ? 'The better move is shown with an arrow. Tap › to continue.'
    : `${review.moves[challenge.index].san} was played here. Find a better move.`;
}

export default function ReplayView() {
  const replay = useReview();
  const { open, review, board, shareMode, setShareMode, stopPlay } = replay;
  const cue = useCue();
  const overlay = useOverlayState();
  const phone = useMediaQuery(PHONE_LAYOUT);
  useMoveInAddress(open, board.ply);
  const end = review?.moves.length ?? 0;
  useKeyboardShortcuts(
    {
      previous: replay.back,
      next: replay.forward,
      first: () => replay.go(0),
      last: () => replay.go(end),
      togglePlay: replay.togglePlay,
      flip: replay.flip,
      nextTurningPoint: () => replay.jumpTurningPoint(1),
      previousTurningPoint: () => replay.jumpTurningPoint(-1),
    },
    !!review && !shareMode && !overlay,
  );
  // Autoplay stops when the replay screen is left.
  useEffect(() => stopPlay, [stopPlay]);

  if (!open || !review) return <p style={{ color: 'var(--mute)', textAlign: 'center', padding: '40px 0' }}>Choose a game from the Games tab to replay it.</p>;
  // Phones (and phones held sideways) get their own one-screen layout.
  if (phone) return <MobileReplay review={review} />;
  const [top, bottom] = board.flipped ? (['w', 'b'] as const) : (['b', 'w'] as const);
  return (
    <>
      <div className={styles.topRow}>
        {open.guest ? <BackLink guest={open.guest} /> : <span />}
        <span className={styles.topActions}>
          <Button size="small" onClick={() => copyReviewLink(open, board.ply)}>
            Copy link
          </Button>
          <Button size="small" className={styles.share} onClick={() => openReviewShare(review)}>
            Share
          </Button>
        </span>
      </div>
      <div className={styles.replay}>
        <div className={styles.left}>
          {cue && (
            <p className={styles.cue} role="status">
              {cue}
            </p>
          )}
          <PlayerBar side={top} />
          <div className={styles.boardRow}>
            <EvalBar />
            <Board />
          </div>
          <PlayerBar side={bottom} />
        </div>
        <PanelTabs review={review} />
        <MoveControls
          playing={board.playing}
          onFirst={() => replay.go(0)}
          onPrevious={replay.back}
          onTogglePlay={replay.togglePlay}
          onNext={replay.forward}
          onLast={() => replay.go(end)}
          onFlip={replay.flip}
        />
        <div className={styles.below}>
          <Card>
            <CardHeader>
              <h3>Evaluation</h3>
              <span className={text.small}>Click to jump · dots mark mistakes and blunders</span>
            </CardHeader>
            <EvalGraph key={open.id} review={review} />
          </Card>
          <Card>
            <CardHeader>
              <h3>Moves</h3>
              <span className={text.small}>{Math.ceil(end / 2)} moves</span>
            </CardHeader>
            <MoveList review={review} />
          </Card>
        </div>
      </div>
      {shareMode && <ShareDialog review={review} mode={shareMode} ply={board.ply} onClose={() => setShareMode(null)} />}
    </>
  );
}

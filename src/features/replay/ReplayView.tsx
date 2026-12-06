'use client';

import dynamic from 'next/dynamic';
import { useEffect } from 'react';
import { Card, CardHeader } from '@/components/ui/Card';
import { cx } from '@/components/ui/cx';
import { useOverlayState } from '@/components/ui/overlays';
import text from '@/components/ui/text.module.css';
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { BOARD_IDLE_MS, useWakeLock } from '@/hooks/useWakeLock';
import { usePlayerSession } from '@/state/PlayerSession';
import { MobileReplay } from './mobile/MobileReplay';
import { useMoveInAddress } from './useReviewAddress';
import { Board } from './Board';
import { EvalBar } from './EvalBar';
import { EvalGraph } from './EvalGraph';
import { MoveControls } from './MoveControls';
import { MoveList } from './MoveList';
import { PanelTabs } from './PanelTabs';
import { PlayerBar } from './PlayerBar';
import { PHONE_LAYOUT } from './ReviewActions';
import { useReview } from './ReviewProvider';
import styles from './Layout.module.css';

const ShareDialog = dynamic(() => import('@/features/share/ShareDialog'), { ssr: false });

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
  const { player } = usePlayerSession();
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
  // The screen stays on while the board is in use (autoplay counts), and may sleep when left alone.
  useWakeLock(!!review, board.playing ? undefined : BOARD_IDLE_MS);

  if (!open || !review) return <p style={{ color: 'var(--mute)', textAlign: 'center', padding: '40px 0' }}>Choose a game from the Games tab to replay it.</p>;
  // Phones (and phones held sideways) get their own one-screen layout.
  if (phone) return <MobileReplay review={review} />;
  const [top, bottom] = board.flipped ? (['w', 'b'] as const) : (['b', 'w'] as const);
  return (
    <>
      <div className={cx(styles.replay, open.guest && !player && styles.roomy)}>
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
        <PanelTabs review={review} moves={<MoveList review={review} />} />
        <MoveControls
          playing={board.playing}
          onFirst={() => replay.go(0)}
          onPrevious={replay.back}
          onTogglePlay={replay.togglePlay}
          onNext={replay.forward}
          onLast={() => replay.go(end)}
          onFlip={replay.flip}
        />
        <Card className={styles.below}>
          <CardHeader>
            <h3>Evaluation</h3>
            <span className={text.small}>Click to jump · dots mark mistakes and blunders</span>
          </CardHeader>
          <EvalGraph key={open.id} review={review} />
        </Card>
      </div>
      {shareMode && <ShareDialog review={review} mode={shareMode} ply={board.ply} onClose={() => setShareMode(null)} />}
    </>
  );
}

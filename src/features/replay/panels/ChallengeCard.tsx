'use client';

import { Chess } from 'chess.js';
import { Button } from '@/components/ui/Button';
import { cx } from '@/components/ui/cx';
import text from '@/components/ui/text.module.css';
import { reasons } from '@/lib/analysis/explain';
import { PIECE_NAMES } from '@/lib/chess/material';
import { isOwnGame } from '@/lib/stats/records';
import type { Review } from '@/types';
import { useReview } from '../ReviewProvider';
import type { Challenge } from '../state/types';
import { BetterMove, InsightCard } from './parts';
import styles from './Insights.module.css';

function Answer({ review, index }: { review: Review; index: number }) {
  const fen = review.fens[index];
  const evaluation = review.evals[index];
  const sign = review.moves[index].color === 'w' ? 1 : -1;
  const mate = evaluation.mate != null && evaluation.mate * sign > 0 ? evaluation.mate * sign : null;
  return (
    <BetterMove
      fen={fen}
      evaluation={evaluation}
      title={(san) => san}
      why={reasons(fen, evaluation.best, { mate, pv: evaluation.pv, cp: sign * evaluation.cp }).slice(0, 4)}
    />
  );
}

export function ChallengeCard({ review, challenge }: { review: Review; challenge: Challenge }) {
  const { user, hint, reveal, leaveChallenge } = useReview();
  const { index } = challenge;
  const move = review.moves[index];
  const fen = review.fens[index];
  const fenParts = fen.split(' ');
  const player = review.record.source[move.color === 'w' ? 'white' : 'black'].username;
  const who = isOwnGame(review.record, user) ? 'you' : player;
  const over = challenge.solved || challenge.revealed;
  const hinted = review.evals[index].best?.slice(0, 2);
  const hintedPiece = hinted ? new Chess(fen).get(hinted) : null;

  return (
    <InsightCard
      header={
        <>
          Find a better move
          <span className={styles.eval}>
            {fenParts[5]}
            {fenParts[1] === 'b' ? '…' : '.'}
          </span>
        </>
      }
    >
      <p>
        <b>{move.color === 'w' ? 'White' : 'Black'} to move.</b> Here {who} played <b>{move.san}</b>,{' '}
        {review.rated[index].classification === 'blunder' ? 'a blunder' : 'a mistake'}. Find a better move on the board.
      </p>
      {challenge.message && (
        <p className={cx(styles.message, challenge.tone && styles[challenge.tone])} role="status">
          {challenge.message}
        </p>
      )}
      {over && <Answer review={review} index={index} />}
      {!over && challenge.hint === 1 && hintedPiece && <p className={text.small}>Hint: move the highlighted {PIECE_NAMES[hintedPiece.type]}.</p>}
      <div className={text.row}>
        {over ? (
          <Button variant="primary" onClick={() => leaveChallenge(true)}>
            Continue the game ›
          </Button>
        ) : (
          <>
            <Button onClick={hint}>{challenge.hint ? 'Show more' : 'Hint'}</Button>
            <Button onClick={reveal}>Show answer</Button>
            <Button onClick={() => leaveChallenge(true)}>Skip</Button>
          </>
        )}
      </div>
    </InsightCard>
  );
}

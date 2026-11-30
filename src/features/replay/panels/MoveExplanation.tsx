'use client';

import { Button } from '@/components/ui/Button';
import { ClassBadge } from '@/components/ui/Labels';
import text from '@/components/ui/text.module.css';
import { formatClock, timeSpent } from '@/lib/chess/clock';
import { moveNumber } from '@/lib/chess/moves';
import { CLASSIFICATIONS } from '@/lib/constants';
import { capitalize } from '@/lib/format';
import { endReasonLabel, resultSentence } from '@/lib/stats/records';
import type { Review } from '@/types';
import { RotatingTip } from '../Tip';
import { useReview } from '../ReviewProvider';
import { BookBody, Chances, GoodBody, MistakeBody } from './MoveBodies';
import { EvalPill, InsightCard } from './parts';

function StartingPosition({ review, user }: { review: Review; user: string }) {
  const { record } = review;
  return (
    <InsightCard header="Starting position">
      <p>
        <b>{record.opening}</b> · {capitalize(record.timeClass)} · {resultSentence(record, user)} by {endReasonLabel(record.endReason).toLowerCase()}.
      </p>
      <p className={text.small}>
        Step forward with › or the right arrow key. Each move gets a verdict, what went wrong, and what to play instead, with the reasons why.
      </p>
    </InsightCard>
  );
}

const GOOD = ['best', 'excellent', 'good', 'forced', 'book'];

function RatedMove({ review, index }: { review: Review; index: number }) {
  const { startChallenge, setShareMode } = useReview();
  const { classification } = review.rated[index];
  const move = review.moves[index];
  const header = (
    <>
      <ClassBadge kind={classification} flat />
      {moveNumber(index)} {move.san} {CLASSIFICATIONS[classification].verb}
      <EvalPill evaluation={review.evals[index + 1]} />
    </>
  );
  const shareButton = review.done && <Button onClick={() => setShareMode('move')}>Share this move</Button>;
  if (classification === 'book') {
    return (
      <InsightCard header={header}>
        <BookBody review={review} index={index} />
        {shareButton && <div className={text.row}>{shareButton}</div>}
      </InsightCard>
    );
  }
  const good = GOOD.includes(classification);
  const spent = timeSpent(review, index);
  return (
    <InsightCard header={header}>
      {good ? <GoodBody review={review} index={index} /> : <MistakeBody review={review} index={index} />}
      <Chances review={review} index={index} />
      {spent != null && <p className={text.small}>Time spent on this move: {spent < 60 ? `${spent.toFixed(1)}s` : formatClock(spent)}</p>}
      <div className={text.row}>
        {!good && review.evals[index].best && <Button onClick={() => startChallenge(index)}>Try to find it yourself</Button>}
        {shareButton}
      </div>
    </InsightCard>
  );
}

/** The verdict on the move that led to the current position. */
export function MoveExplanation() {
  const { review, board, user, analysis } = useReview();
  if (!review) return null;
  const index = board.ply - 1;
  if (index < 0) return <StartingPosition review={review} user={user} />;
  if (!review.rated[index]) {
    return (
      <InsightCard header={`${moveNumber(index)} ${review.moves[index].san}`}>
        <p className={text.small}>The engine is still working toward this move ({analysis.status}). Meanwhile:</p>
        <RotatingTip every={7000} />
      </InsightCard>
    );
  }
  return <RatedMove review={review} index={index} />;
}

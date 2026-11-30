'use client';

import { useReview } from '../ReviewProvider';
import { hidesEngine } from '../state/derive';
import { ChallengeCard } from './ChallengeCard';
import { EngineLines } from './EngineLines';
import { MoveExplanation } from './MoveExplanation';
import { VariationCard } from './VariationCard';

function Card() {
  const { review, board } = useReview();
  if (!review) return null;
  if (board.challenge) return <ChallengeCard review={review} challenge={board.challenge} />;
  if (board.variation) return <VariationCard review={review} variation={board.variation} />;
  return <MoveExplanation />;
}

export function InsightsPanel() {
  const { board } = useReview();
  return (
    <>
      <Card />
      {!hidesEngine(board) && <EngineLines />}
    </>
  );
}

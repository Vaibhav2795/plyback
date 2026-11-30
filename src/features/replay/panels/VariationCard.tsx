'use client';

import { Button } from '@/components/ui/Button';
import { ClassBadge } from '@/components/ui/Labels';
import { Spinner } from '@/components/ui/Spinner';
import text from '@/components/ui/text.module.css';
import { reasons } from '@/lib/analysis/explain';
import { detectTactics } from '@/lib/analysis/tactics';
import { playUci, toUci } from '@/lib/chess/moves';
import { CLASSIFICATIONS, LOSS_THRESHOLDS } from '@/lib/constants';
import type { Review } from '@/types';
import { useReview } from '../ReviewProvider';
import type { LineStep, LineVerdict, Variation } from '../state/types';
import { Bullets, EvalPill, InsightCard, TacticChips } from './parts';
import styles from './Insights.module.css';

function branchPoint(review: Review, base: number) {
  if (!base) return 'the starting position';
  return `the position after ${Math.ceil(base / 2)}${base % 2 ? '.' : '…'} ${review.moves[base - 1].san}`;
}

/** "12. " before White's moves, "12… " before a line that starts with Black. */
function stepLabel(step: LineStep, position: number) {
  const parts = step.before.split(' ');
  if (parts[1] === 'w') return `${parts[5]}. ${step.move.san}`;
  return position === 0 ? `${parts[5]}… ${step.move.san}` : step.move.san;
}

function Judgement({ step, verdict }: { step: LineStep; verdict: LineVerdict | undefined }) {
  if (!verdict || verdict.state === 'loading') {
    return (
      <p className={text.small}>
        <Spinner inline={{ size: 12, offset: -2, gap: 4 }} /> Checking {step.move.san}…
      </p>
    );
  }
  if (verdict.state === 'failed') return <p className={text.small}>{verdict.error}</p>;
  const uci = toUci(step.move);
  if (verdict.loss < LOSS_THRESHOLDS.good) {
    const sign = step.move.color === 'w' ? 1 : -1;
    return (
      <>
        <TacticChips fen={step.before} uci={uci} />
        <Bullets items={reasons(step.before, uci, { pv: [uci, ...verdict.after.pv], cp: sign * verdict.after.cp }).slice(0, 3)} />
      </>
    );
  }
  const reply = playUci(step.fen, verdict.after.best);
  const best = playUci(step.before, verdict.before.best);
  const tactic = verdict.after.best ? detectTactics(step.fen, verdict.after.best)[0] : undefined;
  const problems = [reply && `The opponent's best reply is ${reply.san}${tactic ? `. ${tactic.text}` : '.'}`, best && `${best.san} was stronger here.`].filter(
    (p): p is string => !!p,
  );
  return (
    <div className={styles.bad}>
      <Bullets items={problems} />
    </div>
  );
}

export function VariationCard({ review, variation }: { review: Review; variation: Variation }) {
  const { verdict, showStep, back, go } = useReview();
  const step = variation.steps[variation.index - 1];
  const header =
    step && verdict?.state === 'rated' ? (
      <>
        <ClassBadge kind={verdict.classification} flat />
        {step.move.san} {CLASSIFICATIONS[verdict.classification].verb}
        <EvalPill evaluation={verdict.after} />
      </>
    ) : (
      'Your line'
    );
  return (
    <InsightCard header={header}>
      <p className={text.small}>Branching from {branchPoint(review, variation.base)}. Keep moving either side; the engine follows along.</p>
      <div className={styles.steps}>
        {variation.steps.map((s, i) => (
          <button key={i} type="button" className={styles.step} aria-current={i === variation.index - 1 ? 'step' : undefined} onClick={() => showStep(i + 1)}>
            {stepLabel(s, i)}
          </button>
        ))}
      </div>
      {step && <Judgement step={step} verdict={verdict} />}
      <div className={text.row}>
        <Button onClick={back}>‹ Undo</Button>
        <Button variant="primary" onClick={() => go(variation.base)}>
          Back to the game
        </Button>
      </div>
    </InsightCard>
  );
}

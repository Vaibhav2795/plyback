// The parts of the move card that depend on how the move was rated.
import text from '@/components/ui/text.module.css';
import { reasons, whatWentWrong } from '@/lib/analysis/explain';
import { playUci, toUci } from '@/lib/chess/moves';
import type { Review } from '@/types';
import { BetterMove, Bullets, TacticChips } from './parts';
import styles from './Insights.module.css';

const mateFor = (mate: number | null, sign: number) => (mate != null && mate * sign > 0 ? mate * sign : null);

export function BookBody({ review, index }: { review: Review; index: number }) {
  const preferred = playUci(review.fens[index], review.evals[index].best);
  return (
    <>
      <div>
        <p className={styles.section}>Opening theory</p>
        <Bullets
          items={[
            `This is a standard move in the ${review.record.opening}, played by strong players all the time.`,
            'Engines at this depth disagree by small amounts in the opening, so book moves are not rated. They still count toward accuracy, as on Lichess.',
          ]}
        />
      </div>
      {preferred && preferred.san !== review.moves[index].san && (
        <p className={text.small}>The engine&apos;s own preference here was {preferred.san}, but both are well-established theory.</p>
      )}
    </>
  );
}

export function GoodBody({ review, index }: { review: Review; index: number }) {
  const fen = review.fens[index];
  const move = review.moves[index];
  const [before, after] = [review.evals[index], review.evals[index + 1]];
  const sign = move.color === 'w' ? 1 : -1;
  const uci = toUci(move);
  const isBest = uci === before.best;
  const mate = mateFor(before.mate, sign);
  const why = reasons(fen, uci, {
    lastMove: review.moves[index - 1],
    mate: isBest ? mate : null,
    pv: isBest ? before.pv : [uci, ...after.pv],
    cp: sign * (isBest ? before.cp : after.cp),
  });
  const { classification } = review.rated[index];
  return (
    <>
      <TacticChips fen={fen} uci={uci} />
      <div>
        <p className={styles.section}>Why it works</p>
        <Bullets items={why.slice(0, 4)} />
      </div>
      {classification !== 'best' && classification !== 'forced' && before.best && (
        <BetterMove
          fen={fen}
          evaluation={before}
          title={(san) => `Engine's top choice: ${san}`}
          why={reasons(fen, before.best, { lastMove: review.moves[index - 1], mate, pv: before.pv, cp: sign * before.cp }).slice(0, 3)}
        />
      )}
    </>
  );
}

export function MistakeBody({ review, index }: { review: Review; index: number }) {
  const fen = review.fens[index];
  const move = review.moves[index];
  const before = review.evals[index];
  const sign = move.color === 'w' ? 1 : -1;
  const problems = whatWentWrong({
    fen,
    after: review.fens[index + 1],
    move,
    evalBefore: before,
    evalAfter: review.evals[index + 1],
    rating: review.rated[index],
  });
  return (
    <>
      <div className={styles.bad}>
        <p className={styles.section}>What went wrong</p>
        <Bullets items={problems} />
      </div>
      <BetterMove
        fen={fen}
        evaluation={before}
        title={(san) => `Better was ${san}`}
        whyHeading={(san) => `Why ${san} is good`}
        why={reasons(fen, before.best, { lastMove: review.moves[index - 1], mate: mateFor(before.mate, sign), pv: before.pv, cp: sign * before.cp }).slice(
          0,
          4,
        )}
      />
    </>
  );
}

export function Chances({ review, index }: { review: Review; index: number }) {
  const { before, after, classification } = review.rated[index];
  const side = review.moves[index].color === 'w' ? 'white' : 'black';
  return (
    <div className={styles.chances}>
      <span>{review.record.source[side].username}&apos;s winning chances</span>
      <span className={styles.track}>
        <i style={{ width: `${before}%`, background: 'var(--line)' }} />
        <i style={{ width: `${after}%`, background: `var(--${classification})`, opacity: 0.85 }} />
      </span>
      <b>
        {Math.round(before)}% → {Math.round(after)}%
      </b>
    </div>
  );
}

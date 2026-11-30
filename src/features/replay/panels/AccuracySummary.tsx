'use client';

import { ColourChip } from '@/components/ui/ColourChip';
import { ClassBadge, ResultBadge } from '@/components/ui/Labels';
import { cx } from '@/components/ui/cx';
import { accuracyOf, coachSummary } from '@/lib/analysis/turningPoints';
import { moveNumber } from '@/lib/chess/moves';
import { CLASSIFICATIONS, CLASSIFICATION_ORDER, ERROR_CLASSES } from '@/lib/constants';
import { isOwnGame } from '@/lib/stats/records';
import type { Classification, Phase, Review, Side } from '@/types';
import { useReview } from '../ReviewProvider';
import styles from './Summary.module.css';

const PHASES: [Phase, string][] = [
  ['Opening', 'Opening'],
  ['Middlegame', 'Middle'],
  ['Endgame', 'End'],
];

const colourOf = (side: Side) => (side === 'w' ? 'white' : 'black');
const SIDE_NAMES = { w: 'White', b: 'Black' } as const;

/** Whether this side is the searched player ("You"). */
function useIsYou(review: Review, side: Side) {
  const { user } = useReview();
  return isOwnGame(review.record, user) && review.record.colour === colourOf(side);
}

/** "White · You" with its colour chip. */
function SideLabel({ side, you }: { side: Side; you: boolean }) {
  return (
    <span className={styles.chipLabel}>
      <ColourChip colour={colourOf(side)} />
      {SIDE_NAMES[side]}
      {you && ' · You'}
    </span>
  );
}

/** "Won" on the winner's card, "Draw" on both; nothing for an unfinished game. */
function Outcome({ review, side }: { review: Review; side: Side }) {
  const { record } = review;
  if (record.result === 'D') return <ResultBadge result="D">Draw</ResultBadge>;
  const winner = record.result === 'W' ? record.colour : record.opponentColour;
  return winner === colourOf(side) ? <ResultBadge result="W">Won</ResultBadge> : null;
}

function PlayerCard({ review, side }: { review: Review; side: Side }) {
  const you = useIsYou(review, side);
  const accuracy = accuracyOf(review, (i) => review.moves[i].color === side);
  const name = review.record.source[colourOf(side)].username;
  const phases = PHASES.flatMap(([phase, label]) => {
    const value = accuracyOf(review, (i) => review.moves[i].color === side && review.rated[i]?.phase === phase);
    return value == null ? [] : [`${label} ${value.toFixed(0)}`];
  });
  return (
    <div className={styles.box}>
      <div className={styles.boxTop}>
        <SideLabel side={side} you={you} />
        <Outcome review={review} side={side} />
      </div>
      <span className={styles.player}>{name}</span>
      <span className={styles.accuracyLine}>
        <b>{accuracy != null ? `${accuracy.toFixed(1)}%` : '–'}</b> accuracy
      </span>
      {phases.length > 0 && (
        <span className={styles.phases} title="Accuracy in each phase of the game" aria-label={`Phase accuracy: ${phases.join(', ')}`}>
          {phases.join(' · ')}
        </span>
      )}
    </div>
  );
}

function Coach({ review }: { review: Review }) {
  const { user, jump } = useReview();
  const summary = coachSummary(review, review.record.colour[0] as Side);
  const who = isOwnGame(review.record, user) ? 'You' : review.record.username;
  const { biggest, errors } = summary;
  return (
    <p className={styles.coach}>
      {who} played at <b>{summary.accuracy?.toFixed(1)}%</b> accuracy with{' '}
      {errors ? (
        <>
          <b>{errors}</b> {errors > 1 ? 'mistakes or blunders' : 'mistake or blunder'}
        </>
      ) : (
        'no mistakes or blunders'
      )}
      .
      {biggest && (
        <>
          {' '}
          Biggest turning point:{' '}
          <button type="button" className={styles.moveLink} onClick={() => jump(biggest.index + 1)}>
            {moveNumber(biggest.index)} {review.moves[biggest.index].san}
          </button>{' '}
          (winning chances {Math.round(biggest.move.before)}% → {Math.round(biggest.move.after)}%).
        </>
      )}
    </p>
  );
}

function CountsRow({ review, side }: { review: Review; side: Side }) {
  const you = useIsYou(review, side);
  const count = (kind: Classification) => review.rated.filter((m, i) => m.classification === kind && review.moves[i].color === side).length;
  return (
    <tr className={cx(you && styles.you)}>
      <th>
        <SideLabel side={side} you={false} />
      </th>
      {CLASSIFICATION_ORDER.map((kind) => {
        const n = count(kind);
        return (
          <td key={kind} className={cx(!n && styles.zero)} style={n && ERROR_CLASSES.includes(kind) ? { color: `var(--${kind})` } : undefined}>
            {n}
          </td>
        );
      })}
    </tr>
  );
}

function Counts({ review }: { review: Review }) {
  return (
    <table className={styles.counts}>
      <thead>
        <tr>
          <th />
          {CLASSIFICATION_ORDER.map((kind) => (
            <th key={kind} title={CLASSIFICATIONS[kind].label}>
              <ClassBadge kind={kind} />
              <small>{CLASSIFICATIONS[kind].short}</small>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        <CountsRow review={review} side="w" />
        <CountsRow review={review} side="b" />
      </tbody>
    </table>
  );
}

export function AccuracySummary({ review }: { review: Review }) {
  return (
    <div className={styles.accuracy}>
      <div className={styles.boxes}>
        <PlayerCard review={review} side="w" />
        <PlayerCard review={review} side="b" />
      </div>
      {review.done && <Coach review={review} />}
      <Counts review={review} />
    </div>
  );
}

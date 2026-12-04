// How a live game stands, in the same words everywhere: "● Live · move 23" while it's on, then
// "Gukesh D won" / "Draw", the reason when known ("by checkmate") and the score.
import { cx } from '@/components/ui/cx';
import { outcomeText, shortName, type Outcome } from '@/lib/chess/termination';
import type { Side } from '@/types';
import styles from './GameResult.module.css';

type Names = Record<Side, string>;

/** "Gukesh D won" or "Draw": the line used on cards and in page titles. */
export const resultHeadline = (outcome: Outcome, names: Names) => outcomeText(outcome, names).headline;

/** The tab's title: "Gukesh D vs Sindarov · Draw | Plyback", "… · Live | Plyback" while it's on. */
export const gameTitle = (names: Names, outcome: Outcome | null) =>
  `${shortName(names.w)} vs ${shortName(names.b)} · ${outcome ? resultHeadline(outcome, names) : 'Live'} | Plyback`;

/** "Draw · by threefold repetition · ½-½": the whole result on one line. */
export function resultLine(outcome: Outcome, names: Names): string {
  const { headline, reason, score } = outcomeText(outcome, names);
  return [headline, reason, score].filter(Boolean).join(' · ');
}

/** The game's move number now: 23 once White has played 22 moves (or 23, Black to reply). */
export const moveNumberOf = (plies: number) => Math.floor(plies / 2) + 1;

export function LiveNow({ move, className }: { move?: number; className?: string }) {
  return (
    <span className={cx(styles.live, className)}>
      <i aria-hidden="true" />
      Live
      {move != null && <span className={styles.move}> · move {move}</span>}
    </span>
  );
}

/**
 * The header's right side. Desktop: the result on two lines (who won, why) with the score; phones
 * (≤ 600px): one line under the title. While the game is on: "● Live · move N".
 */
export function ResultBlock({ outcome, names, move, connecting }: { outcome: Outcome | null; names: Names; move?: number; connecting?: boolean }) {
  if (connecting)
    return (
      <div className={styles.block}>
        <span className={styles.connecting}>Connecting…</span>
      </div>
    );
  if (!outcome)
    return (
      <div className={styles.block}>
        <LiveNow move={move} />
      </div>
    );
  const { headline, reason, score } = outcomeText(outcome, names);
  return (
    <div className={styles.block} aria-label={`Result: ${resultLine(outcome, names)}`}>
      <span className={styles.first}>
        <span className={styles.headline}>{headline}</span>
        <span className={styles.score}>
          <span className={styles.dot} aria-hidden="true">
            ·
          </span>
          {score}
        </span>
      </span>
      {reason && (
        <span className={styles.reason}>
          <span className={styles.dot} aria-hidden="true">
            ·
          </span>
          {reason}
        </span>
      )}
    </div>
  );
}

/** Next to a player's name once it's over: "Won" for the winner, "Draw" for both in a draw. */
export function ResultTag({ outcome, side }: { outcome: Outcome | null; side: Side }) {
  if (!outcome) return null;
  if (!outcome.winner) return <span className={cx(styles.tag, styles.drawTag)}>Draw</span>;
  return outcome.winner === side ? <span className={cx(styles.tag, styles.wonTag)}>Won</span> : null;
}

/** A card's status: "● Live", or "Gukesh D won" / "Draw" (the reason and score on hover). */
export function CardResult({ outcome, names, className }: { outcome: Outcome | null; names: Names; className?: string }) {
  if (!outcome) return <LiveNow className={styles.cardLive} />;
  return (
    <span className={cx(styles.cardResult, className)} title={resultLine(outcome, names)}>
      {resultHeadline(outcome, names)}
    </span>
  );
}

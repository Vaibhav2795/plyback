// How a live game stands, in the same words everywhere: "● Live · move 23" while it's on, then
// "Gukesh D won" / "Draw", the reason when known ("by checkmate") and the score.
import { cx } from '@/components/ui/cx';
import { outcomeText, shortName, type Outcome } from '@/lib/chess/termination';
import type { Side } from '@/types';
import styles from './GameResult.module.css';

type Names = Record<Side, string>;

/** "Gukesh D won" or "Draw": the line used on cards and in page titles. */
export const resultHeadline = (outcome: Outcome, names: Names) => outcomeText(outcome, names).headline;

/**
 * The tab's title: "Gukesh D vs Sindarov · Draw | Plyback", "… · Live | Plyback" while it's on,
 * "… · Starts in 3h | Plyback" before the first move (`waiting`).
 */
export const gameTitle = (names: Names, outcome: Outcome | null, waiting?: string | null) =>
  `${shortName(names.w)} vs ${shortName(names.b)} · ${outcome ? resultHeadline(outcome, names) : (waiting ?? 'Live')} | Plyback`;

/** "in 25m", "in 3h", "in 4 days". */
export function untilLabel(ms: number): string {
  const minutes = Math.max(1, Math.round(ms / 60_000));
  if (minutes < 60) return `in ${minutes}m`;
  const hours = Math.round(minutes / 60);
  return hours < 48 ? `in ${hours}h` : `in ${Math.round(hours / 24)} days`;
}

/** A game with no moves yet: "Starts in 3h" from the round's start time, else "Starting soon" / "Not started yet". */
export function notStartedLabel(startsAt: number | null, now: number): string {
  if (startsAt == null) return 'Not started yet';
  return startsAt > now ? `Starts ${untilLabel(startsAt - now)}` : 'Starting soon';
}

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
export function ResultBlock({
  outcome,
  names,
  move,
  connecting,
  waiting,
}: {
  outcome: Outcome | null;
  names: Names;
  move?: number;
  connecting?: boolean;
  /** Before the first move: "Starts in 3h" (see notStartedLabel). */
  waiting?: string | null;
}) {
  if (connecting || (waiting && !outcome))
    return (
      <div className={styles.block}>
        <span className={styles.connecting}>{connecting ? 'Connecting…' : waiting}</span>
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

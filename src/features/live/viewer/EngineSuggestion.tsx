'use client';

// The engine's best move in the position on screen, its line and why: for broadcasts and live games.
// Each move of the line can be clicked to see it on the board; "Back to game" returns.
import { useState } from 'react';
import { cx } from '@/components/ui/cx';
import { reasons } from '@/lib/analysis/explain';
import { formatEval } from '@/lib/analysis/winPercent';
import { playUci, toUci } from '@/lib/chess/moves';
import { lineSteps, type LineStep } from '@/features/replay/mobile/coach';
import { ArrowKey } from '@/features/replay/Arrows';
import type { EngineEval, VerboseMove } from '@/types';
import styles from './EngineSuggestion.module.css';

/** The arrow colour for the suggestion on the board. */
export const SUGGESTION_COLOUR = '#1d8fd1';

/** How many moves of the engine's line are shown (and can be stepped through). */
const LINE_MOVES = 8;

/** The move to draw on the board, when there is one. */
export const suggestedArrow = (fen: string | null, evaluation: EngineEval | undefined) =>
  fen && evaluation?.best && playUci(fen, evaluation.best) ? evaluation.best : null;

/** A line being looked at: the position it starts from, the line as it was when clicked, and how far in. */
export interface LinePreview {
  base: string;
  ply: number;
  line: string[];
  step: number;
}

/**
 * The board's state while a line is previewed: what to draw instead of the game position, and the
 * line's next move as the arrow. Moving to another position of the game drops the preview.
 */
export function useLinePreview(fen: string | null) {
  const [preview, setPreview] = useState<LinePreview | null>(null);
  const active = preview && preview.base === fen ? preview : null;
  if (preview && !active) setPreview(null);
  const steps = active ? lineSteps(active.base, active.ply, active.line, LINE_MOVES) : [];
  const shown: LineStep | null = active ? (steps[active.step] ?? null) : null;
  return {
    preview: active,
    setPreview,
    /** The position to draw, or null for the game's own. */
    shown,
    /** The line's next move from the shown position, for the arrow. */
    nextArrow: active ? (active.line[active.step + 1] ?? null) : null,
  };
}

export function EngineSuggestion({
  fen,
  ply,
  evaluation,
  lastMove,
  failed = false,
  preview,
  onPreview,
}: {
  fen: string;
  /** Moves played before this position. */
  ply: number;
  evaluation: EngineEval | undefined;
  /** The move that led here, so a recapture reads as one. */
  lastMove?: VerboseMove | null;
  failed?: boolean;
  preview: LinePreview | null;
  onPreview: (preview: LinePreview | null) => void;
}) {
  if (failed) return null;
  // While previewing, the line stays as it was clicked, even if the engine moves on.
  const line = preview?.line ?? evaluation?.pv ?? [];
  const steps = lineSteps(fen, ply, line, LINE_MOVES);
  // No legal moves (mate, stalemate): nothing to suggest.
  if (evaluation && !steps.length && !preview) return null;
  const best = steps[0];
  const sign = fen.split(' ')[1] === 'w' ? 1 : -1;
  const mate = evaluation?.mate != null && evaluation.mate * sign > 0 ? evaluation.mate * sign : null;
  const why = evaluation && best ? reasons(fen, toUci(best.move), { mate, pv: line, cp: sign * evaluation.cp, lastMove }).slice(0, 2) : [];
  const show = (step: number) => onPreview({ base: fen, ply, line, step });
  return (
    <section className={styles.suggestion} aria-label="Engine's suggestion">
      <p className={styles.heading}>
        Engine&apos;s suggestion
        <ArrowKey colour={SUGGESTION_COLOUR} label="The blue arrow on the board" />
      </p>
      {best ? (
        <>
          <p className={styles.best}>
            <button type="button" className={styles.bestMove} aria-pressed={preview?.step === 0} onClick={() => show(0)}>
              {best.label}
            </button>
            {evaluation && <span className={styles.score}>{formatEval(evaluation).replace(/^-/, '−')}</span>}
          </p>
          {steps.length > 1 && (
            <p className={styles.line} aria-label="The engine's line: click a move to see it on the board">
              {steps.map((step, k) => (
                <button
                  key={k}
                  type="button"
                  className={cx(styles.step, preview?.step === k && styles.current)}
                  aria-pressed={preview?.step === k}
                  onClick={() => show(k)}
                >
                  {step.label}
                </button>
              ))}
            </p>
          )}
          {preview ? (
            <div className={styles.previewBar}>
              <span>
                Showing the engine&apos;s line after <b>{steps[preview.step]?.label}</b>. Not played.
              </span>
              <span className={styles.previewButtons}>
                <button type="button" aria-label="Previous move in the line" disabled={preview.step === 0} onClick={() => show(preview.step - 1)}>
                  ‹
                </button>
                <button type="button" aria-label="Next move in the line" disabled={preview.step >= steps.length - 1} onClick={() => show(preview.step + 1)}>
                  ›
                </button>
                <button type="button" className={styles.reset} onClick={() => onPreview(null)}>
                  Back to game
                </button>
              </span>
            </div>
          ) : (
            why.length > 0 && (
              <ul className={styles.why}>
                {why.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
            )
          )}
        </>
      ) : (
        <p className={styles.thinking}>Thinking…</p>
      )}
    </section>
  );
}

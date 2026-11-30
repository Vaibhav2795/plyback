'use client';

// Moving pieces: answering the quiz and building a line of your own.
import { useCallback } from 'react';
import { sharedEngine } from '@/hooks/useEngine';
import { track } from '@/lib/analytics';
import { toUci } from '@/lib/chess/moves';
import { PRACTICE_REVERT_MS } from '@/lib/constants';
import { evaluate } from '@/lib/engine/evaluate';
import type { VerboseMove } from '@/types';
import type { BoardAccess } from './boardAccess';
import { judgedVerdict, quickVerdict, type Verdict } from './practice';
import type { Challenge, LineStep } from './types';

export function useAnswers({ now, patch }: BoardAccess, go: (ply: number) => void) {
  const updateChallenge = useCallback(
    (index: number, change: Partial<Challenge>) => patch((old) => (old.challenge?.index === index ? { challenge: { ...old.challenge, ...change } } : {})),
    [patch],
  );

  const attempt = useCallback(
    async (move: VerboseMove, fen: string) => {
      const { review: game, board: b, depth, open: opened } = now();
      if (!game || !b.challenge) return;
      const { index } = b.challenge;
      const shown = { fen, last: move };
      const stillHere = () => now().open?.id === opened?.id && now().board.challenge?.index === index;
      const apply = (verdict: Verdict) => {
        if (verdict.solved) {
          track('practice-solved');
          return updateChallenge(index, { solved: true, message: verdict.message, tone: 'ok', shown, busy: false });
        }
        updateChallenge(index, { message: verdict.message, tone: 'no', shown, busy: true });
        setTimeout(() => stillHere() && updateChallenge(index, { shown: null, busy: false }), PRACTICE_REVERT_MS);
      };
      const quick = quickVerdict(game, index, move);
      if (quick) return apply(quick);
      updateChallenge(index, { message: `Checking ${move.san}…`, tone: '', shown, busy: true });
      try {
        const after = await evaluate(sharedEngine(), fen, depth);
        if (stillHere()) apply(judgedVerdict(game, index, move, after));
      } catch (error) {
        if (stillHere()) updateChallenge(index, { message: error instanceof Error ? error.message : String(error), tone: 'no', shown: null, busy: false });
      }
    },
    [now, updateChallenge],
  );

  const addToVariation = useCallback(
    (step: LineStep) => {
      const { review: game, board: b, depth, judge } = now();
      if (!game) return;
      let variation = b.variation;
      if (!variation) {
        const next = game.moves[b.ply];
        // Playing the game's own next move just steps forward.
        if (next && toUci(next) === toUci(step.move) && !b.challenge) return go(b.ply + 1);
        variation = { base: b.ply, steps: [], index: 0 };
        // Coming out of a quiz, the answer already shown is the first step.
        const shown = b.challenge?.shown;
        if (b.challenge && shown?.last) {
          const first = { move: shown.last, before: game.fens[b.challenge.index], fen: shown.fen };
          variation = { base: b.challenge.index, steps: [first], index: 1 };
          judge(game, first, depth);
        }
        track('explore-line');
      }
      const steps = [...variation.steps.slice(0, variation.index), step];
      const quizzed = b.challenge ? [...b.quizzed, b.challenge.index] : b.quizzed;
      patch(() => ({
        variation: { ...variation, steps, index: variation.index + 1 },
        challenge: null,
        selected: null,
        playing: false,
        panel: 'analysis',
        quizzed,
      }));
      judge(game, step, depth);
    },
    [now, go, patch],
  );

  const commitMove = useCallback(
    (move: VerboseMove, before: string, fen: string) => {
      const { challenge } = now().board;
      patch(() => ({ selected: null }));
      if (challenge && !challenge.solved && !challenge.revealed) attempt(move, fen);
      else addToVariation({ move, before, fen });
    },
    [now, attempt, addToVariation, patch],
  );

  const select = useCallback((square: string | null) => patch(() => ({ selected: square, playing: false })), [patch]);
  const hint = useCallback(
    () => patch((old) => ({ challenge: old.challenge && { ...old.challenge, hint: Math.min(2, old.challenge.hint + 1), message: '' } })),
    [patch],
  );
  const reveal = useCallback(
    () => patch((old) => ({ challenge: old.challenge && { ...old.challenge, revealed: true, message: '', shown: null, busy: false } })),
    [patch],
  );
  const showStep = useCallback((index: number) => patch((old) => ({ variation: old.variation && { ...old.variation, index }, selected: null })), [patch]);
  const reset = useCallback(
    () => patch((old) => ({ challenge: null, variation: null, selected: null, playing: false, quizzed: [], previousPly: old.ply })),
    [patch],
  );

  return { hint, reveal, showStep, select, commitMove, reset };
}

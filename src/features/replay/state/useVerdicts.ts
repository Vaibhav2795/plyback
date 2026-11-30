'use client';

// Engine verdicts on moves the visitor tries in their own lines.
import { useCallback, useState } from 'react';
import { sharedEngine } from '@/hooks/useEngine';
import { rateLoss } from '@/lib/analysis/classify';
import { winPercent } from '@/lib/analysis/winPercent';
import { toUci } from '@/lib/chess/moves';
import { evaluate } from '@/lib/engine/evaluate';
import type { Review } from '@/types';
import type { LineStep, LineVerdict } from './types';

const keyOf = (step: LineStep) => `${step.before}|${toUci(step.move)}`;

async function rate(review: Review, step: LineStep, depth: number): Promise<LineVerdict> {
  const engine = sharedEngine();
  const at = review.fens.indexOf(step.before);
  const before = at >= 0 && review.evals[at] ? review.evals[at] : await evaluate(engine, step.before, depth);
  const after = await evaluate(engine, step.fen, depth);
  const sign = step.move.color === 'w' ? 1 : -1;
  const loss = Math.max(0, winPercent(sign * before.cp) - winPercent(sign * after.cp));
  return { state: 'rated', classification: toUci(step.move) === before.best ? 'best' : rateLoss(loss), loss, before, after };
}

export function useVerdicts(gameId: number) {
  const [store, setStore] = useState<{ gameId: number; verdicts: Record<string, LineVerdict> }>({ gameId, verdicts: {} });
  if (store.gameId !== gameId) setStore({ gameId, verdicts: {} });

  const put = useCallback(
    (key: string, verdict: LineVerdict) => setStore((old) => (old.gameId === gameId ? { ...old, verdicts: { ...old.verdicts, [key]: verdict } } : old)),
    [gameId],
  );

  const judge = useCallback(
    async (review: Review, step: LineStep, depth: number) => {
      const key = keyOf(step);
      if (store.verdicts[key]) return;
      put(key, { state: 'loading' });
      try {
        put(key, await rate(review, step, depth));
      } catch (error) {
        put(key, { state: 'failed', error: error instanceof Error ? error.message : String(error) });
      }
    },
    [store.verdicts, put],
  );

  const verdictFor = useCallback((step: LineStep | undefined) => (step ? store.verdicts[keyOf(step)] : undefined), [store.verdicts]);

  const clear = useCallback(() => setStore({ gameId, verdicts: {} }), [gameId]);

  return { judge, verdictFor, clear };
}

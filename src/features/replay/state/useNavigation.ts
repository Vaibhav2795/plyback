'use client';

// Moving through the game: stepping, jumping, autoplay and pausing at mistakes.
import { useCallback } from 'react';
import { useInterval } from '@/hooks/useInterval';
import { turningPoints } from '@/lib/analysis/turningPoints';
import { PLAY_INTERVAL_MS } from '@/lib/constants';
import type { PanelTab } from '@/state/GameSession';
import type { BoardAccess } from './boardAccess';
import { isPracticeMove } from './practice';
import type { Challenge } from './types';
import { atPly } from './useBoardState';

const newChallenge = (index: number): Challenge => ({ index, solved: false, revealed: false, message: '', tone: '', hint: 0, shown: null, busy: false });

export function useNavigation({ now, patch }: BoardAccess, playing: boolean) {
  const go = useCallback((ply: number) => patch((old) => atPly(old, Math.max(0, Math.min(ply, now().review?.moves.length ?? 0)))), [now, patch]);
  const setPanel = useCallback((panel: PanelTab) => patch(() => ({ panel, selected: null })), [patch]);
  const flip = useCallback(() => patch((old) => ({ flipped: !old.flipped, previousPly: -9 })), [patch]);

  /** Pauses on the position before a mistake so the visitor can try first. */
  const startChallenge = useCallback(
    (index: number) =>
      patch((old) => ({
        ply: index,
        previousPly: old.ply,
        playing: false,
        variation: null,
        selected: null,
        challenge: newChallenge(index),
        panel: 'analysis',
      })),
    [patch],
  );

  /** Called before stepping or jumping to a ply. True if a challenge took over. */
  const intercept = useCallback(
    (target: number) => {
      const { review: game, user, practice, board: b } = now();
      const index = target - 1;
      if (!game || !practice || b.variation || b.quizzed.includes(index) || !isPracticeMove(game, index, user)) return false;
      startChallenge(index);
      return true;
    },
    [now, startChallenge],
  );

  const leaveChallenge = useCallback(
    (advance: boolean) => {
      const { challenge } = now().board;
      if (!challenge) return;
      patch((old) => ({ ...atPly(old, challenge.index + (advance ? 1 : 0)), quizzed: [...old.quizzed, challenge.index] }));
    },
    [now, patch],
  );

  const forward = useCallback(() => {
    const { review: game, board: b } = now();
    if (!game) return;
    if (b.challenge) return leaveChallenge(true);
    if (b.variation)
      return patch((old) =>
        old.variation && old.variation.index < old.variation.steps.length
          ? { variation: { ...old.variation, index: old.variation.index + 1 }, selected: null }
          : {},
      );
    if (b.ply < game.moves.length && !intercept(b.ply + 1)) go(b.ply + 1);
  }, [now, go, intercept, leaveChallenge, patch]);

  const back = useCallback(() => {
    const { review: game, board: b } = now();
    if (!game) return;
    if (!b.variation) return go(b.ply - 1);
    if (b.variation.index <= 1) return go(b.variation.base);
    patch((old) => ({ variation: old.variation && { ...old.variation, index: old.variation.index - 1 }, selected: null }));
  }, [now, go, patch]);

  const jump = useCallback(
    (target: number) => {
      if (intercept(target)) return;
      go(target);
      setPanel('analysis');
    },
    [intercept, go, setPanel],
  );

  const jumpTurningPoint = useCallback(
    (direction: 1 | -1) => {
      const { review: game, board: b } = now();
      if (!game) return;
      const plies = turningPoints(game.rated).map((t) => t.index + 1);
      const from = b.challenge ? b.ply + 1 : b.ply;
      const target = direction > 0 ? plies.find((p) => p > from) : [...plies].reverse().find((p) => p < b.ply);
      if (target != null) jump(target);
    },
    [now, jump],
  );

  const togglePlay = useCallback(() => {
    const { review: game, board: b } = now();
    if (!game) return;
    if (b.playing) return patch(() => ({ playing: false }));
    const from = b.ply >= game.moves.length && !b.variation && !b.challenge ? 0 : b.ply;
    patch((old) => ({ ...atPly(old, from), playing: true }));
  }, [now, patch]);
  const stopPlay = useCallback(() => patch(() => ({ playing: false })), [patch]);

  useInterval(
    () => {
      const { review: game, board: b } = now();
      if (!game || b.ply >= game.moves.length) return stopPlay();
      if (intercept(b.ply + 1)) return;
      patch((old) => ({ ply: old.ply + 1, previousPly: old.ply }));
    },
    playing ? PLAY_INTERVAL_MS : null,
  );

  return { go, setPanel, flip, startChallenge, leaveChallenge, forward, back, jump, jumpTurningPoint, togglePlay, stopPlay };
}

'use client';

// Everything the replay screen can do, built on the board state.
import { useCallback, useEffect, useRef } from 'react';
import type { BoardAccess, Inputs } from './boardAccess';
import { useAnswers } from './useAnswers';
import { useBoardState, type BoardState } from './useBoardState';
import { useNavigation } from './useNavigation';

export function useReplayController(inputs: Inputs) {
  const [board, setBoard] = useBoardState(inputs.open);
  const latest = useRef({ ...inputs, board });
  useEffect(() => {
    latest.current = { ...inputs, board };
  });
  const patch = useCallback((change: (old: BoardState) => Partial<BoardState>) => setBoard((old) => ({ ...old, ...change(old) })), [setBoard]);
  const now = useCallback(() => latest.current, []);
  const access: BoardAccess = { now, patch };
  const navigation = useNavigation(access, board.playing);
  const answers = useAnswers(access, navigation.go);
  return { board, ...navigation, ...answers };
}
export type ReplayController = ReturnType<typeof useReplayController>;

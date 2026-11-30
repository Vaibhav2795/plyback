'use client';

// Holds the open review above the pages, so analysis carries on while you look around.
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useStoredState } from '@/hooks/useStoredState';
import { DEFAULT_DEPTH, STORAGE_KEYS } from '@/lib/constants';
import { useGameSession } from '@/state/GameSession';
import { usePlayerSession } from '@/state/PlayerSession';
import { boardArrows, boardView, evalForBar, hidesEngine, squareRating } from './state/derive';
import { isPracticeMove } from './state/practice';
import { useAnalysis } from './state/useAnalysis';
import { useLiveLines } from './state/useLiveLines';
import { useReplayController } from './state/useReplayController';
import { useVerdicts } from './state/useVerdicts';

export type ShareMode = 'game' | 'move';

function useReviewValue() {
  const { open } = useGameSession();
  const { player } = usePlayerSession();
  const user = player?.username ?? '';
  const [depth, setDepth] = useState<number>(DEFAULT_DEPTH);
  const [liveOn, setLiveOn] = useState(true);
  const [practice, setPractice] = useStoredState<boolean>(STORAGE_KEYS.practice, true);
  const [explorerSource, setExplorerSource] = useState<'mine' | 'masters'>('mine');
  const [shareMode, setShareMode] = useState<ShareMode | null>(null);
  // The better-move arrow. Always on for desktop; the phone layout starts with it off.
  const [bestArrow, setBestArrow] = useState(true);

  const analysis = useAnalysis(open, depth);
  const review = analysis.id === (open?.id ?? 0) ? analysis.review : null;
  const verdicts = useVerdicts(open?.id ?? 0);
  const controller = useReplayController({ open, review, user, practice, depth, judge: verdicts.judge });
  const { board, startChallenge, go } = controller;

  const view = review ? boardView(review, board) : null;
  const wantsLive = !!review && board.panel === 'analysis' && liveOn && !hidesEngine(board);
  const live = useLiveLines(wantsLive && view ? view.fen : null);
  const step = board.variation?.steps[board.variation.index - 1];
  const verdict = verdicts.verdictFor(step);

  // A habit example opens as a quiz at its move, or just after it when it is not quizzable.
  const [handled, setHandled] = useState(0);
  useEffect(() => {
    const index = open?.challengeAt;
    if (!open || index == null || !review || board.id !== open.id || handled === open.id) return;
    queueMicrotask(() => {
      setHandled(open.id);
      if (review.done && isPracticeMove(review, index, user)) startChallenge(index);
      else go(index + 1);
    });
  }, [open, review, board.id, handled, user, startChallenge, go]);

  return {
    open,
    user,
    review,
    analysis,
    view,
    live,
    liveOn,
    setLiveOn,
    depth,
    setDepth,
    practice,
    setPractice,
    explorerSource,
    setExplorerSource,
    shareMode,
    setShareMode,
    verdict,
    bestArrow,
    setBestArrow,
    arrows: review && view ? boardArrows(review, board, view.fen, live, bestArrow) : [],
    evaluation: review ? evalForBar(review, board, verdict) : null,
    rating: review && view ? squareRating(review, board, view.offGame) : null,
    ...controller,
    reanalyse: () => {
      controller.reset();
      verdicts.clear();
      analysis.rerun();
    },
  };
}

type ReviewContext = ReturnType<typeof useReviewValue>;
const Context = createContext<ReviewContext | null>(null);

export function ReviewProvider({ children }: { children: ReactNode }) {
  return <Context.Provider value={useReviewValue()}>{children}</Context.Provider>;
}

export const useReview = () => useContext(Context) as ReviewContext;

'use client';

// Everything the broadcast game page shows, worked out from the round stream: the board's moves,
// engine ratings (book moves set by the masters database), explanations, accuracy so far, time
// per move and where the game stands in opening theory.
import { useEffect, useMemo, useState } from 'react';
import { accuracyOf } from '@/lib/analysis/turningPoints';
import { emptyFeed, feedOutcome, type Feed } from '@/lib/live/feed';
import type { Outcome } from '@/lib/chess/termination';
import { notStartedLabel } from '../GameResult';
import { positionKey } from '@/lib/chess/fen';
import { chess960Number } from '@/lib/chess/variant';
import { moveTimes, readTimeControl, type MoveTime, type ThinkSample } from '@/lib/live/timing';
import type { EngineEval, Phase, Review, ReviewedMove, Side, VerboseMove } from '@/types';
import { bookStates, useLiveEvals, type BookState } from '../viewer/useLiveEvals';
import { useRound, type RoundPlayer, type RoundState } from './roundStore';
import { useOpeningHistory, type OpeningHistory } from './useOpeningHistory';

/** How long to wait for a board to show up in its round's stream before calling it missing. */
const MISSING_AFTER_MS = 8000;
export const PHASES: Phase[] = ['Opening', 'Middlegame', 'Endgame'];

/** `scheduled`: the game is known (from the round's pairings or the stream) but has no moves yet. */
export type BroadcastStatus = 'connecting' | 'scheduled' | 'live' | 'over' | 'missing' | 'error';

/** A player's accuracy shows once they have this many rated (not book, not forced) moves. */
export const MIN_RATED_MOVES = 5;

export interface SideAccuracy {
  side: Side;
  /** Null until the player has MIN_RATED_MOVES rated moves. */
  overall: number | null;
  /** Rated moves counted (not book, not forced). */
  count: number;
  /** Per phase, null until the player has MIN_RATED_MOVES rated moves in it. */
  phases: Record<Phase, number | null>;
}

export interface PlayerDetails extends RoundPlayer {
  name: string;
  title?: string;
  rating?: number;
}

export interface BroadcastGame {
  round: RoundState;
  feed: Feed;
  status: BroadcastStatus;
  /** For the graph: full evaluations, and quick ones where those aren't in yet. */
  graph: (EngineEval | undefined)[];
  evals: (EngineEval | undefined)[];
  rated: (ReviewedMove | null)[];
  engineFailed: boolean;
  theory: OpeningHistory;
  times: MoveTime[];
  accuracy: SideAccuracy[];
  /** The book run: its last move (index, -1 for none) and the opening it reached. */
  bookRun: BookRun;
  /** Moves rated by the engine so far, of all moves. */
  ratedCount: number;
  /** A review-shaped view of the game for the shared coaching text (coachFor). */
  review: Review;
  players: Record<Side, PlayerDetails>;
  /** How it ended (who won, and why when known); null while it's on. */
  outcome: Outcome | null;
  /** When the PGN couldn't be read to the end: the board's current position from Lichess, if known. */
  latestFen: string | null;
  opening: string;
  /** Before the first move: "Starts in 3h", "Starting soon" or "Not started yet"; null otherwise. */
  waiting: string | null;
  /** The clock running for the side to move, while the game is on; null otherwise. */
  running: RunningSide | null;
}

export interface BookRun {
  last: number;
  opening: string | null;
}

export interface RunningSide {
  side: Side;
  /** That side's last [%clk], in seconds. */
  lastClock: number;
  /** The round's think time for the current position, if it has one. */
  sample: ThinkSample | null;
  /** When the newest move reached us (ms). */
  receivedAt: number;
}

/** The side to move's clock to run: its last [%clk], and what times its thinking. */
export function runningSide(feed: Feed, times: MoveTime[], sample: ThinkSample | undefined, receivedAt: number): RunningSide | null {
  const fen = feed.fens.at(-1);
  if (!fen || feed.result) return null;
  const side = fen.split(' ')[1] as Side;
  let lastClock: number | null = null;
  for (let i = times.length - 1; i >= 0 && lastClock == null; i--) if ((i % 2 === 0) === (side === 'w')) lastClock = times[i].left;
  if (lastClock == null) return null;
  // A sample taken before the newest move describes an earlier position: not this think.
  return { side, lastClock, sample: sample && sample.key === positionKey(fen) ? sample : null, receivedAt };
}

/** Moves that count for accuracy: rated, and neither book nor forced. */
const counts = (move: ReviewedMove | null | undefined): move is ReviewedMove => !!move && move.classification !== 'book' && move.classification !== 'forced';

/**
 * Accuracy per side, overall and by phase, over the moves rated so far. Each figure needs
 * MIN_RATED_MOVES counted moves; until then it is null.
 */
export function accuracySoFar(moves: { color: Side }[], rated: (ReviewedMove | null)[]): SideAccuracy[] {
  const view = { moves, rated: rated as ReviewedMove[] } as Pick<Review, 'moves' | 'rated'>;
  const enough = (test: (i: number) => boolean) => {
    const n = moves.filter((_, i) => counts(rated[i]) && test(i)).length;
    return n >= MIN_RATED_MOVES ? accuracyOf(view, (i) => counts(rated[i]) && test(i)) : null;
  };
  return (['w', 'b'] as const).map((side) => {
    const mine = (i: number) => moves[i].color === side;
    return {
      side,
      overall: enough(mine),
      count: moves.filter((_, i) => mine(i) && counts(rated[i])).length,
      phases: Object.fromEntries(PHASES.map((phase) => [phase, enough((i) => mine(i) && rated[i]?.phase === phase)])) as Record<Phase, number | null>,
    };
  });
}

/** The last move of the game's book run (index), or -1 when the first move isn't book. */
export function lastBookMove(rated: (ReviewedMove | null)[]): number {
  let last = -1;
  for (let i = 0; i < rated.length; i++) {
    const kind = rated[i]?.classification;
    if (kind === 'book') last = i;
    else if (kind !== 'forced') break;
  }
  return last;
}

function useMissing(round: RoundState, found: boolean) {
  const [missing, setMissing] = useState(false);
  const waiting = round.status === 'live' && !found;
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => setMissing(true), MISSING_AFTER_MS);
    return () => {
      clearTimeout(timer);
      setMissing(false);
    };
  }, [waiting]);
  return round.status === 'missing' || (waiting && missing);
}

const NO_FENS: string[] = [];
const NO_MOVES: VerboseMove[] = [];

export function useBroadcastGame(roundId: string, gameId: string, focus: number | null): BroadcastGame {
  const round = useRound(roundId);
  const board = round.boards.find((b) => b.id === gameId);
  const [blank] = useState(emptyFeed);
  const feed = board?.feed ?? blank;
  const missing = useMissing(round, !!board);
  // Chess960: the masters database is standard chess only, so no theory and no book moves.
  const chess960 = feed.variant === 'chess960';
  const theory = useOpeningHistory(chess960 ? NO_FENS : feed.fens, chess960 ? NO_MOVES : feed.moves);
  const book = useMemo(
    () => (chess960 ? feed.moves.map((): BookState => 'out') : bookStates(theory.entries, theory.unavailable)),
    [chess960, feed.moves, theory.entries, theory.unavailable],
  );
  const last = Math.max(0, feed.fens.length - 1);
  const { evals, graph, rated, failed } = useLiveEvals(feed.fens, feed.moves, focus == null ? last : Math.min(focus, last), book);

  const tags = feed.tags;
  const clocks = feed.clocks;
  const times = useMemo(() => {
    const list = clocks ?? [];
    // The PGN's TimeControl tag, else the event's time control from its details.
    const fromTag = readTimeControl(tags?.TimeControl, list[0] ?? list[1]);
    const control = fromTag.base != null ? fromTag : readTimeControl(round.timeControl, list[0] ?? list[1]);
    return moveTimes(list, control, !!feed.result);
  }, [clocks, tags, feed.result, round.timeControl]);

  const accuracy = useMemo(() => accuracySoFar(feed.moves, rated), [feed.moves, rated]);
  const bookLast = lastBookMove(rated);
  const bookEntry = theory.entries[bookLast];
  const bookRun = { last: bookLast, opening: bookEntry?.status === 'theory' ? (bookEntry.opening?.name ?? null) : null };
  const knownOpening = [...theory.entries].reverse().find((e) => (e.status === 'theory' || e.status === 'novelty' || e.status === 'rare') && e.opening);
  const openingInfo = knownOpening && 'opening' in knownOpening ? knownOpening.opening : null;
  const startNumber = chess960 && feed.fens[0] ? chess960Number(feed.fens[0]) : null;
  const opening = chess960
    ? `Chess960 start${startNumber != null ? ` #${startNumber}` : ''}`
    : openingInfo
      ? `${openingInfo.name}`
      : tags?.Opening && tags.Opening !== '?'
        ? tags.Opening
        : '';
  const review = useMemo(
    () => ({ record: { opening: opening || 'opening' }, fens: feed.fens, moves: feed.moves, evals, rated }) as unknown as Review,
    [opening, feed.fens, feed.moves, evals, rated],
  );

  const player = (side: Side): PlayerDetails => {
    const live = side === 'w' ? feed.white : feed.black;
    const fromRound = round.players[live.name] ?? {};
    const fideTag = Number(tags?.[side === 'w' ? 'WhiteFideId' : 'BlackFideId']);
    return { name: live.name, title: live.title, rating: live.rating, fed: fromRound.fed, fideId: fideTag || fromRound.fideId };
  };

  const outcome = useMemo(() => feedOutcome(feed), [feed]);
  const status: BroadcastStatus = missing
    ? 'missing'
    : !board
      ? round.status === 'error'
        ? 'error'
        : 'connecting'
      : feed.result
        ? 'over'
        : feed.moves.length
          ? 'live'
          : 'scheduled';

  // Before the first move, the time to the round's start (refreshed every 30 seconds).
  const scheduled = status === 'scheduled';
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!scheduled) return;
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, [scheduled]);
  const waiting = scheduled ? notStartedLabel(round.startsAt, now) : null;

  const sample = round.think[gameId];
  const receivedAt = board?.receivedAt ?? 0;
  const running = useMemo(() => (board ? runningSide(feed, times, sample, receivedAt) : null), [board, feed, times, sample, receivedAt]);

  return {
    waiting,
    running,
    round,
    feed,
    status,
    evals,
    graph,
    rated,
    engineFailed: failed,
    theory,
    times,
    accuracy,
    ratedCount: rated.filter(Boolean).length,
    bookRun,
    review,
    players: { w: player('w'), b: player('b') },
    opening,
    latestFen: feed.parseError ? (round.fens[gameId] ?? null) : null,
    outcome,
  };
}

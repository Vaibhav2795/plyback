// First half of the habits report: walk each game and collect the moments that matter.
import { classifyMove } from '@/lib/analysis/classify';
import { moveAccuracy, meanAccuracy } from '@/lib/analysis/accuracy';
import { detectTactics, type Tactic } from '@/lib/analysis/tactics';
import { hangingPieces } from '@/lib/analysis/threats';
import { winPercent } from '@/lib/analysis/winPercent';
import { timeSpent } from '@/lib/chess/clock';
import { PIECE_NAMES } from '@/lib/chess/material';
import { playUci, toUci } from '@/lib/chess/moves';
import { percent } from '@/lib/format';
import type { AnalysedGame, HabitInstance, Phase, ReviewedMove } from '@/types';

export const TACTIC_WORDS: Record<Tactic['id'], string> = {
  fork: 'forks',
  pin: 'pins',
  skewer: 'skewers',
  discovered: 'discovered attacks',
  discoveredcheck: 'discovered checks',
  backrank: 'back-rank mates',
  backthreat: 'back-rank threats',
  defender: 'chances to remove a defender',
  doublecheck: 'double checks',
  smothered: 'smothered mates',
};
const tacticLabel = (t: Tactic) => (t.id === 'fork' && t.piece ? `${PIECE_NAMES[t.piece]} forks` : TACTIC_WORDS[t.id]);

export interface OpeningRecord {
  name: string;
  side: 'w' | 'b';
  games: number;
  trouble: number;
  examples: HabitInstance[];
}

export class HabitSignals {
  /** Instances grouped by habit id, in the order first seen. */
  readonly bags = new Map<string, HabitInstance[]>();
  readonly phases: Record<Phase, { accuracies: (number | null)[]; errors: number; moves: number }> = {
    Opening: { accuracies: [], errors: 0, moves: 0 },
    Middlegame: { accuracies: [], errors: 0, moves: 0 },
    Endgame: { accuracies: [], errors: 0, moves: 0 },
  };
  readonly gameAccuracies: number[] = [];
  readonly openings = new Map<string, OpeningRecord>();
  winning = 0;
  winningLost = 0;
  winningDrawn = 0;
  timedGames = 0;
  openingTimeShare = 0;
  lateMoves = 0;
  earlyMoves = 0;
  private seen = new Set<string>();

  /** `once` stops a chance that stays on the board for several moves counting repeatedly. */
  add(id: string, example: HabitInstance, once?: string) {
    if (once) {
      const key = `${id}|${example.game}|${once}`;
      if (this.seen.has(key)) return;
      this.seen.add(key);
    }
    const bag = this.bags.get(id);
    if (bag) bag.push(example);
    else this.bags.set(id, [example]);
  }
}

const signOf = (game: AnalysedGame) => (game.side === 'w' ? 1 : -1);

/** Hanging pieces, missed mates and clock trouble on one of the player's bad moves. */
function badMove(signals: HabitSignals, game: AnalysedGame, example: HabitInstance) {
  const i = example.ply;
  const move = game.moves[i];
  const sign = signOf(game);
  const before = game.evals[i];
  const after = game.evals[i + 1];
  const moveNumber = Math.floor(i / 2) + 1;
  const reply = after.best;
  // Left a piece where it can be taken, and the engine's reply takes it.
  const taken = reply ? hangingPieces(game.fens[i + 1], game.side).find((h) => h.type !== 'p' && h.square === reply.slice(2, 4)) : undefined;
  if (taken)
    signals.add(moveNumber > 25 ? 'hangLate' : 'hangEarly', {
      ...example,
      note: `${move.san} leaves the ${PIECE_NAMES[taken.type]} on ${taken.square} to be taken`,
    });
  const hadMate = before.mate != null && before.mate * sign > 0;
  if (hadMate && !(after.mate != null && after.mate * sign > 0)) signals.add('missedMate', { ...example, note: `Forced mate available before ${move.san}` });

  const left = game.clocks[i];
  const spent = timeSpent(game, i);
  if (left != null && game.baseTime && game.timeClass !== 'daily' && left < Math.max(15, game.baseTime * 0.1)) signals.add('timeTrouble', example);
  else if (spent != null && spent < 3 && game.timeClass !== 'daily' && game.timeClass !== 'bullet' && moveNumber > 10)
    signals.add('rushed', { ...example, note: `${move.san} was played in ${spent.toFixed(1)}s` });
}

/** Tactics the player missed, or allowed, with a costly move. */
function tacticSignals(signals: HabitSignals, game: AnalysedGame, example: HabitInstance) {
  const i = example.ply;
  const move = game.moves[i];
  const best = game.evals[i].best;
  if (best && best !== toUci(move)) {
    const missed = detectTactics(game.fens[i], best)[0];
    if (missed)
      signals.add(`missed:${tacticLabel(missed)}`, { ...example, note: `${playUci(game.fens[i], best)?.san} was there instead of ${move.san}` }, best);
  }
  const reply = game.evals[i + 1].best;
  if (!reply) return;
  const walked = detectTactics(game.fens[i + 1], reply)[0];
  if (walked) signals.add(`allowed:${tacticLabel(walked)}`, { ...example, note: `${move.san} allows ${playUci(game.fens[i + 1], reply)?.san}` }, reply);
}

/** Whether the player had a winning position, and what became of it. */
function conversion(signals: HabitSignals, game: AnalysedGame, rated: ReviewedMove[], gameIndex: number, wonAt: number | null) {
  const sign = signOf(game);
  const last = game.evals[game.evals.length - 1];
  // The final position counts too, for games that end while you are ahead.
  const at = wonAt ?? (game.moves.length > 16 && winPercent(sign * last.cp) >= 80 ? game.moves.length - 1 : null);
  if (at == null) return;
  signals.winning++;
  if (game.result === 'W') return;
  if (game.result === 'L') signals.winningLost++;
  else signals.winningDrawn++;
  const turn = rated
    .map((move, i) => ({ i, move }))
    .filter(({ i, move }) => i >= at && game.moves[i].color === game.side && move.loss >= 10)
    .sort((a, b) => b.move.loss - a.move.loss)[0];
  // The cost is what was on the board when winning, minus what the result was worth.
  const peak = Math.max(...game.evals.slice(at).map((e) => winPercent(sign * e.cp)));
  signals.add('thrown', {
    game: gameIndex,
    ply: turn ? turn.i : at,
    loss: Math.max(0, peak - (game.result === 'D' ? 50 : 0)),
    note: game.result === 'L' ? 'Winning, then lost' : 'Winning, then drawn',
  });
}

/** Whether the opening had already gone wrong after about twelve moves. */
function openingCheck(signals: HabitSignals, game: AnalysedGame, rated: ReviewedMove[], gameIndex: number) {
  const key = `${game.opening}|${game.side}`;
  const record = signals.openings.get(key) ?? { name: game.opening, side: game.side, games: 0, trouble: 0, examples: [] };
  signals.openings.set(key, record);
  record.games++;
  const at = Math.min(24, game.evals.length - 1);
  const score = signOf(game) * game.evals[at].cp;
  if (at < 16 || score > -150) return;
  record.trouble++;
  let worst: HabitInstance | null = null;
  for (let i = 0; i < at; i++) {
    if (game.moves[i].color === game.side && (!worst || rated[i].loss > worst.loss)) worst = { game: gameIndex, ply: i, loss: rated[i].loss };
  }
  if (worst) record.examples.push({ ...worst, loss: 50 - winPercent(score), note: 'Already clearly worse by move 12' });
}

/** Time spent on the first ten moves, as a share of the starting clock. */
function openingClock(signals: HabitSignals, game: AnalysedGame, gameIndex: number) {
  if (!game.baseTime || game.timeClass === 'daily') return;
  let used = 0;
  let counted = 0;
  game.moves.forEach((move, i) => {
    const spent = timeSpent(game, i);
    if (move.color !== game.side || spent == null || Math.floor(i / 2) + 1 > 10) return;
    used += spent;
    counted++;
  });
  if (counted < 8) return;
  signals.timedGames++;
  const share = used / game.baseTime;
  signals.openingTimeShare += share;
  if (share > 0.25)
    signals.add('slowOpening', {
      game: gameIndex,
      ply: Math.min(18, game.moves.length - 1),
      loss: share * 100,
      note: `${percent(used, game.baseTime)}% of the clock on the first 10 moves`,
    });
}

function collectGame(signals: HabitSignals, game: AnalysedGame, gameIndex: number) {
  const rated = game.moves.map((_, i) => classifyMove(game, i));
  const accuracies: (number | null)[] = [];
  let wonAt: number | null = null;
  rated.forEach((rating, i) => {
    const mine = game.moves[i].color === game.side;
    // "Winning" means clearly ahead after the opening, judged on either side's turn.
    if (i >= 16 && wonAt == null && (mine ? rating.before : 100 - rating.before) >= 80) wonAt = i;
    if (!mine) return;
    const accuracy = moveAccuracy(rating);
    accuracies.push(accuracy);
    const phase = signals.phases[rating.phase];
    phase.moves++;
    if (accuracy != null) phase.accuracies.push(accuracy);
    const bad = rating.classification === 'mistake' || rating.classification === 'blunder';
    if (bad) phase.errors++;
    if (Math.floor(i / 2) + 1 > 25) signals.lateMoves++;
    else signals.earlyMoves++;
    if (rating.loss < 8 || rating.classification === 'book' || rating.classification === 'forced') return;
    const example = { game: gameIndex, ply: i, loss: rating.loss };
    if (bad) badMove(signals, game, example);
    tacticSignals(signals, game, example);
  });
  const accuracy = meanAccuracy(accuracies);
  if (accuracy != null) signals.gameAccuracies.push(accuracy);
  conversion(signals, game, rated, gameIndex, wonAt);
  openingClock(signals, game, gameIndex);
  openingCheck(signals, game, rated, gameIndex);
}

/** Walks every game and gathers the moments that matter. */
export function collectSignals(games: AnalysedGame[]): HabitSignals {
  const signals = new HabitSignals();
  games.forEach((game, i) => collectGame(signals, game, i));
  return signals;
}

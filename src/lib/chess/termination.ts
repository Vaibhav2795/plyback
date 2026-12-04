// How a finished game ended: who won, and why, only when we know. In order:
//   1. what the source says (a PGN's [Termination] tag, or Lichess's game status);
//   2. the final position: checkmate, stalemate, insufficient material, threefold repetition,
//      the 50-move rule;
//   3. a decisive game whose loser's clock shows 0:00 was lost on time.
// Otherwise there is no reason: a decisive game without mate is not assumed resigned, and a draw
// is not assumed agreed. A reason that contradicts the result (a "draw" reason for 1-0) is ignored.
import { positionKey } from './fen';
import { chessJsAt } from './variant';
import type { Side } from '@/types';

export type Reason = 'checkmate' | 'resignation' | 'time' | 'stalemate' | 'repetition' | 'insufficient' | 'fifty' | 'agreement' | 'forfeit';

export const REASON_TEXT: Record<Reason, string> = {
  checkmate: 'by checkmate',
  resignation: 'by resignation',
  time: 'on time',
  stalemate: 'by stalemate',
  repetition: 'by threefold repetition',
  insufficient: 'by insufficient material',
  fifty: 'by the 50-move rule',
  agreement: 'by agreement',
  forfeit: 'by forfeit',
};

const DECISIVE: Reason[] = ['checkmate', 'resignation', 'time', 'forfeit'];
const DRAWN: Reason[] = ['stalemate', 'repetition', 'insufficient', 'fifty', 'agreement'];

export interface Outcome {
  /** "1-0", "0-1" or "½-½". */
  score: string;
  winner: Side | null;
  reason: Reason | null;
}

/** Lichess game statuses (/api/stream/game, TV, status events) that say why. */
const LICHESS_STATUS: Record<string, Reason> = {
  mate: 'checkmate',
  resign: 'resignation',
  outoftime: 'time',
  stalemate: 'stalemate',
};

/**
 * The reason a source gives: a Lichess status ("mate", "resign", "outoftime", "stalemate"…) or a
 * PGN Termination tag in any of its usual wordings ("Time forfeit", "Normal", "insufficient",
 * "Carlsen won by resignation", "Game drawn by repetition"…). Null when it doesn't say.
 */
export function reasonFromSource(source: string | undefined): Reason | null {
  const text = source?.trim().toLowerCase() ?? '';
  if (!text) return null;
  if (LICHESS_STATUS[text]) return LICHESS_STATUS[text];
  // Lichess's "timeout" is a player leaving the game (the other claimed it): none of our reasons.
  if (text === 'timeout') return null;
  // Draws first: "drawn by timeout vs insufficient material" is a draw by insufficient material.
  if (/stalemate/.test(text)) return 'stalemate';
  if (/insufficient/.test(text)) return 'insufficient';
  if (/repetition|threefold|3-fold/.test(text)) return 'repetition';
  if (/50|fifty/.test(text)) return 'fifty';
  if (/agree|mutual/.test(text)) return 'agreement';
  if (/checkmate|\bmated?\b/.test(text)) return 'checkmate';
  if (/resign/.test(text)) return 'resignation';
  if (/time forfeit|on time|out ?of ?time|flag/.test(text)) return 'time';
  if (/forfeit|abandon|no[- ]?show|default|walkover/.test(text)) return 'forfeit';
  // "Normal", "Unterminated", "Rules infraction", Lichess's "draw" (agreed or claimed: unknown)…
  return null;
}

/** What the final position shows, for a game with this result. */
function reasonFromPosition(fens: string[], winner: Side | null): Reason | null {
  const last = fens.at(-1);
  if (!last) return null;
  const chess = chessJsAt(last);
  if (chess.in_checkmate()) {
    // The side to move is mated: the other one won.
    const mated = last.split(' ')[1] as Side;
    return winner && winner !== mated ? 'checkmate' : null;
  }
  if (winner) return null;
  if (chess.in_stalemate()) return 'stalemate';
  if (chess.insufficient_material()) return 'insufficient';
  const key = positionKey(last);
  if (fens.filter((fen) => positionKey(fen) === key).length >= 3) return 'repetition';
  if (Number(last.split(' ')[4]) >= 100) return 'fifty';
  return null;
}

function normaliseScore(result: string | null | undefined): string | null {
  if (!result) return null;
  const score = result.trim().replace('1/2-1/2', '½-½');
  return score === '1-0' || score === '0-1' || score === '½-½' ? score : null;
}

export interface OutcomeInput {
  /** "1-0", "0-1", "½-½" (or "1/2-1/2"); anything else is not finished. */
  result: string | null | undefined;
  /** What the source says: a Termination tag or a Lichess status. */
  source?: string;
  /** The game's positions in order (the last is the final one), for mate, draws and repetition. */
  fens?: string[];
  /** The loser's clock after their last move, in seconds, when known. */
  loserClock?: number | null;
}

/** How the game ended, or null while it is being played. */
export function gameOutcome({ result, source, fens = [], loserClock }: OutcomeInput): Outcome | null {
  const score = normaliseScore(result);
  if (!score) return null;
  const winner: Side | null = score === '1-0' ? 'w' : score === '0-1' ? 'b' : null;
  const fits = (reason: Reason | null) => reason && (winner ? DECISIVE : DRAWN).includes(reason);
  const said = reasonFromSource(source);
  if (fits(said)) return { score, winner, reason: said };
  const seen = reasonFromPosition(fens, winner);
  if (seen) return { score, winner, reason: seen };
  if (winner && loserClock != null && loserClock < 1) return { score, winner, reason: 'time' };
  return { score, winner, reason: null };
}

/** The mover's clock after each move (seconds, from [%clk]): the loser's last one. */
export function lastClockOf(clocks: (number | undefined)[] | undefined, side: Side, firstPly = 0): number | null {
  if (!clocks) return null;
  for (let i = clocks.length - 1; i >= 0; i--) {
    const mover: Side = (i + firstPly) % 2 === 0 ? 'w' : 'b';
    if (mover === side && clocks[i] != null) return clocks[i] as number;
  }
  return null;
}

/** "Sindarov" from "Sindarov, Javokhir" (broadcast names are "Surname, First"); other names as they are. */
export const shortName = (name: string) => (name.includes(',') ? name.split(',')[0].trim() : name.trim());

/** "Draw" or "Gukesh D won", the reason ("by checkmate") when known, and the score. */
export function outcomeText(outcome: Outcome, names: Record<Side, string>): { headline: string; reason: string | null; score: string } {
  return {
    headline: outcome.winner ? `${shortName(names[outcome.winner])} won` : 'Draw',
    reason: outcome.reason ? REASON_TEXT[outcome.reason] : null,
    score: outcome.score,
  };
}

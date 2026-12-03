// Where a game stands against the Lichess Masters database, move by move: in book (a move played
// in at least BOOK_MIN_GAMES master games and BOOK_MIN_SHARE of the games from its position:
// how often, how White scored, notable games), then the move that leaves book (a novelty when no
// master played it, else a rare move), and out of book after it, even if a later position is
// back in the database (a transposition). Positions are fetched one at a time, in order, and
// fetching stops at the move that leaves book.
import { BOOK_MIN_GAMES, BOOK_MIN_SHARE, MASTERS_MOVES } from '@/config/book';
import type { MasterGame, MasterPosition } from '@/lib/api/explorer';
import { positionKey } from '@/lib/chess/fen';
import type { VerboseMove } from '@/types';

export type Opening = { eco: string; name: string };

export type TheoryEntry =
  | { status: 'pending' }
  | {
      status: 'theory';
      /** Master games with this move from this position. */
      games: number;
      /** White's score in those games, 0–100. */
      whiteScore: number;
      opening: Opening | null;
      /** True when every game reaching the position is listed, so first and latest are exact. */
      complete: boolean;
      first: MasterGame | null;
      latest: MasterGame | null;
      /** The highest-rated game, when the list is not complete. */
      top: MasterGame | null;
    }
  /** The move that leaves book with no master games. */
  | { status: 'novelty'; opening: Opening | null; instead: { san: string; games: number } | null }
  /** The move that leaves book though masters played it, too rarely (games: null when not listed). */
  | { status: 'rare'; games: number | null; opening: Opening | null; instead: { san: string; games: number } | null }
  | { status: 'out' };

/** Whether a move from a position is book: enough master games, and a big enough share of them. */
export function isBookMove(games: number, positionGames: number): boolean {
  return games >= BOOK_MIN_GAMES && positionGames > 0 && games / positionGames >= BOOK_MIN_SHARE;
}

export interface TheoryLine {
  entries: TheoryEntry[];
  /** The index of the position to fetch next, or -1 when nothing more is needed. */
  next: number;
  /** Plies played in book (the index of the move that left it), once known. */
  theoryPlies: number | null;
}

const total = (p: { white: number; draws: number; black: number }) => p.white + p.draws + p.black;
const when = (game: MasterGame) => game.month ?? String(game.year);

/** The key positions are stored under (the move counters don't matter to the database). */
export const mastersKey = (fen: string) => positionKey(fen);

export function theoryLine(fens: string[], moves: VerboseMove[], positions: ReadonlyMap<string, MasterPosition>): TheoryLine {
  const entries: TheoryEntry[] = moves.map(() => ({ status: 'pending' }));
  if (fens.length !== moves.length + 1) return { entries, next: -1, theoryPlies: null };
  let opening: Opening | null = null;
  for (let i = 0; i <= moves.length; i++) {
    const position = positions.get(mastersKey(fens[i]));
    if (!position) return { entries, next: i, theoryPlies: null };
    if (position.opening) opening = position.opening;
    // The newest position is fetched too, so the next move can be judged as soon as it comes.
    if (i === moves.length) break;
    const move = moves[i];
    const known = position.moves.find((m) => m.san === move.san);
    if (!known || !isBookMove(total(known), total(position))) {
      const top = position.moves[0];
      const instead = top && top.san !== move.san ? { san: top.san, games: total(top) } : null;
      // Not listed: no master games, unless the list was cut short (then a rare move, count unknown).
      const games = known ? total(known) : position.moves.length >= MASTERS_MOVES ? null : 0;
      entries[i] = games === 0 ? { status: 'novelty', opening, instead } : { status: 'rare', games, opening: known?.opening ?? opening, instead };
      for (let j = i + 1; j < moves.length; j++) entries[j] = { status: 'out' };
      return { entries, next: -1, theoryPlies: i };
    }
    if (known.opening) opening = known.opening;
    const after = positions.get(mastersKey(fens[i + 1]));
    const listed = after ? [...after.topGames].sort((a, b) => when(a).localeCompare(when(b))) : [];
    const complete = !!after && total(after) <= after.topGames.length;
    const games = total(known);
    entries[i] = {
      status: 'theory',
      games,
      whiteScore: games ? Math.round(((known.white + known.draws / 2) / games) * 100) : 0,
      opening: known.opening ?? after?.opening ?? opening,
      complete,
      first: complete ? (listed[0] ?? null) : null,
      latest: listed.at(-1) ?? null,
      top: complete ? null : (after?.topGames[0] ?? null),
    };
  }
  return { entries, next: -1, theoryPlies: null };
}

/** "Carlsen, M. vs Caruana, F., 2019". */
export const gameLabel = (game: MasterGame) => `${game.white.name} vs ${game.black.name}, ${game.year}`;

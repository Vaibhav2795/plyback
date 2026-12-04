// Chess960 (Freestyle) games, through chessops (Lichess's own rules library, GPL-3.0 like Plyback).
//
// Why two libraries: the app is built on chess.js 0.10.3 (its move objects, its FENs), which plays
// standard chess correctly but not 960 castling: it would castle a king on c1 to e1 and move a rook
// that isn't there. Standard games keep chess.js, unchanged. Games that start from a 960 position
// are read, checked and written in SAN by chessops, and turned into the same move objects and FENs
// the rest of the app already uses. Castling in these games is stored as the king taking its own
// rook (from c1 to a1), which is also how Stockfish names it with UCI_Chess960 on, so the engine's
// best move and the played move compare directly.
//
// Code that only reads a 960 position with chess.js (threats, mobility, checkmate) gets it without
// castling rights (chessJsFen), so chess.js never invents a castle.
import { Chess } from 'chess.js';
import { castlingSide, Chess as Position } from 'chessops/chess';
import { makeFen, parseFen } from 'chessops/fen';
import { makeSan, parseSan } from 'chessops/san';
import type { NormalMove, Role } from 'chessops/types';
import { makeSquare, parseUci } from 'chessops/util';
import type { PieceType, VerboseMove } from '@/types';

const LETTER: Record<Role, PieceType> = { pawn: 'p', knight: 'n', bishop: 'b', rook: 'r', queen: 'q', king: 'k' };
const ROLE: Record<string, Role> = { n: 'knight', b: 'bishop', r: 'rook', q: 'queen' };

/** Knight pairs on the five squares left after bishops and queen, in Scharnagl's order. */
const KNIGHTS = [
  [0, 1],
  [0, 2],
  [0, 3],
  [0, 4],
  [1, 2],
  [1, 3],
  [1, 4],
  [2, 3],
  [2, 4],
  [3, 4],
];

/**
 * The Chess960 starting position number (0–959, standard chess is 518), or null when the FEN is
 * not a 960 start: mirrored back ranks, full pawn rows, bishops on opposite colours, king between
 * the rooks.
 */
export function chess960Number(fen: string): number | null {
  const ranks = fen.split(' ')[0]?.split('/') ?? [];
  if (ranks.length !== 8) return null;
  const back = ranks[7];
  if (ranks[0] !== back.toLowerCase() || ranks[1] !== 'pppppppp' || ranks[6] !== 'PPPPPPPP') return null;
  if (ranks.slice(2, 6).some((rank) => rank !== '8')) return null;
  if (!/^[RNBQK]{8}$/.test(back) || [...back].sort().join('') !== 'BBKNNQRR') return null;
  const files = (piece: string) => [...back].flatMap((p, i) => (p === piece ? [i] : []));
  const [b1, b2] = files('B');
  if ((b1 + b2) % 2 === 0) return null;
  const [r1, r2] = files('R');
  const king = back.indexOf('K');
  if (!(r1 < king && king < r2)) return null;
  const light = b1 % 2 === 1 ? b1 : b2;
  const dark = b1 % 2 === 0 ? b1 : b2;
  const rest = [...back].filter((_, i) => i !== b1 && i !== b2);
  const queen = rest.indexOf('Q');
  const five = rest.filter((_, i) => i !== queen);
  const knights = five.flatMap((p, i) => (p === 'N' ? [i] : []));
  const pair = KNIGHTS.findIndex(([a, b]) => a === knights[0] && b === knights[1]);
  return ((pair * 6 + queen) * 4 + dark / 2) * 4 + (light - 1) / 2;
}

/** Whether a PGN's tags describe a Chess960 / Freestyle game. */
export function isChess960Game(head: Record<string, string>): boolean {
  if (/960|freestyle|fischer/i.test(head.Variant ?? '')) return true;
  // Untagged, but set up from a shuffled start.
  const n = head.FEN ? chess960Number(head.FEN) : null;
  return n != null && n !== 518;
}

/**
 * Whether a position needs Chess960 rules: castling rights where the king or the castling rook is
 * not on its standard square. Without castling rights 960 and standard chess play the same.
 */
export function needsChess960(fen: string): boolean {
  const castling = fen.split(' ')[2] ?? '-';
  if (castling === '-') return false;
  if (!/^[KQkq]+$/.test(castling)) return true;
  const setup = parseFen(fen);
  if (!setup.isOk) return false;
  const { board, castlingRights } = setup.value;
  for (const rook of castlingRights) {
    const white = rook < 8;
    const king = board.kingOf(white ? 'white' : 'black');
    if (king !== (white ? 4 : 60)) return true;
    if (rook % 8 !== 0 && rook % 8 !== 7) return true;
  }
  return false;
}

/** The position for chess.js: a 960 position loses its castling rights, which chess.js would misplay. */
export function chessJsFen(fen: string): string {
  if (!needsChess960(fen)) return fen;
  const parts = fen.split(' ');
  parts[2] = '-';
  return parts.join(' ');
}

/** chess.js on any position, 960 ones without castling (see chessJsFen). */
export const chessJsAt = (fen: string) => new Chess(chessJsFen(fen));

function positionOf(fen: string): Position | null {
  const setup = parseFen(fen);
  if (!setup.isOk) return null;
  const position = Position.fromSetup(setup.value);
  return position.isOk ? position.value : null;
}

/** The move as chess.js would describe it; castling as the king taking its rook. */
function verbose(position: Position, move: NormalMove, san: string): VerboseMove {
  const piece = position.board.get(move.from)!;
  const target = position.board.get(move.to);
  const side = castlingSide(position, move);
  const enPassant = piece.role === 'pawn' && move.to === position.epSquare && !target;
  const captured = side ? undefined : target ? LETTER[target.role] : enPassant ? 'p' : undefined;
  let flags = '';
  if (enPassant) flags += 'e';
  else if (captured) flags += 'c';
  if (piece.role === 'pawn' && Math.abs(move.to - move.from) === 16) flags += 'b';
  if (move.promotion) flags += 'p';
  if (side) flags += side === 'h' ? 'k' : 'q';
  return {
    color: piece.color === 'white' ? 'w' : 'b',
    from: makeSquare(move.from),
    to: makeSquare(move.to),
    piece: LETTER[piece.role],
    ...(captured ? { captured } : {}),
    ...(move.promotion ? { promotion: LETTER[move.promotion] } : {}),
    flags: flags || 'n',
    san,
  };
}

/** A game being replayed with Chess960 rules. */
export class Chess960Game {
  private constructor(private position: Position) {}

  static from(fen: string): Chess960Game | null {
    const position = positionOf(fen);
    return position ? new Chess960Game(position) : null;
  }

  fen(): string {
    return makeFen(this.position.toSetup());
  }

  /** Plays a move in SAN ("O-O-O", "Nxe4+", "Bc6?!"). Null when it isn't legal here. */
  playSan(san: string): VerboseMove | null {
    const move = parseSan(this.position, san.replace(/[?!]+$/, ''));
    return move && 'from' in move ? this.play(move) : null;
  }

  /** Plays a move in UCI ("c1a1" castles). Null when it isn't legal here. */
  playUci(uci: string): VerboseMove | null {
    const parsed = parseUci(uci.length === 4 || ROLE[uci[4]] ? uci : uci.slice(0, 4));
    if (!parsed || !('from' in parsed)) return null;
    // A pawn reaching the last rank without a piece named becomes a queen (as chess.js input does).
    const piece = this.position.board.get(parsed.from);
    const lastRank = parsed.to < 8 || parsed.to >= 56;
    const move: NormalMove = piece?.role === 'pawn' && lastRank && !parsed.promotion ? { ...parsed, promotion: 'queen' } : parsed;
    return this.position.isLegal(move) ? this.play(move) : null;
  }

  private play(move: NormalMove): VerboseMove {
    const result = verbose(this.position, move, makeSan(this.position, move));
    this.position.play(move);
    return result;
  }
}

/** Every position and move of a 960 game from its start, stopping at the first unreadable move. */
export function replayChess960(startFen: string, sans: string[]): { fens: string[]; moves: VerboseMove[]; failedAt: number | null } {
  const game = Chess960Game.from(startFen);
  if (!game) return { fens: [], moves: [], failedAt: 0 };
  const fens = [game.fen()];
  const moves: VerboseMove[] = [];
  for (const san of sans) {
    const move = game.playSan(san);
    if (!move) return { fens, moves, failedAt: moves.length };
    moves.push(move);
    fens.push(game.fen());
  }
  return { fens, moves, failedAt: null };
}

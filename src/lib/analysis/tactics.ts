// Names the tactic behind a move. Works from board geometry, so it needs no engine.
import { chessJsAt } from '@/lib/chess/variant';
import { boardFromFen, FILES, otherSide, withTurn, type BoardPiece } from '@/lib/chess/fen';
import { PIECE_NAMES, TRADE_VALUES } from '@/lib/chess/material';
import { fromUci } from '@/lib/chess/moves';
import type { PieceType, Side, VerboseMove } from '@/types';

export type TacticId = 'smothered' | 'backrank' | 'backthreat' | 'doublecheck' | 'discoveredcheck' | 'discovered' | 'fork' | 'skewer' | 'pin' | 'defender';
export interface Tactic {
  id: TacticId;
  name: string;
  text: string;
  /** The forking piece, for forks. */
  piece?: PieceType;
}

const NAMES: Record<TacticId, string> = {
  smothered: 'Smothered mate',
  backrank: 'Back-rank mate',
  backthreat: 'Back-rank threat',
  doublecheck: 'Double check',
  discoveredcheck: 'Discovered check',
  discovered: 'Discovered attack',
  fork: 'Fork',
  skewer: 'Skewer',
  pin: 'Pin',
  defender: 'Removing the defender',
};
const tactic = (id: TacticId, text: string, piece?: PieceType): Tactic => ({ id, name: NAMES[id], text, ...(piece ? { piece } : {}) });

type Board = Map<string, BoardPiece>;
type Step = [number, number];
const DIAGONAL: Step[] = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];
const STRAIGHT: Step[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];
const ALL_AROUND: Step[] = [...DIAGONAL, ...STRAIGHT];
const KNIGHT: Step[] = [
  [1, 2],
  [2, 1],
  [-1, 2],
  [-2, 1],
  [1, -2],
  [2, -1],
  [-1, -2],
  [-2, -1],
];
const SLIDERS: Partial<Record<PieceType, Step[]>> = { b: DIAGONAL, r: STRAIGHT, q: ALL_AROUND };

function offset(square: string, files: number, ranks: number): string | null {
  const file = FILES.indexOf(square[0]) + files;
  const rank = Number(square[1]) + ranks;
  return file >= 0 && file < 8 && rank >= 1 && rank <= 8 ? FILES[file] + rank : null;
}

/** Squares the piece on `from` attacks, including squares holding its own pieces. */
function attacksFrom(board: Board, from: string): string[] {
  const piece = board.get(from);
  if (!piece) return [];
  const forward = piece.color === 'w' ? 1 : -1;
  const single = (steps: Step[]) => steps.map(([f, r]) => offset(from, f, r)).filter((s): s is string => s !== null);
  if (piece.type === 'n') return single(KNIGHT);
  if (piece.type === 'k') return single(ALL_AROUND);
  if (piece.type === 'p')
    return single([
      [1, forward],
      [-1, forward],
    ]);
  const out: string[] = [];
  for (const [f, r] of SLIDERS[piece.type] ?? []) {
    for (let to = offset(from, f, r); to; to = offset(to, f, r)) {
      out.push(to);
      if (board.has(to)) break;
    }
  }
  return out;
}

const attackersOf = (board: Board, square: string, side: Side) =>
  [...board].filter(([from, p]) => p.color === side && attacksFrom(board, from).includes(square)).map(([from]) => from);
const pieceAt = (board: Board, square: string) => board.get(square) as BoardPiece;
const isUndefended = (board: Board, square: string) => attackersOf(board, square, pieceAt(board, square).color).length === 0;
const kingSquare = (board: Board, side: Side) => [...board].find(([, p]) => p.type === 'k' && p.color === side)?.[0] as string;
const describe = (board: Board, square: string) => `${PIECE_NAMES[pieceAt(board, square).type]} on ${square}`;

/** True when the opponent cannot profitably capture the piece. */
function isSafe(board: Board, square: string): boolean {
  const piece = pieceAt(board, square);
  const attackers = attackersOf(board, square, otherSide(piece.color));
  if (!attackers.length) return true;
  if (!attackersOf(board, square, piece.color).length) return false;
  return attackers.every((from) => TRADE_VALUES[pieceAt(board, from).type] >= TRADE_VALUES[piece.type]);
}

/** Every "front piece shields back piece" line held by one side's long-range pieces. */
function shieldedLines(board: Board, side: Side) {
  const lines: { from: string; front: string; back: string; path: string[] }[] = [];
  for (const [from, piece] of board) {
    if (piece.color !== side) continue;
    for (const [f, r] of SLIDERS[piece.type] ?? []) {
      let front: string | null = null;
      const path: string[] = [];
      for (let to = offset(from, f, r); to; to = offset(to, f, r)) {
        path.push(to);
        const hit = board.get(to);
        if (!hit) continue;
        if (hit.color === side) break;
        if (!front) {
          front = to;
          continue;
        }
        lines.push({ from, front, back: to, path });
        break;
      }
    }
  }
  return lines;
}

function boxedOnBackRank(board: Board, king: string, side: Side): boolean {
  if (king[1] !== (side === 'w' ? '1' : '8')) return false;
  const forward = side === 'w' ? 1 : -1;
  return [-1, 0, 1].every((files) => {
    const square = offset(king, files, forward);
    return !square || board.get(square)?.color === side;
  });
}

interface Position {
  move: VerboseMove;
  me: Side;
  foe: Side;
  fen: string;
  fenAfter: string;
  before: Board;
  after: Board;
  king: string;
  checkers: string[];
  mate: boolean;
  check: boolean;
}

function mates(p: Position): Tactic[] {
  if (!p.mate) return [];
  const around = ALL_AROUND.map(([f, r]) => offset(p.king, f, r)).filter((s): s is string => s !== null);
  if (p.checkers.length === 1 && pieceAt(p.after, p.checkers[0]).type === 'n' && around.every((s) => p.after.get(s)?.color === p.foe))
    return [tactic('smothered', 'Smothered mate: the king is boxed in by its own pieces and the knight finishes it.')];
  const alongRank = p.checkers.some((s) => 'rq'.includes(pieceAt(p.after, s).type) && s[1] === p.king[1]);
  return alongRank && boxedOnBackRank(p.after, p.king, p.foe)
    ? [tactic('backrank', 'Back-rank mate: the king is trapped behind its own pieces on the last rank.')]
    : [];
}

/** Another long-range piece now sees through the square just vacated. */
function discoveries(p: Position): Tactic[] {
  const found: Tactic[] = [];
  for (const [from, piece] of p.after) {
    if (piece.color !== p.me || from === p.move.to || !SLIDERS[piece.type]) continue;
    const seenBefore = new Set(attacksFrom(p.before, from));
    for (const target of attacksFrom(p.after, from)) {
      const hit = p.after.get(target);
      if (!hit || hit.color !== p.foe || seenBefore.has(target) || hit.type === 'p') continue;
      if (hit.type === 'k') {
        if (p.checkers.length < 2)
          found.push(
            tactic('discoveredcheck', `Discovered check: moving the ${PIECE_NAMES[p.move.piece]} opens the ${PIECE_NAMES[piece.type]}'s line to the king.`),
          );
      } else if (isSafe(p.after, from) && (TRADE_VALUES[hit.type] > TRADE_VALUES[piece.type] || isUndefended(p.after, target))) {
        found.push(
          tactic(
            'discovered',
            `Discovered attack: moving the ${PIECE_NAMES[p.move.piece]} opens the ${PIECE_NAMES[piece.type]}'s line to the ${describe(p.after, target)}.`,
          ),
        );
      }
    }
  }
  return found;
}

function forks(p: Position): Tactic[] {
  const piece = pieceAt(p.after, p.move.to);
  const targets = attacksFrom(p.after, p.move.to).filter((square) => {
    const hit = p.after.get(square);
    if (!hit || hit.color !== p.foe) return false;
    if (hit.type === 'k') return true;
    return hit.type !== 'p' && (TRADE_VALUES[hit.type] > TRADE_VALUES[piece.type] || isUndefended(p.after, square));
  });
  if (targets.length < 2) return [];
  targets.sort((a, b) => TRADE_VALUES[pieceAt(p.after, b).type] - TRADE_VALUES[pieceAt(p.after, a).type]);
  return [
    tactic(
      'fork',
      `Fork: the ${PIECE_NAMES[piece.type]} on ${p.move.to} attacks the ${describe(p.after, targets[0])} and the ${describe(p.after, targets[1])} at the same time.`,
      piece.type,
    ),
  ];
}

function pinsAndSkewers(p: Position): Tactic[] {
  const found: Tactic[] = [];
  const existing = new Set(shieldedLines(p.before, p.me).map((l) => l.from + l.front + l.back));
  for (const line of shieldedLines(p.after, p.me)) {
    const isNew = line.from === p.move.to || line.path.includes(p.move.from);
    if (!isNew || existing.has(line.from + line.front + line.back) || !isSafe(p.after, line.from)) continue;
    const slider = TRADE_VALUES[pieceAt(p.after, line.from).type];
    const front = pieceAt(p.after, line.front);
    const back = pieceAt(p.after, line.back);
    const frontWorthIt = front.type === 'k' || TRADE_VALUES[front.type] > slider || isUndefended(p.after, line.front);
    const backWorthIt = () => TRADE_VALUES[back.type] > slider || isUndefended(p.after, line.back);
    if (back.type !== 'p' && TRADE_VALUES[front.type] > TRADE_VALUES[back.type] && TRADE_VALUES[front.type] >= 5 && frontWorthIt && backWorthIt()) {
      found.push(
        tactic('skewer', `Skewer: the ${describe(p.after, line.front)} has to move, leaving the ${describe(p.after, line.back)} behind it to be taken.`),
      );
    } else if (front.type !== 'p' && front.type !== 'k' && TRADE_VALUES[back.type] > TRADE_VALUES[front.type] && (back.type === 'k' || backWorthIt())) {
      const consequence = back.type === 'k' ? ' and cannot legally leave the line' : ', so moving it costs material';
      found.push(tactic('pin', `Pin: the ${describe(p.after, line.front)} is pinned to the ${describe(p.after, line.back)}${consequence}.`));
    }
  }
  return found;
}

function removedDefender(p: Position, moverSafe: boolean): Tactic[] {
  const captured = p.move.captured;
  if (!captured || p.move.flags.includes('e')) return [];
  for (const square of attacksFrom(p.before, p.move.to)) {
    const guarded = p.before.get(square);
    if (!guarded || guarded.color !== p.foe || guarded.type === 'p' || guarded.type === 'k' || !p.after.get(square)) continue;
    if (attackersOf(p.after, square, p.me).length && isUndefended(p.after, square) && moverSafe)
      return [tactic('defender', `Removing the defender: the captured ${PIECE_NAMES[captured]} was guarding the ${describe(p.after, square)}.`)];
  }
  return [];
}

function backRankThreat(p: Position): Tactic[] {
  if (p.mate || p.check || !boxedOnBackRank(p.after, p.king, p.foe)) return [];
  const next = chessJsAt(withTurn(p.fenAfter, p.me));
  const threat = next.moves({ verbose: true }).find((candidate) => {
    if (!'rq'.includes(candidate.piece) || candidate.to[1] !== p.king[1]) return false;
    next.move(candidate);
    const isMate = next.in_checkmate();
    next.undo();
    return isMate;
  });
  if (!threat) return [];
  // Only count it when this move is what created the threat.
  const alreadyThere = chessJsAt(withTurn(p.fen, p.me))
    .moves({ verbose: true })
    .some((m) => m.from === threat.from && m.to === threat.to && m.san.includes('#'));
  return alreadyThere ? [] : [tactic('backthreat', `Back-rank threat: ${threat.san.replace('#', '')} would be mate, because the king has no escape square.`)];
}

const cache = new Map<string, Tactic[]>();

/** Tactics created by playing a UCI move in a position, most important first. */
export function detectTactics(fen: string, uci: string | null | undefined): Tactic[] {
  if (!uci) return [];
  const key = `${fen}|${uci}`;
  const cached = cache.get(key);
  if (cached) return cached;
  const chess = chessJsAt(fen);
  const move = chess.move(fromUci(uci));
  if (!move) return [];
  const foe = otherSide(move.color);
  const after = boardFromFen(chess.fen());
  const king = kingSquare(after, foe);
  const position: Position = {
    move,
    me: move.color,
    foe,
    fen,
    fenAfter: chess.fen(),
    before: boardFromFen(fen),
    after,
    king,
    checkers: attackersOf(after, king, move.color),
    mate: chess.in_checkmate(),
    check: chess.in_check(),
  };

  const found = mates(position);
  if (position.checkers.length >= 2) found.push(tactic('doublecheck', 'Double check: two pieces give check at once, so the king has to move.'));
  found.push(...discoveries(position));
  const moverSafe = isSafe(after, move.to);
  if (moverSafe && !(position.mate && found.length)) found.push(...forks(position));
  found.push(...pinsAndSkewers(position), ...removedDefender(position, moverSafe), ...backRankThreat(position));
  cache.set(key, found);
  return found;
}

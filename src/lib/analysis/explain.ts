// Plain-English reasons for why a move is good, and why the played move falls short.
import { chessJsAt } from '@/lib/chess/variant';
import { boardFromFen, FILES, otherSide, withTurn } from '@/lib/chess/fen';
import { materialBalance, PIECE_NAMES, TRADE_VALUES } from '@/lib/chess/material';
import { fromUci, playUci } from '@/lib/chess/moves';
import type { EngineEval, PieceType, ReviewedMove, Side, VerboseMove } from '@/types';
import { detectTactics, type Tactic } from './tactics';
import { capturesBy, hangingPieces, threatsBy } from './threats';

export interface ReasonContext {
  /** Moves to mate when this move starts a forced mate for the mover. */
  mate?: number | null;
  /** The engine line starting with this move. */
  pv?: string[];
  /** Evaluation from the mover's point of view. */
  cp?: number | null;
}

const name = (type: PieceType) => PIECE_NAMES[type];

/** Material the mover nets if the engine line is followed, counted at quiet points. */
function lineGain(fen: string, line: string[], side: Side): number {
  const chess = chessJsAt(fen);
  const start = materialBalance(fen, side);
  let gain = 0;
  for (let k = 0; k < Math.min(line.length, 10); k++) {
    if (!chess.move(fromUci(line[k]))) break;
    const next = line[k + 1];
    // Do not count in the middle of an exchange.
    if (!next || !chess.get(next.slice(2, 4))) gain = materialBalance(chess.fen(), side) - start;
  }
  return gain;
}

function materialWords(points: number) {
  if (points >= 9) return 'a queen';
  if (points >= 5) return 'a rook';
  if (points >= 3) return 'a piece';
  return points >= 2 ? 'two pawns' : 'a pawn';
}

function isPassedPawn(fen: string, square: string, side: Side): boolean {
  const board = boardFromFen(fen);
  const file = FILES.indexOf(square[0]);
  const rank = Number(square[1]);
  return ![...board].some(([s, p]) => {
    const ahead = side === 'w' ? Number(s[1]) > rank : Number(s[1]) < rank;
    return ahead && Math.abs(FILES.indexOf(s[0]) - file) <= 1 && p.type === 'p' && p.color !== side;
  });
}

function pawnsOnFile(fen: string, file: string) {
  const count = { w: 0, b: 0 };
  for (const [square, piece] of boardFromFen(fen)) if (square[0] === file && piece.type === 'p') count[piece.color]++;
  return count;
}

interface MoveFacts {
  fen: string;
  after: string;
  move: VerboseMove;
  side: Side;
  inCheck: boolean;
  /** Within the first twelve moves. */
  early: boolean;
  tactics: Tactic[];
  context: ReasonContext;
}
const hasTactic = (facts: MoveFacts, ...ids: Tactic['id'][]) => facts.tactics.some((t) => ids.includes(t.id));

function captureReasons({ after, move, side }: MoveFacts): string[] {
  if (!move.captured) return [];
  const captured = name(move.captured);
  const recapturable = capturesBy(after, otherSide(side)).some((m) => m.to === move.to);
  if (!recapturable) return [`It wins the ${captured} on ${move.to} for free: nothing can take back.`];
  if (TRADE_VALUES[move.captured] > TRADE_VALUES[move.piece]) return [`It wins material: your ${name(move.piece)} takes a ${captured}, which is worth more.`];
  if (TRADE_VALUES[move.captured] === TRADE_VALUES[move.piece]) return [`It trades ${name(move.piece)}s, which simplifies the position.`];
  return [`It captures the ${captured} on ${move.to}.`];
}

/** New threats this move creates, including checks and forks. */
function threatReasons(facts: MoveFacts): string[] {
  const { fen, after, move, side, inCheck } = facts;
  if (hasTactic(facts, 'fork')) return [];
  const already = new Set(threatsBy(fen, side).map((t) => t.square));
  const created = threatsBy(after, side)
    .filter((t) => !already.has(t.square) || t.from === move.to)
    .sort((a, b) => TRADE_VALUES[b.type] - TRADE_VALUES[a.type]);
  const mine = created.filter((t) => t.from === move.to);
  if (inCheck && mine.length)
    return [`It gives check and also attacks the ${name(mine[0].type)} on ${mine[0].square}: after the king moves, the ${name(mine[0].type)} falls.`];
  if (mine.length >= 2)
    return [
      `It's a fork: the ${name(move.piece)} attacks the ${name(mine[0].type)} on ${mine[0].square} and the ${name(mine[1].type)} on ${mine[1].square} at the same time. Only one can be saved.`,
    ];
  const out = inCheck ? ['It gives check, so the opponent must deal with that first.'] : [];
  const top = created[0];
  if (top && !hasTactic(facts, 'pin', 'skewer', 'discovered', 'defender')) {
    out.push(
      top.from === move.to
        ? `It attacks the ${name(top.type)} on ${top.square}, which can't simply stay there.`
        : `It uncovers an attack: your ${name(top.piece)} now hits the ${name(top.type)} on ${top.square}.`,
    );
  }
  return out;
}

function mateThreatReasons(facts: MoveFacts): string[] {
  const { after, side, inCheck, context } = facts;
  if (inCheck || (context.mate ?? 0) > 0 || hasTactic(facts, 'backthreat')) return [];
  const next = chessJsAt(withTurn(after, side));
  const mate = next.moves({ verbose: true }).find((candidate) => {
    next.move(candidate);
    const isMate = next.in_checkmate();
    next.undo();
    return isMate;
  });
  return mate ? [`It threatens ${mate.san} with checkmate.`] : [];
}

function defenceReasons({ fen, after, move, side }: MoveFacts): string[] {
  const stillHanging = new Set(hangingPieces(after, side).map((h) => h.square));
  return hangingPieces(fen, side).flatMap((h) => {
    if (move.captured && move.to === h.by.from) return [`It removes the ${name(h.by.piece)} that was attacking your ${name(h.type)}.`];
    if (h.square === move.from) return stillHanging.has(move.to) ? [] : [`It moves your ${name(h.type)} out of danger: it was under attack on ${h.square}.`];
    return stillHanging.has(h.square) ? [] : [`It protects your ${name(h.type)} on ${h.square}, which was under attack.`];
  });
}

function pawnReasons({ after, move, side, early }: MoveFacts): string[] {
  if (move.piece !== 'p') return [];
  const out: string[] = [];
  if (['d4', 'e4', 'd5', 'e5'].includes(move.to)) out.push('It takes space in the centre and gives your pieces more room.');
  else if (early && ['c4', 'f4', 'c5', 'f5'].includes(move.to)) out.push('It challenges the centre from the side.');
  if (!move.promotion && isPassedPawn(after, move.to, side)) out.push('It pushes a passed pawn: no enemy pawn can stop it, so it heads for promotion.');
  return out;
}

function pieceReasons({ after, move, side, early }: MoveFacts): string[] {
  const out: string[] = [];
  if (early && 'nb'.includes(move.piece) && move.from[1] === (side === 'w' ? '1' : '8'))
    out.push(`It develops the ${name(move.piece)} toward the centre, so another piece joins the fight.`);
  if (move.piece !== 'r') return out;
  const pawns = pawnsOnFile(after, move.to[0]);
  if (!pawns.w && !pawns.b) out.push(`The rook takes the open ${move.to[0]}-file.`);
  else if (!pawns[side]) out.push(`The rook goes to the half-open ${move.to[0]}-file, pressing on the pawn there.`);
  if (move.to[1] === (side === 'w' ? '7' : '2')) out.push("The rook invades the opponent's second rank.");
  return out;
}

/** Only claim a material gain when the evaluation backs it up. */
function gainReasons({ fen, move, side, context }: MoveFacts): string[] {
  if (!context.pv || context.pv.length <= 1) return [];
  const gain = lineGain(fen, context.pv, side);
  const worthSaying = gain >= 1 && (!move.captured || gain >= 2) && !((context.mate ?? 0) > 0) && context.cp != null && context.cp >= gain * 75;
  return worthSaying ? [`If play continues as the engine expects, you come out about ${materialWords(gain)} ahead.`] : [];
}

function fallbackReason({ fen, after, move, side }: MoveFacts): string {
  const mobility = (position: string) => chessJsAt(withTurn(position, side)).moves().length;
  const before = mobility(fen);
  const now = mobility(after);
  if (move.piece === 'k') return 'It improves the king: safer, or more active if it is an endgame.';
  if (now > before + 2) return `It activates your pieces: you'll have ${now} possible moves instead of ${before}.`;
  return 'A solid move that keeps everything protected and gives the opponent nothing to attack.';
}

const cache = new Map<string, string[]>();

/** Why a move is good: plain-language reasons, most important first. */
export function reasons(fen: string, uci: string | null | undefined, context: ReasonContext = {}): string[] {
  if (!uci) return [];
  const key = [fen, uci, context.mate ?? '', (context.pv ?? []).slice(0, 8).join(' '), context.cp ?? ''].join('|');
  const cached = cache.get(key);
  if (cached) return cached;
  const chess = chessJsAt(fen);
  const side = chess.turn();
  const move = chess.move(fromUci(uci));
  if (!move) return [];
  const out = chess.in_checkmate()
    ? ['It is checkmate on the spot.']
    : explainMove({
        fen,
        after: chess.fen(),
        move,
        side,
        inCheck: chess.in_check(),
        early: (Number(fen.split(' ')[5]) || 1) <= 12,
        tactics: detectTactics(fen, uci),
        context,
      });
  cache.set(key, out);
  return out;
}

function explainMove(facts: MoveFacts): string[] {
  const { move, context, tactics } = facts;
  const out: string[] = [];
  const mate = context.mate ?? 0;
  if (mate > 0) out.push(`It starts a forced checkmate in ${mate} move${mate > 1 ? 's' : ''}: every defence loses.`);
  out.push(...captureReasons(facts), ...tactics.slice(0, 2).map((t) => t.text));
  if (move.promotion) out.push(`The pawn promotes to a ${name(move.promotion)}.`);
  if (move.flags.includes('k') || move.flags.includes('q')) out.push('It castles: the king gets safe behind its pawns and the rook joins the game.');
  out.push(
    ...threatReasons(facts),
    ...mateThreatReasons(facts),
    ...defenceReasons(facts),
    ...pieceReasons(facts),
    ...pawnReasons(facts),
    ...gainReasons(facts),
  );
  if (!out.length) out.push(fallbackReason(facts));
  return out;
}

export interface MistakeInput {
  fen: string;
  after: string;
  move: VerboseMove;
  evalBefore: EngineEval;
  evalAfter: EngineEval;
  rating: ReviewedMove;
}

/** Why the played move falls short. */
export function whatWentWrong({ fen, after, move, evalBefore, evalAfter, rating }: MistakeInput): string[] {
  const side = move.color;
  const sign = side === 'w' ? 1 : -1;
  const out: string[] = [];
  if (evalAfter.mate != null && evalAfter.mate * sign < 0) out.push(`It allows a forced checkmate in ${Math.abs(evalAfter.mate)}.`);
  const walkedInto = rating.loss >= 8 && evalAfter.best ? detectTactics(after, evalAfter.best)[0] : null;
  const reply = playUci(after, evalAfter.best);
  if (walkedInto && reply) out.push(`It allows ${reply.san}. ${walkedInto.text}`);

  const hangingBefore = new Set(hangingPieces(fen, side).map((h) => h.square));
  const hangingNow = hangingPieces(after, side);
  const newlyLoose = hangingNow.filter((h) => !hangingBefore.has(h.square) && h.square !== move.from);
  const ignored = hangingNow.filter((h) => hangingBefore.has(h.square));
  if (newlyLoose.length)
    out.push(`It leaves your ${name(newlyLoose[0].type)} on ${newlyLoose[0].square} unprotected: it can be taken with ${newlyLoose[0].by.san}.`);
  else if (ignored.length) out.push(`It ignores the threat to your ${name(ignored[0].type)} on ${ignored[0].square}.`);

  if (reply && rating.loss >= 5 && !walkedInto) {
    if (reply.captured && !newlyLoose.length) out.push(`The opponent can answer ${reply.san}, winning the ${name(reply.captured)} on ${reply.to}.`);
    else if (!reply.captured) {
      const replyMate = evalAfter.mate != null && evalAfter.mate * -sign > 0 ? evalAfter.mate * -sign : null;
      const why = reasons(after, evalAfter.best, { mate: replyMate, pv: evalAfter.pv, cp: -sign * evalAfter.cp })[0];
      if (why && !out.length) out.push(`It lets the opponent play ${reply.san}, which ${why.replace(/^It /, '').replace(/^It's /, 'is ')}`);
    }
  }

  const hadMate = evalBefore.mate != null && evalBefore.mate * sign > 0;
  const keptMate = evalAfter.mate != null && evalAfter.mate * sign > 0;
  if (hadMate && !keptMate) out.push('It misses a forced checkmate.');
  else if (rating.before >= 70 && rating.after < 55) out.push('A winning position slips away.');
  else if (rating.before >= 40 && rating.after < 25) out.push('A playable position turns into a losing one.');
  if (!out.length)
    out.push(
      rating.classification === 'inaccuracy'
        ? 'Not a disaster, but it gives away part of your advantage and lets the opponent improve.'
        : 'It gives the opponent a clearly better game.',
    );
  return out;
}

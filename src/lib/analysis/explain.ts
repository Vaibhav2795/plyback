// Plain-English reasons for why a move is good, and why the played move falls short.
import { chessJsAt } from '@/lib/chess/variant';
import { boardFromFen, FILES, otherSide, withTurn } from '@/lib/chess/fen';
import { materialBalance, nonPawnMaterial, PIECE_NAMES, TRADE_VALUES } from '@/lib/chess/material';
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
  /** The opponent's move just before, so taking back on that square reads as a recapture. */
  lastMove?: Pick<VerboseMove, 'to' | 'captured'> | null;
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

function captureReasons({ after, move, side, context }: MoveFacts): string[] {
  if (!move.captured) return [];
  const captured = name(move.captured);
  const lost = context.lastMove?.captured && context.lastMove.to === move.to ? context.lastMove.captured : null;
  if (lost) {
    const diff = TRADE_VALUES[move.captured] - TRADE_VALUES[lost];
    if (diff > 0) return [`It takes the ${captured} that just captured on ${move.to}.`];
    if (lost === move.captured) return [`It takes back the ${captured} on ${move.to}, so the ${captured} trade is even.`];
    if (diff === 0) return [`It takes back on ${move.to}: ${name(lost)} for ${captured}, an even trade.`];
    return [`It takes back the ${captured} on ${move.to}.`];
  }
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
  return mate ? [`It threatens ${mate.san.replace('#', '')} with checkmate.`] : [];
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

/** Squares the piece on `square` can move to, with its own side to move. */
function scope(fen: string, square: string, side: Side): number {
  try {
    return chessJsAt(withTurn(fen, side)).moves({ square, verbose: true }).length;
  } catch {
    return 0;
  }
}

const DIRECTIONS: Record<'r' | 'b', [number, number][]> = {
  r: [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ],
  b: [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ],
};
const squareAt = (file: number, rank: number) => (file >= 0 && file < 8 && rank >= 1 && rank <= 8 ? `${FILES[file]}${rank}` : null);
const lineName = (from: string, to: string) => (from[0] === to[0] ? `the ${from[0]}-file` : from[1] === to[1] ? `rank ${from[1]}` : 'the diagonal');

/** The pieces met along each line from `square`, in order, for a rook-, bishop- or queen-like piece. */
function raysFrom(fen: string, square: string, piece: PieceType) {
  const board = boardFromFen(fen);
  const kinds = piece === 'q' ? (['r', 'b'] as const) : piece === 'r' || piece === 'b' ? ([piece] as const) : [];
  const file = FILES.indexOf(square[0]);
  const rank = Number(square[1]);
  return kinds.flatMap((kind) =>
    DIRECTIONS[kind].map(([df, dr]) => {
      const met: { square: string; type: PieceType; color: Side }[] = [];
      for (let step = 1; ; step++) {
        const at = squareAt(file + df * step, rank + dr * step);
        if (!at) break;
        const found = board.get(at);
        if (found) met.push({ square: at, type: found.type, color: found.color });
      }
      return met;
    }),
  );
}

/** A long-range piece that now stares at something big, or joins another along an open line. */
function lineReasons({ after, move, side }: MoveFacts): string[] {
  if (!'rbq'.includes(move.piece)) return [];
  for (const met of raysFrom(after, move.to, move.piece)) {
    const [first, second] = met;
    if (!first) continue;
    // Doubled: another rook or queen of ours right behind on the same file (rows of back-rank pieces don't count).
    if (first.color === side && move.piece !== 'b' && 'rq'.includes(first.type) && move.to[0] === first.square[0])
      return [
        move.piece === 'r' && first.type === 'r'
          ? `It doubles the rooks on ${lineName(move.to, first.square)}, so they work together.`
          : `It lines up the queen and rook on ${lineName(move.to, first.square)}.`,
      ];
    // An x-ray: one piece in between, then their king, or a piece worth more than ours.
    if (second && second.color !== side && (second.type === 'k' || TRADE_VALUES[second.type] > TRADE_VALUES[move.piece]))
      return [
        first.color === side && first.type !== 'p'
          ? `The ${name(move.piece)} lines up against the ${name(second.type)} on ${second.square} along ${lineName(move.to, second.square)}: once your ${name(first.type)} on ${first.square} moves, it attacks.`
          : `The ${name(move.piece)} lines up against the ${name(second.type)} on ${second.square} along ${lineName(move.to, second.square)}, ready for when the line opens.`,
      ];
  }
  return [];
}

/** A knight or bishop on a central square in the opponent's half that no enemy pawn can ever chase away. */
function outpostReasons({ after, move, side }: MoveFacts): string[] {
  if (!'nb'.includes(move.piece)) return [];
  const rank = Number(move.to[1]);
  const relative = side === 'w' ? rank : 9 - rank;
  const file = FILES.indexOf(move.to[0]);
  if (relative < 4 || relative > 6 || file < 2 || file > 5) return [];
  const chasers = [...boardFromFen(after)].some(([s, p]) => {
    if (p.type !== 'p' || p.color === side || Math.abs(FILES.indexOf(s[0]) - file) !== 1) return false;
    return side === 'w' ? Number(s[1]) > rank : Number(s[1]) < rank;
  });
  if (chasers) return [];
  return [`The ${name(move.piece)} settles on ${move.to}, a strong central square that no enemy pawn can chase it from.`];
}

/** A pawn that now attacks an enemy pawn: opening lines on purpose. */
function breakReasons({ fen, after, move, side }: MoveFacts): string[] {
  if (move.piece !== 'p' || move.captured) return [];
  const board = boardFromFen(after);
  const ahead = side === 'w' ? 1 : -1;
  const file = FILES.indexOf(move.to[0]);
  const rank = Number(move.to[1]);
  const target = [-1, 1].map((df) => squareAt(file + df, rank + ahead)).find((sq) => sq && board.get(sq)?.type === 'p' && board.get(sq)?.color !== side);
  if (!target || !boardFromFen(fen).get(target)) return [];
  return [`It's a pawn break: it challenges the pawn on ${target} to open lines for your pieces.`];
}

function kingReasons({ fen, move }: MoveFacts): string[] {
  if (move.piece !== 'k' || move.flags.includes('k') || move.flags.includes('q')) return [];
  const centre = (sq: string) => Math.max(Math.abs(FILES.indexOf(sq[0]) - 3.5), Math.abs(Number(sq[1]) - 4.5));
  const endgame = nonPawnMaterial(fen) <= 13;
  if (endgame && centre(move.to) < centre(move.from)) return ['The king walks toward the centre: in an endgame it is a strong piece and should join in.'];
  const edge = (sq: string) => Math.abs(FILES.indexOf(sq[0]) - 3.5);
  if (!endgame && 'abgh'.includes(move.to[0]) && edge(move.to) > edge(move.from))
    return ['It tucks the king into the corner, a step further from checks along open lines.'];
  return [];
}

/** If the opponent was threatening mate in one and this move takes it away. */
function stopsMateReasons({ fen, after, side, inCheck }: MoveFacts): string[] {
  if (inCheck) return [];
  const mateInOne = (position: string) => {
    try {
      const chess = chessJsAt(withTurn(position, otherSide(side)));
      return chess.moves({ verbose: true }).find((candidate) => {
        chess.move(candidate);
        const mate = chess.in_checkmate();
        chess.undo();
        return mate;
      });
    } catch {
      return undefined;
    }
  };
  const threat = mateInOne(fen);
  return threat && !mateInOne(after) ? [`It stops the threat of ${threat.san.replace('#', '')} with checkmate.`] : [];
}

/** What the engine's line does with this move: the mover's own next move in it. */
function planReason({ fen, context }: MoveFacts): string | null {
  const line = context.pv;
  if (!line || line.length < 3) return null;
  const chess = chessJsAt(fen);
  const played = chess.move(fromUci(line[0]));
  const reply = played && chess.move(fromUci(line[1]));
  const next = reply && chess.move(fromUci(line[2]));
  if (!next) return null;
  if (next.captured) return `It sets up ${next.san}: after ${reply.san}, that wins the ${name(next.captured)} on ${next.to}.`;
  return `It prepares ${next.san}, the engine's follow-up after ${reply.san}.`;
}

function fallbackReason(facts: MoveFacts): string {
  const { fen, after, move, side, context } = facts;
  const plan = planReason(facts);
  if (plan) return plan;
  const before = scope(fen, move.from, side);
  const now = scope(after, move.to, side);
  if (move.piece !== 'k' && move.piece !== 'p' && now >= before + 3)
    return `The ${name(move.piece)} gets more active: ${now} squares to go to on ${move.to}, against ${before} on ${move.from}.`;
  if (move.piece === 'k') return 'It improves the king: safer, or more active if it is an endgame.';
  const cp = context.cp;
  if (cp != null && cp >= 150) return 'A quiet move that keeps your advantage: no need to force anything.';
  if (cp != null && cp <= -150) return 'In a difficult position, this is the most stubborn try.';
  return 'A quiet move that keeps the position balanced.';
}

const cache = new Map<string, string[]>();

/** Why a move is good: plain-language reasons, most important first. */
export function reasons(fen: string, uci: string | null | undefined, context: ReasonContext = {}): string[] {
  if (!uci) return [];
  const key = [
    fen,
    uci,
    context.mate ?? '',
    (context.pv ?? []).slice(0, 8).join(' '),
    context.cp ?? '',
    context.lastMove ? `${context.lastMove.to}${context.lastMove.captured ?? ''}` : '',
  ].join('|');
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
    ...stopsMateReasons(facts),
    ...pieceReasons(facts),
    ...outpostReasons(facts),
    ...lineReasons(facts),
    ...pawnReasons(facts),
    ...breakReasons(facts),
    ...kingReasons(facts),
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

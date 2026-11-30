// A PGN of a reviewed game: the original headers, every move with the engine's evaluation
// ([%eval], read by Lichess and Chess.com), and a short verdict and better move on errors.
import { whatWentWrong } from '@/lib/analysis/explain';
import { moveNumber, playUci } from '@/lib/chess/moves';
import { CLASSIFICATIONS } from '@/lib/constants';
import type { EngineEval, Review } from '@/types';

const NAG: Record<string, string> = { inaccuracy: '$6', mistake: '$2', blunder: '$4' };
const RESULTS = new Set(['1-0', '0-1', '1/2-1/2', '*']);

/** "[%eval 0.35]" or "[%eval #-3]", from White's side as PGN expects. */
export function evalTag(evaluation: EngineEval | undefined): string {
  if (!evaluation) return '';
  if (evaluation.mate != null) return `[%eval #${evaluation.mate}]`;
  return `[%eval ${(evaluation.cp / 100).toFixed(2)}]`;
}

/** Braces end a PGN comment, so they cannot appear inside one. */
const safe = (text: string) => text.replace(/[{}]/g, '').replace(/\s+/g, ' ').trim();

/** The verdict on an error, e.g. "Mistake: 12…Nf6 hangs the pawn on e5; better was 12…d6". */
function errorComment(review: Review, i: number): string {
  const rating = review.rated[i];
  const move = review.moves[i];
  const before = review.evals[i];
  const after = review.evals[i + 1];
  const label = CLASSIFICATIONS[rating.classification].label;
  const number = moveNumber(i).replace('…', '...');
  let why = '';
  try {
    why = whatWentWrong({ fen: review.fens[i], after: review.fens[i + 1], move, evalBefore: before, evalAfter: after, rating })[0] ?? '';
  } catch {
    // The verdict alone is still useful.
  }
  const better = playUci(review.fens[i], before?.best);
  // The app speaks to the player ("your pawn"); a PGN is read by anyone, so it says "the pawn".
  const reason = why
    .replace(/^It /, '')
    .replace(/\.$/, '')
    .replace(/\byour\b/g, 'the');
  const parts = [`${label}: ${number}${move.san}${reason ? ` ${reason}` : ''}`];
  if (better && better.san !== move.san) parts.push(`better was ${number}${better.san}`);
  return parts.join('; ');
}

function headerSection(review: Review): string {
  const head = { ...review.head };
  const { source } = review.record;
  head.White ||= source.white.username;
  head.Black ||= source.black.username;
  if (!head.WhiteElo && typeof source.white.rating === 'number') head.WhiteElo = String(source.white.rating);
  if (!head.BlackElo && typeof source.black.rating === 'number') head.BlackElo = String(source.black.rating);
  if (!RESULTS.has(head.Result ?? '')) head.Result = '*';
  if (!head.Date || head.Date.includes('?')) {
    const ended = new Date(review.record.endedAt);
    if (!Number.isNaN(ended.getTime())) head.Date = ended.toISOString().slice(0, 10).replace(/-/g, '.');
  }
  head.Annotator = 'Plyback (Stockfish)';
  // The seven required tags first, in their standard order.
  const order = ['Event', 'Site', 'Date', 'Round', 'White', 'Black', 'Result'];
  const defaults: Record<string, string> = { Event: '?', Site: review.record.url || '?', Date: '????.??.??', Round: '-' };
  const keys = [...order, ...Object.keys(head).filter((k) => !order.includes(k))];
  return keys.map((k) => `[${k} "${(head[k] ?? defaults[k] ?? '?').replace(/["\\]/g, '')}"]`).join('\n');
}

/** The annotated PGN, ready to open in Lichess or Chess.com analysis. */
export function exportPgn(review: Review): string {
  const tokens: string[] = [];
  review.moves.forEach((move, i) => {
    if (i % 2 === 0) tokens.push(`${i / 2 + 1}.`);
    else if (i === 0) tokens.push('1...');
    tokens.push(move.san);
    const rating = review.rated[i];
    if (rating && NAG[rating.classification]) tokens.push(NAG[rating.classification]);
    const comment = [evalTag(review.evals[i + 1]), rating && NAG[rating.classification] ? safe(errorComment(review, i)) : ''].filter(Boolean).join(' ');
    if (comment) {
      tokens.push(`{${comment}}`);
      // After a comment, Black's move needs its number again.
      if (i % 2 === 0 && i + 1 < review.moves.length) tokens.push(`${i / 2 + 1}...`);
    }
  });
  const head = headerSection(review);
  const result = head.match(/\[Result "([^"]*)"\]/)?.[1] ?? '*';
  // Lines kept under 80 characters, as the PGN standard asks.
  const lines: string[] = [];
  let line = '';
  for (const token of [...tokens, result]) {
    if (line && line.length + token.length + 1 > 79) {
      lines.push(line);
      line = token;
    } else line = line ? `${line} ${token}` : token;
  }
  if (line) lines.push(line);
  return `${head}\n\n${lines.join('\n')}\n`;
}

/** A file name like "hikaru-vs-magnuscarlsen-2026-11-29.pgn". */
export function pgnFileName(review: Review): string {
  const { white, black } = review.record.source;
  const date = new Date(review.record.endedAt).toISOString().slice(0, 10);
  return `${white.username}-vs-${black.username}-${date}.pgn`.replace(/[^\w.-]+/g, '_');
}

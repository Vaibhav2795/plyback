import { Chess } from 'chess.js';
import type { SourceGame } from '@/types';
import { parsePgn, pgnHeaders } from './pgn';
import { timeClassFromHeaders } from './timeControl';

/** Short stable id for a pasted PGN. */
export function hashString(text: string): string {
  let hash = 5381;
  for (let i = 0; i < text.length; i++) hash = ((hash * 33) ^ text.charCodeAt(i)) >>> 0;
  return hash.toString(36);
}

function decisiveReason(termination: string) {
  if (termination.includes('checkmate')) return 'checkmated';
  if (termination.includes('time')) return 'timeout';
  return termination.includes('abandon') ? 'abandoned' : 'resigned';
}
function drawReason(termination: string) {
  for (const [needle, reason] of [
    ['repetition', 'repetition'],
    ['stalemate', 'stalemate'],
    ['insufficient', 'insufficient'],
    ['50', '50move'],
  ]) {
    if (termination.includes(needle)) return reason;
  }
  return 'agreed';
}
function sideResult(result: string, winningScore: string, losingScore: string, termination: string) {
  if (result === winningScore) return 'win';
  if (result === losingScore) return decisiveReason(termination);
  return result === '1/2-1/2' ? drawReason(termination) : 'unknown';
}

/** A pasted PGN as a game. `link` overrides the address read from the headers. */
export function gameFromPgn(pgn: string, link = ''): SourceGame {
  const head = pgnHeaders(pgn);
  const result = head.Result || '*';
  const termination = (head.Termination ?? '').toLowerCase();
  const date = (head.UTCDate || head.Date || '').replace(/\./g, '-');
  const time = head.UTCTime || head.EndTime || '12:00:00';
  const timestamp = Date.parse(`${date}T${time.split(' ')[0]}Z`);
  const siteLink = head.Site && /^https?:/.test(head.Site) && head.Site.includes('/game') ? head.Site : '';
  const side = (name: string | undefined, fallback: string, rating: string | undefined, won: string, lost: string) => ({
    username: name || fallback,
    rating: Number(rating) || ('?' as const),
    result: sideResult(result, won, lost, termination),
  });
  return {
    pgn,
    url: link || head.Link || siteLink || `pgn:${hashString(pgn)}`,
    time_class: timeClassFromHeaders(head),
    rules: head.Variant && !/standard/i.test(head.Variant) ? 'variant' : 'chess',
    rated: /rated/i.test(head.Event ?? '') ? true : undefined,
    end_time: (Number.isNaN(timestamp) ? Date.now() : timestamp) / 1000,
    eco: head.ECOUrl || '',
    openingName: head.Opening || '',
    white: side(head.White, 'White', head.WhiteElo, '1-0', '0-1'),
    black: side(head.Black, 'Black', head.BlackElo, '0-1', '1-0'),
  };
}

/**
 * Validates pasted text and builds the game. Throws a message meant for the visitor.
 */
export function importPgn(pgn: string): SourceGame {
  const game: SourceGame = { ...gameFromPgn(pgn), imported: true };
  const parsed = parsePgn(pgn);
  if (!parsed.moves.length) throw new Error('That doesn’t look like a valid PGN — no moves were found.');
  if (game.rules !== 'chess') throw new Error('Only standard chess games can be reviewed.');
  const final = new Chess(parsed.fens[parsed.fens.length - 1]);
  if (final.in_checkmate()) game[final.turn() === 'w' ? 'white' : 'black'].result = 'checkmated';
  return game;
}

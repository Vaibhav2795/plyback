// What the 1200×630 review card shows. Drawn by next/og for link previews and on a canvas
// for "Save image", so both come out the same.
import { capitalize } from '@/lib/format';
import { describeTimeControl } from '@/lib/chess/timeControl';
import { parsePgn } from '@/lib/chess/pgn';
import type { SourceGame } from '@/types';
import type { SideSummary } from './reviewSummary';

export const CARD_W = 1200;
export const CARD_H = 630;

/** The site's dark theme. */
export const CARD_COLOURS = {
  bg: '#09090b',
  card: '#18181b',
  ink: '#fafafa',
  mute: '#a1a1aa',
  line: '#27272a',
  light: '#dee3e6',
  dark: '#8ca2ad',
  win: '#4ade80',
  loss: '#f87171',
  accentFrom: '#818cf8',
  accentTo: '#2dd4bf',
};

export interface CardPlayer {
  name: string;
  rating: string;
  /** "1", "0" or "½". */
  score: string;
  accuracy: number | null;
  /** Blunders, mistakes, inaccuracies; null when unknown. */
  counts: [number, number, number] | null;
}

export interface ReviewCardData {
  fen: string;
  flipped: boolean;
  /** The player at the top of the board, then the one at the bottom. */
  top: CardPlayer;
  bottom: CardPlayer;
  result: string;
  date: string;
  timeControl: string;
}

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

/** "1-0", "0-1", "½-½" or "*". */
export function gameResult(game: SourceGame): string {
  const header = game.pgn.match(/\[Result "([^"]+)"\]/)?.[1];
  if (header === '1-0' || header === '0-1') return header;
  if (header === '1/2-1/2') return '½-½';
  if (game.white.result === 'win') return '1-0';
  if (game.black.result === 'win') return '0-1';
  return game.white.result && game.white.result !== 'unknown' ? '½-½' : '*';
}

const scoreFor = (result: string, white: boolean) =>
  result === '½-½' ? '½' : result === '1-0' ? (white ? '1' : '0') : result === '0-1' ? (white ? '0' : '1') : '';

/** Fixed English format in UTC, so the server and the browser agree. */
export const cardDate = (endTime: number) =>
  new Date(endTime * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

function player(game: SourceGame, white: boolean, result: string, summary?: Partial<SideSummary>): CardPlayer {
  const side = white ? game.white : game.black;
  const counts =
    summary && summary.blunders != null && summary.mistakes != null && summary.inaccuracies != null
      ? ([summary.blunders, summary.mistakes, summary.inaccuracies] as [number, number, number])
      : null;
  return {
    name: side.username,
    rating: typeof side.rating === 'number' ? String(side.rating) : '',
    score: scoreFor(result, white),
    accuracy: summary?.accuracy ?? null,
    counts,
  };
}

/** The card for a game, seen from Black's side when `blackSide`. */
export function reviewCardData(
  game: SourceGame,
  blackSide: boolean,
  summary: { white?: Partial<SideSummary>; black?: Partial<SideSummary> } = {},
  fen?: string,
): ReviewCardData {
  const result = gameResult(game);
  const white = player(game, true, result, summary.white);
  const black = player(game, false, result, summary.black);
  let final = fen ?? null;
  if (!final) {
    try {
      const { fens } = parsePgn(game.pgn);
      final = fens[fens.length - 1];
    } catch {
      final = START;
    }
  }
  const header = game.pgn.match(/\[TimeControl "([^"]+)"\]/)?.[1];
  // A pasted game without a time control has only a guessed speed: leave it out.
  const speed = game.imported && !header ? '' : capitalize(game.time_class || 'game');
  return {
    fen: final || START,
    flipped: blackSide,
    top: blackSide ? white : black,
    bottom: blackSide ? black : white,
    result,
    date: game.end_time ? cardDate(game.end_time) : '',
    timeControl: header ? [speed, describeTimeControl(header, game.time_class)].filter(Boolean).join(' · ') : speed,
  };
}

/** "2 blunders · 1 mistake · 3 inaccuracies". */
export function countsText(counts: [number, number, number]): string {
  const [b, m, i] = counts;
  const word = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  return [word(b, 'blunder', 'blunders'), word(m, 'mistake', 'mistakes'), word(i, 'inaccuracy', 'inaccuracies')].join(' · ');
}

/** The 64 squares in drawing order, with the piece code on each (e.g. "wN"), from the FEN. */
export function cardSquares(fen: string, flipped: boolean): { dark: boolean; piece: string | null }[] {
  const rows = fen.split(' ')[0].split('/');
  const grid = rows.map((row) => {
    const cells: (string | null)[] = [];
    for (const ch of row) {
      if (/\d/.test(ch)) cells.push(...Array<null>(Number(ch)).fill(null));
      else cells.push((ch === ch.toUpperCase() ? 'w' : 'b') + ch.toUpperCase());
    }
    return cells;
  });
  const out: { dark: boolean; piece: string | null }[] = [];
  for (let r = 0; r < 8; r++)
    for (let c = 0; c < 8; c++) {
      const row = flipped ? 7 - r : r;
      const col = flipped ? 7 - c : c;
      out.push({ dark: (row + col) % 2 === 1, piece: grid[row]?.[col] ?? null });
    }
  return out;
}

// ── The card in the share link itself ───────────────────────────────────────────────────────────
// Link previews must render in a moment, without fetching the game. So a share link carries what
// the card shows: wn/bn names, wr/br ratings, r result, f final position (FEN board, "-" for "/"),
// s speed, tc time control, d end date (YYYYMMDD). Everything is checked before use.

type Query = Record<string, string | string[] | undefined>;
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
const RESULT_CODES: Record<string, string> = { '1-0': '1-0', '0-1': '0-1', '½-½': 'd', '*': '*' };
const RESULT_FROM_CODE: Record<string, string> = { '1-0': '1-0', '0-1': '0-1', d: '½-½', '*': '*' };
const BOARD = /^[pnbrqkPNBRQK1-8]{1,8}(-[pnbrqkPNBRQK1-8]{1,8}){7}$/;
const NAME = /^[^\u0000-\u001f<>]{1,40}$/;

/** Adds the card's own data to a share link's query. */
export function writeCardParams(query: URLSearchParams, game: SourceGame, fen: string) {
  query.set('wn', game.white.username.slice(0, 40));
  query.set('bn', game.black.username.slice(0, 40));
  if (typeof game.white.rating === 'number') query.set('wr', String(game.white.rating));
  if (typeof game.black.rating === 'number') query.set('br', String(game.black.rating));
  query.set('r', RESULT_CODES[gameResult(game)] ?? '*');
  query.set('f', fen.split(' ')[0].replace(/\//g, '-'));
  const header = game.pgn.match(/\[TimeControl "([^"]+)"\]/)?.[1];
  if (!(game.imported && !header) && game.time_class) query.set('s', game.time_class);
  if (header && /^[\d+/:-]{1,20}$/.test(header)) query.set('tc', header);
  if (game.end_time) query.set('d', new Date(game.end_time * 1000).toISOString().slice(0, 10).replace(/-/g, ''));
}

/** The card's data from a share link's query, or null when it isn't all there (older links). */
export function cardFromQuery(query: Query, summary: { white?: Partial<SideSummary>; black?: Partial<SideSummary> } = {}): ReviewCardData | null {
  const wn = one(query.wn);
  const bn = one(query.bn);
  const board = one(query.f);
  const result = RESULT_FROM_CODE[one(query.r) ?? ''];
  if (!wn || !bn || !NAME.test(wn) || !NAME.test(bn) || !board || !BOARD.test(board) || !result) return null;
  const rating = (value: string | undefined) => (value && /^\d{1,4}$/.test(value) ? value : '');
  const speed = one(query.s);
  const control = one(query.tc);
  const date = one(query.d);
  const game: SourceGame = {
    url: '',
    pgn: control && /^[\d+/:-]{1,20}$/.test(control) ? `[TimeControl "${control}"]` : '',
    time_class: speed && /^[a-z]{1,12}$/.test(speed) ? speed : '',
    rules: 'chess',
    end_time: date && /^\d{8}$/.test(date) ? Date.UTC(+date.slice(0, 4), +date.slice(4, 6) - 1, +date.slice(6, 8)) / 1000 : 0,
    white: { username: wn, rating: Number(rating(one(query.wr))) || '?', result: result === '1-0' ? 'win' : '' },
    black: { username: bn, rating: Number(rating(one(query.br))) || '?', result: result === '0-1' ? 'win' : '' },
    imported: !speed,
  };
  const data = reviewCardData(game, one(query.side) === 'b', summary, `${board.replace(/-/g, '/')} w - - 0 1`);
  // The top player is White when the board is seen from Black's side.
  return { ...data, result, top: { ...data.top, score: scoreFor(result, data.flipped) }, bottom: { ...data.bottom, score: scoreFor(result, !data.flipped) } };
}

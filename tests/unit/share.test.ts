import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { createReview, withEvals } from '@/lib/analysis/review';
import { exportPgn, evalTag } from '@/lib/share/pgnExport';
import { cardSquares, gameResult, reviewCardData } from '@/lib/share/reviewCard';
import { MAX_LINK_LENGTH, readOgTarget, readTarget, replayAddress, reviewLink, reviewOgPath, reviewTarget, targetPath } from '@/lib/share/reviewLinks';
import { readSummary, summariseReview, writeSummary } from '@/lib/share/reviewSummary';
import { toRecord } from '@/lib/stats/records';
import type { EngineEval, SourceGame } from '@/types';

const chesscom = JSON.parse(readFileSync(new URL('../fixtures/chesscom.json', import.meta.url), 'utf8'));
const game: SourceGame = chesscom.players.demo_player.months['2026/10'][0];
const record = toRecord(game, 'demo_player');

/** Plausible engine results: a slow drift, with one big swing to create errors. */
function fakeEvals(count: number): EngineEval[] {
  return Array.from({ length: count }, (_, i) => ({ cp: i === 9 ? -400 : i * 7 - 30, mate: null, best: null, pv: [] }));
}

const reviewed = () => {
  const review = createReview(record);
  return withEvals(review, fakeEvals(review.fens.length), true);
};

const query = (url: string) => Object.fromEntries(new URL(url).searchParams);
const segments = (url: string) => new URL(url).pathname.split('/').slice(3);

describe('review links', () => {
  it('round-trips a Chess.com game through /r/c/{user}/{yyyy}/{mm}/{id}', () => {
    const { url } = reviewLink(record, null, 'https://plyback.xyz');
    expect(url).toMatch(/^https:\/\/plyback\.xyz\/r\/c\/demo_player\/2026\/\d{2}\/1051/);
    const target = readTarget('c', segments(url), query(url));
    expect(target).toEqual(reviewTarget(record));
    expect(replayAddress(target!, record.colour === 'black')).toMatch(/^\/replay\?cc=1051&u=demo_player&m=2026-\d{2}/);
  });

  it('round-trips a Lichess game through /r/l/{id}', () => {
    const lichess = toRecord({ ...game, url: 'https://lichess.org/AbCd1234', site: 'lichess' }, 'demo_player');
    const { url } = reviewLink(lichess, null, 'https://plyback.xyz');
    expect(new URL(url).pathname).toBe('/r/l/AbCd1234');
    expect(readTarget('l', segments(url), query(url))).toEqual({ kind: 'lichess', id: 'AbCd1234' });
  });

  it('round-trips a pasted PGN through /r/p?g=', () => {
    const pasted = toRecord({ ...game, url: 'pasted:abc', imported: true }, 'demo_player');
    const { url, tooLong } = reviewLink(pasted, null, 'https://plyback.xyz');
    expect(tooLong).toBe(false);
    const target = readTarget('p', [], query(url));
    expect(target?.kind).toBe('pgn');
    const moves = (pgn: string) => {
      const chess = new Chess();
      chess.load_pgn(pgn);
      return chess.history();
    };
    expect(target?.kind === 'pgn' && moves(target.pgn)).toEqual(moves(game.pgn));
  });

  it('flags pasted games too long for a link', () => {
    const body = Array.from({ length: 400 }, (_, i) => `${i + 1}. Nf3 Nf6 ${i + 2}. Ng1 Ng8`).join(' ');
    const long = toRecord({ ...game, url: 'pasted:long', imported: true, pgn: `[Result "*"]\n\n${body} *` }, 'demo_player');
    const { url, tooLong } = reviewLink(long, null, 'https://plyback.xyz');
    expect(url.length > MAX_LINK_LENGTH).toBe(true);
    expect(tooLong).toBe(true);
  });

  it('rejects malformed routes', () => {
    expect(readTarget('c', ['bad user!', '2026', '13', '1'], {})).toBeNull();
    expect(readTarget('l', ['short'], {})).toBeNull();
    expect(readTarget('p', [], { g: 'not-a-pgn' })).toBeNull();
    expect(readTarget('x', [], {})).toBeNull();
  });

  it('carries the summary as wa/ba/w/b and reads it back, ignoring junk', () => {
    const summary = summariseReview(reviewed());
    const q = new URLSearchParams();
    writeSummary(q, summary);
    expect([...q.keys()].sort()).toEqual(['b', 'ba', 'w', 'wa']);
    expect(q.get('w')).toMatch(/^\d+,\d+,\d+$/);
    const back = readSummary(Object.fromEntries(q));
    expect(back.white.accuracy).toBeCloseTo(summary.white.accuracy!, 1);
    expect(back.black.blunders).toBe(summary.black.blunders);
    expect(readSummary({ wa: '120', w: '1,2' })).toEqual({ white: { accuracy: null }, black: { accuracy: null } });
  });

  it('builds the preview image address for each kind and reads it back', () => {
    const target = reviewTarget(record);
    const path = reviewOgPath(target, { wa: '87.4', side: 'b', junk: 'x' });
    expect(path).toMatch(/^\/r\/og\?k=c&u=demo_player&y=2026&m=\d{2}&id=1051&side=b&wa=87.4$/);
    expect(readOgTarget(Object.fromEntries(new URLSearchParams(path.split('?')[1])))).toEqual(target);
    expect(targetPath({ kind: 'lichess', id: 'AbCd1234' })).toBe('/r/l/AbCd1234');
  });
});

describe('review card', () => {
  it('shows the final position from the saved side, with the result', () => {
    const card = reviewCardData(game, record.colour === 'black', summariseReview(reviewed()));
    expect(card.flipped).toBe(record.colour === 'black');
    expect(card.result).toBe(gameResult(game));
    expect(card.bottom.name).toBe('demo_player');
    expect(cardSquares(card.fen, false).filter((s) => s.piece)).not.toHaveLength(0);
  });

  it('puts a1 at the bottom left unless flipped', () => {
    const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    expect(cardSquares(start, false)[56]).toEqual({ dark: true, piece: 'wR' });
    // Flipped, h1 is top left.
    expect(cardSquares(start, true)[0]).toEqual({ dark: false, piece: 'wR' });
  });
});

describe('PGN export', () => {
  it('opens cleanly with chess.js and keeps every move', () => {
    const review = reviewed();
    const pgn = exportPgn(review);
    const chess = new Chess();
    expect(chess.load_pgn(pgn)).toBe(true);
    expect(chess.history()).toEqual(review.moves.map((m) => m.san));
  });

  it('has the required headers, evals and comments on errors', () => {
    const review = reviewed();
    const pgn = exportPgn(review);
    for (const tag of ['Event', 'Site', 'Date', 'Round', 'White', 'Black', 'Result']) expect(pgn).toMatch(new RegExp(`^\\[${tag} "`, 'm'));
    expect(pgn).toContain('[%eval ');
    const errors = review.rated.filter((m) => ['inaccuracy', 'mistake', 'blunder'].includes(m.classification)).length;
    expect(errors).toBeGreaterThan(0);
    expect(pgn).toMatch(/\{\[%eval -?\d+\.\d\d\] (Inaccuracy|Mistake|Blunder): \d+\.(\.\.)?\S+/);
    expect(pgn).not.toMatch(/\{[^}]*\{/);
  });

  it('writes mates and centipawns the way PGN viewers read them', () => {
    expect(evalTag({ cp: 35, mate: null, best: null, pv: [] })).toBe('[%eval 0.35]');
    expect(evalTag({ cp: -10000, mate: -3, best: null, pv: [] })).toBe('[%eval #-3]');
  });
});

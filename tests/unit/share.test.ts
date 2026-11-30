import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { createReview, withEvals } from '@/lib/analysis/review';
import { exportPgn, evalTag } from '@/lib/share/pgnExport';
import { cardFromQuery, cardSquares, gameResult, reviewCardData } from '@/lib/share/reviewCard';
import {
  isReviewAddress,
  lichessShortcut,
  MAX_LINK_LENGTH,
  plyFromQuery,
  readImageTarget,
  readTarget,
  replayAddress,
  reviewImagePath,
  reviewLink,
  reviewTarget,
  reviewUrl,
  sameTarget,
  targetPath,
} from '@/lib/share/reviewLinks';
import { reviewMetadata } from '@/features/share/reviewPage';
import { readSummary, summariseReview, writeSummary } from '@/lib/share/reviewSummary';
import { toRecord } from '@/lib/stats/records';
import type { EngineEval, SourceGame } from '@/types';

const chesscom = JSON.parse(readFileSync(new URL('../fixtures/chesscom.json', import.meta.url), 'utf8'));
const game: SourceGame = chesscom.players.demo_player.months['2026/10'][0];
const record = toRecord(game, 'demo_player');
const finalFen = (r = record) => createReview(r).fens.at(-1) as string;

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
    const { url } = reviewLink(record, null, 'https://plyback.xyz', finalFen(record));
    expect(url).toMatch(/^https:\/\/plyback\.xyz\/r\/c\/demo_player\/2026\/\d{2}\/1051/);
    const target = readTarget('c', segments(url), query(url));
    expect(target).toEqual(reviewTarget(record));
    expect(replayAddress(target!, record.colour === 'black')).toMatch(/^\/replay\?cc=1051&u=demo_player&m=2026-\d{2}/);
  });

  it('round-trips a Lichess game through /r/l/{id}', () => {
    const lichess = toRecord({ ...game, url: 'https://lichess.org/AbCd1234', site: 'lichess' }, 'demo_player');
    const { url } = reviewLink(lichess, null, 'https://plyback.xyz', finalFen(lichess));
    expect(new URL(url).pathname).toBe('/r/l/AbCd1234');
    expect(readTarget('l', segments(url), query(url))).toEqual({ kind: 'lichess', id: 'AbCd1234' });
  });

  it('round-trips a pasted PGN through /r/p?g=', () => {
    const pasted = toRecord({ ...game, url: 'pasted:abc', imported: true }, 'demo_player');
    const { url, tooLong } = reviewLink(pasted, null, 'https://plyback.xyz', finalFen(pasted));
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
    const { url, tooLong } = reviewLink(long, null, 'https://plyback.xyz', finalFen(long));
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

  it('carries the card in the link, so the preview needs no fetching', () => {
    const summary = summariseReview(reviewed());
    const { url } = reviewLink(record, summary, 'https://plyback.xyz', finalFen());
    const query = Object.fromEntries(new URL(url).searchParams);
    expect(query).toMatchObject({ wn: game.white.username, bn: game.black.username, r: expect.stringMatching(/^(1-0|0-1|d|\*)$/) });
    expect(query.f).toMatch(/^[^/]+(-[^/]+){7}$/);
    const card = cardFromQuery(query, readSummary(query));
    expect(card).not.toBeNull();
    expect(card?.fen.split(' ')[0]).toBe(finalFen().split(' ')[0]);
    expect(card?.result).toBe(gameResult(game));
    expect(card?.bottom.accuracy).toBeCloseTo((record.colour === 'white' ? summary.white : summary.black).accuracy!, 1);
  });

  it('gives older links without card data no card (the generic image)', () => {
    expect(cardFromQuery({ side: 'b', wa: '80' })).toBeNull();
    expect(cardFromQuery({ wn: 'a', bn: 'b', r: '1-0', f: 'not-a-board' })).toBeNull();
  });

  it('builds the preview image path: where the game is, plus any card params', () => {
    const chesscom = { kind: 'chesscom', user: 'hikaru', year: 2026, month: 11, id: '1051' } as const;
    const path = reviewImagePath({ wn: 'a', bn: 'b', r: 'd', f: '8-8-8-8-8-8-8-8', side: 'b', wa: '87.4', m: '24', junk: 'x' }, chesscom);
    expect(path).toBe('/r/og?k=c&u=hikaru&y=2026&mo=11&id=1051&wn=a&bn=b&r=d&f=8-8-8-8-8-8-8-8&side=b&wa=87.4');
    // A clean address-bar link: only where the game is, so the image route reads the game itself.
    const clean = reviewImagePath({ side: 'b', m: '24' }, chesscom);
    expect(clean).toBe('/r/og?k=c&u=hikaru&y=2026&mo=11&id=1051&side=b');
    expect(readImageTarget(Object.fromEntries(new URLSearchParams(clean.split('?')[1])))).toEqual(chesscom);
    expect(readImageTarget({ k: 'l', id: 'AbCd1234' })).toEqual({ kind: 'lichess', id: 'AbCd1234' });
    expect(targetPath({ kind: 'lichess', id: 'AbCd1234' })).toBe('/r/l/AbCd1234');
  });

  it('returns complete Open Graph and Twitter tags with an absolute, per-game image', async () => {
    const { url } = reviewLink(record, summariseReview(reviewed()), 'https://plyback.xyz', finalFen());
    const parsed = new URL(url);
    const query = Object.fromEntries(parsed.searchParams);
    const meta = await reviewMetadata(readTarget('c', segments(url), query), query, parsed.pathname);
    const og = meta.openGraph as { url: string; siteName: string; type: string; images: { url: string; width: number; height: number; alt: string }[] };
    expect(String(meta.title && (meta.title as { absolute: string }).absolute)).toMatch(/ vs .* · (1-0|0-1|½-½) \| Plyback$/);
    expect(og.siteName).toBe('Plyback');
    expect(og.type).toBe('website');
    expect(og.url).toMatch(/^https:\/\/plyback\.xyz\/r\/c\//);
    expect(og.images[0]).toMatchObject({ width: 1200, height: 630 });
    expect(og.images[0].url).toMatch(/^https:\/\/plyback\.xyz\/r\/og\?k=c&u=demo_player&y=2026&mo=\d{2}&id=1051&wn=/);
    expect((meta.twitter as { card: string }).card).toBe('summary_large_image');
  });
});

describe('review addresses in the address bar', () => {
  const lichessRecord = toRecord({ ...game, url: 'https://lichess.org/AbCd1234', site: 'lichess' }, 'demo_player');
  const pastedRecord = toRecord({ ...game, url: 'pasted:abc', imported: true }, 'demo_player');
  const parse = (url: string) => new URL(url, 'https://plyback.xyz');

  it('builds clean addresses for all three kinds, with ?side=b and ?m', () => {
    const side = record.colour === 'black' ? '&side=b' : '';
    expect(reviewUrl(record)).toMatch(/^\/r\/c\/demo_player\/2026\/\d{2}\/1051(\?side=b)?$/);
    expect(reviewUrl(record, 24)).toMatch(new RegExp(`^/r/c/demo_player/2026/\\d{2}/1051\\?${side ? 'side=b&' : ''}m=24$`));
    expect(reviewUrl(lichessRecord, 3)).toMatch(/^\/r\/l\/AbCd1234\?(side=b&)?m=3$/);
    const pasted = parse(reviewUrl(pastedRecord, 5));
    expect(pasted.pathname).toBe('/r/p');
    expect(pasted.searchParams.get('m')).toBe('5');
    // No preview params in the address bar.
    for (const url of [reviewUrl(record, 24), reviewUrl(lichessRecord, 3), reviewUrl(pastedRecord, 5)])
      for (const key of ['wa', 'ba', 'w', 'b', 'wn', 'bn', 'f', 'r']) expect(parse(url).searchParams.has(key)).toBe(false);
  });

  it('reads every address back to the same game', () => {
    const back = (url: string, kind: string) => {
      const parsed = parse(url);
      return readTarget(kind, parsed.pathname.split('/').slice(3), Object.fromEntries(parsed.searchParams));
    };
    expect(sameTarget(back(reviewUrl(record, 24), 'c')!, reviewTarget(record))).toBe(true);
    expect(sameTarget(back(reviewUrl(lichessRecord), 'l')!, reviewTarget(lichessRecord))).toBe(true);
    expect(sameTarget(back(reviewUrl(pastedRecord, 5), 'p')!, reviewTarget(pastedRecord))).toBe(true);
  });

  it('reads ?m as the move to open at, and ignores nonsense', () => {
    expect(plyFromQuery({ m: '24' })).toBe(24);
    expect(plyFromQuery({})).toBe(0);
    for (const m of ['0', '-3', 'abc', '1.5', '99999']) expect(plyFromQuery({ m })).toBe(0);
  });

  it('knows its own address whatever the move', () => {
    const url = parse(reviewUrl(record, 24));
    expect(isReviewAddress(record, url.pathname, url.search)).toBe(true);
    const start = parse(reviewUrl(record));
    expect(isReviewAddress(record, start.pathname, start.search)).toBe(true);
    expect(isReviewAddress(lichessRecord, url.pathname, url.search)).toBe(false);
    // The username in the address is not case-sensitive.
    expect(isReviewAddress(record, url.pathname.replace('demo_player', 'Demo_Player'), url.search)).toBe(true);
  });

  it('turns plyback.xyz/{Lichess id} into /r/l/{id}, and nothing else', () => {
    expect(lichessShortcut('AbCd1234')).toBe('/r/l/AbCd1234');
    expect(lichessShortcut('AbCd1234wxyz')).toBe('/r/l/AbCd1234');
    expect(lichessShortcut('AbCd1234', 'white')).toBe('/r/l/AbCd1234');
    expect(lichessShortcut('AbCd1234', 'black')).toBe('/r/l/AbCd1234?side=b');
    for (const bad of ['short', 'AbCd123', 'AbCd12345', 'AbCd-234', 'favicon.ico', 'compare', 'player']) expect(lichessShortcut(bad), bad).toBeNull();
    expect(lichessShortcut('AbCd1234', 'red')).toBeNull();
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

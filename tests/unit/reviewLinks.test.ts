// Broken and partial review links: every Chess.com address format, games missing their player or
// date (never a partial /r/c/ link), and the server redirects for incomplete links.
import { readFileSync } from 'node:fs';
import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createReview } from '@/lib/analysis/review';
import { playerPathFor, redirectIncomplete } from '@/lib/share/incompleteLinks';
import { chesscomGameId, fallbackPath, readTarget, reviewLink, reviewTarget, reviewUrl } from '@/lib/share/reviewLinks';
import { toRecord } from '@/lib/stats/records';
import type { GameRecord, SourceGame } from '@/types';

const chesscom = JSON.parse(readFileSync(new URL('../fixtures/chesscom.json', import.meta.url), 'utf8'));
const game: SourceGame = chesscom.players.demo_player.months['2026/10'][0];
const ORIGIN = 'https://plyback.xyz';
const fen = (record: GameRecord) => createReview(record).fens.at(-1) as string;
const withUrl = (url: string, extra: Partial<SourceGame> = {}) => toRecord({ ...game, url, ...extra }, 'demo_player');

/** A full /r/c/ link has all four segments; anything else under /r/c/ is partial. */
const FULL_CHESSCOM = /^\/r\/c\/[\w-]+\/\d{4}\/(0[1-9]|1[0-2])\/\d+$/;

afterEach(() => vi.restoreAllMocks());

describe('Chess.com game ids', () => {
  it.each([
    ['https://www.chess.com/game/live/123456789', '123456789'],
    ['https://www.chess.com/game/daily/987654', '987654'],
    ['https://www.chess.com/game/55555', '55555'],
    ['https://www.chess.com/live/game/123456789', '123456789'],
    ['https://www.chess.com/daily/game/987654', '987654'],
    ['https://www.chess.com/analysis/game/live/24680', '24680'],
    ['https://chess.com/game/live/42?move=3', '42'],
  ])('reads %s', (url, id) => {
    expect(chesscomGameId(url)).toBe(id);
  });

  it('reads nothing from other addresses', () => {
    expect(chesscomGameId('https://www.chess.com/member/hikaru')).toBeNull();
    expect(chesscomGameId('https://lichess.org/AbCd1234')).toBeNull();
  });

  it.each([
    'https://www.chess.com/game/live/123',
    'https://www.chess.com/game/daily/123',
    'https://www.chess.com/live/game/123',
    'https://www.chess.com/daily/game/123',
  ])('gives %s a full /r/c/ link', (url) => {
    const record = withUrl(url);
    const { url: link, fallback } = reviewLink(record, null, ORIGIN, fen(record));
    expect(fallback).toBe(false);
    expect(new URL(link).pathname).toMatch(FULL_CHESSCOM);
    expect(new URL(link).pathname.endsWith('/123')).toBe(true);
  });
});

describe('games missing part of their address', () => {
  it('uses the PGN when the end date is missing, never a partial link', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const record = { ...withUrl('https://www.chess.com/game/live/123'), endedAt: Number.NaN };
    const target = reviewTarget(record);
    expect(target?.kind).toBe('pgn');
    expect(reviewUrl(record)).toMatch(/^\/r\/p\?g=/);
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining('missing the date'));
  });

  it('uses the PGN when the player is missing', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const record = { ...withUrl('https://www.chess.com/game/live/123'), username: '' };
    expect(reviewTarget(record)?.kind).toBe('pgn');
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining('missing the player'));
  });

  it('falls back to the player page when nothing addresses the game', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const record = { ...withUrl('https://www.chess.com/game/live/123', { pgn: '' }), endedAt: Number.NaN };
    expect(reviewTarget(record)).toBeNull();
    const link = reviewLink(record, null, ORIGIN, fen(withUrl('https://www.chess.com/game/live/123')));
    expect(link).toEqual({ url: `${ORIGIN}/player/demo_player`, tooLong: false, fallback: true });
    expect(reviewUrl(record)).toBe('/player/demo_player');
    expect(fallbackPath({ ...record, username: '' })).toBe('/');
  });

  it('never builds a partial /r/c/ link, whatever is missing', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const base = withUrl('https://www.chess.com/game/live/123');
    for (const record of [
      base,
      { ...base, endedAt: Number.NaN },
      { ...base, endedAt: 0 },
      { ...base, username: '  ' },
      { ...base, url: 'https://www.chess.com/game/live/' },
    ]) {
      const path = reviewUrl(record).split('?')[0];
      if (path.startsWith('/r/c')) expect(path).toMatch(FULL_CHESSCOM);
    }
  });

  it('rejects partial or malformed /r/c/ segments', () => {
    expect(readTarget('c', ['opgamerg00d'], {})).toBeNull();
    expect(readTarget('c', ['opgamerg00d', '2026'], {})).toBeNull();
    expect(readTarget('c', ['opgamerg00d', '2026', '11'], {})).toBeNull();
    expect(readTarget('c', ['opgamerg00d', 'NaN', 'NaN', '123'], {})).toBeNull();
    expect(readTarget('c', ['', '2026', '11', '123'], {})).toBeNull();
    expect(readTarget('c', ['opgamerg00d', '2026', '13', '123'], {})).toBeNull();
    expect(readTarget('c', ['opgamerg00d', '2026', '11', '123'], {})).toEqual({ kind: 'chesscom', user: 'opgamerg00d', year: 2026, month: 11, id: '123' });
  });
});

describe('Lichess and pasted games', () => {
  it('links a Lichess game by its id', () => {
    const record = withUrl('https://lichess.org/AbCd1234', { site: 'lichess' });
    expect(reviewUrl(record).split('?')[0]).toBe('/r/l/AbCd1234');
    expect(readTarget('l', ['AbCd12'], {})).toBeNull();
  });

  it('links a pasted game by its PGN', () => {
    const record = withUrl('pasted:abc', { imported: true });
    expect(reviewTarget(record)?.kind).toBe('pgn');
    expect(reviewUrl(record)).toMatch(/^\/r\/p\?g=/);
  });
});

describe('incomplete link redirects', () => {
  const request = (path: string) => new NextRequest(`http://localhost:3000${path}`);

  it('sends a bare username to the player page with a 308', () => {
    const response = redirectIncomplete(request('/r/c/opgamerg00d'), playerPathFor('opgamerg00d'));
    expect(response.status).toBe(308);
    expect(response.headers.get('location')).toBe('http://localhost:3000/player/opgamerg00d');
  });

  it('keeps utm_* params and drops the rest', () => {
    const response = redirectIncomplete(request('/r/c/OpGamer?utm_source=x&utm_medium=y&m=12&side=b'), playerPathFor('OpGamer'));
    expect(response.headers.get('location')).toBe('http://localhost:3000/player/opgamer?utm_source=x&utm_medium=y');
  });

  it('sends anything that is not a username home', () => {
    expect(playerPathFor('')).toBe('/');
    expect(playerPathFor('../etc')).toBe('/');
    expect(playerPathFor('a'.repeat(41))).toBe('/');
    expect(redirectIncomplete(request('/r/l'), '/').headers.get('location')).toBe('http://localhost:3000/');
  });
});

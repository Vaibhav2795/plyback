import type { Side } from './types';

export const compareQuery = (a: Side, b: Side) =>
  `?a=${encodeURIComponent(a.username)}&b=${encodeURIComponent(b.username)}${a.platform === 'lichess' ? '&as=lichess' : ''}${b.platform === 'lichess' ? '&bs=lichess' : ''}`;

export function sidesFrom(query: URLSearchParams): [Side, Side] {
  const side = (name: string, site: string): Side => ({
    username: (query.get(name) ?? '').toLowerCase(),
    platform: query.get(site) === 'lichess' ? 'lichess' : 'chesscom',
  });
  return [side('a', 'as'), side('b', 'bs')];
}

export const comparisonKey = (a: Side, b: Side) => `${a.platform}:${a.username}|${b.platform}:${b.username}`;

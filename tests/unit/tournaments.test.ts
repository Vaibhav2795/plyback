// The Tournaments tab: reading /api/broadcast/top, the ranking, round stats, labels and view counts.
import { describe, expect, it } from 'vitest';
import { filterTournaments, reasonLabel, statusLabel, untilLabel } from '@/features/live/Tournaments';
import { firstViewToday } from '@/features/live/broadcast/countView';
import { dayKey, sumDays } from '@/lib/live/popularity';
import {
  compareTournaments,
  isFeatured,
  parseTopBroadcasts,
  rankTournaments,
  roughRank,
  roundStats,
  type LiveTournament,
  type TournamentStats,
} from '@/lib/live/tournaments';

const NOW = Date.UTC(2026, 11, 3, 12);
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

function tour(id: string, over: Partial<LiveTournament> = {}, stats: Partial<TournamentStats> | null = {}): LiveTournament {
  return {
    id,
    name: id,
    url: `https://lichess.org/broadcast/x/${id}`,
    tier: null,
    order: 0,
    round: { id: `${id}-r`, name: 'Round 1', url: 'u', ongoing: false, startsAt: null },
    lastRound: null,
    speed: 'classical',
    featured: false,
    views: 0,
    ...over,
    stats: stats && { roundId: `${id}-r`, games: 4, liveGames: 0, avgRating: null, gms: 0, topBoard: null, ...stats },
  };
}
const live = { ongoing: true, id: 'r', name: 'Round 5', url: 'u', startsAt: null };
const ids = (list: LiveTournament[]) => list.map((t) => t.id);

describe('reading /api/broadcast/top', () => {
  // Trimmed from a real answer: the fields Plyback reads.
  const sample = {
    active: [
      {
        tour: { id: 'Open0001', name: 'Some Open 2026', tier: 4, url: 'https://lichess.org/broadcast/some-open/Open0001', info: { fideTC: 'rapid' } },
        round: { id: 'RoundO05', name: 'Round 5', url: 'https://lichess.org/broadcast/some-open/round-5/RoundO05', ongoing: true, startsAt: NOW - 3600_000 },
      },
      {
        tour: { id: 'Cand0001', name: 'FIDE Candidates Tournament 2026', tier: 5, url: 'https://lichess.org/broadcast/candidates/Cand0001' },
        round: { id: 'RoundC09', name: 'Round 9', url: 'u9', startsAt: NOW + 3 * 3600_000, startsAfterPrevious: false },
        roundToLink: { id: 'RoundC08', name: 'Round 8', url: 'u8', finished: true },
      },
      {
        tour: { id: 'GroupA01', name: 'Group A - Open', tier: 3 },
        round: { id: 'RoundG07', name: 'Round 7', ongoing: true },
        group: 'Bali Festival 2026',
      },
      { tour: { id: 'Italy001', name: 'Campionato Italiano 2026 | Femminile', tier: 4 }, round: { id: 'RoundI03' }, group: 'Campionato Italiano 2026' },
      { tour: { name: 'No id' }, round: { id: 'x' } },
      { tour: { id: 'NoRound1', name: 'No round' } },
    ],
    upcoming: [],
    past: { currentPage: 1, currentPageResults: [] },
  };

  it('keeps the tier, the round, the last finished round and Lichess’s order', () => {
    const list = parseTopBroadcasts(sample, { ids: [], keywords: ['Candidates'] });
    expect(list.slice(0, 2).map((t) => [t.id, t.tier, t.order, t.round.id, t.round.ongoing, t.lastRound?.id ?? null, t.speed, t.featured])).toEqual([
      ['Open0001', 4, 0, 'RoundO05', true, null, 'rapid', false],
      ['Cand0001', 5, 1, 'RoundC09', false, 'RoundC08', 'classical', true],
    ]);
    expect(list[1].round.startsAt).toBe(NOW + 3 * 3600_000);
    expect(list.slice(2).map((t) => [t.name, t.order])).toEqual([
      ['Bali Festival 2026 | Group A - Open', 2],
      ['Campionato Italiano 2026 | Femminile', 3],
    ]);
  });

  it('pins by id or by a keyword in the name, ignoring case', () => {
    const config = { ids: ['Pinned01'], keywords: ['World Chess Championship'] };
    expect(isFeatured('Pinned01', 'Anything', config)).toBe(true);
    expect(isFeatured('x', 'FIDE world chess championship 2026', config)).toBe(true);
    expect(isFeatured('x', 'FIDE Freestyle World Championship', config)).toBe(false);
  });
});

describe('ranking tournaments', () => {
  it('puts a featured event first, whatever its tier', () => {
    const list = [tour('top', { tier: 5, round: live }, { avgRating: 2750 }), tour('pin', { tier: 3, featured: true })];
    expect(ids(rankTournaments(list))).toEqual(['pin', 'top']);
  });

  it('then orders by tier, higher first', () => {
    const list = [tour('t3', { tier: 3, round: live }, { avgRating: 2700, gms: 10 }), tour('t5', { tier: 5 }), tour('t4', { tier: 4 })];
    expect(ids(rankTournaments(list))).toEqual(['t5', 't4', 't3']);
  });

  it('keeps Lichess’s order where a tier is missing', () => {
    const list = [tour('second', { order: 1, round: live }, { avgRating: 2800 }), tour('first', { order: 0 }, { avgRating: 2000 })];
    expect(ids(rankTournaments(list))).toEqual(['first', 'second']);
  });

  it('within a tier: live now, then average rating, then GMs, then Plyback views, then Lichess’s order', () => {
    const list = [
      tour('between', { tier: 4, order: 0 }, { avgRating: 2790, gms: 12 }),
      tour('lowAvg', { tier: 4, order: 1, round: live }, { avgRating: 2400, gms: 9 }),
      tour('fewerGms', { tier: 4, order: 2, round: live }, { avgRating: 2600, gms: 3 }),
      tour('moreGms', { tier: 4, order: 3, round: live }, { avgRating: 2600, gms: 6 }),
      tour('noStats', { tier: 4, order: 4, round: live }, null),
      tour('popular', { tier: 4, order: 6, round: live, views: 40 }, { avgRating: 2400, gms: 9 }),
      tour('later', { tier: 4, order: 5, round: live }, { avgRating: 2400, gms: 9 }),
    ];
    expect(ids(rankTournaments(list))).toEqual(['moreGms', 'fewerGms', 'popular', 'lowAvg', 'later', 'noStats', 'between']);
  });

  it('is a consistent comparator (sorting twice gives the same order)', () => {
    const list = [tour('a', { tier: 4 }), tour('b', { tier: 4, round: live }), tour('c', { tier: 5 })];
    const once = rankTournaments(list);
    expect(rankTournaments(once)).toEqual(once);
    expect(compareTournaments(list[0], list[0])).toBe(0);
  });

  it('roughly ranks without stats or views, to choose which events get details', () => {
    const list = [tour('rich', { tier: 4, order: 0, views: 99 }, { avgRating: 2800 }), tour('live', { tier: 4, order: 1, round: live }, { avgRating: 2000 })];
    expect(ids(roughRank(list))).toEqual(['live', 'rich']);
  });
});

describe('round stats', () => {
  const player = (name: string, rating: number | null, title?: string) => ({ name, rating, title });
  const data = {
    games: [
      { id: 'g1', fen: START, status: '1-0', players: [player('Carlsen', 2830, 'GM'), player('Gukesh', 2780, 'GM')] },
      { id: 'g2', fen: START, status: '*', players: [player('Ding', 2750, 'GM'), player('Amateur', null)] },
      { id: 'g3', fen: START, status: '*', players: [player('Carlsen', 2830, 'GM'), player('IM X', 2500, 'IM')] },
    ],
  };

  it('averages the rated players, counts GMs once and picks the top live board', () => {
    const stats = roundStats(data, tour('t', { round: live }), NOW);
    expect(stats).toMatchObject({ roundId: 'r', games: 3, liveGames: 2, avgRating: Math.round((2830 + 2780 + 2750 + 2830 + 2500) / 5), gms: 3 });
    expect(stats.topBoard?.id).toBe('g3');
  });

  it('between rounds, uses the last round and counts no live games', () => {
    const last = { id: 'last', name: 'Round 4', url: 'u', ongoing: false, startsAt: null };
    const stats = roundStats(data, tour('t', { lastRound: last }), NOW);
    expect(stats.roundId).toBe('last');
    expect(stats.liveGames).toBe(0);
  });
});

describe('tournament labels', () => {
  it('says how many games are live, or when the next round starts', () => {
    expect(statusLabel(tour('a', { round: live }, { liveGames: 8 }), NOW)).toEqual({ live: true, text: '8 live games' });
    expect(statusLabel(tour('a', { round: live }, { liveGames: 1 }), NOW).text).toBe('1 live game');
    expect(statusLabel(tour('a', { round: live }, null), NOW).text).toBe('Live now');
    const next = (startsAt: number | null) => tour('a', { round: { ...live, ongoing: false, startsAt } });
    expect(statusLabel(next(NOW + 3 * 3600_000), NOW)).toEqual({ live: false, text: 'Next round in 3h' });
    expect(statusLabel(next(NOW - 60_000), NOW).text).toBe('Next round starting soon');
    expect(statusLabel(next(null), NOW).text).toBe('Next round to be scheduled');
  });

  it('rounds the time to the next round', () => {
    expect(untilLabel(10_000)).toBe('in 1m');
    expect(untilLabel(25 * 60_000)).toBe('in 25m');
    expect(untilLabel(5 * 3600_000)).toBe('in 5h');
    expect(untilLabel(4 * 24 * 3600_000)).toBe('in 4 days');
  });

  it('shows why an event ranks where it does', () => {
    expect(reasonLabel(tour('a', {}, { avgRating: 2741, gms: 6 }))).toBe('Avg 2741 · 6 GMs');
    expect(reasonLabel(tour('a', {}, { avgRating: 2100, gms: 1 }))).toBe('Avg 2100 · 1 GM');
    expect(reasonLabel(tour('a', {}, null))).toBe('');
  });

  it('filters to live events or top players', () => {
    const list = [tour('live', { round: live }, { avgRating: 2400 }), tour('top', {}, { avgRating: 2650 }), tour('none', {}, null)];
    expect(ids(filterTournaments(list, 'all'))).toEqual(['live', 'top', 'none']);
    expect(ids(filterTournaments(list, 'live'))).toEqual(['live']);
    expect(ids(filterTournaments(list, 'top'))).toEqual(['top']);
  });
});

describe('Plyback popularity', () => {
  it('keeps one sorted set per UTC day and sums the week', () => {
    expect(dayKey(NOW)).toBe('views:2026-12-03');
    expect(sumDays([['a', '3', 'b', '1'], ['a', '2'], null])).toEqual({ a: 5, b: 1 });
  });

  it('counts a visitor once per event per day', () => {
    const store = new Map<string, string>();
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    expect(firstViewToday(storage, 'Tour0001', NOW)).toBe(true);
    expect(firstViewToday(storage, 'Tour0001', NOW + 3600_000)).toBe(false);
    expect(firstViewToday(storage, 'Tour0002', NOW)).toBe(true);
    expect(firstViewToday(storage, 'Tour0001', NOW + 24 * 3600_000)).toBe(true);
    store.set('plyback:tour-views', '{broken');
    expect(firstViewToday(storage, 'Tour0001', NOW)).toBe(true);
  });
});

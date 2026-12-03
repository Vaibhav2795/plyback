// The Tournaments tab: Lichess's active broadcasts (/api/broadcast/top), ranked for Plyback.
//
// Order: featured pins (src/config/featuredBroadcasts.ts) first; then Lichess tier, higher first
// (Lichess's own order where a tier is missing); within a tier, live now before between rounds,
// then the average rating of the players in the round shown, then the number of GMs, then how
// often Plyback visitors opened it this week; finally Lichess's order.
import { asArray, asNumber, asObject, asString } from '@/lib/api/parse';
import { FEATURED_BROADCASTS } from '@/config/featuredBroadcasts';
import { byRating, parseRoundGames } from './parse';
import type { LiveGame } from './types';

const BASE = 'https://lichess.org';

export interface TournamentRound {
  id: string;
  name: string;
  url: string;
  /** Lichess says its games are being played. */
  ongoing: boolean;
  /** When it starts (ms), if scheduled. */
  startsAt: number | null;
}

export interface LiveTournament {
  /** The tour's id. */
  id: string;
  name: string;
  url: string;
  /** Lichess's tier (higher is more important), when given. */
  tier: number | null;
  /** Position in Lichess's own list. */
  order: number;
  /** The round being played, or the next one. */
  round: TournamentRound;
  /** The last finished round, when between rounds (Lichess's roundToLink). */
  lastRound: TournamentRound | null;
  /** FIDE time control: standard, rapid or blitz. */
  speed: string;
  featured: boolean;
  /** Filled in from the round shown (the ongoing one, else the last finished): */
  stats: TournamentStats | null;
  /** Opens on Plyback over the last 7 days, when counted. */
  views: number;
}

export interface TournamentStats {
  /** The round the stats and top board are from. */
  roundId: string;
  games: number;
  /** Games still being played (only while the round is ongoing). */
  liveGames: number;
  /** Average rating of the rated players in the round. */
  avgRating: number | null;
  gms: number;
  /** The highest-rated board, live ones first. */
  topBoard: LiveGame | null;
}

const FIDE_SPEEDS: Record<string, string> = { standard: 'classical', rapid: 'rapid', blitz: 'blitz' };

function parseRound(data: unknown): TournamentRound | null {
  const round = asObject(data);
  const id = asString(round.id);
  if (!id) return null;
  return {
    id,
    name: asString(round.name) ?? 'Round',
    url: asString(round.url) ?? `${BASE}/broadcast`,
    ongoing: round.ongoing === true,
    startsAt: asNumber(round.startsAt) ?? null,
  };
}

/** Whether a tour is pinned by id or by a keyword in its name. */
export function isFeatured(id: string, name: string, config = FEATURED_BROADCASTS): boolean {
  const lower = name.toLowerCase();
  return config.ids.includes(id) || config.keywords.some((keyword) => keyword && lower.includes(keyword.toLowerCase()));
}

/** The active broadcasts from /api/broadcast/top, in Lichess's order, before stats. */
export function parseTopBroadcasts(data: unknown, config = FEATURED_BROADCASTS): LiveTournament[] {
  const out: LiveTournament[] = [];
  asArray(asObject(data).active).forEach((value, order) => {
    const entry = asObject(value);
    const tour = asObject(entry.tour);
    const id = asString(tour.id);
    const round = parseRound(entry.round);
    if (!id || !round) return;
    // A tour in a group ("Group A - Open") is named with its event, unless it already is.
    const own = asString(tour.name) ?? 'Broadcast';
    const group = asString(entry.group);
    const name = group && !own.toLowerCase().includes(group.toLowerCase()) ? `${group} | ${own}` : own;
    out.push({
      id,
      name,
      url: asString(tour.url) ?? `${BASE}/broadcast`,
      tier: asNumber(tour.tier) ?? null,
      order,
      round,
      lastRound: parseRound(entry.roundToLink),
      speed: FIDE_SPEEDS[asString(asObject(tour.info).fideTC) ?? ''] ?? 'classical',
      featured: isFeatured(id, name, config),
      stats: null,
      views: 0,
    });
  });
  return out;
}

/** The round whose players and boards a card shows: the one being played, else the last one. */
export const shownRound = (t: LiveTournament): TournamentRound => (t.round.ongoing ? t.round : (t.lastRound ?? t.round));

/** Stats for a round from /api/broadcast/-/-/{roundId}. */
export function roundStats(data: unknown, t: LiveTournament, now: number): TournamentStats {
  const round = shownRound(t);
  const games = parseRoundGames(data, { id: round.id, name: round.name, url: round.url, tour: t.name, tourUrl: t.url, tier: t.tier ?? 0, speed: t.speed }, now);
  const players = games.flatMap((g) => [g.white, g.black]);
  const rated = players.map((p) => p.rating).filter((r): r is number => r != null && r > 0);
  const live = round.ongoing ? games.filter((g) => !g.result) : [];
  return {
    roundId: round.id,
    games: games.length,
    liveGames: live.length,
    avgRating: rated.length ? Math.round(rated.reduce((a, b) => a + b, 0) / rated.length) : null,
    gms: new Set(players.filter((p) => p.title === 'GM').map((p) => p.name)).size,
    topBoard: [...(live.length ? live : games)].sort(byRating)[0] ?? null,
  };
}

export const isLive = (t: LiveTournament) => t.round.ongoing;

/** Highest first; missing values last. */
const desc = (a: number | null | undefined, b: number | null | undefined) => (b ?? -Infinity) - (a ?? -Infinity);

/** The ranking, as a comparator. See the top of this file. */
export function compareTournaments(a: LiveTournament, b: LiveTournament): number {
  return (
    Number(b.featured) - Number(a.featured) ||
    // Tier when both have one; otherwise Lichess's order decides here.
    (a.tier != null && b.tier != null ? b.tier - a.tier : a.order - b.order) ||
    Number(isLive(b)) - Number(isLive(a)) ||
    desc(a.stats?.avgRating, b.stats?.avgRating) ||
    desc(a.stats?.gms, b.stats?.gms) ||
    b.views - a.views ||
    a.order - b.order
  );
}

export const rankTournaments = (list: LiveTournament[]) => [...list].sort(compareTournaments);

/** The order before stats are known, to choose which tournaments get them. */
export const roughRank = (list: LiveTournament[]) => rankTournaments(list.map((t) => ({ ...t, stats: null, views: 0 })));

// Side-by-side numbers for two players.
import type { Colour, GameRecord } from '@/types';
import { averageAccuracy, groupBy, standardGames, tally } from './aggregate';

const scoreOrNull = (games: GameRecord[]) => {
  const t = tally(games);
  return { ...t, score: t.n ? t.score : null };
};

const topOpenings = (games: GameRecord[], colour: Colour, limit = 3) =>
  groupBy(
    games.filter((g) => g.colour === colour),
    (g) => g.opening,
  )
    .slice(0, limit)
    .map(([name, list]) => ({ name, ...scoreOrNull(list) }));

/** The numbers shown for one side of a comparison. */
export function summarisePlayer(records: GameRecord[]) {
  const games = standardGames(records);
  const losses = games.filter((g) => g.result === 'L');
  return {
    games,
    all: scoreOrNull(games),
    white: scoreOrNull(games.filter((g) => g.colour === 'white')),
    black: scoreOrNull(games.filter((g) => g.colour === 'black')),
    accuracy: averageAccuracy(games),
    accuracyGames: games.filter((g) => g.accuracy != null).length,
    lossesOnTime: losses.length ? (losses.filter((g) => g.endReason === 'timeout').length / losses.length) * 100 : null,
    speeds: ['rapid', 'blitz', 'bullet', 'classical', 'daily'].filter((s) => games.some((g) => g.timeClass === s)),
    openings: { white: topOpenings(games, 'white'), black: topOpenings(games, 'black') },
  };
}
export type PlayerSummary = ReturnType<typeof summarisePlayer>;

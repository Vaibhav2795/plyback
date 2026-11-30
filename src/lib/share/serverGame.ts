// Finds a shared game on the server, for link previews. Never throws: null when it can't.
import { monthUrl, parseGames } from '@/lib/api/chesscom';
import { parseGame } from '@/lib/api/lichess';
import { gameFromPgn } from '@/lib/chess/importPgn';
import type { SourceGame } from '@/types';
import type { ReviewTarget } from './reviewLinks';

const DAY = 86_400;
const HEADERS = { 'User-Agent': 'Plyback game review (+https://plyback.xyz)', Accept: 'application/json' };

async function getJson(url: string): Promise<unknown> {
  const response = await fetch(url, { headers: HEADERS, next: { revalidate: DAY }, signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

export async function fetchReviewGame(target: ReviewTarget): Promise<SourceGame | null> {
  try {
    if (target.kind === 'pgn') return { ...gameFromPgn(target.pgn), imported: true };
    if (target.kind === 'lichess')
      return parseGame(await getJson(`https://lichess.org/game/export/${target.id}?pgnInJson=true&clocks=false&opening=true&accuracy=true`));
    const games = parseGames(await getJson(monthUrl(target.user, target.year, target.month)));
    return games.find((g) => g.url.endsWith(`/${target.id}`)) ?? null;
  } catch {
    return null;
  }
}

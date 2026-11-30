// Finds the game a share link points to.
import { fetchMonth, monthUrl } from '@/lib/api/chesscom';
import { fetchGame } from '@/lib/api/lichess';
import { gameFromPgn } from '@/lib/chess/importPgn';
import type { SourceGame } from '@/types';
import type { SharedGame } from './links';

async function findChesscomGame(shared: Extract<SharedGame, { kind: 'chesscom' }>): Promise<SourceGame> {
  const [year, month] = shared.month.split('-').map(Number);
  // The month in the link is in UTC; look either side in case Chess.com filed it differently.
  for (const shift of [0, -1, 1]) {
    const date = new Date(Date.UTC(year, month - 1 + shift, 1));
    const games = await fetchMonth(monthUrl(shared.user.toLowerCase(), date.getUTCFullYear(), date.getUTCMonth() + 1));
    const found = games.find((g) => g.url.endsWith(`/${shared.id}`));
    if (found) return found;
  }
  // Callers word it: "couldn't be found".
  throw new Error('notfound');
}

/** Fetches or decodes the linked game. Throws a readable error. */
export async function loadSharedGame(shared: SharedGame): Promise<SourceGame> {
  let game: SourceGame;
  if (shared.kind === 'lichess') game = await fetchGame(shared.id);
  else if (shared.kind === 'chesscom') game = await findChesscomGame(shared);
  else game = { ...gameFromPgn(shared.pgn), imported: true };
  if (game.rules !== 'chess' || !game.pgn) throw new Error('Only standard chess games can be reviewed.');
  return game;
}

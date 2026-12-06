import { pgnHeaders } from '@/lib/chess/pgn';
import { capitalize } from '@/lib/format';
import type { GameRecord } from '@/types';

/** "Shared game · Blitz", or just "Shared game" when the PGN gives no time control (an over-the-board game). */
export function sharedSubtitle(record: GameRecord) {
  const control = pgnHeaders(record.source.pgn).TimeControl;
  return control && control !== '-' ? `Shared game · ${capitalize(record.timeClass)}` : 'Shared game';
}

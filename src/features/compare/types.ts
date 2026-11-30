import type { fetchRecentPlayer } from '@/lib/api/playerData';
import type { PlayerSummary } from '@/lib/stats/compare';
import type { GameRecord, Platform } from '@/types';

export interface Side {
  username: string;
  platform: Platform;
}
export type ComparedPlayer = Side & Awaited<ReturnType<typeof fetchRecentPlayer>> & { summary: PlayerSummary };

export interface Comparison {
  a: ComparedPlayer;
  b: ComparedPlayer;
  /** Set once the visitor searches further back. */
  meetings: { games: GameRecord[]; span: string } | null;
  /** Plyback's own accuracy for a recent sample, once analysed. */
  sample: { a: number | null; b: number | null } | null;
}

export const displayName = (player: ComparedPlayer) => player.profile?.username || player.username;

export type Period = '7' | '30' | '90' | 'all';

export interface PlayerProfile {
  username: string;
  name?: string;
  title?: string;
  avatar?: string;
  status?: string;
  joined?: number;
  last_online?: number;
  url?: string;
  /** Total games, where the site reports it. */
  games?: number | null;
}

export type StatsKey = 'chess_rapid' | 'chess_blitz' | 'chess_bullet' | 'chess_classical' | 'chess_daily';
export type PlayerStats = Partial<Record<StatsKey, { last?: { rating: number }; best?: { rating: number } }>>;

export interface LeaderboardPlayer {
  rank?: number;
  username: string;
  name?: string;
  title?: string;
  avatar?: string;
  score?: number;
}
export type Leaderboards = Record<string, LeaderboardPlayer[]>;

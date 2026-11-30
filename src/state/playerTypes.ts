import type { GameLibrary, PeriodGames, PlayerInfo } from '@/lib/api/playerData';
import type { Platform } from '@/types';

export interface LoadedPlayer extends PlayerInfo {
  username: string;
  platform: Platform;
  library: GameLibrary;
}

export type PlayerData = PeriodGames;

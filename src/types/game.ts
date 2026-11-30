export type Platform = 'chesscom' | 'lichess';
export type Colour = 'white' | 'black';
export type Result = 'W' | 'L' | 'D';

export type EndReason =
  | 'win'
  | 'checkmated'
  | 'resigned'
  | 'timeout'
  | 'abandoned'
  | 'agreed'
  | 'repetition'
  | 'stalemate'
  | 'insufficient'
  | '50move'
  | 'timevsinsufficient'
  | 'aborted'
  | 'unknown'
  | 'kingofthehill'
  | 'threecheck'
  | 'bughousepartnerlose';

export interface SourceSide {
  username: string;
  rating: number | '?';
  result: string;
}

/**
 * A game in Chess.com's API shape. Lichess games and pasted PGNs are converted to it.
 * Field names are also the stored format of saved games, so they must not change.
 */
export interface SourceGame {
  url: string;
  pgn: string;
  time_class: string;
  rules: string;
  rated?: boolean;
  end_time: number;
  eco?: string;
  openingName?: string;
  openingFull?: string;
  bookPly?: number;
  accuracies?: { white?: number; black?: number };
  white: SourceSide;
  black: SourceSide;
  site?: Platform;
  imported?: boolean;
  fen?: string;
}

/** A game seen from one player's side. */
export interface GameRecord {
  source: SourceGame;
  colour: Colour;
  opponentColour: Colour;
  username: string;
  rating: number | '?';
  opponentRating: number | '?';
  opponent: string;
  result: Result;
  endReason: string;
  timeClass: string;
  /** Milliseconds since the epoch. */
  endedAt: number;
  opening: string;
  accuracy?: number;
  rules: string;
  url: string;
  imported?: boolean;
}

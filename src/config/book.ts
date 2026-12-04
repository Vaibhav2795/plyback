// When a move counts as Book (opening theory) on the broadcast page: played often enough in the
// Lichess Masters database from that position. Both must hold.

/** At least this many master games with the move from the position. */
export const BOOK_MIN_GAMES = 5;
/** And at least this share of the master games from the position (0.02 = 2%). */
export const BOOK_MIN_SHARE = 0.02;
/** Moves asked for per position: enough that a move not listed has (almost surely) no games. */
export const MASTERS_MOVES = 30;

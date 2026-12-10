import type { Classification, EndReason, Period, Platform } from '@/types';

/* ---------- scoring ---------- */
/** Steepness of the curve that turns centipawns into winning chances (the Lichess model). */
export const WIN_PERCENT_K = 0.00368208;
/** Upper bounds, in lost winning chances, for each rating below "best". */
export const LOSS_THRESHOLDS = { excellent: 2, good: 5, inaccuracy: 10, mistake: 20 } as const;
/** An inaccuracy this costly still counts as a turning point. */
export const TURNING_POINT_LOSS = 8;

/* ---------- engine ---------- */
export const ENGINE_URL = '/engine/stockfish-19-lite-single.js';
export const DEPTH_OPTIONS = [10, 12, 14, 16] as const;
/** Depth 12 missed most real mistakes on the lite network; 16 agrees far better with a full depth-20 check. */
export const DEFAULT_DEPTH = 16;
export const LIVE_DEPTH = 14;
export const LIVE_LINES = 3;
export const HABITS_DEPTH = 10;
/** "Re-analyse deeper" choices. */
export const DEEP_DEPTHS = [20, 24] as const;
/** Every depth a saved analysis can have, shallow to deep. */
export const CACHE_DEPTHS = [10, 12, 14, 16, 20, 24] as const;

/* ---------- paging and limits ---------- */
export const PAGE_SIZE = 40;
export const TOP_GAMES_PAGE = 20;
export const LEADERBOARD_PAGE = 12;
export const SAVED_GAMES_MAX = 60;
export const SAVED_GAMES_SHOWN = 3;
export const RECENT_PLAYERS_MAX = 6;
export const LICHESS_MAX_GAMES = { ranged: 600, allTime: 1000 } as const;
export const HABIT_COUNTS = [20, 30, 50] as const;
export const HABIT_MIN_GAMES = 5;
export const TREE_PLIES = 24;
export const EXPLORER_PLIES = 30;
export const COMPARE_DAYS = 90;
export const COMPARE_SAMPLE = 10;
export const PRACTICE_REVERT_MS = 900;
export const PLAY_INTERVAL_MS = 1200;

/* ---------- labels ---------- */
export const SITE_NAMES: Record<Platform, string> = { chesscom: 'Chess.com', lichess: 'Lichess' };

export const PERIODS: Record<Period, { days: number; label: string; previous: string; button: string }> = {
  '7': { days: 7, label: 'last 7 days', previous: 'previous 7 days', button: '7D' },
  '30': { days: 30, label: 'last 30 days', previous: 'previous 30 days', button: '30D' },
  '90': { days: 90, label: 'last 90 days', previous: 'previous 90 days', button: '90D' },
  all: { days: 0, label: 'all time', previous: '', button: 'All Time' },
};
export const PERIOD_ORDER: Period[] = ['7', '30', '90', 'all'];
export const DEFAULT_PERIOD: Period = '30';

export const END_REASONS: Record<EndReason, string> = {
  win: 'Win',
  checkmated: 'Checkmate',
  resigned: 'Resignation',
  timeout: 'On time',
  abandoned: 'Abandoned',
  agreed: 'Agreement',
  repetition: 'Repetition',
  stalemate: 'Stalemate',
  insufficient: 'Insufficient material',
  '50move': '50-move rule',
  timevsinsufficient: 'Time vs insufficient material',
  aborted: 'Aborted',
  unknown: 'Unfinished',
  kingofthehill: 'King of the hill',
  threecheck: 'Three-check',
  bughousepartnerlose: 'Partner lost',
};

export const DRAW_REASONS: ReadonlySet<string> = new Set(['agreed', 'repetition', 'stalemate', 'insufficient', '50move', 'timevsinsufficient', 'unknown']);

export const CLASSIFICATIONS: Record<Classification, { label: string; symbol: string; short: string; verb: string }> = {
  book: { label: 'Book', symbol: 'Bk', short: 'Book', verb: 'is a book move' },
  best: { label: 'Best', symbol: '★', short: 'Best', verb: 'is the best move' },
  excellent: { label: 'Excellent', symbol: '!', short: 'Excellent', verb: 'is excellent' },
  good: { label: 'Good', symbol: '✓', short: 'Good', verb: 'is a good move' },
  inaccuracy: { label: 'Inaccuracy', symbol: '?!', short: 'Inacc.', verb: 'is an inaccuracy' },
  mistake: { label: 'Mistake', symbol: '?', short: 'Mistake', verb: 'is a mistake' },
  blunder: { label: 'Blunder', symbol: '??', short: 'Blunder', verb: 'is a blunder' },
  forced: { label: 'Forced', symbol: '□', short: 'Forced', verb: 'was forced' },
};
export const CLASSIFICATION_ORDER = Object.keys(CLASSIFICATIONS) as Classification[];
/** Ratings that are highlighted as problems in the move list and tables. */
export const ERROR_CLASSES: Classification[] = ['inaccuracy', 'mistake', 'blunder'];
export const BAD_CLASSES: Classification[] = ['mistake', 'blunder'];

export const STORAGE_KEYS = {
  evalPrefix: 'cr:g:',
  saved: 'cr:saved',
  recent: 'cr:recent',
  period: 'cr:range',
  lichessToken: 'cr:lichess',
  practice: 'cr:practice',
  engineSpeed: 'cr:speed',
  habitCount: 'cr:hcount',
  habitSpeed: 'cr:hspeed',
  habitPrefix: 'cr:habits:',
} as const;

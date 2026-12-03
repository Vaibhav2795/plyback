// Time per move in a broadcast game, from its [%clk] tags and TimeControl header. Broadcasts
// write time controls loosely: "5400+30" (seconds), "90+30" (minutes), or FIDE text such as
// "120'/40m + 30'/end, 30/move from move 41".

export const LONG_THINK_S = 10 * 60;
export const TIME_TROUBLE_S = 5 * 60;

export interface TimeControlInfo {
  /** Starting time in seconds, when it can be read. */
  base: number | null;
  /** Seconds added per move. */
  increment: number;
  /** Moves before the first time control ("40" in 40 moves in 90 min), if any. */
  period: number | null;
}

/**
 * Reads a TimeControl header, or an event's time control as written ("40 moves in 90 min f.b.
 * 30 minutes with 30 seconds added per move", "60 min + 30 sec / move"). `firstClock` (seconds)
 * tells minutes from seconds in "90+30".
 */
export function readTimeControl(header: string | null | undefined, firstClock?: number): TimeControlInfo {
  const text = (header ?? '').trim();
  const period = Number(text.match(/(\d+)\s*moves?\b/i)?.[1] ?? text.match(/\/\s*(\d+)\s*m\b/i)?.[1]) || null;
  const plain = text.match(/^(\d+)\s*\+\s*(\d+)$/);
  if (plain) {
    let base = Number(plain[1]);
    // "90+30" from a broadcast means 90 minutes: no clock starts above its base.
    if (firstClock != null && firstClock > base + Number(plain[2])) base *= 60;
    return { base, increment: Number(plain[2]), period };
  }
  // The first time given in minutes: "90'", "90 min", "90 minutes", "in 90 min".
  const minutes = Number(text.match(/(\d+)\s*(?:'(?!')|min)/i)?.[1]);
  // Seconds per move: "30/move", "30 sec/move", "30 seconds added per move", "+ 30 sec", "30''".
  const perMove = Number(
    text.match(/(\d+)\s*(?:s|sec|secs|seconds?)?\s*(?:added\s*)?(?:\/|per|a)\s*move/i)?.[1] ??
      text.match(/\+\s*(\d+)\s*(?:s|sec|secs|seconds?|'')(?!\w)/i)?.[1],
  );
  return { base: minutes ? minutes * 60 : null, increment: perMove || 0, period };
}

export interface MoveTime {
  /** Seconds left on the mover's clock after the move. */
  left: number | null;
  /** Seconds spent on the move, when it can be worked out. */
  spent: number | null;
  /** Over 10 minutes on one move. */
  longThink: boolean;
  /** Under 5 minutes left with moves still to make (before the time control, or to the end). */
  trouble: boolean;
}

/**
 * The clock each side starts with. Usually the base, but some boards also give the increment
 * before the first move: a 90+30 game whose first clocks read 1:30:59 and 1:30:56 started at
 * 1:30:30 (no first move can end above base + increment otherwise).
 */
export function startingClock(clocks: (number | undefined)[], control: TimeControlInfo): number | null {
  if (control.base == null) return null;
  const first = [clocks[0], clocks[1]].filter((c): c is number => c != null);
  return first.some((c) => c > control.base! + control.increment) ? control.base + control.increment : control.base;
}

/**
 * Time left and spent for each move. `clocks[i]` is the mover's clock after move i (seconds).
 * A move after which time was added for a new period, where the spend can't be told, gets null.
 */
export function moveTimes(clocks: (number | undefined)[], control: TimeControlInfo, finished: boolean): MoveTime[] {
  const start = startingClock(clocks, control);
  return clocks.map((left, i) => {
    if (left == null) return { left: null, spent: null, longThink: false, trouble: false };
    // Each side's first move is timed from the starting clock; the increment is added after every
    // move, the first included.
    const before = i >= 2 ? clocks[i - 2] : start;
    const raw = before != null ? before - left + control.increment : null;
    const spent = raw != null && raw >= 0 ? raw : null;
    const moveNumber = Math.floor(i / 2) + 1;
    // On the move that reaches the time control, time is about to be added; after it (usually
    // sudden death) every move but a finished game's last ones still has moves to go.
    const movesToGo = control.period === moveNumber ? false : control.period && moveNumber < control.period ? true : !(finished && i >= clocks.length - 2);
    return { left, spent, longThink: spent != null && spent > LONG_THINK_S, trouble: left < TIME_TROUBLE_S && movesToGo };
  });
}

/** "12s", "23m", "1h05". */
export function formatSpent(seconds: number): string {
  if (seconds < 60) return `${Math.round(seconds)}s`;
  if (seconds < 3600) return `${Math.round(seconds / 60)}m`;
  const hours = Math.floor(seconds / 3600);
  return `${hours}h${String(Math.round((seconds % 3600) / 60)).padStart(2, '0')}`;
}

/** The round's own measure of how long the side to move has been thinking, for one position. */
export interface ThinkSample {
  /** The position it is for (FEN without move counters), so it is never applied to a later move. */
  key: string;
  /** Seconds since the last move, as Lichess counted it when answering. */
  thinkTime: number;
  /** When that answer arrived (ms). */
  fetchedAt: number;
}

export interface RunningClock {
  /** Seconds left on the running clock, never below zero. */
  left: number;
  /** Seconds thinking on this move. */
  thinking: number;
  /** True when timed from when the move reached us, not from Lichess's think time. */
  approximate: boolean;
}

/**
 * The side to move's clock, running: its last [%clk] less the time thinking since. Exact from the
 * round's thinkTime for this position when there is one, else from when the move reached us.
 * Increments and time added at a control are already in the [%clk], so none are added here.
 */
export function runningClock(lastClock: number, sample: ThinkSample | null, receivedAt: number, now: number): RunningClock {
  const thinking = Math.max(0, sample ? sample.thinkTime + (now - sample.fetchedAt) / 1000 : (now - receivedAt) / 1000);
  return { left: Math.max(0, lastClock - thinking), thinking, approximate: !sample };
}

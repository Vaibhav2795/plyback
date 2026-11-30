// Second half of the habits report: turn the collected moments into ranked habits.
import { meanAccuracy } from '@/lib/analysis/accuracy';
import type { Tactic } from '@/lib/analysis/tactics';
import { percent } from '@/lib/format';
import type { AnalysedGame, Habit, HabitInstance, HabitsReport, Phase, StoredReport } from '@/types';
import { collectSignals, TACTIC_WORDS, type HabitSignals } from './habitSignals';

const TIPS: Record<'hang' | Tactic['id'], string> = {
  hang: 'Before you move, list every capture your opponent will have afterwards.',
  fork: 'Watch for squares that hit two of your pieces at once, especially next to your king.',
  pin: 'Avoid lining a piece up in front of your king or queen, and break pins early.',
  skewer: 'Keep your king and queen off the same open line as your other pieces.',
  discovered: 'Look behind the piece that is about to move: what line does it open?',
  discoveredcheck: 'When a line to the king is blocked by one piece, check what happens if it moves.',
  backrank: 'Give your king an escape square before your rooks leave the back rank.',
  backthreat: 'Give your king an escape square before your rooks leave the back rank.',
  defender: 'Ask which piece is holding your position together, and whether it can be captured.',
  doublecheck: 'Two pieces aimed at a king are dangerous: deal with one early.',
  smothered: 'Do not box your king in with its own pieces while a knight is nearby.',
};

/** The worst instance from each game first, so the examples show different games. */
function pickExamples(list: HabitInstance[]): HabitInstance[] {
  const sorted = [...list].sort((a, b) => b.loss - a.loss);
  const first = sorted.filter((e, i) => sorted.findIndex((o) => o.game === e.game) === i);
  return [...first, ...sorted.filter((e) => !first.includes(e))].slice(0, 3);
}

const gamesIn = (list: HabitInstance[]) => new Set(list.map((e) => e.game)).size;

class ReportBuilder {
  readonly habits: Habit[] = [];
  constructor(private readonly total: number) {}

  often = (list: HabitInstance[]) => (gamesIn(list) / this.total >= 0.4 ? 'often' : 'sometimes');

  /** `impact` is the winning chance given away per game analysed; cards are sorted by it. */
  push(id: string, list: HabitInstance[], title: string, tip: string, options: { cost?: number | null; impact?: number; extra?: string } = {}) {
    const average = list.length ? list.reduce((sum, e) => sum + e.loss, 0) / list.length : 0;
    const cost = options.cost === undefined ? average : options.cost;
    this.habits.push({
      id,
      title,
      tip,
      cost,
      extra: options.extra ?? '',
      count: list.length,
      games: gamesIn(list),
      impact: options.impact ?? ((cost ?? 0) * list.length) / this.total,
      examples: pickExamples(list),
    });
  }
}

function thrownGames(report: ReportBuilder, signals: HabitSignals) {
  const thrown = signals.bags.get('thrown') ?? [];
  const { winning, winningLost, winningDrawn } = signals;
  if (winning < 3 || thrown.length < 2 || thrown.length / winning < 0.2) return;
  report.push(
    'thrown',
    thrown,
    winningLost / winning >= 0.15 ? `You lose ${percent(winningLost, winning)}% of games from winning positions` : 'You let winning positions slip',
    'Once ahead, trade pieces, keep your king safe and check every threat before moving.',
    { extra: `${winningLost} lost and ${winningDrawn} drawn out of ${winning} winning positions` },
  );
}

function hangingHabits(report: ReportBuilder, signals: HabitSignals) {
  const late = signals.bags.get('hangLate') ?? [];
  const early = signals.bags.get('hangEarly') ?? [];
  const lateRate = signals.lateMoves ? late.length / signals.lateMoves : 0;
  const earlyRate = signals.earlyMoves ? early.length / signals.earlyMoves : 0;
  const lateStands = late.length >= 3 && lateRate > earlyRate * 1.3;
  if (lateStands)
    report.push(
      'hangLate',
      late,
      `You ${report.often(late)} hang pieces after move 25`,
      'Late in the game, stop and check what can be captured before every move.',
    );
  const rest = lateStands ? early : [...early, ...late];
  if (rest.length >= 3) report.push('hang', rest, `You ${report.often(rest)} leave pieces unprotected${lateStands ? ' before move 25' : ''}`, TIPS.hang);
}

function tacticHabits(report: ReportBuilder, signals: HabitSignals) {
  for (const [id, list] of signals.bags) {
    const [kind, what] = id.split(':');
    if (!what || list.length < 2) continue;
    const tactic = what.endsWith('forks') ? 'fork' : (Object.keys(TACTIC_WORDS) as Tactic['id'][]).find((k) => TACTIC_WORDS[k] === what);
    if (kind === 'missed')
      report.push(id, list, `You ${report.often(list)} miss ${what}`, `Look for checks, captures and threats first, and practise puzzles on ${what}.`);
    else report.push(id, list, `You ${report.often(list)} walk into ${what}`, TIPS[tactic ?? 'hang']);
  }
}

function clockHabits(report: ReportBuilder, signals: HabitSignals, total: number) {
  const mate = signals.bags.get('missedMate') ?? [];
  if (mate.length >= 2)
    report.push(
      'missedMate',
      mate,
      `You ${report.often(mate)} miss forced checkmates`,
      'When the enemy king is exposed, calculate every check before anything else.',
    );
  const slow = signals.bags.get('slowOpening') ?? [];
  if (signals.timedGames >= 4 && slow.length >= 2 && slow.length / signals.timedGames >= 0.3) {
    const share = Math.round((signals.openingTimeShare / signals.timedGames) * 100);
    // Time is not winning chances, so no cost is claimed; a small weight places it in the list.
    report.push(
      'slowOpening',
      slow,
      'You spend too long in the opening',
      'Learn your main lines so the first moves take seconds, and save the time for later.',
      { cost: null, impact: (slow.length / total) * 8, extra: `${share}% of your clock goes on the first 10 moves` },
    );
  }
  const trouble = signals.bags.get('timeTrouble') ?? [];
  if (trouble.length >= 3)
    report.push(
      'timeTrouble',
      trouble,
      `You ${report.often(trouble)} blunder in time trouble`,
      'Keep a reserve: aim to have a fifth of your clock left at move 30.',
    );
  const rushed = signals.bags.get('rushed') ?? [];
  if (rushed.length >= 4)
    report.push(
      'rushed',
      rushed,
      `You ${report.often(rushed)} move too fast at key moments`,
      'When the position is tense, take a few extra seconds to check your opponent’s reply.',
    );
}

function openingHabits(report: ReportBuilder, signals: HabitSignals) {
  for (const o of signals.openings.values()) {
    if (o.games < 3 || o.trouble < 2 || o.trouble / o.games < 0.4) continue;
    report.push(
      `opening:${o.name}:${o.side}`,
      o.examples,
      `The ${o.name} often goes wrong for you as ${o.side === 'w' ? 'White' : 'Black'}`,
      'Replay these openings, find where they first turned, and learn one better plan.',
      { extra: `clearly worse by move 12 in ${o.trouble} of ${o.games} games` },
    );
  }
}

/** Recurring problems across analysed games, ranked by how much they cost. */
export function analyseHabits(games: AnalysedGame[]): HabitsReport {
  const signals = collectSignals(games);
  const report = new ReportBuilder(games.length);
  thrownGames(report, signals);
  hangingHabits(report, signals);
  tacticHabits(report, signals);
  clockHabits(report, signals, games.length);
  openingHabits(report, signals);
  const phases = (Object.keys(signals.phases) as Phase[]).map((name) => {
    const p = signals.phases[name];
    return { name, accuracy: meanAccuracy(p.accuracies), errorRate: p.moves ? (p.errors / p.moves) * 100 : 0, moves: p.moves };
  });
  const accuracies = signals.gameAccuracies;
  return {
    games: games.length,
    accuracy: accuracies.length ? accuracies.reduce((sum, v) => sum + v, 0) / accuracies.length : null,
    winning: signals.winning,
    winningWon: signals.winning - signals.winningLost - signals.winningDrawn,
    phases,
    habits: report.habits.sort((a, b) => b.impact - a.impact),
  };
}

/** The saved form of a report: enough to draw the cards and reopen each example later. */
export function toStoredReport(games: AnalysedGame[], partialOf?: number): StoredReport {
  const report = analyseHabits(games);
  const gamesById: StoredReport['gamesById'] = {};
  const habits = report.habits.slice(0, 8).map((habit) => ({
    ...habit,
    examples: habit.examples.map((e) => {
      const game = games[e.game];
      const { record } = game;
      gamesById[record.url] = { g: record.source, user: record.username };
      return {
        url: record.url,
        ply: e.ply,
        note: e.note ?? '',
        fen: game.fens[e.ply],
        san: game.moves[e.ply]?.san ?? '',
        opp: record.opponent,
        flip: game.side === 'b',
      };
    }),
  }));
  const ends = games.map((g) => g.record.endedAt);
  return { ...report, habits, gamesById, from: Math.min(...ends), to: Math.max(...ends), at: Date.now(), ...(partialOf ? { partialOf } : {}) };
}

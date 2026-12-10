'use client';

// The pieces of the broadcast game page, shared by the desktop layout and the phone's
// "Game details" sheet.
import Link from 'next/link';
import { Fragment, useEffect, useRef, useState, type PointerEvent } from 'react';
import { cx } from '@/components/ui/cx';
import { InfoTip } from '@/components/ui/InfoTip';
import { ClassBadge, PlayerTitle } from '@/components/ui/Labels';
import { MiniBoard } from '@/components/ui/MiniBoard';
import text from '@/components/ui/text.module.css';
import { useResizeObserver } from '@/hooks/useResizeObserver';
import { formatEval, winPercent } from '@/lib/analysis/winPercent';
import { formatClock } from '@/lib/chess/clock';
import { moveNumber } from '@/lib/chess/moves';
import { chess960Number } from '@/lib/chess/variant';
import { feedOutcome, type Feed } from '@/lib/live/feed';
import { CardResult, resultLine } from '../GameResult';
import { shortName } from '@/lib/chess/termination';
import { gameLabel, type TheoryEntry } from '@/lib/live/theory';
import { formatSpent, type MoveTime } from '@/lib/live/timing';
import type { MasterGame } from '@/lib/api/explorer';
import type { EngineEval, ReviewedMove, Side } from '@/types';
import type { RoundBoard, RoundPlayer, Standing } from './roundStore';
import { MIN_RATED_MOVES, PHASES, type BookRun, type PlayerDetails, type SideAccuracy } from './useBroadcastGame';
import styles from './Broadcast.module.css';

const number = new Intl.NumberFormat('en');
const surname = (name: string) => name.split(',')[0].trim();

function GameLink({ game }: { game: MasterGame }) {
  return (
    <a href={`https://lichess.org/${game.id}`} target="_blank" rel="noopener noreferrer">
      {gameLabel(game)}
    </a>
  );
}

const gamesText = (n: number) => `${number.format(n)} master ${n === 1 ? 'game' : 'games'}`;

/**
 * One line for the coaching card: where the move stands in theory. A move in the database that
 * the engine rejects (rated a mistake or worse, so not Book) is shown as context only.
 */
export function theoryShort(
  entry: TheoryEntry | undefined,
  rating?: ReviewedMove | null,
): { kind: 'theory' | 'novelty' | 'rare' | 'out'; text: string } | null {
  if (!entry) return null;
  if (entry.status === 'theory')
    return rating && rating.classification !== 'book' && rating.classification !== 'forced'
      ? { kind: 'out', text: `Played in ${gamesText(entry.games)}` }
      : { kind: 'theory', text: `Book · played in ${gamesText(entry.games)}` };
  if (entry.status === 'novelty') return { kind: 'novelty', text: 'First time this move appears in the master database' };
  if (entry.status === 'rare')
    return { kind: 'rare', text: entry.games != null ? `Rare move · played in only ${gamesText(entry.games)}` : 'Rare move in master games' };
  if (entry.status === 'out') return { kind: 'out', text: 'Out of book' };
  return null;
}

/** The tag on the move that leaves book. */
export function LeftBookTag({ entry }: { entry: TheoryEntry | undefined }) {
  if (entry?.status === 'novelty') return <span className={styles.noveltyTag}>Novelty</span>;
  if (entry?.status === 'rare') return <span className={cx(styles.noveltyTag, styles.outOfBookTag)}>Out of book</span>;
  return null;
}

export function TheoryLineNote({ entry, rating }: { entry: TheoryEntry | undefined; rating?: ReviewedMove | null }) {
  const short = theoryShort(entry, rating);
  if (!short) return null;
  return (
    <p className={cx(styles.theoryNote, styles[short.kind])}>
      <LeftBookTag entry={entry} />
      {short.text}
    </p>
  );
}

interface OpeningProps {
  feed: Feed;
  entries: TheoryEntry[];
  /** The position shown: the move that led to it is described. */
  index: number;
  theoryPlies: number | null;
  unavailable: boolean;
  onSelect: (index: number) => void;
}

/** The opening history for the move on the board, against the Lichess Masters database. */
/** Chess960 / Freestyle: the starting position in place of opening theory (masters play standard chess). */
function StartPositionCard({ start }: { start: string | undefined }) {
  const n = start ? chess960Number(start) : null;
  return (
    <section className={cx(styles.opening, styles.startPosition)} aria-label="Starting position">
      {start && <MiniBoard fen={start} className={styles.startBoard} />}
      <div>
        <h3 className={styles.sectionTitle}>Freestyle (Chess960){n != null && <span className={styles.openingName}>start position #{n}</span>}</h3>
        <p className={text.small}>The pieces start shuffled, so there is no opening theory or book moves; every move is rated by the engine.</p>
      </div>
    </section>
  );
}

export function OpeningCard({ feed, entries, index, theoryPlies, unavailable, onSelect }: OpeningProps) {
  if (feed.variant === 'chess960') return <StartPositionCard start={feed.fens[0]} />;
  const i = index - 1;
  const entry = entries[i];
  const move = feed.moves[i];
  const label = move ? `${moveNumber(i)}${move.san}` : '';
  // The opening named at this move, or the last one named before it (after theory ends too).
  const opening =
    entries
      .slice(0, i + 1)
      .reverse()
      .map((e) => (e.status === 'theory' || e.status === 'novelty' || e.status === 'rare' ? e.opening : null))
      .find(Boolean) ?? null;
  let body;
  if (!move) body = <p className={text.small}>Step to a move to see how often masters have played it.</p>;
  else if (!entry || entry.status === 'pending')
    body = <p className={text.small}>{unavailable ? 'The master database is not answering. Trying again in a minute…' : 'Checking the master database…'}</p>;
  else if (entry.status === 'theory')
    body = (
      <>
        <p className={styles.theoryStat}>
          <b>{label}</b> · Played {number.format(entry.games)} {entry.games === 1 ? 'time' : 'times'} in master games · White scores {entry.whiteScore}%
        </p>
        {entry.complete ? (
          <ul className={styles.games}>
            {entry.first && (
              <li>
                First: <GameLink game={entry.first} />
              </li>
            )}
            {entry.latest && entry.latest.id !== entry.first?.id && (
              <li>
                Latest: <GameLink game={entry.latest} />
              </li>
            )}
          </ul>
        ) : (
          <ul className={styles.games}>
            {entry.top && (
              <li>
                Top game: <GameLink game={entry.top} />
              </li>
            )}
            {entry.latest && entry.latest.id !== entry.top?.id && (
              <li>
                Latest top game: <GameLink game={entry.latest} />
              </li>
            )}
          </ul>
        )}
      </>
    );
  else if (entry.status === 'novelty')
    body = (
      <>
        <p className={styles.theoryStat}>
          <span className={styles.noveltyTag}>Novelty</span>
          <b>{label}</b> · First time this move appears in the master database.
        </p>
        {entry.instead && (
          <p className={text.small}>
            Most played instead: <b>{entry.instead.san}</b> ({number.format(entry.instead.games)} {entry.instead.games === 1 ? 'game' : 'games'})
          </p>
        )}
      </>
    );
  else if (entry.status === 'rare')
    body = (
      <>
        <p className={styles.theoryStat}>
          <span className={cx(styles.noveltyTag, styles.outOfBookTag)}>Out of book</span>
          <b>{label}</b> · {entry.games != null ? `A rare move: played in only ${gamesText(entry.games)}.` : 'A rare move in master games.'}
        </p>
        {entry.instead && (
          <p className={text.small}>
            Most played instead: <b>{entry.instead.san}</b> ({number.format(entry.instead.games)} {entry.instead.games === 1 ? 'game' : 'games'})
          </p>
        )}
      </>
    );
  else
    body = (
      <p className={text.small}>
        <b className={styles.outLabel}>Out of book.</b>{' '}
        {theoryPlies != null && feed.moves[theoryPlies] && (
          <>
            The game left opening theory with{' '}
            <button type="button" className={styles.inlineLink} onClick={() => onSelect(theoryPlies + 1)}>
              {moveNumber(theoryPlies)}
              {feed.moves[theoryPlies].san}
            </button>
            .
          </>
        )}
      </p>
    );
  return (
    <section className={styles.opening} aria-label="Opening history">
      <h3 className={styles.sectionTitle}>
        Opening history
        {opening && (
          <span className={styles.openingName}>
            {opening.eco && <span className={styles.eco}>{opening.eco}</span>}
            {opening.name}
          </span>
        )}
      </h3>
      {body}
    </section>
  );
}

interface MovesProps {
  feed: Feed;
  rated: (ReviewedMove | null)[];
  times: MoveTime[];
  /** The game against the masters database, for the tag on the move that leaves book. */
  entries?: TheoryEntry[];
  /** Where the book run ends, for the divider after it. */
  bookRun?: BookRun;
  index: number;
  onSelect: (index: number) => void;
  className?: string;
}

/** "Book until move 9 · Pirc Defence: Austrian Attack". */
export const bookDividerText = (run: BookRun) => `Book until move ${Math.floor(run.last / 2) + 1}${run.opening ? ` · ${run.opening}` : ''}`;

/**
 * The moves with their ratings and, for each, time spent and time left. Book moves are muted with
 * no badge; a divider follows the last one once the game has left book.
 */
export function TimedMoves({ feed, rated, times, entries = [], bookRun, index, onSelect, className }: MovesProps) {
  const list = useRef<HTMLOListElement>(null);
  const ratedCount = rated.filter(Boolean).length;
  useEffect(() => {
    const box = list.current;
    const current = box?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!box || !current) return;
    const top = current.offsetTop;
    if (top < box.scrollTop || top + current.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = top - box.clientHeight / 2;
    // Ratings arriving can make rows taller, so this runs again as they come in.
  }, [index, feed.moves.length, ratedCount]);
  const rows: number[] = [];
  for (let i = 0; i < feed.moves.length; i += 2) rows.push(i);
  // After the row with the last book move, once a later move has been played.
  const divider = bookRun && bookRun.last >= 0 && feed.moves.length > bookRun.last + 1 ? bookRun.last - (bookRun.last % 2) : -1;
  const cell = (i: number) => {
    const move = feed.moves[i];
    if (!move) return <span />;
    const rating = rated[i];
    const time = times[i];
    const spent = time?.spent != null ? formatSpent(time.spent) : '';
    const left = time?.left != null ? formatClock(time.left) : '';
    const book = rating?.classification === 'book';
    const entry = entries[i];
    const leftBook = entry?.status === 'novelty' ? 'novelty' : entry?.status === 'rare' ? 'out of book' : '';
    const timeParts = time ? timeWords(time) : [];
    const label = [book && 'book', leftBook, ...timeParts].filter(Boolean).join(', ');
    return (
      <button
        type="button"
        className={cx(styles.move, book && styles.bookMove)}
        aria-current={index === i + 1}
        onClick={() => onSelect(i + 1)}
        aria-label={`${move.san}${label ? `, ${label}` : ''}`}
      >
        <span className={styles.san}>
          {move.san}
          {rating && !book && !['good', 'excellent'].includes(rating.classification) && <ClassBadge kind={rating.classification} flat />}
          <LeftBookTag entry={entry} />
        </span>
        {(spent || left) && (
          <span className={styles.time} aria-hidden="true" title={capitalise(timeParts.join(' · '))}>
            <span className={cx(time.longThink && styles.longThink)}>{spent}</span>
            <span className={cx(time.trouble && styles.trouble)}>{left}</span>
          </span>
        )}
      </button>
    );
  };
  return (
    <ol className={cx(styles.moves, className)} ref={list} aria-label="Moves with time spent and time left">
      {rows.map((i) => (
        <Fragment key={i}>
          <li>
            <span className={styles.number}>{i / 2 + 1}.</span>
            {cell(i)}
            {cell(i + 1)}
          </li>
          {divider === i && (
            <li className={styles.bookDivider} role="separator">
              <span>{bookDividerText(bookRun!)}</span>
            </li>
          )}
        </Fragment>
      ))}
      {feed.parseError && (
        <li className={styles.parseError} role="note">
          Couldn&apos;t read move {Math.floor(feed.parseError.ply / 2) + 1}
          {feed.parseError.ply % 2 ? '…' : '.'} {feed.parseError.san} from the broadcast.
        </li>
      )}
    </ol>
  );
}

/** "8 min", "12 s", "1 h 05 min": a spend in words. */
export function spentWords(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const s = total % 60;
  const m = Math.floor(total / 60) % 60;
  const h = Math.floor(total / 3600);
  // Read aloud, so no zero seconds: "8 min", "8 min 10 s", "1 h 5 min 12 s".
  return [h && `${h} h`, (h || m) && `${m} min`, (s || !total || !(h || m)) && `${s} s`].filter(Boolean).join(' ');
}

/** A move's times in words: "spent 8 min 10 s", "1:15:30 left on the clock", "long think", "time trouble". */
export function timeWords(time: MoveTime): string[] {
  return [
    time.spent != null && `spent ${spentWords(time.spent)}`,
    time.left != null && `${formatClock(time.left)} left on the clock`,
    time.longThink && 'long think',
    time.trouble && 'time trouble',
  ].filter((part): part is string => !!part);
}

const capitalise = (line: string) => line.charAt(0).toUpperCase() + line.slice(1);

/** The key under the moves: what the two times are, and the two colours. */
export function TimeLegend() {
  return (
    <ul className={styles.legend} aria-label="Key to the move times">
      <li>Under each move: time spent · clock left</li>
      <li>
        <span className={cx(styles.swatch, styles.longThink)} aria-hidden="true" />
        Long think (10m+)
      </li>
      <li>
        <span className={cx(styles.swatch, styles.trouble)} aria-hidden="true" />
        Time trouble (under 5m left)
      </li>
    </ul>
  );
}

const CURRENT = '#6366f1';

/** The graph's range: ±5 pawns, drawn on the win% scale (as on lichess) so small edges show. */
const GRAPH_CP = 500;
const LOW = winPercent(-GRAPH_CP);
const HIGH = winPercent(GRAPH_CP);
/** Where an evaluation sits, from 0 (Black winning) to 1 (White winning). */
export const graphLevel = (cp: number) => (winPercent(Math.max(-GRAPH_CP, Math.min(GRAPH_CP, cp))) - LOW) / (HIGH - LOW);

/** Runs of positions with no value yet, as [first, last] index pairs. */
export function missingRuns(values: (unknown | undefined)[]): [number, number][] {
  const runs: [number, number][] = [];
  values.forEach((value, i) => {
    if (value) return;
    const run = runs.at(-1);
    if (run && run[1] === i - 1) run[1] = i;
    else runs.push([i, i]);
  });
  return runs;
}

const TOUCH_LABEL_MS = 1500;

/**
 * White's chances over the game so far; click or tap to jump. Every position with a value is
 * drawn as soon as it has one (a quick estimate first, the full one later); those without one sit
 * on a dashed level line. The white area is White's advantage. New moves extend it at the right.
 */
export function LiveEvalGraph({
  evals,
  rated,
  moves,
  index,
  onSelect,
}: {
  evals: (EngineEval | undefined)[];
  rated: (ReviewedMove | null)[];
  moves: { san: string }[];
  index: number;
  onSelect: (index: number) => void;
}) {
  const [ref, { width, height }] = useResizeObserver<SVGSVGElement>();
  const [hover, setHover] = useState<number | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(hideTimer.current), []);
  const last = evals.length - 1;
  const plies = Math.max(1, last);
  const x = (i: number) => (i / plies) * width;
  const mid = height / 2;
  const y = (e: EngineEval | undefined) => (e ? height - graphLevel(e.cp) * height : mid);
  const plyAt = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    return Math.max(0, Math.min(last, Math.round(((event.clientX - box.left) / box.width) * plies)));
  };
  const show = (event: PointerEvent<SVGSVGElement>) => {
    clearTimeout(hideTimer.current);
    setHover(plyAt(event));
  };
  const line = evals.map((e, i) => `${x(i).toFixed(1)} ${y(e).toFixed(1)}`);
  const area = last >= 1 ? `M0 ${height} L${line.join(' L')} L${x(last).toFixed(1)} ${height}Z` : '';
  // A lone missing position still gets a short dash.
  const step = width / plies;
  const gaps = missingRuns(evals).map(([a, b]) => [Math.max(0, x(a) - (a === b ? step / 3 : 0)), Math.min(width, x(b) + (a === b ? step / 3 : 0))]);
  const hovered = hover != null && hover <= last ? hover : null;
  const label =
    hovered == null
      ? ''
      : hovered === 0
        ? `Start ${formatEval(evals[0])}`.trim()
        : `${moveNumber(hovered - 1)}${moves[hovered - 1]?.san ?? ''} ${formatEval(evals[hovered]) || '…'}`;
  // At the pointer, kept inside the graph.
  const half = label.length * 3.3 + 6;
  const labelX = hovered == null ? 0 : Math.min(Math.max(x(hovered), half), width - half);
  const labelY = hovered == null ? 0 : Math.min(Math.max(y(evals[hovered]) - 8, 13), height - 4);
  return (
    <section className={styles.graphBox} aria-label="Evaluation graph">
      <svg
        ref={ref}
        className={styles.graph}
        role="img"
        aria-label="Evaluation over the game so far. Click to jump to a move."
        onClick={(event) => onSelect(plyAt(event as unknown as PointerEvent<SVGSVGElement>))}
        onPointerMove={(event) => event.pointerType === 'mouse' && show(event)}
        onPointerDown={show}
        onPointerUp={(event) => {
          if (event.pointerType !== 'mouse') hideTimer.current = setTimeout(() => setHover(null), TOUCH_LABEL_MS);
        }}
        onPointerLeave={(event) => event.pointerType === 'mouse' && setHover(null)}
        onPointerCancel={() => setHover(null)}
      >
        {width > 0 && (
          <>
            <rect width={width} height={height} fill="#403d39" />
            {area && <path d={area} fill="#f3f3f3" />}
            <line x1="0" x2={width} y1={mid} y2={mid} stroke="#999" strokeDasharray="3 3" opacity=".6" />
            {gaps.map(([from, to]) => (
              <line key={from} x1={from} x2={to} y1={mid} y2={mid} stroke="#b8b8b8" strokeWidth="2" strokeDasharray="4 3" />
            ))}
            <line x1={x(index)} x2={x(index)} y1="0" y2={height} stroke={CURRENT} strokeWidth="2" />
            {rated.map((move, i) =>
              move && (move.classification === 'mistake' || move.classification === 'blunder') && evals[i + 1] ? (
                <circle key={i} cx={x(i + 1)} cy={y(evals[i + 1])} r="4" fill={`var(--${move.classification})`} stroke="#fff" strokeWidth="1.5" />
              ) : null,
            )}
            {hovered != null && (
              <>
                <line x1={x(hovered)} x2={x(hovered)} y1="0" y2={height} stroke="#888" />
                <text
                  x={labelX}
                  y={labelY}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fill="#fff"
                  stroke="#111"
                  strokeWidth="3"
                  paintOrder="stroke"
                  pointerEvents="none"
                >
                  {label}
                </text>
              </>
            )}
          </>
        )}
      </svg>
    </section>
  );
}

/** The phases where at least one player has enough rated moves for an accuracy. */
export const ratedPhases = (accuracy: SideAccuracy[]) => PHASES.filter((phase) => accuracy.some((row) => row.phases[phase] != null));

/**
 * Why a player has no accuracy yet: every move so far is opening theory, or how many of the
 * MIN_RATED_MOVES they have. Without a count (a phase cell), just "Not enough moves yet".
 */
export function notEnoughText(count?: number, inBook = false): string {
  if (count == null) return 'Not enough moves yet';
  if (count === 0 && inBook) return 'All moves so far are opening theory';
  return `Not enough moves yet · ${count} of ${MIN_RATED_MOVES} rated`;
}

function NotEnough({ count, inBook }: { count?: number; inBook?: boolean }) {
  return <span className={styles.notEnough}>{notEnoughText(count, inBook)}</span>;
}

/** Accuracy per player, overall and by phase, from the moves rated so far. */
export function AccuracyCard({
  accuracy,
  players,
  ratedCount,
  total,
  over,
  inBook = false,
}: {
  accuracy: SideAccuracy[];
  players: Record<Side, PlayerDetails>;
  ratedCount: number;
  total: number;
  over: boolean;
  /** Every move so far is opening theory. */
  inBook?: boolean;
}) {
  const soFar = !over || ratedCount < total;
  // A phase where neither player has enough rated moves has no column.
  const phases = ratedPhases(accuracy);
  const counted = accuracy.reduce((sum, row) => sum + row.count, 0);
  return (
    <section className={styles.section} aria-label="Accuracy">
      <h3 className={styles.sectionTitle}>
        Accuracy
        {soFar && <span className={styles.soFar}>so far</span>}
        <InfoTip label="About accuracy">
          Based on {counted} rated {counted === 1 ? 'move' : 'moves'}, worked out the way Lichess does: moves in sharp positions weigh more, and a few bad moves
          pull it down hard.
        </InfoTip>
      </h3>
      <table className={styles.accuracy}>
        <thead>
          <tr>
            <th scope="col">
              <span className={text.srOnly}>Player</span>
            </th>
            <th scope="col">Game</th>
            {phases.map((phase) => (
              <th scope="col" key={phase}>
                {phase}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {accuracy.map((row) => (
            <tr key={row.side}>
              <th scope="row">
                <span className={cx(styles.chip, row.side === 'w' ? styles.whiteChip : styles.blackChip)} aria-hidden="true" />
                {surname(players[row.side].name)}
              </th>
              {row.overall == null ? (
                <td colSpan={1 + phases.length} className={styles.notEnoughCell}>
                  <NotEnough count={row.count} inBook={inBook} />
                </td>
              ) : (
                <>
                  <td className={styles.big}>{row.overall.toFixed(1)}</td>
                  {phases.map((phase) => {
                    const value = row.phases[phase];
                    return <td key={phase}>{value == null ? <NotEnough /> : value.toFixed(1)}</td>;
                  })}
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

const FIDE_PROFILE = 'https://ratings.fide.com/profile/';

export function PlayerCard({ player, side }: { player: PlayerDetails; side: Side }) {
  return (
    <div className={styles.playerCard}>
      <span className={cx(styles.chip, side === 'w' ? styles.whiteChip : styles.blackChip)} aria-hidden="true" />
      <div>
        <p className={styles.playerName}>
          <PlayerTitle title={player.title} />
          {player.name}
        </p>
        <p className={text.small}>
          {[player.rating ? `FIDE ${player.rating}` : 'Unrated', player.fed].filter(Boolean).join(' · ')}
          {player.fideId ? (
            <>
              {' · '}
              <a href={`${FIDE_PROFILE}${player.fideId}`} target="_blank" rel="noopener noreferrer">
                FIDE profile ↗
              </a>
            </>
          ) : null}
        </p>
      </div>
    </div>
  );
}

export function PlayersCard({ players }: { players: Record<Side, PlayerDetails> }) {
  return (
    <section className={styles.section} aria-label="Players">
      <PlayerCard player={players.w} side="w" />
      <PlayerCard player={players.b} side="b" />
    </section>
  );
}

/** The round's boards as a grid of small boards with names and status; tap one to watch it. */
/** `row`: one sideways-scrolling row (desktop, under the cards) instead of a grid. */
interface BoardsProps {
  round: string;
  boards: RoundBoard[];
  current: string;
  title: string;
  /** Federations by player name, from the round's details. */
  players?: Record<string, RoundPlayer>;
  row?: boolean;
}

export function BoardsGrid({ round, boards, current, title, players = {}, row }: BoardsProps) {
  const list = useRef<HTMLOListElement>(null);
  // In a row, bring the current board into view (the row scrolls, not the page).
  useEffect(() => {
    const box = list.current;
    const item = box?.querySelector<HTMLElement>('[aria-current="page"]');
    if (row && box && item) box.scrollLeft = item.offsetLeft - box.clientWidth / 2 + item.clientWidth / 2;
  }, [row, current, boards.length]);
  return (
    <section className={cx(styles.section, row && styles.boardsRowBox)} aria-label="Boards in this round">
      <h3 className={styles.sectionTitle}>
        {title || 'This round'}
        <span className={styles.soFar}>
          {boards.length} {boards.length === 1 ? 'board' : 'boards'}
        </span>
      </h3>
      <ol className={cx(styles.boards, row && styles.boardsRow)} ref={list}>
        {boards.map((board) => {
          const last = board.feed.moves.at(-1);
          const outcome = feedOutcome(board.feed);
          const names = { w: board.feed.white.name, b: board.feed.black.name };
          const here = board.id === current;
          return (
            <li key={board.id}>
              <Link
                href={`/live/broadcast/${round}/${board.id}`}
                replace
                scroll={false}
                className={cx(styles.boardCard, here && styles.currentBoard)}
                aria-current={here ? 'page' : undefined}
                aria-label={`Board ${board.board || ''}: ${board.feed.white.name} vs ${board.feed.black.name}, ${outcome ? resultLine(outcome, names) : 'live'}`}
              >
                <span className={styles.boardNames}>
                  {[board.feed.white.name, board.feed.black.name].map((name, i) => (
                    <span key={i} className={styles.boardName} title={name}>
                      <span className={styles.boardSurname}>{surname(name)}</span>
                      {players[name]?.fed && <span className={styles.fedSmall}>{players[name].fed}</span>}
                    </span>
                  ))}
                </span>
                <MiniBoard fen={board.feed.fens.at(-1) ?? null} highlight={last ? [last.from, last.to] : undefined} className={styles.boardMini} />
                <span className={styles.boardStatus}>
                  {outcome ? (
                    <CardResult outcome={outcome} names={names} />
                  ) : (
                    <span className={styles.liveDot}>
                      <i aria-hidden="true" />
                      Live
                    </span>
                  )}
                  <span className={text.mute}>{board.board > 0 ? `B${board.board}` : ''}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** Standings folded to the top six (plus this game's players). */
const STANDINGS_TOP = 6;

/** Rows to show folded: the top six, then this game's players further down, with gaps marked. */
export function standingsRows(standings: Standing[], highlight: string[], top = STANDINGS_TOP): (Standing | 'gap')[] {
  const keep = standings.filter((row, i) => i < top || highlight.includes(row.name));
  const rows: (Standing | 'gap')[] = [];
  keep.forEach((row, i) => {
    const before = i ? standings.indexOf(keep[i - 1]) : -1;
    if (standings.indexOf(row) > before + 1) rows.push('gap');
    rows.push(row);
  });
  return rows;
}

/** One line each; a click or tap on a long name shows it in full. */
function StandingName({ row }: { row: Standing }) {
  const [open, setOpen] = useState(false);
  return (
    <th scope="row" title={row.name} className={cx(open && styles.nameOpen)} onClick={() => setOpen((o) => !o)}>
      <span className={styles.standingCell}>
        <span className={styles.standingName}>
          <PlayerTitle title={row.title} />
          {row.name}
        </span>
        {row.fed && <span className={styles.fed}>{row.fed}</span>}
      </span>
    </th>
  );
}

/**
 * How the details cards are laid out, from the number of standings rows (never the event's name):
 *   none  – no standings: Accuracy and Players side by side;
 *   row   – 1–4 rows (a match, a small final): Accuracy · Players · Standings in one row;
 *   split – 5 or more: Accuracy and Players stacked on the left, Standings on the right.
 */
export function cardsLayout(rows: number): 'none' | 'row' | 'split' {
  if (rows <= 0) return 'none';
  return rows <= 4 ? 'row' : 'split';
}

/** "5", "5½", "½". */
export const formatScore = (score: number) => {
  const whole = Math.floor(score);
  const half = score - whole >= 0.5;
  return half ? `${whole || ''}½` : String(whole);
};

/** A two-player match: leader first (by rank when level), and the games played. */
export function matchScore(standings: Standing[]): { first: Standing; second: Standing; played: number } | null {
  if (standings.length !== 2) return null;
  const [first, second] = [...standings].sort((a, b) => b.score - a.score || a.rank - b.rank);
  return { first, second, played: Math.max(first.played, second.played) };
}

/** A match side: the name, with the title and flag under it. */
function MatchSide({ row }: { row: Standing }) {
  return (
    <span className={styles.matchSide} title={row.name}>
      <span className={styles.matchName}>{shortName(row.name)}</span>
      {(row.title || row.fed) && (
        <span className={styles.matchMeta}>
          <PlayerTitle title={row.title} />
          {row.fed && <span className={styles.fed}>{row.fed}</span>}
        </span>
      )}
    </span>
  );
}

/** A two-player match as a score line: "Sindarov 5 – 3 Gukesh D", after N games. */
export function MatchScore({ standings }: { standings: Standing[] }) {
  const match = matchScore(standings);
  if (!match) return null;
  const { first, second, played } = match;
  return (
    <section className={styles.match} aria-label="Match score">
      <p className={styles.matchLine}>
        <MatchSide row={first} />
        <b className={styles.matchScore}>
          {formatScore(first.score)} – {formatScore(second.score)}
        </b>
        <MatchSide row={second} />
      </p>
      <p className={styles.matchPlayed}>
        after {played} {played === 1 ? 'game' : 'games'}
      </p>
    </section>
  );
}

export function StandingsTable({ standings, highlight }: { standings: Standing[] | null; highlight: string[] }) {
  const [all, setAll] = useState(false);
  if (!standings?.length) return null;
  if (standings.length === 2) return <MatchScore standings={standings} />;
  const folded = standingsRows(standings, highlight);
  const foldable = folded.length < standings.length;
  const rows = all || !foldable ? standings : folded;
  return (
    <section className={styles.section} aria-label="Standings">
      <table className={styles.standings}>
        <colgroup>
          <col className={styles.rankCol} />
          <col />
          <col className={styles.ratingCol} />
          <col className={styles.scoreCol} />
        </colgroup>
        <thead>
          <tr>
            <th scope="col">#</th>
            <th scope="col">Player</th>
            <th scope="col">Rating</th>
            <th scope="col">Score</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) =>
            row === 'gap' ? (
              <tr key={`gap-${i}`} className={styles.gapRow} aria-hidden="true">
                <td colSpan={4}>…</td>
              </tr>
            ) : (
              <tr key={`${row.rank}-${row.name}`} className={cx(highlight.includes(row.name) && styles.playing)}>
                <td>{row.rank}</td>
                <StandingName row={row} />
                <td>{row.rating ?? ''}</td>
                <td>
                  <b>{row.score}</b>
                  <span className={text.mute}>/{row.played}</span>
                </td>
              </tr>
            ),
          )}
        </tbody>
      </table>
      {foldable && (
        <button type="button" className={styles.inlineLink} onClick={() => setAll((a) => !a)} aria-expanded={all}>
          {all ? 'Show fewer' : `Show all (${standings.length})`}
        </button>
      )}
    </section>
  );
}

export function Credit({ url }: { url: string }) {
  return (
    <p className={cx(text.small, styles.creditLine)}>
      Live from{' '}
      <a href={url} target="_blank" rel="noopener noreferrer">
        Lichess Broadcasts
      </a>{' '}
      · Opening data:{' '}
      <a href="https://lichess.org/analysis#explorer" target="_blank" rel="noopener noreferrer">
        Lichess Masters database
      </a>
    </p>
  );
}

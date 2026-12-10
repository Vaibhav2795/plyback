'use client';

// One live game: the board with an eval bar, both clocks, and the moves rated by the engine as
// they come in. Follows the newest move until you step back; "Live" returns to it.
import { compressToEncodedURIComponent } from 'lz-string';
import Link from 'next/link';
import { Fragment, useEffect, useRef, useState } from 'react';
import { cx } from '@/components/ui/cx';
import { BOARD_IDLE_MS, useWakeLock } from '@/hooks/useWakeLock';
import { EmptyState } from '@/components/ui/EmptyState';
import { ClassBadge, PlayerTitle } from '@/components/ui/Labels';
import { MiniBoard } from '@/components/ui/MiniBoard';
import moveTable from '@/components/ui/MoveTable.module.css';
import { Spinner } from '@/components/ui/Spinner';
import text from '@/components/ui/text.module.css';
import { formatEval, winPercent } from '@/lib/analysis/winPercent';
import { lineToSan, moveNumber } from '@/lib/chess/moves';
import { CLASSIFICATIONS } from '@/lib/constants';
import type { Outcome } from '@/lib/chess/termination';
import { feedOutcome, feedPgn, plyOfFen, type Feed } from '@/lib/live/feed';
import type { LivePlayer } from '@/lib/live/types';
import type { EngineEval, ReviewedMove } from '@/types';
import { bookDividerText } from '../broadcast/parts';
import { lastBookMove } from '../broadcast/useBroadcastGame';
import { moveNumberOf, ResultBlock, ResultTag } from '../GameResult';
import { LiveClock } from '../LiveClock';
import { LIVE_DEPTH, useLiveEvals } from './useLiveEvals';
import type { FeedState } from './useFeed';
import styles from './LiveGame.module.css';
import { EngineSuggestion, SUGGESTION_COLOUR, suggestedArrow, useLinePreview } from './EngineSuggestion';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
/** The ratings worth a badge in the list: the ones that change the game. The rest are plain moves. */
const MARKED = new Set(['inaccuracy', 'mistake', 'blunder']);

/** Half-moves before the first position shown (0 unless the moves start mid-game). */
const firstPly = (feed: Feed) => (feed.fens.length ? plyOfFen(feed.fens[0]) : 0);

function PlayerBar({ player, side, feed, outcome }: { player: LivePlayer; side: 'w' | 'b'; feed: Feed; outcome: Outcome | null }) {
  const turn = feed.fens.at(-1)?.split(' ')[1];
  const running = !feed.result && feed.clockAt != null && turn === side;
  return (
    <div className={styles.player}>
      <span className={cx(styles.chip, side === 'w' ? styles.white : styles.black)} aria-hidden="true" />
      <span className={styles.name}>
        <PlayerTitle title={player.title} />
        {player.name}
      </span>
      {player.rating != null && <span className={text.mute}>{player.rating}</span>}
      <ResultTag outcome={outcome} side={side} />
      <LiveClock ms={player.clock} clockAt={feed.clockAt} running={running} className={styles.clock} />
    </div>
  );
}

export function EvalBar({ evaluation, flipped }: { evaluation: EngineEval | undefined; flipped: boolean }) {
  const white = evaluation ? winPercent(evaluation.cp) : 50;
  const label = formatEval(evaluation).replace('+', '');
  return (
    <div className={cx(styles.evalBar, flipped && styles.flipped)} role="img" aria-label={evaluation ? `Evaluation ${formatEval(evaluation)}` : 'Evaluating'}>
      <i style={{ height: `${white}%` }} />
      {label && <span className={cx(styles.evalText, (evaluation?.cp ?? 0) >= 0 ? styles.whiteAhead : styles.blackAhead)}>{label}</span>}
    </div>
  );
}

function Verdict({ feed, index, rated, evals }: { feed: Feed; index: number; rated: (ReviewedMove | null)[]; evals: (EngineEval | undefined)[] }) {
  if (index === 0) return <p className={styles.verdict}>{feed.moves.length ? 'Starting position.' : 'Waiting for the first move…'}</p>;
  const i = index - 1;
  const move = feed.moves[i];
  const rating = rated[i];
  const label = `${moveNumber(firstPly(feed) + i)} ${move.san}`;
  if (!rating) return <p className={cx(styles.verdict, text.mute)}>{label}: rating…</p>;
  const best = evals[i]?.best;
  const better =
    rating.classification !== 'best' && rating.classification !== 'book' && rating.classification !== 'forced' && best
      ? lineToSan(feed.fens[i], [best], 1)
      : '';
  return (
    <p className={styles.verdict}>
      <ClassBadge kind={rating.classification} />
      <span>
        <b>{label}</b> {CLASSIFICATIONS[rating.classification].verb}.{better && ` Best was ${better}.`}
      </span>
    </p>
  );
}

function Moves({ feed, rated, index, onSelect }: { feed: Feed; rated: (ReviewedMove | null)[]; index: number; onSelect: (index: number) => void }) {
  const list = useRef<HTMLOListElement>(null);
  // Keeps the current move in view by scrolling the list only, never the page. Again whenever the
  // list changes height: it takes the board column's height, which settles after the board loads.
  useEffect(() => {
    const box = list.current;
    if (!box) return;
    const reveal = () => {
      const current = box.querySelector<HTMLElement>('[aria-current="true"]');
      if (!current) return;
      const top = current.offsetTop;
      if (top < box.scrollTop || top + current.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = top - box.clientHeight / 2;
    };
    reveal();
    const resized = new ResizeObserver(reveal);
    resized.observe(box);
    return () => resized.disconnect();
  }, [index, feed.moves.length]);
  // Rows are full moves; a list starting on Black's move begins with an empty White cell.
  const offset = firstPly(feed);
  const rows: number[] = [];
  for (let i = -(offset % 2); i < feed.moves.length; i += 2) rows.push(i);
  // Book moves are muted with no badge; one divider follows the row with the last of them, once
  // the game has left book (as on broadcasts).
  const lastBook = lastBookMove(rated);
  const leftBook = lastBook >= 0 && !!rated[lastBook + 1];
  const dividerRow = leftBook ? rows.find((i) => i + 1 >= lastBook) : undefined;
  const cell = (i: number) => {
    const move = feed.moves[i];
    if (!move) return <span />;
    const kind = rated[i]?.classification;
    return (
      <button
        type="button"
        className={cx(moveTable.move, kind === 'book' && moveTable.bookMove)}
        aria-current={index === i + 1}
        onClick={() => onSelect(i + 1)}
      >
        {move.san}
        {kind && MARKED.has(kind) && <ClassBadge kind={kind} flat />}
      </button>
    );
  };
  return (
    <ol className={styles.moves} ref={list} aria-label="Moves">
      {rows.map((i) => (
        <Fragment key={i}>
          <li>
            <span className={moveTable.number}>{Math.floor((offset + i) / 2) + 1}.</span>
            {cell(i)}
            {cell(i + 1)}
          </li>
          {dividerRow === i && (
            <li className={moveTable.bookDivider} role="separator">
              <span>{bookDividerText({ last: lastBook + offset, opening: null })}</span>
            </li>
          )}
        </Fragment>
      ))}
    </ol>
  );
}

interface Props {
  state: FeedState;
  /** The game on lichess.org. */
  url: string;
  /** Where "Review this game" goes once it's over; for broadcasts, built from the PGN. */
  reviewPath?: string;
}

export function LiveGameView({ state, url: fallbackUrl, reviewPath }: Props) {
  const { feed, status } = state;
  // On while the game is being played, however long it is watched without touching; once it is over, like a review.
  useWakeLock(status !== 'missing' && status !== 'error', feed.result ? BOARD_IDLE_MS : undefined);
  const url = feed.url ?? fallbackUrl;
  const [viewing, setViewing] = useState<number | null>(null);
  const [flipped, setFlipped] = useState(false);
  const last = Math.max(0, feed.fens.length - 1);
  const index = viewing == null ? last : Math.min(viewing, last);
  const { evals, rated, failed } = useLiveEvals(feed.fens, feed.moves, index);
  const go = (next: number) => setViewing(next >= last ? null : Math.max(0, next));
  // A line from the engine's suggestion shown on the board instead of the game position.
  const line = useLinePreview(feed.fens[index] ?? null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
      if (event.key === 'ArrowLeft') setViewing((v) => Math.max(0, (v ?? last) - 1));
      else if (event.key === 'ArrowRight') setViewing((v) => (v == null || v + 1 >= last ? null : v + 1));
      else return;
      event.preventDefault();
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [last]);

  if (status === 'missing' || (status === 'error' && !feed.fens.length))
    return (
      <section className={styles.screen}>
        <EmptyState title={status === 'missing' ? "This game couldn't be found" : "This game couldn't be loaded"}>
          <p className={text.small}>
            {status === 'missing' ? 'It may have been aborted, or the link is wrong.' : 'Lichess could not be reached. We will keep trying.'}{' '}
            <Link href="/live">See other live games</Link>.
          </p>
        </EmptyState>
      </section>
    );

  const fen = feed.fens[index] ?? null;
  const move = index > 0 ? feed.moves[index - 1] : null;
  const evaluation = evals[index];
  const [top, bottom] = flipped ? (['w', 'b'] as const) : (['b', 'w'] as const);
  const players = { w: feed.white, b: feed.black };
  const outcome = feedOutcome(feed);
  const review = feed.result && feed.fens[0] === START ? (reviewPath ?? `/r/p?g=${compressToEncodedURIComponent(feedPgn(feed))}`) : null;

  return (
    <section className={styles.screen}>
      <div className={styles.top}>
        <Link href="/live" className={styles.back}>
          ‹ Live games
        </Link>
        <h1 className={styles.title}>
          {feed.white.name} <span className={text.mute}>vs</span> {feed.black.name}
        </h1>
        <p className={styles.meta}>
          {[feed.title, feed.timeControl].filter(Boolean).join(' · ')}
          <a href={url} target="_blank" rel="noopener noreferrer">
            Watch on lichess.org ↗
          </a>
        </p>
      </div>
      <div className={styles.layout}>
        <div className={styles.boardColumn}>
          <PlayerBar player={players[top]} side={top} feed={feed} outcome={outcome} />
          <div className={styles.boardRow}>
            <EvalBar evaluation={evaluation} flipped={flipped} />
            {fen ? (
              <MiniBoard
                fen={line.shown?.fen ?? fen}
                flipped={flipped}
                highlight={line.shown ? [line.shown.move.from, line.shown.move.to] : move ? [move.from, move.to] : undefined}
                arrow={line.preview ? line.nextArrow : suggestedArrow(fen, evaluation)}
                arrowColour={SUGGESTION_COLOUR}
                className={styles.board}
                coordinates
              />
            ) : (
              <span className={cx(styles.board, styles.loading)}>
                <Spinner />
              </span>
            )}
          </div>
          <PlayerBar player={players[bottom]} side={bottom} feed={feed} outcome={outcome} />
          <div className={styles.controls}>
            <button type="button" aria-label="First move" onClick={() => go(0)} disabled={index === 0}>
              «
            </button>
            <button type="button" aria-label="Previous move" onClick={() => go(index - 1)} disabled={index === 0}>
              ‹
            </button>
            <button type="button" aria-label="Next move" onClick={() => go(index + 1)} disabled={index >= last}>
              ›
            </button>
            <button
              type="button"
              className={cx(styles.follow, viewing == null && styles.following)}
              onClick={() => setViewing(null)}
              aria-pressed={viewing == null}
            >
              {feed.result ? 'Last move' : 'Live'}
            </button>
            <button type="button" onClick={() => setFlipped((f) => !f)}>
              Flip
            </button>
          </div>
        </div>
        <aside className={styles.panel}>
          {/* The game's state (● Live · move 16, or the result) heads the panel it describes. */}
          <div className={styles.status}>
            <ResultBlock
              outcome={outcome}
              names={{ w: feed.white.name, b: feed.black.name }}
              move={moveNumberOf(firstPly(feed) + feed.moves.length)}
              connecting={status === 'connecting'}
            />
          </div>
          <div className={styles.engine}>
            <span className={styles.evalNumber}>{formatEval(evaluation) || '…'}</span>
            <span className={text.small}>
              {failed ? 'The engine could not start.' : evaluation ? `Stockfish · depth ${LIVE_DEPTH}` : 'Stockfish is thinking…'}
            </span>
          </div>
          {fen && <Verdict feed={feed} index={index} rated={rated} evals={evals} />}
          {fen && (
            <EngineSuggestion
              fen={fen}
              ply={firstPly(feed) + index}
              evaluation={evaluation}
              lastMove={move}
              failed={failed}
              preview={line.preview}
              onPreview={line.setPreview}
            />
          )}
          <Moves feed={feed} rated={rated} index={index} onSelect={go} />
          {review && (
            <Link href={review} className={styles.review}>
              Review this game →
            </Link>
          )}
          <p className={cx(text.small, styles.credit)}>
            Live from{' '}
            <a href={url} target="_blank" rel="noopener noreferrer">
              lichess.org
            </a>
            . Lichess shares ongoing games a few moves behind.
          </p>
        </aside>
      </div>
    </section>
  );
}

'use client';

// A broadcast board, followed live through its round's stream: board, eval bar and engine
// ratings as in the live viewer, plus Replay's explanations, accuracy so far, the opening
// against the Lichess Masters database, time per move, an eval graph, the players and the
// round's other boards. On a phone: one fixed screen, with the extras in a "Game details" sheet.
import { compressToEncodedURIComponent } from 'lz-string';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { ColourChip } from '@/components/ui/ColourChip';
import { cx } from '@/components/ui/cx';
import { EmptyState } from '@/components/ui/EmptyState';
import { ClassBadge, PlayerTitle } from '@/components/ui/Labels';
import { MiniBoard } from '@/components/ui/MiniBoard';
import { useSheet } from '@/components/ui/overlays';
import { Spinner } from '@/components/ui/Spinner';
import text from '@/components/ui/text.module.css';
import { coachFor, MOVE_MARKS } from '@/features/replay/mobile/coach';
import { EngineSuggestion, SUGGESTION_COLOUR, suggestedArrow, useLinePreview } from '../viewer/EngineSuggestion';
import mobile from '@/features/replay/mobile/MobileReplay.module.css';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { formatEval } from '@/lib/analysis/winPercent';
import { formatClock } from '@/lib/chess/clock';
import { formatSpent, LONG_THINK_S, runningClock } from '@/lib/live/timing';
import { clockLabel } from '../LiveClock';
import { useNow } from '../liveStore';
import { moveNumber } from '@/lib/chess/moves';
import { feedPgn, START_FEN } from '@/lib/live/feed';
import type { MoveTime } from '@/lib/live/timing';
import type { Side } from '@/types';
import { gameTitle, LiveNow, moveNumberOf, ResultBlock, ResultTag } from '../GameResult';
import { LIVE_DEPTH } from '../viewer/useLiveEvals';
import { EvalBar } from '../viewer/LiveGameView';
import live from '../viewer/LiveGame.module.css';
import {
  AccuracyCard,
  BoardsGrid,
  cardsLayout,
  Credit,
  LiveEvalGraph,
  OpeningCard,
  PlayersCard,
  StandingsTable,
  TheoryLineNote,
  TimedMoves,
  TimeLegend,
} from './parts';
import { DetailTabs, hasBoards, useDetailTab, type DetailTab } from './DetailTabs';
import { useBroadcastGame, type BroadcastGame, type PlayerDetails, type RunningSide } from './useBroadcastGame';
import { countTourView } from './countView';
import styles from './Broadcast.module.css';
import { BOARD_IDLE_MS, useWakeLock } from '@/hooks/useWakeLock';
import { EvalStrip } from '@/features/replay/mobile/EvalStrip';

const DETAILS = 'broadcast-details';
const PHONE = '(max-width: 600px)';

/** The mover's clock at the position shown: their last recorded clock up to it. */
function clockAt(times: MoveTime[], side: Side, index: number): number | null {
  for (let i = index - 1; i >= 0; i--) if ((i % 2 === 0) === (side === 'w') && times[i]?.left != null) return times[i].left;
  return null;
}

interface ViewProps {
  game: BroadcastGame;
  roundId: string;
  gameId: string;
  index: number;
  last: number;
  following: boolean;
  flipped: boolean;
  go: (index: number) => void;
  follow: () => void;
  flip: () => void;
}

/** The verdict and Replay's one-sentence explanation for the move shown, plus its place in theory. */
function Coach({ game, index, compact, next = true }: { game: BroadcastGame; index: number; compact?: boolean; next?: boolean }) {
  const { feed, theory, engineFailed } = game;
  const entry = theory.entries[index - 1];
  if (index === 0)
    return (
      <div className={styles.coach}>
        <p className={styles.coachTitle}>{feed.moves.length ? 'Starting position' : 'Waiting for the first move…'}</p>
        <p className={text.small}>Moves are rated by Stockfish as they come in, newest first.</p>
      </div>
    );
  const coach = coachFor(game.review, index);
  const move = feed.moves[index - 1];
  return (
    <div className={styles.coach}>
      {coach ? (
        <>
          <p className={styles.coachHead}>
            <span className={styles.coachTitle}>
              <ClassBadge kind={coach.classification} />
              {coach.title}
            </span>
            <span className={styles.change}>{coach.change}</span>
          </p>
          {coach.text && <p className={cx(styles.coachText, compact && styles.clamped)}>{coach.text}</p>}
          {coach.better && <p className={text.small}>Better was {coach.better}.</p>}
          {next && coach.next && (
            <p className={text.small}>
              Best reply: <b>{coach.next}</b>
            </p>
          )}
        </>
      ) : (
        <p className={cx(styles.coachTitle, text.mute)}>
          {moveNumber(index - 1)}
          {move?.san}: {engineFailed ? 'the engine could not start.' : 'rating…'}
        </p>
      )}
      <TheoryLineNote entry={entry} rating={game.rated[index - 1]} />
    </div>
  );
}

/** Every move played so far is opening theory (in the masters database, still in book). */
const allTheory = (game: BroadcastGame) => game.feed.moves.length > 0 && game.theory.entries.every((entry) => entry.status === 'theory');

/** The running clock, only while showing the newest position of a game still on. */
const runningAt = (game: BroadcastGame, index: number, last: number) => (index === last ? game.running : null);

/** Re-renders once a second; everything else on the page stays still. */
function useRunningClock(running: RunningSide) {
  return runningClock(running.lastClock, running.sample, running.receivedAt, useNow());
}

function RunningClockText({ running, className }: { running: RunningSide; className?: string }) {
  const clock = useRunningClock(running);
  return (
    <span className={className} title={clock.approximate ? 'Approximate: timed from when the move reached us' : undefined}>
      {clock.approximate ? '~' : ''}
      {clockLabel(clock.left)}
    </span>
  );
}

/** "Thinking · 14m 05s", marked like a long think in the move list once it passes 10 minutes. */
function Thinking({ running, className }: { running: RunningSide; className?: string }) {
  const { thinking, approximate } = useRunningClock(running);
  return (
    <span className={cx(styles.thinking, className)}>
      Thinking
      {/* No time until it is known: opening the page mid-think, Lichess's think time is a moment away. */}
      {thinking != null && (
        <>
          {' · '}
          <span className={cx(thinking > LONG_THINK_S && styles.longThink)}>
            {approximate ? '~' : ''}
            {formatSpent(thinking)}
          </span>
        </>
      )}
    </span>
  );
}

function PlayerBar({ player, side, game, index, last }: { player: PlayerDetails; side: Side; game: BroadcastGame; index: number; last: number }) {
  const clock = clockAt(game.times, side, index);
  const turn = game.feed.fens[index]?.split(' ')[1];
  const running = runningAt(game, index, last);
  const mine = running?.side === side ? running : null;
  return (
    <>
      <div className={live.player}>
        <span className={cx(live.chip, side === 'w' ? live.white : live.black)} aria-hidden="true" />
        <span className={live.name}>
          <PlayerTitle title={player.title} />
          {player.name}
        </span>
        {player.rating != null && <span className={text.mute}>{player.rating}</span>}
        {player.fed && <span className={styles.fed}>{player.fed}</span>}
        <ResultTag outcome={game.outcome} side={side} />
        {mine ? (
          <RunningClockText running={mine} className={cx(styles.clock, styles.clockActive)} />
        ) : (
          clock != null && <span className={cx(styles.clock, turn === side && !game.feed.result && styles.clockActive)}>{formatClock(clock)}</span>
        )}
      </div>
      {mine && <Thinking running={mine} className={styles.thinkingRow} />}
    </>
  );
}

function reviewPath(game: BroadcastGame) {
  const { feed } = game;
  return feed.result && feed.fens[0] === START_FEN ? `/r/p?g=${compressToEncodedURIComponent(feedPgn(feed))}` : null;
}

/** What each tab shows. `moves` differs between desktop (the full move panel) and phone. */
function tabPanels(game: BroadcastGame, roundId: string, gameId: string, moves: () => React.ReactNode): Record<DetailTab, () => React.ReactNode> {
  const { feed, round } = game;
  return {
    moves,
    accuracy: () => (
      <AccuracyCard
        accuracy={game.accuracy}
        players={game.players}
        ratedCount={game.ratedCount}
        total={feed.moves.length}
        over={!!feed.result}
        inBook={allTheory(game)}
      />
    ),
    players: () => <PlayersCard players={game.players} />,
    standings: () => <StandingsTable standings={round.standings} highlight={[feed.white.name, feed.black.name]} />,
    boards: () => <BoardsGrid round={roundId} boards={round.boards} current={gameId} title={round.roundName} players={round.players} />,
  };
}

function Desktop({ game, roundId, gameId, index, last, following, flipped, go, follow, flip }: ViewProps) {
  const { feed, status, evals, rated, theory, round, waiting } = game;
  const url = feed.url ?? `https://lichess.org/broadcast/-/-/${roundId}/${gameId}`;
  // A PGN that couldn't be read to the end: following the game shows Lichess's current position.
  const latest = following ? game.latestFen : null;
  const fen = latest ?? feed.fens[index] ?? null;
  const move = !latest && index > 0 ? feed.moves[index - 1] : null;
  const evaluation = evals[index];
  const line = useLinePreview(latest ? null : fen);
  const [top, bottom] = flipped ? (['w', 'b'] as const) : (['b', 'w'] as const);
  const review = reviewPath(game);
  const movesPanel = (
    <>
      <div className={live.engine}>
        <span className={live.evalNumber}>{formatEval(evaluation) || '…'}</span>
        <span className={text.small}>
          {game.engineFailed ? 'The engine could not start.' : evaluation ? `Stockfish · depth ${LIVE_DEPTH}` : 'Stockfish is thinking…'}
        </span>
      </div>
      {fen && <Coach game={game} index={index} next={false} />}
      {fen && !latest && (
        <EngineSuggestion
          fen={fen}
          ply={index}
          evaluation={evaluation}
          lastMove={move}
          failed={game.engineFailed}
          preview={line.preview}
          onPreview={line.setPreview}
        />
      )}
      <OpeningCard feed={feed} entries={theory.entries} index={index} theoryPlies={theory.theoryPlies} unavailable={theory.unavailable} onSelect={go} />
      <TimedMoves
        feed={feed}
        rated={rated}
        times={game.times}
        entries={theory.entries}
        bookRun={game.bookRun}
        index={index}
        onSelect={go}
        className={styles.panelMoves}
      />
      <TimeLegend />
      {review && (
        <Link href={review} className={live.review}>
          Review this game →
        </Link>
      )}
    </>
  );
  const standings = !!round.standings?.length;
  return (
    <section className={cx(live.screen, styles.screen)}>
      <div className={live.top}>
        <Link href="/live?tab=tournaments" className={live.back}>
          ‹ Live games
        </Link>
        <div className={live.headRow}>
          <div className={live.headText}>
            <h1 className={live.title}>
              {feed.white.name} <span className={text.mute}>vs</span> {feed.black.name}
            </h1>
            <p className={live.meta}>
              {round.tour ? (
                <a href={round.tour.url} target="_blank" rel="noopener noreferrer">
                  {round.tour.name}
                </a>
              ) : (
                feed.title
              )}
              {round.roundName && <span>{round.roundName}</span>}
              {feed.tags?.TimeControl && <span>{feed.tags.TimeControl}</span>}
              <a href={url} target="_blank" rel="noopener noreferrer">
                Watch on lichess.org ↗
              </a>
            </p>
          </div>
          <ResultBlock
            outcome={game.outcome}
            names={{ w: feed.white.name, b: feed.black.name }}
            move={moveNumberOf(feed.moves.length)}
            connecting={status === 'connecting'}
            waiting={waiting}
          />
        </div>
      </div>
      <div className={cx(live.layout, styles.layout)}>
        <div className={live.boardColumn}>
          <PlayerBar player={game.players[top]} side={top} game={game} index={index} last={last} />
          <div className={live.boardRow}>
            <EvalBar evaluation={evaluation} flipped={flipped} />
            {fen ? (
              <MiniBoard
                fen={line.shown?.fen ?? fen}
                flipped={flipped}
                highlight={line.shown ? [line.shown.move.from, line.shown.move.to] : move ? [move.from, move.to] : undefined}
                arrow={line.preview ? line.nextArrow : latest ? null : suggestedArrow(fen, evaluation)}
                arrowColour={SUGGESTION_COLOUR}
                className={cx(live.board, styles.mainBoard)}
                coordinates
              />
            ) : (
              <span className={cx(live.board, styles.mainBoard, live.loading)}>
                <Spinner />
              </span>
            )}
          </div>
          <PlayerBar player={game.players[bottom]} side={bottom} game={game} index={index} last={last} />
          {status === 'live' && <p className={styles.delayNote}>Broadcast may be delayed</p>}
          <div className={live.controls}>
            <button type="button" aria-label="First move" onClick={() => go(0)} disabled={index === 0}>
              «
            </button>
            <button type="button" aria-label="Previous move" onClick={() => go(index - 1)} disabled={index === 0}>
              ‹
            </button>
            <button type="button" aria-label="Next move" onClick={() => go(index + 1)} disabled={index >= last}>
              ›
            </button>
            <button type="button" className={cx(live.follow, following && live.following)} onClick={follow} aria-pressed={following}>
              {feed.result ? 'Last move' : 'Live'}
            </button>
            <button type="button" onClick={flip}>
              Flip
            </button>
          </div>
          <div className={styles.graphRow}>
            <LiveEvalGraph evals={game.graph} rated={rated} moves={feed.moves} index={index} onSelect={go} />
          </div>
        </div>
        {/* As tall as the board column; scrolls inside. */}
        <aside className={styles.side} aria-label="Moves">
          <div className={cx(styles.sideInner, styles.movesBody)}>{movesPanel}</div>
        </aside>
      </div>
      {/* Laid out by the size of the standings (see cardsLayout). */}
      <div className={cx(styles.cards, styles[`cards_${cardsLayout(round.standings?.length ?? 0)}`])}>
        <div className={styles.cardColumn}>
          <div className={styles.card}>
            <AccuracyCard
              accuracy={game.accuracy}
              players={game.players}
              ratedCount={game.ratedCount}
              total={feed.moves.length}
              over={!!feed.result}
              inBook={allTheory(game)}
            />
          </div>
          <div className={styles.card}>
            <h3 className={styles.sectionTitle}>Players</h3>
            <PlayersCard players={game.players} />
          </div>
        </div>
        {standings && (
          <div className={styles.card}>
            <h3 className={styles.sectionTitle}>Standings</h3>
            <StandingsTable standings={round.standings} highlight={[feed.white.name, feed.black.name]} />
          </div>
        )}
      </div>
      {hasBoards(game) && <BoardsGrid round={roundId} boards={round.boards} current={gameId} title={round.roundName} players={round.players} row />}
      <Credit url={url} />
    </section>
  );
}

/** Phone: one fixed screen like Replay's; the extras open in the "Game details" sheet. */
function Phone({ game, roundId, gameId, index, last, following, flipped, go, follow, flip }: ViewProps) {
  const { feed, status, evals, rated, theory, round, waiting } = game;
  const url = feed.url ?? `https://lichess.org/broadcast/-/-/${roundId}/${gameId}`;
  const sheet = useSheet(DETAILS);
  // A PGN that couldn't be read to the end: following the game shows Lichess's current position.
  const latest = following ? game.latestFen : null;
  const fen = latest ?? feed.fens[index] ?? null;
  const move = !latest && index > 0 ? feed.moves[index - 1] : null;
  const evaluation = evals[index];
  const [top, bottom] = flipped ? (['w', 'b'] as const) : (['b', 'w'] as const);
  const compact = useMediaQuery('(max-height: 639px), (orientation: landscape)');
  const review = reviewPath(game);
  const [tab, setTab] = useDetailTab();
  const openTab = (next: DetailTab) => {
    setTab(next);
    sheet.show();
  };
  const panels = tabPanels(game, roundId, gameId, () => (
    <>
      <OpeningCard feed={feed} entries={theory.entries} index={index} theoryPlies={theory.theoryPlies} unavailable={theory.unavailable} onSelect={go} />
      <section aria-label="Evaluation">
        <h3 className={styles.sectionTitle}>Evaluation</h3>
        <LiveEvalGraph evals={game.graph} rated={rated} moves={feed.moves} index={index} onSelect={go} />
      </section>
      <section aria-label="Time per move">
        <h3 className={styles.sectionTitle}>Time</h3>
        <TimedMoves
          feed={feed}
          rated={rated}
          times={game.times}
          entries={theory.entries}
          bookRun={game.bookRun}
          index={index}
          onSelect={go}
          className={styles.sheetMoves}
        />
        <TimeLegend />
      </section>
    </>
  ));

  // The page behind never scrolls while this screen is open.
  useEffect(() => {
    const root = document.documentElement;
    const previous = root.style.overflow;
    root.style.overflow = 'hidden';
    return () => {
      root.style.overflow = previous;
    };
  }, []);

  const row = (side: Side) => {
    const player = game.players[side];
    const clock = clockAt(game.times, side, index);
    const running = runningAt(game, index, last);
    const mine = running?.side === side ? running : null;
    // The rows are one line each on the fixed screen, so "Thinking" takes the rating's place.
    return (
      <div className={mobile.player}>
        <ColourChip colour={side === 'w' ? 'white' : 'black'} />
        <span className={mobile.playerName}>
          <PlayerTitle title={player.title} />
          {player.name}
        </span>
        {mine ? (
          <Thinking running={mine} className={mobile.rating} />
        ) : (
          <span className={cx(mobile.rating, styles.phoneRating)}>{[player.rating, player.fed].filter(Boolean).join(' · ')}</span>
        )}
        <ResultTag outcome={game.outcome} side={side} />
        {mine ? (
          <RunningClockText running={mine} className={cx(mobile.clock, styles.phoneRunning)} />
        ) : (
          clock != null && <span className={mobile.clock}>{formatClock(clock)}</span>
        )}
      </div>
    );
  };

  return (
    <div className={cx(mobile.screen, compact && mobile.compact)}>
      <header className={mobile.header}>
        <Link href="/live?tab=tournaments" className={cx(mobile.back, styles.phoneBack)} aria-label="Back to live games">
          ‹ Live
        </Link>
        <h1 className={mobile.title}>
          {feed.white.name.split(',')[0]} <span className={text.mute}>vs</span> {feed.black.name.split(',')[0]}
        </h1>
        {hasBoards(game) && (
          <button type="button" className={styles.boardsButton} onClick={() => openTab('boards')}>
            Boards ({round.boards.length})
          </button>
        )}
        {!game.outcome && (
          <span className={styles.phoneStatus}>
            {status === 'connecting' ? <Spinner /> : waiting ? <span className={text.mute}>{waiting}</span> : <LiveNow />}
          </span>
        )}
      </header>
      {game.outcome && (
        <div className={styles.phoneResult}>
          <ResultBlock outcome={game.outcome} names={{ w: feed.white.name, b: feed.black.name }} />
        </div>
      )}
      <EvalStrip evaluation={evaluation} pending="…" />
      <div className={mobile.boardColumn}>
        {row(top)}
        <div className={mobile.boardWrap}>
          {fen ? (
            <MiniBoard fen={fen} flipped={flipped} highlight={move ? [move.from, move.to] : undefined} className={styles.phoneBoard} coordinates />
          ) : (
            <span className={cx(styles.phoneBoard, live.loading)}>
              <Spinner />
            </span>
          )}
        </div>
        {row(bottom)}
      </div>
      <section className={mobile.card} aria-live="polite" aria-label="Coaching">
        {status === 'live' && <p className={styles.phoneDelay}>Broadcast may be delayed</p>}
        {fen && <Coach game={game} index={index} compact={compact} />}
        {review && (
          <Link href={review} className={styles.phoneReview}>
            Review this game →
          </Link>
        )}
      </section>
      <div className={mobile.strip}>
        <button type="button" className={mobile.step} aria-label="Previous move" disabled={index === 0} onClick={() => go(index - 1)}>
          ‹
        </button>
        <PhoneMoves game={game} index={index} go={go} />
        <button type="button" className={mobile.step} aria-label="Next move" disabled={index >= last} onClick={() => go(index + 1)}>
          ›
        </button>
      </div>
      <nav className={mobile.actions} aria-label="Game actions">
        <button type="button" aria-pressed={following} onClick={follow}>
          {feed.result ? 'Last move' : 'Live'}
        </button>
        <button type="button" onClick={flip}>
          Flip
        </button>
        <Button variant="primary" className={mobile.next} onClick={sheet.show}>
          Game details
        </Button>
      </nav>
      <BottomSheet open={sheet.open} onClose={sheet.hide} title="Game details">
        {sheet.open && <DetailTabs game={game} tab={tab} onTab={setTab} panels={panels} className={styles.sheetTabs} footer={<Credit url={url} />} />}
      </BottomSheet>
    </div>
  );
}

function PhoneMoves({ game, index, go }: { game: BroadcastGame; index: number; go: (index: number) => void }) {
  const { feed, rated, ratedCount } = game;
  const [list, setList] = useState<HTMLOListElement | null>(null);
  useEffect(() => {
    const item = list?.querySelector<HTMLElement>('[aria-current="step"]');
    if (!list) return;
    if (!item) return void list.scrollTo({ left: 0 });
    list.scrollTo({ left: item.offsetLeft - list.clientWidth / 2 + item.clientWidth / 2 });
    // Rating marks arriving widen the moves, so this runs again as they come in.
  }, [list, index, feed.moves.length, ratedCount]);
  return (
    <ol ref={setList} className={mobile.moves} aria-label="Moves">
      {feed.moves.map((move, i) => {
        const rating = rated[i]?.classification;
        const mark = rating ? MOVE_MARKS[rating] : undefined;
        return (
          <li key={i}>
            <button
              type="button"
              aria-current={index === i + 1 ? 'step' : undefined}
              className={cx(mobile.move, index === i + 1 && mobile.current)}
              onClick={() => go(i + 1)}
            >
              {`${i % 2 ? '' : `${i / 2 + 1}.`}${move.san}`}
              {mark && (
                <sup className={mobile.mark} style={rating === 'best' ? undefined : { color: `var(--${rating})` }}>
                  {mark}
                </sup>
              )}
            </button>
          </li>
        );
      })}
    </ol>
  );
}

export function BroadcastGameView({ round: roundId, game: gameId }: { round: string; game: string }) {
  const [viewing, setViewing] = useState<number | null>(null);
  const [flipped, setFlipped] = useState(false);
  const game = useBroadcastGame(roundId, gameId, viewing);
  const phone = useMediaQuery(PHONE);
  const { feed, status } = game;
  // On while the game is being played; once it is over, like a review.
  useWakeLock(status !== 'missing' && status !== 'error', feed.result ? BOARD_IDLE_MS : undefined);
  const last = Math.max(0, feed.fens.length - 1);
  const index = viewing == null ? last : Math.min(viewing, last);
  const go = (next: number) => setViewing(next >= last ? null : Math.max(0, next));

  const tourId = game.round.tour?.id;
  useEffect(() => {
    if (tourId) countTourView(tourId);
  }, [tourId]);

  useDocumentTitle(feed.fens.length ? gameTitle({ w: feed.white.name, b: feed.black.name }, game.outcome, game.waiting) : null);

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

  if (status === 'missing' || status === 'error')
    return (
      <section className={live.screen}>
        <EmptyState title={status === 'missing' ? "This board couldn't be found" : "This broadcast couldn't be loaded"}>
          <p className={text.small}>
            {status === 'missing' ? 'The round may have ended, or the link is wrong.' : 'Lichess could not be reached. We will keep trying.'}{' '}
            <Link href="/live?tab=tournaments">See other live games</Link>.
          </p>
        </EmptyState>
      </section>
    );

  const props: ViewProps = {
    game,
    roundId,
    gameId,
    index,
    last,
    following: viewing == null,
    flipped,
    go,
    follow: () => setViewing(null),
    flip: () => setFlipped((f) => !f),
  };
  return phone ? <Phone {...props} /> : <Desktop {...props} />;
}

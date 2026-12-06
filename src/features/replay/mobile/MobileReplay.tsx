'use client';

// Replay on a phone: one fixed screen (no page scroll). Header, eval bar, players and board,
// a coaching card that fills the rest, a move strip, and an action bar. Summary, game info,
// openings and settings open as bottom sheets.
import { useEffect, useRef, useState } from 'react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { ColourChip } from '@/components/ui/ColourChip';
import { cx } from '@/components/ui/cx';
import { Select } from '@/components/ui/Field';
import { Menu } from '@/components/ui/Menu';
import { openSheet, useSheet } from '@/components/ui/overlays';
import text from '@/components/ui/text.module.css';
import { DeepControls } from '@/features/deep/DeepControls';
import { openDeepSheet } from '@/features/deep/DeepSheet';
import { openReviewShare } from '@/features/share/shareStore';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { formatEval, winPercent } from '@/lib/analysis/winPercent';
import { formatClock } from '@/lib/chess/clock';
import { DEPTH_OPTIONS } from '@/lib/constants';
import { useGameSession } from '@/state/GameSession';
import type { Review, Side } from '@/types';
import { Board } from '../Board';
import { AccuracySummary } from '../panels/AccuracySummary';
import { ChallengeCard } from '../panels/ChallengeCard';
import { DetailsPanel } from '../panels/DetailsPanel';
import { ExplorerPanel } from '../panels/ExplorerPanel';
import { TurningPoints } from '../panels/TurningPoints';
import { VariationCard } from '../panels/VariationCard';
import { clockAt } from '../PlayerBar';
import { useReview } from '../ReviewProvider';
import { copyReviewLink } from '../useReviewAddress';
import { coachFor, gameIntro } from './coach';
import { MoveStrip } from './MoveStrip';
import styles from './MobileReplay.module.css';

const SUMMARY = 'replay-summary';
const INFO = 'replay-info';
const OPENINGS = 'replay-openings';
const SETTINGS = 'replay-settings';

/** Short screens and landscape: no clocks, a two-line coaching card. */
const COMPACT = '(max-height: 639px), (orientation: landscape)';

/** The page behind never scrolls while this screen is open. */
function useLockedPage() {
  useEffect(() => {
    const root = document.documentElement;
    const previous = root.style.overflow;
    root.style.overflow = 'hidden';
    return () => {
      root.style.overflow = previous;
    };
  }, []);
}

function Header({ review }: { review: Review }) {
  const { open, goBack, closeGame } = useGameSession();
  const { flip, go, board } = useReview();
  const { white, black } = review.record.source;
  return (
    <header className={styles.header}>
      <button type="button" className={styles.back} aria-label="Back" onClick={() => (open?.guest ? goBack() : closeGame())}>
        ‹ Back
      </button>
      <h1 className={styles.title}>
        {white.username} <span className={text.mute}>vs</span> {black.username}
      </h1>
      <Menu
        label="Replay options"
        className={styles.menu}
        items={[
          { label: 'Flip board', onSelect: flip },
          { label: 'Copy link', onSelect: () => open && copyReviewLink(open, board.ply) },
          { label: 'Share…', onSelect: () => openReviewShare(review) },
          { label: 'Re-analyse deeper…', onSelect: () => openDeepSheet(review.record, review.fens.length), disabled: !review.done },
          { label: 'Game info', onSelect: () => openSheet(INFO) },
          { label: 'Openings', onSelect: () => openSheet(OPENINGS) },
          { label: 'Settings', onSelect: () => openSheet(SETTINGS) },
          { label: 'Go to start', onSelect: () => go(0) },
          { label: 'Go to end', onSelect: () => go(review.moves.length) },
        ]}
      />
    </header>
  );
}

/** A thin white/black split with the number at the right. */
function EvalStrip() {
  const { evaluation } = useReview();
  const white = evaluation ? winPercent(evaluation.cp) : 50;
  const label = formatEval(evaluation).replace(/^-/, '−');
  return (
    <div className={styles.evalRow} aria-label={evaluation ? `Evaluation ${label}` : 'Evaluation'} role="img">
      <span className={styles.evalTrack}>
        <i style={{ width: `${white}%` }} />
      </span>
      <span className={styles.evalNumber}>{label || '0.0'}</span>
    </div>
  );
}

function PlayerRow({ review, side }: { review: Review; side: Side }) {
  const { board } = useReview();
  const player = review.record.source[side === 'w' ? 'white' : 'black'];
  const clock = clockAt(review, side, board.ply);
  return (
    <div className={styles.player}>
      <ColourChip colour={side === 'w' ? 'white' : 'black'} />
      <span className={styles.playerName}>{player.username}</span>
      <span className={styles.rating}>{player.rating}</span>
      {clock != null && <span className={styles.clock}>{formatClock(clock)}</span>}
    </div>
  );
}

function Coach({ review }: { review: Review }) {
  const { board, analysis, setBestArrow } = useReview();
  const compact = useMediaQuery(COMPACT);
  const [expanded, setExpanded] = useState<number | null>(null);
  if (board.challenge) return <ChallengeCard review={review} challenge={board.challenge} />;
  if (board.variation) return <VariationCard review={review} variation={board.variation} />;
  const analysing = !review.done && !analysis.failed ? <p className={styles.analysing}>Analysing… {analysis.percent}%</p> : null;
  if (board.ply === 0) {
    const intro = gameIntro(review);
    return (
      <div className={styles.coach}>
        <p className={styles.coachTitle}>{intro.players}</p>
        <p className={styles.coachText}>
          {intro.result}.{intro.accuracy && <> {intro.accuracy}.</>}
        </p>
        {analysing ?? <p className={styles.hint}>Swipe the board or tap Next to step through the game.</p>}
        {analysis.failed && <p className={styles.hint}>{analysis.status}</p>}
      </div>
    );
  }
  const coach = coachFor(review, board.ply);
  if (!coach)
    return (
      <div className={styles.coach}>
        <p className={styles.coachTitle}>
          {board.ply}. {review.moves[board.ply - 1].san}
        </p>
        {analysing}
      </div>
    );
  // Only long explanations are cut to two lines (with "More") on short screens.
  const long = coach.text.length > 90;
  const clamped = compact && long && expanded !== board.ply;
  return (
    <div className={styles.coach}>
      <p className={styles.coachHead}>
        <b style={{ color: ['inaccuracy', 'mistake', 'blunder'].includes(coach.classification) ? `var(--${coach.classification})` : undefined }}>
          {coach.title}
        </b>
        <span className={styles.change}>{coach.change}</span>
      </p>
      {coach.text && <p className={cx(styles.coachText, clamped && styles.clamped)}>{coach.text}</p>}
      {clamped && (
        <button type="button" className={styles.more} onClick={() => setExpanded(board.ply)}>
          More
        </button>
      )}
      {coach.better && (
        <button type="button" className={styles.better} onClick={() => setBestArrow(true)}>
          Better: {coach.better} →
        </button>
      )}
    </div>
  );
}

function SummarySheet({ review }: { review: Review }) {
  const { open, hide } = useSheet(SUMMARY);
  return (
    <BottomSheet open={open} onClose={hide} title="Summary">
      <div className={styles.sheet}>
        <AccuracySummary review={review} onJumped={hide} />
        <TurningPoints review={review} onJumped={hide} />
        <Button
          onClick={() => {
            hide();
            openReviewShare(review);
          }}
        >
          Share this review
        </Button>
        {review.done && <DeepControls record={review.record} positions={review.fens.length} />}
      </div>
    </BottomSheet>
  );
}

function PanelSheet({ name, title, children }: { name: string; title: string; children: React.ReactNode }) {
  const { open, hide } = useSheet(name);
  return (
    <BottomSheet open={open} onClose={hide} title={title}>
      <div className={styles.sheet}>{open && children}</div>
    </BottomSheet>
  );
}

function Settings() {
  const { practice, setPractice, depth, setDepth, reanalyse, board, leaveChallenge } = useReview();
  return (
    <>
      <label className={styles.setting}>
        <input
          type="checkbox"
          checked={practice}
          onChange={(event) => {
            setPractice(event.target.checked);
            if (!event.target.checked && board.challenge) leaveChallenge(false);
          }}
        />
        Pause at mistakes so I can find a better move
      </label>
      <div className={styles.setting}>
        Engine depth
        <Select value={depth} onChange={(event) => setDepth(Number(event.target.value))} aria-label="Engine depth">
          {DEPTH_OPTIONS.map((option) => (
            <option key={option}>{option}</option>
          ))}
        </Select>
        <Button size="small" onClick={reanalyse}>
          Re-analyse
        </Button>
      </div>
    </>
  );
}

/**
 * Opens the Summary once, when this game's analysis finishes while it is open, but only while the
 * board is still at the start. Someone already at a move (a shared link to it, or stepping through)
 * is reading the game, and the sheet would cover the board.
 */
function useSummaryWhenDone(id: number, done: boolean, ply: number) {
  const last = useRef<{ id: number; done: boolean } | null>(null);
  const atStart = useRef(ply === 0);
  useEffect(() => {
    atStart.current = ply === 0;
  }, [ply]);
  useEffect(() => {
    const before = last.current;
    last.current = { id, done };
    if (before?.id === id && !before.done && done && atStart.current) openSheet(SUMMARY);
  }, [id, done]);
}

export function MobileReplay({ review }: { review: Review }) {
  const replay = useReview();
  const { open } = useGameSession();
  const { board, forward, bestArrow, setBestArrow } = replay;
  const compact = useMediaQuery(COMPACT);
  useLockedPage();
  useSummaryWhenDone(open?.id ?? 0, review.done, board.ply);

  // The better-move arrow is off here until asked for ("Best", or "Better: … →").
  useEffect(() => {
    setBestArrow(false);
    return () => setBestArrow(true);
  }, [setBestArrow]);

  const [top, bottom] = board.flipped ? (['w', 'b'] as const) : (['b', 'w'] as const);
  return (
    <div className={cx(styles.screen, compact && styles.compact)}>
      <Header review={review} />
      <EvalStrip />
      {/* In portrait this group is invisible to layout; sideways it becomes the left column. */}
      <div className={styles.boardColumn}>
        <PlayerRow review={review} side={top} />
        <div className={styles.boardWrap}>
          <Board />
        </div>
        <PlayerRow review={review} side={bottom} />
      </div>
      <section className={styles.card} aria-live="polite" aria-label="Coaching">
        <Coach review={review} />
      </section>
      <MoveStrip review={review} />
      <nav className={styles.actions} aria-label="Replay actions">
        <button type="button" onClick={() => openSheet(SUMMARY)}>
          Summary
        </button>
        <button type="button" aria-pressed={bestArrow} aria-label="Show best move" onClick={() => setBestArrow(!bestArrow)}>
          Best
        </button>
        <Button variant="primary" className={styles.next} onClick={forward} disabled={board.ply >= review.moves.length && !board.challenge && !board.variation}>
          Next ›
        </Button>
      </nav>
      <SummarySheet review={review} />
      <PanelSheet name={INFO} title="Game info">
        <DetailsPanel review={review} />
      </PanelSheet>
      <PanelSheet name={OPENINGS} title="Openings">
        <ExplorerPanel review={review} />
      </PanelSheet>
      <PanelSheet name={SETTINGS} title="Settings">
        <Settings />
      </PanelSheet>
    </div>
  );
}

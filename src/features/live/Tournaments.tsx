'use client';

// The Tournaments tab: the #1 event large (Featured or Top event, with its top board), then the
// rest as cards. Each says where it stands (● 8 live games, or Next round in 3h) and why it ranks
// where it does (Avg 2741 · 6 GMs). Chips filter to events live now or with top players.
import Link from 'next/link';
import { useState } from 'react';
import { cx } from '@/components/ui/cx';
import { EmptyState } from '@/components/ui/EmptyState';
import { PlayerTitle } from '@/components/ui/Labels';
import { MiniBoard } from '@/components/ui/MiniBoard';
import text from '@/components/ui/text.module.css';
import { TextToggle } from '@/components/ui/TextToggle';
import { track } from '@/lib/analytics';
import { isLive, type LiveTournament } from '@/lib/live/tournaments';
import type { LiveGame } from '@/lib/live/types';
import { useNow } from './liveStore';
import styles from './Live.module.css';

/** "Top players": the round's average rating at least this. */
export const TOP_PLAYERS_AVG = 2600;

type Filter = 'all' | 'live' | 'top';
const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'live', label: 'Live now' },
  { value: 'top', label: `Top players (avg ${TOP_PLAYERS_AVG}+)` },
];

export function filterTournaments(list: LiveTournament[], filter: Filter): LiveTournament[] {
  if (filter === 'live') return list.filter(isLive);
  if (filter === 'top') return list.filter((t) => (t.stats?.avgRating ?? 0) >= TOP_PLAYERS_AVG);
  return list;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** "in 25m", "in 3h", "in 4 days". */
export function untilLabel(ms: number): string {
  const minutes = Math.max(1, Math.round(ms / 60_000));
  if (minutes < 60) return `in ${minutes}m`;
  const hours = Math.round(minutes / 60);
  return hours < 48 ? `in ${hours}h` : `in ${Math.round(hours / 24)} days`;
}

/** "● 8 live games", or when the next round starts. */
export function statusLabel(t: LiveTournament, now: number): { live: boolean; text: string } {
  if (isLive(t)) {
    const n = t.stats?.liveGames;
    return { live: true, text: n == null ? 'Live now' : n ? plural(n, 'live game') : 'Round finishing' };
  }
  const { startsAt } = t.round;
  if (startsAt == null) return { live: false, text: 'Next round to be scheduled' };
  return { live: false, text: startsAt > now ? `Next round ${untilLabel(startsAt - now)}` : 'Next round starting soon' };
}

/** Why it ranks here: "Avg 2741 · 6 GMs". */
export function reasonLabel(t: LiveTournament): string {
  const { avgRating, gms } = t.stats ?? {};
  return [avgRating ? `Avg ${avgRating}` : '', gms ? plural(gms, 'GM') : ''].filter(Boolean).join(' · ');
}

/** The page a card opens: the round's top board on Plyback, else the event on lichess.org. */
const cardHref = (t: LiveTournament) => (t.stats?.topBoard ? `/live/broadcast/${t.stats.roundId}/${t.stats.topBoard.id}` : t.url);

function Status({ t }: { t: LiveTournament }) {
  const status = statusLabel(t, useNow());
  return (
    <span className={cx(status.live ? styles.live : text.mute)}>
      {status.live && <i aria-hidden="true" />}
      {status.text}
    </span>
  );
}

function Open({ t, label }: { t: LiveTournament; label: string }) {
  const href = cardHref(t);
  const internal = href.startsWith('/');
  return internal ? (
    <Link href={href} className={styles.open} aria-label={label} onClick={() => track('live-game-opened-broadcast')} />
  ) : (
    <a href={href} className={styles.open} aria-label={`${label} on lichess.org`} target="_blank" rel="noopener noreferrer" />
  );
}

const surname = (name: string) => name.split(',')[0].trim();

function TopBoardNames({ game }: { game: LiveGame }) {
  return (
    <span className={styles.topBoardNames}>
      <span>
        <PlayerTitle title={game.white.title} />
        {surname(game.white.name)} <span className={text.mute}>{game.white.rating}</span>
      </span>
      <span>
        <PlayerTitle title={game.black.title} />
        {surname(game.black.name)} <span className={text.mute}>{game.black.rating}</span>
      </span>
    </span>
  );
}

/** The #1 event: larger, tagged, with its top board. */
function TopEvent({ t }: { t: LiveTournament }) {
  const board = t.stats?.topBoard;
  const reason = reasonLabel(t);
  const last = board?.lastMove;
  return (
    <article className={cx(styles.card, styles.topEvent)}>
      <div className={styles.topEventText}>
        <span className={styles.eventTag}>{t.featured ? 'Featured' : 'Top event'}</span>
        <h3 className={styles.eventName}>{t.name}</h3>
        <p className={styles.eventRound}>
          {(isLive(t) ? t.round : (t.lastRound ?? t.round)).name}
          {!isLive(t) && t.lastRound && <span className={text.mute}> · finished</span>}
        </p>
        <p className={styles.eventStatus}>
          <Status t={t} />
        </p>
        {reason && <p className={styles.eventReason}>{reason}</p>}
        {board && <TopBoardNames game={board} />}
      </div>
      {board && <MiniBoard fen={board.fen} highlight={last ? [last.slice(0, 2), last.slice(2, 4)] : undefined} className={styles.topEventBoard} />}
      <Open t={t} label={`Watch ${t.name}`} />
    </article>
  );
}

function EventCard({ t }: { t: LiveTournament }) {
  const reason = reasonLabel(t);
  return (
    <article className={cx(styles.card, styles.eventCard)}>
      <h3 className={styles.eventName}>{t.name}</h3>
      <p className={styles.eventRound}>{isLive(t) ? t.round.name : `${(t.lastRound ?? t.round).name}${t.lastRound ? ' finished' : ''}`}</p>
      <p className={styles.eventStatus}>
        <Status t={t} />
      </p>
      {reason && <p className={styles.eventReason}>{reason}</p>}
      {t.featured && <span className={styles.eventTag}>Featured</span>}
      <Open t={t} label={`Watch ${t.name}`} />
    </article>
  );
}

export function Tournaments({ list, more }: { list: LiveTournament[]; more: number }) {
  const [filter, setFilter] = useState<Filter>('all');
  if (!list.length)
    return (
      <EmptyState title="No tournaments live right now">
        <p className={text.small}>
          Official broadcasts appear here while an event is on.{' '}
          <a href="https://lichess.org/broadcast" target="_blank" rel="noopener noreferrer">
            See the schedule on lichess.org
          </a>
          .
        </p>
      </EmptyState>
    );
  const shown = filterTournaments(list, filter);
  const [first, ...rest] = shown;
  return (
    <div className={styles.tournaments}>
      <TextToggle label="Filter tournaments" options={FILTERS} value={filter} onChange={setFilter} className={styles.chips} />
      {first ? (
        <>
          <TopEvent t={first} />
          {rest.length > 0 && (
            <div className={styles.eventGrid}>
              {rest.map((t) => (
                <EventCard key={t.id} t={t} />
              ))}
            </div>
          )}
        </>
      ) : (
        <p className={text.small}>
          {filter === 'live' ? 'No event has a round being played right now.' : `No event right now has an average of ${TOP_PLAYERS_AVG}+.`}
        </p>
      )}
      <p className={text.small}>
        Ordered by Lichess&apos;s tier, then live rounds, average rating and GMs.
        {more > 0 && (
          <>
            {' '}
            <a href="https://lichess.org/broadcast" target="_blank" rel="noopener noreferrer">
              {plural(more, 'more event')} on lichess.org
            </a>
            .
          </>
        )}
      </p>
    </div>
  );
}

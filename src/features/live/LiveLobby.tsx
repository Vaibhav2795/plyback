'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { cx } from '@/components/ui/cx';
import { EmptyState } from '@/components/ui/EmptyState';
import { useTabList } from '@/components/ui/Tabs';
import text from '@/components/ui/text.module.css';
import { track } from '@/lib/analytics';
import { byRating } from '@/lib/live/parse';
import { isLive } from '@/lib/live/tournaments';
import type { LiveChannel, LiveGame, LiveLobby as Lobby } from '@/lib/live/types';
import { GameCard } from './GameCard';
import { useLiveLobby, withUpdate, type GameUpdate } from './liveStore';
import { Tournaments } from './Tournaments';
import styles from './Live.module.css';

const TABS = ['broadcast', 'best', 'blitz', 'rapid', 'bullet', 'classical'] as const;
type Tab = (typeof TABS)[number];
/** The tab in the address: /live?tab=tournaments. */
const TAB_PARAMS: Record<Tab, string> = {
  broadcast: 'tournaments',
  best: 'top',
  blitz: 'blitz',
  rapid: 'rapid',
  bullet: 'bullet',
  classical: 'classical',
};
const tabFromParam = (param: string | null) => TABS.find((tab) => TAB_PARAMS[tab] === param) ?? null;

/** The tab to show without ?tab: Tournaments while a broadcast is live, else Top rated. */
export const defaultTab = (lobby: Lobby | null): Tab | null => (lobby ? (lobby.tournaments.some(isLive) ? 'broadcast' : 'best') : null);
const TAB_LABELS: Record<Tab, string> = {
  best: 'Top rated',
  blitz: 'Blitz',
  rapid: 'Rapid',
  bullet: 'Bullet',
  classical: 'Classical',
  broadcast: 'Tournaments',
};
const TOP_RATED_MIN = 12;
const TOP_RATED_MAX = 20;

/** A channel's games: its main TV game first, then by rating. Top rated is topped up from the rest. */
export function channelGames(lobby: Lobby, channel: LiveChannel): LiveGame[] {
  const featured = new Set(lobby.featured);
  const order = (a: LiveGame, b: LiveGame) => Number(featured.has(b.id)) - Number(featured.has(a.id)) || byRating(a, b);
  const listed = lobby.games.filter((game) => game.channels.includes(channel)).sort(order);
  if (channel !== 'best' || listed.length >= TOP_RATED_MIN) return listed;
  const rest = lobby.games.filter((game) => !game.channels.includes('best')).sort(byRating);
  return [...listed, ...rest].slice(0, TOP_RATED_MAX);
}

function Grid({ games, from, updates }: { games: LiveGame[]; from: LiveChannel | 'broadcast'; updates: Record<string, GameUpdate> }) {
  return (
    <div className={styles.grid}>
      {games.map((game) => (
        <GameCard key={game.id} game={withUpdate(game, updates)} from={from} />
      ))}
    </div>
  );
}

function Placeholder() {
  return (
    <div className={styles.grid} aria-hidden="true">
      {Array.from({ length: 10 }, (_, i) => (
        <div key={i} className={cx(styles.card, styles.skeleton)}>
          <span className={styles.skeletonLine} />
          <span className={styles.board} />
          <span className={styles.skeletonLine} />
        </div>
      ))}
    </div>
  );
}

function TabPanel({ tab, lobby, updates }: { tab: Tab; lobby: Lobby; updates: Record<string, GameUpdate> }) {
  if (tab === 'broadcast') return <Tournaments list={lobby.tournaments} more={lobby.moreTournaments} />;
  const games = channelGames(lobby, tab);
  if (!games.length)
    return (
      <EmptyState title={`No live ${TAB_LABELS[tab].toLowerCase()} games right now`}>
        <p className={text.small}>Lichess TV has nothing on in this time control at the moment. Try another tab, or check back in a minute.</p>
      </EmptyState>
    );
  return <Grid games={games} from={tab} updates={updates} />;
}

export default function LiveLobby() {
  const { lobby, error, updates } = useLiveLobby();
  const router = useRouter();
  const pathname = usePathname();
  const asked = tabFromParam(useSearchParams().get('tab'));
  // Until the lobby arrives without a ?tab, no tab is chosen yet (it depends on the broadcasts).
  const tab = asked ?? defaultTab(lobby);
  // Replace, not push: tabs don't fill the history, but refresh and Back keep the tab.
  const setTab = (next: Tab) => router.replace(`${pathname}?tab=${TAB_PARAMS[next]}`, { scroll: false });
  const { listProps, tabProps } = useTabList(TABS, tab ?? 'broadcast', setTab);
  // Once per visit, even when Strict Mode runs effects twice.
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    track('live-lobby-opened');
  }, []);

  return (
    <section className={styles.screen}>
      <div className={styles.header}>
        <h2>Live now</h2>
        <p className={text.small}>
          The best games being played right now. Open one to watch it with the engine.{' '}
          <span className={styles.credit}>
            Live games from{' '}
            <a href="https://lichess.org/tv" target="_blank" rel="noopener noreferrer">
              Lichess
            </a>
            .
          </span>
        </p>
      </div>
      <div className={`${styles.tabs} scroll-fade`} {...listProps} aria-label="Live games">
        {TABS.map((key) => (
          // No tab is selected until the lobby says which one opens first.
          <button key={key} {...{ ...tabProps(key), 'aria-selected': key === tab }} className={styles.tab} id={`live-tab-${key}`} aria-controls="live-panel">
            {TAB_LABELS[key]}
          </button>
        ))}
      </div>
      <div id="live-panel" role="tabpanel" aria-labelledby={`live-tab-${tab ?? 'broadcast'}`} className={styles.panel}>
        {error && (
          <p className={styles.error} role="alert">
            {error}
            {lobby ? ' Showing the last games we had.' : ''}
          </p>
        )}
        {lobby && tab ? <TabPanel tab={tab} lobby={lobby} updates={updates} /> : !error && <Placeholder />}
      </div>
    </section>
  );
}

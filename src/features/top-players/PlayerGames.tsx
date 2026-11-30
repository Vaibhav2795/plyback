'use client';

import { useCallback } from 'react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { cx } from '@/components/ui/cx';
import { PlayerTitle } from '@/components/ui/Labels';
import { Spinner } from '@/components/ui/Spinner';
import { Table, tableStyles as table } from '@/components/ui/Table';
import text from '@/components/ui/text.module.css';
import { TOP_GAMES_PAGE } from '@/lib/constants';
import { plural } from '@/lib/format';
import { toRecord } from '@/lib/stats/records';
import { useGameSession } from '@/state/GameSession';
import { usePlayerSession } from '@/state/PlayerSession';
import type { LeaderboardPlayer, SourceGame } from '@/types';
import { TopGameRow } from './TopGameRow';
import { usePlayerGames, type PagedGames } from './usePlayerGames';
import styles from './TopPlayers.module.css';

function MoreFooter({ pages, busy, error, onMore }: { pages: PagedGames; busy: boolean; error: string; onMore: () => void }) {
  const end = pages.done && pages.shown >= pages.games.length;
  if (end) {
    return pages.shown ? (
      <div className={cx(styles.footer, styles.end)}>
        <span className={text.small}>That&apos;s every game on record.</span>
      </div>
    ) : null;
  }
  return (
    <div className={styles.footer}>
      <Button disabled={busy} onClick={onMore}>
        {busy ? (
          <>
            <Spinner inline={{ size: 13, offset: -2, gap: 8 }} />
            Loading…
          </>
        ) : error ? (
          `${error} Try again`
        ) : (
          `Load ${TOP_GAMES_PAGE} more ↓`
        )}
      </Button>
    </div>
  );
}

function GamesTable({ username, pages }: { username: string; pages: PagedGames }) {
  const { openStandalone } = useGameSession();
  const open = useCallback((game: SourceGame) => openStandalone(toRecord(game, username), 'tops'), [openStandalone, username]);
  return (
    <Table flush className={styles.gamesTable}>
      <thead>
        <tr>
          <th>Opponent</th>
          <th>Result</th>
          <th className={table.hideMedium}>Opening</th>
          <th />
        </tr>
      </thead>
      <tbody>
        {pages.games.slice(0, pages.shown).map((game) => (
          <TopGameRow key={game.url} game={game} username={username} onOpen={open} />
        ))}
      </tbody>
    </Table>
  );
}

function Body({ username, load, more }: { username: string } & ReturnType<typeof usePlayerGames>) {
  if (load.state === 'loading') {
    return (
      <div className={styles.skeletons}>
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className={styles.skeleton} />
        ))}
      </div>
    );
  }
  if (load.state === 'failed') return <p className={cx(text.small, styles.note)}>{load.error}</p>;
  if (!load.pages.games.length) return <p className={cx(text.small, styles.note)}>No games found.</p>;
  return (
    <>
      <GamesTable username={username} pages={load.pages} />
      <MoreFooter pages={load.pages} busy={load.busy} error={load.moreError} onMore={more} />
    </>
  );
}

function Header({ username, player, load }: { username: string; player: LeaderboardPlayer | undefined; load: ReturnType<typeof usePlayerGames>['load'] }) {
  const { loadPlayer } = usePlayerSession();
  const loaded = load.state === 'ready' && load.pages.shown ? `${plural(load.pages.shown, 'game')} loaded` : 'Latest games';
  return (
    <div className={styles.gamesHeader}>
      <div>
        <b>
          <PlayerTitle title={player?.title} />
          {username}
        </b>
        <span className={cx(text.small, styles.loaded)}>{loaded}</span>
      </div>
      <Button className={styles.fullStats} onClick={() => loadPlayer(username, 'chesscom')}>
        Full stats →
      </Button>
    </div>
  );
}

export function PlayerGames({ username, player }: { username: string; player: LeaderboardPlayer | undefined }) {
  const games = usePlayerGames(username);
  return (
    <Card flush>
      <Header username={username} player={player} load={games.load} />
      <Body username={username} {...games} />
    </Card>
  );
}

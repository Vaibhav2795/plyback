'use client';

import { useEffect, useRef, type RefObject } from 'react';
import { Card } from '@/components/ui/Card';
import { cx } from '@/components/ui/cx';
import { Spinner } from '@/components/ui/Spinner';
import text from '@/components/ui/text.module.css';
import type { LeaderboardPlayer } from '@/types';
import { LeaderboardRow } from './LeaderboardRow';
import { ViewingBar } from './ViewingBar';
import styles from './TopPlayers.module.css';

interface Props {
  players: LeaderboardPlayer[];
  query: string;
  selected: string;
  shown: number;
  onSelect: (username: string) => void;
  onMore: () => void;
  listRef: RefObject<HTMLDivElement | null>;
}

/** Loads more rows as the end of the list approaches. */
function useInfiniteScroll(list: RefObject<HTMLDivElement | null>, end: RefObject<HTMLDivElement | null>, more: boolean, onMore: () => void, shown: number) {
  useEffect(() => {
    if (!more || !end.current) return;
    const observer = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && onMore(), {
      root: list.current,
      rootMargin: '0px 0px 200px 0px',
    });
    observer.observe(end.current);
    return () => observer.disconnect();
  }, [list, end, more, onMore, shown]);
}

function ListFooter({ query, matches, total, shown }: { query: string; matches: number; total: number; shown: number }) {
  if (query)
    return matches ? (
      <span className={text.small}>
        {matches} match{matches > 1 ? 'es' : ''}
      </span>
    ) : null;
  if (total - shown > 0) {
    return (
      <>
        <Spinner />
        <span className={text.small}>Loading more players…</span>
      </>
    );
  }
  return <span className={text.small}>That&apos;s the full top {total}</span>;
}

export function Leaderboard({ players, query, selected, shown, onSelect, onMore, listRef }: Props) {
  const end = useRef<HTMLDivElement>(null);
  const selectedRow = useRef<HTMLDivElement>(null);
  const wanted = query.trim().toLowerCase();
  const matching = wanted ? players.filter((p) => `${p.username} ${p.name ?? ''}`.toLowerCase().includes(wanted)) : players;
  const visible = matching.slice(0, wanted ? matching.length : shown);
  const current = players.find((p) => p.username === selected);
  useInfiniteScroll(listRef, end, !wanted && shown < players.length, onMore, shown);

  return (
    <Card flush className={styles.players} ref={listRef}>
      {current && <ViewingBar player={current} list={listRef} row={selectedRow} listed={visible.includes(current)} />}
      <div>
        {visible.length ? (
          visible.map((player) => (
            <div key={player.username} ref={player.username === selected ? selectedRow : undefined}>
              <LeaderboardRow player={player} selected={player.username === selected} onSelect={onSelect} />
            </div>
          ))
        ) : (
          <p className={cx(text.small, styles.message)}>No player in the top 50 matches that name.</p>
        )}
      </div>
      {(!wanted || matching.length > 0) && (
        <div ref={end} className={cx(styles.footer, (wanted || shown >= players.length) && styles.end)}>
          <ListFooter query={wanted} matches={matching.length} total={players.length} shown={visible.length} />
        </div>
      )}
    </Card>
  );
}

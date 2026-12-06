'use client';

import { useCallback, useEffect, useRef } from 'react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { Input } from '@/components/ui/Field';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import text from '@/components/ui/text.module.css';
import { track } from '@/lib/analytics';
import { LEADERBOARD_PAGE } from '@/lib/constants';
import { useSessionState } from '@/state/sessionMemory';
import { Leaderboard } from './Leaderboard';
import { PlayerGames } from './PlayerGames';
import { PlayerPills } from './PlayerPills';
import { useLeaderboards } from './useLeaderboards';
import { useListHeight } from './useListHeight';
import styles from './TopPlayers.module.css';

function useSelection() {
  const { boards, categories, error, retry } = useLeaderboards();
  const [wantedCategory, setCategory] = useSessionState('tops.category', 'live_blitz');
  const [query, setQuery] = useSessionState('tops.query', '');
  const [chosen, setChosen] = useSessionState<string | null>('tops.player', null);
  const [shown, setShown] = useSessionState('tops.shown', LEADERBOARD_PAGE);
  const category = categories.some((c) => c.value === wantedCategory) ? wantedCategory : (categories[0]?.value ?? wantedCategory);
  const players = boards?.[category] ?? [];
  const selected = players.find((p) => p.username === chosen)?.username ?? players[0]?.username ?? null;
  const changeCategory = (next: string) => {
    setCategory(next);
    setChosen(null);
    setQuery('');
    setShown(LEADERBOARD_PAGE);
  };
  const more = useCallback(() => setShown((n) => n + LEADERBOARD_PAGE), [setShown]);
  return { boards, categories, error, retry, category, players, selected, query, setQuery, shown, more, setChosen, changeCategory };
}

export default function TopPlayers() {
  const top = useSelection();
  const list = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const games = useRef<HTMLDivElement>(null);
  useListHeight(list, grid);
  // Once per visit to the page, even when Strict Mode runs effects twice.
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    track('top-players-opened');
  }, []);
  const { setChosen } = top;
  const select = useCallback(
    (username: string) => {
      setChosen(username);
      if (window.innerWidth < 900) games.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    },
    [setChosen],
  );

  return (
    <section className={styles.screen}>
      <div className={styles.header}>
        <div>
          <h2>Top players</h2>
          <p className={text.small}>Live Chess.com leaderboard. Pick a player to see their latest games, then replay any of them.</p>
        </div>
        {/* The search and categories only once there's a leaderboard to search. */}
        <div className={styles.tools} hidden={!top.categories.length}>
          <Input
            type="search"
            className={styles.search}
            placeholder="Find a player in the top 50"
            aria-label="Find a player in the top 50"
            value={top.query}
            onChange={(e) => top.setQuery(e.target.value)}
          />
          <SegmentedControl
            label="Leaderboard"
            className={`${styles.categories} scroll-fade`}
            options={top.categories}
            value={top.category}
            onChange={top.changeCategory}
          />
        </div>
      </div>
      <ErrorBoundary area="the leaderboard">
        {top.error || (top.boards && !top.players.length) ? (
          <EmptyState title={top.error ? "Couldn't load the leaderboard" : 'No leaderboard data'}>
            {top.error && <p className={text.small}>{top.error}</p>}
            <div>
              <Button size="small" onClick={top.retry}>
                Try again
              </Button>
            </div>
          </EmptyState>
        ) : (
          <div className={styles.grid} ref={grid}>
            {top.players.length && top.selected ? (
              <Leaderboard
                players={top.players}
                query={top.query}
                selected={top.selected}
                shown={top.shown}
                onSelect={select}
                onMore={top.more}
                listRef={list}
              />
            ) : (
              <Card flush className={styles.players} ref={list} />
            )}
            {top.players.length > 0 && top.selected && (
              <PlayerPills
                players={top.players.filter((p) => !top.query.trim() || `${p.username} ${p.name ?? ''}`.toLowerCase().includes(top.query.trim().toLowerCase()))}
                selected={top.selected}
                onSelect={select}
              />
            )}
            <div ref={games}>
              {top.selected ? (
                <PlayerGames key={top.selected} username={top.selected} player={top.players.find((p) => p.username === top.selected)} />
              ) : (
                <Card flush />
              )}
            </div>
          </div>
        )}
      </ErrorBoundary>
    </section>
  );
}

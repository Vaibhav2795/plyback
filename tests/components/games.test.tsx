// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FilteredGames } from '@/features/games/FilteredGames';
import { SessionMemoryProvider } from '@/state/sessionMemory';
import { record } from '../helpers/records';

afterEach(cleanup);

// 100 games: 50 blitz wins and 50 rapid losses.
const games = Array.from({ length: 100 }, (_, i) =>
  i % 2 ? record('L', { opponent: `slow${i}`, timeClass: 'rapid' }) : record('W', { opponent: `quick${i}`, timeClass: 'blitz' }),
);

function setup() {
  const onOpen = vi.fn();
  render(
    <SessionMemoryProvider>
      <FilteredGames games={games} depth={12} onOpen={onOpen} empty={() => <p>No games match these filters</p>} />
    </SessionMemoryProvider>,
  );
  return { user: userEvent.setup(), onOpen };
}
// Game rows only: each has a Replay button (day headings are rows too).
const rows = () => screen.queryAllByRole('button', { name: /Replay/ }).length;
const pick = (group: string, name: string) => within(screen.getByRole('group', { name: group })).getByRole('button', { name });

describe('games list', () => {
  it('shows 40, then more, then says when all are shown', async () => {
    const { user } = setup();
    expect(rows()).toBe(40);
    await user.click(screen.getByRole('button', { name: 'Show more 60 ↓' }));
    expect(rows()).toBe(80);
    await user.click(screen.getByRole('button', { name: 'Show more 20 ↓' }));
    expect(rows()).toBe(100);
    expect(screen.getByText('All 100 games shown')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Show more/ })).toBeNull();
  });

  it('filters by time control and result, and searches', async () => {
    const { user } = setup();
    await user.click(pick('Time control', 'Rapid'));
    expect(screen.getByRole('button', { name: 'Show more 10 ↓' })).toBeTruthy();
    await user.click(pick('Result', 'Won'));
    expect(screen.getByText('No games match these filters')).toBeTruthy();
    await user.click(pick('Result', 'All'));
    await user.type(screen.getByRole('searchbox'), 'slow11');
    expect(rows()).toBe(1);
  });

  it('goes back to the first page when a filter changes', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'Show more 60 ↓' }));
    await user.click(pick('Time control', 'Blitz'));
    expect(rows()).toBe(40);
  });

  it('opens a game by click or keyboard', async () => {
    const { user, onOpen } = setup();
    await user.click(screen.getByText('quick0'));
    screen.getAllByRole('button', { name: 'Replay →' })[1].focus();
    await user.keyboard('{Enter}');
    expect(onOpen.mock.calls.map(([g]) => g.opponent)).toEqual(['quick0', 'slow1']);
  });
});

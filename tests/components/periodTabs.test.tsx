// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PeriodTabs } from '@/features/player/PeriodTabs';
import { PlayerSessionProvider, usePlayerSession } from '@/state/PlayerSession';

vi.mock('next/navigation', () => ({ usePathname: () => '/', useRouter: () => ({ push: vi.fn() }) }));
afterEach(cleanup);

function FromSession() {
  const { period, setPeriod } = usePlayerSession();
  return <PeriodTabs value={period} onChange={setPeriod} />;
}

describe('period tabs', () => {
  it('offers 7D, 30D, 90D and All Time with 30D selected by default', () => {
    render(
      <PlayerSessionProvider onLoaded={() => {}}>
        <FromSession />
      </PlayerSessionProvider>,
    );
    const buttons = screen.getAllByRole('button');
    expect(buttons.map((b) => b.textContent)).toEqual(['7D', '30D', '90D', 'All Time']);
    expect(buttons.filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.textContent)).toEqual(['30D']);
  });
});

// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { MoveControls } from '@/features/replay/MoveControls';
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts';

afterEach(cleanup);
const LAST = 10;

/** The controls and shortcuts wired to a bare ply counter. */
function Harness() {
  const [ply, setPly] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const actions = {
    previous: () => setPly((p) => Math.max(0, p - 1)),
    next: () => setPly((p) => Math.min(LAST, p + 1)),
    first: () => setPly(0),
    last: () => setPly(LAST),
    flip: () => setFlipped((f) => !f),
  };
  useKeyboardShortcuts({ ...actions, togglePlay: () => {}, nextTurningPoint: () => {}, previousTurningPoint: () => {} }, true);
  return (
    <>
      <output>{`ply ${ply}${flipped ? ' flipped' : ''}`}</output>
      <input aria-label="note" />
      <MoveControls
        playing={false}
        onFirst={actions.first}
        onPrevious={actions.previous}
        onTogglePlay={() => {}}
        onNext={actions.next}
        onLast={actions.last}
        onFlip={actions.flip}
      />
    </>
  );
}
const shown = () => screen.getByRole('status').textContent;

describe('move controls', () => {
  it('follows ← → Home End and F', async () => {
    render(<Harness />);
    const user = userEvent.setup();
    await user.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}{ArrowLeft}');
    expect(shown()).toBe('ply 2');
    await user.keyboard('{End}');
    expect(shown()).toBe('ply 10');
    await user.keyboard('{Home}f');
    expect(shown()).toBe('ply 0 flipped');
  });

  it('leaves the keys alone while typing', async () => {
    render(<Harness />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('textbox'));
    await user.keyboard('{ArrowRight}f{End}');
    expect(shown()).toBe('ply 0');
  });

  it('has labelled buttons that do the same', async () => {
    render(<Harness />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Last move' }));
    await user.click(screen.getByRole('button', { name: 'Previous move' }));
    expect(shown()).toBe('ply 9');
    await user.click(screen.getByRole('button', { name: 'First move' }));
    await user.click(screen.getByRole('button', { name: 'Next move' }));
    await user.click(screen.getByRole('button', { name: 'Flip board' }));
    expect(shown()).toBe('ply 1 flipped');
  });
});

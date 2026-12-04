// Where the "i" tooltip goes: under its button, above it near the bottom, always on screen.
import { describe, expect, it } from 'vitest';
import { placeTip } from '@/components/ui/InfoTip';

const rect = (left: number, top: number, size = 16) => ({ left, top, width: size, height: size, right: left + size, bottom: top + size }) as DOMRect;
const view = { width: 390, height: 844 };
const tip = { width: 260, height: 60 };

describe('placing the info tooltip', () => {
  it('centres it under the button', () => {
    expect(placeTip(rect(180, 100), tip, view)).toEqual({ left: 58, top: 122, above: false });
  });
  it('flips above near the bottom of the screen', () => {
    expect(placeTip(rect(180, 800), tip, view)).toMatchObject({ top: 800 - 6 - 60, above: true });
  });
  it('stays inside the screen at either edge', () => {
    expect(placeTip(rect(2, 100), tip, view).left).toBe(8);
    expect(placeTip(rect(380, 100), tip, view).left).toBe(390 - 260 - 8);
  });
  it('stays below when there is no room above either', () => {
    expect(placeTip(rect(180, 30), { width: 260, height: 900 }, view).above).toBe(false);
  });
});

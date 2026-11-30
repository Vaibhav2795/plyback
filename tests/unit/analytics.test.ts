import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { pagePath } from '@/lib/analytics';

describe('pagePath', () => {
  it('keeps the pathname as it is', () => {
    expect(pagePath('/player/hikaru', '')).toBe('/player/hikaru');
  });
  it('keeps short known parameters and drops the rest', () => {
    expect(pagePath('/compare', 'a=hikaru&b=magnus&as=lichess&token=abc')).toBe('/compare?a=hikaru&b=magnus&as=lichess');
    expect(pagePath('/replay', 'li=AbCd1234&ply=12&side=b')).toBe('/replay?li=AbCd1234&ply=12&side=b');
  });
  it('drops long or unsafe values, such as game text', () => {
    expect(pagePath('/replay', `u=${'x'.repeat(41)}&ply=3`)).toBe('/replay?ply=3');
    expect(pagePath('/replay', 'u=1.%20e4%20e5')).toBe('/replay');
    expect(pagePath('/replay', 'pgn=1.e4')).toBe('/replay');
  });
});

describe('counting', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers();
    vi.stubGlobal('window', { location: { hostname: 'plyback.xyz' } });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });
  const load = async (url: string) => {
    vi.stubEnv('NEXT_PUBLIC_GOATCOUNTER', url);
    return import('@/lib/analytics');
  };

  it('waits for count.js, then sends each count once, in order', async () => {
    const { track, trackPageview } = await load('https://plyback.goatcounter.com/count');
    trackPageview('/');
    track('pgn-pasted');
    const count = vi.fn();
    vi.advanceTimersByTime(300);
    window.goatcounter = { count };
    vi.advanceTimersByTime(300);
    expect(count.mock.calls).toEqual([[{ path: '/', title: '/' }], [{ path: 'pgn-pasted', title: 'pgn-pasted', event: true }]]);
    trackPageview('/top-players');
    expect(count).toHaveBeenCalledTimes(3);
  });

  it('sends the page title, falling back to the path', async () => {
    const count = vi.fn();
    window.goatcounter = { count };
    const { trackPageview } = await load('https://plyback.goatcounter.com/count');
    trackPageview('/top-players', "Top chess players' latest games · Plyback");
    trackPageview('/compare', '');
    expect(count.mock.calls).toEqual([
      [{ path: '/top-players', title: "Top chess players' latest games · Plyback" }],
      [{ path: '/compare', title: '/compare' }],
    ]);
  });

  it.each(['localhost', 'plyback-git-main-me.vercel.app', '192.168.1.3'])('counts nothing on %s', async (hostname) => {
    const count = vi.fn();
    vi.stubGlobal('window', { location: { hostname }, goatcounter: { count } });
    const { track, trackPageview } = await load('https://plyback.goatcounter.com/count');
    trackPageview('/');
    track('pgn-pasted');
    expect(count).not.toHaveBeenCalled();
  });

  it('counts on www.plyback.xyz too', async () => {
    const count = vi.fn();
    vi.stubGlobal('window', { location: { hostname: 'www.plyback.xyz' }, goatcounter: { count } });
    const { trackPageview } = await load('https://plyback.goatcounter.com/count');
    trackPageview('/');
    expect(count).toHaveBeenCalledTimes(1);
  });

  it('does nothing when the address is not set', async () => {
    const count = vi.fn();
    window.goatcounter = { count };
    const { track, trackPageview } = await load('');
    trackPageview('/');
    track('kofi-clicked');
    vi.advanceTimersByTime(1000);
    expect(count).not.toHaveBeenCalled();
  });

  it('never throws, even when count.js does', async () => {
    window.goatcounter = {
      count: () => {
        throw new Error('blocked');
      },
    };
    const { track } = await load('https://plyback.goatcounter.com/count');
    expect(() => track('game-replayed')).not.toThrow();
  });
});

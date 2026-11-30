// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

/** Loads a fresh copy of the store for each scenario, with a chosen screen and browser. */
async function store({
  phone = true,
  standalone = false,
  ua = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile Safari/604.1',
} = {}) {
  vi.resetModules();
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('standalone') ? standalone : phone }));
  Object.defineProperty(navigator, 'userAgent', { value: ua, configurable: true });
  return import('@/features/install/installStore');
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  delete window.__plybackInstall;
});

describe('install drawer rules', () => {
  it('shows on a phone, at most once per session', async () => {
    const install = await store();
    expect(install.allowedToShow()).toBe(true);
    install.showAutomatically();
    expect(install.allowedToShow()).toBe(false);
  });

  it('never shows when installed or on a desktop', async () => {
    expect((await store({ standalone: true })).allowedToShow()).toBe(false);
    expect((await store({ phone: false })).allowedToShow()).toBe(false);
  });

  it('waits 14 days after a dismissal and stops after three', async () => {
    let install = await store();
    install.recordDismissal();
    expect(install.allowedToShow()).toBe(false);
    localStorage.setItem('cr:install', JSON.stringify({ dismissals: 2, lastDismissed: Date.now() - 15 * 864e5 }));
    expect(install.allowedToShow()).toBe(true);
    localStorage.setItem('cr:install', JSON.stringify({ dismissals: 3, lastDismissed: 0 }));
    install = await store();
    expect(install.allowedToShow()).toBe(false);
  });

  it('picks the right version of the drawer', async () => {
    expect((await store()).installVariant()).toBe('ios');
    expect((await store({ ua: 'Mozilla/5.0 (iPhone) Instagram 350.0' })).installVariant()).toBe('inapp');
    const android = await store({ ua: 'Mozilla/5.0 (Linux; Android 14) Chrome/131 Mobile' });
    expect(android.installVariant()).toBe('inapp');
    window.__plybackInstall = { prompt: { prompt: async () => {} } as never, installed: false };
    expect(android.installVariant()).toBe('prompt');
  });

  it('counts each browser session as one visit', async () => {
    const install = await store();
    expect(install.countVisit()).toBe(1);
    expect(install.countVisit()).toBe(1);
    sessionStorage.clear();
    expect(install.countVisit()).toBe(2);
  });

  it('copes with storage that throws', async () => {
    const install = await store();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('private mode');
    });
    expect(() => install.recordDismissal()).not.toThrow();
    expect(() => install.countVisit()).not.toThrow();
  });
});

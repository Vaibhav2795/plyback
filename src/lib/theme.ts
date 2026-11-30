// The colour theme: dark by default for everyone, light when the visitor chooses it.
// The choice is kept in localStorage; public/theme-init.js applies it before the first paint.
export type Theme = 'dark' | 'light';

const KEY = 'plyback:theme';
/** The <meta name="theme-color"> for each theme: the page background. */
export const THEME_COLOURS: Record<Theme, string> = { dark: '#09090b', light: '#fafafa' };

const listeners = new Set<() => void>();

export const currentTheme = (): Theme => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');

/** Switches the theme at once and remembers it. */
export function setTheme(theme: Theme) {
  const root = document.documentElement;
  root.dataset.theme = theme;
  // The browser's own colour (address bar, task switcher). Next renders the tag; only its value changes.
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOURS[theme]);
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // Without storage the choice lasts until the page reloads.
  }
  listeners.forEach((listener) => listener());
}

export const onThemeChange = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

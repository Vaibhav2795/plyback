'use client';

import { Moon, Sun } from 'lucide-react';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { useTheme } from '@/hooks/useTheme';
import { track } from '@/lib/analytics';
import { setTheme, type Theme } from '@/lib/theme';
import styles from './Header.module.css';

function choose(theme: Theme) {
  setTheme(theme);
  track(theme === 'light' ? 'theme-light' : 'theme-dark');
}

const THEMES = [
  { value: 'dark' as const, label: 'Dark' },
  { value: 'light' as const, label: 'Light' },
];

/** Desktop header: a small on/off switch for dark mode. */
export function ThemeButton() {
  const dark = useTheme() === 'dark';
  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      aria-label="Dark mode"
      title={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      className={styles.themeSwitch}
      onClick={() => choose(dark ? 'light' : 'dark')}
    >
      <span className={styles.knob}>
        {dark ? <Moon size={10} strokeWidth={2.5} aria-hidden="true" /> : <Sun size={10} strokeWidth={2.5} aria-hidden="true" />}
      </span>
    </button>
  );
}

/** Phone Menu: "Appearance  [Dark | Light]". Applies at once; the menu stays open. */
export function AppearanceRow() {
  const theme = useTheme();
  const Icon = theme === 'dark' ? Moon : Sun;
  return (
    <div className={styles.appearance}>
      <span className={styles.rowIcon} aria-hidden="true">
        <Icon size={17} strokeWidth={2} />
      </span>
      <span className={styles.rowLabel}>Appearance</span>
      <SegmentedControl label="Appearance" options={THEMES} value={theme} onChange={choose} />
    </div>
  );
}

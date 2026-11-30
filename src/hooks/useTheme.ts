'use client';

import { useSyncExternalStore } from 'react';
import { currentTheme, onThemeChange, type Theme } from '@/lib/theme';

/** The active theme; dark while rendering on the server, as the page itself is. */
export const useTheme = () => useSyncExternalStore(onThemeChange, currentTheme, () => 'dark' as Theme);

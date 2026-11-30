'use client';

import type { AnchorHTMLAttributes } from 'react';
import { track } from '@/lib/analytics';
import { KOFI_URL } from './config';

/** A link to the Ko-fi page that counts the click, or nothing when no Ko-fi name is set. */
export function KofiButton({ onClick, ...props }: AnchorHTMLAttributes<HTMLAnchorElement>) {
  if (!KOFI_URL) return null;
  return (
    <a
      href={KOFI_URL}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(event) => {
        track('kofi-clicked');
        onClick?.(event);
      }}
      {...props}
    />
  );
}

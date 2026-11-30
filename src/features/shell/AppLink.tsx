'use client';

import Link from 'next/link';
import type { ComponentProps } from 'react';

/** A Next link that keeps the scroll position. GoatCounterTracker counts the page view. */
export function AppLink({ href, ...rest }: Omit<ComponentProps<typeof Link>, 'href'> & { href: string }) {
  return <Link href={href} scroll={false} {...rest} />;
}

'use client';

import { useState } from 'react';
import { cx } from './cx';
import styles from './Avatar.module.css';

interface Props {
  src?: string;
  name: string;
  size?: 'normal' | 'list' | 'chip' | 'large';
  lazy?: boolean;
}

/** A player's picture, or their initial when there is none or it fails to load. */
export function Avatar({ src, name, size = 'normal', lazy }: Props) {
  const [failed, setFailed] = useState<string | null>(null);
  const classes = cx(styles.avatar, size !== 'normal' && styles[size]);
  // eslint-disable-next-line @next/next/no-img-element -- remote avatars need no optimisation
  if (src && failed !== src) return <img className={classes} src={src} alt="" loading={lazy ? 'lazy' : undefined} onError={() => setFailed(src)} />;
  return <span className={classes}>{(name || '?')[0].toUpperCase()}</span>;
}

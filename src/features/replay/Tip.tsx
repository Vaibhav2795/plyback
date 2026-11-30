'use client';

import { useEffect, useState } from 'react';
import { cx } from '@/components/ui/cx';
import { TIPS } from './tips';
import styles from './Tip.module.css';

const FADE_MS = 400;

/** Rotates through tips, fading between them when `fade` is set. */
export function RotatingTip({ tips = TIPS, every, fade = false }: { tips?: typeof TIPS; every: number; fade?: boolean }) {
  const [index, setIndex] = useState(() => Math.floor(Math.random() * tips.length));
  const [faded, setFaded] = useState(false);

  useEffect(() => {
    let swap: ReturnType<typeof setTimeout>;
    const advance = () => {
      setIndex((i) => (i + 1) % tips.length);
      setFaded(false);
    };
    const timer = setInterval(() => {
      if (!fade) return advance();
      setFaded(true);
      swap = setTimeout(advance, FADE_MS);
    }, every);
    return () => {
      clearInterval(timer);
      clearTimeout(swap);
    };
  }, [tips.length, every, fade]);

  const tip = tips[index % tips.length];
  return (
    <div className={cx(styles.tip, faded && styles.faded)} suppressHydrationWarning>
      <span className={styles.kicker}>{tip.author ? 'From the masters' : 'Chess fact · while you wait'}</span>
      {tip.author ? <q>{tip.text}</q> : <p>{tip.text}</p>}
      {tip.author && <span>— {tip.author}</span>}
    </div>
  );
}

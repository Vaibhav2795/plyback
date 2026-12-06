import { ArrowRight, Repeat, Target, Users, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import styles from './Home.module.css';

interface Feature {
  icon: LucideIcon;
  title: string;
  description: string;
}

// What the headline and the line under it don't already say.
const FEATURES: Feature[] = [
  { icon: Target, title: 'Find it yourself', description: 'Stop at your mistakes and look for the better move before it’s shown.' },
  { icon: Repeat, title: 'Your habits', description: 'The mistakes you keep repeating, across your recent games.' },
  { icon: Users, title: 'You vs a friend', description: 'Ratings, openings, accuracy and your head-to-head record, side by side.' },
];

/** A finished review of a real game, opened from the player's side. */
const EXAMPLE_HREF = '/r/c/roadto1204/2026/11/188373229226?side=b';

export function FeatureList() {
  return (
    <div className={styles.featureBlock}>
      <ul className={styles.features}>
        {FEATURES.map(({ icon: Icon, title, description }) => (
          <li key={title}>
            <span className={styles.featureIcon} aria-hidden="true">
              <Icon size={18} strokeWidth={1.75} />
            </span>
            <span className={styles.featureText}>
              <b>{title}</b>
              <span>{description}</span>
            </span>
          </li>
        ))}
      </ul>
      <Link className={styles.example} href={EXAMPLE_HREF}>
        See an example review <ArrowRight size={14} aria-hidden="true" />
      </Link>
    </div>
  );
}

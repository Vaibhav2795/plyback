import styles from './Home.module.css';

interface Feature {
  title: string;
  description: string;
  /** Shorter wording for phones. */
  short: [title: string, description: string];
}

const FEATURES: Feature[] = [
  {
    title: 'Move-by-move replay',
    description: 'Every move rated, with accuracy and the turning points.',
    short: ['Replay', 'Every move rated, every turning point found.'],
  },
  {
    title: 'Plain-English coaching',
    description: 'What went wrong, what to play instead, and why.',
    short: ['Coaching', 'Why it went wrong, and what to play instead.'],
  },
  {
    title: 'Your patterns',
    description: 'Recurring mistakes, your opening tree and stats across all your recent games.',
    short: ['Patterns', 'The mistakes you keep making, across all your games.'],
  },
];

export function FeatureList() {
  return (
    <div className={styles.featureBlock}>
      <ul className={styles.features}>
        {FEATURES.map(({ title, description, short }) => (
          <li key={title}>
            <span className={styles.featureText}>
              <b>
                <span className={styles.long}>{title}</span>
                <span className={styles.short}>{short[0]}</span>
              </b>
              <span>
                <span className={styles.long}>{description}</span>
                <span className={styles.short}>{short[1]}</span>
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

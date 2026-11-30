import { SiteFooter } from '@/features/shell/SiteFooter';
import { FeatureList } from './FeatureList';
import { Hero } from './Hero';
import styles from './Home.module.css';

export function HomeScreen(props: { error?: string; opening?: boolean }) {
  return (
    <section>
      <div className={styles.land}>
        <Hero {...props} />
        <FeatureList />
        <SiteFooter />
      </div>
    </section>
  );
}
